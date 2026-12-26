import { asignarCiudadElegida } from './ciudadConductor';
import { zonaRealSql } from './cuentaPais';
import type { Env } from './env';
import { lugarDeFila, zonaSegunRol } from './lugarEspera';
import { coberturaParaCuenta } from './territorio';
import { zonaRecibeConductores } from './zonaRecibeConductores';

/**
 * C-SIN-CIUDAD-NO-EXISTE (29 nov 2026, orden de Richard por Gerencia) — todos los países.
 *
 * Lo que pasaba: el panel mostraba cuentas «Sin ciudad» (18 clientes, 7 conductores y 6 negocios en
 * producción el 29 nov). Unas sí sabían dónde viven y nadie les puso su zona (Franceris, cliente en
 * Ciudad Guayana); otras tenían la ciudad en su restaurante o en su otra cuenta con el MISMO celular
 * (Yuswaldo y Victor Alfonso: su cuenta de restaurante sin ciudad y su cuenta de conductor con ella).
 *
 * Esta reparación corre UNA vez por base (marca `reparacion:ciudad:v1` en `config`), por el reloj, de a
 * LOTE_CIUDAD cuentas, y le da a cada cuenta sin ciudad la que ya se sabe, en este orden:
 *   a) dice dónde vive y ese lugar tiene zona → esa zona (la misma regla del registro);
 *   b) es un negocio y su restaurante tiene una zona real (por su punto, o una zona que no es la de
 *      la tabla por defecto) → esa;
 *   c) es un negocio de la cuenta única y su dueño tiene ciudad → la de su dueño;
 *   d) otra cuenta suya (el mismo celular) tiene ciudad → la copia (zona y lugar);
 *   e) (v2, 0.2c) cliente: el punto de su dirección guardada más usada o el de su último pedido
 *      cae dentro de una zona → esa zona (solo con la zona; su lugar se lo sigue diciendo él);
 *   f) si no se sabe, queda como está: la app y la web se la piden al entrar y no la dejan pasar
 *      sin elegirla (PreguntaLugar y PuertaCiudad).
 * Cada cuenta cambiada deja su fila en `auditoria_admin` (acción `cuenta.ciudad_reparada`, del sistema).
 */
// v2 (30 nov 2026, punto 0.2c): suma e) la dirección guardada o el último pedido del cliente.
export const CLAVE_REPARACION_CIUDAD = 'reparacion:ciudad:v2';
export const LOTE_CIUDAD = 25;
/** Filas que escribe, como mucho, una vuelta (lo comprueba su prueba): unas 6 por cuenta y la marca. */
export const PRESUPUESTO_REPARACION_CIUDAD = LOTE_CIUDAD * 8 + 2;

type Fila = {
  id: string;
  rol: string;
  telefono_canonico: string | null;
  lugar_pais: string | null;
  lugar_estado: string | null;
  lugar_municipio: string | null;
  lugar_ciudad: string | null;
  lugar_id: string | null;
  lugar_lat: number | null;
  lugar_lng: number | null;
};

export type ResultadoReparacionCiudad = {
  revisadas: number;
  porLugar: number;
  porRestaurante: number;
  porDueno: number;
  porCelular: number;
  porDireccion: number;
  quedan: number;
  terminada: boolean;
};

/** Sin ciudad = sin zona real y sin lugar. La cuenta en espera de su ciudad (con lugar) no cuenta. */
export const SQL_SIN_CIUDAD = `u.activo = 1 AND u.rol IN ('cliente', 'repartidor', 'restaurante')
  AND ${zonaRealSql('r', 'u')} IS NULL AND (u.lugar_id IS NULL OR u.lugar_espera IS NULL)
  AND u.correo NOT IN (SELECT correo FROM revisores)`;

const COLUMNAS = `u.id, u.rol, u.telefono_canonico, u.lugar_pais, u.lugar_estado, u.lugar_municipio,
  u.lugar_ciudad, u.lugar_id, u.lugar_lat, u.lugar_lng`;

async function zonaExiste(db: D1Database, id: string | null | undefined) {
  if (!id) return null;
  return (await db.prepare('SELECT 1 FROM zonas WHERE id = ?').bind(id).first()) ? id : null;
}

/** b) La zona real del restaurante de esta cuenta: la que cubre su punto o, sin punto, la suya. */
async function zonaDelRestaurante(db: D1Database, id: string) {
  const r = await db
    .prepare('SELECT zona_id, lat, lng FROM restaurantes WHERE dueno_id = ?')
    .bind(id)
    .first<{ zona_id: string; lat: number | null; lng: number | null }>();
  if (!r) return null;
  if (r.lat != null && r.lng != null) {
    const c = await coberturaParaCuenta(db, id, Number(r.lat), Number(r.lng));
    if (c.estado === 'dentro' && c.zona) return c.zona.id;
  }
  return r.zona_id !== 'US-FL-MIAMI' ? zonaExiste(db, r.zona_id) : null;
}

type Fuente = { zona: string | null } & Partial<Fila>;

/** e) La zona que cubre el punto de la dirección guardada o del último pedido del cliente. */
async function zonaDeSusPuntos(db: D1Database, id: string) {
  const { results } = await db
    .prepare(
      `SELECT lat, lng FROM (
         SELECT lat, lng, usada_en AS en FROM direcciones_cliente
          WHERE usuario_id = ? AND lat IS NOT NULL AND lng IS NOT NULL
         UNION ALL
         SELECT lat, lng, creado_en AS en FROM pedidos
          WHERE cliente_id = ? AND lat IS NOT NULL AND lng IS NOT NULL
       ) ORDER BY en DESC LIMIT 5`,
    )
    .bind(id, id)
    .all<{ lat: number; lng: number }>();
  for (const p of results) {
    const c = await coberturaParaCuenta(db, id, Number(p.lat), Number(p.lng));
    if (c.estado === 'dentro' && c.zona) return c.zona.id;
  }
  return null;
}

/** c) y d): la ciudad de otra cuenta (su dueño o la del mismo celular). */
async function ciudadDeOtra(db: D1Database, where: string, valor: string, yo: string) {
  const f = await db
    .prepare(
      `SELECT ${zonaRealSql('r', 'u')} AS zona, ${COLUMNAS} FROM usuarios u
         LEFT JOIN repartidores r ON r.usuario_id = u.id
        WHERE ${where} AND u.id <> ? AND u.activo = 1
          AND (${zonaRealSql('r', 'u')} IS NOT NULL OR u.lugar_id IS NOT NULL)
        ORDER BY (${zonaRealSql('r', 'u')} IS NULL), u.creado_en LIMIT 1`,
    )
    .bind(valor, yo)
    .first<Fuente>();
  if (!f) return null;
  return { zona: await zonaExiste(db, f.zona), lugar: lugarDeFila(f) };
}

async function aplicar(
  env: Env,
  db: D1Database,
  f: Fila,
  zonaPedida: string | null,
  lugar: ReturnType<typeof lugarDeFila>,
  motivo: string,
) {
  // C-ZONA-SIN-PANICO-SIN-CONDUCTORES: un conductor no recibe una zona que todavía no recibe conductores.
  const zona =
    zonaPedida && (f.rol !== 'repartidor' || (await zonaRecibeConductores(db, zonaPedida)))
      ? zonaPedida
      : null;
  const sentencias = [];
  if (lugar && !f.lugar_id)
    sentencias.push(
      db
        .prepare(
          `UPDATE usuarios SET lugar_pais = ?, lugar_estado = ?, lugar_municipio = ?, lugar_ciudad = ?,
             lugar_id = ?, lugar_lat = ?, lugar_lng = ?, lugar_en = datetime('now'),
             lugar_espera = CASE WHEN ? IS NULL THEN 1 END WHERE id = ?`,
        )
        .bind(
          lugar.pais,
          lugar.estado,
          lugar.municipio ?? null,
          lugar.ciudad,
          lugar.lugarId,
          lugar.lat,
          lugar.lng,
          zona,
          f.id,
        ),
    );
  if (zona && f.rol !== 'repartidor')
    sentencias.push(
      db
        .prepare('UPDATE usuarios SET zona_id = ?, lugar_espera = NULL WHERE id = ?')
        .bind(zona, f.id),
    );
  sentencias.push(
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      // La auditoría exige una cuenta como actor: la misma cuenta, con la acción del sistema.
      .bind(
        f.id,
        'cuenta.ciudad_reparada',
        `usuario:${f.id}`,
        JSON.stringify({ zona: null, lugar: f.lugar_id }),
        JSON.stringify({ zona, lugar: lugar?.lugarId ?? f.lugar_id, motivo }),
      ),
  );
  await db.batch(sentencias);
  // El conductor, por el mismo camino de elegir su ciudad en Driver (su ID, su plazo, su ciudad base).
  if (zona && f.rol === 'repartidor') await asignarCiudadElegida(env, db, f.id, zona);
}

/** Una vuelta: hasta LOTE_CIUDAD cuentas desde la última revisada. Deja la marca al terminar. */
export async function repararCiudades(
  env: Env,
  db: D1Database,
  o: { produccion: boolean },
): Promise<ResultadoReparacionCiudad | null> {
  const marca = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_REPARACION_CIUDAD)
    .first<{ valor: string }>();
  let desde = '';
  if (marca) {
    const v = JSON.parse(marca.valor) as { terminada?: boolean; desde?: string };
    if (v.terminada) return null;
    desde = v.desde ?? '';
  }
  const { results } = await db
    .prepare(
      // Por la llave (id), de a un lote: se detiene al juntar el lote, sin recorrer toda la tabla.
      `SELECT ${COLUMNAS} FROM usuarios u INDEXED BY sqlite_autoindex_usuarios_1
         LEFT JOIN repartidores r ON r.usuario_id = u.id
        WHERE u.id > ? AND ${SQL_SIN_CIUDAD} ORDER BY u.id LIMIT ?`,
    )
    .bind(desde, LOTE_CIUDAD + 1)
    .all<Fila>();
  const lote = results.slice(0, LOTE_CIUDAD);
  const r: ResultadoReparacionCiudad = {
    revisadas: lote.length,
    porLugar: 0,
    porRestaurante: 0,
    porDueno: 0,
    porCelular: 0,
    porDireccion: 0,
    quedan: Math.max(0, results.length - LOTE_CIUDAD),
    terminada: results.length <= LOTE_CIUDAD,
  };
  for (const f of lote) {
    const lugar = lugarDeFila(f);
    // a) Dice dónde vive: su zona, con la misma regla del registro.
    if (lugar) {
      const z = await zonaSegunRol(db, f.rol, lugar, o.produccion, f.id);
      if (z) {
        await aplicar(env, db, f, z.id, null, 'su lugar');
        r.porLugar++;
      }
      continue; // con lugar y sin zona abierta está en espera de su ciudad: no es «sin ciudad».
    }
    if (f.rol === 'restaurante') {
      // b) Su restaurante ya está en una ciudad.
      const zr = await zonaDelRestaurante(db, f.id);
      if (zr) {
        await aplicar(env, db, f, zr, null, 'su restaurante');
        r.porRestaurante++;
        continue;
      }
      // c) Negocio de la cuenta única: la ciudad de su dueño.
      const d = await ciudadDeOtra(
        db,
        'u.id IN (SELECT persona_id FROM duenos_negocio WHERE negocio_id = ?)',
        f.id,
        f.id,
      );
      if (d && (d.zona || d.lugar)) {
        await aplicar(env, db, f, d.zona, d.lugar, 'su dueño');
        r.porDueno++;
        continue;
      }
    }
    // d) Otra cuenta suya con el mismo celular.
    if (f.telefono_canonico) {
      const o2 = await ciudadDeOtra(db, 'u.telefono_canonico = ?', f.telefono_canonico, f.id);
      if (o2 && (o2.zona || o2.lugar)) {
        // El conductor recibe la zona solo si es de su país (la de su otra cuenta lo es: es la misma persona).
        await aplicar(env, db, f, o2.zona, o2.lugar, 'su otra cuenta');
        r.porCelular++;
        continue;
      }
    }
    // e) El cliente: donde pide (su dirección guardada o su último pedido).
    if (f.rol === 'cliente') {
      const zp = await zonaDeSusPuntos(db, f.id);
      if (zp) {
        await aplicar(env, db, f, zp, null, 'su dirección o su pedido');
        r.porDireccion++;
      }
    }
  }
  await db
    .prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)')
    .bind(
      CLAVE_REPARACION_CIUDAD,
      JSON.stringify({
        ...r,
        desde: lote.at(-1)?.id ?? desde,
        en: new Date().toISOString(),
      }),
    )
    .run();
  return r;
}
