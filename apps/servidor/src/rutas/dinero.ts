import { Hono } from 'hono';
import { z } from 'zod';
import { CONFIG_DINERO_INICIAL, type ConfigDinero, retiroMinimo } from '@tumbite/compartido';
import type { Env } from '../env';
import { type Ctx, type Variables, base, exigir } from '../sesion';
import { crearStripe } from '../stripe';
import { crearCuentaConnect, paisDeCobros } from '../connectPaises';
import { pedirRetiro, procesarRetiro, retirosActivos } from '../retiros';
import { retiraConGerente } from '../retirosPagoMovilSalud';
import { liquidacionesParaRevisar, liquidar } from '../liquidaciones';
import { hacerOPedirAprobacion } from '../finanzas/controlDual';
import {
  absorbidoSinCobro,
  estadoAutorizacion,
  exigirRecobroEncendido,
} from '../autorizacionVencida';
import { ErrorDatos, leerCuerpo } from '../validar';

export const dinero = new Hono<{ Bindings: Env; Variables: Variables }>();

const centavos = z.number().int().min(0).max(100_000);
const pb = z.number().int().min(0).max(5000);
export const esquemaConfigDinero = z.object({
  comisionPb: z.object({ inicial: pb, crece: pb, elite: pb }),
  envioBase: centavos,
  envioKmIncluidos: z.number().min(0).max(50),
  envioPorKm: centavos,
  envioMaximo: centavos,
  servicioPb: pb,
  servicioMinimo: centavos,
  servicioMaximo: centavos,
  pedidoMinimo: centavos,
  cargoPedidoPequeno: centavos,
  pagoMinimoRepartidor: centavos,
  /** 0 = apagado. Lo fija Richard con el contador (Miami-Dade: 700 = 7 %). */
  impuestoPb: pb.optional().default(0),
});

/**
 * C-TOPES-PAIS: las tarifas de otro país, en SU moneda. Mismos campos y validación que la global,
 * con montos más altos (en pesos o bolívares 100 000 unidades se quedan cortas). La de EE. UU. no
 * cambia.
 */
const montoPais = z.number().int().min(0).max(1_000_000_000);
export const esquemaTarifasPais = esquemaConfigDinero.extend({
  envioBase: montoPais,
  envioPorKm: montoPais,
  envioMaximo: montoPais,
  servicioMinimo: montoPais,
  servicioMaximo: montoPais,
  pedidoMinimo: montoPais,
  cargoPedidoPequeno: montoPais,
  pagoMinimoRepartidor: montoPais,
});

export async function leerConfigDinero(db: D1Database): Promise<ConfigDinero> {
  const f = await db
    .prepare("SELECT valor FROM config WHERE clave = 'dinero'")
    .first<{ valor: string }>();
  if (!f) return CONFIG_DINERO_INICIAL;
  const r = esquemaConfigDinero.safeParse(JSON.parse(f.valor));
  if (!r.success) {
    console.error('config de dinero dañada: se usan los valores iniciales', r.error.issues);
    return CONFIG_DINERO_INICIAL;
  }
  return r.data;
}

// GET /datos/config-dinero vive en rutas/catalogo.ts (C-MONEDA-RECORRIDO): con ?restauranteId= da las
// tarifas del país de ese restaurante. Aquí no, porque tarifas.ts ya importa este archivo.

dinero.put('/admin/config-dinero', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaConfigDinero);
  if (d.servicioMinimo > d.servicioMaximo || d.envioBase > d.envioMaximo) {
    throw new ErrorDatos(
      'Revisa los mínimos y máximos: el mínimo no puede ser mayor que el máximo.',
    );
  }
  const antes = await leerConfigDinero(base(c));
  await base(c)
    .prepare(
      "INSERT INTO config (clave, valor) VALUES ('dinero', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')",
    )
    .bind(JSON.stringify(d))
    .run();
  await anotarCambioDinero(base(c), admin.id, 'config-dinero', antes, d);
  return c.json({ config: d });
});

// ---------- Billetera (restaurantes y repartidores independientes) ----------

async function saldo(db: D1Database, usuarioId: string): Promise<number> {
  const f = await db
    .prepare('SELECT COALESCE(SUM(monto), 0) AS s FROM movimientos WHERE usuario_id = ?')
    .bind(usuarioId)
    .first<{ s: number }>();
  return Number(f?.s ?? 0);
}

dinero.get('/billetera', async (c) => {
  const u = exigir(c, 'restaurante', 'repartidor');
  const db = base(c);
  const { results } = await db
    .prepare(
      // Robot (18 nov 2026, C-GANANCIAS-CARRERAS): cada movimiento dice su viaje (el cobro con
      // tarjeta o el regalo de Divoox que lo pagó), para contar el viaje como UNA carrera.
      `SELECT m.id, m.pedido_id AS pedidoId, m.monto, m.concepto, m.creado_en AS fecha,
              CASE
                WHEN m.referencia LIKE 'viaje-tarjeta-%' THEN substr(m.referencia, 15)
                WHEN m.referencia LIKE 'regalo-divoox:%' THEN
                  (SELECT u.operacion_id FROM usos_cupon_divoox u
                    WHERE u.id = substr(m.referencia, 15) AND u.servicio <> 'comida')
                -- C-SALDO-CLIENTE: lo que pagó el Saldo Divoox del pasajero, ligado a su viaje.
                WHEN m.referencia LIKE 'saldo-divoox:%' THEN substr(m.referencia, 14)
              END AS operacionId,
              CASE WHEN m.referencia LIKE 'saldo-divoox:%' THEN 'saldo_divoox'
                   -- C-RETIRO-PAGO-MOVIL: el retiro que paga el Gerente (y su devolución si se anula).
                   WHEN m.referencia LIKE 'retiro-pago-movil%' THEN 'pago_movil'
                   -- C-AJUSTE-CON-NOMBRE: de dónde salió, para que la app lo diga en palabras.
                   WHEN m.referencia LIKE 'deuda-viaje:%:cobrador' THEN 'cancelacion_cobrada'
                   -- C-ORIGEN-ANULACION: el equipo anuló ese cargo y le devolvió el descuento.
                   -- También cuando el equipo rechazó el cobro del viaje en que se la descontaron.
                   WHEN m.referencia LIKE 'deuda-viaje:%:anulada'
                     OR m.referencia LIKE 'deuda-viaje:%:rechazada' THEN 'anulacion_cancelacion'
                   WHEN m.referencia LIKE 'cargo-viaje-%' THEN 'cancelacion_pagada'
                   WHEN m.referencia LIKE 'propina-extra-%' THEN 'propina_extra'
                   -- C-INICIO-IMPOSIBLE-DE-OLVIDAR: el equipo no aprobó el cobro de ese viaje.
                   WHEN m.referencia LIKE 'cobro-rechazado:%' THEN 'cobro_rechazado'
                   WHEN m.referencia LIKE 'devolucion:%' THEN 'devolucion'
                   WHEN m.referencia LIKE 'anuncio:%' THEN 'anuncio'
                   WHEN m.referencia LIKE 'premio:%' THEN 'premio'
                   WHEN m.referencia LIKE 'regalo-a-saldo:%' THEN 'regalo_a_saldo'
                   -- C-DEVOLVER-A-GANANCIAS: el equipo devolvió un traspaso de su saldo a sus ganancias.
                   WHEN m.referencia LIKE 'saldo-a-ganancias:%' THEN 'saldo_a_ganancias'
                   WHEN m.referencia LIKE 'regalo-pago:%' THEN 'regalo_pagado'
                   WHEN m.referencia LIKE 'cobro-efectivo%' THEN 'cobro_efectivo' END AS origen,
              -- El viaje en que cobró la cancelación («deuda-viaje:<deuda>:cobrador»): su fecha y su pago.
              v.terminado_en AS viajeFecha, v.metodo_pago AS metodoViaje
         FROM movimientos m
         LEFT JOIN deudas_pasajero d ON m.referencia LIKE 'deuda-viaje:%:cobrador'
          AND d.id = substr(m.referencia, 13, instr(substr(m.referencia, 13), ':') - 1)
         LEFT JOIN viajes v ON v.operacion_id = d.cobrada_en
        WHERE m.usuario_id = ? ORDER BY m.creado_en DESC LIMIT 100`,
    )
    .bind(u.id)
    .all();
  const cuenta = await db
    .prepare('SELECT pagos_activos FROM cuentas_stripe WHERE usuario_id = ?')
    .bind(u.id)
    .first<{ pagos_activos: number }>();
  // C-RETIRO-PAGO-MOVIL: fuera de EE. UU. el retiro no va por Stripe sino con el Gerente de Zona.
  const zona = await db
    .prepare(
      `SELECT z.pais FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id
         JOIN zonas z ON z.id = COALESCE(r.zona_id, u.zona_id) WHERE u.id = ?`,
    )
    .bind(u.id)
    .first<{ pais: string }>();
  return c.json({
    saldo: await saldo(db, u.id),
    retiroPorGerente: u.rol === 'repartidor' && Boolean(zona) && retiraConGerente(zona?.pais),
    movimientos: results,
    cuentaConectada: Boolean(cuenta),
    pagosActivos: cuenta?.pagos_activos === 1,
    // Fase 0: la app puede apagar el botón y mostrar los retiros que siguen en proceso.
    retirosActivos: await retirosActivos(c.env, db),
    retirosEnProceso: (
      await db
        .prepare(
          "SELECT id, monto_centavos AS monto, estado, creado_en AS fecha FROM retiros WHERE usuario_id = ? AND estado IN ('pendiente', 'enviando', 'reintentar', 'revision') ORDER BY creado_en DESC LIMIT 10",
        )
        .bind(u.id)
        .all()
    ).results,
  });
});

function exigirStripe(c: Ctx) {
  const s = crearStripe(c.env.STRIPE_SECRET_KEY);
  if (!s)
    throw new ErrorDatos(
      'Los pagos todavía no están activados. Te avisamos muy pronto.',
      undefined,
      422,
    );
  return s;
}

/**
 * C-CONNECT-APAGADO (5 nov 2026): con la llave real, ninguna cuenta conectada se crea mientras
 * Stripe Connect no esté activado en la cuenta de Windoce (variable STRIPE_CONNECT_ACTIVO=1). Antes
 * la billetera lo intentaba cada vez que alguien la abría, fallaba, y Stripe lo vio como sospechoso.
 * Con la llave de prueba (sk_test_) sigue funcionando para el sitio de pruebas. EE. UU.
 */
function exigirConnect(c: Ctx) {
  const llave = c.env.STRIPE_SECRET_KEY ?? '';
  if (llave.startsWith('sk_test_') || c.env.STRIPE_CONNECT_ACTIVO === '1') return;
  throw new ErrorDatos(
    'Los cobros a tu cuenta bancaria todavía no están activados. Tu saldo está a salvo y te avisamos en cuanto puedas conectar tu banco.',
    undefined,
    409,
  );
}

/** La cuenta de Stripe Connect de la persona; la crea la primera vez (una sola por persona). */
async function cuentaDeCobros(
  c: Ctx,
  u: { id: string; correo: string; rol: string },
  stripe: NonNullable<ReturnType<typeof crearStripe>>,
): Promise<string> {
  const db = base(c);
  let fila = await db
    .prepare('SELECT stripe_cuenta FROM cuentas_stripe WHERE usuario_id = ?')
    .bind(u.id)
    .first<{ stripe_cuenta: string }>();
  if (!fila) {
    // C-CONNECT-PAIS y C-CONNECT-UN-INTENTO: la cuenta nace con el país de su zona, y el primer
    // rechazo de Stripe frena todo intento siguiente.
    const id = await crearCuentaConnect(db, stripe, u, await paisDeCobros(db, u));
    const cuenta = { id };
    await db
      .prepare('INSERT INTO cuentas_stripe (usuario_id, stripe_cuenta) VALUES (?, ?)')
      .bind(u.id, cuenta.id)
      .run();
    fila = { stripe_cuenta: cuenta.id };
  }
  return fila.stripe_cuenta;
}

/**
 * C-ALTA-COBROS-DENTRO (SIG-5): sesión del componente de alta de Stripe Connect, que el panel
 * muestra dentro de Divoox con nuestros colores. Los datos bancarios los recibe Stripe en su
 * componente, nunca nuestro servidor. Sin llave publicable responde 422 y la pantalla usa la
 * página de Stripe (`/billetera/conectar`).
 */
dinero.post('/billetera/sesion', async (c) => {
  const u = exigir(c, 'restaurante', 'repartidor');
  exigirConnect(c);
  const stripe = exigirStripe(c);
  const clavePublica = c.env.STRIPE_PUBLISHABLE_KEY;
  if (!clavePublica)
    throw new ErrorDatos(
      'El alta dentro de Divoox no está lista; usa la página de Stripe.',
      undefined,
      422,
    );
  const cuenta = await cuentaDeCobros(c, u, stripe);
  const sesion = await stripe.post<{ client_secret: string }>('/account_sessions', {
    account: cuenta,
    components: {
      account_onboarding: {
        enabled: true,
        features: { external_account_collection: true },
      },
    },
  });
  return c.json({ clientSecret: sesion.client_secret, clavePublica });
});

/** Respaldo: abre (o continúa) el alta en la página de Stripe. Los datos bancarios nunca pasan por aquí. */
dinero.post('/billetera/conectar', async (c) => {
  const u = exigir(c, 'restaurante', 'repartidor');
  exigirConnect(c);
  const stripe = exigirStripe(c);
  const cuenta = await cuentaDeCobros(c, u, stripe);
  const sitio = c.env.SITIO_URL ?? 'https://divoox.com';
  const enlace = await stripe.post<{ url: string }>('/account_links', {
    account: cuenta,
    type: 'account_onboarding',
    refresh_url: `${sitio}/wallet/connect`,
    return_url: `${sitio}/wallet/ready`,
  });
  return c.json({ url: enlace.url });
});

/**
 * Retirar el saldo a la cuenta de Stripe (de ahí Stripe lo manda al banco). Fase 0 (15 oct 2026):
 * un resultado incierto de Stripe NUNCA devuelve el saldo (antes sí, y se podía pagar dos veces).
 * Ver retiros.ts y el candado C-RETIROS-SEGUROS.
 */
dinero.post('/billetera/retirar', async (c) => {
  const u = exigir(c, 'restaurante', 'repartidor');
  const { montoCentavos } = await leerCuerpo(
    c,
    z.object({
      // C-DECISIONES-MERCADO: 10 dólares (solo hay retiros en dólares, por Stripe Connect).
      montoCentavos: z
        .number()
        .int()
        .min(retiroMinimo('USD') ?? 1_000, { error: 'El retiro mínimo es de 10 dólares.' }),
    }),
  );
  const db = base(c);
  if (!(await retirosActivos(c.env, db)))
    throw new ErrorDatos(
      'Los retiros están en pausa por mantenimiento. Tu saldo está a salvo; vuelve a intentarlo más tarde.',
      undefined,
      409,
    );
  const stripe = exigirStripe(c);
  const cuenta = await db
    .prepare('SELECT stripe_cuenta, pagos_activos FROM cuentas_stripe WHERE usuario_id = ?')
    .bind(u.id)
    .first<{ stripe_cuenta: string; pagos_activos: number }>();
  if (!cuenta || cuenta.pagos_activos !== 1)
    throw new ErrorDatos('Primero conecta tu cuenta bancaria en «Billetera».', undefined, 409);
  // Revisar el saldo, anotar el retiro y descontarlo en UNA sentencia: si llegan dos retiros a la
  // vez, el segundo ya ve el saldo rebajado y no pasa. Así nunca se retira más de lo que hay.
  const id = await pedirRetiro(db, u.id, cuenta.stripe_cuenta, montoCentavos);
  if (!id)
    throw new ErrorDatos('No tienes saldo suficiente para ese retiro.', 'montoCentavos', 409);
  const resultado = await procesarRetiro(db, stripe, id);
  if (resultado === 'fallido')
    // El detalle técnico de Stripe queda en retiros.ultimo_error para soporte.
    throw new ErrorDatos(
      'Stripe no aceptó el retiro. El dinero volvió a tu saldo.',
      'montoCentavos',
      422,
    );
  return c.json({
    ok: true,
    saldo: await saldo(db, u.id),
    retiro: { id, estado: resultado === 'confirmado' ? 'enviado' : 'en_proceso' },
  });
});

/**
 * C-COBRO-AL-ENTREGAR: las entregas cuyo cobro quedó en revisión o atrasado. Su saldo sigue anotado
 * pero bloqueado para retirar; la resolución es de un administrador (decisión de Richard).
 */
dinero.get('/admin/liquidaciones', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  // C-AUTORIZACION-VENCIDA (menor 6): lo que Divoox asumió al cerrar entregas sin cobro, por mes y
  // moneda. Solo lee (por el índice de estado).
  return c.json({
    ...(await liquidacionesParaRevisar(db)),
    absorbidoSinCobro: await absorbidoSinCobro(db),
  });
});

/** Bandera de seguridad de los retiros (Fase 0). La variable RETIROS_APAGADOS=1 manda sobre ella. */
dinero.get('/admin/retiros', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const { results } = await db
    .prepare(
      'SELECT estado, COUNT(*) AS n, COALESCE(SUM(monto_centavos), 0) AS monto FROM retiros GROUP BY estado',
    )
    .all<{ estado: string; n: number; monto: number }>();
  const conc = await db
    .prepare("SELECT valor FROM config WHERE clave = 'retiros_conciliacion'")
    .first<{ valor: string }>();
  return c.json({
    activos: await retirosActivos(c.env, db),
    apagadosPorVariable: c.env.RETIROS_APAGADOS === '1',
    porEstado: results,
    conciliacion: conc ? (JSON.parse(conc.valor) as unknown) : null,
  });
});

dinero.put('/admin/retiros', async (c) => {
  exigir(c, 'admin');
  const { activos } = await leerCuerpo(c, z.object({ activos: z.boolean() }));
  await base(c)
    .prepare(
      "INSERT INTO config (clave, valor) VALUES ('retiros_activos', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')",
    )
    .bind(activos ? '1' : '0')
    .run();
  return c.json({ activos: await retirosActivos(c.env, base(c)) });
});

/**
 * Pantalla de dinero del superadmin (auditoría final, punto 7): resolver una liquidación en
 * revisión. «Reintentar» la vuelve a poner en la fila y la intenta ya; «confirmar» pregunta a
 * Stripe y, solo si el cobro figura capturado, lo anota (nunca se inventa un cobro).
 */
dinero.post('/admin/liquidaciones/:id/reintentar', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const r = await db
    .prepare(
      // C-COBRO-SEGUNDO-PLANO: también la que quedó «capturando» a medias (la lista la muestra tras
      // dos horas). liquidar pregunta primero a Stripe en un reintento: si ya cobró, solo lo anota.
      `UPDATE liquidaciones SET estado = 'reintentar', proximo_en = NULL, actualizado_en = datetime('now')
        WHERE pedido_id = ? AND (estado IN ('revision', 'reintentar', 'pendiente')
          OR (estado = 'capturando' AND actualizado_en < datetime('now', '-5 minutes')))`,
    )
    .bind(id)
    .run();
  if (!r.meta.changes)
    throw new ErrorDatos('Esa liquidación no existe o ya se cobró.', undefined, 404);
  const estado = (await liquidar(c.env, db, id)) ?? 'ocupada';
  return c.json({ estado });
});

dinero.post('/admin/liquidaciones/:id/confirmar', async (c) => {
  exigir(c, 'admin');
  const id = c.req.param('id');
  // C-CONTROL-DUAL: confirmar a mano un cobro grande lo aprueba otra persona del equipo.
  return hacerOPedirAprobacion(c, {
    tipo: 'confirmar_liquidacion',
    objeto: id,
    monto: 0,
    motivo: 'Confirmar a mano un cobro en revisión',
    datos: { pedidoId: id },
  });
});

/**
 * C-AUTORIZACION-VENCIDA (16 nov 2026): resolver una entrega cuya autorización de tarjeta venció
 * antes de capturarse, desde la ficha del pedido. El `:id` es el del pedido. La consulta solo lee;
 * las dos decisiones pasan por el control dual por encima del límite (C-CONTROL-DUAL), quedan en
 * `acciones_equipo` (lo anota el intermedio de permisos) y en la bitácora del pedido.
 */
dinero.get('/admin/liquidaciones/:id/autorizacion', async (c) => {
  exigir(c, 'admin');
  return c.json(await estadoAutorizacion(c.env, base(c), c.req.param('id')));
});

const esquemaNotaCobro = z.object({ nota: z.string().trim().max(500).optional().default('') });
const esquemaNotaSinCobro = z.object({
  nota: z
    .string()
    .trim()
    .min(5, { error: 'Escribe en la nota por qué se cierra sin cobro.' })
    .max(500),
});

/** Ya resuelta (otra pestaña, el doble clic): se devuelve como está, sin pedir otra firma. */
async function resueltaAntes(db: D1Database, id: string, quiere: 'capturada' | 'no_aplica') {
  const f = await db
    .prepare('SELECT estado FROM liquidaciones WHERE pedido_id = ?')
    .bind(id)
    .first<{ estado: string }>();
  if (!f) throw new ErrorDatos('Ese pedido no tiene un cobro de entrega.', undefined, 404);
  if (f.estado === quiere) return { estado: f.estado, yaEstaba: true };
  if (f.estado !== 'revision')
    throw new ErrorDatos('Esta entrega no está en revisión.', undefined, 409);
  return null;
}

dinero.post('/admin/liquidaciones/:id/autorizacion/cobrar', async (c) => {
  const u = exigir(c, 'admin');
  // B1: «Volver a cobrar» está apagado por defecto (RECOBRO_TARJETA_ACTIVO): ni se cobra ni se pide
  // la segunda firma.
  exigirRecobroEncendido(c.env);
  const id = c.req.param('id');
  const { nota } = await leerCuerpo(c, esquemaNotaCobro);
  const ya = await resueltaAntes(base(c), id, 'capturada');
  if (ya) return c.json(ya);
  return hacerOPedirAprobacion(c, {
    tipo: 'autorizacion_cobrar',
    objeto: id,
    monto: 0,
    motivo: nota || 'Volver a cobrar con la tarjeta guardada: la autorización venció',
    datos: { pedidoId: id, nota, pidio: u.id },
  });
});

dinero.post('/admin/liquidaciones/:id/autorizacion/sin-cobro', async (c) => {
  const u = exigir(c, 'admin');
  const id = c.req.param('id');
  const { nota } = await leerCuerpo(c, esquemaNotaSinCobro);
  const ya = await resueltaAntes(base(c), id, 'no_aplica');
  if (ya) return c.json(ya);
  return hacerOPedirAprobacion(c, {
    tipo: 'autorizacion_sin_cobro',
    objeto: id,
    monto: 0,
    motivo: `Cerrar sin cobro: ${nota}`,
    datos: { pedidoId: id, nota, pidio: u.id },
  });
});

/** Abonos que el banco rechazó (payout.failed): la lista y el «ya lo resolví» del equipo. */
dinero.get('/admin/abonos-fallidos', async (c) => {
  exigir(c, 'admin');
  const { results } = await base(c)
    .prepare(
      `SELECT a.id, a.usuario_id, a.stripe_cuenta, a.motivo, a.creado_en, a.resuelto_en, u.nombre, u.correo, u.rol
         FROM abonos_fallidos a LEFT JOIN usuarios u ON u.id = a.usuario_id
        ORDER BY a.resuelto_en IS NOT NULL, a.creado_en DESC LIMIT 100`,
    )
    .all<Record<string, unknown>>();
  return c.json({
    abonos: results.map((r) => ({
      id: String(r.id),
      usuarioId: r.usuario_id ? String(r.usuario_id) : null,
      nombre: r.nombre ? String(r.nombre) : null,
      correo: r.correo ? String(r.correo) : null,
      rol: r.rol ? String(r.rol) : null,
      stripeCuenta: String(r.stripe_cuenta),
      motivo: String(r.motivo ?? ''),
      creadoEn: String(r.creado_en),
      resueltoEn: r.resuelto_en ? String(r.resuelto_en) : null,
    })),
  });
});

dinero.patch('/admin/abonos-fallidos/:id', async (c) => {
  exigir(c, 'admin');
  const { resuelto } = await leerCuerpo(c, z.object({ resuelto: z.boolean() }));
  const r = await base(c)
    .prepare(
      "UPDATE abonos_fallidos SET resuelto_en = CASE WHEN ? THEN datetime('now') ELSE NULL END WHERE id = ?",
    )
    .bind(resuelto ? 1 : 0, c.req.param('id'))
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Ese abono fallido no existe.', undefined, 404);
  return c.json({ ok: true });
});

/**
 * C-HISTORIAL-DINERO (29 oct 2026): cada cambio de la configuración de dinero (EE. UU. o un país)
 * queda con quién lo hizo, cuándo, y el antes y el después. Nunca se borra.
 */
export async function anotarCambioDinero(
  db: D1Database,
  actorId: string,
  objeto: string,
  antes: unknown,
  despues: unknown,
) {
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(actorId, 'cambiar', objeto, JSON.stringify(antes), JSON.stringify(despues))
    .run();
}

/** Los campos que cambiaron entre dos configuraciones (solo el primer nivel y los planes). */
export function camposCambiados(antes: unknown, despues: unknown): string[] {
  const a = (antes ?? {}) as Record<string, unknown>;
  const d = (despues ?? {}) as Record<string, unknown>;
  return [...new Set([...Object.keys(a), ...Object.keys(d)])].filter(
    (k) =>
      JSON.stringify(new Map(Object.entries(a)).get(k)) !==
      JSON.stringify(new Map(Object.entries(d)).get(k)),
  );
}

dinero.get('/admin/config-dinero/historial', async (c) => {
  exigir(c, 'admin');
  const { results } = await base(c)
    .prepare(
      `SELECT a.id, a.objeto, a.antes_json, a.despues_json, a.creado_en, u.nombre
         FROM auditoria_admin a LEFT JOIN usuarios u ON u.id = a.actor_id
        WHERE a.objeto = 'config-dinero' OR a.objeto LIKE 'config-pais:%'
        ORDER BY a.id DESC LIMIT 100`,
    )
    .all<{
      id: number;
      objeto: string;
      antes_json: string | null;
      despues_json: string | null;
      creado_en: string;
      nombre: string | null;
    }>();
  return c.json({
    cambios: results.map((r) => {
      const antes = JSON.parse(r.antes_json ?? 'null') as unknown;
      const despues = JSON.parse(r.despues_json ?? 'null') as unknown;
      return {
        id: r.id,
        donde: r.objeto === 'config-dinero' ? 'US' : r.objeto.slice('config-pais:'.length),
        quien: r.nombre ?? '—',
        cuando: r.creado_en,
        campos: camposCambiados(antes, despues),
        antes,
        despues,
      };
    }),
  });
});
