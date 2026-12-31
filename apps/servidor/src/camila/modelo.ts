import type { Env } from '../env';

/**
 * C-CAMILA-TOPE (17 nov 2026) — todos los países. El gasto de IA de Camila tiene TOPE DIARIO EN CÓDIGO.
 *
 * - C-CAMILA-DEEPSEEK (10 dic 2026, orden de Richard): el TEXTO va a DeepSeek V4.1 Flash
 *   (`deepseek-flash`), sin razonamiento. Precios oficiales de hora pico leídos ese día en
 *   api-docs.deepseek.com (USD por millón de fichas): 0,30 de entrada y 1,20 de salida. Ningún otro
 *   modelo puede correr: la lista es cerrada (MODELOS_CAMILA) y `assertModelo` va delante de cada
 *   llamada. La captura de un reporte sale solo con el permiso vigente (C-CAPTURA-CON-PERMISO).
 * - Antes de CADA llamada se mira lo gastado hoy (tabla camila_gasto, en millonésimas de dólar). Si
 *   llegó al tope, no se llama: Camila sigue contestando sin IA (Docs y respuestas aprobadas) hasta el
 *   día siguiente, y el equipo recibe UN aviso ese día.
 * - El tope lo pone el equipo en los ajustes de Camila, pero nunca por encima de TOPE_MAXIMO_CENTAVOS.
 * - Una conversación tampoco puede hacer más de LLAMADAS_POR_MENSAJE llamadas por mensaje.
 */
export const MODELOS_CAMILA = {
  normal: { id: 'deepseek-flash', entrada: 0.3, salida: 1.2 },
  dificil: { id: 'deepseek-flash', entrada: 0.3, salida: 1.2 },
} as const;
export type NivelModelo = keyof typeof MODELOS_CAMILA;

/** 1 USD al día por defecto; el equipo lo puede subir hasta 5 USD, nunca más. */
export const TOPE_DIARIO_CENTAVOS = 100;
export const TOPE_MAXIMO_CENTAVOS = 500;
export const LLAMADAS_POR_MENSAJE = 4;

export function assertModelo(id: string) {
  if (!Object.values(MODELOS_CAMILA).some((m) => m.id === id))
    throw new Error(`Camila: el modelo ${id} no está permitido.`);
}

/** Lo que cuesta una llamada, en millonésimas de dólar (precio por millón de fichas = µ$ por ficha). */
export function costoMicro(nivel: NivelModelo, entrada: number, salida: number) {
  const m = nivel === 'dificil' ? MODELOS_CAMILA.dificil : MODELOS_CAMILA.normal;
  return Math.ceil(entrada * m.entrada + salida * m.salida);
}

export type Parte =
  | { text: string }
  // Una imagen (la captura de un reporte de fallo), en base64. Solo la lee el modelo; no se guarda aquí.
  | { inlineData: { mimeType: string; data: string } }
  | { functionCall: { name: string; args?: Record<string, unknown>; id?: string } }
  | { functionResponse: { name: string; response: Record<string, unknown>; id?: string } };
export type Turno = { role: 'user' | 'model'; parts: Parte[] };
export type Herramienta = {
  name: string;
  description: string;
  parameters?: { type: 'object'; properties: Record<string, unknown>; required?: string[] };
};
export type PedidoModelo = {
  nivel: NivelModelo;
  sistema: string;
  turnos: Turno[];
  herramientas: Herramienta[];
  /** Salida obligada en JSON con esta forma (el reporte de fallo conversado). Sin herramientas. */
  json?: Record<string, unknown>;
  /** Fichas de salida, como mucho. Sin esto, las de Camila (SALIDA_CAMILA). */
  salida?: number;
};
export type RespuestaModelo = {
  partes: Parte[];
  entrada: number;
  salida: number;
  /** Se quedó sin sitio a mitad: lo que trae puede estar incompleto. */
  cortada?: boolean;
};
export const SALIDA_CAMILA = 700;
export type LlamadaModelo = (env: Env, p: PedidoModelo) => Promise<RespuestaModelo>;

type LlamadaHerramienta = {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
};
type MensajeDs = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | Contenido[] | null;
  tool_calls?: LlamadaHerramienta[];
  tool_call_id?: string;
};

type Contenido = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };
/**
 * Los turnos de Camila en el formato de DeepSeek. Cada respuesta de herramienta va como mensaje `tool`
 * con el identificador de su llamada. La captura de un reporte llega solo si quien llama ya comprobó
 * el permiso vigente.
 */
function mensajesDeepSeek(sistema: string, turnos: Turno[]): MensajeDs[] {
  const mensajes: MensajeDs[] = [{ role: 'system', content: sistema }];
  const pendientes: string[] = [];
  let n = 0;
  for (const t of turnos) {
    const texto = t.parts
      .map((p) => ('text' in p ? p.text : ''))
      .filter(Boolean)
      .join('\n');
    if (t.role === 'model') {
      const llamadas = t.parts.flatMap((p): LlamadaHerramienta[] => {
        if (!('functionCall' in p)) return [];
        const id = p.functionCall.id ?? `llamada_${++n}`;
        pendientes.push(id);
        return [
          {
            id,
            type: 'function',
            function: {
              name: p.functionCall.name,
              arguments: JSON.stringify(p.functionCall.args ?? {}),
            },
          },
        ];
      });
      mensajes.push({
        role: 'assistant',
        content: texto || null,
        ...(llamadas.length ? { tool_calls: llamadas } : {}),
      });
      continue;
    }
    for (const p of t.parts) {
      if (!('functionResponse' in p)) continue;
      const id = p.functionResponse.id ?? pendientes[0] ?? '';
      const i = pendientes.indexOf(id);
      if (i >= 0) pendientes.splice(i, 1);
      mensajes.push({
        role: 'tool',
        tool_call_id: id,
        content: JSON.stringify(p.functionResponse.response),
      });
    }
    const imagenes = t.parts.flatMap((p): Contenido[] =>
      'inlineData' in p
        ? [
            {
              type: 'image_url',
              image_url: { url: `data:${p.inlineData.mimeType};base64,${p.inlineData.data}` },
            },
          ]
        : [],
    );
    if (imagenes.length)
      mensajes.push({ role: 'user', content: [...imagenes, { type: 'text', text: texto }] });
    else if (texto) mensajes.push({ role: 'user', content: texto });
  }
  return mensajes;
}

function argumentos(crudo: string): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(crudo || '{}');
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  } catch (e) {
    console.error('camila: el modelo mandó argumentos que no son JSON', e);
    return {};
  }
}

async function llamarDeepSeek(env: Env, p: PedidoModelo): Promise<RespuestaModelo> {
  const m = p.nivel === 'dificil' ? MODELOS_CAMILA.dificil : MODELOS_CAMILA.normal;
  assertModelo(m.id);
  // El proveedor no recibe una forma de salida: se le escribe en las instrucciones y se le pide JSON.
  const sistema = p.json
    ? `${p.sistema}\n\nResponde SOLO con un objeto JSON válido con esta forma:\n${JSON.stringify(p.json)}`
    : p.sistema;
  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${env.DEEPSEEK_API_KEY ?? ''}`,
    },
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      model: m.id,
      messages: mensajesDeepSeek(sistema, p.turnos),
      tools: p.herramientas.length
        ? p.herramientas.map((h) => ({
            type: 'function',
            function: {
              name: h.name,
              description: h.description,
              parameters: h.parameters ?? { type: 'object', properties: {} },
            },
          }))
        : undefined,
      thinking: { type: 'disabled' },
      temperature: 0.3,
      max_tokens: p.salida ?? SALIDA_CAMILA,
      ...(p.json ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  if (!res.ok)
    throw new Error(`DeepSeek respondió ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const d = (await res.json()) as {
    choices?: {
      finish_reason?: string;
      message?: { content?: string | null; tool_calls?: LlamadaHerramienta[] };
    }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const msg = d.choices?.[0]?.message;
  const partes: Parte[] = msg?.content ? [{ text: msg.content }] : [];
  for (const l of msg?.tool_calls ?? [])
    partes.push({
      functionCall: { name: l.function.name, args: argumentos(l.function.arguments), id: l.id },
    });
  return {
    partes,
    entrada: d.usage?.prompt_tokens ?? 0,
    salida: d.usage?.completion_tokens ?? 0,
    ...(d.choices?.[0]?.finish_reason === 'length' ? { cortada: true } : {}),
  };
}

let llamada: LlamadaModelo = llamarDeepSeek;
/** Pruebas: un modelo de mentira (null vuelve al de verdad). Nunca se le pega al proveedor en una prueba. */
export function usarModeloCamila(f: LlamadaModelo | null) {
  llamada = f ?? llamarDeepSeek;
}

/**
 * C-DIVOOX-ONE: la misma conexión al modelo, para quien lleva su propio gasto y su propio tope
 * (Divoox One). Pasa por la misma lista cerrada de modelos y, en las pruebas, por el mismo modelo de
 * mentira de `usarModeloCamila`.
 */
export const llamarModelo: LlamadaModelo = (env, p) => {
  assertModelo(p.nivel === 'dificil' ? MODELOS_CAMILA.dificil.id : MODELOS_CAMILA.normal.id);
  return llamada(env, p);
};

export const hoy = () => new Date().toISOString().slice(0, 10);

export async function gastoDeHoy(db: D1Database) {
  const f = await db
    .prepare('SELECT microdolares, llamadas, regalos, avisado FROM camila_gasto WHERE dia = ?')
    .bind(hoy())
    .first<{ microdolares: number; llamadas: number; regalos: number; avisado: number }>();
  return {
    microdolares: Number(f?.microdolares ?? 0),
    llamadas: Number(f?.llamadas ?? 0),
    regalos: Number(f?.regalos ?? 0),
    avisado: Number(f?.avisado ?? 0) === 1,
  };
}

export const topeEnMicro = (topeCentavos: number) =>
  Math.min(Math.max(0, Math.floor(topeCentavos)), TOPE_MAXIMO_CENTAVOS) * 10_000;

/** ¿Se puede llamar a la IA ahora? Falso sin llave, apagada o con el tope del día alcanzado. */
export async function iaDisponible(
  env: Env,
  db: D1Database,
  topeCentavos: number,
  encendida: boolean,
) {
  if (!encendida || !env.DEEPSEEK_API_KEY) return { ok: false as const, motivo: 'sin_ia' as const };
  const g = await gastoDeHoy(db);
  if (g.microdolares >= topeEnMicro(topeCentavos))
    return { ok: false as const, motivo: 'tope' as const, avisado: g.avisado };
  return { ok: true as const };
}

/**
 * Una llamada al modelo, contada. Mira el tope ANTES de llamar (si se pasó entre dos llamadas del
 * mismo mensaje, también se corta) y suma lo gastado DESPUÉS, en una sola escritura.
 */
export async function preguntarAlModelo(
  env: Env,
  db: D1Database,
  topeCentavos: number,
  p: PedidoModelo,
): Promise<RespuestaModelo | null> {
  const g = await gastoDeHoy(db);
  if (g.microdolares >= topeEnMicro(topeCentavos)) return null;
  assertModelo(p.nivel === 'dificil' ? MODELOS_CAMILA.dificil.id : MODELOS_CAMILA.normal.id);
  const r = await llamada(env, p);
  const costo = costoMicro(p.nivel, r.entrada, r.salida);
  await db
    .prepare(
      `INSERT INTO camila_gasto (dia, microdolares, llamadas) VALUES (?, ?, 1)
       ON CONFLICT(dia) DO UPDATE SET microdolares = microdolares + excluded.microdolares, llamadas = llamadas + 1`,
    )
    .bind(hoy(), costo)
    .run();
  return r;
}

/** Marca que hoy ya se avisó del tope (una sola vez por día). Devuelve true si es la primera. */
export async function marcarAvisoTope(db: D1Database) {
  const r = await db
    .prepare(
      `INSERT INTO camila_gasto (dia, avisado) VALUES (?, 1)
       ON CONFLICT(dia) DO UPDATE SET avisado = 1 WHERE camila_gasto.avisado = 0`,
    )
    .bind(hoy())
    .run();
  return (r.meta.changes ?? 0) > 0;
}

/** El modelo falló (caído, modelo retirado, sin saldo): queda anotado para que el canario lo vea. */
export async function anotarErrorModelo(db: D1Database, e: unknown) {
  const texto = (e instanceof Error ? e.message : String(e)).slice(0, 300);
  await db
    .prepare(
      `INSERT INTO camila_gasto (dia, error_en, error) VALUES (?, datetime('now'), ?)
       ON CONFLICT(dia) DO UPDATE SET error_en = excluded.error_en, error = excluded.error`,
    )
    .bind(hoy(), texto)
    .run();
}

/** Topes del día que no son de IA: fichas anónimas nuevas y correos de «caso nuevo» al equipo. */
export const TOPE_ANONIMOS_DIA = 1500;
export const TOPE_CORREOS_CASO_DIA = 40;
export const MENSAJES_POR_ANONIMO = 40;
/** Códigos de «unir el chat» que se mandan a una misma dirección en un día, como mucho. */
export const CODIGOS_POR_CORREO_DIA = 3;
/** Mensajes de una misma persona que se contestan con IA en un día; después, sin IA. */
export const MENSAJES_IA_POR_PERSONA_DIA = 50;
/**
 * C-CAMILA-VISITANTE (18 nov 2026): el chat de la web sin cuenta también se contesta con IA, porque
 * es la puerta de entrada de todo visitante. Sus frenos, para que nadie se gaste el tope del día:
 * - cada visitante, como mucho estos mensajes con IA al día (después, sin IA);
 * - los visitantes solo usan IA mientras lo gastado hoy no pase de esta parte del tope: el resto queda
 *   reservado para los conductores y clientes con cuenta;
 * - su mensaje se recorta a este largo, y hay un máximo de mensajes por minuto.
 */
export const MENSAJES_IA_POR_ANONIMO_DIA = 20;
export const PARTE_DEL_TOPE_PARA_ANONIMOS = 0.6;
export const LARGO_MENSAJE_ANONIMO = 600;
export const MENSAJES_POR_MINUTO_ANONIMO = 8;

/** Capturas de reportes de fallo que se guardan en un día, como mucho (el almacén no se llena). */
export const TOPE_CAPTURAS_DIA = 300;

const SQL_CONTADOR = {
  anonimos: `INSERT INTO camila_gasto (dia, anonimos) VALUES (?1, 1)
     ON CONFLICT(dia) DO UPDATE SET anonimos = anonimos + 1 WHERE camila_gasto.anonimos < ?2`,
  casos: `INSERT INTO camila_gasto (dia, casos) VALUES (?1, 1)
     ON CONFLICT(dia) DO UPDATE SET casos = casos + 1 WHERE camila_gasto.casos < ?2`,
  capturas: `INSERT INTO camila_gasto (dia, capturas) VALUES (?1, 1)
     ON CONFLICT(dia) DO UPDATE SET capturas = capturas + 1 WHERE camila_gasto.capturas < ?2`,
  resumen_fallos: `INSERT INTO camila_gasto (dia, resumen_fallos) VALUES (?1, 1)
     ON CONFLICT(dia) DO UPDATE SET resumen_fallos = resumen_fallos + 1 WHERE camila_gasto.resumen_fallos < ?2`,
} as const;

/** Suma uno al contador del día si todavía no llegó a su tope. Falso = tope alcanzado. */
export async function contarDelDia(db: D1Database, cual: keyof typeof SQL_CONTADOR, tope: number) {
  const sql = new Map(Object.entries(SQL_CONTADOR)).get(cual) ?? SQL_CONTADOR.casos;
  const r = await db.prepare(sql).bind(hoy(), tope).run();
  return (r.meta.changes ?? 0) > 0;
}
