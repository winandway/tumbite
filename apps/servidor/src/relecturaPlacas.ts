import type { Env } from './env';
import { normalizarPlaca } from './placaCruzada';
import { leerPlacaDeVehiculo, permisoIaVigente } from './verificacionIa';

/**
 * C-LECTOR-PAPELES (17 dic 2026, Richard por Gerencia, caso de VE-PUE-000257) — todos los países. Las
 * fotos de la placa y los títulos YA subidos, pendientes de revisión, cuya placa leída no es la escrita
 * se vuelven a leer UNA vez con el lector nuevo (que mira otra vez el archivo original completo si la
 * primera lectura no da la placa). De a `PLACAS_POR_VUELTA` por vuelta del reloj, con el tope de gasto
 * del día de siempre, en orden de llegada (un cursor en `config`, así ninguna se lee dos veces). Nunca
 * aprueba ni rechaza: solo pone al día la placa leída; decide el robot o una persona. Al terminar se
 * apaga sola («fin»): desde ahí, una lectura por vuelta y cero escrituras.
 */
export const CLAVE_RELECTURA_PLACAS = 'relectura_placas:1';
export const PLACAS_POR_VUELTA = 2;

type Fila = {
  id: string;
  creado: string;
  clave: string;
  conductor: string;
  placa: string | null;
  leida: string;
};

export async function releerPlacas(
  env: Env,
  db: D1Database,
): Promise<{ leidas: number; corregidas: number; estado: 'fin' | 'sigue' | 'sin_almacen' }> {
  if (!env.BUCKET) return { leidas: 0, corregidas: 0, estado: 'sin_almacen' };
  const marca = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_RELECTURA_PLACAS)
    .first<{ valor: string }>();
  if (marca?.valor === 'fin') return { leidas: 0, corregidas: 0, estado: 'fin' };
  const [desdeFecha = '', desdeId = ''] = (marca?.valor ?? '').split('|');
  const { results } = await db
    .prepare(
      `SELECT vd.id, vd.creado_en AS creado, vd.clave, v.conductor_id AS conductor, v.placa,
              vd.placa_leida AS leida
         FROM vehiculo_documentos vd JOIN vehiculos v ON v.id = vd.vehiculo_id
        WHERE vd.tipo IN ('foto_placa', 'registro') AND vd.estado = 'pendiente'
          AND vd.placa_leida != '' AND v.placa IS NOT NULL AND v.placa != ''
          AND lower(vd.clave) NOT LIKE '%.pdf'
          AND (vd.creado_en > ?1 OR (vd.creado_en = ?1 AND vd.id > ?2))
        ORDER BY vd.creado_en, vd.id
        LIMIT ?3`,
    )
    .bind(desdeFecha, desdeId, PLACAS_POR_VUELTA * 10)
    .all<Fila>();
  const guardarCursor = (valor: string) =>
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
      )
      .bind(CLAVE_RELECTURA_PLACAS, valor)
      .run();
  if (!results.length) {
    await guardarCursor('fin');
    return { leidas: 0, corregidas: 0, estado: 'fin' };
  }
  let leidas = 0;
  let corregidas = 0;
  let ultima: Fila | null = null;
  for (const f of results) {
    // Las que ya coinciden se saltan sin gastar (la comparación exacta no cabe en SQL).
    if (normalizarPlaca(f.leida) === normalizarPlaca(f.placa)) {
      ultima = f;
      continue;
    }
    if (leidas >= PLACAS_POR_VUELTA) break;
    // Sin permiso (eligió revisión solo por una persona, o el iPhone espera su «sí»): se salta.
    if (!(await permisoIaVigente(db, f.conductor))) {
      ultima = f;
      continue;
    }
    const obj = await env.BUCKET.get(f.clave);
    const mime = obj?.httpMetadata?.contentType ?? 'image/jpeg';
    if (!obj || !mime.startsWith('image/')) {
      ultima = f;
      continue;
    }
    const l = await leerPlacaDeVehiculo(
      env,
      db,
      f.conductor,
      { bytes: new Uint8Array(await obj.arrayBuffer()), mime },
      f.placa,
    ).catch(() => null);
    // Revisor: sin respuesta (tope del día, sin llave, fallo del proveedor) la fila NO se da por
    // leída: el cursor se queda antes de ella y se reintenta en otra vuelta, sin escribir nada.
    if (!l) break;
    ultima = f;
    leidas += 1;
    if (!l.placa) continue;
    if (l.placa !== normalizarPlaca(f.leida)) corregidas += 1;
    await db
      .prepare(
        'UPDATE vehiculo_documentos SET placa_leida = ?, placa_clase = ?, placa_confianza = ? WHERE id = ?',
      )
      .bind(l.placa, l.clase, l.confianza, f.id)
      .run();
  }
  if (ultima) await guardarCursor(`${ultima.creado}|${ultima.id}`);
  return { leidas, corregidas, estado: 'sigue' };
}
