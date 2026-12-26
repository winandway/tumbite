import { etiquetarDesconexion, leerHistorialConexion } from '../historialConexion';
import { Hono } from 'hono';
import { textoNoCarrera, alcanceEsTotal } from '@tumbite/compartido';
import { accesoDe, alcanceObjetoSql } from '../accesoInterno';
import { carreraDe, carrerasDe, mandarCarreraDePrueba } from '../carreraDePrueba';
import { idiomaDeLaPeticion } from '../mensajesEn';
import { listarCuentasTrabadas, revisarConductor } from '../cuentasTrabadas';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { devolverReservasViaje } from '../finanzas/conductor';
import { cambiarEstadoViaje } from '../operaciones';
import { alerta, liberarRegalo } from '../regalosDivoox';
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
import { vehiculosSinFotos } from '../vehiculoSinFotos';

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
  // C-CARRERA-DE-PRUEBA: cómo salió la última y si se le puede mandar otra. «Puede trabajar» ya lo dice la
  // lista (salvo el vehículo sin fotos, que todavía no puede); al mandarla se vuelve a comprobar.
  const sinPoder = new Set(
    lista
      .filter((x) => x.motivos.some((m) => m.motivo === 'vehiculo_sin_fotos'))
      .map((x) => x.conductorId),
  );
  const carreras = await carrerasDe(
    db,
    lista.map((x) => x.conductorId),
    (id) => (sinPoder.has(id) ? false : undefined),
  );
  c.header('Cache-Control', 'private, no-store');
  return c.json({
    cuentas: lista.map((x) => ({ ...x, carrera: carreras.get(x.conductorId) ?? null })),
    destrabadas,
    ajustes,
  });
});

/**
 * C-VEHICULO-SIN-FOTOS (26 dic 2026) — todos los países. La lista «Vehículo sin fotos»: los
 * conductores reales que guardaron su vehículo y no subieron la foto del frente, con su celular para
 * escribirles, dentro del alcance de quien mira. Solo lee.
 */
cuentasTrabadasRutas.get('/admin/vehiculos-sin-fotos', async (c) => {
  exigir(c, 'admin');
  const al = alcanceObjetoSql(accesoDe(c), 'repartidor', 'v.conductor_id');
  c.header('Cache-Control', 'private, no-store');
  return c.json({
    conductores: await vehiculosSinFotos(base(c), { sql: al.sql, valores: al.valores }),
  });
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
  const db = base(c);
  const antes = await leerAjustesTrabadas(db);
  const cuerpo: unknown = await c.req.json().catch(() => null);
  // Un panel abierto desde antes no manda la prueba automática: se queda como estaba, no se apaga sola.
  const nuevo = esquemaAjustesTrabadas.safeParse(
    cuerpo && typeof cuerpo === 'object'
      ? { pruebaAutomatica: antes.pruebaAutomatica, ...cuerpo }
      : cuerpo,
  );
  if (!nuevo.success)
    throw new ErrorDatos('Revisa los ajustes: el umbral va de 2 a 10 ofertas seguidas.');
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

/**
 * C-CARRERA-DE-PRUEBA: una oferta de prueba a UN conductor, por el mismo camino de una real, para saber
 * si le llega. No crea viaje ni mueve nada; aceptarla no cierra su caso. Cada envío queda en la auditoría.
 * Si no se puede mandar, la respuesta dice por qué (la misma razón que muestra el botón).
 */
cuentasTrabadasRutas.get('/admin/repartidores/:id/prueba-timbre', async (c) => {
  exigir(c, 'admin');
  c.header('Cache-Control', 'private, no-store');
  return c.json(await carreraDe(base(c), c.req.param('id')));
});

cuentasTrabadasRutas.post('/admin/repartidores/:id/prueba-timbre', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const r = await mandarCarreraDePrueba(c.env, db, {
    conductorId: id,
    origen: 'equipo',
    porId: u.id,
  });
  if (!r.ok) {
    const idioma = idiomaDeLaPeticion((n) => c.req.header(n));
    return c.json({ error: textoNoCarrera(r.motivo, idioma), motivo: r.motivo }, 409);
  }
  await auditar(db, u.id, 'conductor.carrera_de_prueba', `repartidor:${id}`, { prueba: r.id });
  return c.json({ ok: true, segundos: r.segundos, carrera: await carreraDe(db, id) });
});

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

/**
 * C-ESPERA-CON-TOPE: cierra como soporte un viaje que no empezó (asignado o con «Llegué»). Sin cargo
 * ni marca para nadie; lo apartado vuelve como en una cancelación y el conductor queda libre.
 *
 * `hecho` es lo que dice quien lo cierra: «el viaje sí se hizo» (el conductor llevó al pasajero y no
 * pudo iniciarlo, por ejemplo sin señal). NO se cobra ni se paga nada solo —sin recorrido medido no
 * hay con qué—: queda con su motivo propio y una alerta para que el equipo revise el pago entre los
 * dos y la comisión. Una propuesta de precio «desde aquí» que quedó pendiente se da por rechazada.
 */
export async function cerrarViajeSinEmpezar(
  env: Env,
  db: D1Database,
  p: {
    operacionId: string;
    actorId: string;
    hecho: boolean;
    /** Solo viajes de esta zona (el Gerente de Zona). */
    zonaId?: string;
    /** El texto del 409 cuando no hay nada que cerrar. */
    sinViaje?: string;
  },
) {
  const t = await db
    .prepare(
      `SELECT v.estado, v.metodo_pago, o.zona_id, o.conductor_id, q.total, q.moneda
         FROM viajes v JOIN operaciones o ON o.id = v.operacion_id
         LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
        WHERE v.operacion_id = ?`,
    )
    .bind(p.operacionId)
    .first<{
      estado: string;
      metodo_pago: string | null;
      zona_id: string | null;
      conductor_id: string | null;
      total: number | null;
      moneda: string | null;
    }>();
  if (!t || (p.zonaId && t.zona_id !== p.zonaId))
    throw new ErrorDatos(p.sinViaje ?? 'No encontramos ese viaje.', undefined, t ? 409 : 404);
  if (t.estado === 'en_curso')
    throw new ErrorDatos(
      'El viaje está en curso: ciérralo desde su ficha, con lo que cobró el conductor.',
      undefined,
      409,
    );
  if (t.estado !== 'asignado' && t.estado !== 'conductor_llego')
    throw new ErrorDatos(p.sinViaje ?? 'Este viaje ya está cerrado.', undefined, 409);
  // C-AVISOS-VIAJE: sin aviso — el viaje lleva rato abierto sin moverse y el equipo llama al
  // conductor antes de cerrarlo; nadie está esperando ese viaje en la app.
  const ok = await cambiarEstadoViaje(db, {
    operacionId: p.operacionId,
    desde: t.estado,
    hacia: 'cancelado',
    actor: 'soporte',
    actorId: p.actorId,
    clave: `soporte-trabado:${p.operacionId}`,
    motivo: p.hecho ? 'cerrado_por_soporte_viaje_hecho' : 'cancelado_por_soporte_trabado',
  });
  if (!ok) throw new ErrorDatos('El viaje cambió. Vuelve a revisar.', undefined, 409);
  // Lo apartado vuelve igual que cuando cancela el pasajero, pero sin cargo para nadie.
  await devolverReservasViaje(db, p.operacionId, 'cancelado_por_soporte');
  await liberarRegalo(db, p.operacionId, 'cancelado_por_soporte');
  await liberarSaldoViaje(db, p.operacionId, 'cancelado_por_soporte');
  if (t.metodo_pago === 'tarjeta') await soltarCobroViaje(env, db, p.operacionId, 0);
  await db
    .prepare(
      "UPDATE inicios_viaje SET precio_estado = 'rechazado' WHERE operacion_id = ? AND precio_estado = 'pendiente'",
    )
    .bind(p.operacionId)
    .run();
  if (p.hecho && t.conductor_id)
    await alerta(db, {
      tipo: 'viaje_hecho_sin_iniciar',
      operacionId: p.operacionId,
      conductorId: t.conductor_id,
      detalle: `El equipo cerró este viaje como HECHO sin que se pudiera iniciar en la app${
        t.total != null
          ? ` (precio acordado ${(t.total / 100).toFixed(2)} ${t.moneda ?? 'USD'}, ${t.metodo_pago ?? 'efectivo'})`
          : ''
      }. No se cobró ni se pagó nada automático: revisar el pago del pasajero al conductor y la comisión.`,
    });
  await auditar(db, p.actorId, 'viaje.cerrar_trabado', `viaje:${p.operacionId}`, {
    estado: 'cancelado',
    conductor: t.conductor_id,
    hecho: p.hecho,
    ...(p.zonaId ? { por: 'gerente_de_zona' } : {}),
  });
  return {
    ok: true,
    motivos: t.conductor_id ? await revisarConductor(db, t.conductor_id) : [],
  };
}

/**
 * El viaje trabado de un conductor de la lista de Cuentas trabadas. La usan el superadmin y, en su
 * ciudad (`zonaId`), el Gerente de Zona.
 */
export async function cerrarViajeTrabado(
  env: Env,
  db: D1Database,
  p: { conductorId: string; actorId: string; zonaId?: string; hecho?: boolean },
) {
  const sinViaje = 'Este conductor ya no tiene un viaje trabado.';
  const t = await db
    .prepare(
      `SELECT t.referencia AS op FROM cuentas_trabadas t
         JOIN operaciones o ON o.id = t.referencia AND o.conductor_id = t.conductor_id
        WHERE t.conductor_id = ? AND t.motivo = 'viaje_trabado' AND t.resuelta_en IS NULL`,
    )
    .bind(p.conductorId)
    .first<{ op: string }>();
  if (!t) throw new ErrorDatos(sinViaje, undefined, 409);
  return cerrarViajeSinEmpezar(env, db, {
    operacionId: t.op,
    actorId: p.actorId,
    hecho: p.hecho === true,
    sinViaje,
    ...(p.zonaId ? { zonaId: p.zonaId } : {}),
  });
}

/** Lo que eligió quien cierra: «el viaje sí se hizo». Sin cuerpo (paneles de antes) vale «no». */
export async function leerViajeHecho(c: { req: { json: () => Promise<unknown> } }) {
  const cuerpo = (await c.req.json().catch(() => null)) as { hecho?: unknown } | null;
  return cuerpo?.hecho === true;
}

cuentasTrabadasRutas.post('/admin/repartidores/:id/trabada/cerrar-viaje', async (c) => {
  const u = exigir(c, 'admin');
  return c.json(
    await cerrarViajeTrabado(c.env, base(c), {
      conductorId: c.req.param('id'),
      actorId: u.id,
      hecho: await leerViajeHecho(c),
    }),
  );
});

/**
 * C-ESPERA-CON-TOPE: el mismo cierre desde la ficha del viaje, sin esperar a que el reloj lo ponga
 * en la lista de trabadas. Solo viajes que no empezaron.
 */
cuentasTrabadasRutas.post('/admin/viajes/:id/cerrar-sin-empezar', async (c) => {
  const u = exigir(c, 'admin');
  return c.json(
    await cerrarViajeSinEmpezar(c.env, base(c), {
      operacionId: c.req.param('id'),
      actorId: u.id,
      hecho: await leerViajeHecho(c),
    }),
  );
});
