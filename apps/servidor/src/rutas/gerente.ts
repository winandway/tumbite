import { Hono } from 'hono';
import { z } from 'zod';
import { enviarCorreo } from '../correo';
import { nuevoId, sha256 } from '../cripto';
import type { Env } from '../env';
import { guardarError } from '../errores';
import { notificar } from '../notificaciones';
import { adjuntosDe } from '../adjuntosTicket';
import { limiteIntentos } from '../seguridad';
import { type Variables, base } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { numeroDeTicket } from './tickets';
import { correoEntrante } from './camila';
import {
  AVISO_SOLO_PERSONAS,
  apartarSoloPersonas,
  pidioSoloPersonas,
} from '../camila/atencionPersonas';
import {
  AVISO_ESCRITO_EN_LA_APP,
  faltaLoDeLaAppSql,
  hiloPuedeSalirSql,
  mensajePuedeSalirSql,
  ticketPuedeSalirSql,
} from '../camila/escritoEnLaApp';
import { personaPorId } from '../camila/memoria';
import { responderComoEquipo } from '../camila/respuestaEquipo';
import { PERSONA_HABLO_SIN_RESOLVER_SQL } from '../soporteGerente';

/**
 * C-GERENTE-TICKETS (1 nov 2026, pedido de Richard por la sesión de su correo): la puerta con la
 * que el gerente de correo lee los tickets de ayuda abiertos de las tres apps y los contesta.
 * Solo estas dos rutas, con «Authorization: Bearer <GERENTE_SECRETO>» (variable del panel, nunca
 * en el código), comparación en tiempo constante y límite de intentos. Sin la variable, la puerta
 * no existe para nadie. No entrega datos de pago ni direcciones: nombre, idioma, asunto y chat.
 */
export const gerente = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Tiempo constante: se comparan los hashes, sin cortar en el primer carácter distinto. */
async function secretoValido(esperado: string | undefined, cabecera: string | undefined) {
  if (!esperado || !cabecera?.startsWith('Bearer ')) return false;
  const [a, b] = await Promise.all([sha256(cabecera.slice(7)), sha256(esperado)]);
  let diferencia = a.length ^ b.length;
  for (let i = 0; i < Math.min(a.length, b.length); i++)
    diferencia |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferencia === 0;
}

/**
 * C-GERENTE-CAMILA: la puerta de los hilos de Camila tiene su propia llave (GERENCIA_CAMILA_SECRETO,
 * solo para Gerencia y el servidor). Mientras esa variable no exista en el sitio, abre con la llave de
 * la puerta del gerente, como el resto. Con ella puesta, SOLO ella abre /gerente/camila/*.
 */
export const llaveDeLaRuta = (env: Env, ruta: string) =>
  ruta.includes('/gerente/camila/')
    ? (env.GERENCIA_CAMILA_SECRETO ?? env.GERENTE_SECRETO)
    : env.GERENTE_SECRETO;

gerente.use('/gerente/*', limiteIntentos(30, 60_000), async (c, next) => {
  if (!(await secretoValido(llaveDeLaRuta(c.env, c.req.path), c.req.header('authorization'))))
    return c.json({ error: 'No autorizado.' }, 401);
  await next();
});

/**
 * C-CAMILA-SOPORTE-SIN-PERMISO (26 dic 2026): por estas puertas lee un asistente de IA. Lo de quien pidió que no
 * se usen sus datos con IA no sale: lo ve y lo contesta el equipo en el panel. Se leen de más y se corta después.
 */
const LISTA = 100;
/**
 * Tampoco se le contesta por aquí (decisión de control): lo suyo queda abierto para una persona, en el panel. Se
 * mira antes de escribir o mandar nada. Cerrar un caso sin escribirle sí se puede.
 */
async function noSiPidioPersonas(db: D1Database, quien: Parameters<typeof pidioSoloPersonas>[1]) {
  if (await pidioSoloPersonas(db, quien))
    throw new ErrorDatos(AVISO_SOLO_PERSONAS, 'solo_personas', 409);
}
/** Ni a lo escrito dentro de una app sin su permiso, que por estas puertas tampoco se lee. */
async function noSiEsDeLaApp(db: D1Database, consulta: string, id: string) {
  if (!(await db.prepare(consulta).bind(id).first()))
    throw new ErrorDatos(AVISO_ESCRITO_EN_LA_APP, 'escrito_en_la_app', 409);
}
/** La app de donde vino el ticket, por el papel de la cuenta (sin cuenta: la app Divoox). */
const APP_POR_ROL = new Map([
  ['repartidor', 'divoox.driver'],
  ['restaurante', 'divoox.restaurantes'],
]);

gerente.get('/gerente/tickets', async (c) => {
  const db = base(c);
  const abiertos = c.req.query('estado') !== 'todos';
  const { results: todos } = await db
    .prepare(
      `SELECT t.id, t.usuario_id, t.correo, t.nombre, t.idioma, t.asunto, t.estado, t.creado_en, t.datos_json, t.ciudad, u.rol
         FROM tickets t LEFT JOIN usuarios u ON u.id = t.usuario_id
        WHERE t.tipo IN ('soporte', 'queja') ${abiertos ? "AND t.estado = 'abierto'" : ''}
          AND ${ticketPuedeSalirSql('t')}
        ORDER BY t.actualizado_en DESC LIMIT ${LISTA * 2}`,
    )
    .all<{
      id: string;
      usuario_id: string | null;
      correo: string;
      nombre: string;
      idioma: string;
      asunto: string;
      estado: string;
      creado_en: string;
      datos_json: string | null;
      ciudad: string | null;
      rol: string | null;
    }>();
  const results = (
    await apartarSoloPersonas(db, todos, (t) => ({ usuario_id: t.usuario_id, correo: t.correo }))
  ).slice(0, LISTA);
  const mensajes = results.length
    ? (
        await db
          .prepare(
            `SELECT id, ticket_id, autor, texto, creado_en FROM ticket_mensajes
              WHERE ticket_id IN (SELECT value FROM json_each(?)) ORDER BY creado_en`,
          )
          .bind(JSON.stringify(results.map((t) => t.id)))
          .all<{ id: string; ticket_id: string; autor: string; texto: string; creado_en: string }>()
      ).results
    : [];
  // C-CASOS-CAPTURAS: las capturas de cada mensaje, con su enlace firmado de 8 días.
  const adjuntos = await adjuntosDe(
    c.env,
    db,
    results.map((t) => t.id),
  );
  const iso = (f: string) => `${f.replace(' ', 'T')}Z`;
  return c.json({
    tickets: results.map((t) => {
      // C-CONTACTO: los casos que llegan por el formulario público traen su origen y el «Soy…».
      const datos = ((): Record<string, unknown> => {
        try {
          return JSON.parse(t.datos_json ?? '{}') as Record<string, unknown>;
        } catch {
          return {};
        }
      })();
      return {
        id: t.id,
        origen: datos.origen === 'contacto' ? 'contacto' : 'app',
        ...(datos.origen === 'contacto'
          ? {
              soy: String(datos.soy ?? 'otro'),
              numero_usuario: datos.numeroUsuario ? String(datos.numeroUsuario) : null,
              ciudad: t.ciudad || null,
            }
          : {}),
        numero: numeroDeTicket(t.id),
        app: APP_POR_ROL.get(t.rol ?? '') ?? 'divoox',
        cliente_nombre: t.nombre,
        idioma: t.idioma === 'en' ? 'en' : 'es',
        asunto: t.asunto,
        estado: t.estado,
        creado: iso(t.creado_en),
        mensajes: mensajes
          .filter((m) => m.ticket_id === t.id)
          .map((m) => ({
            de: m.autor === 'equipo' ? 'soporte' : 'cliente',
            fecha: iso(m.creado_en),
            texto: m.texto,
            adjuntos: (adjuntos.get(m.id) ?? []).map((a) => ({
              nombre: a.nombre,
              tipo: a.tipo,
              url: a.url,
            })),
          })),
      };
    }),
  });
});

const esquemaRespuesta = z.object({
  texto: z.string().trim().min(1).max(4000),
  plantilla: z
    .string()
    .regex(/^P\d{1,2}$/)
    .optional(),
  cerrar: z.boolean().default(false),
});

gerente.post('/gerente/tickets/:id/responder', async (c) => {
  const d = await leerCuerpo(c, esquemaRespuesta);
  const db = base(c);
  const t = await db
    .prepare(
      'SELECT id, nombre, correo, idioma, asunto, codigo, usuario_id FROM tickets WHERE id = ?',
    )
    .bind(c.req.param('id'))
    .first<{
      id: string;
      nombre: string;
      correo: string;
      idioma: string;
      asunto: string;
      codigo: string;
      usuario_id: string | null;
    }>();
  if (!t) throw new ErrorDatos('Ese ticket no existe.', undefined, 404);
  await noSiPidioPersonas(db, { usuario_id: t.usuario_id, correo: t.correo });
  await noSiEsDeLaApp(
    db,
    `SELECT 1 FROM tickets t WHERE t.id = ? AND ${ticketPuedeSalirSql('t')}`,
    t.id,
  );
  await db.batch([
    db
      .prepare(
        "INSERT INTO ticket_mensajes (id, ticket_id, autor, texto) VALUES (?, ?, 'equipo', ?)",
      )
      .bind(nuevoId(), t.id, d.texto),
    db
      .prepare("UPDATE tickets SET estado = ?, actualizado_en = datetime('now') WHERE id = ?")
      .bind(d.cerrar ? 'cerrado' : 'respondido', t.id),
  ]);
  const en = t.idioma === 'en';
  const numero = numeroDeTicket(t.id);
  const sitio = (c.env.SITIO_URL ?? 'https://divoox.com').replace(/\/$/, '');
  const ruta = new URL(c.req.url).pathname;
  // El aviso al celular (si la persona tiene la app con avisos encendidos).
  let aviso: 'ok' | 'error' | 'sin_app' = 'sin_app';
  if (t.usuario_id) {
    try {
      const r = await notificar(c.env, db, t.usuario_id, (i) => ({
        titulo:
          i === 'en' ? `We replied to your case ${numero}` : `Te respondimos tu caso ${numero}`,
        cuerpo: d.texto.slice(0, 140),
        datos: { tipo: 'ticket', codigo: t.codigo },
      }));
      aviso = r.enviados > 0 ? 'ok' : 'sin_app';
    } catch (e) {
      aviso = 'error';
      await guardarError(db, 'POST', ruta, e);
    }
  }
  // El correo, siempre. Nunca en silencio: si falla, se dice y queda para el canario.
  const correo = await enviarCorreo(c.env, {
    de: 'soporte',
    para: t.correo,
    asunto: en ? `We replied to your case ${numero}` : `Te respondimos tu caso ${numero}`,
    texto: [
      en ? `Hi ${t.nombre},` : `Hola, ${t.nombre}.`,
      '',
      d.texto,
      '',
      en ? 'Reply here:' : 'Responde aquí:',
      `${sitio}/t/${t.codigo}`,
    ].join('\n'),
  }).catch((e: unknown) => ({ ok: false as const, motivo: String(e), rebotado: false }));
  if (!correo.ok)
    await guardarError(db, 'POST', ruta, new Error(`gerente: correo del ticket: ${correo.motivo}`));
  return c.json({
    ok: true,
    numero,
    plantilla: d.plantilla ?? null,
    aviso,
    correo: correo.ok ? 'ok' : 'error',
  });
});

/**
 * C-CAMILA-CORREO: el gerente de correo le pasa a Camila los correos que llegan a
 * soporte+divoox.camila@windoce.com (las respuestas a sus correos). Camila contesta por correo.
 */
gerente.post('/gerente/camila/correo', correoEntrante);

/**
 * C-GERENTE-CAMILA (13 dic 2026, Richard por Gerencia: «¿por qué usted directamente no lo respondió?») —
 * todos los países. La misma puerta deja leer los hilos de Camila que esperan a una persona del equipo,
 * contestarlos (por la misma ruta que el panel: su canal y, fuera de la ventana de WhatsApp, la
 * plantilla, el aviso y el correo) y cerrar un caso ya resuelto. Sin datos de pago ni direcciones.
 * Orden de Gerencia: nunca abierta (la llave de la puerta), quien contesta se nombra en la cabecera
 * «x-quien» y queda en cada mensaje (autor_id «puerta:<quien>»), y hay un tope por hora.
 */
export const TOPE_RESPUESTAS_HORA = 40;
const quienContesta = (v: string | undefined) => {
  const q = (v ?? '').trim().toLowerCase();
  if (!/^[a-z0-9-]{3,30}$/.test(q))
    throw new ErrorDatos(
      'Falta la cabecera x-quien con el nombre de quien contesta.',
      undefined,
      400,
    );
  return `puerta:${q}`;
};
gerente.get('/gerente/camila/hilos', async (c) => {
  const { results: todos } = await base(c)
    .prepare(
      `SELECT * FROM (
         SELECT p.id, p.nombre, p.idioma, p.canal_ultimo, p.zona_id, p.usuario_id, p.actualizado_en,
           (SELECT m.autor FROM camila_mensajes m WHERE m.persona_id = p.id ORDER BY m.creado_en DESC, m.rowid DESC LIMIT 1) AS ultimo_autor,
           (SELECT MAX(m.creado_en) FROM camila_mensajes m WHERE m.persona_id = p.id AND m.autor = 'persona') AS ultimo_persona,
           (SELECT MAX(k.cerrado_en) FROM camila_casos k WHERE k.persona_id = p.id AND k.estado = 'cerrado') AS ultimo_resuelto,
           (SELECT k.id FROM camila_casos k WHERE k.persona_id = p.id AND k.estado = 'abierto' ORDER BY k.creado_en DESC LIMIT 1) AS caso,
           (SELECT k.motivo FROM camila_casos k WHERE k.persona_id = p.id AND k.estado = 'abierto' ORDER BY k.creado_en DESC LIMIT 1) AS motivo,
           ${faltaLoDeLaAppSql('p')} AS escribio_en_la_app
         FROM camila_personas p WHERE p.mensajes > 0 AND ${hiloPuedeSalirSql('p')}
       ) h WHERE caso IS NOT NULL OR ${PERSONA_HABLO_SIN_RESOLVER_SQL('h')}
       ORDER BY actualizado_en DESC LIMIT ${LISTA * 2}`,
    )
    .all<Record<string, unknown> & { id: string; usuario_id: string | null }>();
  const results = (await apartarSoloPersonas(base(c), todos, (h) => h)).slice(0, LISTA);
  const mensajes = results.length
    ? (
        await base(c)
          .prepare(
            `SELECT persona_id, autor, canal, texto, creado_en FROM (
               SELECT m.*, ROW_NUMBER() OVER (PARTITION BY m.persona_id ORDER BY m.creado_en DESC, m.rowid DESC) AS n
               FROM camila_mensajes m JOIN camila_personas p ON p.id = m.persona_id
                WHERE m.persona_id IN (SELECT value FROM json_each(?)) AND ${mensajePuedeSalirSql('m', 'p')}
             ) WHERE n <= 8 ORDER BY creado_en`,
          )
          .bind(JSON.stringify(results.map((r) => r.id)))
          .all<{
            persona_id: string;
            autor: string;
            canal: string;
            texto: string;
            creado_en: string;
          }>()
      ).results
    : [];
  return c.json({
    hilos: results.map((h) => ({
      ...h,
      // Hay más, escrito dentro de la app: aquí se dice que existe y se lee en el panel.
      escribio_en_la_app: Boolean(h.escribio_en_la_app),
      mensajes: mensajes
        .filter((m) => m.persona_id === h.id)
        .map((m) => ({ autor: m.autor, canal: m.canal, texto: m.texto, creado_en: m.creado_en })),
    })),
  });
});

gerente.post('/gerente/camila/hilos/:persona/responder', async (c) => {
  const d = await leerCuerpo(
    c,
    z.object({
      texto: z.string().trim().min(1, { error: 'Escribe la respuesta.' }).max(3000),
      /** Cerrar el caso abierto de la persona después de responder. */
      cerrar: z.boolean().default(false),
    }),
  );
  const autor = quienContesta(c.req.header('x-quien'));
  const db = base(c);
  const hora = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM camila_mensajes WHERE autor = 'equipo' AND autor_id LIKE 'puerta:%' AND creado_en > datetime('now', '-1 hour')",
    )
    .first<{ n: number }>();
  if (Number(hora?.n ?? 0) >= TOPE_RESPUESTAS_HORA)
    throw new ErrorDatos('Se alcanzó el tope de respuestas por hora de la puerta.', undefined, 429);
  const p = await personaPorId(db, c.req.param('persona'));
  if (!p) throw new ErrorDatos('No encontramos esa conversación.', undefined, 404);
  await noSiPidioPersonas(db, p);
  await noSiEsDeLaApp(
    db,
    `SELECT 1 FROM camila_personas p WHERE p.id = ? AND ${hiloPuedeSalirSql('p')}`,
    p.id,
  );
  const entrega = await responderComoEquipo(c.env, db, p, d.texto, autor);
  if (d.cerrar)
    await db
      .prepare(
        "UPDATE camila_casos SET estado = 'cerrado', cerrado_en = datetime('now'), cerrado_por = ? WHERE persona_id = ? AND estado = 'abierto'",
      )
      .bind(autor, p.id)
      .run();
  return c.json({ ok: true, ...entrega });
});

gerente.post('/gerente/camila/casos/:id/cerrar', async (c) => {
  const autor = quienContesta(c.req.header('x-quien'));
  const r = await base(c)
    .prepare(
      "UPDATE camila_casos SET estado = 'cerrado', cerrado_en = datetime('now'), cerrado_por = ? WHERE id = ? AND estado = 'abierto'",
    )
    .bind(autor, c.req.param('id'))
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Ese caso ya estaba cerrado.', undefined, 404);
  return c.json({ ok: true });
});
