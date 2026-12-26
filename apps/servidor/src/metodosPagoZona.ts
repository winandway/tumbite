import { Hono } from 'hono';
import { z } from 'zod';
import { METODOS_PAGO_VIAJE, type MetodoPagoViaje, perfilPasajeros } from '@tumbite/compartido';
import type { Env } from './env';

import { type Variables, base, exigir } from './sesion';
import { ErrorDatos, leerCuerpo } from './validar';

/**
 * C-METODOS-PAGO-POR-ZONA (26 dic 2026, Richard por Gerencia, para poder abrir Carro en Novi solo con
 * efectivo) — todos los países.
 *
 * Las formas de pago de un viaje salen del perfil del país (`perfilPasajeros`). Aquí una ciudad puede
 * APAGAR alguna de las de su país (nunca sumar una que su país no tiene): por ejemplo, la tarjeta
 * mientras no esté probada de punta a punta en esa ciudad. Lo apagado no se ofrece en la cotización
 * ni se acepta al pedir, tampoco en los viajes fijos. Siempre queda al menos una encendida.
 *
 * Solo se guardan las apagadas (`metodos_pago_zona.activo = 0`): una ciudad sin filas cobra como su
 * país, igual que antes.
 */
const esMetodo = (m: string): m is MetodoPagoViaje =>
  (METODOS_PAGO_VIAJE as readonly string[]).includes(m);

/** Las formas de pago que un viaje ofrece en esa ciudad: las de su país menos las apagadas ahí. */
export async function metodosPagoDeZona(
  db: D1Database,
  zona: { id: string; pais: string | null | undefined } | null | undefined,
): Promise<MetodoPagoViaje[]> {
  const delPais = [...perfilPasajeros(zona?.pais).metodosPago];
  if (!zona?.id) return delPais;
  const { results } = await db
    .prepare('SELECT metodo FROM metodos_pago_zona WHERE zona_id = ? AND activo = 0')
    .bind(zona.id)
    .all<{ metodo: string }>();
  if (!results.length) return delPais;
  const apagados = new Set(results.map((r) => r.metodo));
  const quedan = delPais.filter((m) => !apagados.has(m));
  // Nunca una ciudad sin forma de pago: si los datos quedaran así, vale lo del país.
  return quedan.length ? quedan : delPais;
}

async function vistaAdmin(db: D1Database, zona: { id: string; pais: string }) {
  const delPais = [...perfilPasajeros(zona.pais).metodosPago];
  const activos = new Set(await metodosPagoDeZona(db, zona));
  return {
    zonaId: zona.id,
    pais: zona.pais,
    metodos: delPais.map((m) => ({ metodo: m, activo: activos.has(m) })),
  };
}

const zonaDe = async (db: D1Database, id: string) => {
  const f = await db
    .prepare('SELECT id, pais FROM zonas WHERE id = ?')
    .bind(id)
    .first<{ id: string; pais: string }>();
  if (!f) throw new ErrorDatos('Esa zona no existe.', undefined, 404);
  return f;
};

/**
 * Escribe el cambio y su anotación en la bitácora del equipo, juntos. «Al menos una encendida» va
 * DENTRO de la sentencia que apaga: dos apagados a la vez no pueden dejar la ciudad sin ninguna (el
 * segundo no escribe). Devuelve si el cambio quedó hecho.
 */
export async function escribirMetodoPago(
  db: D1Database,
  zona: { id: string; pais: string },
  metodo: MetodoPagoViaje,
  activo: boolean,
  actorId: string,
  estabaActivo: boolean,
): Promise<boolean> {
  const otros = perfilPasajeros(zona.pais).metodosPago.filter((m) => m !== metodo);
  const puerta = activo
    ? '1 = 1'
    : `(SELECT COUNT(*) FROM metodos_pago_zona WHERE zona_id = ?1 AND activo = 0
          AND metodo IN (${otros.map((_, i) => `?${i + 5}`).join(', ') || 'NULL'})) < ${otros.length}`;
  const valor = activo ? 1 : 0;
  const [cambio] = await db.batch([
    db
      .prepare(
        `INSERT INTO metodos_pago_zona (zona_id, metodo, activo, actualizado_por)
         SELECT ?1, ?2, ?3, ?4 WHERE ${puerta}
         ON CONFLICT (zona_id, metodo) DO UPDATE SET activo = excluded.activo,
           actualizado_en = datetime('now'), actualizado_por = excluded.actualizado_por`,
      )
      .bind(zona.id, metodo, valor, actorId, ...(activo ? [] : otros)),
    // La anotación solo entra si el cambio quedó escrito (misma transacción).
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         SELECT ?1, 'zona.metodo_pago', ?2, ?3, ?4
          WHERE EXISTS (SELECT 1 FROM metodos_pago_zona WHERE zona_id = ?2 AND metodo = ?5 AND activo = ?6)`,
      )
      .bind(
        actorId,
        zona.id,
        JSON.stringify({ metodo, activo: estabaActivo }),
        JSON.stringify({ metodo, activo }),
        metodo,
        valor,
      ),
  ]);
  return Boolean(cambio?.meta.changes);
}

export const metodosPagoZona = new Hono<{ Bindings: Env; Variables: Variables }>();

metodosPagoZona.get('/admin/zonas/:id/metodos-pago', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  return c.json(await vistaAdmin(db, await zonaDe(db, c.req.param('id'))));
});

metodosPagoZona.put('/admin/zonas/:id/metodos-pago', async (c) => {
  const yo = exigir(c, 'admin');
  const db = base(c);
  const zona = await zonaDe(db, c.req.param('id'));
  const d = await leerCuerpo(c, z.object({ metodo: z.string().max(20), activo: z.boolean() }));
  const delPais = perfilPasajeros(zona.pais).metodosPago;
  if (!esMetodo(d.metodo) || !delPais.includes(d.metodo))
    throw new ErrorDatos('Esa forma de pago no existe en el país de esta ciudad.', 'metodo', 422);
  const antes = await metodosPagoDeZona(db, zona);
  if (!d.activo && antes.includes(d.metodo) && antes.length === 1)
    throw new ErrorDatos(
      'La ciudad tiene que quedar con al menos una forma de pago encendida.',
      'metodo',
      409,
    );
  const hecho = await escribirMetodoPago(
    db,
    zona,
    d.metodo,
    d.activo,
    yo.id,
    antes.includes(d.metodo),
  );
  if (!hecho)
    throw new ErrorDatos(
      'La ciudad tiene que quedar con al menos una forma de pago encendida.',
      'metodo',
      409,
    );
  return c.json(await vistaAdmin(db, zona));
});
