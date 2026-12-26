import {
  type ReciboViaje,
  TEXTOS_RECIBO_VIAJE,
  datosPais,
  reciboParaMostrar,
} from '@tumbite/compartido';
import { Hono } from 'hono';
import { z } from 'zod';
import { enviarCorreo } from '../correo';
import { nuevoToken } from '../cripto';
import type { Env } from '../env';
import { pdfReciboViaje } from '../recibo/reciboPdf';
import {
  apartarReciboWhatsapp,
  canalReciboWhatsapp,
  celularEnmascarado,
  estadoReciboWhatsapp,
  mandarReciboPorMeta,
  marcarReciboWhatsapp,
  type ResultadoMeta,
  sinIntentosReciboWhatsapp,
} from '../recibo/reciboWhatsapp';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { tarjetaRetenida } from '../cobroRetenido';
import { filaRecibo, recibo } from './viajesHistorial';

/**
 * C-RECIBO-VIAJE (25 dic 2026, pedido de los clientes) — todos los países. El «Recibo de viaje» que
 * se entrega al pasajero al terminar la carrera. No es una factura fiscal.
 *
 * - C-RECIBO-UNA-SOLA-PIEZA: la página pública, el PDF y el correo salen de `reciboParaMostrar`
 *   sobre la misma fila del historial (C-VIAJES-HISTORIAL): los cuatro dicen el mismo total.
 * - C-RECIBO-SOLO-SI-LO-PIDE: fuera de los países donde la ley exige recibo electrónico (perfil del
 *   país, `reciboPorCorreoSiempre`: hoy EE. UU.), nada sale por correo sin que el pasajero lo pida
 *   («Por correo», y si quiere «Recordar mi elección»). «No, gracias» recordado apaga la pregunta.
 * - Un solo correo por viaje (`recibos_envios`), aunque se toque el botón dos veces.
 * - El conductor entrega el recibo con un código QR: un enlace largo y secreto por viaje
 *   (`recibos_enlaces`). El conductor nunca ve el correo ni el celular del pasajero.
 * - Por WhatsApp (paso 2, recibo/reciboWhatsapp.ts): apagado por país, con tope diario, solo si lo pide
 *   y solo al celular confirmado de su cuenta. Si no se puede, queda «Por correo».
 * - Nada escribe por mirar: el enlace se crea al tocar «Entregar recibo», «Compartir» o al enviar.
 *
 * Ficha: docs/investigaciones-rea/2026-12-25-recibo-de-viaje.md.
 */
export const reciboViaje = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Días que el enlace público de un recibo sigue abriendo, contados desde el viaje. */
export const DIAS_ENLACE_RECIBO = 90;
export const CANALES_RECIBO = ['correo', 'whatsapp', 'ninguno'] as const;
export type CanalRecibo = (typeof CANALES_RECIBO)[number];

const esCanal = (x: unknown): x is CanalRecibo =>
  (CANALES_RECIBO as readonly unknown[]).includes(x);
export const sitioDe = (env: Env, url: string) =>
  (env.SITIO_URL ?? new URL(url).origin).replace(/\/$/, '');

/** «a•••@dominio.com»: el pasajero reconoce su correo sin que quede escrito entero en la pantalla. */
export function correoEnmascarado(correo: string): string {
  const [usuario = '', dominio = ''] = correo.split('@');
  return `${usuario.slice(0, 1)}•••@${dominio}`;
}

/** Una cuenta sin correo real (alta por celular) guarda una dirección `.invalid`: no recibe nada. */
const tieneCorreoReal = (correo: string | null | undefined) =>
  !!correo && correo.includes('@') && !correo.trim().toLowerCase().endsWith('.invalid');

async function preferencia(db: D1Database, usuarioId: string): Promise<CanalRecibo | null> {
  const f = await db
    .prepare('SELECT canal FROM recibos_preferencia WHERE usuario_id = ?')
    .bind(usuarioId)
    .first<{ canal: string }>();
  return esCanal(f?.canal) ? f.canal : null;
}

/**
 * El enlace público del recibo de un viaje: el mismo cada vez mientras esté vigente. Vence a los 90
 * días de creado; si se pide otra vez después, se renueva con un código nuevo (el viejo deja de
 * abrir). Así «Descargar PDF», «Compartir» y el código QR nunca entregan un enlace muerto.
 */
export async function enlaceDeRecibo(
  db: D1Database,
  sitio: string,
  operacionId: string,
  idioma: 'es' | 'en',
): Promise<{ url: string; pdf: string }> {
  await db
    .prepare(
      `INSERT INTO recibos_enlaces (operacion_id, codigo) VALUES (?1, ?2)
       ON CONFLICT(operacion_id) DO UPDATE SET codigo = ?2, creado_en = datetime('now')
        WHERE recibos_enlaces.creado_en < datetime('now', '-${DIAS_ENLACE_RECIBO} days')`,
    )
    .bind(operacionId, nuevoToken())
    .run();
  const f = await db
    .prepare('SELECT codigo FROM recibos_enlaces WHERE operacion_id = ?')
    .bind(operacionId)
    .first<{ codigo: string }>();
  const codigo = f?.codigo ?? '';
  return {
    url: `${sitio}${idioma === 'es' ? '/es' : ''}/receipt/${codigo}`,
    pdf: `${sitio}/datos/recibos/${codigo}/pdf?idioma=${idioma}`,
  };
}

/** El texto del correo: los renglones «Etiqueta: valor» se pintan como tabla (plantilla de correos). */
export function textoCorreoRecibo(
  r: ReciboViaje,
  idioma: 'es' | 'en',
  pila: string,
  url: string,
): { asunto: string; texto: string } {
  const m = reciboParaMostrar(r, idioma);
  const t = idioma === 'en' ? TEXTOS_RECIBO_VIAJE.en : TEXTOS_RECIBO_VIAJE.es;
  const sinDosPuntos = (x: string) => x.replace(/:/g, '').slice(0, 40);
  const filas = [
    [t.numero, m.numero],
    [t.fecha, m.fecha],
    [t.servicio, m.servicio],
    [t.recogida, m.origen],
    [t.destino, m.destino],
    ...m.lineas.map((l) => [l.etiqueta, l.valor]),
    ...(m.enMano ? [[m.enMano.etiqueta, `${m.enMano.valor} (${m.enMano.tasa})`]] : []),
    ...m.datos.map((d) => [d.etiqueta, d.valor]),
  ].map(([k, v]) => `${sinDosPuntos(k ?? '')}: ${v}`);
  const es = idioma === 'es';
  return {
    asunto: es ? `Recibo de tu viaje · ${m.fecha}` : `Your ride receipt · ${m.fecha}`,
    texto: [
      es ? `Hola, ${pila}:` : `Hi ${pila},`,
      es
        ? 'Aquí está el recibo de tu viaje con Divoox.'
        : 'Here is the receipt for your Divoox ride.',
      filas.join('\n'),
      es
        ? `Míralo completo o descárgalo en PDF: ${url}`
        : `See it in full or download the PDF: ${url}`,
      m.leyenda,
    ].join('\n\n'),
  };
}

export type ResultadoEnvioRecibo =
  'enviado' | 'ya_enviado' | 'sin_correo' | 'no_terminado' | 'en_revision' | 'fallo';

/**
 * Manda el recibo de un viaje terminado al correo de su pasajero. Un solo correo por viaje: el
 * segundo intento responde «ya_enviado» sin escribirle otra vez. Si el envío falla, se borra la marca
 * para que se pueda reintentar.
 */
export async function enviarReciboPorCorreo(
  env: Env,
  db: D1Database,
  sitio: string,
  operacionId: string,
): Promise<ResultadoEnvioRecibo> {
  const f = await filaRecibo(db, operacionId, 'enlace');
  if (!f || f.estado !== 'terminado') return 'no_terminado';
  // C-INICIO-IMPOSIBLE-DE-OLVIDAR: un cobro en revisión no lleva recibo; sale cuando el equipo lo aprueba.
  if (await tarjetaRetenida(db, operacionId)) return 'en_revision';
  const u = await db
    .prepare('SELECT correo, nombre, idioma FROM usuarios WHERE id = ?')
    .bind(f.cliente_id)
    .first<{ correo: string; nombre: string; idioma: string | null }>();
  if (!u || !tieneCorreoReal(u.correo)) return 'sin_correo';
  const marca = await db
    .prepare("INSERT OR IGNORE INTO recibos_envios (operacion_id, canal) VALUES (?, 'correo')")
    .bind(operacionId)
    .run();
  if (!marca.meta?.changes) return 'ya_enviado';
  // Si algo falla después de la marca (el correo o cualquier paso), la marca se quita: se puede
  // reintentar y nunca queda «ya enviado» un recibo que no salió.
  try {
    const idioma = u.idioma === 'en' ? 'en' : 'es';
    const { url } = await enlaceDeRecibo(db, sitio, operacionId, idioma);
    const { asunto, texto } = textoCorreoRecibo(
      recibo(f),
      idioma,
      u.nombre.trim().split(/\s+/)[0] ?? '',
      url,
    );
    const r = await enviarCorreo(env, {
      de: 'avisos',
      para: u.correo,
      asunto,
      texto,
      idioma,
      tipo: 'recibo-viaje',
    });
    // Aplazado por el cupo del día cuenta como enviado: sale solo mañana (C-CORREO-CUPO).
    if (r.ok || r.porCupo === 'aplazado') return 'enviado';
    console.error('recibo: el correo no salió', operacionId, r);
  } catch (e) {
    console.error('recibo: fallo al armar o enviar el correo', operacionId, e);
  }
  await db
    .prepare("DELETE FROM recibos_envios WHERE operacion_id = ? AND canal = 'correo'")
    .bind(operacionId)
    .run();
  return 'fallo';
}

export type ResultadoReciboWhatsapp =
  | 'enviado'
  | 'ya_enviado'
  | 'no_disponible'
  | 'no_terminado'
  | 'en_revision'
  | 'fallo'
  | 'sin_confirmar';

const nombrePdf = (r: ReciboViaje, idioma: 'es' | 'en') =>
  `${idioma === 'en' ? 'divoox-receipt' : 'recibo-divoox'}-${reciboParaMostrar(r, idioma).numero}.pdf`;

/**
 * Manda el recibo de un viaje terminado al WhatsApp de su pasajero: el celular confirmado de su propia
 * cuenta, nunca otro. Un solo mensaje por viaje. Nunca lanza por culpa de Meta: responde «fallo» (o
 * «sin_confirmar», si Meta no contestó y pudo haber salido) y la app ofrece el correo.
 */
export async function enviarReciboPorWhatsapp(
  env: Env,
  db: D1Database,
  sitio: string,
  operacionId: string,
): Promise<ResultadoReciboWhatsapp> {
  const f = await filaRecibo(db, operacionId, 'enlace');
  if (!f || f.estado !== 'terminado') return 'no_terminado';
  // C-INICIO-IMPOSIBLE-DE-OLVIDAR: un cobro en revisión no lleva recibo por ningún canal. Se corta
  // antes de apartar: no llama a Meta ni gasta el tope del día ni un intento del recibo.
  if (await tarjetaRetenida(db, operacionId)) return 'en_revision';
  const yaVa = async (): Promise<ResultadoReciboWhatsapp | null> => {
    const e = await estadoReciboWhatsapp(db, operacionId);
    if (e === 'enviado') return 'ya_enviado';
    // Uno en camino o sin respuesta de Meta pudo haber salido: no se manda otro ni se promete.
    return e === 'enviando' || e === 'sin_respuesta' ? 'sin_confirmar' : null;
  };
  const antes = await yaVa();
  if (antes) return antes;
  if (await sinIntentosReciboWhatsapp(db, operacionId)) return 'no_disponible';
  const canal = await canalReciboWhatsapp(env, db, { usuarioId: f.cliente_id, pais: f.pais });
  if (!canal) return 'no_disponible';
  if (!(await apartarReciboWhatsapp(db, operacionId, f.pais ?? '', canal.tope)))
    return (await yaVa()) ?? 'no_disponible';
  let r: ResultadoMeta = { estado: 'fallido', wamid: null };
  try {
    const { idioma } = canal;
    const enlace = await enlaceDeRecibo(db, sitio, operacionId, idioma);
    const datos = recibo(f);
    const m = reciboParaMostrar(datos, idioma);
    r = await mandarReciboPorMeta(env, db, {
      canal,
      usuarioId: f.cliente_id,
      operacionId,
      valores: [
        // Meta rechaza una variable vacía.
        canal.nombre.trim().split(/\s+/)[0] || (idioma === 'en' ? 'there' : 'pasajero'),
        m.fecha,
        m.lineas.find((l) => l.tipo === 'total')?.valor ?? '-',
      ],
      pdf: { enlace: enlace.pdf, nombre: nombrePdf(datos, idioma) },
      codigo: enlace.url.split('/').pop() ?? '',
    });
  } catch (e) {
    console.error('recibo: fallo al armar el de WhatsApp', operacionId, e);
  }
  await marcarReciboWhatsapp(db, operacionId, r);
  if (r.estado === 'enviado') return 'enviado';
  return r.estado === 'sin_respuesta' ? 'sin_confirmar' : 'fallo';
}

/**
 * Al terminar el viaje: el recibo sale solo si el país lo exige o si el pasajero dejó recordado
 * «Por correo» o «Por WhatsApp». En cualquier otro caso no sale nada (C-RECIBO-SOLO-SI-LO-PIDE). Nunca frena el cierre.
 */
export async function reciboAlTerminar(
  env: Env | undefined,
  db: D1Database,
  sitio: string,
  operacionId: string,
): Promise<ResultadoEnvioRecibo | ResultadoReciboWhatsapp | 'no_pedido'> {
  if (!env) return 'no_pedido';
  const f = await db
    .prepare(
      `SELECT o.cliente_id AS clienteId, (SELECT z.pais FROM zonas z WHERE z.id = o.zona_id) AS pais,
              (SELECT p.canal FROM recibos_preferencia p WHERE p.usuario_id = o.cliente_id) AS canal
         FROM operaciones o WHERE o.id = ?`,
    )
    .bind(operacionId)
    .first<{ clienteId: string; pais: string | null; canal: string | null }>();
  if (!f) return 'no_pedido';
  const siempre = datosPais(f.pais)?.reciboPorCorreoSiempre === true;
  if (!siempre && f.canal === 'whatsapp')
    return enviarReciboPorWhatsapp(env, db, sitio, operacionId);
  if (!siempre && f.canal !== 'correo') return 'no_pedido';
  return enviarReciboPorCorreo(env, db, sitio, operacionId);
}

async function viajeTerminadoDe(
  db: D1Database,
  id: string,
  quien: 'cliente' | 'conductor',
  uid: string,
) {
  const f = await filaRecibo(db, id, quien, uid);
  if (!f) throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  if (f.estado !== 'terminado')
    throw new ErrorDatos('El recibo está listo cuando el viaje termina.', undefined, 409);
  if (await tarjetaRetenida(db, id))
    throw new ErrorDatos(
      'Este viaje no tiene recibo: su pago está en revisión o no se cobró.',
      undefined,
      409,
    );
  return f;
}

/**
 * Lo que la pantalla de cierre necesita para la pregunta «¿Quieres tu recibo?»: si hay que
 * preguntar, por dónde lo eligió, si ya salió y a qué correo (enmascarado). Solo lee.
 */
reciboViaje.get('/viajes/:id/recibo/entrega', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const f = await filaRecibo(db, c.req.param('id'), 'cliente', u.id);
  if (!f) throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  const [canal, envio, porWhatsapp] = await Promise.all([
    preferencia(db, u.id),
    db
      .prepare("SELECT 1 AS si FROM recibos_envios WHERE operacion_id = ? AND canal = 'correo'")
      .bind(f.id)
      .first<{ si: number }>(),
    estadoReciboWhatsapp(db, f.id),
  ]);
  const siempre = datosPais(f.pais)?.reciboPorCorreoSiempre === true;
  const conCorreo = tieneCorreoReal(u.correo);
  const terminado = f.estado === 'terminado';
  // Se ofrece si no salió ya (lo que Meta rechazó se puede volver a pedir, hasta agotar los intentos).
  // C-INICIO-IMPOSIBLE-DE-OLVIDAR: un cobro en revisión no lleva recibo por ningún canal.
  const retenida = terminado && (await tarjetaRetenida(db, f.id));
  const whatsapp =
    terminado &&
    !retenida &&
    (porWhatsapp === null ||
      (porWhatsapp === 'fallido' && !(await sinIntentosReciboWhatsapp(db, f.id))))
      ? await canalReciboWhatsapp(c.env, db, { usuarioId: u.id, pais: f.pais })
      : null;
  // Eligió WhatsApp y este no salió (Meta falló, o hoy no está disponible): se le pregunta otra vez.
  const whatsappNoSalio =
    canal === 'whatsapp' &&
    (porWhatsapp === 'fallido' ||
      porWhatsapp === 'sin_respuesta' ||
      (porWhatsapp === null && whatsapp === null));
  const salioPorWhatsapp = porWhatsapp === 'enviado' || porWhatsapp === 'enviando';
  return c.json({
    terminado,
    canal,
    siempre,
    enviado: !!envio,
    tieneCorreo: conCorreo,
    correo: conCorreo ? correoEnmascarado(u.correo) : '',
    whatsapp: {
      disponible: whatsapp !== null,
      numero: whatsapp ? celularEnmascarado(whatsapp.para) : '',
      enviado: porWhatsapp === 'enviado',
    },
    // Se pregunta solo si el viaje terminó, no hay elección recordada (o la de WhatsApp no salió), no
    // salió ya, el país no lo manda siempre y el cobro no está en revisión.
    preguntar:
      terminado &&
      (canal === null || whatsappNoSalio) &&
      !envio &&
      !salioPorWhatsapp &&
      !siempre &&
      !retenida,
  });
});

/** El país del último viaje de la persona: de él salen las reglas de su recibo. */
async function paisUltimoViaje(db: D1Database, usuarioId: string): Promise<string | null> {
  const f = await db
    .prepare(
      `SELECT z.pais FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         JOIN zonas z ON z.id = o.zona_id WHERE o.cliente_id = ? ORDER BY o.creado_en DESC LIMIT 1`,
    )
    .bind(usuarioId)
    .first<{ pais: string | null }>();
  return f?.pais ?? null;
}

reciboViaje.get('/recibos/preferencia', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const conCorreo = tieneCorreoReal(u.correo);
  // Donde la ley exige el recibo, sale siempre y no hay nada que elegir.
  const pais = await paisUltimoViaje(db, u.id);
  const whatsapp = await canalReciboWhatsapp(c.env, db, { usuarioId: u.id, pais });
  return c.json({
    whatsapp: {
      disponible: whatsapp !== null,
      numero: whatsapp ? celularEnmascarado(whatsapp.para) : '',
    },
    siempre: datosPais(pais)?.reciboPorCorreoSiempre === true,
    canal: await preferencia(db, u.id),
    tieneCorreo: conCorreo,
    correo: conCorreo ? correoEnmascarado(u.correo) : '',
  });
});

/** `canal: null` borra la elección: la app vuelve a preguntar al terminar el próximo viaje. */
export const cuerpoPreferenciaRecibo = z.object({
  canal: z.enum(CANALES_RECIBO).nullable(),
});

reciboViaje.put('/recibos/preferencia', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const d = await leerCuerpo(c, cuerpoPreferenciaRecibo);
  if (d.canal === 'correo' && !tieneCorreoReal(u.correo))
    throw new ErrorDatos('Agrega tu correo en tu cuenta para recibir el recibo.', undefined, 409);
  if (
    d.canal === 'whatsapp' &&
    !(await canalReciboWhatsapp(c.env, db, {
      usuarioId: u.id,
      pais: await paisUltimoViaje(db, u.id),
    }))
  )
    throw new ErrorDatos(
      'El recibo por WhatsApp no está disponible para tu cuenta ahora.',
      undefined,
      409,
    );
  if (d.canal === null)
    await db.prepare('DELETE FROM recibos_preferencia WHERE usuario_id = ?').bind(u.id).run();
  else await recordarCanal(db, u.id, d.canal);
  return c.json({ canal: d.canal });
});

export const cuerpoEnviarRecibo = z.object({
  /** Sin canal es el correo (las apps de antes del paso 2). */
  canal: z.enum(['correo', 'whatsapp']).default('correo'),
  recordar: z.boolean().default(false),
});

const recordarCanal = (db: D1Database, usuarioId: string, canal: CanalRecibo) =>
  db
    .prepare(
      `INSERT INTO recibos_preferencia (usuario_id, canal) VALUES (?1, ?2)
       ON CONFLICT(usuario_id) DO UPDATE SET canal = ?2, actualizado_en = datetime('now')`,
    )
    .bind(usuarioId, canal)
    .run();

/** «Por correo» o «Por WhatsApp»: manda el recibo de este viaje ahora y, si lo pide, recuerda la elección. */
reciboViaje.post('/viajes/:id/recibo/enviar', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const d = await leerCuerpo(c, cuerpoEnviarRecibo);
  const f = await viajeTerminadoDe(db, c.req.param('id'), 'cliente', u.id);
  if (d.canal === 'whatsapp') {
    const r = await enviarReciboPorWhatsapp(c.env, db, sitioDe(c.env, c.req.url), f.id);
    if (r === 'sin_confirmar')
      throw new ErrorDatos(
        'No pudimos confirmar el envío por WhatsApp. Si no te llega, recíbelo por correo o descárgalo en PDF.',
        undefined,
        503,
      );
    if (r !== 'enviado' && r !== 'ya_enviado')
      throw new ErrorDatos(
        'No pudimos enviar tu recibo por WhatsApp. Recíbelo por correo o descárgalo en PDF.',
        undefined,
        r === 'fallo' ? 503 : 409,
      );
    if (d.recordar) await recordarCanal(db, u.id, 'whatsapp');
    return c.json({
      enviado: r === 'enviado',
      yaEnviado: r === 'ya_enviado',
      recordado: d.recordar,
    });
  }
  if (!tieneCorreoReal(u.correo))
    throw new ErrorDatos('Agrega tu correo en tu cuenta para recibir el recibo.', undefined, 409);
  const resultado = await enviarReciboPorCorreo(c.env, db, sitioDe(c.env, c.req.url), f.id);
  if (resultado === 'fallo')
    throw new ErrorDatos(
      'No pudimos enviar el recibo ahora. Inténtalo de nuevo en un momento.',
      undefined,
      503,
    );
  if (d.recordar) await recordarCanal(db, u.id, 'correo');
  // Un solo correo por viaje: si ya salió, se dice (no se promete un segundo envío a un correo que
  // quizá cambió). El recibo sigue en la app, con su PDF.
  return c.json({
    enviado: resultado === 'enviado',
    yaEnviado: resultado === 'ya_enviado',
    correo: correoEnmascarado(u.correo),
    recordado: d.recordar,
  });
});

/** «Compartir» y «Descargar PDF» del pasajero: el enlace público de su recibo. */
reciboViaje.post('/viajes/:id/recibo/enlace', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const f = await viajeTerminadoDe(db, c.req.param('id'), 'cliente', u.id);
  return c.json(
    await enlaceDeRecibo(db, sitioDe(c.env, c.req.url), f.id, u.idioma === 'en' ? 'en' : 'es'),
  );
});

/**
 * «Entregar recibo» del conductor: el enlace que va en el código QR. Sale en el idioma del pasajero
 * (es quien lo abre). El conductor no recibe ningún dato de contacto.
 */
reciboViaje.post('/conductor/viajes/:id/recibo/enlace', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const f = await viajeTerminadoDe(db, c.req.param('id'), 'conductor', u.id);
  const cliente = await db
    .prepare('SELECT idioma FROM usuarios WHERE id = ?')
    .bind(f.cliente_id)
    .first<{ idioma: string | null }>();
  return c.json(
    await enlaceDeRecibo(
      db,
      sitioDe(c.env, c.req.url),
      f.id,
      cliente?.idioma === 'en' ? 'en' : 'es',
    ),
  );
});

/**
 * El recibo por su código secreto, sin cuenta. Vence a los 90 días de creado el enlace. Lo público no
 * lleva el id interno del viaje (solo su número corto) ni el código del regalo.
 */
async function reciboPorCodigo(db: D1Database, codigo: string) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(codigo)) return null;
  const e = await db
    .prepare(
      `SELECT e.operacion_id AS id FROM recibos_enlaces e
        WHERE e.codigo = ? AND e.creado_en >= datetime('now', '-${DIAS_ENLACE_RECIBO} days')`,
    )
    .bind(codigo)
    .first<{ id: string }>();
  if (!e) return null;
  const f = await filaRecibo(db, e.id, 'enlace');
  if (!f || f.estado !== 'terminado') return null;
  const r = recibo(f);
  return { ...r, id: r.id.slice(0, 8), regalo: r.regalo ? { ...r.regalo, codigo: '' } : null };
}

const NO_EXISTE = 'Este recibo no existe o su enlace ya venció.';

reciboViaje.get('/recibos/:codigo', async (c) => {
  const r = await reciboPorCodigo(base(c), c.req.param('codigo'));
  if (!r) throw new ErrorDatos(NO_EXISTE, undefined, 404);
  c.header('Cache-Control', 'private, no-store');
  c.header('X-Robots-Tag', 'noindex, nofollow');
  return c.json({ recibo: r });
});

reciboViaje.get('/recibos/:codigo/pdf', async (c) => {
  const r = await reciboPorCodigo(base(c), c.req.param('codigo'));
  if (!r) throw new ErrorDatos(NO_EXISTE, undefined, 404);
  const idioma = c.req.query('idioma') === 'en' ? 'en' : 'es';
  const pdf = await pdfReciboViaje(r, idioma);
  return new Response(pdf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${nombrePdf(r, idioma)}"`,
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
});
