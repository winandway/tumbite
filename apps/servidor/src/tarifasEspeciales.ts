import { Hono } from 'hono';
import { z } from 'zod';
import { alcanceEsTotal, instanteLocal, type DesgloseViaje } from '@tumbite/compartido';
import type { Env } from './env';
import { celdaDeZona } from './celdas';
import { nuevoId } from './cripto';
import { base, exigir, type Ctx, type Variables } from './sesion';
import { ErrorDatos, leerCuerpo } from './validar';

export const tarifasEspeciales = new Hono<{ Bindings: Env; Variables: Variables }>();
type Especial = { id: string; porcentaje: number };
export function aplicarEspecial(d: DesgloseViaje, e: Especial): DesgloseViaje {
  const monto = Math.round((d.total * e.porcentaje) / 100);
  return { ...d, total: d.total + monto, especial: { ...e, monto } };
}
/**
 * C-TARIFAS-ESPECIALES. Las órdenes de Venezuela, incluidas las de zona, tienen
 * una única fuente. El alta condicional y la cancelación deben ver las mismas filas
 * que la cotización, aunque el viaje viva en la base de un estado.
 */
export function baseDeEspeciales(env: Pick<Env, 'CELDA' | 'DB_CENTRAL'>, db: D1Database) {
  if (!env.CELDA?.startsWith('VE-')) return db;
  if (!env.DB_CENTRAL)
    throw new ErrorDatos('La base de datos no está disponible en este momento.', undefined, 503);
  return env.DB_CENTRAL;
}

export function ordenEspecial(db: D1Database, zona: string, cuando: Date) {
  return db
    .prepare(
      'SELECT id, porcentaje, nacional, pais FROM tarifas_especiales WHERE zona=? AND cancelada IS NULL AND fin>?2 AND inicio<=?2 LIMIT 1',
    )
    .bind(zona, cuando.getTime())
    .first<Especial & { nacional: number; pais: string }>();
}

export function especialDeServicio(
  orden: Awaited<ReturnType<typeof ordenEspecial>>,
  servicio: string,
): Especial | null {
  if (!orden) return null;
  if (orden.pais === 'VE' && orden.nacional === 1 && servicio !== 'moto' && servicio !== 'carro')
    return null;
  return { id: orden.id, porcentaje: orden.porcentaje };
}

export async function vigenteEspecial(
  db: D1Database,
  zona: string,
  cuando: Date,
  servicio: string,
) {
  return especialDeServicio(await ordenEspecial(db, zona, cuando), servicio);
}
type Zona = { id: string; nombre: string; pais: string; tz: string };
async function acceso(c: Ctx, nacional: boolean) {
  const u = nacional ? exigir(c, 'admin') : exigir(c);
  if (
    nacional &&
    (c.env.CELDA?.startsWith('VE-') ||
      !u.interno?.permisos.includes('viajes.tarifas_especiales') ||
      !alcanceEsTotal(u.interno.alcance))
  )
    throw new ErrorDatos('Se requiere acceso nacional.', undefined, 403);
  // Las autorizaciones del gerente se verifican en su propia base.
  const local = base(c);
  const q = local.prepare(
    'SELECT id,nombre,pais,zona_horaria AS tz FROM zonas WHERE activa=1' +
      (nacional
        ? ''
        : ' AND id IN (SELECT zona_id FROM gerentes_zona WHERE usuario_id=? AND fin_en IS NULL)') +
      ' ORDER BY nombre',
  );
  const { results: permitidas } = await (nacional ? q : q.bind(u.id)).all<Zona>();
  const db = baseDeEspeciales(c.env, local);
  let zonas = permitidas;
  if (c.env.CELDA?.startsWith('VE-')) {
    // Revalidar en el catálogo oficial solo las zonas asignadas. Una asignación
    // antigua o de otro estado nunca da permiso sobre su historial ni sus altas.
    const { results } = await db
      .prepare(
        "SELECT id,nombre,pais,zona_horaria AS tz,region FROM zonas WHERE activa=1 AND pais='VE' AND id IN (SELECT value FROM json_each(?)) ORDER BY nombre",
      )
      .bind(JSON.stringify(permitidas.map((z) => z.id)))
      .all<Zona & { region: string | null }>();
    zonas = results
      .filter((z) => celdaDeZona(z.id, z.region) === c.env.CELDA)
      .map(({ id, nombre, pais, tz }) => ({ id, nombre, pais, tz }));
  }
  if (!zonas.length) throw new ErrorDatos('No tienes zonas activas.', undefined, 403);
  return { db, u, zonas };
}
const fecha = z.iso.datetime({ local: true, precision: -1 }).refine((x) => x.length === 16);
function instante(valor: string, tz: string) {
  const d = instanteLocal(valor.slice(0, 10), valor.slice(11), tz);
  const partes = new Intl.DateTimeFormat('sv-SE', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(d)
    .replace(' ', 'T');
  if (partes !== valor)
    throw new ErrorDatos('Hora local inexistente. Elige otra hora.', undefined, 422);
  return d.getTime();
}
// No afecta el historial, las cotizaciones vigentes ni la cancelación.
function puedeProgramar(c: Ctx, nacional: boolean) {
  return (nacional ? c.env.TARIFAS_ESPECIALES_NACIONAL : c.env.TARIFAS_ESPECIALES_ZONA) === '1';
}
async function listar(c: Ctx, nacional: boolean) {
  const { db, zonas } = await acceso(c, nacional);
  const historial = await db
    .prepare(
      `SELECT t.id,t.pais,t.nacional,t.porcentaje,t.inicio,t.fin,t.cancelada,t.creada,
 CASE WHEN t.nacional THEN NULL ELSE t.zona END AS zona,z.zona_horaria AS tz,
 a.nombre AS autor,b.nombre AS cancelo, count(*) AS cantidad
 FROM tarifas_especiales t JOIN zonas z ON z.id=t.zona
 LEFT JOIN usuarios a ON a.id=t.autor LEFT JOIN usuarios b ON b.id=t.cancelo
 WHERE t.zona IN (SELECT value FROM json_each(?))
 GROUP BY t.id,t.inicio,t.fin,z.zona_horaria ORDER BY (t.cancelada IS NULL AND t.fin>?) DESC,t.creada DESC`,
    )
    .bind(JSON.stringify(zonas.map((x) => x.id)), Date.now())
    .all();
  return c.json({
    zonas,
    puedeProgramar: puedeProgramar(c, nacional),
    historial: historial.results,
    ahora: Date.now(),
  });
}
async function crear(c: Ctx, nacional: boolean) {
  const { db, u, zonas } = await acceso(c, nacional);
  if (!puedeProgramar(c, nacional))
    throw new ErrorDatos('La programación de aumentos está desactivada.', undefined, 403);
  const d = await leerCuerpo(
    c,
    z
      .object({
        pais: z.string().optional(),
        zona: z.string().optional(),
        porcentaje: z.number().int().min(1).max(100),
        desde: fecha.optional(),
        hasta: fecha,
      })
      .strict(),
  );
  const elegidas = zonas.filter((z) =>
    nacional ? z.pais === d.pais && !d.zona : z.id === d.zona && !d.pais,
  );
  if (!elegidas.length) throw new ErrorDatos('Revisa el alcance de la tarifa.', undefined, 403);
  const ahora = Date.now(),
    id = nuevoId();
  const filas = elegidas.map((z) => {
    const inicio = d.desde ? instante(d.desde, z.tz) : ahora;
    const fin = instante(d.hasta, z.tz);
    if (inicio < ahora || fin <= inicio)
      throw new ErrorDatos(
        'Revisa el inicio y el fin en la hora local de cada ciudad.',
        undefined,
        422,
      );
    return { zona: z.id, inicio, fin };
  });
  // Un solo INSERT condicional para que dos solicitudes concurrentes no se superpongan.
  const r = await db
    .prepare(
      `WITH nuevas AS (SELECT value->>'zona' zona,value->>'inicio' inicio,value->>'fin' fin FROM json_each(?))
 INSERT INTO tarifas_especiales (id,zona,pais,nacional,porcentaje,inicio,fin,autor,creada)
 SELECT ?,zona,?,?,?,inicio,fin,?,? FROM nuevas WHERE NOT EXISTS (
 SELECT 1 FROM nuevas n JOIN tarifas_especiales t ON n.zona=t.zona
 WHERE t.cancelada IS NULL AND n.inicio<t.fin AND n.fin>t.inicio)`,
    )
    .bind(JSON.stringify(filas), id, elegidas[0]!.pais, Number(nacional), d.porcentaje, u.id, ahora)
    .run();
  if (!r.meta.changes)
    throw new ErrorDatos(
      'Ya existe una tarifa especial en ese horario. Revisa las fechas.',
      undefined,
      409,
    );
  return c.json({ id, zonas: filas.length }, 201);
}
async function cancelar(c: Ctx, nacional: boolean) {
  const { db, u, zonas } = await acceso(c, nacional);
  const { id } = await leerCuerpo(c, z.object({ id: z.string().min(1) }));
  const r = await db
    .prepare(
      `UPDATE tarifas_especiales SET cancelada=?1,cancelo=?2 WHERE id=?3 AND cancelada IS NULL AND fin>?1 AND (?4=1 OR (nacional=0 AND zona IN (SELECT value FROM json_each(?5))))`,
    )
    .bind(Date.now(), u.id, id, Number(nacional), JSON.stringify(zonas.map((z) => z.id)))
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Tarifa no disponible para cancelar.', undefined, 409);
  return c.json({ ok: true });
}
tarifasEspeciales.get('/admin/tarifas-especiales', (c) => listar(c, true));
tarifasEspeciales.post('/admin/tarifas-especiales', (c) => crear(c, true));
tarifasEspeciales.post('/admin/tarifas-especiales/cancelar', (c) => cancelar(c, true));
tarifasEspeciales.get('/gerente-zona/tarifas-especiales', (c) => listar(c, false));
tarifasEspeciales.post('/gerente-zona/tarifas-especiales', (c) => crear(c, false));
tarifasEspeciales.post('/gerente-zona/tarifas-especiales/cancelar', (c) => cancelar(c, false));
