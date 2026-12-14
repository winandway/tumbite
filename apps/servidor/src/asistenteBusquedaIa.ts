import type { Env } from './env';
import { costoMicro, hoy } from './camila/modelo';
import { ONE_TOPE_MICRO, anotarErrorOne, preguntarOne } from './one/gasto';
import {
  type Accion,
  type Decision,
  MARCAS,
  type Medida,
  nombreServicio,
} from './asistenteBusqueda';

/**
 * C-ASISTENTE-BUSQUEDA · la redacción con IA (14 dic 2026, orden de Richard por Gerencia).
 *
 * - El modelo es el mismo de Camila y Divoox One (modelo de texto barato, lista cerrada en
 *   `camila/modelo.ts`): ningún modelo caro puede correr.
 * - El gasto cuenta DENTRO del tope de Divoox One (5 USD por día, `preguntarOne`, tabla one_gasto) y,
 *   además, el asistente tiene su propio tope (`ASISTENTE_TOPE_MICRO`, tabla asistente_busqueda_gasto)
 *   para que nunca se coma el de Divoox One. El canario lo vigila (pieza «asistenteBusqueda»).
 * - El modelo NUNCA pone números: escribe con marcas ({precio}, {minutos}…) que llena el servidor, y
 *   solo puede elegir entre las acciones que el servidor permitió. Un texto con cifras, con el nombre
 *   del proveedor, con «asistente virtual» o sin forma se descarta y queda el mensaje fijo.
 * - Si falla o se acaba el tope, queda el mensaje fijo: el pasajero nunca se queda sin aviso.
 */

/** Tope propio del asistente: 1 USD por día (dentro de los 5 USD de Divoox One). */
export const ASISTENTE_TOPE_CENTAVOS_DIA = 100;
export const ASISTENTE_TOPE_MICRO = ASISTENTE_TOPE_CENTAVOS_DIA * 10_000;
/** El mensaje del asistente, como mucho (con los datos ya puestos, el texto queda corto). */
export const MENSAJE_MAX = 260;

/** Lo que nunca puede decir (reglas de la casa: C-CAMILA-SIN-AVISO y C-SIN-MARCA-PROVEEDOR). */
const PROHIBIDO =
  /deepseek|openai|chatgpt|gemini|google|anthropic|claude|\bia\b|\bai\b|inteligencia artificial|artificial intelligence|asistente virtual|virtual assistant|\bbot\b|robot|modelo de lenguaje|language model/i;

export type Redaccion = { mensaje: string; acciones: Accion[] };

/**
 * Revisa lo que dijo el modelo. Devuelve null si no sirve (y entonces queda el mensaje fijo).
 * El texto vuelve CON sus marcas: el servidor las llena después.
 */
export function revisarRedaccion(crudo: string, permitidas: Accion[]): Redaccion | null {
  let d: { mensaje?: unknown; acciones?: unknown };
  try {
    d = JSON.parse(crudo) as typeof d;
  } catch {
    return null;
  }
  if (typeof d.mensaje !== 'string') return null;
  const mensaje = d.mensaje.replace(/\s+/g, ' ').trim();
  if (mensaje.length < 10 || mensaje.length > MENSAJE_MAX) return null;
  // Ningún número sale del modelo: precio, minutos y distancias los pone el servidor.
  if (/\d/.test(mensaje)) return null;
  if (PROHIBIDO.test(mensaje)) return null;
  // Solo marcas conocidas.
  const marcas = [...mensaje.matchAll(/\{([^}]*)\}/g)].map((x) => x[1] ?? '');
  if (marcas.some((x) => !(MARCAS as readonly string[]).includes(x))) return null;
  if (/[{}]/.test(mensaje.replace(/\{[^}]*\}/g, ''))) return null;
  const pedidas = Array.isArray(d.acciones) ? d.acciones.map(String) : [];
  const acciones = permitidas.filter((a) => pedidas.includes(a));
  // Si ofrece algo, «seguir esperando» siempre está: ningún cambio sin el toque del pasajero.
  if (
    acciones.length &&
    permitidas.includes('seguir_esperando') &&
    !acciones.includes('seguir_esperando')
  )
    acciones.push('seguir_esperando');
  // Un precio en el texto sin su botón, no.
  if (/\{precio\}|\{minutos\}/.test(mensaje) && !acciones.includes('cambiar_servicio')) return null;
  if (/\{precioSubido\}/.test(mensaje) && !acciones.includes('subir_tarifa')) return null;
  return { mensaje, acciones };
}

function sistema(idioma: 'es' | 'en'): string {
  return idioma === 'es'
    ? `Eres Camila, del equipo de soporte de Divoox (una app de viajes en moto y en carro). Un pasajero está en la pantalla «buscando conductor». Escríbele UN mensaje corto (una o dos frases, máximo 220 caracteres), amable y claro, en español neutro con «tú», que le diga qué está pasando con su búsqueda y, si hay opciones, cuál le conviene.
Reglas:
- Nunca escribas números ni cifras. Para el precio, la llegada y los servicios usa SOLO estas marcas, tal cual: {servicio} (el servicio pedido en plural), {uno} (en singular), {unOtro} (el otro servicio con su artículo), {otro} (el otro servicio), {precio} (precio del otro servicio), {minutos} (minutos que tarda en llegar), {precioSubido} (precio con la tarifa subida).
- Solo puedes sugerir las acciones de la lista «permitidas». No inventes otras ni prometas nada fuera de ellas.
- No digas que eres una inteligencia artificial, un asistente virtual ni un bot, ni nombres ninguna empresa de tecnología.
- No culpes al conductor ni al pasajero. No uses emojis.
Responde en JSON: {"mensaje": "...", "acciones": ["..."]}.`
    : `You are Camila, from the Divoox support team (a ride app with motorcycles and cars). A rider is on the “looking for a driver” screen. Write ONE short message (one or two sentences, 220 characters max), friendly and clear, that tells them what is happening with their search and, if there are options, which one suits them.
Rules:
- Never write numbers or digits. For the price, the arrival time and the services use ONLY these placeholders, exactly: {servicio} (the requested service, plural), {uno} (singular), {unOtro} (the other service with its article), {otro} (the other service), {precio} (price of the other service), {minutos} (minutes to arrive), {precioSubido} (price with the raised fare).
- Only suggest actions from the “allowed” list. Don’t invent others or promise anything outside them.
- Don’t say you are an artificial intelligence, a virtual assistant or a bot, and don’t name any tech company.
- Don’t blame the driver or the rider. No emojis.
Reply in JSON: {"mensaje": "...", "acciones": ["..."]}.`;
}

/** Los hechos que ve el modelo (sin datos de personas: ni nombres, ni direcciones, ni ids). */
export function hechos(m: Medida, d: Decision, idioma: 'es' | 'en') {
  return {
    servicioPedido: nombreServicio(m.servicio, idioma),
    segundosBuscando: m.segundos,
    horaLocal: m.hora,
    motivo: d.motivo,
    conectadosDelServicio: m.conectados,
    libresDelServicio: m.libres,
    rechazaron: m.rechazaron,
    noRespondieron: m.ignoraron,
    otroServicioCerca: m.otro ? nombreServicio(m.otro.servicio, idioma) : null,
    permitidas: d.acciones,
    significado: {
      cambiar_servicio: 'pedir el otro servicio ahora (precio {precio}, llega en {minutos} min)',
      subir_tarifa: 'subir un poco la tarifa de este viaje a {precioSubido}',
      avisame: 'cancelar sin costo y avisarle cuando haya un conductor cerca',
      seguir_esperando: 'seguir esperando este viaje',
    },
  };
}

export async function gastoAsistenteHoy(db: D1Database) {
  const f = await db
    .prepare(
      "SELECT microdolares, llamadas, (error_en > datetime('now', '-1 hour')) AS fallo FROM asistente_busqueda_gasto WHERE dia = ?",
    )
    .bind(hoy())
    .first<{ microdolares: number; llamadas: number; fallo: number | null }>();
  return {
    microdolares: Number(f?.microdolares ?? 0),
    llamadas: Number(f?.llamadas ?? 0),
    fallo: Number(f?.fallo ?? 0) === 1,
  };
}

async function anotarError(db: D1Database, e: unknown) {
  const texto = (e instanceof Error ? e.message : String(e)).slice(0, 300);
  console.error('asistente de búsqueda: el modelo falló', texto);
  await db
    .prepare(
      `INSERT INTO asistente_busqueda_gasto (dia, error_en, error) VALUES (?, datetime('now'), ?)
       ON CONFLICT(dia) DO UPDATE SET error_en = excluded.error_en, error = excluded.error`,
    )
    .bind(hoy(), texto)
    .run();
}

/**
 * Le pide el mensaje al modelo. Null si no hay IA, si se llegó a un tope o si lo que dijo no sirve:
 * entonces queda el mensaje fijo.
 */
export async function redactarConIa(
  env: Env,
  db: D1Database,
  m: Medida,
  d: Decision,
  idioma: 'es' | 'en',
): Promise<Redaccion | null> {
  if (!env.DEEPSEEK_API_KEY) return null;
  const propio = await gastoAsistenteHoy(db);
  if (propio.microdolares >= ASISTENTE_TOPE_MICRO) return null;
  let r;
  try {
    r = await preguntarOne(env, db, {
      nivel: 'normal',
      sistema: sistema(idioma),
      turnos: [{ role: 'user', parts: [{ text: JSON.stringify(hechos(m, d, idioma)) }] }],
      herramientas: [],
      json: { mensaje: 'texto con marcas', acciones: ['acción permitida'] },
    });
  } catch (e) {
    await anotarError(db, e);
    await anotarErrorOne(db, e).catch(() => {});
    return null;
  }
  // Tope de Divoox One alcanzado: queda el mensaje fijo.
  if (!r) return null;
  const costo = costoMicro('normal', r.entrada, r.salida);
  await db
    .prepare(
      `INSERT INTO asistente_busqueda_gasto (dia, microdolares, llamadas) VALUES (?, ?, 1)
       ON CONFLICT(dia) DO UPDATE SET microdolares = microdolares + excluded.microdolares,
         llamadas = llamadas + 1`,
    )
    .bind(hoy(), costo)
    .run();
  const texto = r.partes.map((p) => ('text' in p ? p.text : '')).join('');
  return revisarRedaccion(texto, d.acciones);
}

/**
 * Pieza «asistenteBusqueda» del canario: «tope» si hoy llegó a su tope (sigue con mensajes fijos: no
 * es un fallo), «atrasado» si el modelo falló en la última hora, «error» si el gasto pasó el tope en
 * más de un 10 % o si el de Divoox One lo pasó (no debe pasar nunca), «ok» en lo demás.
 */
export async function saludAsistenteBusqueda(
  db: D1Database,
): Promise<'ok' | 'tope' | 'atrasado' | 'error'> {
  const g = await gastoAsistenteHoy(db);
  if (g.microdolares > ASISTENTE_TOPE_MICRO * 1.1 + 10_000) return 'error';
  const one = await db
    .prepare('SELECT microdolares FROM one_gasto WHERE dia = ?')
    .bind(hoy())
    .first<{ microdolares: number }>();
  if (Number(one?.microdolares ?? 0) > ONE_TOPE_MICRO * 1.1 + 10_000) return 'error';
  if (g.fallo) return 'atrasado';
  if (g.microdolares >= ASISTENTE_TOPE_MICRO) return 'tope';
  return 'ok';
}
