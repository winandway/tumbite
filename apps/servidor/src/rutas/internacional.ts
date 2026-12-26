import { ZONA_REAL_SQL, PAIS_CONDUCTOR_SQL } from '../cuentaPais';
import { estadoCredito } from '../creditoConductor';
import { agrupador } from '../agrupador';
import { avisarSaldoRecargado } from '../avisoSaldo';
import {
  regaloVigenteConductor,
  sentenciaHayRegaloPorVencer,
  vencerRegaloConductor,
} from '../regaloConductorVence';
import { avisoVenceDeCuenta } from '../promoVenceZona';
import { idiomaDeLaPeticion } from '../mensajesEn';
import { anotarCambioDinero } from './dinero';
import { cargasDeConductor } from '../saldoConductores';
import { porCobrarRegalos, regalosEnRevision } from '../regalosDivoox';
import { saldoEnRevisionDeConductor } from '../saldoCliente';
import { efectivoDeJuego } from '../ciudadJuego';
import {
  TIPOS_CASO,
  type TipoCaso,
  abrirIncidencia,
  accionCaso,
  detalleCaso,
  listarCasos,
} from '../internacional/bandeja';
import {
  TIPOS_CUENTA,
  confirmarCuentaCobro,
  crearCuentaCobro,
  cuentasDe,
  desactivarCuentaCobro,
  historialCuentas,
} from '../internacional/cuentasCobro';
import { verificarClave } from '../cripto';
import { zonaRealSql } from '../cuentaPais';
import { crearTicket } from './tickets';
import { Hono } from 'hono';
import {
  CARRERAS_SALDO_BAJO,
  carrerasQueAlcanzan,
  esPagoACelular,
  partesEnMano,
  perfilPasajeros,
  telefonoPeruValido,
} from '@tumbite/compartido';
import { comisionTipicaMoto } from './viajesPasajero';
import { paisYMonedaDeCliente } from '../cuentaPais';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { crearStripe } from '../stripe';
import { hacerOPedirAprobacion } from '../finanzas/controlDual';
import {
  esquemaConfigPais,
  guardarConfigPais,
  leerConfigPais,
  paisDeZona,
} from '../internacional/paises';
import {
  CUENTA_TUMBITE,
  cuentaPunto,
  exigirPositivo,
  libroDePedido,
  saldoLibro,
} from '../internacional/libro';
import {
  clienteNoPago,
  comisionTipicaComida as comisionTipicaComidaDe,
  confirmarCobro,
  deudaCliente,
  esperadoEnMano,
} from '../internacional/cobroDirecto';
import { leerPagoLocal, registrarPagoLocal } from '../internacional/pagoLocal';
import { anotarEvento } from '../manager';
import { SQL_A_TIEMPO, decidirPagoMovil } from '../internacional/pagoMovil';
import {
  anularCodigo,
  canjearCodigo,
  crearRecargaStripe,
  minimoRecargaTarjeta,
  emitirCodigo,
} from '../internacional/recargas';

/**
 * Fase 2 · modelo internacional: interruptores por país, puntos de venta de recargas, saldo
 * prepago del repartidor, cobro directo (cobré / no pagó) y la reconstrucción del libro.
 */
export const internacional = new Hono<{ Bindings: Env; Variables: Variables }>();

const PAIS = z.string().regex(/^[A-Z]{2}$/);

export async function paisDelRepartidor(db: D1Database, repartidorId: string) {
  // C-PAPELES-CONDUCTOR: antes de conectarse, la ciudad que eligió el conductor (usuarios.zona_id).
  const d = await db
    .prepare(
      // C-SALDO-SIGUE-AL-CONDUCTOR: la zona real (la fila nace con Miami por defecto del esquema).
      `SELECT ${zonaRealSql('r', 'u')} AS zona_id FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?`,
    )
    .bind(repartidorId)
    .first<{ zona_id: string | null }>();
  return paisDeZona(db, d?.zona_id ?? 'US-FL-MIAMI');
}

// ───────── Superadmin: países y puntos de venta ─────────
internacional.get('/admin/paises/:pais', async (c) => {
  exigir(c, 'admin');
  const pais = PAIS.parse(c.req.param('pais').toUpperCase());
  return c.json({ pais, config: await leerConfigPais(base(c), pais) });
});

internacional.put('/admin/paises/:pais', async (c) => {
  const admin = exigir(c, 'admin');
  const pais = PAIS.parse(c.req.param('pais').toUpperCase());
  const d = await leerCuerpo(c, esquemaConfigPais.partial());
  const antes = await leerConfigPais(base(c), pais);
  const config = await guardarConfigPais(base(c), pais, d);
  // C-HISTORIAL-DINERO: quién cambió las tarifas o los interruptores del país.
  await anotarCambioDinero(base(c), admin.id, `config-pais:${pais}`, antes, config);
  return c.json({ pais, config });
});

internacional.post('/admin/puntos-venta', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      nombre: z.string().trim().min(2).max(80),
      pais: PAIS,
      usuarioId: z.string().min(1).nullable().default(null),
      // C-RECARGAS-PREPAGO: la moneda del país o la de una de sus ciudades (Moto en Venezuela cobra
      // en dólares: el saldo y la recarga van en la moneda del viaje).
      moneda: z.string().trim().length(3).toUpperCase().optional(),
    }),
  );
  const db = base(c);
  const cfg = await leerConfigPais(db, d.pais);
  let moneda = cfg.moneda;
  if (d.moneda && d.moneda !== cfg.moneda) {
    const ciudad = await db
      .prepare('SELECT 1 FROM zonas WHERE pais = ? AND upper(moneda) = ? LIMIT 1')
      .bind(d.pais, d.moneda)
      .first();
    if (!ciudad)
      throw new ErrorDatos('Ninguna ciudad de ese país cobra en esa moneda.', 'moneda', 422);
    moneda = d.moneda;
  }
  const id = crypto.randomUUID();
  await db
    .prepare(
      'INSERT INTO puntos_venta (id, nombre, pais, moneda, usuario_id) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(id, d.nombre, d.pais, moneda, d.usuarioId)
    .run();
  return c.json(
    { punto: { id, nombre: d.nombre, pais: d.pais, moneda, usuarioId: d.usuarioId } },
    201,
  );
});

internacional.get('/admin/puntos-venta', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const { results } = await db
    .prepare(
      `SELECT p.id, p.nombre, p.pais, p.moneda, p.usuario_id, p.activo, p.creado_en,
              (SELECT COALESCE(SUM(monto),0) FROM libro l WHERE l.cuenta_id = 'punto:' || p.id AND l.bolsillo = 'punto') AS fondo,
              (SELECT COUNT(*) FROM codigos_recarga k WHERE k.punto_id = p.id AND k.estado = 'emitido') AS emitidos
         FROM puntos_venta p ORDER BY p.creado_en DESC`,
    )
    .all<Record<string, unknown>>();
  return c.json({
    puntos: results.map((r) => ({
      id: String(r.id),
      nombre: String(r.nombre),
      pais: String(r.pais),
      moneda: String(r.moneda),
      usuarioId: r.usuario_id ? String(r.usuario_id) : null,
      activo: Number(r.activo) === 1,
      fondo: Number(r.fondo),
      emitidos: Number(r.emitidos),
    })),
  });
});

internacional.post('/admin/puntos-venta/:id/fondo', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({ monto: z.number().int().min(1), comprobante: z.string().trim().min(3).max(120) }),
  );
  // C-CONTROL-DUAL: por encima del umbral lo aprueba otra persona del equipo.
  const puntoId = c.req.param('id');
  return hacerOPedirAprobacion(c, {
    tipo: 'fondo_punto',
    objeto: puntoId,
    monto: d.monto,
    motivo: `Comprobante ${d.comprobante}`,
    datos: { puntoId, monto: d.monto, comprobante: d.comprobante },
  });
});

internacional.get('/admin/libro/pedido/:id', async (c) => {
  exigir(c, 'admin');
  return c.json({ movimientos: await libroDePedido(base(c), c.req.param('id')) });
});

internacional.get('/admin/libro/comisiones/:pais', async (c) => {
  exigir(c, 'admin');
  const pais = PAIS.parse(c.req.param('pais').toUpperCase());
  const cfg = await leerConfigPais(base(c), pais);
  return c.json({
    pais,
    moneda: cfg.moneda,
    comisiones: await saldoLibro(base(c), CUENTA_TUMBITE, 'comisiones', pais, cfg.moneda),
  });
});

// ───────── Punto de venta (el usuario dueño del punto) ─────────
async function miPunto(db: D1Database, usuarioId: string) {
  const p = await db
    .prepare(
      'SELECT id, nombre, pais, moneda FROM puntos_venta WHERE usuario_id = ? AND activo = 1',
    )
    .bind(usuarioId)
    .first<{ id: string; nombre: string; pais: string; moneda: string }>();
  if (!p) throw new ErrorDatos('Tu cuenta no es de un punto de venta.', undefined, 403);
  return p;
}

internacional.get('/punto-venta', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const p = await miPunto(db, u.id);
  const { results } = await db
    .prepare(
      'SELECT id, monto, estado, creado_en, canjeado_en FROM codigos_recarga WHERE punto_id = ? ORDER BY creado_en DESC LIMIT 100',
    )
    .bind(p.id)
    .all<Record<string, unknown>>();
  return c.json({
    punto: p,
    fondo: await saldoLibro(db, cuentaPunto(p.id), 'punto', p.pais, p.moneda),
    codigos: results.map((r) => ({
      id: String(r.id),
      monto: Number(r.monto),
      estado: String(r.estado),
      creadoEn: String(r.creado_en),
      canjeadoEn: r.canjeado_en ? String(r.canjeado_en) : null,
    })),
  });
});

internacional.post('/punto-venta/codigos', async (c) => {
  const u = exigir(c);
  const { monto } = await leerCuerpo(c, z.object({ monto: z.number().int().min(1) }));
  const db = base(c);
  const p = await miPunto(db, u.id);
  return c.json(await emitirCodigo(db, { puntoId: p.id, monto, emitidoPor: u.id }), 201);
});

internacional.post('/punto-venta/codigos/:id/anular', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const p = await miPunto(db, u.id);
  await anularCodigo(db, { codigoId: c.req.param('id'), puntoId: p.id, autorId: u.id });
  return c.json({ ok: true });
});

// ───────── Bandeja de soporte del cobro en mano (C-BANDEJA-DINERO) ─────────
internacional.get('/admin/bandeja-dinero', async (c) => {
  exigir(c, 'admin');
  const tipo = z
    .enum(TIPOS_CASO as [TipoCaso, ...TipoCaso[]])
    .optional()
    .safeParse(c.req.query('tipo') || undefined);
  // C-NO-ME-LLEGO-BANDEJA: un tipo que la bandeja no tiene no se ignora en silencio (devolvía la
  // primera página de todo y un caso nuevo podía no salir): se dice en palabras.
  if (!tipo.success)
    throw new ErrorDatos(
      `Ese tipo de caso no existe. Usa uno de estos: ${TIPOS_CASO.join(', ')}.`,
      'tipo',
      422,
    );
  const pagina = Number(c.req.query('pagina') ?? 0);
  return c.json(
    await listarCasos(base(c), {
      tipo: tipo.success ? tipo.data : undefined,
      incluirResueltos: c.req.query('resueltos') === '1',
      pagina: Number.isSafeInteger(pagina) ? pagina : 0,
    }),
  );
});

internacional.get('/admin/bandeja-dinero/:clave', async (c) => {
  exigir(c, 'admin');
  return c.json(await detalleCaso(base(c), decodeURIComponent(c.req.param('clave'))));
});

internacional.post('/admin/bandeja-dinero/:clave/acciones', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      accion: z.string().min(2).max(40),
      nota: z.string().max(1000).default(''),
      idempotencia: z.string().min(8).max(80),
    }),
  );
  const clave = c.req.param('clave');
  // SIG-4x (C-CONTROL-DUAL): «excedente devuelto» escribe en el libro del repartidor; es dinero a
  // mano y por encima del límite lo aprueba otra persona del equipo.
  if (d.accion === 'excedente_devuelto') {
    if (d.nota.trim().length < 5)
      throw new ErrorDatos('Escribe qué pasó y con qué evidencia.', 'nota', 422);
    return hacerOPedirAprobacion(c, {
      tipo: 'excedente_devuelto',
      objeto: clave,
      monto: 0,
      motivo: d.nota,
      datos: { clave, nota: d.nota, idempotencia: d.idempotencia },
    });
  }
  return c.json(await accionCaso(base(c), { clave, ...d, autorId: u.id }));
});

/** Soporte anula un código perdido, robado o vendido por error (también de un punto desactivado). */
internacional.post('/admin/codigos-recarga/:id/anular', async (c) => {
  const u = exigir(c, 'admin');
  await anularCodigo(base(c), { codigoId: c.req.param('id'), puntoId: null, autorId: u.id });
  return c.json({ ok: true });
});

// ───────── Repartidor: saldo prepago, recargas y cobro directo ─────────
internacional.get('/repartidor/saldo-prepago', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const detalle = c.req.query('actividad') === '1';
  const mercado = (baseLectura: typeof db) =>
    baseLectura
      .prepare(
        `SELECT ${PAIS_CONDUCTOR_SQL} AS paisCobro,z.id AS ciudad
     FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id=u.id
     LEFT JOIN zonas z ON z.id=${ZONA_REAL_SQL} WHERE u.id=?`,
      )
      .bind(u.id)
      .first<{ paisCobro: string | null; ciudad: string | null }>();
  const publicable = (dato: { paisCobro: string | null; ciudad: string | null } | null) => ({
    paisCobro: dato?.paisCobro ?? null,
    ciudadElegida: Boolean(dato?.ciudad),
  });
  if (c.req.query('mercado') === '1') return c.json(publicable(await mercado(db)));

  // C-BASE-CARGA (18 dic 2026): eran 20 llamadas a la base una detrás de otra; lo que no depende de
  // otra cosa se pide a la vez y sale junto (agrupador.ts). Mismas piezas, misma respuesta.
  const lote = agrupador(db);
  const [{ pais, moneda }, zona, porVencer, destino] = await Promise.all([
    paisDelRepartidor(lote, u.id),
    lote
      .prepare(
        'SELECT COALESCE(r.zona_id, u.zona_id) AS id FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?',
      )
      .bind(u.id)
      .first<{ id: string | null }>(),
    sentenciaHayRegaloPorVencer(lote, u.id).first<{ hay: number }>(),
    detalle ? mercado(lote) : null,
  ]);
  // C-REGALO-CONDUCTOR-TOPE-VENCE: el regalo de arranque vencido sale antes de mostrar el saldo
  // (la escritura va sola y primero: todo lo que sigue ya la ve). C-ESCUDO-BASE: solo si hay uno por
  // vencer; mirar el saldo de siempre no escribe nada.
  if (Number(porVencer?.hay) === 1) await vencerRegaloConductor(db, u.id);
  const [
    cfg,
    { results },
    disponible,
    credito,
    reservado,
    regaloArranque,
    avisoVence,
    cargas,
    porCobrar,
    enRevision,
    saldoDivoox,
    actividad,
  ] = await Promise.all([
    leerConfigPais(lote, pais),
    lote
      .prepare(
        'SELECT monto, canal, estado, creado_en FROM recargas WHERE usuario_id = ? ORDER BY creado_en DESC LIMIT 20',
      )
      .bind(u.id)
      .all<Record<string, unknown>>(),
    saldoLibro(lote, u.id, 'prepago', pais, moneda),
    // C-CREDITO-CONDUCTOR: lo que debe a Divoox, su límite y lo que puede usar para una comisión.
    estadoCredito(lote, u.id, pais, moneda),
    saldoLibro(lote, u.id, 'reservado', pais, moneda),
    regaloVigenteConductor(lote, u.id),
    avisoVenceDeCuenta(
      lote,
      { id: u.id, rol: 'repartidor' },
      idiomaDeLaPeticion((n) => c.req.header(n)),
    ),
    cargasDeConductor(lote, u.id),
    porCobrarRegalos(lote, u.id),
    regalosEnRevision(lote, u.id),
    saldoEnRevisionDeConductor(lote, u.id),
    // Solo movimientos del disponible. El cobro de una reserva no es un segundo débito.
    pais === 'VE' && c.req.query('actividad') === '1'
      ? lote
          .prepare(
            `SELECT p.id, p.monto, p.creado_en AS creadoEn,
          CASE WHEN c.concepto = 'comision_viaje' AND p.referencia GLOB 'reserva_camion:*' THEN 'comision_flete'
               ELSE COALESCE(c.concepto, p.concepto) END AS tipo
          FROM (SELECT rowid AS fila,id,monto,creado_en,concepto,referencia,cuenta_id,pais,moneda FROM libro
              WHERE cuenta_id=? AND bolsillo='prepago' AND pais=? AND moneda=? AND monto<>0
              ORDER BY creado_en DESC,rowid DESC LIMIT 100) p LEFT JOIN libro c
            ON c.referencia = substr(p.referencia,1,length(p.referencia)-8) || ':cobrada:reservado'
            -- C-CAMIONES-RESERVA-COMISION: la de un flete se muestra igual que la de un viaje.
            AND (p.referencia GLOB 'reserva_viaje:*:prepago' OR p.referencia GLOB 'reserva_camion:*:prepago')
            AND c.cuenta_id=p.cuenta_id AND c.pais=p.pais AND c.moneda=p.moneda
            AND c.bolsillo='reservado' AND c.monto=p.monto
            AND c.concepto IN ('comision_viaje','tarifa_servicio_viaje')
          ORDER BY p.creado_en DESC, p.fila DESC`,
          )
          .bind(u.id, pais, moneda)
          .all()
      : undefined,
  ]);
  // C-SALDO-CARRERAS: «te alcanza para unas N carreras» (saldo ÷ comisión de un viaje típico).
  const [comisionTipica, comisionTipicaComida] = await Promise.all([
    zona?.id ? comisionTipicaMoto(lote, { id: zona.id, pais, moneda }) : 0,
    cfg.efectivoActivo || cfg.transferenciaRepartidorActiva
      ? comisionTipicaComidaDe(lote, pais, moneda)
      : 0,
  ]);
  const carreras = carrerasQueAlcanzan(disponible, comisionTipica);
  // «Sin saldo» solo cuando ni con saldo, ganancias y crédito le alcanza.
  const puede = Math.max(0, disponible) + credito.ganancias + credito.disponible;
  return c.json({
    ...(detalle ? publicable(destino) : {}),
    credito,
    pais,
    moneda,
    decimales: cfg.decimales,
    disponible,
    reservado,
    // C-REGALO-CONDUCTOR-TOPE-VENCE: cuánto del saldo es regalo de arranque y cuándo vence.
    regaloArranque,
    // C-PROMO-VENCE-ZONA: el aviso de que su regalo de promoción vence (con los días que faltan).
    avisoVence,
    comisionTipica,
    carrerasAlcanzan: carreras,
    saldoBajo: carreras != null && carreras < CARRERAS_SALDO_BAJO,
    sinSaldo: comisionTipica > 0 && puede < comisionTipica,
    // C-COMIDA-VE-CIRCUITO: lo mismo para los pedidos de comida en mano (efectivo o pago móvil).
    comisionTipicaComida,
    pedidosAlcanzan: carrerasQueAlcanzan(disponible, comisionTipicaComida),
    sinSaldoComida: comisionTipicaComida > 0 && puede < comisionTipicaComida,
    // C-COMIDA-VE-QUIEN-PAGA: con pago directo y 0 % sobre el envío, la comida no le cobra nada del saldo.
    comidaEnvioEntero:
      cfg.comidaPagoRestaurante === true &&
      (cfg.efectivoActivo || cfg.transferenciaRepartidorActiva) &&
      (cfg.comidaComisionEnvioPb ?? 0) === 0,
    efectivoActivo: cfg.efectivoActivo,
    transferenciaActiva: cfg.transferenciaRepartidorActiva,
    recargasPuntoVenta: cfg.recargasPuntoVentaActivas,
    recargasStripe: cfg.recargasStripeActivas,
    // C-RECARGA-TARJETA-MINIMO: lo que la app ofrece y exige al recargar con tarjeta.
    recargaTarjetaMin: minimoRecargaTarjeta(cfg),
    recargaTarjetaMax: cfg.recargaMax,
    // C-CUENTA-COBRO-CONDUCTOR: las billeteras a celular del país (Venezuela: pago móvil; Perú: Yape y
    // Plin). Con alguna, la app le deja cargar al conductor el número donde le pagan los pasajeros.
    cuentasACelular: perfilPasajeros(pais).metodosPago.filter((m) => esPagoACelular(m)),
    recargas: results.map((r) => ({
      monto: Number(r.monto),
      canal: String(r.canal),
      estado: String(r.estado),
      creadoEn: String(r.creado_en),
    })),
    // C-SALDO-CONDUCTOR: las cargas del equipo y los regalos de saldo; y lo que Divoox le debe por
    // los regalos de sus pasajeros (en ganancias), que puede pasar a su saldo con un toque.
    cargas,
    ...(actividad ? { actividad: actividad.results } : {}),
    regalosPorCobrar: porCobrar?.monto ?? 0,
    // C-REGALO-VIAJE-REAL: lo que Divoox todavía está revisando (no se puede cobrar ni pasar al saldo).
    regalosEnRevision: enRevision,
    // C-REGALO-EN-REVISION-VISIBLE: el Saldo Divoox de sus pasajeros que el equipo está revisando,
    // carrera por carrera y con el motivo (Ganancias lo muestra con «Te avisamos al aprobarlo»).
    saldoDivooxEnRevision: saldoDivoox,
  });
});

internacional.post('/repartidor/recargar', async (c) => {
  const u = exigir(c, 'repartidor');
  const { codigo } = await leerCuerpo(c, z.object({ codigo: z.string().trim().min(6).max(20) }));
  const db = base(c);
  const { pais, moneda } = await paisDelRepartidor(db, u.id);
  const r = await canjearCodigo(db, { codigo, repartidorId: u.id, pais, moneda });
  await avisarSaldoRecargado(c.env, db, u.id, r.monto, moneda);
  return c.json({ ...r, disponible: await saldoLibro(db, u.id, 'prepago', pais, moneda) });
});

internacional.post('/repartidor/recargas/stripe', async (c) => {
  const u = exigir(c, 'repartidor');
  // `alojada`: la app de conductores no lleva el formulario de tarjeta; abre la página de pago de
  // Stripe en el navegador y vuelve sola (C-RECARGA-TARJETA-ALOJADA, 19 nov 2026).
  const { monto, alojada } = await leerCuerpo(
    c,
    z.object({ monto: z.number().int().min(1), alojada: z.boolean().default(false) }),
  );
  exigirPositivo(monto, 'monto');
  const db = base(c);
  const { pais, moneda } = await paisDelRepartidor(db, u.id);
  const stripe = crearStripe(c.env.STRIPE_SECRET_KEY);
  if (!stripe) throw new ErrorDatos('Stripe no está configurado.', undefined, 409);
  const recargaId = await crearRecargaStripe(db, { repartidorId: u.id, pais, moneda, monto });
  const descripcion = 'Divoox · recarga de saldo para comisiones';
  const metadata = { recarga_id: recargaId, usuario_id: u.id };
  if (alojada) {
    const origen = c.env.SITIO_URL ?? new URL(c.req.url).origin;
    const sesion = await stripe.post<{ id: string; url: string }>(
      '/checkout/sessions',
      {
        mode: 'payment',
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: moneda.toLowerCase(),
              unit_amount: monto,
              product_data: { name: descripcion },
            },
          },
        ],
        // El aviso `payment_intent.succeeded` trae estos datos y acredita la recarga una sola vez.
        // La sesión solo dice que es una recarga, para que su aviso `checkout.session.completed`
        // (que es de pedidos) la deje pasar sin anotar un error.
        metadata: { tipo: 'recarga' },
        payment_intent_data: { description: descripcion, metadata },
        success_url: `${origen}/top-up/done`,
        cancel_url: `${origen}/top-up/canceled`,
      },
      `recarga-alojada-${recargaId}`,
    );
    return c.json({ recargaId, url: sesion.url }, 201);
  }
  const intento = await stripe.post<{ id: string; client_secret: string }>(
    '/payment_intents',
    {
      amount: monto,
      currency: moneda.toLowerCase(),
      automatic_payment_methods: { enabled: true },
      description: descripcion,
      metadata,
    },
    `recarga-${recargaId}`,
  );
  return c.json(
    {
      recargaId,
      clientSecret: intento.client_secret,
      clavePublica: c.env.STRIPE_PUBLISHABLE_KEY ?? '',
    },
    201,
  );
});

internacional.post('/repartidor/pedidos/:id/cobre', async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(
    c,
    z.object({
      montoRecibido: z.number().int().min(0),
      nota: z.string().trim().max(300).default(''),
    }),
  );
  // C-PAGO-MOVIL-UNA-CORRECCION (14 nov 2026, Venezuela): quien marcó «no me llegó» el pago móvil
  // solo lo corrige por su camino (una vez, dentro de 30 minutos, cerrando el caso abierto); «cobré»
  // no sirve para saltárselo con el monto completo.
  const pm = await base(c)
    .prepare(
      `SELECT m.estado, p.pago_movil_parte FROM pedidos p
         LEFT JOIN pedidos_pago_movil m ON m.pedido_id = p.id WHERE p.id = ?`,
    )
    .bind(c.req.param('id'))
    .first<{ estado: string | null; pago_movil_parte: number | null }>();
  // C-PAGO-DIVIDIDO: dividido, «cobré» es la parte en EFECTIVO; se suma la de Pago Móvil si llegó y
  // se cierra el cobro con las dos. Primero se confirma el Pago Móvil.
  const dividido = pm?.pago_movil_parte != null;
  if (dividido && !pm?.estado)
    throw new ErrorDatos(
      'Primero confirma el Pago Móvil con «Sí, me llegó» o «No me llegó»; después, el efectivo.',
      undefined,
      409,
    );
  if (pm?.estado && !dividido)
    throw new ErrorDatos(
      'Este pedido se paga por pago móvil: confírmalo con «Sí, me llegó» o «No me llegó».',
      undefined,
      409,
    );
  const parteMovil =
    dividido && pm?.estado === 'recibido'
      ? Number(
          (
            await base(c)
              .prepare('SELECT monto FROM pedidos_pago_movil WHERE pedido_id = ?')
              .bind(c.req.param('id'))
              .first<{ monto: number | null }>()
          )?.monto ?? 0,
        )
      : 0;
  const estado = await confirmarCobro(base(c), {
    pedidoId: c.req.param('id'),
    repartidorId: u.id,
    montoRecibido: d.montoRecibido + parteMovil,
    nota: dividido
      ? `${d.nota} [dividido: efectivo ${d.montoRecibido} + pago móvil ${parteMovil}]`.trim()
      : d.nota,
  });
  return c.json({ cobroEstado: estado });
});

/**
 * C-COMIDA-VE-CIRCUITO (13 nov 2026, Venezuela): el repartidor dice si le llegó el pago móvil del
 * pedido, con la MISMA regla de los viajes (`decidirPagoMovil`): «sí me llegó» cierra el cobro por
 * el total sin propina; «no me llegó» deja el cobro pendiente (la comisión apartada) y abre un caso
 * en la bandeja de dinero; ese «no» se corrige a «sí» UNA vez dentro de 30 minutos. Confirmación
 * MANUAL, nunca del banco.
 */
internacional.post('/repartidor/pedidos/:id/pago-movil', async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(
    c,
    z.object({ recibido: z.boolean(), referencia: z.string().trim().max(40).default('') }),
  );
  const db = base(c);
  const id = c.req.param('id');
  const f = await db
    .prepare(
      `SELECT estado, zona_id, total, propina, metodo_pago, cobro_estado, repartidor_id,
         COALESCE(saldo_divoox, 0) AS saldo_divoox, pago_movil_parte,
         (SELECT pc.monto FROM pagos_comida pc WHERE pc.pedido_id = pedidos.id) AS comida_directa
       FROM pedidos WHERE id = ?`,
    )
    .bind(id)
    .first<{
      estado: string;
      zona_id: string;
      total: number;
      propina: number;
      metodo_pago: string;
      cobro_estado: string;
      repartidor_id: string | null;
      saldo_divoox: number;
      pago_movil_parte: number | null;
      comida_directa: number | null;
    }>();
  if (!f || f.repartidor_id !== u.id)
    throw new ErrorDatos('Este pedido no es tuyo.', undefined, 404);
  if (f.metodo_pago !== 'transferencia_repartidor')
    throw new ErrorDatos('Este pedido no se paga por pago móvil.', undefined, 409);
  if (!['en_camino', 'entregado'].includes(f.estado))
    throw new ErrorDatos('Confirma el cobro cuando estés con el cliente.', undefined, 409);
  const { pais, moneda } = await paisDeZona(db, f.zona_id);
  // C-COMIDA-PAGO-RESTAURANTE: con pago directo, el conductor cobra solo el envío.
  // C-PAGO-DIVIDIDO: sin lo que cubre el saldo y, dividido, solo la parte de Pago Móvil (el efectivo
  // se confirma después con «cobré», que suma las dos partes y cierra el cobro).
  const enMano = esperadoEnMano(f);
  const dividido = f.pago_movil_parte != null;
  const esperado = dividido
    ? partesEnMano({ enMano, metodo: f.metodo_pago, pagoMovilParte: f.pago_movil_parte }).pagoMovil
    : enMano;
  const nota = `Pago móvil: sí me llegó${d.referencia ? ` (referencia ${d.referencia})` : ''}.`;
  const ya = await db
    .prepare(
      `SELECT estado, corregido_en, ${SQL_A_TIEMPO} FROM pedidos_pago_movil WHERE pedido_id = ?`,
    )
    .bind(id)
    .first<{ estado: string; corregido_en: string | null; a_tiempo: number }>();
  if (ya) {
    const decision = decidirPagoMovil(ya, d.recibido);
    // C-PAGO-MOVIL-REINTENTO (14 nov 2026, Venezuela): «sí me llegó» quedó anotado pero el cobro no
    // se cerró (se cortó entre las dos escrituras). El reintento lo completa en vez de decir «igual».
    if (
      decision === 'igual' &&
      ya.estado === 'recibido' &&
      d.recibido &&
      f.cobro_estado === 'pendiente' &&
      !dividido
    ) {
      await confirmarCobro(db, { pedidoId: id, repartidorId: u.id, montoRecibido: esperado, nota });
      return c.json({ estado: 'recibido' });
    }
    if (decision === 'igual') return c.json({ estado: ya.estado });
    if (decision === 'rechazar')
      throw new ErrorDatos(
        'Ya confirmaste este pago. Si hay que cambiarlo, escribe a soporte desde Ayuda.',
        undefined,
        409,
      );
    const [cambio] = await db.batch([
      db
        .prepare(
          `UPDATE pedidos_pago_movil SET estado = 'recibido', corregido_en = datetime('now'),
             referencia = CASE WHEN ? != '' THEN ? ELSE referencia END
           WHERE pedido_id = ? AND estado = 'no_recibido' AND corregido_en IS NULL`,
        )
        .bind(d.referencia, d.referencia, id),
      db
        .prepare(
          `UPDATE incidencias_dinero SET estado = 'resuelta', resuelta_en = datetime('now'), detalle = detalle || ?
           WHERE referencia = ? AND estado = 'abierta' AND changes() > 0`,
        )
        .bind(
          ' Nota: el repartidor corrigió a «sí me llegó»; el caso se cerró solo.',
          `pago-movil-pedido:${id}`,
        ),
    ]);
    if (!cambio?.meta.changes)
      throw new ErrorDatos('El pago cambió. Actualiza la pantalla.', undefined, 409);
    if (!dividido)
      await confirmarCobro(db, { pedidoId: id, repartidorId: u.id, montoRecibido: esperado, nota });
    return c.json({ estado: 'recibido', corregido: true });
  }
  if (f.cobro_estado !== 'pendiente')
    throw new ErrorDatos('Ya confirmaste el cobro de este pedido.', undefined, 409);
  const ins = await db
    .prepare(
      `INSERT OR IGNORE INTO pedidos_pago_movil (pedido_id, repartidor_id, estado, referencia, monto, moneda)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(id, u.id, d.recibido ? 'recibido' : 'no_recibido', d.referencia, esperado, moneda)
    .run();
  if (!ins.meta.changes)
    throw new ErrorDatos('El pago cambió. Actualiza la pantalla.', undefined, 409);
  if (d.recibido) {
    // Dividido: falta el efectivo; el cobro se cierra con «cobré» (las dos partes juntas).
    if (dividido) return c.json({ estado: 'recibido', falta: 'efectivo' });
    await confirmarCobro(db, { pedidoId: id, repartidorId: u.id, montoRecibido: esperado, nota });
    return c.json({ estado: 'recibido' });
  }
  await abrirIncidencia(db, {
    tipo: 'pago_movil_pedido',
    referencia: `pago-movil-pedido:${id}`,
    pedidoId: id,
    cuentaId: u.id,
    pais,
    moneda,
    esperado,
    recibido: 0,
    detalle: `El repartidor dice que no le llegó el pago móvil del pedido ${id}.${d.referencia ? ` Referencia: ${d.referencia}.` : ''}`,
  });
  await anotarEvento(db, id, 'transferencia_por_verificar', 'pago móvil: no me llegó');
  return c.json({ estado: 'no_recibido' });
});

// ───────── Pago de la comida en el local (C-COBRO-DIRECTO-LOCAL) ─────────
/** Lo que el repartidor tiene que pagar en el mostrador y lo que ya registró. */
internacional.get('/repartidor/pedidos/:id/pago-local', async (c) => {
  const u = exigir(c, 'repartidor');
  const l = await leerPagoLocal(base(c), c.req.param('id'));
  if (!l || l.pedido.repartidor_id !== u.id)
    throw new ErrorDatos('Este pedido no se paga en el local.', undefined, 404);
  return c.json({
    montoEsperado: l.montoEsperado,
    subtotal: l.subtotal,
    // C-TARIFAS-PAIS: sin esto la app caía en dólares y multiplicaba los pesos por cien.
    moneda: l.moneda,
    registrado: l.registrado,
  });
});

internacional.post('/repartidor/pedidos/:id/pago-local', async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(
    c,
    z.object({
      montoPagado: z.number().int().positive(),
      importeTicket: z.number().int().positive(),
      metodo: z.enum(['efectivo', 'tarjeta_propia']),
    }),
  );
  const r = await registrarPagoLocal(base(c), {
    pedidoId: c.req.param('id'),
    repartidorId: u.id,
    ...d,
  });
  return c.json({ registrado: r }, 201);
});

/** El restaurante ve cuánto le tiene que pagar el repartidor y si ya lo registró. */
internacional.get('/restaurante/pedidos/:id/pago-local', async (c) => {
  const u = exigir(c, 'restaurante');
  const db = base(c);
  const l = await leerPagoLocal(db, c.req.param('id'));
  const mio = l
    ? await db
        .prepare(
          'SELECT 1 FROM restaurantes r WHERE r.id = ? AND (r.dueno_id = ? OR EXISTS (SELECT 1 FROM miembros_restaurante m WHERE m.restaurante_id = r.id AND m.usuario_id = ?))',
        )
        .bind(l.pedido.restaurante_id, u.id, u.id)
        .first()
    : null;
  if (!l || !mio) throw new ErrorDatos('Este pedido no se paga en el local.', undefined, 404);
  return c.json({
    montoEsperado: l.montoEsperado,
    subtotal: l.subtotal,
    // C-TARIFAS-PAIS: sin esto la app caía en dólares y multiplicaba los pesos por cien.
    moneda: l.moneda,
    registrado: l.registrado,
  });
});

/**
 * Transferencia por verificar: el cliente dice que ya transfirió y el repartidor todavía no lo ve en
 * su banco. El pedido se puede entregar; el cobro sigue «pendiente» y la comisión apartada, hasta
 * que el repartidor confirme lo que de verdad recibió (o 0 si nunca llegó).
 */
internacional.post('/repartidor/pedidos/:id/transferencia-pendiente', async (c) => {
  const u = exigir(c, 'repartidor');
  const { nota } = await leerCuerpo(c, z.object({ nota: z.string().trim().max(300).default('') }));
  const db = base(c);
  const id = c.req.param('id');
  const f = await db
    .prepare(
      "SELECT 1 FROM pedidos WHERE id = ? AND repartidor_id = ? AND metodo_pago = 'transferencia_repartidor' AND cobro_estado = 'pendiente' AND estado IN ('en_camino','entregado')",
    )
    .bind(id, u.id)
    .first();
  if (!f)
    throw new ErrorDatos('Este pedido no tiene una transferencia por verificar.', undefined, 409);
  await anotarEvento(db, id, 'transferencia_por_verificar', nota);
  return c.json({ ok: true });
});

internacional.post('/repartidor/pedidos/:id/no-pago', async (c) => {
  const u = exigir(c, 'repartidor');
  const { motivo } = await leerCuerpo(c, z.object({ motivo: z.string().trim().min(2).max(300) }));
  await clienteNoPago(base(c), { pedidoId: c.req.param('id'), repartidorId: u.id, motivo });
  return c.json({ ok: true });
});

// ───────── Cliente ─────────
internacional.get('/mi-deuda', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const z = await db
    .prepare('SELECT zona_id FROM usuarios WHERE id = ?')
    .bind(u.id)
    .first<{ zona_id: string | null }>();
  // C-NUNCA-MIAMI-POR-DEFECTO: sin ciudad, el país de la cuenta (no Estados Unidos por defecto).
  const { pais, moneda } = await paisYMonedaDeCliente(db, u.id, z?.zona_id);
  return c.json({ pais, moneda, deuda: await deudaCliente(db, u.id, pais, moneda) });
});

// ───────── Repartidor: cuentas para recibir transferencias del cliente (B.5) ─────────
async function exigirClave(db: D1Database, usuarioId: string, clave: string) {
  const f = await db
    .prepare('SELECT clave_hash FROM usuarios WHERE id = ?')
    .bind(usuarioId)
    .first<{ clave_hash: string }>();
  if (!f || !(await verificarClave(clave, f.clave_hash)))
    throw new ErrorDatos('La contraseña no es correcta.', 'clave', 403);
}

internacional.get('/repartidor/cuentas-cobro', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  return c.json({
    cuentas: await cuentasDe(db, u.id),
    historial: await historialCuentas(db, u.id),
  });
});

internacional.post('/repartidor/cuentas-cobro', async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(
    c,
    z.object({
      clave: z.string().min(1, { error: 'Escribe tu contraseña.' }),
      tipo: z.enum(TIPOS_CUENTA),
      banco: z.string().trim().max(60).default(''),
      titular: z.string().trim().min(3, { error: 'Escribe el nombre del titular.' }).max(80),
      identificador: z
        .string()
        .trim()
        .min(4, { error: 'Escribe el número de la cuenta o el teléfono.' })
        .max(60),
    }),
  );
  const db = base(c);
  await exigirClave(db, u.id, d.clave);
  const { pais, moneda } = await paisDelRepartidor(db, u.id);
  // C-PAGO-A-CELULAR (Perú): Yape y Plin son de Perú y van a un celular peruano (9 cifras, empieza por 9).
  if (d.tipo === 'yape' || d.tipo === 'plin') {
    if (pais !== 'PE')
      throw new ErrorDatos('Esa billetera no está disponible en tu país.', 'tipo', 422);
    if (!telefonoPeruValido(d.identificador))
      throw new ErrorDatos(
        'Escribe el celular de tu billetera: nueve cifras que empiezan por 9.',
        'identificador',
        422,
      );
  }
  const cuenta = await crearCuentaCobro(c.env, db, {
    usuarioId: u.id,
    pais,
    moneda,
    tipo: d.tipo,
    banco: d.banco,
    titular: d.titular,
    identificador: d.identificador,
    autorId: u.id,
    correo: u.correo,
    nombre: u.nombre,
    idioma: u.idioma === 'en' ? 'en' : 'es',
  });
  return c.json({ cuenta }, 201);
});

internacional.post('/repartidor/cuentas-cobro/:id/desactivar', async (c) => {
  const u = exigir(c, 'repartidor');
  const { clave } = await leerCuerpo(c, z.object({ clave: z.string().min(1) }));
  const db = base(c);
  await exigirClave(db, u.id, clave);
  await desactivarCuentaCobro(db, { id: c.req.param('id'), usuarioId: u.id, autorId: u.id });
  return c.json({ ok: true });
});

internacional.patch('/admin/cuentas-cobro/:id', async (c) => {
  const u = exigir(c, 'admin');
  await confirmarCuentaCobro(base(c), { id: c.req.param('id'), autorId: u.id });
  return c.json({ ok: true });
});

/** El cliente discute un cobro directo (transfirió y el repartidor dice que no, o el monto no cuadra): abre un ticket de queja. */
internacional.post('/pedidos/:id/disputa-cobro', async (c) => {
  const u = exigir(c, 'cliente');
  const { motivo } = await leerCuerpo(c, z.object({ motivo: z.string().trim().min(5).max(500) }));
  const db = base(c);
  const id = c.req.param('id');
  const p = await db
    .prepare(
      "SELECT id, metodo_pago, cobro_estado, monto_recibido, total, zona_id FROM pedidos WHERE id = ? AND cliente_id = ? AND metodo_pago <> 'tarjeta'",
    )
    .bind(id, u.id)
    .first<Record<string, unknown>>();
  if (!p) throw new ErrorDatos('Ese pedido no se cobra en mano.', undefined, 409);
  const t = await crearTicket(c.env, db, {
    tipo: 'queja',
    nombre: u.nombre,
    correo: u.correo,
    idioma: u.idioma === 'en' ? 'en' : 'es',
    asunto: `Disputa de cobro directo · pedido #${id.slice(0, 6).toUpperCase()}`,
    mensaje: motivo,
    datos: {
      metodoPago: p.metodo_pago,
      cobroEstado: p.cobro_estado,
      montoRecibido: p.monto_recibido,
      total: p.total,
    },
    usuarioId: u.id,
    pedidoId: id,
    zonaId: String(p.zona_id),
  });
  return c.json({ ticket: t }, 201);
});

/** Lo que la app del cliente necesita saber del país de su zona: qué formas de pago hay (público). */
internacional.get('/pais', async (c) => {
  const db = base(c);
  const u = c.get('usuario');
  // C-PAIS-DEL-RESTAURANTE: con el restaurante del carrito, el país de SU zona (donde se pide).
  const rid = c.req.query('restauranteId');
  const deRest = rid
    ? await db
        .prepare('SELECT zona_id FROM restaurantes WHERE id = ?')
        .bind(rid)
        .first<{ zona_id: string | null }>()
    : null;
  const z = deRest?.zona_id
    ? deRest
    : u
      ? await db
          .prepare('SELECT zona_id FROM usuarios WHERE id = ?')
          .bind(u.id)
          .first<{ zona_id: string | null }>()
      : null;
  // C-NUNCA-MIAMI-POR-DEFECTO: el pasajero sin ciudad ve las formas de pago de su país.
  const { pais, moneda } = deRest?.zona_id
    ? await paisDeZona(db, deRest.zona_id)
    : await paisYMonedaDeCliente(db, u?.id, z?.zona_id);
  const cfg = await leerConfigPais(db, pais);
  return c.json({
    pais,
    moneda,
    decimales: cfg.decimales,
    // C-CIUDAD-JUEGO: un restaurante robot del juego cobra en efectivo (solo pruebas y local).
    efectivoActivo:
      cfg.efectivoActivo || (deRest ? await efectivoDeJuego(c.req.url, db, rid) : false),
    transferenciaRepartidorActiva: cfg.transferenciaRepartidorActiva,
    // C-COMIDA-PAGO-RESTAURANTE: en este país la comida se paga directo al restaurante (pago móvil)
    // y al conductor solo el envío. El carrito lo dice antes de pedir.
    comidaPagoRestaurante: Boolean(cfg.comidaPagoRestaurante),
    // C-COMIDA-VENEZUELA: la tarjeta (Stripe) solo en Estados Unidos. Venezuela cobra en dólares,
    // pero en mano: que la moneda sea USD no enciende la tarjeta.
    tarjetaActiva: pais === 'US',
  });
});
