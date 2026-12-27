import { GUIA_CONECTARSE, sinBarraDeConectarse } from './barraDeConectarse';
import { aclarar, registroDuplicado } from './aclarar';
import { resolver } from './inteligencia';
import type { Env } from '../env';
import { nuevoId } from '../cripto';
import { normalizar } from './conocimiento';
import { esCasoDeDinero } from './dinero';
import { type Celular, lineasInstalar } from './enlacesApps';
import { type Tema, respuestaFrecuente, temaFrecuente } from './frecuentes';
import { type IdiomaCamila, conFirma, estaMolesta, pideHumano } from './identidad';
import { idiomaDelMensaje } from './idioma';
import { cuentaSoloPersonas } from './atencionPersonas';
import { atenderPedidoSinIa } from './pedidoSinIa';
import { leerAjustes } from './memoria';
import { iaDisponible, preguntarAlModelo } from './modelo';
import { preguntaPorRegalo } from './regaloCliente';

/**
 * C-CAMILA-TICKETS (11 dic 2026, orden urgente de Richard: «automatizar ya las respuestas a las
 * preguntas frecuentes») — todos los países.
 *
 * Cada ticket nuevo (y los abiertos que nadie contestó) pasa por Camila. Camila ve QUIÉN es la persona
 * (comercio, conductor, camión o cliente) y QUÉ quiere, y:
 *  - si es una pregunta frecuente (cómo instalo, cómo me registro, qué me piden, lista de espera), le
 *    responde con el enlace de SU app y de SU celular (C-CAMILA-ENLACES-APPS), en su idioma, y el
 *    ticket queda «respondido» y marcado como de Camila para que el equipo lo vea y lo corrija;
 *  - si es dinero, seguridad, un reclamo, una cuenta trabada o no está segura, NO inventa: lo deja al
 *    equipo con prioridad (urgente o alta) y la persona sabe que le responde una persona.
 *
 * El texto de la respuesta SIEMPRE sale del código (frecuentes.ts): el modelo, si se usa, solo elige
 * entre categorías cerradas, y solo en un caso abierto en la web con el permiso de IA de la web
 * (C-CAMILA-IA-SIN-PREGUNTAR: un caso abierto desde una app nunca va al modelo) y dentro del tope diario
 * (C-CAMILA-TOPE). Así lo repetido no cuesta nada y nada se inventa.
 */

export type QuienEs = 'comercio' | 'conductor' | 'camion' | 'cliente';
export type MotivoEquipo =
  'seguridad' | 'dinero' | 'cuenta' | 'reclamo' | 'pide_persona' | 'no_segura' | 'solo_personas';
export type Prioridad = 'urgente' | 'alta';

export type Decision =
  | { accion: 'responder'; tema: Tema | 'espera'; quien: QuienEs | null; por: 'reglas' | 'modelo' }
  | { accion: 'equipo'; motivo: MotivoEquipo; prioridad: Prioridad };

/** Lo que se sabe de quien escribe además del texto. */
export type Pistas = {
  tipo: string;
  /** Cliente, repartidor o restaurante (su cuenta), o lo que eligió en el formulario («soy»). */
  papel?: string | null;
  soy?: string | null;
  pais?: string | null;
  /** El ticket viene de un pedido o un viaje: eso es un reclamo, siempre del equipo. */
  conPedido?: boolean;
};

/** El celular de quien escribe, por su navegador o su app (Android, iPhone o no se sabe). */
export function celularDe(userAgent: string | null | undefined): Celular {
  const ua = String(userAgent ?? '');
  if (/iphone|ipad|ipod|cfnetwork|darwin|ios\b/i.test(ua)) return 'iphone';
  if (/android|okhttp|dalvik/i.test(ua)) return 'android';
  return null;
}

/**
 * C-CAMILA-SOY: el celular que la persona nombra en su mensaje («en mi iPhone») gana sobre el del
 * navegador (puede escribir desde la computadora, o desde otro teléfono). Si nombra los dos, no se sabe.
 */
export function celularDelTexto(texto: string): Celular {
  const t = normalizar(texto);
  const iphone = /\b(iphone|ipad|ios|app store|apple)\b/.test(t);
  const android =
    /\b(android|play store|google play|samsung|xiaomi|redmi|motorola|huawei|tecno|infinix|honor)\b/.test(
      t,
    );
  return iphone === android ? null : iphone ? 'iphone' : 'android';
}

const SEGURIDAD =
  /\b(accidente|choque|chocaron|robo|robaron|asalto|asaltaron|atraco|policia|agredi\w*|golpe\w*|acoso|acosa\w*|amenaz\w*|abuso|violencia|arma|emergencia|accident|robbed|police|assault|harass\w*|threat\w*)\b/;
const DINERO =
  /\b(dinero|pago|pague|pagu\w+|cobr\w+|cobro|saldo|recarg\w+|reembols\w+|devolucion|devuelvan|transferencia|pago movil|bono|bonos|regalo|regalos|gratis|5 ?\$|\$ ?5|5 (usd|dolares)|dolares|bolivares|retir\w+|ganancias?|comision\w*|money|refund|charge\w*|paid|payment|balance|gift|bonus|payout|withdraw\w*)\b/;
const CUENTA =
  /\b(suspendid\w*|bloquead\w*|trabad\w*|desactivad\w*|inhabilitad\w*|caduc\w*|vencid\w*|no (puedo|me deja) (entrar|ingresar|iniciar|registrar\w*|acceder)|no me (deja|acepta)|codigo|clave|contrasena|verificar (mi )?(celular|numero|telefono|cuenta)|certificar|confirmar (mi )?(celular|numero)|password|locked|suspended|blocked|banned|cant (log|sign) ?in|verification code)\b/;
const RECLAMO =
  /\b(cancel\w*|no llego|nunca llego|no ha llegado|llego tarde|muy tarde|demor\w+|esperando|lejos|grosero|maltrat\w*|queja|reclamo|mal servicio|pesimo|no vino|no aparecio|se cayo|cobraron|equivocad\w*|incomplet\w*|frio|danad\w*|never (came|arrived)|rude|complain\w*|wrong order)\b/;

/** Los tickets que pasan por Camila. */
const TIPOS_CAMILA = new Set([
  'queja',
  'soporte',
  'espera_comensal',
  'espera_repartidor',
  'espera_restaurante',
]);

const UNIRSE = new Set<Tema>(['trabajar', 'camion', 'comercio', 'usar_app']);
/** Temas frecuentes que Camila contesta sola en un ticket. */
const LOS_CONTESTA = new Set<Tema>([...UNIRSE, 'sin_carreras', 'seguro', 'pedir_viaje']);

const quienDeTema = (tema: Tema): QuienEs | null =>
  tema === 'comercio'
    ? 'comercio'
    : tema === 'camion'
      ? 'camion'
      : tema === 'usar_app' || tema === 'pedir_viaje'
        ? 'cliente'
        : tema === 'trabajar' || tema === 'sin_carreras' || tema === 'seguro'
          ? 'conductor'
          : null;

/** C-CAMILA-SOY: la cuenta manda; sin cuenta (o con una del equipo), lo que eligió en «Soy…». */
const papelDe = (p: Pistas) =>
  p.papel === 'repartidor' || p.papel === 'cliente' || p.papel === 'restaurante' ? p.papel : p.soy;
const papelFrecuente = (p: Pistas) =>
  papelDe(p) === 'repartidor' ? 'conductor' : papelDe(p) === 'cliente' ? 'pasajero' : 'otro';

/**
 * Qué hacer con el ticket, solo con reglas (sin IA, sin costo). Null: Camila no está segura (puede
 * preguntarle al modelo qué categoría es; si tampoco, va al equipo).
 */
export function decidirPorReglas(texto: string, p: Pistas): Decision | null {
  // La lista de espera: se anotó para que le avisemos. Se contesta siempre (como Richard a mano).
  if (p.tipo === 'espera_comensal')
    return { accion: 'responder', tema: 'espera', quien: 'cliente', por: 'reglas' };
  if (p.tipo === 'espera_repartidor')
    return { accion: 'responder', tema: 'trabajar', quien: 'conductor', por: 'reglas' };
  if (p.tipo === 'espera_restaurante')
    return { accion: 'responder', tema: 'comercio', quien: 'comercio', por: 'reglas' };
  if (p.tipo !== 'queja' && p.tipo !== 'soporte') return null;

  const t = normalizar(texto);
  if (!t) return null;
  // Lo delicado nunca lo contesta Camila: lo ve una persona, con prioridad.
  if (SEGURIDAD.test(t)) return { accion: 'equipo', motivo: 'seguridad', prioridad: 'urgente' };
  if (esCasoDeDinero(texto) || preguntaPorRegalo(texto) || DINERO.test(t))
    return { accion: 'equipo', motivo: 'dinero', prioridad: 'urgente' };
  if (p.conPedido || estaMolesta(texto) || RECLAMO.test(t))
    return { accion: 'equipo', motivo: 'reclamo', prioridad: 'alta' };
  if (CUENTA.test(t) || registroDuplicado(texto))
    return { accion: 'equipo', motivo: 'cuenta', prioridad: 'alta' };
  if (pideHumano(texto)) return { accion: 'equipo', motivo: 'pide_persona', prioridad: 'alta' };

  if (aclarar(texto, 'es')) return { accion: 'equipo', motivo: 'no_segura', prioridad: 'alta' };
  const tema = temaFrecuente(texto, { papel: papelFrecuente(p), pais: p.pais });
  if (tema && LOS_CONTESTA.has(tema))
    return { accion: 'responder', tema, quien: quienDeTema(tema), por: 'reglas' };

  // «Quiero registrarme», «¿cómo hago?» desde el formulario donde dijo quién es.
  const generico =
    /\b(registr\w+|inscrib\w+|afili\w+|unirme|empezar|como (hago|funciona|es)|descarg\w+|instal\w+|baj(o|ar) la app|informacion|info|quiero|sign up|join|download|install|how)\b/.test(
      t,
    ) && t.split(' ').length <= 25;
  if (generico && papelDe(p) === 'repartidor')
    return { accion: 'responder', tema: 'trabajar', quien: 'conductor', por: 'reglas' };
  if (generico && papelDe(p) === 'restaurante')
    return { accion: 'responder', tema: 'comercio', quien: 'comercio', por: 'reglas' };
  return null;
}

/** El primer nombre para saludar (nunca un correo ni un número). */
const primerNombre = (nombre: string) => {
  const n = nombre.trim().split(/\s+/)[0] ?? '';
  return /^[\p{L}'-]{2,30}$/u.test(n) ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : '';
};

/** La ciudad que escribió, si parece una ciudad (no un correo ni solo números). */
const ciudadLimpia = (ciudad: string) => {
  const c = ciudad.trim();
  return c && !/@|^\d+$/.test(c) && c.length <= 60 ? c : '';
};

/** La respuesta de la lista de espera (la que Richard escribía a mano), con las otras dos apps. */
export function respuestaEspera(ciudad: string, idioma: IdiomaCamila, celular: Celular) {
  const en = idioma === 'en';
  const donde = ciudadLimpia(ciudad);
  return [
    en
      ? `You’re on our list${donde ? ` for ${donde}` : ''}. As soon as we open food delivery in your city, we’ll email you first.`
      : `Ya estás en nuestra lista${donde ? ` para ${donde}` : ''}. Apenas abramos el servicio de comida en tu ciudad, te avisamos primero por correo.`,
    '',
    en
      ? 'If you have a motorcycle or a car and want to work with Divoox:'
      : 'Si tienes moto o carro y quieres trabajar con Divoox:',
    lineasInstalar('driver', celular, idioma),
    '',
    en
      ? 'If you have a restaurant or a store and want to sell on Divoox:'
      : 'Si tienes un restaurante o un comercio y quieres vender en Divoox:',
    lineasInstalar('merchant', celular, idioma),
    '',
    en
      ? 'Tell restaurants and drivers in your area about Divoox: that is how we open sooner.'
      : 'Cuéntales de Divoox a los restaurantes y conductores de tu zona: así abrimos más rápido.',
  ].join('\n');
}

/** El texto completo que Camila manda (saludo, respuesta y firma), en el idioma de la persona. */
export function textoDeCamila(
  d: Extract<Decision, { accion: 'responder' }>,
  t: { nombre: string; ciudad: string },
  idioma: IdiomaCamila,
  celular: Celular,
) {
  const nombre = primerNombre(t.nombre);
  const saludo =
    idioma === 'en' ? `Hi${nombre ? ` ${nombre}` : ''}!` : `¡Hola${nombre ? `, ${nombre}` : ''}!`;
  const cuerpo =
    d.tema === 'espera'
      ? respuestaEspera(t.ciudad, idioma, celular)
      : respuestaFrecuente(d.tema, idioma, celular);
  return conFirma(`${saludo}\n\n${cuerpo}`, idioma);
}

/** Lo que se le dice cuando el ticket queda para una persona del equipo. */
export const LO_RESPONDE_EL_EQUIPO = {
  es: 'Una persona de nuestro equipo revisa tu caso y te responde en esta conversación.',
  en: 'A person on our team is reviewing your case and will reply in this conversation.',
} as const;

// ───────────────────────── Ayuda del modelo (solo para elegir la categoría) ─────────────────────────

const CATEGORIAS = ['trabajar', 'camion', 'comercio', 'usar_app', 'otra'] as const;
type Categoria = (typeof CATEGORIAS)[number];

export const INSTRUCCIONES_CLASIFICAR = `Clasifica el mensaje de soporte de una app de viajes, comida y envíos.
Responde SOLO con una de estas palabras, sin nada más:
trabajar = quiere trabajar como Motodriver o Autodriver (en moto o en carro), o como repartidor, y pregunta cómo empezar o registrarse.
camion = quiere trabajar con su camión o pick-up de carga.
comercio = tiene un restaurante, supermercado o comercio y quiere vender en la app.
usar_app = es cliente y pregunta cómo descargar la app o crear su cuenta.
otra = cualquier otra cosa, un reclamo, dinero, una cuenta con problemas, o si dudas.`;

/** La categoría que dice el modelo, o null (sin IA, sin permiso, tope, error o «otra»). */
export async function categoriaDelModelo(
  env: Env,
  db: D1Database,
  texto: string,
): Promise<Exclude<Categoria, 'otra'> | null> {
  const ajustes = await leerAjustes(db);
  const ia = await iaDisponible(env, db, ajustes.topeDiarioCentavos, ajustes.ia);
  if (!ia.ok) return null;
  const r = await preguntarAlModelo(env, db, ajustes.topeDiarioCentavos, {
    nivel: 'normal',
    sistema: INSTRUCCIONES_CLASIFICAR,
    turnos: [{ role: 'user', parts: [{ text: texto.slice(0, 800) }] }],
    herramientas: [],
  }).catch(() => null);
  const dice = normalizar(
    (r?.partes ?? []).map((x) => ('text' in x ? x.text : '')).join(' '),
  ).split(' ')[0];
  const cat = CATEGORIAS.find((c) => c === dice);
  return cat && cat !== 'otra' ? cat : null;
}

// ───────────────────────── Atender un ticket ─────────────────────────

type FilaTicketCamila = {
  id: string;
  codigo: string;
  tipo: string;
  estado: string;
  nombre: string;
  correo: string;
  ciudad: string;
  pais: string;
  idioma: string;
  asunto: string;
  datos_json: string;
  usuario_id: string | null;
  pedido_id: string | null;
  operacion_id: string | null;
  prioridad: string | null;
};

export type Atencion =
  | {
      hecho: 'respondio';
      /** El texto entero (saludo, respuesta y firma), como queda en el ticket. */
      texto: string;
      /** Sin el saludo: para ponerlo dentro de un correo que ya saluda. */
      sinSaludo: string;
      tema: string;
      mensajeId: string;
      idioma: IdiomaCamila;
    }
  | { hecho: 'equipo'; motivo: MotivoEquipo; prioridad: Prioridad; idioma: IdiomaCamila }
  | { hecho: 'nada' };

const RANGO = new Map<string, number>([
  ['urgente', 3],
  ['alta', 2],
  ['normal', 1],
  ['baja', 0],
]);
const masAlta = (actual: string | null, nueva: Prioridad) =>
  (RANGO.get(nueva) ?? 0) > (RANGO.get(String(actual ?? 'normal')) ?? 1)
    ? nueva
    : (actual ?? 'normal');

const leerDatos = (json: string): Record<string, unknown> => {
  try {
    const d = JSON.parse(json) as unknown;
    return d && typeof d === 'object' ? (d as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

/**
 * Camila mira el ticket y lo contesta o lo deja al equipo. No escribe dos veces: si el ticket ya
 * tiene su marca (`datos.camila`), no está abierto o el equipo ya contestó, no hace nada. No manda
 * correo: lo decide quien llama (en el ticket nuevo va dentro de la confirmación; en los atrasados,
 * como «Nueva respuesta»).
 */
export async function camilaAtiendeTicket(
  env: Env,
  db: D1Database,
  ticketId: string,
): Promise<Atencion> {
  const t = await db
    .prepare(
      `SELECT id, codigo, tipo, estado, nombre, correo, ciudad, pais, idioma, asunto, datos_json,
              usuario_id, pedido_id, operacion_id, prioridad
         FROM tickets WHERE id = ?`,
    )
    .bind(ticketId)
    .first<FilaTicketCamila>();
  // Solo pedidos de ayuda y lista de espera: la franquicia (una venta) la atiende siempre el equipo.
  if (!t || t.estado !== 'abierto' || !TIPOS_CAMILA.has(t.tipo)) return { hecho: 'nada' };
  const datos = leerDatos(t.datos_json);
  // Una única segunda lectura por reglas, sin volver a enviar texto al modelo.
  const previa = datos.camila as
    { accion?: string; motivo?: string; revisada?: boolean } | undefined;
  const reintento =
    previa?.accion === 'equipo' && previa.motivo === 'no_segura' && !previa.revisada;
  if (datos.camila && !reintento) return { hecho: 'nada' };
  const { results: mensajes } = await db
    .prepare(
      'SELECT autor, texto FROM ticket_mensajes WHERE ticket_id = ? ORDER BY creado_en, rowid',
    )
    .bind(t.id)
    .all<{ autor: string; texto: string }>();
  if (!mensajes.length || mensajes.some((m) => m.autor === 'equipo')) return { hecho: 'nada' };
  const texto = mensajes.map((m) => m.texto).join('\n');
  // C-CAMILA-SOPORTE-SIN-PERMISO: pidió que no se usen sus datos con IA, en este caso o antes. Lo atiende el
  // equipo, y la marca queda en su cuenta (o en su correo, si escribió sin sesión) para todos los canales.
  const pide = await atenderPedidoSinIa(
    env,
    db,
    { usuarioId: t.usuario_id, correo: t.correo, nombre: t.nombre, idioma: t.idioma },
    `${t.asunto}\n${texto}`,
  );
  const atiendenPersonas = pide || (await cuentaSoloPersonas(db, t.usuario_id, t.correo));

  // Quién es: lo que dice su cuenta (o la del mismo correo), o lo que eligió en el formulario.
  const papel =
    (typeof datos.papel === 'string' ? datos.papel : null) ??
    (
      await db
        .prepare(
          `SELECT rol FROM usuarios WHERE id = ?1 OR (?1 IS NULL AND correo = ?2 COLLATE NOCASE)
            ORDER BY (id = ?1) DESC LIMIT 1`,
        )
        .bind(t.usuario_id, t.correo)
        .first<{ rol: string }>()
    )?.rol ??
    null;
  const pistas: Pistas = {
    tipo: t.tipo,
    papel,
    soy: typeof datos.soy === 'string' ? datos.soy : null,
    pais: t.pais || null,
    conPedido: Boolean(t.pedido_id || t.operacion_id),
  };
  // Los mensajes de la lista de espera los escribe el sistema en español: manda el idioma del ticket.
  const idioma: IdiomaCamila = t.tipo.startsWith('espera_')
    ? t.idioma === 'en'
      ? 'en'
      : 'es'
    : ({ es: 'es', en: 'en', zh: 'en' } as const)[
        idiomaDelMensaje(texto) ?? (t.idioma === 'en' ? 'en' : 'es')
      ];
  const celular: Celular =
    celularDelTexto(texto) ??
    (datos.celular === 'android' || datos.celular === 'iphone' ? datos.celular : null);

  let decision: ReturnType<typeof decidirPorReglas> = atiendenPersonas
    ? { accion: 'equipo', motivo: 'solo_personas', prioridad: 'alta' }
    : decidirPorReglas(texto, pistas);
  const aprendida =
    (!decision ||
      (decision.accion === 'responder' &&
        (decision.tema === 'trabajar' || decision.tema === 'usar_app'))) &&
    t.tipo === 'soporte' &&
    !pistas.conPedido &&
    t.usuario_id
      ? await resolver(
          db,
          texto,
          idioma,
          await db
            .prepare('SELECT rol FROM usuarios WHERE id=?')
            .bind(t.usuario_id)
            .first<string>('rol'),
          t.usuario_id,
        )
      : null;
  // C-CAMILA-CIUDAD-COMPROBADA: no se manda a conectarse a quien no tiene nada que conectar en su ciudad.
  const sinBarra =
    aprendida?.ruta === GUIA_CONECTARSE
      ? await sinBarraDeConectarse(db, t.usuario_id, idioma)
      : null;
  const guia = sinBarra ? null : aprendida;
  if (aprendida) decision = { accion: 'responder', tema: 'usar_app', quien: null, por: 'reglas' };
  // No está segura: el modelo barato elige la categoría, solo en un caso abierto en la web por alguien con
  // cuenta, sin pedir permiso (C-CAMILA-SOPORTE-SIN-PERMISO). Un caso abierto desde una app (o sin saber de
  // dónde) nunca va al modelo: ahí mandan las tiendas. Y solo con el
  // mensaje que lo abrió: de los siguientes no se guarda por dónde entraron (pudo ser una app sin permiso);
  // con más de uno lo ve el equipo.
  if (
    !decision &&
    !reintento &&
    mensajes.length === 1 &&
    (t.tipo === 'queja' || t.tipo === 'soporte') &&
    t.usuario_id &&
    datos.desde === 'web'
  ) {
    const cat = await categoriaDelModelo(env, db, texto);
    if (cat) decision = { accion: 'responder', tema: cat, quien: quienDeTema(cat), por: 'modelo' };
  }
  decision ??= { accion: 'equipo', motivo: 'no_segura', prioridad: 'alta' };

  const ahora = new Date().toISOString();
  if (decision.accion === 'equipo') {
    if (reintento) {
      await db
        .prepare(
          `UPDATE tickets SET datos_json = json_set(datos_json, '$.camila.revisada', 1)
        WHERE id = ? AND estado = 'abierto' AND asignado_a IS NULL AND datos_json = ?`,
        )
        .bind(t.id, t.datos_json)
        .run();
      return { hecho: 'nada' };
    }
    const marca = { accion: 'equipo', motivo: decision.motivo, en: ahora };
    // Condicionado a que nadie la haya marcado antes (dos vueltas a la vez no escriben dos veces).
    const cambio = await db
      .prepare(
        `UPDATE tickets SET prioridad = ?, actualizado_en = datetime('now'),
                datos_json = json_set(CASE WHEN json_valid(datos_json) THEN datos_json ELSE '{}' END, '$.camila', json(?))
          WHERE id = ? AND estado = 'abierto' AND asignado_a IS NULL AND datos_json IS ?
            AND prioridad IS ? AND (SELECT count(*) FROM ticket_mensajes WHERE ticket_id = tickets.id) = ?`,
      )
      .bind(
        masAlta(t.prioridad, decision.prioridad),
        JSON.stringify(marca),
        t.id,
        t.datos_json,
        t.prioridad,
        mensajes.length,
      )
      .run();
    if (!cambio.meta.changes) return { hecho: 'nada' };
    return { hecho: 'equipo', motivo: decision.motivo, prioridad: decision.prioridad, idioma };
  }

  const respuesta = aprendida
    ? conFirma(
        (idioma === 'es' ? '¡Hola!' : 'Hi!') + '\n\n' + (sinBarra ?? aprendida.texto),
        idioma,
      )
    : textoDeCamila(decision, t, idioma, celular);
  const mensajeId = nuevoId();
  const marca = {
    accion: 'respondio',
    tema: guia?.ruta ?? decision.tema,
    aprendida: guia ? 'aprendida:' + guia.ruta : undefined,
    quien: decision.quien,
    por: decision.por,
    mensajeId,
    en: ahora,
  };
  // Un comercio que quiere vender es un cliente que paga: además de la respuesta, el equipo lo llama.
  const prioridad =
    decision.tema === 'comercio' ? masAlta(t.prioridad, 'alta') : (t.prioridad ?? 'normal');
  const r = await db.batch([
    db
      .prepare(
        `UPDATE tickets SET estado = ?, prioridad = ?, actualizado_en = datetime('now'),
                datos_json = json_set(CASE WHEN json_valid(datos_json) THEN datos_json ELSE '{}' END, '$.camila', json(?))
          WHERE id = ? AND estado = 'abierto'
            AND asignado_a IS NULL AND datos_json IS ? AND prioridad IS ?
            AND (SELECT count(*) FROM ticket_mensajes WHERE ticket_id = tickets.id) = ?`,
      )
      // El comercio queda ABIERTO: Camila ya le dio los pasos, y el equipo lo llama.
      .bind(
        decision.tema === 'comercio' ? 'abierto' : 'respondido',
        prioridad,
        JSON.stringify(marca),
        t.id,
        t.datos_json,
        t.prioridad,
        mensajes.length,
      ),
    db
      .prepare(
        `INSERT INTO ticket_mensajes (id, ticket_id, autor, texto)
         SELECT ?, ?, 'equipo', ? WHERE json_extract(
           (SELECT datos_json FROM tickets WHERE id = ?), '$.camila.mensajeId') = ?`,
      )
      .bind(mensajeId, t.id, respuesta, t.id, mensajeId),
  ]);
  if (!r[1]?.meta.changes) return { hecho: 'nada' };
  const sinSaludo = respuesta.slice(respuesta.indexOf('\n\n') + 2);
  return {
    hecho: 'respondio',
    texto: respuesta,
    sinSaludo,
    tema: guia?.ruta ?? decision.tema,
    mensajeId,
    idioma,
  };
}

/** Tickets atrasados que se revisan por vuelta del reloj (cada uno, 2 escrituras y como mucho un correo). */
export const LOTE_TICKETS_CAMILA = 20;
export const PRESUPUESTO_TICKETS_CAMILA = LOTE_TICKETS_CAMILA * 3;
/** Solo los de los últimos 30 días: lo viejo no se contesta de golpe. */
export const DIAS_ATRASADOS = 30;

/**
 * La vuelta del reloj: los tickets abiertos sin la marca de Camila (los que llegaron cuando no corría,
 * o los de antes de este cambio). `responder` manda el correo de la respuesta (lo pone tickets.ts).
 */
export async function atenderTicketsAtrasados(
  env: Env,
  db: D1Database,
  avisar: (ticketId: string, a: Extract<Atencion, { hecho: 'respondio' }>) => Promise<void>,
) {
  const { results } = await db
    .prepare(
      `SELECT id FROM tickets
        WHERE estado = 'abierto' AND creado_en >= datetime('now', ?)
          AND tipo IN ('queja', 'soporte', 'espera_comensal', 'espera_repartidor', 'espera_restaurante')
          AND asignado_a IS NULL
          AND EXISTS (SELECT 1 FROM ticket_mensajes WHERE ticket_id = tickets.id AND autor = 'persona')
          AND NOT EXISTS (SELECT 1 FROM ticket_mensajes WHERE ticket_id = tickets.id AND autor = 'equipo')
          AND CASE WHEN json_valid(datos_json) THEN
            json_extract(datos_json, '$.camila') IS NULL OR
            (json_extract(datos_json, '$.camila.accion') = 'equipo'
             AND json_extract(datos_json, '$.camila.motivo') = 'no_segura'
             AND json_extract(datos_json, '$.camila.revisada') IS NULL)
            ELSE 1 END
        ORDER BY creado_en LIMIT ?`,
    )
    .bind(`-${DIAS_ATRASADOS} days`, LOTE_TICKETS_CAMILA)
    .all<{ id: string }>();
  let respondidos = 0;
  let alEquipo = 0;
  for (const { id } of results) {
    const a = await camilaAtiendeTicket(env, db, id).catch((error: unknown) => {
      console.error('Camila: fallo al revisar ticket', id, error);
      return { hecho: 'nada' } as const;
    });
    if (a.hecho === 'respondio') {
      respondidos++;
      // Si el correo falla, la respuesta ya está en el ticket (la persona la ve en su enlace).
      await avisar(id, a).catch((e: unknown) =>
        console.error('camila tickets: no salió el correo', id, e),
      );
    } else if (a.hecho === 'equipo') alEquipo++;
  }
  return { revisados: results.length, respondidos, alEquipo };
}
