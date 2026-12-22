import { Hono } from 'hono';
import { z } from 'zod';
import {
  type Alcance,
  type CiudadCatalogo,
  type ConteoLugar,
  alcanceEsTotal,
  ciudadDeLugar,
  leerFilaCiudad,
  leerImportacionCiudades,
  penetracionPorCiudad,
} from '@tumbite/compartido';
import { accesoDe } from '../accesoInterno';
import type { Env } from '../env';
import { type Ctx, type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { SQL_CUENTA_INTERNA } from '../whatsappFalta';
import { exigirAgente } from './agentes';

/**
 * C-CIUDADES-MUNICIPIOS (8 dic 2026, orden de Richard: abrir Aragua con Maracay a la cabeza y después
 * Carabobo) — Venezuela y todo país con estados en `lugarCuenta.ts`.
 *
 * - `GET /datos/admin/ciudades-catalogo?estado=` → `{ ciudades: FilaPenetracion[], zonas, estados }`: el
 *   catálogo con la penetración de cada ciudad (habitantes estimados, clientes, conductores y comercios
 *   que viven en su municipio, porcentaje, verificados y pendientes). Solo LEE: una consulta del
 *   catálogo y una de conteos por el índice del lugar de la cuenta.
 * - `POST /datos/admin/ciudades-catalogo/importar` `{ ciudades, zonaId? }`: el JSON de la lista (mismo
 *   formato que `aragua.json`). Las buenas se guardan (la misma ciudad no se duplica: llave fija) y las
 *   malas vuelven con su número de fila y su porqué.
 * - `POST /datos/admin/ciudades-catalogo` (agregar una), `PUT …/:id` (editar), `DELETE …/:id` (quitar).
 * - `GET /datos/agent/cities`: la misma tabla para el Gerente de Zona, solo de SUS zonas.
 */
export const ciudadesCatalogoRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

type FilaBase = {
  id: string;
  pais: string;
  estado_codigo: string;
  estado: string;
  ciudad: string;
  municipio: string;
  habitantes: number;
  prioridad: number;
  eje: string | null;
  zona_id: string | null;
};

const aCiudad = (f: FilaBase): CiudadCatalogo => ({
  id: f.id,
  pais: f.pais,
  estadoCodigo: f.estado_codigo,
  estado: f.estado,
  ciudad: f.ciudad,
  municipio: f.municipio,
  habitantes: Number(f.habitantes),
  prioridad: Number(f.prioridad) as 1 | 2 | 3,
  eje: f.eje ?? '',
  zonaId: f.zona_id,
});

/** El catálogo (con el alcance de quien mira: sus países y sus zonas). */
export async function leerCatalogo(
  db: D1Database,
  filtro: { estado?: string; zonas?: string[] | null; paises?: string[] | null } = {},
): Promise<CiudadCatalogo[]> {
  const donde: string[] = [];
  const valores: unknown[] = [];
  if (filtro.estado) {
    donde.push('estado_codigo = ?');
    valores.push(filtro.estado);
  }
  if (filtro.zonas) {
    if (!filtro.zonas.length) return [];
    donde.push(`zona_id IN (${filtro.zonas.map(() => '?').join(', ')})`);
    valores.push(...filtro.zonas);
  }
  if (filtro.paises) {
    if (!filtro.paises.length) return [];
    donde.push(`pais IN (${filtro.paises.map(() => '?').join(', ')})`);
    valores.push(...filtro.paises);
  }
  const { results } = await db
    .prepare(
      `SELECT id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id
         FROM ciudades_catalogo ${donde.length ? `WHERE ${donde.join(' AND ')}` : ''}
        ORDER BY estado, prioridad, habitantes DESC LIMIT 2000`,
    )
    .bind(...valores)
    .all<FilaBase>();
  return results.map(aCiudad);
}

/** Conductor verificado: su identidad aprobada. Comercio verificado: su comercio aprobado. */
// COALESCE: sin fila de verificación (`k` nula) la comparación da NULL y la cuenta se perdía en los dos
// lados (ni verificada ni pendiente).
const VERIFICADO = `COALESCE((u.rol = 'repartidor' AND k.estado = 'aprobado')
  OR (u.rol = 'restaurante' AND EXISTS (SELECT 1 FROM restaurantes rs WHERE rs.dueno_id = u.id AND rs.estado = 'aprobado')), 0)`;

/**
 * Cuántas cuentas reales viven en cada lugar de los estados pedidos (sin las de prueba ni las nuestras).
 * Por el índice `usuarios_lugar_estado` (rol, país, estado): solo las cuentas con lugar.
 */
export async function conteosPorLugar(
  db: D1Database,
  pais: string,
  estados: string[],
): Promise<ConteoLugar[]> {
  if (!estados.length) return [];
  const { results } = await db
    .prepare(
      `SELECT u.lugar_estado AS estado, u.lugar_municipio AS municipio, u.lugar_ciudad AS ciudad,
              SUM(u.rol = 'cliente') AS clientes, SUM(u.rol = 'repartidor') AS conductores,
              SUM(u.rol = 'restaurante') AS comercios,
              SUM(${VERIFICADO}) AS verificados,
              SUM(u.rol IN ('repartidor', 'restaurante') AND NOT ${VERIFICADO}
                  AND COALESCE(k.estado, '') <> 'rechazado') AS pendientes
         FROM usuarios u LEFT JOIN kyc k ON k.usuario_id = u.id
        WHERE u.rol IN ('cliente', 'repartidor', 'restaurante') AND u.lugar_pais = ?
          AND u.lugar_estado IN (${estados.map(() => '?').join(', ')})
          AND u.lugar_id IS NOT NULL AND u.activo = 1 AND NOT ${SQL_CUENTA_INTERNA('u')}
        GROUP BY u.lugar_estado, u.lugar_municipio, u.lugar_ciudad LIMIT 5000`,
    )
    .bind(pais, ...estados)
    .all<ConteoLugar>();
  return results.map((r) => ({
    estado: r.estado,
    municipio: r.municipio,
    ciudad: r.ciudad,
    clientes: Number(r.clientes ?? 0),
    conductores: Number(r.conductores ?? 0),
    comercios: Number(r.comercios ?? 0),
    verificados: Number(r.verificados ?? 0),
    pendientes: Number(r.pendientes ?? 0),
  }));
}

/** La tabla de penetración de esas ciudades (un conteo por país). */
export async function tablaPenetracion(db: D1Database, ciudades: CiudadCatalogo[]) {
  const porPais = new Map<string, Set<string>>();
  for (const c of ciudades)
    porPais.set(c.pais, (porPais.get(c.pais) ?? new Set()).add(c.estadoCodigo));
  const conteos = (
    await Promise.all(
      [...porPais].map(([pais, estados]) => conteosPorLugar(db, pais, [...estados])),
    )
  ).flat();
  return penetracionPorCiudad(ciudades, conteos);
}

/**
 * C-CIUDADES-MUNICIPIOS en Verificaciones: la condición SQL (sobre `u`) de las cuentas que viven en esa
 * ciudad del catálogo, con la MISMA regla de la tabla (`ciudadDeLugar`). null = la ciudad no existe.
 */
export async function condicionCiudadCatalogo(
  db: D1Database,
  ciudadId: string,
): Promise<{ sql: string; valores: unknown[] } | null> {
  const fila = await db
    .prepare(
      `SELECT id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id
         FROM ciudades_catalogo WHERE id = ?`,
    )
    .bind(ciudadId)
    .first<FilaBase>();
  if (!fila) return null;
  const objetivo = aCiudad(fila);
  const delEstado = await leerCatalogo(db, { estado: objetivo.estadoCodigo });
  const { results } = await db
    .prepare(
      `SELECT DISTINCT u.lugar_municipio AS municipio, u.lugar_ciudad AS ciudad FROM usuarios u
        WHERE u.rol IN ('cliente', 'repartidor', 'restaurante') AND u.lugar_pais = ? AND u.lugar_estado = ?
          AND u.lugar_id IS NOT NULL AND u.lugar_municipio IS NOT NULL LIMIT 3000`,
    )
    .bind(objetivo.pais, objetivo.estadoCodigo)
    .all<{ municipio: string; ciudad: string | null }>();
  const pares = results.filter(
    (r) =>
      ciudadDeLugar(delEstado, objetivo.estadoCodigo, r.municipio, r.ciudad)?.id === objetivo.id,
  );
  if (!pares.length) return { sql: '0', valores: [] };
  return {
    sql: `(u.lugar_pais = ? AND u.lugar_estado = ? AND (${pares
      .map(() => '(u.lugar_municipio = ? AND u.lugar_ciudad IS ?)')
      .join(' OR ')}))`,
    valores: [
      objetivo.pais,
      objetivo.estadoCodigo,
      ...pares.flatMap((p) => [p.municipio, p.ciudad]),
    ],
  };
}

function alcanceDe(c: Ctx): Alcance | null {
  const a = accesoDe(c);
  return a && !alcanceEsTotal(a.alcance) ? a.alcance : null;
}

function exigirAlcanceTotal(c: Ctx) {
  if (alcanceDe(c))
    throw new ErrorDatos(
      'El catálogo de ciudades es de toda la empresa: lo cambia alguien con alcance total.',
      'permiso',
      403,
    );
}

const estadoQuery = z.string().trim().toUpperCase().max(3).optional().catch(undefined);

ciudadesCatalogoRutas.get('/admin/ciudades-catalogo', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const al = alcanceDe(c);
  const ciudades = await leerCatalogo(db, {
    estado: estadoQuery.parse(c.req.query('estado')),
    zonas: al?.zonas ?? null,
    paises: al?.paises ?? null,
  });
  // `solo=lista`: solo las ciudades (el filtro de Verificaciones), sin contar a nadie.
  const soloLista = c.req.query('solo') === 'lista';
  const [filas, zonas, estados] = await Promise.all([
    soloLista ? ciudades : tablaPenetracion(db, ciudades),
    db
      .prepare('SELECT id, nombre, pais FROM zonas ORDER BY pais, nombre LIMIT 500')
      .all<{ id: string; nombre: string; pais: string }>(),
    db
      .prepare(
        'SELECT pais, estado_codigo AS codigo, estado AS nombre, COUNT(*) AS ciudades FROM ciudades_catalogo GROUP BY pais, estado_codigo ORDER BY estado',
      )
      .all<{ pais: string; codigo: string; nombre: string; ciudades: number }>(),
  ]);
  c.header('Cache-Control', 'no-store');
  return c.json({ ciudades: filas, zonas: zonas.results, estados: estados.results });
});

/**
 * Guarda (inserta o actualiza) las ciudades. `ejeManda`: el eje escrito reemplaza al guardado aunque
 * venga vacío (el formulario de una ciudad). Al importar un archivo, un eje vacío NO borra el que ya
 * tenía la ciudad: un archivo sin la columna «eje» no deshace lo que el equipo escribió en el panel.
 */
async function guardar(db: D1Database, ciudades: CiudadCatalogo[], por: string, ejeManda = false) {
  if (!ciudades.length) return { nuevas: 0, actualizadas: 0 };
  const ids = ciudades.map((x) => x.id);
  const { results: ya } = await db
    .prepare(`SELECT id FROM ciudades_catalogo WHERE id IN (${ids.map(() => '?').join(', ')})`)
    .bind(...ids)
    .all<{ id: string }>();
  const existentes = new Set(ya.map((x) => x.id));
  await db.batch(
    ciudades.map((x) =>
      db
        .prepare(
          `INSERT INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET ciudad = excluded.ciudad, municipio = excluded.municipio,
             estado = excluded.estado, habitantes = excluded.habitantes, prioridad = excluded.prioridad,
             eje = CASE WHEN ?12 = 1 OR excluded.eje <> '' THEN excluded.eje ELSE ciudades_catalogo.eje END,
             zona_id = excluded.zona_id, actualizado_por = excluded.actualizado_por,
             actualizado_en = datetime('now')
           WHERE ciudad <> excluded.ciudad OR municipio <> excluded.municipio OR habitantes <> excluded.habitantes
             OR prioridad <> excluded.prioridad OR zona_id IS NOT excluded.zona_id
             OR ((?12 = 1 OR excluded.eje <> '') AND ciudades_catalogo.eje <> excluded.eje)`,
        )
        .bind(
          x.id,
          x.pais,
          x.estadoCodigo,
          x.estado,
          x.ciudad,
          x.municipio,
          x.habitantes,
          x.prioridad,
          x.eje,
          x.zonaId,
          por,
          ejeManda ? 1 : 0,
        ),
    ),
  );
  const nuevas = ciudades.filter((x) => !existentes.has(x.id)).length;
  return { nuevas, actualizadas: ciudades.length - nuevas };
}

const cuerpoImportar = z.object({
  ciudades: z.unknown(),
  zonaId: z.string().trim().max(40).nullable().optional(),
  pais: z.string().trim().toUpperCase().length(2).optional(),
});

ciudadesCatalogoRutas.post('/admin/ciudades-catalogo/importar', async (c) => {
  const u = exigir(c, 'admin');
  exigirAlcanceTotal(c);
  const d = await leerCuerpo(c, cuerpoImportar);
  const leido = leerImportacionCiudades(d.ciudades, {
    pais: d.pais ?? 'VE',
    zonaPorDefecto: d.zonaId || null,
  });
  if (!leido.ciudades.length)
    throw new ErrorDatos(
      leido.errores[0]?.error ?? 'El archivo no trae ninguna ciudad.',
      'ciudades',
      422,
    );
  const r = await guardar(base(c), leido.ciudades, u.id);
  return c.json({ ...r, errores: leido.errores });
});

const cuerpoCiudad = z.object({
  estado: z.string(),
  ciudad: z.string(),
  municipio: z.string(),
  habitantes_estimados: z.number(),
  prioridad: z.number(),
  zona_id: z.string().max(40).nullable().optional(),
  eje: z.string().max(120).nullable().optional(),
  pais: z.string().trim().toUpperCase().length(2).optional(),
});

function ciudadValida(d: z.infer<typeof cuerpoCiudad>): CiudadCatalogo {
  const r = leerFilaCiudad(d, { pais: d.pais ?? 'VE' });
  if (!r.ok) throw new ErrorDatos(r.error, 'ciudad', 422);
  return r.ciudad;
}

ciudadesCatalogoRutas.post('/admin/ciudades-catalogo', async (c) => {
  const u = exigir(c, 'admin');
  exigirAlcanceTotal(c);
  const ciudad = ciudadValida(await leerCuerpo(c, cuerpoCiudad));
  const r = await guardar(base(c), [ciudad], u.id, true);
  return c.json({ ciudad, ...r }, r.nuevas ? 201 : 200);
});

ciudadesCatalogoRutas.put('/admin/ciudades-catalogo/:id', async (c) => {
  const u = exigir(c, 'admin');
  exigirAlcanceTotal(c);
  const db = base(c);
  const id = c.req.param('id');
  const ciudad = ciudadValida(await leerCuerpo(c, cuerpoCiudad));
  const antes = await db.prepare('SELECT id FROM ciudades_catalogo WHERE id = ?').bind(id).first();
  if (!antes) throw new ErrorDatos('Esa ciudad ya no está en el catálogo.', 'ciudad', 404);
  // Si cambió el nombre, el municipio o el estado, cambia su llave: se reemplaza la fila vieja.
  if (ciudad.id !== id) {
    const choca = await db
      .prepare('SELECT id FROM ciudades_catalogo WHERE id = ?')
      .bind(ciudad.id)
      .first();
    if (choca)
      throw new ErrorDatos('Ya hay otra ciudad con ese nombre en ese municipio.', 'ciudad', 409);
    await db.prepare('DELETE FROM ciudades_catalogo WHERE id = ?').bind(id).run();
  }
  await guardar(db, [ciudad], u.id, true);
  return c.json({ ciudad });
});

ciudadesCatalogoRutas.delete('/admin/ciudades-catalogo/:id', async (c) => {
  exigir(c, 'admin');
  exigirAlcanceTotal(c);
  const r = await base(c)
    .prepare('DELETE FROM ciudades_catalogo WHERE id = ?')
    .bind(c.req.param('id'))
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Esa ciudad ya no está en el catálogo.', 'ciudad', 404);
  return c.json({ ok: true });
});

// ───────────────────────────── El Gerente de Zona ─────────────────────────────

/** Las zonas que dirige la cuenta del Gerente (una o varias, C-GERENTE-VARIAS-ZONAS). */
async function zonasDelGerente(db: D1Database, usuarioId: string | null): Promise<string[]> {
  if (!usuarioId) return [];
  const { results } = await db
    .prepare('SELECT DISTINCT zona_id FROM gerentes_zona WHERE usuario_id = ? AND fin_en IS NULL')
    .bind(usuarioId)
    .all<{ zona_id: string }>();
  return results.map((r) => r.zona_id);
}

ciudadesCatalogoRutas.get('/agent/cities', async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  if (a.operador) return c.json({ ciudades: [] });
  const zonas = (await zonasDelGerente(db, a.usuario_id ?? null)).filter((z) => z === a.zona_id);
  if (!zonas.length) throw new ErrorDatos('Esta tabla es del Gerente de Zona.', 'permiso', 403);
  const ciudades = await leerCatalogo(db, { zonas });
  c.header('Cache-Control', 'no-store');
  return c.json({ ciudades: await tablaPenetracion(db, ciudades) });
});
