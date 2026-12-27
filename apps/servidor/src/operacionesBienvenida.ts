import { rutaPanelGerente, telefonoCanonico } from '@tumbite/compartido';
import { puedeSalir } from './destinosDePruebas';
import type { Env } from './env';
import { AVISO, envioAvisoEnMeta, plantillaAviso, textoAviso } from './whatsappPlantillasAvisos';

/**
 * C-OPERACIONES-BIENVENIDA (12 dic 2026, fallo real: Fernando, Gerente de Operaciones de Valencia) —
 * todos los países. Su Gerente de Zona lo agregó con el prefijo 412 y el suyo es 422 (los siete
 * dígitos de después, iguales). La entrada por celular no lo reconocía y, por seguridad, mostraba la
 * pantalla del código sin mandar nada. Pasaron dos días y nadie se enteró.
 *
 * Desde ahora, para todos:
 *  1. Al agregarlo o cambiarle el celular le sale un WhatsApp de bienvenida con el enlace de su panel,
 *     y queda una fila con su entrega (enviado → entregado → leído, o fallido).
 *  2. Si a las 24 horas nunca entró, su Gerente de Zona lo ve en su panel («Aún no ha entrado»), con el
 *     número completo para revisarlo. Se calcula al leer: mirar no escribe nada.
 *  3. Al escribir el celular, si en esa ciudad hay una cuenta con el celular confirmado, los mismos
 *     siete dígitos finales y otro prefijo, se sugiere: «¿Quisiste decir …?». No bloquea.
 * La pantalla de entrada sigue sin decir si un número existe: eso es seguridad y no se toca.
 */

/** El paso con el que queda la fila de la bienvenida en el historial de mensajes. */
export const PASO_BIENVENIDA_OPERADOR = 'operaciones_bienvenida';
/** Horas sin entrar después de la bienvenida para avisarle a su Gerente de Zona. */
export const HORAS_SIN_ENTRAR = 24;
const CANAL = 'whatsapp_aviso';

/**
 * El origen de la fila: `operador:<id>:<marca>`. La marca (única) va porque la tabla no deja dos avisos
 * con el mismo origen para la misma cuenta, y cada alta o cambio de celular lleva su propia bienvenida.
 */
export const origenOperador = (operadorId: string) =>
  `operador:${operadorId}:${crypto.randomUUID().slice(0, 13)}`;
const operadorDeOrigen = (origen: string) => origen.split(':')[1] ?? '';

/** El texto de la bienvenida (el mismo de la plantilla), para mandarlo a mano desde WhatsApp. */
export function mensajeBienvenidaOperador(
  nombre: string,
  gerente: string,
  ciudad: string,
  idioma: 'es' | 'en',
) {
  const p = plantillaAviso(AVISO.operacionesBienvenida, idioma);
  return textoAviso(p, valores(nombre, gerente, ciudad));
}

const primero = (n: string) => n.trim().split(/\s+/)[0] ?? n;
const valores = (nombre: string, gerente: string, ciudad: string) => [
  primero(nombre),
  primero(gerente),
  ciudad,
];

export type ResultadoBienvenida =
  'enviado' | 'sin_meta' | 'apagado' | 'plantilla_no_aprobada' | 'omitido' | 'fallido';

/**
 * Le manda la bienvenida y deja SU fila (con la entrega que diga Meta después). Si no sale (WhatsApp
 * apagado o la plantilla sin aprobar), la fila queda como «fallido» con el motivo: así el Gerente ve
 * que no le llegó y puede mandarle el enlace desde su propio WhatsApp. Nunca lanza.
 */
export async function bienvenidaOperador(
  env: Env | undefined,
  db: D1Database,
  o: {
    operadorId: string;
    nombre: string;
    telefono: string;
    idioma: 'es' | 'en';
    gerente: string;
    ciudad: string;
    /** La cuenta donde se anota (la del Gerente de Zona: el Gerente de Operaciones no tiene una). */
    anotarA: string | null;
  },
): Promise<ResultadoBienvenida> {
  const def = plantillaAviso(AVISO.operacionesBienvenida, o.idioma);
  const vals = valores(o.nombre, o.gerente, o.ciudad);
  let resultado: ResultadoBienvenida;
  let wamid: string | null = null;
  try {
    if (!env?.META_WHATSAPP_TOKEN || !env.META_WHATSAPP_PHONE_ID) resultado = 'sin_meta';
    else if (env.WHATSAPP_PROVEEDOR === 'twilio' || env.WHATSAPP_ENCENDIDO !== 'si')
      resultado = 'apagado';
    else {
      const wf = await import('./whatsappFalta');
      if (!wf.plantillaUsable(await wf.estadoDePlantilla(db, def)))
        resultado = 'plantilla_no_aprobada';
      else if (!(await puedeSalir(env, 'numero', o.telefono))) resultado = 'omitido';
      else {
        const version = /^v\d+\.\d+$/.test(env.META_WHATSAPP_VERSION ?? '')
          ? env.META_WHATSAPP_VERSION!
          : 'v25.0';
        const res = await fetch(
          `${wf.baseMeta(env)}/${version}/${encodeURIComponent(env.META_WHATSAPP_PHONE_ID)}/messages`,
          {
            method: 'POST',
            headers: {
              authorization: `Bearer ${env.META_WHATSAPP_TOKEN}`,
              'content-type': 'application/json',
            },
            body: JSON.stringify(envioAvisoEnMeta(def, o.telefono, vals)),
            signal: AbortSignal.timeout(8_000),
          },
        );
        const j = (await res.json().catch(() => null)) as { messages?: { id?: string }[] } | null;
        wamid = j?.messages?.[0]?.id ?? null;
        resultado = wamid ? 'enviado' : 'fallido';
      }
    }
  } catch (e) {
    console.error('operaciones: la bienvenida por WhatsApp no salió', String(e));
    resultado = 'fallido';
  }
  // Una escritura por alta o por cambio de celular (nunca por mirar). Sin cuenta donde anotarla, no
  // queda fila; el aviso de las 24 horas cuenta entonces desde el alta.
  if (o.anotarA)
    await db
      .prepare(
        `INSERT INTO rezagados_mensajes (id, usuario_id, paso, canal, origen, estado, detalle, referencia, texto)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
        o.anotarA,
        PASO_BIENVENIDA_OPERADOR,
        CANAL,
        origenOperador(o.operadorId),
        wamid ? 'enviado' : 'fallido',
        JSON.stringify(wamid ? {} : { motivo: resultado }),
        wamid,
        textoAviso(def, vals).slice(0, 1000),
      )
      .run()
      .catch((e: unknown) =>
        console.error('operaciones: la bienvenida no quedó anotada', String(e)),
      );
  return resultado;
}

export type EstadoBienvenida = {
  /** enviado, entregado, leido o fallido (lo que dijo Meta). */
  estado: string;
  /** Por qué no salió, si no salió. */
  motivo: string | null;
  en: string;
};

/** La última bienvenida de cada Gerente de Operaciones (una lectura por Gerente de Zona). */
export async function bienvenidasDe(
  db: D1Database,
  anotarA: string | null,
  operadores: readonly string[],
): Promise<Map<string, EstadoBienvenida>> {
  const mapa = new Map<string, EstadoBienvenida>();
  if (!anotarA || !operadores.length) return mapa;
  const { results } = await db
    .prepare(
      `SELECT origen, estado, detalle, creado_en FROM rezagados_mensajes
        WHERE usuario_id = ? AND paso = ? ORDER BY creado_en DESC, rowid DESC LIMIT 200`,
    )
    .bind(anotarA, PASO_BIENVENIDA_OPERADOR)
    .all<{ origen: string; estado: string; detalle: string; creado_en: string }>();
  for (const f of results) {
    const id = operadorDeOrigen(f.origen);
    if (!operadores.includes(id) || mapa.has(id)) continue;
    let motivo: string | null;
    try {
      motivo = (JSON.parse(f.detalle || '{}') as { motivo?: string }).motivo ?? null;
    } catch {
      motivo = null;
    }
    mapa.set(id, { estado: f.estado, motivo, en: f.creado_en });
  }
  return mapa;
}

/** ¿Pasaron más de 24 horas desde la bienvenida (o desde el alta) sin que entrara nunca? */
export function sinEntrarTarde(nuncaEntro: boolean, desde: string, ahora = Date.now()): boolean {
  if (!nuncaEntro) return false;
  const t = Date.parse(`${desde.replace(' ', 'T')}${/Z|[+-]\d\d:?\d\d$/.test(desde) ? '' : 'Z'}`);
  return Number.isFinite(t) && ahora - t >= HORAS_SIN_ENTRAR * 3_600_000;
}

/**
 * «¿Quisiste decir …?»: una cuenta de esa ciudad con el celular CONFIRMADO, los mismos siete dígitos
 * finales y otro prefijo. Si lo escrito ya es el celular confirmado de alguien, no sugiere nada.
 * Devuelve el número con su «+», o null. Solo lee.
 */
export async function sugerenciaCelular(
  db: D1Database,
  zonaId: string,
  pais: string,
  escrito: string,
): Promise<string | null> {
  const llave = telefonoCanonico(escrito, pais);
  if (!llave || llave.length < 8) return null;
  const { results } = await db
    .prepare(
      `SELECT telefono_canonico AS t FROM usuarios
        WHERE zona_id = ? AND activo = 1 AND telefono_verificado_en IS NOT NULL
          AND telefono_canonico LIKE '%' || ? LIMIT 20`,
    )
    .bind(zonaId, llave.slice(-7))
    .all<{ t: string | null }>();
  const confirmados = results.map((f) => String(f.t ?? '')).filter(Boolean);
  if (confirmados.includes(llave)) return null;
  // Mismo largo: solo cambia el prefijo, no es un número de otro país.
  const otro = confirmados.find((t) => t !== llave && t.length === llave.length);
  return otro ? `+${otro}` : null;
}

/** El enlace del panel en su idioma. */
export const enlacePanelOperador = (idioma: 'es' | 'en') =>
  `https://divoox.com${rutaPanelGerente(idioma)}`;
