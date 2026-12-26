import { cuentaSoloPersonas, pideSinIa } from '../camila/atencionPersonas';
import { atenderPedidoSinIa } from '../camila/pedidoSinIa';
import { conSeguimiento } from '../camila/inteligencia';
import { correoSinErrata, ERRATA_CORREO } from '@tumbite/compartido';
import {
  estadoRegaloCliente,
  nombreDeCuenta,
  preguntaPorRegalo,
  respuestaRegalo,
} from '../camila/regaloCliente';
import { guardarFoto } from '../fotoLimpia';
import {
  type Atencion,
  LO_RESPONDE_EL_EQUIPO,
  atenderTicketsAtrasados,
  camilaAtiendeTicket,
  celularDe,
} from '../camila/ticketsCamila';
import { topesDeZona } from '../internacional/tarifas';
import { devolverParcial, leerConfigQuejas } from '../devoluciones';
import { Hono } from 'hono';
import { z } from 'zod';
import { zCelular } from '@tumbite/compartido';
import type { AccesoInterno, Idioma } from '@tumbite/compartido';
import { desdeLaApp, paginaDentroDeLaApp } from '../desdeLaApp';
import type { Env } from '../env';
import { nuevoId, nuevoToken } from '../cripto';
import { enviarCorreo, type Remitente } from '../correo';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import {
  MAX_ADJUNTOS_MENSAJE,
  MAX_ADJUNTO_BYTES,
  adjuntosDe,
  firmaAdjuntoValida,
  tipoAdjunto,
} from '../adjuntosTicket';
import { pasaTurnstile } from '../turnstile';
import { SOY_CONTACTO, rangoPrefijo, topeReembolsoSinRevision } from '@tumbite/compartido';
import { ErrorDatos, leerCuerpo } from '../validar';
import { MAX_FOTO_BYTES, tipoReal } from './fotos';
import { rutaSuperadmin } from '../superadmin';
import { cuentaDelTicket } from '../cuentaDelTicket';
import { LARGO_MAXIMO_REDACCION, mejorarRedaccion } from '../mejorarRedaccion';
import {
  accesoDe,
  alcancePedidosDe,
  filtroAlcance,
  servicioOperacionSql,
  servicioTicketSql,
} from '../accesoInterno';

/**
 * Tickets (como en YaDominios Cloud): cada formulario abre una conversación. La persona recibe por
 * correo su enlace secreto /t/<codigo> (largo, no se adivina, no se indexa) y ahí conversa con el
 * equipo; a Richard le llega el aviso desde no-reply con el enlace a su superadmin. Cada respuesta
 * avisa al otro lado. Candado C-TICKETS.
 */
export const tickets = new Hono<{ Bindings: Env; Variables: Variables }>();

export type TipoTicket =
  | 'espera_comensal'
  | 'espera_restaurante'
  | 'espera_repartidor'
  | 'franquicia'
  | 'queja'
  | 'soporte';

const SITIO = 'https://divoox.com';

/**
 * C-MONITOREO-SERVICIOS: de qué servicio es un reclamo, al leer: el del viaje enlazado (auto, moto o
 * envío), o comida o tiendas según el comercio del pedido, o «general». Dos búsquedas por llave
 * primaria por fila; no se guarda nada.
 */
const SERVICIO_TICKET_SQL = `COALESCE(
  (SELECT CASE o.servicio_id WHEN 'carro' THEN 'auto' WHEN 'moto' THEN 'moto' WHEN 'envios' THEN 'envios' END
     FROM operaciones o WHERE o.id = tickets.operacion_id),
  (SELECT CASE WHEN r.tipo_comercio = 'restaurante' THEN 'comida' ELSE 'tiendas' END
     FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id WHERE p.id = tickets.pedido_id),
  'general')`;
const SERVICIOS_TICKET = ['comida', 'tiendas', 'auto', 'moto', 'envios', 'general'];
const enlacePublico = (codigo: string) => `${SITIO}/t/${codigo}`;

const NOMBRE_TIPO: Record<TipoTicket, Record<Idioma, string>> = {
  espera_comensal: { es: 'Lista de espera (cliente)', en: 'Waitlist (customer)' },
  espera_restaurante: { es: 'Lista de espera (restaurante)', en: 'Waitlist (restaurant)' },
  espera_repartidor: { es: 'Lista de espera (repartidor)', en: 'Waitlist (driver)' },
  franquicia: { es: 'Franquicia', en: 'Franchise' },
  queja: { es: 'Queja', en: 'Complaint' },
  soporte: { es: 'Soporte', en: 'Support' },
};
const REMITENTE_DE: Record<TipoTicket, Remitente> = {
  espera_comensal: 'hola',
  espera_restaurante: 'hola',
  espera_repartidor: 'hola',
  franquicia: 'ventas',
  queja: 'soporte',
  soporte: 'soporte',
};

export type NuevoTicket = {
  tipo: TipoTicket;
  nombre: string;
  correo: string;
  telefono?: string;
  pais?: string;
  ciudad?: string;
  idioma: Idioma;
  asunto: string;
  mensaje: string;
  datos?: Record<string, unknown>;
  usuarioId?: string | null;
  pedidoId?: string | null;
  zonaId?: string | null;
  /** Primer párrafo del correo de confirmación (p. ej. la bienvenida a la lista de espera). */
  intro?: string;
  /** Asunto del correo a la persona, si no es el del ticket. */
  asuntoCorreo?: string;
};

function adminsDe(env: Env): string[] {
  return (env.ADMIN_CORREOS ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}

async function enlaceAdmin(env: Env, ticketId: string): Promise<string> {
  const ruta = await rutaSuperadmin(env);
  return ruta ? `${SITIO}/panel/${ruta}/tickets/${ticketId}` : `${SITIO}/panel`;
}

/** Crea el ticket con su primer mensaje y avisa a los dos lados. Nunca deja el envío a medias. */
export async function crearTicket(
  env: Env,
  db: D1Database,
  t: NuevoTicket,
  /**
   * Sentencias que van en el MISMO lote que el ticket (todo o nada). Si una falla (por ejemplo, un
   * INSERT que choca con su clave única), no nace el ticket ni sale ningún correo.
   */
  junto?: (ticketId: string) => D1PreparedStatement[],
): Promise<{ id: string; codigo: string }> {
  const id = nuevoId();
  const codigo = nuevoToken();
  // C-CAMILA-SOPORTE-SIN-PERMISO: Camila no mira las solicitudes de franquicia; el pedido de no usar IA, sí vale.
  if (t.tipo === 'franquicia')
    await atenderPedidoSinIa(
      env,
      db,
      { usuarioId: t.usuarioId ?? null, correo: t.correo, nombre: t.nombre, idioma: t.idioma },
      t.mensaje,
    );
  await db.batch([
    db
      .prepare(
        `INSERT INTO tickets (id, codigo, tipo, nombre, correo, telefono, pais, ciudad, idioma, asunto, datos_json, usuario_id, pedido_id, zona_id)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(
        id,
        codigo,
        t.tipo,
        t.nombre,
        t.correo,
        t.telefono ?? '',
        t.pais ?? '',
        t.ciudad ?? '',
        t.idioma,
        t.asunto,
        JSON.stringify(t.datos ?? {}),
        t.usuarioId ?? null,
        t.pedidoId ?? null,
        t.zonaId ?? null,
      ),
    db
      .prepare(
        "INSERT INTO ticket_mensajes (id, ticket_id, autor, texto) VALUES (?, ?, 'persona', ?)",
      )
      .bind(nuevoId(), id, t.mensaje),
    ...(junto?.(id) ?? []),
  ]);

  // C-CAMILA-TICKETS: antes de la confirmación, Camila contesta lo frecuente (con el enlace de su app y
  // su celular) o lo deja al equipo con prioridad. «No recibí mi regalo» de un cliente lo contesta
  // C-CAMILA-REGALO-CLIENTE más abajo. Si Camila falla, el ticket queda como siempre (y la vuelta del
  // reloj lo vuelve a intentar): nunca en silencio, queda en el registro.
  const atencion: Atencion =
    (t.tipo === 'queja' || t.tipo === 'soporte') &&
    preguntaPorRegalo(t.mensaje) &&
    !pideSinIa(t.mensaje)
      ? { hecho: 'nada' }
      : await camilaAtiendeTicket(env, db, id).catch((e: unknown): Atencion => {
          console.error('tickets: Camila no pudo atender el ticket', id, e);
          return { hecho: 'nada' };
        });

  const en = t.idioma === 'en';
  const enlace = enlacePublico(codigo);
  const confirmacion = [
    en ? `Hi ${t.nombre},` : `Hola, ${t.nombre}.`,
    '',
    atencion.hecho === 'respondio'
      ? // La lista de espera conserva su bienvenida; Camila suma lo demás (sin repetir el saludo).
        t.tipo.startsWith('espera_') && t.intro
        ? `${t.intro}\n\n${
            atencion.tema === 'espera'
              ? atencion.sinSaludo.split('\n\n').slice(1).join('\n\n')
              : atencion.sinSaludo
          }`
        : atencion.sinSaludo
      : atencion.hecho === 'equipo'
        ? (t.intro ?? (en ? LO_RESPONDE_EL_EQUIPO.en : LO_RESPONDE_EL_EQUIPO.es))
        : (t.intro ??
          (en
            ? 'We received your message and we’ll reply soon.'
            : 'Recibimos tu mensaje y te respondemos pronto.')),
    '',
    en
      ? 'Your conversation with our team lives here (keep this link, it’s private):'
      : 'Tu conversación con nuestro equipo está aquí (guarda este enlace, es privado):',
    enlace,
    '',
    en
      ? 'We’ll email you every time we reply.'
      : 'Te avisamos por correo cada vez que te respondamos.',
  ].join('\n');
  await enviarCorreo(env, {
    de: REMITENTE_DE[t.tipo],
    para: t.correo,
    asunto: t.asuntoCorreo ?? `${t.asunto} · Divoox`,
    texto: confirmacion,
    // C-CORREO-CUPO: la respuesta a un ticket es indispensable (el asunto lo escribe la persona).
    prioridad: 'indispensable',
    tipo: 'ticket recibido',
  });

  const admin = await enlaceAdmin(env, id);
  const resumen = [
    `${NOMBRE_TIPO[t.tipo].es}: ${t.asunto}`,
    '',
    `De: ${t.nombre} <${t.correo}>${t.telefono ? ` · ${t.telefono}` : ''}`,
    t.pais || t.ciudad ? `Lugar: ${[t.ciudad, t.pais].filter(Boolean).join(', ')}` : '',
    '',
    t.mensaje,
    '',
    atencion.hecho === 'respondio'
      ? `Camila ya le respondió (${atencion.tema}). Puedes ver y corregir su respuesta en el ticket.`
      : atencion.hecho === 'equipo'
        ? `Camila lo dejó para el equipo (${atencion.motivo}, prioridad ${atencion.prioridad}).`
        : '',
    `Responder en el superadmin: ${admin}`,
  ]
    .filter((x, i, xs) => x !== '' || xs[i - 1] !== '')
    .join('\n');
  for (const para of adminsDe(env))
    await enviarCorreo(env, {
      de: 'avisos',
      para,
      asunto: `Nuevo ticket · ${NOMBRE_TIPO[t.tipo].es} · ${t.nombre}`,
      texto: resumen,
    });
  // C-CAMILA-REGALO-CLIENTE: «no recibí mi regalo» de un cliente lo contesta Camila con el estado real.
  // Si falla, el ticket queda como siempre para el equipo (nunca en silencio: queda en el registro).
  await camilaRespondeRegalo(env, db, { id, codigo }, t).catch((e: unknown) =>
    console.error('tickets: Camila no pudo responder el regalo', id, e),
  );
  return { id, codigo };
}

/**
 * C-CAMILA-REGALO-CLIENTE (9 dic 2026, orden de Richard por Gerencia) — todos los países. Un ticket de
 * una cuenta de CLIENTE que dice «no recibí mi regalo» lo contesta Camila con el estado real de su
 * cuenta y de su ciudad: el ticket queda CERRADO con su respuesta a la vista del equipo (si el cliente
 * vuelve a escribir, se reabre solo). Si calificaba y no le llegó, no promete nada: le dice que el equipo
 * lo revisa y el ticket queda ABIERTO con la nota de Camila para el equipo. Conductores y comercios: no.
 */
async function camilaRespondeRegalo(
  env: Env,
  db: D1Database,
  tk: { id: string; codigo: string },
  t: NuevoTicket,
) {
  if ((t.tipo !== 'queja' && t.tipo !== 'soporte') || !preguntaPorRegalo(t.mensaje)) return;
  const usuarioId =
    t.usuarioId ??
    (
      await db
        .prepare(
          "SELECT id FROM usuarios WHERE correo = ? COLLATE NOCASE AND rol = 'cliente' LIMIT 1",
        )
        .bind(t.correo)
        .first<{ id: string }>()
    )?.id ??
    null;
  if (!usuarioId) return;
  const estado = await estadoRegaloCliente(db, usuarioId);
  if (!estado) return;
  const en = t.idioma === 'en';
  const nombre = (await nombreDeCuenta(db, usuarioId)) || t.nombre.trim().split(/\s+/)[0] || '';
  const texto = `${respuestaRegalo(estado, en ? 'en' : 'es', nombre)}\n\n${
    en ? '— Camila, Divoox support team' : '— Camila, del equipo de soporte de Divoox'
  }`;
  const revisar = estado.caso === 'revisar';
  const nota = revisar
    ? estado.nota
    : `Respondió Camila y cerró el ticket (regalo de bienvenida: ${estado.caso}). Si el cliente vuelve a escribir, se reabre.`;
  await db.batch([
    db
      .prepare(
        "INSERT INTO ticket_mensajes (id, ticket_id, autor, texto) VALUES (?, ?, 'equipo', ?)",
      )
      .bind(nuevoId(), tk.id, texto),
    db
      .prepare(
        `UPDATE tickets SET estado = ?, actualizado_en = datetime('now'),
                datos_json = json_set(CASE WHEN json_valid(datos_json) THEN datos_json ELSE '{}' END, '$.camila', json(?))
          WHERE id = ?`,
      )
      .bind(revisar ? 'abierto' : 'cerrado', JSON.stringify({ caso: estado.caso, nota }), tk.id),
  ]);
  await enviarCorreo(env, {
    de: REMITENTE_DE[t.tipo],
    para: t.correo,
    historial: false,
    asunto: en ? `New reply · ${t.asunto}` : `Nueva respuesta · ${t.asunto}`,
    // C-CORREO-CUPO: la respuesta a un ticket es indispensable.
    prioridad: 'indispensable',
    tipo: 'respuesta a ticket',
    texto: [
      en ? `Hi ${t.nombre},` : `Hola, ${t.nombre}.`,
      '',
      en ? 'Our team replied:' : 'Nuestro equipo te respondió:',
      '',
      texto,
      '',
      en ? 'Reply here:' : 'Responde aquí:',
      enlacePublico(tk.codigo),
    ].join('\n'),
  });
}

/**
 * C-CAMILA-TICKETS: la vuelta del reloj contesta los tickets abiertos atrasados; a cada persona que
 * Camila respondió le llega su «Nueva respuesta» por correo, como cuando responde el equipo.
 */
export async function camilaTicketsAtrasados(env: Env, db: D1Database) {
  return atenderTicketsAtrasados(env, db, async (ticketId, a) => {
    const t = await db
      .prepare('SELECT tipo, nombre, correo, asunto, codigo FROM tickets WHERE id = ?')
      .bind(ticketId)
      .first<{
        tipo: TipoTicket;
        nombre: string;
        correo: string;
        asunto: string;
        codigo: string;
      }>();
    if (!t) return;
    const en = a.idioma === 'en';
    await enviarCorreo(env, {
      de: REMITENTE_DE[t.tipo],
      para: t.correo,
      historial: false,
      asunto: en ? `New reply · ${t.asunto}` : `Nueva respuesta · ${t.asunto}`,
      texto: [a.texto, '', en ? 'Reply here:' : 'Responde aquí:', enlacePublico(t.codigo)].join(
        '\n',
      ),
      // C-CORREO-CUPO: la respuesta de Camila a un ticket sale aunque el día vaya alto.
      prioridad: 'indispensable',
      tipo: 'respuesta a ticket',
    });
  });
}

export async function resolverTickets(env: Env, db: D1Database) {
  const { atenderPendientes } = await import('../camila/resolucion');
  await atenderPendientes(
    db,
    async (t, texto, idioma) => {
      const en = idioma === 'en';
      const resultado = await enviarCorreo(env, {
        de: REMITENTE_DE[t.tipo],
        para: t.correo,
        historial: false,
        asunto: en ? 'New reply · ' + t.asunto : 'Nueva respuesta · ' + t.asunto,
        texto: [texto, '', en ? 'Reply here:' : 'Responde aquí:', enlacePublico(t.codigo)].join(
          '\n',
        ),
        prioridad: 'indispensable',
        tipo: 'respuesta a ticket',
      });
      return resultado.ok;
    },
    env.ADMIN_CORREOS,
  );
}

type FilaTicket = {
  id: string;
  codigo: string;
  prioridad?: string | null;
  asignado_a?: string | null;
  tipo: TipoTicket;
  estado: string;
  nombre: string;
  correo: string;
  telefono: string;
  pais: string;
  ciudad: string;
  idioma: Idioma;
  asunto: string;
  datos_json: string;
  pedido_id: string | null;
  operacion_id?: string | null;
  zona_id: string | null;
  usuario_id?: string | null;
  creado_en: string;
  actualizado_en: string;
};

async function mensajesDe(env: Env, db: D1Database, ticketId: string, deCamila?: string | null) {
  const { results } = await db
    .prepare(
      'SELECT id, autor, texto, creado_en AS fecha FROM ticket_mensajes WHERE ticket_id = ? ORDER BY creado_en, rowid',
    )
    .bind(ticketId)
    .all<{ id: string; autor: 'persona' | 'equipo'; texto: string; fecha: string }>();
  // C-CASOS-CAPTURAS: cada mensaje con sus capturas (enlace firmado de 8 días).
  const adjuntos = await adjuntosDe(env, db, [ticketId]);
  // C-CAMILA-TICKETS: el equipo ve cuál respuesta escribió Camila (para revisarla y corregirla).
  return results.map(({ id, ...m }) => ({
    ...m,
    adjuntos: adjuntos.get(id) ?? [],
    ...(deCamila && id === deCamila ? { porCamila: true } : {}),
  }));
}

const esquemaMensaje = z.object({ texto: z.string().trim().min(1).max(5000) });
/** La persona puede mandar solo capturas (hasta 3), solo texto o los dos. */
const esquemaMensajePersona = z
  .object({
    texto: z.string().trim().max(5000).default(''),
    adjuntos: z.array(z.string().min(10).max(80)).max(MAX_ADJUNTOS_MENSAJE).default([]),
  })
  .refine((d) => d.texto || d.adjuntos.length, {
    message: 'Escribe un mensaje o adjunta una captura.',
    path: ['texto'],
  });
const codigoValido = (c: string) => /^[A-Za-z0-9_-]{40,60}$/.test(c);

/**
 * C-CASOS-CAPTURAS: sube una captura al caso (con su enlace secreto, como los mensajes). Queda
 * suelta hasta que se manda el mensaje. JPG, PNG, WebP o HEIC, hasta 10 MB.
 */
tickets.post('/tickets/:codigo/adjuntos', limiteIntentos(20, 60_000), async (c) => {
  const codigo = c.req.param('codigo');
  if (!codigoValido(codigo)) throw new ErrorDatos('Esta conversación no existe.', undefined, 404);
  const db = base(c);
  const t = await db
    .prepare('SELECT id FROM tickets WHERE codigo = ?')
    .bind(codigo)
    .first<{ id: string }>();
  if (!t) throw new ErrorDatos('Esta conversación no existe.', undefined, 404);
  if (!c.env.BUCKET)
    throw new ErrorDatos(
      'El almacén de fotos no está disponible en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.byteLength === 0) throw new ErrorDatos('Falta la captura.', 'adjunto', 400);
  if (bytes.byteLength > MAX_ADJUNTO_BYTES)
    throw new ErrorDatos('La captura pesa demasiado. El máximo es 10 MB.', 'adjunto', 413);
  const tipo = tipoAdjunto(bytes);
  if (!tipo) throw new ErrorDatos('Adjunta una imagen JPG, PNG o WebP.', 'adjunto', 415);
  const id = nuevoId();
  const clave = `casos/${t.id}/${id}`;
  await guardarFoto(c.env.BUCKET, clave, bytes, tipo, { cacheControl: 'private, no-store' });
  const nombre =
    (c.req.query('nombre') ?? 'captura').replace(/[^\w.\- ]/g, '').slice(0, 80) || 'captura';
  await db
    .prepare(
      'INSERT INTO ticket_adjuntos (id, ticket_id, clave, nombre, tipo, bytes) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .bind(id, t.id, clave, nombre, tipo, bytes.byteLength)
    .run();
  return c.json({ adjunto: { id, nombre, tipo } }, 201);
});

/** La captura, solo con su enlace firmado (8 días). Sin firma o vencida: 403. */
tickets.get('/adjuntos/:id', limiteIntentos(120, 60_000), async (c) => {
  const id = c.req.param('id');
  if (!(await firmaAdjuntoValida(c.env, id, c.req.query('exp') ?? '', c.req.query('firma') ?? '')))
    return c.json({ error: 'Este enlace no es válido o ya venció.' }, 403);
  const a = await base(c)
    .prepare('SELECT clave, tipo, nombre FROM ticket_adjuntos WHERE id = ?')
    .bind(id)
    .first<{ clave: string; tipo: string; nombre: string }>();
  const obj = a && c.env.BUCKET ? await c.env.BUCKET.get(a.clave) : null;
  if (!a || !obj) return c.json({ error: 'Esta captura ya no existe.' }, 404);
  return new Response(obj.body, {
    headers: {
      'content-type': a.tipo,
      'cache-control': 'private, no-store',
      'content-disposition': `inline; filename="${a.nombre}"`,
      'x-robots-tag': 'noindex, nofollow',
    },
  });
});

/** Número corto del caso («3F9A2C1D»): sale del id, nunca del código secreto del enlace. */
/** El mensaje que respondió Camila en este ticket (C-CAMILA-TICKETS), si hay. */
const camilaDe = (datosJson: string): string | null => {
  try {
    const id = (JSON.parse(datosJson) as { camila?: { mensajeId?: unknown } }).camila?.mensajeId;
    return typeof id === 'string' ? id : null;
  } catch {
    return null;
  }
};

export const numeroDeTicket = (id: string) => id.replace(/-/g, '').slice(0, 8).toUpperCase();

/**
 * C-AYUDA-EN-LA-APP (1 nov 2026): los casos de ayuda de la persona que entró, para ver el chat
 * dentro de la app (antes se abría en la web). El chat sigue por /tickets/:codigo.
 */
tickets.get('/mis-tickets', async (c) => {
  const u = exigir(c);
  const { results } = await base(c)
    .prepare(
      `SELECT id, codigo, asunto, estado, actualizado_en FROM tickets
        WHERE usuario_id = ? AND tipo IN ('soporte', 'queja') ORDER BY actualizado_en DESC LIMIT 30`,
    )
    .bind(u.id)
    .all<{ id: string; codigo: string; asunto: string; estado: string; actualizado_en: string }>();
  return c.json({
    tickets: results.map((t) => ({
      codigo: t.codigo,
      numero: numeroDeTicket(t.id),
      asunto: t.asunto,
      estado: t.estado,
      actualizado: t.actualizado_en,
    })),
  });
});

// ───────────────────────── La persona, con su enlace ─────────────────────────

tickets.get('/tickets/:codigo', limiteIntentos(60, 60_000), async (c) => {
  const codigo = c.req.param('codigo');
  if (!codigoValido(codigo)) throw new ErrorDatos('Esta conversación no existe.', undefined, 404);
  const t = await base(c)
    .prepare('SELECT * FROM tickets WHERE codigo = ?')
    .bind(codigo)
    .first<FilaTicket>();
  if (!t) throw new ErrorDatos('Esta conversación no existe.', undefined, 404);
  c.header('X-Robots-Tag', 'noindex, nofollow');
  c.header('Cache-Control', 'no-store');
  return c.json({
    ticket: {
      tipo: t.tipo,
      estado: t.estado,
      nombre: t.nombre,
      asunto: t.asunto,
      creado: t.creado_en,
      mensajes: await mensajesDe(c.env, base(c), t.id),
    },
  });
});

tickets.post('/tickets/:codigo/mensajes', limiteIntentos(20, 60_000), async (c) => {
  const codigo = c.req.param('codigo');
  if (!codigoValido(codigo)) throw new ErrorDatos('Esta conversación no existe.', undefined, 404);
  const db = base(c);
  const t = await db
    .prepare('SELECT * FROM tickets WHERE codigo = ?')
    .bind(codigo)
    .first<FilaTicket>();
  if (!t) throw new ErrorDatos('Esta conversación no existe.', undefined, 404);
  const { texto, adjuntos } = await leerCuerpo(c, esquemaMensajePersona);
  const mensajeId = nuevoId();
  // C-CASOS-CAPTURAS: solo capturas sueltas de ESTE caso se pueden atar al mensaje.
  if (adjuntos.length) {
    const libres = await db
      .prepare(
        'SELECT COUNT(*) AS n FROM ticket_adjuntos WHERE ticket_id = ? AND mensaje_id IS NULL AND id IN (SELECT value FROM json_each(?))',
      )
      .bind(t.id, JSON.stringify(adjuntos))
      .first<{ n: number }>();
    if (Number(libres?.n ?? 0) !== new Set(adjuntos).size)
      throw new ErrorDatos('Una de las capturas ya no está. Vuelve a adjuntarla.', 'adjuntos', 409);
  }
  // C-CAMILA-SOPORTE-SIN-PERMISO: Camila no vuelve a mirar un ticket que el equipo ya contestó. Si la persona
  // pide AQUÍ que no se usen sus datos con IA, vale igual: su marca, para todos los canales, y su caso.
  await atenderPedidoSinIa(
    c.env,
    db,
    { usuarioId: t.usuario_id ?? null, correo: t.correo, nombre: t.nombre, idioma: t.idioma },
    texto,
  );
  await db.batch([
    db
      .prepare(
        "INSERT INTO ticket_mensajes (id, ticket_id, autor, texto) VALUES (?, ?, 'persona', ?)",
      )
      .bind(mensajeId, t.id, texto),
    db
      .prepare(
        'UPDATE ticket_adjuntos SET mensaje_id = ? WHERE ticket_id = ? AND mensaje_id IS NULL AND id IN (SELECT value FROM json_each(?))',
      )
      .bind(mensajeId, t.id, JSON.stringify(adjuntos)),
    db
      .prepare(
        "UPDATE tickets SET estado = 'abierto', actualizado_en = datetime('now') WHERE id = ?",
      )
      .bind(t.id),
  ]);
  const admin = await enlaceAdmin(c.env, t.id);
  for (const para of adminsDe(c.env))
    await enviarCorreo(c.env, {
      de: 'avisos',
      para,
      asunto: `Respuesta en ticket · ${t.nombre} · ${t.asunto}`,
      texto: `${t.nombre} escribió:\n\n${texto}\n\nResponder en el superadmin: ${admin}`,
    });
  return c.json({ ok: true, mensajes: await mensajesDe(c.env, db, t.id) }, 201);
});

// ───────────────────────── Formulario de franquicias ─────────────────────────

const esquemaFranquicia = z.object({
  nombre: z.string().trim().min(2).max(120),
  correo: z.string().trim().email().max(200).refine(correoSinErrata, ERRATA_CORREO),
  telefono: zCelular().pipe(z.string().trim().min(6).max(40)),
  pais: z.string().trim().min(2).max(80),
  ciudad: z.string().trim().min(2).max(120),
  empresa: z.string().trim().max(160).default(''),
  capital: z.enum(['menos-50k', '50k-150k', '150k-500k', 'mas-500k']),
  experiencia: z.string().trim().max(1000).default(''),
  cuando: z.enum(['ya', '3-meses', '6-meses', 'mas-adelante']),
  mensaje: z.string().trim().max(3000).default(''),
  idioma: z.enum(['es', 'en']).default('es'),
});

const CAPITAL: Record<string, string> = {
  'menos-50k': 'Menos de 50 000 USD',
  '50k-150k': '50 000 a 150 000 USD',
  '150k-500k': '150 000 a 500 000 USD',
  'mas-500k': 'Más de 500 000 USD',
};
const CUANDO: Record<string, string> = {
  ya: 'Lo antes posible',
  '3-meses': 'En los próximos 3 meses',
  '6-meses': 'En los próximos 6 meses',
  'mas-adelante': 'Más adelante',
};

tickets.post('/franquicias', limiteIntentos(5, 60_000), async (c) => {
  const humano = await pasaTurnstile(
    c.env.TURNSTILE_SECRET_KEY,
    c.req.header('cf-turnstile-response'),
    c.req.header('cf-connecting-ip'),
  );
  if (!humano)
    throw new ErrorDatos(
      'No pudimos confirmar que eres una persona. Recarga la página e intenta de nuevo.',
      undefined,
      403,
    );
  const d = await leerCuerpo(c, esquemaFranquicia);
  const mensaje = [
    `Empresa: ${d.empresa || '—'}`,
    `Capital disponible: ${CAPITAL[d.capital] ?? d.capital}`,
    `Cuándo quiere arrancar: ${CUANDO[d.cuando] ?? d.cuando}`,
    `Experiencia: ${d.experiencia || '—'}`,
    '',
    d.mensaje || '(sin mensaje)',
  ].join('\n');
  const t = await crearTicket(c.env, base(c), {
    tipo: 'franquicia',
    nombre: d.nombre,
    correo: d.correo,
    telefono: d.telefono,
    pais: d.pais,
    ciudad: d.ciudad,
    idioma: d.idioma,
    asunto:
      d.idioma === 'en'
        ? `Franchise in ${d.ciudad}, ${d.pais}`
        : `Franquicia en ${d.ciudad}, ${d.pais}`,
    mensaje,
    datos: { empresa: d.empresa, capital: d.capital, cuando: d.cuando },
    intro:
      d.idioma === 'en'
        ? `Thanks for your interest in bringing Divoox to ${d.ciudad}. Our team will review your city and get back to you with the numbers.`
        : `Gracias por querer llevar Divoox a ${d.ciudad}. Nuestro equipo va a estudiar tu ciudad y te responde con los números.`,
  });
  return c.json({ ok: true, enlace: `/t/${t.codigo}` }, 201);
});

// ───────────────────────── Contacto público (C-CONTACTO) ─────────────────────────

const esquemaContacto = z.object({
  nombre: z.string().trim().min(2).max(80),
  correo: z.email().max(160),
  soy: z.enum(SOY_CONTACTO),
  numeroUsuario: z.string().trim().max(40).default(''),
  ciudad: z.string().trim().max(80).default(''),
  mensaje: z.string().trim().min(5).max(5000),
  idioma: z.enum(['es', 'en']).default('en'),
});
const SOY_TEXTO: Record<string, [string, string]> = {
  cliente: ['Cliente', 'Customer'],
  restaurante: ['Restaurante', 'Restaurant'],
  repartidor: ['Repartidor', 'Driver'],
  franquicia: ['Franquicia o inversión', 'Franchise or investment'],
  prensa: ['Prensa', 'Press'],
  otro: ['Otro', 'Other'],
};

/**
 * C-CONTACTO (2 nov 2026, pedido de Richard): el formulario público de divoox.com abre un caso real
 * (el mismo de «Ayuda de una persona real»): a la persona le llega por correo el enlace privado de su
 * conversación y el gerente de correo lo ve con origen «contacto». Turnstile y límite de intentos.
 */
tickets.post('/contacto', limiteIntentos(5, 60_000), async (c) => {
  const humano = await pasaTurnstile(
    c.env.TURNSTILE_SECRET_KEY,
    c.req.header('cf-turnstile-response'),
    c.req.header('cf-connecting-ip'),
  );
  if (!humano)
    throw new ErrorDatos(
      'No pudimos confirmar que eres una persona. Recarga la página e intenta de nuevo.',
      undefined,
      403,
    );
  const d = await leerCuerpo(c, esquemaContacto);
  const en = d.idioma === 'en';
  const quien = (SOY_TEXTO[d.soy] ?? SOY_TEXTO.otro!)[en ? 1 : 0];
  await crearTicket(c.env, base(c), {
    tipo: 'soporte',
    nombre: d.nombre,
    correo: d.correo,
    ciudad: d.ciudad,
    idioma: d.idioma,
    asunto: en ? `Contact · ${quien}` : `Contacto · ${quien}`,
    mensaje: d.mensaje,
    datos: {
      origen: 'contacto',
      soy: d.soy,
      numeroUsuario: d.numeroUsuario || null,
      // C-CAMILA-TICKETS: con qué celular escribe, para darle el enlace de SU tienda.
      celular: celularDe(c.req.header('user-agent')),
      // C-CAMILA-SOPORTE-SIN-PERMISO: la página de contacto también se puede abrir por dentro de una app.
      desde: desdeLaApp(c.req) || paginaDentroDeLaApp(c.req) ? 'app' : 'web',
    },
    intro: en
      ? 'Thanks for writing to Divoox. A person on our team will reply in this conversation.'
      : 'Gracias por escribirle a Divoox. Una persona de nuestro equipo te responde en esta conversación.',
  });
  // El enlace privado solo va al correo: así se comprueba que el correo es de quien escribe.
  return c.json({ ok: true }, 201);
});

// ───────────────────────── Quejas y soporte (con sesión) ─────────────────────────

export const MOTIVOS_QUEJA = [
  'articulo_faltante',
  'pedido_incorrecto',
  'frio_o_danado',
  'tarde',
  'repartidor',
  'otro',
] as const;
const esquemaQueja = z.object({
  tipo: z.enum(['queja', 'soporte']).default('queja'),
  pedidoId: z.string().uuid().nullish(),
  texto: z.string().trim().min(5).max(5000),
  /** Queja guiada (auditoría final, punto 16): el motivo y, si falta algo, qué platos. */
  motivo: z.enum(MOTIVOS_QUEJA).default('otro'),
  platoIds: z.array(z.string().min(1)).max(50).default([]),
});

tickets.post('/quejas', limiteIntentos(10, 60_000), async (c) => {
  const u = exigir(c);
  const d = await leerCuerpo(c, esquemaQueja);
  const db = base(c);
  let zonaId: string | null = null;
  let propuesta = 0;
  let reembolso: { monto: number } | null = null;
  if (d.pedidoId) {
    const p = await db
      .prepare(
        `SELECT p.zona_id, p.cliente_id, p.estado, p.lineas_json, p.pagado_en FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
         WHERE p.id = ? AND (p.cliente_id = ? OR p.repartidor_id = ? OR r.dueno_id = ?)`,
      )
      .bind(d.pedidoId, u.id, u.id, u.id)
      .first<{
        zona_id: string;
        cliente_id: string;
        estado: string;
        lineas_json: string;
        pagado_en: string | null;
      }>();
    if (!p) throw new ErrorDatos('Ese pedido no existe.', 'pedidoId', 404);
    zonaId = p.zona_id;
    // Queja guiada: con «artículo faltante» se calcula lo que valen esos platos; si el reembolso
    // automático está encendido (Richard) y cabe en el tope, se devuelve ya; si no, va al ticket.
    // C-AYUDA-PEDIDO: como el «Get help» de DoorDash, también el plato equivocado o dañado.
    // C-QUEJA-SIN-COBRO (17 dic 2026, caso #C2D7 de la cuenta de revisión): un pedido cancelado que
    // nunca se pagó no tiene nada que devolver; sin esto la app le decía a la persona «revisaremos
    // $14» sobre un pedido que no se le cobró. La queja se abre igual, sin monto propuesto.
    const nuncaSeCobro = p.estado === 'cancelado' && !p.pagado_en;
    if (
      MOTIVOS_POR_PLATO.has(d.motivo) &&
      d.platoIds.length &&
      p.cliente_id === u.id &&
      !nuncaSeCobro
    ) {
      const lineas = JSON.parse(p.lineas_json) as {
        platoId: string;
        precioCentavos: number;
        cantidad: number;
      }[];
      const elegidos = new Set(d.platoIds);
      propuesta = lineas
        .filter((l) => elegidos.has(l.platoId))
        .reduce((s, l) => s + l.precioCentavos * l.cantidad, 0);
      const cfg = await leerConfigQuejas(db);
      // C-TOPES-PAIS: el tope del país del pedido (EE. UU.: el que fija soporte, como siempre).
      const { topes, pais } = await topesDeZona(db, p.zona_id);
      // C-DECISIONES-MERCADO: además, nunca más del tope del mercado sin que lo mire una persona.
      const topeMercado = topeReembolsoSinRevision(pais) ?? 0;
      // Un solo reembolso automático por pedido: la segunda queja la revisa una persona.
      const yaDevuelto = await db
        .prepare('SELECT 1 FROM devoluciones WHERE pedido_id = ? LIMIT 1')
        .bind(d.pedidoId)
        .first();
      if (
        propuesta > 0 &&
        !yaDevuelto &&
        cfg.reembolsoAuto &&
        propuesta <= Math.min(topes?.quejaReembolsoMax ?? 0, topeMercado) &&
        p.estado === 'entregado'
      ) {
        try {
          await devolverParcial(c.env, db, {
            pedidoId: d.pedidoId,
            monto: propuesta,
            motivo: `queja automática: ${d.motivo} (${d.platoIds.length})`,
            cargarA: 'tumbite',
            actorId: null,
          });
          reembolso = { monto: propuesta };
        } catch (e) {
          console.error('queja guiada: no se pudo devolver solo, queda en el ticket', e);
        }
      }
    }
  }
  const papel = {
    cliente: 'cliente',
    repartidor: 'repartidor',
    restaurante: 'restaurante',
    admin: 'admin',
  }[u.rol];
  // C-CASO-EN-SU-IDIOMA: el idioma en que usa la app manda (la cuenta puede estar en otro); así el
  // título del caso y la respuesta del equipo llegan en su idioma.
  const pedido = c.req.header('x-idioma');
  const idioma = pedido === 'es' || pedido === 'en' ? pedido : u.idioma;
  const t = await crearTicket(c.env, db, {
    tipo: d.tipo,
    nombre: u.nombre,
    correo: u.correo,
    idioma,
    asunto:
      (idioma === 'en'
        ? d.tipo === 'queja'
          ? 'Problem report'
          : 'Help request'
        : d.tipo === 'queja'
          ? 'Reporte de un problema'
          : 'Pedido de ayuda') + (d.pedidoId ? ` · #${d.pedidoId.slice(0, 4).toUpperCase()}` : ''),
    mensaje: d.texto,
    datos: {
      papel,
      motivo: d.motivo,
      platoIds: d.platoIds,
      propuesta,
      reembolsoAutomatico: reembolso?.monto ?? 0,
      // C-CAMILA-IA-SIN-PREGUNTAR: un caso abierto desde una app nunca va al modelo.
      desde: desdeLaApp(c.req) || paginaDentroDeLaApp(c.req) ? 'app' : 'web',
      celular: celularDe(c.req.header('user-agent')),
    },
    usuarioId: u.id,
    pedidoId: d.pedidoId ?? null,
    zonaId,
  });
  return c.json(
    {
      ok: true,
      ticketId: t.id,
      enlace: `/t/${t.codigo}`,
      propuesta,
      reembolso: reembolso?.monto ?? 0,
    },
    201,
  );
});

/** Motivos que se resuelven por plato (lo que vale lo que faltó, vino equivocado o llegó dañado). */
export const MOTIVOS_POR_PLATO = new Set<string>([
  'articulo_faltante',
  'pedido_incorrecto',
  'frio_o_danado',
]);

/**
 * C-AYUDA-PEDIDO: la foto de la queja (plato dañado o equivocado). Privada: la sube quien se quejó,
 * en las 24 horas siguientes, y la ven esa persona y soporte. Nunca va a /media (que es público).
 */
tickets.post('/quejas/:id/foto', limiteIntentos(10, 60_000), async (c) => {
  const u = exigir(c);
  const db = base(c);
  const t = await db
    .prepare(
      "SELECT id, datos_json FROM tickets WHERE id = ? AND usuario_id = ? AND tipo = 'queja' AND creado_en > datetime('now', '-1 day')",
    )
    .bind(c.req.param('id'), u.id)
    .first<{ id: string; datos_json: string }>();
  if (!t) throw new ErrorDatos('Esa queja no existe.', undefined, 404);
  if (!c.env.BUCKET)
    throw new ErrorDatos(
      'El almacén de fotos no está disponible en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.byteLength === 0) throw new ErrorDatos('Falta la foto.', 'foto', 400);
  if (bytes.byteLength > MAX_FOTO_BYTES)
    throw new ErrorDatos('La foto pesa demasiado. El máximo es 3 MB.', 'foto', 413);
  const tipo = tipoReal(bytes);
  if (!tipo) throw new ErrorDatos('Sube una foto en JPG, PNG o WebP.', 'foto', 415);
  const clave = `quejas/${t.id}/${nuevoId()}`;
  await guardarFoto(c.env.BUCKET, clave, bytes, tipo, { cacheControl: 'private, no-store' });
  const datos = { ...(JSON.parse(t.datos_json || '{}') as Record<string, unknown>), foto: clave };
  await db
    .prepare('UPDATE tickets SET datos_json = ? WHERE id = ?')
    .bind(JSON.stringify(datos), t.id)
    .run();
  // C-FOTO-ENTREGA-IPHONE: la referencia de la foto guardada; las apps viejas la exigían.
  return c.json({ ok: true, url: clave }, 201);
});

tickets.get('/quejas/:id/foto', async (c) => {
  const u = exigir(c);
  const t = await base(c)
    .prepare("SELECT usuario_id, datos_json FROM tickets WHERE id = ? AND tipo = 'queja'")
    .bind(c.req.param('id'))
    .first<{ usuario_id: string | null; datos_json: string }>();
  const clave = t ? (JSON.parse(t.datos_json || '{}') as { foto?: string }).foto : undefined;
  if (!t || !clave || !c.env.BUCKET || (u.rol !== 'admin' && t.usuario_id !== u.id))
    return c.text('No encontrado', 404);
  const obj = await c.env.BUCKET.get(clave);
  if (!obj) return c.text('No encontrado', 404);
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('cache-control', 'private, no-store');
  headers.set('x-content-type-options', 'nosniff');
  return new Response(obj.body, { headers });
});

// ───────────────────────── El equipo (superadmin) ─────────────────────────

/** La dirección privada del superadmin: solo se la decimos a una cuenta admin. */
tickets.get('/admin/ruta', async (c) => {
  exigir(c, 'admin');
  return c.json({ ruta: await rutaSuperadmin(c.env) });
});

/** C-TICKET-ESPERA: un ticket que nació de anotarse en la lista de espera de una ciudad. */
const GRUPO_ESPERA_SQL =
  "(tickets.tipo IN ('espera_comensal', 'espera_restaurante', 'espera_repartidor'))";

tickets.get('/admin/tickets', async (c) => {
  const u = exigir(c, 'admin');
  const estado = c.req.query('estado');
  const tipo = c.req.query('tipo');
  const filtros: string[] = [];
  const valores: string[] = [];
  if (estado) {
    filtros.push('estado = ?');
    valores.push(estado);
  }
  if (tipo) {
    filtros.push('tipo = ?');
    valores.push(tipo);
  }
  // C-TICKETS-EQUIPO: «mios» = asignados a quien mira; «sin» = sin nadie a cargo.
  const asignado = c.req.query('asignado');
  if (asignado === 'mios') {
    filtros.push('asignado_a = ?');
    valores.push(u.id);
  } else if (asignado === 'sin') filtros.push('asignado_a IS NULL');
  // C-TICKET-ESPERA: las anotaciones en la lista de espera van aparte de quien pide ayuda.
  const grupo = c.req.query('grupo');
  if (grupo === 'espera') filtros.push(GRUPO_ESPERA_SQL);
  else if (grupo === 'ayuda') filtros.push(`NOT ${GRUPO_ESPERA_SQL}`);
  // C-MONITOREO-SERVICIOS: el servicio de cada reclamo, calculado al leer (sin escribir nada).
  const servicio = c.req.query('servicio');
  if (servicio && servicio !== 'todos' && SERVICIOS_TICKET.includes(servicio)) {
    filtros.push(`${SERVICIO_TICKET_SQL} = ?`);
    valores.push(servicio);
  }
  // C-PERMISOS-FINOS: solo los tickets de la zona de trabajo y servicios de quien mira.
  const alc = filtroAlcance(accesoDe(c), {
    zona: 'zona_id',
    servicio: servicioTicketSql('tickets'),
  });
  if (alc.sql) {
    filtros.push(alc.sql.replace(/^ AND /, ''));
    valores.push(...(alc.valores as string[]));
  }
  const { results } = await base(c)
    .prepare(
      `SELECT id, tipo, estado, nombre, correo, telefono, pais, ciudad, asunto, zona_id AS zonaId, pedido_id AS pedidoId,
       operacion_id AS operacionId, ${SERVICIO_TICKET_SQL} AS servicio,
       creado_en AS creado, actualizado_en AS actualizado, prioridad, asignado_a AS asignadoA,
       (SELECT nombre FROM usuarios a WHERE a.id = tickets.asignado_a) AS asignadoNombre,
       (SELECT texto FROM ticket_mensajes m WHERE m.ticket_id = tickets.id ORDER BY creado_en DESC, rowid DESC LIMIT 1) AS ultimo,
       -- C-TICKET-CUENTA: si quien escribió ya tiene cuenta (la enlazada o la de su correo).
       (usuario_id IS NOT NULL OR EXISTS (SELECT 1 FROM usuarios cu WHERE cu.correo = tickets.correo)) AS tieneCuenta
       FROM tickets ${filtros.length ? `WHERE ${filtros.join(' AND ')}` : ''}
       ORDER BY (estado = 'abierto') DESC,
         CASE prioridad WHEN 'urgente' THEN 0 WHEN 'alta' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
         actualizado_en DESC LIMIT 300`,
    )
    .bind(...valores)
    .all();
  const { results: totales } = await base(c)
    .prepare(`SELECT estado, COUNT(*) AS n FROM tickets WHERE 1 = 1${alc.sql} GROUP BY estado`)
    .bind(...alc.valores)
    .all<{ estado: string; n: number }>();
  // C-TICKET-ESPERA: cuántos abiertos hay en cada grupo, para los números de los filtros.
  const abiertosPorGrupo = await base(c)
    .prepare(
      `SELECT SUM(${GRUPO_ESPERA_SQL}) AS espera, SUM(NOT ${GRUPO_ESPERA_SQL}) AS ayuda
         FROM tickets WHERE estado = 'abierto'${alc.sql}`,
    )
    .bind(...alc.valores)
    .first<{ espera: number | null; ayuda: number | null }>();
  return c.json({
    tickets: results.map((r) => ({ ...r, tieneCuenta: Boolean(r.tieneCuenta) })),
    totales: Object.fromEntries(totales.map((t) => [t.estado, Number(t.n)])),
    abiertosPorGrupo: {
      espera: Number(abiertosPorGrupo?.espera ?? 0),
      ayuda: Number(abiertosPorGrupo?.ayuda ?? 0),
    },
  });
});

/**
 * C-MONITOREO-SERVICIOS (15 nov 2026): un reclamo que abre el equipo desde la ficha de un viaje o
 * desde la bandeja, enlazado a un pedido o a un viaje (auto, moto o envío) por su código o su id.
 * El contacto es el cliente de ese pedido o viaje. No se le manda correo al abrirlo: lo recibe
 * cuando el equipo le responde desde el ticket (con su enlace privado), como cualquier ticket.
 */
const esquemaReclamoEquipo = z.object({
  enlace: z
    .string()
    .trim()
    .min(3, { error: 'Escribe el código del pedido o del viaje (por ejemplo, 407F2F).' })
    .max(100),
  asunto: z.string().trim().min(3, { error: 'Escribe el asunto.' }).max(160),
  mensaje: z.string().trim().min(3, { error: 'Cuenta qué pasó.' }).max(4000),
  prioridad: z.enum(['urgente', 'alta', 'normal', 'baja']).default('normal'),
});

/** Busca el pedido o el viaje de un código («#407F2F», «407f2f») o de un id entero. */
/**
 * El pedido o viaje de un reclamo que abre el equipo. C-PERMISOS-FINOS: el alcance de quien lo
 * abre va EN cada consulta, así lo de otra ciudad o servicio responde exactamente igual que lo que
 * no existe (ni por el comienzo del código se sabe si hay algo fuera de su zona).
 */
async function enlaceDeReclamo(db: D1Database, enlace: string, acceso: AccesoInterno | null) {
  const alP = alcancePedidosDe(acceso);
  const alV = filtroAlcance(acceso, {
    zona: '+o.zona_id',
    servicio: servicioOperacionSql('o.servicio_id'),
  });
  const limpio = enlace.replace(/^#/, '').trim();
  const id = /^[A-Za-z0-9_-]{9,100}$/.test(limpio) ? limpio : null;
  const codigo = /^[0-9a-fA-F]{3,8}$/.test(limpio) ? limpio.toLowerCase() : null;
  if (!id && !codigo)
    throw new ErrorDatos(
      'Escribe el código del pedido o del viaje (por ejemplo, 407F2F).',
      'enlace',
      422,
    );
  const consultas: Promise<{ results: Record<string, unknown>[] }>[] = [];
  const pedido = `SELECT 'pedido' AS que, p.id, p.cliente_id, p.zona_id FROM pedidos p WHERE `;
  const viaje = `SELECT 'viaje' AS que, o.id, o.cliente_id, o.zona_id FROM operaciones o WHERE +o.tipo_operacion IN ('viaje_pasajero', 'envio_paquete') AND `;
  if (id) {
    consultas.push(
      db
        .prepare(`${pedido}p.id = ?${alP.sql}`)
        .bind(id, ...alP.valores)
        .all(),
    );
    consultas.push(
      db
        .prepare(`${viaje}o.id = ?${alV.sql}`)
        .bind(id, ...alV.valores)
        .all(),
    );
  }
  if (codigo) {
    const [desde, hasta] = rangoPrefijo(codigo);
    consultas.push(
      db
        .prepare(`${pedido}p.id >= ? AND p.id < ?${alP.sql} LIMIT 3`)
        .bind(desde, hasta, ...alP.valores)
        .all(),
    );
    consultas.push(
      db
        .prepare(`${viaje}o.id >= ? AND o.id < ?${alV.sql} LIMIT 3`)
        .bind(desde, hasta, ...alV.valores)
        .all(),
    );
  }
  const filas = (await Promise.all(consultas)).flatMap((r) => r.results);
  const unicos = [...new Map(filas.map((f) => [`${String(f.que)}:${String(f.id)}`, f])).values()];
  if (!unicos.length)
    throw new ErrorDatos('No encontramos un pedido ni un viaje con ese código.', 'enlace', 404);
  if (unicos.length > 1)
    throw new ErrorDatos(
      'Hay varios pedidos o viajes con ese código: escribe más letras del código.',
      'enlace',
      409,
    );
  return unicos[0] as { que: 'pedido' | 'viaje'; id: string; cliente_id: string; zona_id: string };
}

tickets.post('/admin/tickets', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaReclamoEquipo);
  const db = base(c);
  const destino = await enlaceDeReclamo(db, d.enlace, accesoDe(c));
  const persona = await db
    .prepare(
      `SELECT u.nombre, u.correo, u.telefono, u.idioma, z.pais, z.nombre AS ciudad FROM usuarios u
         LEFT JOIN zonas z ON z.id = ? WHERE u.id = ?`,
    )
    .bind(destino.zona_id, destino.cliente_id)
    .first<{
      nombre: string;
      correo: string;
      telefono: string | null;
      idioma: string | null;
      pais: string | null;
      ciudad: string | null;
    }>();
  if (!persona)
    throw new ErrorDatos('No encontramos al cliente de ese pedido o viaje.', 'enlace', 404);
  const id = nuevoId();
  await db.batch([
    db
      .prepare(
        `INSERT INTO tickets (id, codigo, tipo, nombre, correo, telefono, pais, ciudad, idioma, asunto, datos_json,
           usuario_id, pedido_id, operacion_id, zona_id, prioridad, asignado_a)
         VALUES (?, ?, 'soporte', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        nuevoToken(),
        persona.nombre,
        persona.correo,
        persona.telefono ?? '',
        persona.pais ?? '',
        persona.ciudad ?? '',
        persona.idioma === 'en' ? 'en' : 'es',
        d.asunto,
        JSON.stringify({ origen: 'equipo', abiertoPor: u.id }),
        destino.cliente_id,
        destino.que === 'pedido' ? destino.id : null,
        destino.que === 'viaje' ? destino.id : null,
        destino.zona_id,
        d.prioridad,
        u.id,
      ),
    db
      .prepare(
        "INSERT INTO ticket_mensajes (id, ticket_id, autor, texto) VALUES (?, ?, 'equipo', ?)",
      )
      .bind(nuevoId(), id, d.mensaje),
  ]);
  return c.json({ id, enlace: destino }, 201);
});

// C-TICKETS-EQUIPO: respuestas guardadas (van antes de /admin/tickets/:id para no confundirse).
tickets.get('/admin/tickets/plantillas', async (c) => {
  exigir(c, 'admin');
  const { results } = await base(c)
    .prepare(
      'SELECT id, titulo, texto_es AS textoEs, texto_en AS textoEn FROM respuestas_guardadas ORDER BY titulo LIMIT 200',
    )
    .all();
  return c.json({ plantillas: results });
});

tickets.post('/admin/tickets/plantillas', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      titulo: z.string().trim().min(2, { error: 'Ponle un título.' }).max(80),
      textoEs: z.string().trim().min(2, { error: 'Escribe la respuesta en español.' }).max(4000),
      textoEn: z.string().trim().max(4000).default(''),
    }),
  );
  const id = nuevoId();
  await base(c)
    .prepare(
      'INSERT INTO respuestas_guardadas (id, titulo, texto_es, texto_en, creado_por) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(id, d.titulo, d.textoEs, d.textoEn, u.id)
    .run();
  return c.json({ id }, 201);
});

tickets.delete('/admin/tickets/plantillas/:pid', async (c) => {
  exigir(c, 'admin');
  await base(c)
    .prepare('DELETE FROM respuestas_guardadas WHERE id = ?')
    .bind(c.req.param('pid'))
    .run();
  return c.json({ ok: true });
});

tickets.get('/admin/tickets/:id', async (c) => {
  exigir(c, 'admin');
  // C-CELULAR-VERIFICADO: en la misma lectura, la cuenta de quien escribió (si tiene) para marcar si
  // el celular y el correo del ticket son los verificados de su cuenta.
  const t = await base(c)
    .prepare(
      `SELECT t.*, u.correo AS cuenta_correo, u.telefono AS cuenta_telefono,
              u.correo_confirmado_en AS cuenta_correo_ok, u.telefono_verificado_en AS cuenta_telefono_ok
         FROM tickets t LEFT JOIN usuarios u ON u.id = t.usuario_id WHERE t.id = ?`,
    )
    .bind(c.req.param('id'))
    .first<FilaTicket & MarcasCuentaTicket>();
  if (!t) throw new ErrorDatos('Ese ticket no existe.', undefined, 404);
  return c.json({
    ticket: {
      id: t.id,
      tipo: t.tipo,
      estado: t.estado,
      nombre: t.nombre,
      correo: t.correo,
      telefono: t.telefono,
      ...marcasDelTicket(t),
      pais: t.pais,
      ciudad: t.ciudad,
      idioma: t.idioma,
      asunto: t.asunto,
      datos: JSON.parse(t.datos_json) as Record<string, unknown>,
      pedidoId: t.pedido_id,
      operacionId: t.operacion_id ?? null,
      zonaId: t.zona_id,
      prioridad: String(t.prioridad ?? 'normal'),
      asignadoA: t.asignado_a ?? null,
      creado: t.creado_en,
      enlace: `/t/${t.codigo}`,
      mensajes: await mensajesDe(c.env, base(c), t.id, camilaDe(t.datos_json)),
      // C-TICKET-CUENTA: la cuenta que coincide, calculada al leer (se pone al día sola).
      cuenta: await cuentaDelTicket(base(c), t),
    },
  });
});

tickets.post('/admin/tickets/:id/mensajes', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const t = await db
    .prepare('SELECT * FROM tickets WHERE id = ?')
    .bind(c.req.param('id'))
    .first<FilaTicket & { usuario_id: string | null }>();
  if (!t) throw new ErrorDatos('Ese ticket no existe.', undefined, 404);
  const cuerpo = await leerCuerpo(c, esquemaMensaje);
  const texto =
    t.tipo === 'soporte' && t.usuario_id
      ? await conSeguimiento(db, cuerpo.texto, t.idioma === 'en')
      : cuerpo.texto;
  await db.batch([
    db
      .prepare(
        "INSERT INTO ticket_mensajes (id, ticket_id, autor, texto) VALUES (?, ?, 'equipo', ?)",
      )
      .bind(nuevoId(), t.id, texto),
    db
      .prepare(
        "UPDATE tickets SET estado = 'respondido', actualizado_en = datetime('now') WHERE id = ?",
      )
      .bind(t.id),
  ]);
  const en = t.idioma === 'en';
  await enviarCorreo(c.env, {
    de: REMITENTE_DE[t.tipo],
    para: t.correo,
    // C-HISTORIAL-COMUNICACIONES: la respuesta ya queda en el ticket (ticket_mensajes); no se repite.
    historial: false,
    asunto: en ? `New reply · ${t.asunto}` : `Nueva respuesta · ${t.asunto}`,
    // C-CORREO-CUPO: la respuesta a un ticket es indispensable.
    prioridad: 'indispensable',
    tipo: 'respuesta a ticket',
    texto: [
      en ? `Hi ${t.nombre},` : `Hola, ${t.nombre}.`,
      '',
      en ? 'Our team replied:' : 'Nuestro equipo te respondió:',
      '',
      texto,
      '',
      en ? 'Reply here:' : 'Responde aquí:',
      enlacePublico(t.codigo),
    ].join('\n'),
  });
  return c.json({ ok: true, mensajes: await mensajesDe(c.env, db, t.id) }, 201);
});

/**
 * C-MEJORAR-REDACCION: el texto que Soporte escribió, corregido y más cálido en el idioma de la
 * persona. No manda nada ni guarda nada del ticket: lo devuelve para que Soporte lo vea y decida.
 */
tickets.post('/admin/tickets/:id/mejorar', limiteIntentos(20, 60_000), async (c) => {
  exigir(c, 'admin');
  const { texto } = await leerCuerpo(
    c,
    z.object({ texto: z.string().trim().min(2).max(LARGO_MAXIMO_REDACCION) }),
  );
  const db = base(c);
  const t = await db
    .prepare('SELECT idioma, usuario_id, correo FROM tickets WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{ idioma: string; usuario_id: string | null; correo: string | null }>();
  if (!t) throw new ErrorDatos('Ese ticket no existe.', undefined, 404);
  // C-CAMILA-SOPORTE-SIN-PERMISO: la respuesta del equipo habla de la persona; si pidió que no se usen sus datos
  // con IA, tampoco va al proveedor.
  if (await cuentaSoloPersonas(db, t.usuario_id, t.correo))
    throw new ErrorDatos(
      'Esta persona pidió que no se usen sus datos con IA: su respuesta no se puede mejorar con IA. Tu texto quedó igual.',
      'solo_personas',
      409,
    );
  const mejorado = await mejorarRedaccion(c.env, db, texto, t.idioma === 'en' ? 'en' : 'es');
  if (!mejorado)
    throw new ErrorDatos(
      'La mejora de redacción no está disponible en este momento. Tu texto quedó igual.',
      undefined,
      503,
    );
  return c.json({ texto: mejorado });
});

const esquemaCambioTicket = z
  .object({
    estado: z.enum(['abierto', 'respondido', 'cerrado']).optional(),
    // C-TICKETS-EQUIPO: prioridad y a quién le toca (null = nadie).
    prioridad: z.enum(['urgente', 'alta', 'normal', 'baja']).optional(),
    asignadoA: z.string().min(1).nullable().optional(),
  })
  .refine((d) => d.estado || d.prioridad || d.asignadoA !== undefined, {
    error: 'No hay nada que cambiar.',
  });

tickets.patch('/admin/tickets/:id', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaCambioTicket);
  const db = base(c);
  if (d.asignadoA) {
    const del = await db
      .prepare("SELECT id FROM usuarios WHERE id = ? AND rol = 'admin' AND activo = 1")
      .bind(d.asignadoA)
      .first();
    if (!del) throw new ErrorDatos('Esa persona no es del equipo.', 'asignadoA', 422);
  }
  const r = await db
    .prepare(
      `UPDATE tickets SET estado = COALESCE(?, estado), prioridad = COALESCE(?, prioridad),
         asignado_a = CASE WHEN ? = 1 THEN ? ELSE asignado_a END, actualizado_en = datetime('now') WHERE id = ?`,
    )
    .bind(
      d.estado ?? null,
      d.prioridad ?? null,
      d.asignadoA !== undefined ? 1 : 0,
      d.asignadoA ?? null,
      c.req.param('id'),
    )
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Ese ticket no existe.', undefined, 404);
  return c.json({ ok: true });
});

/** C-CELULAR-VERIFICADO: las columnas de la cuenta de quien escribió el ticket (null sin cuenta). */
type MarcasCuentaTicket = {
  usuario_id?: string | null;
  cuenta_correo?: string | null;
  cuenta_telefono?: string | null;
  cuenta_correo_ok?: string | null;
  cuenta_telefono_ok?: string | null;
};

const digitos = (x: string | null | undefined) => String(x ?? '').replace(/\D/g, '');

/**
 * C-CELULAR-VERIFICADO — todos los países. Sin cuenta no se sabe (null: el panel no pinta nada). Con
 * cuenta, el dato del ticket cuenta como verificado solo si es el mismo de la cuenta y la cuenta lo
 * verificó (el celular por código, el correo por su enlace).
 */
export function marcasDelTicket(t: { correo: string; telefono: string } & MarcasCuentaTicket): {
  telefonoVerificado: boolean | null;
  correoConfirmado: boolean | null;
} {
  if (!t.usuario_id || t.cuenta_correo == null)
    return { telefonoVerificado: null, correoConfirmado: null };
  const mismoCorreo = t.correo.trim().toLowerCase() === t.cuenta_correo.trim().toLowerCase();
  const a = digitos(t.telefono);
  const b = digitos(t.cuenta_telefono);
  const mismoTelefono = a.length >= 7 && b.length >= 7 && (a.endsWith(b) || b.endsWith(a));
  return {
    telefonoVerificado: t.telefono ? mismoTelefono && Boolean(t.cuenta_telefono_ok) : null,
    correoConfirmado: mismoCorreo && Boolean(t.cuenta_correo_ok),
  };
}
