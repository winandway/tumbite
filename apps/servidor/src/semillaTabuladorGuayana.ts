import { cotizarViaje, distanciaKm, estimarRuta } from '@tumbite/compartido';
import { nuevoId } from './cripto';
import { filaATarifa, tarifaActiva } from './rutas/viajesPasajero';
import { RADIO_SECTOR_KM } from './tabuladorZona';
import { SALIDA_GUAYANA, SECTORES_GUAYANA } from './tabuladorGuayana';

/**
 * C-TABULADOR-SERVIDOR (2 dic 2026, Richard: «el deber de ustedes es tomar esos precios y agregárselos al
 * sistema») — Venezuela, zona VE-BOL-GUAYANA. Los sectores de Ciudad Guayana de la página de referencia
 * (la propuesta de Divoox del 27 nov, NO la del Gerente) entran al tabulador del servidor en «revisar»
 * (Gerencia, 2 dic 2026: «si no son los del Gerente, déjalos en revisar hasta que él guarde los suyos»):
 * con su punto y su comparación con la tarifa, pero sin cobrarse fijo. Se aplican cuando el Gerente los
 * confirma (por la regla) o con un toque del superadmin.
 *
 * v2 (2 dic 2026): la v1 hacía varias consultas por precio y en producción el arranque la cortó a mitad
 * (20 de 52, con la marca colgada en «corriendo»). Ahora: pocas lecturas y UN lote de escrituras, y solo
 * lo que falta (lo ya cargado por la cuenta de sistema no se repite). Si la zona no existe, no pone marca.
 */
export const ZONA_GUAYANA = 'VE-BOL-GUAYANA';
export const MARCA_SEMILLA_GUAYANA = 'semilla:tabulador-guayana:v2';
export const ROBOT_TABULADOR = 'robot-tabulador';
const NOTA = 'Propuesta de Divoox del 27 nov: espera los precios del Gerente de Zona.';

export async function asegurarCuentaTabulador(db: D1Database): Promise<void> {
  await db
    .prepare(
      `INSERT OR IGNORE INTO usuarios (id, correo, nombre, rol, clave_hash, activo, es_prueba)
       VALUES (?, 'robot.tabulador@divoox.invalid', 'Divoox (tabulador)', 'admin', '-', 0, 0)`,
    )
    .bind(ROBOT_TABULADOR)
    .run();
}

export type ResultadoSemillaGuayana = { aplicadas: number; pendientes: number; revisar: number };

export async function sembrarTabuladorGuayana(
  db: D1Database,
): Promise<ResultadoSemillaGuayana | null> {
  const zona = await db
    .prepare('SELECT id, moneda, lat, lng, radio_km FROM zonas WHERE id = ?')
    .bind(ZONA_GUAYANA)
    .first<{ id: string; moneda: string; lat: number; lng: number; radio_km: number }>();
  if (!zona) return null;
  const marca = await db
    .prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, 'corriendo')")
    .bind(MARCA_SEMILLA_GUAYANA)
    .run();
  if (!Number(marca.meta?.changes ?? 0)) return null;
  try {
    await asegurarCuentaTabulador(db);
    const [moto, carro, ya] = await Promise.all([
      tarifaActiva(db, 'moto', zona.id),
      tarifaActiva(db, 'carro', zona.id),
      db
        .prepare(
          'SELECT lower(lugar) AS lugar, servicio_id FROM tabulador_propuestas WHERE zona_id = ? AND propuesta_por = ?',
        )
        .bind(zona.id, ROBOT_TABULADOR)
        .all<{ lugar: string; servicio_id: string }>(),
    ]);
    const cargadas = new Set(ya.results.map((r) => `${r.lugar}|${r.servicio_id}`));
    const tarifaMoto = moto && moto.moneda === zona.moneda ? filaATarifa(moto) : null;
    const tarifaCarro = carro && carro.moneda === zona.moneda ? filaATarifa(carro) : null;
    const lote: D1PreparedStatement[] = [
      db
        .prepare(
          `INSERT OR IGNORE INTO tabulador_salidas (zona_id, nombre, lat, lng, radio_km) VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          zona.id,
          SALIDA_GUAYANA.nombre,
          SALIDA_GUAYANA.lat,
          SALIDA_GUAYANA.lng,
          SALIDA_GUAYANA.radioKm,
        ),
    ];
    let revisar = 0;
    for (const s of SECTORES_GUAYANA)
      for (const servicio of ['moto', 'carro'] as const) {
        const precio = servicio === 'moto' ? s.moto : s.carro;
        if (!precio || cargadas.has(`${s.lugar.toLowerCase()}|${servicio}`)) continue;
        const punto =
          s.lat != null &&
          s.lng != null &&
          distanciaKm({ lat: zona.lat, lng: zona.lng }, { lat: s.lat, lng: s.lng }) <= zona.radio_km
            ? { lat: s.lat, lng: s.lng }
            : null;
        const t = servicio === 'moto' ? tarifaMoto : tarifaCarro;
        const calculado =
          punto && t ? cotizarViaje(t, estimarRuta(t, SALIDA_GUAYANA, punto)).total : null;
        const id = nuevoId();
        lote.push(
          db
            .prepare(
              `INSERT INTO tabulador_propuestas (id, zona_id, servicio_id, moneda, lugar, grupo, precio, lat, lng,
                 radio_km, calculado, estado, nota, propuesta_por)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'revisar', ?, ?)`,
            )
            .bind(
              id,
              zona.id,
              servicio,
              zona.moneda,
              s.lugar,
              s.grupo,
              precio,
              punto?.lat ?? null,
              punto?.lng ?? null,
              RADIO_SECTOR_KM,
              calculado,
              NOTA,
              ROBOT_TABULADOR,
            ),
          db
            .prepare(
              `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
               VALUES (?, 'tabulador.propuesta.revisar', ?, NULL, ?)`,
            )
            .bind(
              ROBOT_TABULADOR,
              `tabulador:${id}`,
              JSON.stringify({ lugar: s.lugar, servicio, precio, punto, calculado, nota: NOTA }),
            ),
        );
        revisar++;
      }
    const r: ResultadoSemillaGuayana = { aplicadas: 0, pendientes: 0, revisar };
    lote.push(
      db
        .prepare('UPDATE config SET valor = ? WHERE clave = ?')
        .bind(JSON.stringify({ hecha: true, ...r }), MARCA_SEMILLA_GUAYANA),
    );
    await db.batch(lote);
    return r;
  } catch (e) {
    // Sin marca: la siguiente publicación lo intenta otra vez (lo ya cargado no se repite).
    await db.prepare('DELETE FROM config WHERE clave = ?').bind(MARCA_SEMILLA_GUAYANA).run();
    throw e;
  }
}
