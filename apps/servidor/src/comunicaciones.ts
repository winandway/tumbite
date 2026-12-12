import { nuevoId } from './cripto';

/**
 * C-HISTORIAL-COMUNICACIONES (2 dic 2026, Richard, vía Gerencia) — todos los países. En la ficha de
 * cada persona (cliente, conductor, comercio o Gerente de Zona) el equipo ve TODO lo que se le mandó o
 * se conversó con ella: «para uno saber qué se le envió o qué se conversó con ese usuario».
 *
 * Presupuesto de escrituras (producción iba en 9.355 de 10.000 el 1 dic): UNA escritura por envío y
 * NADA al mirar. Por eso cada canal se anota en un solo lugar:
 *
 * - Correo: la tabla `comunicaciones` (antes no dejaba rastro por persona). Lo anota `enviarCorreo`,
 *   el único punto de salida; los correos que ya quedan en otro hilo (Camila, tickets) no se repiten.
 * - SMS y códigos por WhatsApp: la MISMA fila de `sms_enviados` que ya se escribía, ahora con su texto.
 * - Avisos al celular: `avisos_enviados` (la campana ya los guarda, una fila por aviso y persona).
 * - Avisos por WhatsApp y recordatorios: `rezagados_mensajes` (ya guardaba el texto).
 * - Camila y el equipo de Soporte (chat, correo, SMS, WhatsApp): `camila_mensajes`.
 * - Tickets: `tickets` y `ticket_mensajes`. Chat del pedido y del viaje: `mensajes_pedido`,
 *   `mensajes_viaje`.
 *
 * Lo guardado nunca lleva un código de acceso ni un enlace con llave: `textoSeguro` los tapa, para que
 * nadie del equipo pueda entrar a una cuenta con lo que ve en el historial.
 */

export const CANALES_HISTORIAL = [
  'correo',
  'sms',
  'whatsapp',
  'push',
  'soporte',
  'ticket',
  'chat',
] as const;
export type CanalHistorial = (typeof CANALES_HISTORIAL)[number];
export const esCanalHistorial = (x: string): x is CanalHistorial =>
  (CANALES_HISTORIAL as readonly string[]).includes(x);

export type AutorHistorial = 'sistema' | 'camila' | 'soporte' | 'persona' | 'otro';

export type Comunicacion = {
  /** Único en la lista: fuente y número interno. */
  id: string;
  canal: CanalHistorial;
  /** Desde Divoox: «enviado» se le mandó a la persona; «recibido» lo escribió ella. */
  direccion: 'enviado' | 'recibido';
  autor: AutorHistorial;
  asunto: string;
  texto: string;
  /** enviado, entregado, leído, fallido, rebotado… tal como lo dijo el proveedor (o «enviado»). */
  estado: string;
  fecha: string;
  /** El pedido, viaje o ticket al que pertenece, si tiene. */
  referencia: string | null;
};

const TOPE_TEXTO = 4000;
const URL_RE = /https?:\/\/[^\s<>"')\]]+/g;
const SEGMENTO_LLAVE = /^[\w.~%-]{16,}$/;
const PALABRA_CODIGO = /c[oó]digo|code|\bpin\b|\botp\b|verif/i;
const NUMERO_CODIGO = /\b\d{4,8}\b/g;

/**
 * El texto tal como se guarda y se muestra: enlaces sin su llave (los tramos largos de la ruta y la
 * consulta quedan en «…») y, si el mensaje habla de un código, los números de 4 a 8 cifras tapados.
 */
export function textoSeguro(texto: string): string {
  let t = texto.replace(URL_RE, (u) => {
    try {
      const x = new URL(u);
      const ruta = x.pathname
        .split('/')
        .map((s) => (SEGMENTO_LLAVE.test(s) ? '…' : s))
        .join('/');
      return `${x.origin}${ruta}${x.search || x.hash ? '?…' : ''}`;
    } catch {
      return '[enlace]';
    }
  });
  if (PALABRA_CODIGO.test(t)) t = t.replace(NUMERO_CODIGO, '••••••');
  return t.slice(0, TOPE_TEXTO);
}

/**
 * C-GASTOS-ENVIOS: los primeros cuatro dígitos del número de destino (código de país y, en el +1, el de
 * área). Bastan para la tarifa por país y nunca dejan el número entero guardado.
 */
export const prefijoDestino = (para: string | null | undefined) =>
  String(para ?? '')
    .replace(/\D/g, '')
    .slice(0, 4) || null;

/** El texto de un código de verificación por WhatsApp: el código nunca se guarda. */
export const TEXTO_CODIGO_WHATSAPP = 'Código de verificación de Divoox: ••••••';

export type CorreoParaHistorial = {
  para: string;
  asunto: string;
  texto: string;
  /** C-CORREO-CUPO: «aplazado» sale mañana; «omitido» no salió por el cupo del día. */
  estado: 'enviado' | 'rebotado' | 'fallido' | 'aplazado' | 'omitido';
  autor?: 'sistema' | 'camila' | 'soporte';
  autorId?: string | null;
  usuarioId?: string | null;
};

/**
 * Anota UN correo en el historial de la persona dueña de esa dirección. A una dirección que no es de
 * ninguna cuenta (un visitante, una lista de espera) no se anota nada: no hay ficha donde mostrarlo.
 */
export async function anotarCorreoEnHistorial(
  db: D1Database,
  c: CorreoParaHistorial,
): Promise<boolean> {
  const usuarioId =
    c.usuarioId ??
    (
      await db
        .prepare('SELECT id FROM usuarios WHERE correo = ? LIMIT 1')
        .bind(c.para.trim())
        .first<{ id: string }>()
    )?.id;
  if (!usuarioId) return false;
  await db
    .prepare(
      `INSERT INTO comunicaciones (usuario_id, id, canal, asunto, texto, estado, autor, autor_id)
       VALUES (?, ?, 'correo', ?, ?, ?, ?, ?)`,
    )
    .bind(
      usuarioId,
      nuevoId(),
      textoSeguro(c.asunto).slice(0, 300),
      textoSeguro(c.texto),
      c.estado,
      c.autor ?? 'sistema',
      c.autorId ?? null,
    )
    .run();
  return true;
}

/** Cuántas filas trae cada fuente como mucho, y cuántas devuelve la lista entera. */
export const POR_FUENTE = 100;
export const TOPE_HISTORIAL = 200;

type Fila = Record<string, string | number | null>;
const s = (v: unknown) => (v == null ? '' : String(v));

const CANAL_CAMILA: Record<string, CanalHistorial> = {
  correo: 'correo',
  sms: 'sms',
  whatsapp: 'whatsapp',
  web: 'soporte',
  app: 'soporte',
};

/**
 * El historial de UNA persona, del más nuevo al más viejo. Solo lee (nunca escribe). Con `canal`, solo
 * consulta las fuentes de ese canal.
 */
export async function historialComunicaciones(
  db: D1Database,
  usuarioId: string,
  opciones: { canal?: CanalHistorial | null; idioma?: 'es' | 'en' } = {},
): Promise<Comunicacion[]> {
  const quiere = (c: CanalHistorial) => !opciones.canal || opciones.canal === c;
  const en = opciones.idioma === 'en';
  const consultas: Promise<Comunicacion[]>[] = [];
  const leer = (sql: string, ...v: unknown[]) =>
    db
      .prepare(sql)
      .bind(...v)
      .all<Fila>()
      .then((r) => r.results ?? []);

  if (quiere('correo'))
    consultas.push(
      leer(
        `SELECT id, asunto, texto, estado, autor, creado_en FROM comunicaciones
          WHERE usuario_id = ? ORDER BY creado_en DESC LIMIT ${POR_FUENTE}`,
        usuarioId,
      ).then((filas) =>
        filas.map((f) => ({
          id: `correo:${s(f.id)}`,
          canal: 'correo' as const,
          direccion: 'enviado' as const,
          autor: s(f.autor) as AutorHistorial,
          asunto: s(f.asunto),
          texto: s(f.texto),
          estado: s(f.estado),
          fecha: s(f.creado_en),
          referencia: null,
        })),
      ),
    );

  if (quiere('sms') || quiere('whatsapp'))
    consultas.push(
      leer(
        `SELECT id, tipo, estado, proveedor, entrega, texto, pedido_id, creado_en FROM sms_enviados
          WHERE usuario_id = ? ORDER BY creado_en DESC LIMIT ${POR_FUENTE}`,
        usuarioId,
      ).then((filas) =>
        filas
          .map((f) => {
            const canal: CanalHistorial = s(f.proveedor).startsWith('whatsapp')
              ? 'whatsapp'
              : 'sms';
            const texto = s(f.texto);
            return {
              id: `sms:${s(f.id)}`,
              canal,
              direccion: 'enviado' as const,
              autor: 'sistema' as const,
              asunto: s(f.tipo),
              // Los envíos de antes del 2 dic no guardaban el texto: se dice, no se inventa.
              texto: texto || (en ? '(text not saved)' : '(texto no guardado)'),
              estado: s(f.entrega) || s(f.estado),
              fecha: s(f.creado_en),
              referencia: f.pedido_id ? s(f.pedido_id) : null,
            };
          })
          .filter((x) => quiere(x.canal)),
      ),
    );

  if (quiere('whatsapp'))
    consultas.push(
      leer(
        `SELECT id, paso, estado, texto, actor_id, creado_en FROM rezagados_mensajes
          WHERE usuario_id = ? AND canal IN ('whatsapp', 'whatsapp_aviso')
          ORDER BY creado_en DESC LIMIT ${POR_FUENTE}`,
        usuarioId,
      ).then((filas) =>
        filas.map((f) => ({
          id: `rezagado:${s(f.id)}`,
          canal: 'whatsapp' as const,
          direccion: 'enviado' as const,
          autor: f.actor_id ? ('soporte' as const) : ('sistema' as const),
          asunto: s(f.paso),
          texto: textoSeguro(s(f.texto)),
          estado: s(f.estado),
          fecha: s(f.creado_en),
          referencia: null,
        })),
      ),
    );

  if (quiere('push'))
    consultas.push(
      leer(
        `SELECT id, tipo, titulo_es, cuerpo_es, titulo_en, cuerpo_en, creado_en FROM avisos_enviados
          WHERE usuario_id = ? ORDER BY creado_en DESC LIMIT ${POR_FUENTE}`,
        usuarioId,
      ).then((filas) =>
        filas.map((f) => ({
          id: `push:${s(f.id)}`,
          canal: 'push' as const,
          direccion: 'enviado' as const,
          autor: s(f.tipo) === 'camila' ? ('camila' as const) : ('sistema' as const),
          asunto: s(en ? f.titulo_en : f.titulo_es),
          texto: textoSeguro(s(en ? f.cuerpo_en : f.cuerpo_es)),
          estado: 'enviado',
          fecha: s(f.creado_en),
          referencia: null,
        })),
      ),
    );

  if (['correo', 'sms', 'whatsapp', 'soporte'].some((c) => quiere(c as CanalHistorial)))
    consultas.push(
      leer(
        `SELECT m.id, m.canal, m.autor, m.texto, m.creado_en FROM camila_mensajes m
           JOIN camila_personas p ON p.id = m.persona_id
          WHERE p.usuario_id = ? ORDER BY m.creado_en DESC LIMIT ${POR_FUENTE}`,
        usuarioId,
      ).then((filas) =>
        filas
          .map((f) => {
            const autor = s(f.autor);
            return {
              id: `camila:${s(f.id)}`,
              canal: new Map(Object.entries(CANAL_CAMILA)).get(s(f.canal)) ?? 'soporte',
              direccion: autor === 'persona' ? ('recibido' as const) : ('enviado' as const),
              autor:
                autor === 'persona'
                  ? ('persona' as const)
                  : autor === 'equipo'
                    ? ('soporte' as const)
                    : ('camila' as const),
              asunto: '',
              texto: textoSeguro(s(f.texto)),
              estado: autor === 'persona' ? 'recibido' : 'enviado',
              fecha: s(f.creado_en),
              referencia: null,
            };
          })
          .filter((x) => quiere(x.canal)),
      ),
    );

  if (quiere('ticket'))
    consultas.push(
      leer(
        `SELECT t.codigo, t.asunto, t.estado AS estado_ticket, t.creado_en AS abierto_en,
                m.id, m.autor, m.texto, m.creado_en
           FROM tickets t LEFT JOIN ticket_mensajes m ON m.ticket_id = t.id
          WHERE t.id IN (SELECT id FROM tickets
                          WHERE usuario_id = ?1
                             OR correo = (SELECT correo FROM usuarios WHERE id = ?1)
                          ORDER BY creado_en DESC LIMIT 30)
          ORDER BY COALESCE(m.creado_en, t.creado_en) DESC LIMIT ${POR_FUENTE}`,
        usuarioId,
      ).then((filas) =>
        filas.map((f) => ({
          id: `ticket:${s(f.codigo)}:${s(f.id)}`,
          canal: 'ticket' as const,
          direccion: s(f.autor) === 'equipo' ? ('enviado' as const) : ('recibido' as const),
          autor: s(f.autor) === 'equipo' ? ('soporte' as const) : ('persona' as const),
          asunto: s(f.asunto),
          texto: textoSeguro(s(f.texto)),
          estado: s(f.estado_ticket),
          fecha: s(f.creado_en) || s(f.abierto_en),
          referencia: s(f.codigo),
        })),
      ),
    );

  if (quiere('chat'))
    consultas.push(
      leer(
        `SELECT m.id, m.pedido_id AS ref, m.de_usuario_id, m.texto, m.creado_en FROM mensajes_pedido m
          WHERE m.pedido_id IN (
            SELECT id FROM (SELECT id FROM pedidos WHERE cliente_id = ?1 ORDER BY creado_en DESC LIMIT 30)
            UNION SELECT id FROM (SELECT id FROM pedidos WHERE repartidor_id = ?1 ORDER BY creado_en DESC LIMIT 30)
            UNION SELECT id FROM (SELECT p.id FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
                                   WHERE r.dueno_id = ?1 ORDER BY p.creado_en DESC LIMIT 30))
          UNION ALL
         SELECT m.id, m.operacion_id AS ref, m.de_usuario_id, m.texto, m.creado_en FROM mensajes_viaje m
          WHERE m.operacion_id IN (
            SELECT id FROM (SELECT id FROM operaciones WHERE cliente_id = ?1 ORDER BY creado_en DESC LIMIT 30)
            UNION SELECT id FROM (SELECT id FROM operaciones WHERE conductor_id = ?1 ORDER BY creado_en DESC LIMIT 30))
          ORDER BY creado_en DESC LIMIT ${POR_FUENTE}`,
        usuarioId,
      ).then((filas) =>
        filas.map((f) => {
          const suyo = s(f.de_usuario_id) === usuarioId;
          return {
            id: `chat:${s(f.ref)}:${s(f.id)}`,
            canal: 'chat' as const,
            direccion: suyo ? ('recibido' as const) : ('enviado' as const),
            autor: suyo ? ('persona' as const) : ('otro' as const),
            asunto: '',
            texto: textoSeguro(s(f.texto)),
            estado: suyo ? 'recibido' : 'enviado',
            fecha: s(f.creado_en),
            referencia: s(f.ref),
          };
        }),
      ),
    );

  const todas = (await Promise.all(consultas)).flat();
  todas.sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0));
  return todas.slice(0, TOPE_HISTORIAL);
}
