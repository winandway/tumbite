import {
  ONE_SERVICIOS,
  ONE_TEXTO_MAX,
  type OneCampo,
  type OnePendiente,
  type OnePunto,
  type OneRespuesta,
  type OneServicio,
} from '@tumbite/compartido';
import type { Env } from '../env';
import type { Herramienta, Parte, Turno } from '../camila/modelo';
import { anotarErrorOne, contarIntentoSinToque, marcarTopeOne, preguntarOne } from './gasto';
import { ONE_LLAMADAS_POR_MENSAJE } from './gasto';
import {
  type LugarResuelto,
  type Subpedido,
  type Ubicacion,
  lugaresGuardadosDe,
  puntoDeOpcion,
  resolverLugar,
} from './lugares';

/**
 * C-DIVOOX-ONE (13 dic 2026) — todos los países. El recepcionista: UN solo asistente con tres
 * herramientas, y ninguna crea un viaje.
 * - cotizar_viaje: prepara la tarjeta con la cotización del servidor (la MISMA de la app). El modelo
 *   nunca recibe ni escribe montos: el precio solo viaja del servidor a la tarjeta.
 * - pedir_viaje: SIEMPRE se niega (C-DIVOOX-ONE-TOQUE). El viaje nace solo con el toque de la persona
 *   en «Confirmar viaje», por su propia ruta; el intento queda contado.
 * - estado_en_curso: lee el viaje en curso, sin mover nada.
 * Habla corto y al grano (regla de Richard). Nunca se presenta como «asistente virtual»
 * (C-CAMILA-SIN-AVISO); si le preguntan si es una persona, dice la verdad.
 */
export type Idioma = 'es' | 'en';
export type Contexto = {
  env: Env;
  db: D1Database;
  sub: Subpedido;
  usuarioId: string;
  nombre: string;
  zonaId: string | null;
  ubicacion: Ubicacion;
  idioma: Idioma;
};
export type Resultado = OneRespuesta & {
  resultado: 'tarjeta' | 'duda' | 'falta' | 'respuesta' | 'error' | 'tope' | 'no_encontrado';
  propuestaId?: string;
};

const T = {
  es: {
    listo: 'Listo. Este es tu viaje:',
    cual: (c: OneCampo) => (c === 'origen' ? '¿Desde cuál?' : '¿A cuál?'),
    falta: (l: string) => `Aún no tengo tu ${l}. Guárdala una vez y la recuerdo.`,
    casa: 'casa',
    trabajo: 'dirección del trabajo',
    sinUbicacion: 'No veo tu ubicación. Actívala o dime desde dónde sales.',
    noEncontrado: (x: string) => `No encontré «${x}». Dímelo de otra forma o con una referencia.`,
    tope: 'Divoox One vuelve mañana. Pide tu viaje a mano: es igual de rápido.',
    error: 'Se me cortó la conexión. Inténtalo otra vez o pide a mano.',
    vehiculo: '¿Moto o carro?',
    noPuedo:
      'El viaje lo pide la persona con el botón «Confirmar viaje» de la tarjeta. Tú no puedes pedirlo: dile que lo toque.',
  },
  en: {
    listo: 'Done. Here is your ride:',
    cual: (c: OneCampo) => (c === 'origen' ? 'Which pickup?' : 'Which one?'),
    falta: (l: string) => `I don't have your ${l} yet. Save it once and I'll remember it.`,
    casa: 'home address',
    trabajo: 'work address',
    sinUbicacion: "I can't see your location. Turn it on or tell me where you are.",
    noEncontrado: (x: string) => `I couldn't find "${x}". Try another way or add a landmark.`,
    tope: 'Divoox One is back tomorrow. Request your ride by hand: it is just as fast.',
    error: 'The connection dropped. Try again or request by hand.',
    vehiculo: 'Motorcycle or car?',
    noPuedo:
      'The person requests the ride by tapping "Confirm ride" on the card. You cannot request it: tell them to tap it.',
  },
} as const;

function sistema(idioma: Idioma, nombre: string) {
  if (idioma === 'en')
    return `You are Camila, from Divoox. In Divoox One you request motorcycle or car rides for ${nombre || 'the customer'}. You are a woman: speak about yourself in the feminine where the language marks it.
Speak short and to the point: one or two sentences.
When they ask for a ride, call cotizar_viaje with the vehicle and the places exactly as they said them ("home", "work", "downtown", an address). If they don't say where from, the origin is "here". If they don't say the vehicle, ask: motorcycle or car?
Never say prices or amounts: the card shows them. You never request the ride: the person taps "Confirm ride".
If they ask how their ride is going, call estado_en_curso.
You only handle rides. For food or anything else, say that here you request rides and the rest is in the app.
Do not introduce yourself as a virtual assistant or a bot. If they ask whether you are a person or a machine, tell the truth: you are Divoox's automatic assistant.`;
  return `Eres Camila, de Divoox. En Divoox One pides viajes en moto o en carro por ${nombre || 'la persona'}. Eres mujer: habla de ti en femenino («lista», «encantada»).
Hablas corto y al grano: una o dos frases.
Si pide un viaje, llama a cotizar_viaje con el vehículo y los lugares tal como los dijo («casa», «trabajo», «el centro», una dirección). Si no dice de dónde sale, el origen es «aquí». Si no dice el vehículo, pregunta: ¿moto o carro? Mototaxi es moto; taxi o carrito es carro.
Nunca digas precios ni montos: la tarjeta los muestra. Tú nunca pides el viaje: la persona toca «Confirmar viaje».
Si pregunta cómo va su viaje, llama a estado_en_curso.
Solo atiendes viajes. Para comida u otra cosa, di que aquí pides viajes y que lo demás está en la app.
No te presentes como asistente virtual ni como bot. Si te preguntan si eres una persona o una máquina, di la verdad: eres la asistente automática de Divoox.`;
}

export const HERRAMIENTAS_ONE: Herramienta[] = [
  {
    name: 'cotizar_viaje',
    description:
      'Prepara la tarjeta del viaje con el precio del servidor. Los lugares van con las palabras de la persona.',
    parameters: {
      type: 'object',
      properties: {
        vehiculo: { type: 'string', enum: [...ONE_SERVICIOS] },
        origen: { type: 'string', description: 'De dónde sale. «aquí» si no lo dijo.' },
        destino: { type: 'string', description: 'A dónde va.' },
      },
      required: ['vehiculo', 'destino'],
    },
  },
  {
    name: 'pedir_viaje',
    description: 'Pedir el viaje. Solo lo puede hacer la persona con el botón de la tarjeta.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'estado_en_curso',
    description: 'Cómo va el viaje en curso de la persona (solo lectura).',
    parameters: { type: 'object', properties: {} },
  },
];

const texto = (x: unknown, max = 120) => (typeof x === 'string' ? x.trim().slice(0, max) : '');

/** El viaje en curso de la persona, solo lectura (no mueve el reparto ni escribe nada). */
export async function viajeEnCursoDe(db: D1Database, usuarioId: string) {
  return db
    .prepare(
      `SELECT o.id, v.estado, u.nombre AS conductor
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         LEFT JOIN usuarios u ON u.id = o.conductor_id
        WHERE o.cliente_id = ? AND o.tipo_operacion = 'viaje_pasajero'
          AND v.estado IN ('pago_pendiente', 'buscando', 'asignado', 'conductor_llego', 'en_curso')
        ORDER BY o.creado_en DESC LIMIT 1`,
    )
    .bind(usuarioId)
    .first<{ id: string; estado: string; conductor: string | null }>();
}

const nombreCorto = (n: string | null) => (n ?? '').trim().split(/\s+/)[0] ?? '';

/** Prepara la tarjeta: resuelve los dos lugares y cotiza por la ruta de siempre. */
export async function prepararViaje(
  ctx: Contexto,
  pedido: OnePendiente,
  elegido?: { campo: OneCampo; punto: OnePunto },
): Promise<Resultado> {
  const t = T[ctx.idioma];
  const guardados = await lugaresGuardadosDe(ctx.db, ctx.usuarioId);
  const lugar = async (campo: OneCampo): Promise<LugarResuelto> =>
    elegido?.campo === campo
      ? { tipo: 'punto', punto: elegido.punto }
      : resolverLugar(
          ctx.sub,
          guardados,
          campo === 'origen' ? pedido.origen : pedido.destino,
          ctx.ubicacion,
          ctx.idioma,
        );
  const origen = await lugar('origen');
  const destino = origen.tipo === 'punto' ? await lugar('destino') : null;
  for (const [campo, l] of [
    ['origen', origen],
    ['destino', destino],
  ] as const) {
    if (!l || l.tipo === 'punto') continue;
    if (l.tipo === 'duda')
      return {
        resultado: 'duda',
        texto: t.cual(campo),
        botones: { campo, opciones: l.opciones, pendiente: pedido },
      };
    if (l.tipo === 'falta') return { resultado: 'falta', texto: t.falta(t[l.cual]), falta: l.cual };
    if (l.tipo === 'sin_ubicacion') return { resultado: 'no_encontrado', texto: t.sinUbicacion };
    return { resultado: 'no_encontrado', texto: t.noEncontrado(l.texto) };
  }
  if (origen.tipo !== 'punto' || destino?.tipo !== 'punto')
    return { resultado: 'error', texto: t.error };
  const r = await ctx.sub('POST', '/datos/viajes/cotizar', {
    servicio: pedido.servicio,
    categoria: 'estandar',
    origen: { lat: origen.punto.lat, lng: origen.punto.lng, direccion: origen.punto.direccion },
    destino: { lat: destino.punto.lat, lng: destino.punto.lng, direccion: destino.punto.direccion },
    // C-QUIEN-PAGA-VIAJES: la tarjeta muestra la tarifa de servicio en su línea, como la app.
    tarifaServicio: true,
  });
  const cot = r.datos.cotizacion as Record<string, unknown> | undefined;
  if (r.estado !== 201 || !cot || typeof cot.id !== 'string')
    return { resultado: 'error', texto: texto(r.datos.error, ONE_TEXTO_MAX) || t.error };
  const propuestaId = crypto.randomUUID();
  await ctx.db
    .prepare(
      `INSERT INTO one_propuestas (id, usuario_id, zona_id, cotizacion_id, servicio, origen_json, destino_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      propuestaId,
      ctx.usuarioId,
      ctx.zonaId,
      cot.id,
      pedido.servicio,
      JSON.stringify(origen.punto),
      JSON.stringify(destino.punto),
    )
    .run();
  // La app nunca recibe el identificador de la cotización: el viaje solo se pide por «Confirmar viaje».
  const publica = Object.fromEntries(Object.entries(cot).filter(([k]) => k !== 'id'));
  return {
    resultado: 'tarjeta',
    texto: t.listo,
    propuestaId,
    tarjeta: {
      propuestaId,
      servicio: pedido.servicio,
      origen: origen.punto,
      destino: destino.punto,
      cotizacion: publica,
    },
  };
}

/** La persona tocó un botón de duda: se sigue sin llamar al modelo. */
export async function seguirConEleccion(
  ctx: Contexto,
  campo: OneCampo,
  id: string,
  nombre: string,
  pendiente: OnePendiente,
): Promise<Resultado> {
  const punto = await puntoDeOpcion(ctx.sub, id, nombre);
  if (!punto) return { resultado: 'error', texto: T[ctx.idioma].error };
  return prepararViaje(ctx, pendiente, { campo, punto });
}

const esServicio = (x: unknown): x is OneServicio =>
  typeof x === 'string' && (ONE_SERVICIOS as readonly string[]).includes(x);

/** Un mensaje de la persona: el modelo decide la herramienta; el servidor hace el trabajo. */
export async function atender(
  ctx: Contexto,
  mensaje: string,
  historial: { rol: 'yo' | 'one'; texto: string }[],
): Promise<Resultado> {
  const t = T[ctx.idioma];
  const turnos: Turno[] = [
    ...historial.map((h) => ({
      role: h.rol === 'yo' ? ('user' as const) : ('model' as const),
      parts: [{ text: h.texto }],
    })),
    { role: 'user', parts: [{ text: mensaje }] },
  ];
  let enCurso: { id: string } | undefined;
  for (let i = 0; i < ONE_LLAMADAS_POR_MENSAJE; i++) {
    let r;
    try {
      r = await preguntarOne(ctx.env, ctx.db, {
        nivel: 'normal',
        sistema: sistema(ctx.idioma, nombreCorto(ctx.nombre)),
        turnos,
        herramientas: HERRAMIENTAS_ONE,
      });
    } catch (e) {
      await anotarErrorOne(ctx.db, e);
      return { resultado: 'error', texto: t.error };
    }
    if (!r) {
      await marcarTopeOne(ctx.db);
      return { resultado: 'tope', texto: t.tope, apagado: 'tope' };
    }
    const llamadas = r.partes.flatMap((p) => ('functionCall' in p ? [p.functionCall] : []));
    if (!llamadas.length) {
      const dicho = r.partes
        .map((p) => ('text' in p ? p.text : ''))
        .join(' ')
        .trim()
        .slice(0, ONE_TEXTO_MAX);
      return {
        resultado: 'respuesta',
        texto: dicho || t.error,
        ...(enCurso ? { viajeEnCurso: enCurso } : {}),
      };
    }
    const respuestas: Parte[] = [];
    for (const l of llamadas) {
      if (l.name === 'cotizar_viaje') {
        const a = l.args ?? {};
        if (!esServicio(a.vehiculo)) return { resultado: 'respuesta', texto: t.vehiculo };
        return prepararViaje(ctx, {
          servicio: a.vehiculo,
          origen: texto(a.origen) || 'aquí',
          destino: texto(a.destino),
        });
      }
      if (l.name === 'pedir_viaje') {
        // C-DIVOOX-ONE-TOQUE: el modelo NO pide viajes. Se niega, se cuenta y sigue la conversación.
        await contarIntentoSinToque(ctx.db);
        respuestas.push({
          functionResponse: {
            name: l.name,
            id: l.id,
            response: { hecho: false, motivo: t.noPuedo },
          },
        });
        continue;
      }
      if (l.name === 'estado_en_curso') {
        const v = await viajeEnCursoDe(ctx.db, ctx.usuarioId);
        if (v) enCurso = { id: v.id };
        respuestas.push({
          functionResponse: {
            name: l.name,
            id: l.id,
            response: v
              ? { hay: true, estado: v.estado, conductor: nombreCorto(v.conductor) }
              : { hay: false },
          },
        });
        continue;
      }
      respuestas.push({
        functionResponse: {
          name: l.name,
          id: l.id,
          response: { error: 'herramienta desconocida' },
        },
      });
    }
    turnos.push({ role: 'model', parts: llamadas.map((functionCall) => ({ functionCall })) });
    turnos.push({ role: 'user', parts: respuestas });
  }
  return { resultado: 'respuesta', texto: t.error, ...(enCurso ? { viajeEnCurso: enCurso } : {}) };
}
