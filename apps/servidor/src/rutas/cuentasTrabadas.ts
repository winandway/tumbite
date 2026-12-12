import { etiquetarDesconexion, leerHistorialConexion } from '../historialConexion';
import { Hono } from 'hono';
import { alcanceEsTotal } from '@tumbite/compartido';
import { accesoDe, alcanceObjetoSql } from '../accesoInterno';
import { listarCuentasTrabadas, revisarConductor } from '../cuentasTrabadas';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { devolverReservasViaje } from '../finanzas/conductor';
import { cambiarEstadoViaje } from '../operaciones';
import { liberarRegalo } from '../regalosDivoox';
import { liberarSaldoViaje } from '../saldoCliente';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos } from '../validar';
import { soltarCobroViaje } from '../viajesCobro';
import {
  esquemaAjustesTrabadas,
  guardarAjustesTrabadas,
  leerAjustesTrabadas,
} from '../trabadasAjustes';
import { comprobarTrabadas, listarDestrabadas } from '../trabadasAuto';

/**
 * C-CUENTAS-TRABADAS (8 dic 2026) — todos los países. «Cuentas trabadas» del superadmin: la lista que
 * llena el reloj cada hora (cuentasTrabadas.ts), con el alcance de quien mira, y las acciones que
 * arreglan cada motivo. Cada acción vuelve a mirar al conductor al terminar (el número baja solo) y
 * queda en la auditoría.
 *
 * - «Volver a revisar»: lo mira ahora (por si ya se arregló).
 * - «Desconectarlo»: el que está conectado y no ve las ofertas deja de tragárselas.
 * - «Cerrar el viaje trabado»: un viaje asignado o con «Llegué» de hace horas se cancela como
 *   soporte, sin cargo; lo apartado (reservas, regalo, saldo, autorización de tarjeta) vuelve igual
 *   que en una cancelación. Un viaje EN CURSO no se cierra desde aquí: se revisa en su ficha.
 */
export const cuentasTrabadasRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

cuentasTrabadasRutas.get('/admin/cuentas-trabadas', async (c) => {
  exigir(c, 'admin');
  const al = alcanceObjetoSql(accesoDe(c), 'repartidor', 't.conductor_id');
  const db = base(c);
  const filtro = { sql: al.sql, valores: al.valores };
  // C-TRABADAS-AUTO: con la lista van los que se destrabaron solos esta semana y los ajustes.
  const [lista, destrabadas, ajustes] = await Promise.all([
    listarCuentasTrabadas(db, filtro),
    listarDestrabadas(db, filtro),
    leerAjustesTrabadas(db),
  ]);
  c.header('Cache-Control', 'private, no-store');
  return c.json({ cuentas: lista, destrabadas, ajustes });
});

/**
 * C-TRABADAS-AUTO: la comprobación. Con las cuentas trabadas de ahora, a cuántos les llega el aviso
 * solo (por WhatsApp o por la app) y cuántos van directo a una persona. Solo lee.
 */
cuentasTrabadasRutas.get('/admin/cuentas-trabadas/comprobacion', async (c) => {
  exigir(c, 'admin');
  const al = alcanceObjetoSql(accesoDe(c), 'repartidor', 't.conductor_id');
  c.header('Cache-Control', 'private, no-store');
  return c.json(await comprobarTrabadas(base(c), { sql: al.sql, valores: al.valores }));
});

/**
 * C-TRABADAS-AUTO: los ajustes del automático (avisos encendidos, desconectar solo y cuántas ofertas
 * seguidas sin respuesta desconectan). Es de toda la empresa: alcance total, y queda en la auditoría.
 */
cuentasTrabadasRutas.put('/admin/viajes/trabadas-ajustes', async (c) => {
  const u = exigir(c, 'admin');
  const acceso = accesoDe(c);
  if (acceso && !alcanceEsTotal(acceso.alcance))
    throw new ErrorDatos(
      'Esto es de toda la empresa: lo cambia alguien con alcance total.',
      'permiso',
      403,
    );
  const nuevo = esquemaAjustesTrabadas.safeParse(await c.req.json().catch(() => null));
  if (!nuevo.success)
    throw new ErrorDatos('Revisa los ajustes: el umbral va de 2 a 10 ofertas seguidas.');
  const db = base(c);
  const antes = await leerAjustesTrabadas(db);
  await guardarAjustesTrabadas(db, nuevo.data);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      u.id,
      'trabadas_auto.ajustes',
      'config:trabadas_auto',
      JSON.stringify(antes),
      JSON.stringify(nuevo.data),
    )
    .run();
  return c.json({ ok: true, ajustes: nuevo.data });
});

/**
 * C-HISTORIAL-DESCONEXIONES: las desconexiones y los avisos «¿Sigues conectado?» de las últimas 72
 * horas, con motivo, origen y versión de la app, en el alcance de quien mira. Solo lee (por índice).
 */
cuentasTrabadasRutas.get('/admin/historial-conexion', async (c) => {
  exigir(c, 'admin');
  const filtro = alcanceObjetoSql(accesoDe(c), 'repartidor', 'h.conductor_id');
  c.header('Cache-Control', 'private, no-store');
  return c.json({ eventos: await leerHistorialConexion(base(c), { filtro }) });
});

async function auditar(
  db: D1Database,
  actor: string,
  accion: string,
  objeto: string,
  despues: unknown,
) {
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(actor, accion, objeto, '{}', JSON.stringify(despues))
    .run();
}

cuentasTrabadasRutas.post('/admin/repartidores/:id/trabada/revisar', async (c) => {
  exigir(c, 'admin');
  const motivos = await revisarConductor(base(c), c.req.param('id'));
  return c.json({ ok: true, motivos });
});

cuentasTrabadasRutas.post('/admin/repartidores/:id/trabada/desconectar', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const r = await db
    .prepare(
      `UPDATE repartidores SET conectado = 0
        WHERE usuario_id = ?1 AND conectado = 1
          AND NOT EXISTS (SELECT 1 FROM conductor_ocupacion o WHERE o.conductor_id = ?1)`,
    )
    .bind(id)
    .run();
  if (!Number(r.meta?.changes ?? 0))
    throw new ErrorDatos(
      'No está conectado, o tiene un viaje o pedido en curso: no se desconecta desde aquí.',
      undefined,
      409,
    );
  await db.batch([
    db
      .prepare(
        "INSERT INTO conductor_desconexiones (id, conductor_id, motivo) VALUES (?, ?, 'equipo')",
      )
      .bind(nuevoId(), id),
    etiquetarDesconexion(db, id, 'equipo', 'equipo'),
  ]);
  await auditar(db, u.id, 'conductor.desconectar_trabado', `repartidor:${id}`, { conectado: 0 });
  return c.json({ ok: true, motivos: await revisarConductor(db, id) });
});

cuentasTrabadasRutas.post('/admin/repartidores/:id/trabada/cerrar-viaje', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const t = await db
    .prepare(
      `SELECT t.referencia AS op, v.estado, v.metodo_pago FROM cuentas_trabadas t
         JOIN viajes v ON v.operacion_id = t.referencia
         JOIN operaciones o ON o.id = t.referencia AND o.conductor_id = t.conductor_id
        WHERE t.conductor_id = ? AND t.motivo = 'viaje_trabado' AND t.resuelta_en IS NULL`,
    )
    .bind(id)
    .first<{ op: string; estado: string; metodo_pago: string | null }>();
  if (!t) throw new ErrorDatos('Este conductor ya no tiene un viaje trabado.', undefined, 409);
  if (t.estado !== 'asignado' && t.estado !== 'conductor_llego')
    throw new ErrorDatos(
      'El viaje está en curso: ciérralo desde su ficha, con lo que cobró el conductor.',
      undefined,
      409,
    );
  // C-AVISOS-VIAJE: sin aviso — el viaje lleva horas abierto sin moverse y el equipo llama al
  // conductor antes de cerrarlo; nadie está esperando ese viaje en la app.
  const ok = await cambiarEstadoViaje(db, {
    operacionId: t.op,
    desde: t.estado,
    hacia: 'cancelado',
    actor: 'soporte',
    actorId: u.id,
    clave: `soporte-trabado:${t.op}`,
    motivo: 'cancelado_por_soporte_trabado',
  });
  if (!ok) throw new ErrorDatos('El viaje cambió. Vuelve a revisar.', undefined, 409);
  // Lo apartado vuelve igual que cuando cancela el pasajero, pero sin cargo para nadie.
  await devolverReservasViaje(db, t.op, 'cancelado_por_soporte');
  await liberarRegalo(db, t.op, 'cancelado_por_soporte');
  await liberarSaldoViaje(db, t.op, 'cancelado_por_soporte');
  if (t.metodo_pago === 'tarjeta') await soltarCobroViaje(c.env, db, t.op, 0);
  await auditar(db, u.id, 'viaje.cerrar_trabado', `viaje:${t.op}`, {
    estado: 'cancelado',
    conductor: id,
  });
  return c.json({ ok: true, motivos: await revisarConductor(db, id) });
});
