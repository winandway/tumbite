import type { AppDeCelular } from '@tumbite/compartido';
import {
  CANAL_OFERTAS,
  CAPACIDAD_OFERTAS_BUCLE,
  CAPACIDAD_OFERTA_PANTALLA_COMPLETA,
  TIPO_OFERTA_PANTALLA,
  type CanalAviso,
  SONIDO_OFERTAS,
  canalParaAparato,
  capacidadCanal,
  etiquetaLlamada,
  formatearMonto,
} from '@tumbite/compartido';
import type { Env } from './env';
import { notificarWeb } from './avisosWeb';
import { guardarAviso } from './avisosGuardados';
import { contarFalloAviso } from './avisosFallos';
import { puedenSalir } from './destinosDePruebas';

/** C-AVISOS-CONTADOS: cuenta el fallo en la base; si no se puede, lo dice en el registro y sigue. */
async function contar(
  db: D1Database | undefined,
  codigo: string,
  cuantos: number,
  usuarioId: string | null = null,
) {
  await contarFalloAviso(db, { codigo, cuantos, usuarioId }).catch((e: unknown) =>
    console.error('avisos: no se pudo contar el fallo', e),
  );
}

/**
 * Avisos al celular por el servicio de Expo. Cada teléfono registra su token en
 * `dispositivos`; aquí se manda a todos los teléfonos de una persona. Nunca frena el flujo
 * principal: si Expo no responde, queda en el canario y el pedido sigue.
 */
const ENDPOINT = 'https://exp.host/--/api/v2/push/send';

export let ultimoErrorAviso: { cuando: string; motivo: string } | null = null;
/**
 * C-AVISOS-DICE-LA-CAUSA (11 dic 2026): el último fallo de avisos, listo para la salud. Nunca lleva
 * la llave de un teléfono (ExponentPushToken[…]); dice el motivo y de qué lado está el problema.
 */
export function detalleAviso(e: { cuando: string; motivo: string }): {
  cuando: string;
  motivo: string;
  causa: 'credencial' | 'llave_expo' | 'limite' | 'red' | 'proveedor';
} {
  const motivo = e.motivo
    .replace(/Expo(nent)?PushToken\[[^\]]*\]/g, 'ExponentPushToken[…]')
    .replace(/"[A-Za-z0-9_:-]{40,}"/g, '"…"')
    .slice(0, 300);
  const causa = /InvalidCredentials|credential|FCM|APNs|apns|p8|server key/i.test(motivo)
    ? 'credencial'
    : /\b(401|403)\b|access token|unauthori[sz]ed|forbidden/i.test(motivo)
      ? 'llave_expo'
      : /\b429\b|rate|too many|MessageRateExceeded/i.test(motivo)
        ? 'limite'
        : /timeout|abort|fetch failed|network|ECONN/i.test(motivo)
          ? 'red'
          : 'proveedor';
  return { cuando: e.cuando, motivo, causa };
}
/** C-AVISOS-GUARDADOS: el último aviso que no se pudo guardar para la campana (va a la salud). */
export let ultimoErrorGuardarAviso: { cuando: string; motivo: string } | null = null;

type Transporte = (entrada: string, init: RequestInit) => Promise<Response>;
let transporte: Transporte = (e, i) => fetch(e, i);
/**
 * C-AVISOS-REINTENTO (14 dic 2026): Expo a veces contesta 503 (o 429, 502, 504) un segundo y al
 * siguiente acepta. Antes un 503 dejaba sin aviso a TODOS los teléfonos del envío (el 14 dic a las
 * 17 UTC, 54 de una sola cuenta). Ahora se reintenta dos veces con espera antes de darlo por perdido.
 * Lo que sigue fallando después se cuenta como siempre (C-AVISOS-CONTADOS).
 */
export const ESPERAS_REINTENTO_AVISOS_MS = [400, 1_200] as const;
let esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const REINTENTABLE = new Set([429, 500, 502, 503, 504]);
/** Solo para pruebas: nunca se le pega a Expo desde una prueba. */
export function usarTransporteAvisos(
  t: Transporte | null,
  espera: ((ms: number) => Promise<void>) | null = null,
) {
  transporte = t ?? ((e, i) => fetch(e, i));
  esperar = espera ?? (t ? () => Promise.resolve() : (ms) => new Promise((r) => setTimeout(r, ms)));
  ultimoErrorAviso = null;
}

// La respuesta puede llegar después de un cambio de cuenta o una reinscripción.
export function bajaDelRegistro(
  db: D1Database,
  token: string,
  registro?: { usuarioId: string; visto_en: string },
) {
  return db
    .prepare(
      'UPDATE dispositivos SET activo = 0 WHERE token = ? AND usuario_id = ? AND visto_en = ? AND activo = 1',
    )
    .bind(token, registro?.usuarioId ?? null, registro?.visto_en ?? null);
}

type BoletoExpo = {
  status: string;
  id?: string;
  message?: string;
  details?: { error?: string };
};

/**
 * C-AVISOS-POR-PROYECTO (13 dic 2026): Expo rechaza ENTERO (400, «PUSH_TOO_MANY_EXPERIENCE_IDS») un
 * envío con teléfonos de apps distintas (cliente, Driver, Merchant son proyectos distintos). Una
 * persona con dos apps, o un lote masivo mezclado, se quedaba sin ningún aviso. Ante ese error se
 * separan los teléfonos por proyecto con el mapa que devuelve Expo y cada grupo sale en su envío;
 * los boletos vuelven en el orden original. Cualquier otro fallo se devuelve tal cual.
 */
async function mandarAExpo(
  env: Env,
  cuerpo: { to: string }[],
): Promise<{ status: number; data: BoletoExpo[] | null; codigo: string | null }> {
  if (cuerpo.length <= EXPO_POR_PEDIDO) return enviarTandaExpo(env, cuerpo);
  // Una cuenta puede acumular más de cien registros. Conservar la posición de cada
  // boleto aunque falle una tanda para no desactivar el teléfono equivocado.
  const data: BoletoExpo[] = [];
  for (let i = 0; i < cuerpo.length; i += EXPO_POR_PEDIDO) {
    const lote = cuerpo.slice(i, i + EXPO_POR_PEDIDO);
    const r = await enviarTandaExpo(env, lote).catch(() => ({ data: null, codigo: 'red' }));
    const error = r.codigo ?? 'sin_boleto';
    for (const [k] of lote.entries()) {
      data.push(r.data?.at(k) ?? { status: 'error', message: error, details: { error } });
    }
  }
  return { status: 200, data, codigo: null };
}

/**
 * C-PRUEBAS-SOLO-AUTORIZADOS: la única salida de avisos a Expo. En el sitio de pruebas solo pasan los
 * teléfonos autorizados; los demás vuelven con el boleto «omitido» en su misma posición, que no es ni
 * un éxito ni un fallo (no se apaga el teléfono ni se reintenta).
 */
async function enviarTandaExpo(
  env: Env,
  cuerpo: { to: string }[],
): Promise<{ status: number; data: BoletoExpo[] | null; codigo: string | null }> {
  const pasan = await puedenSalir(
    env,
    'expo',
    cuerpo.map((m) => m.to),
  );
  if (!pasan.includes(false)) return pedirTandaExpo(env, cuerpo);
  const elegidos = cuerpo.filter((_m, i) => pasan.at(i));
  const r = elegidos.length
    ? await pedirTandaExpo(env, elegidos)
    : { status: 200, data: [], codigo: null };
  if (!r.data) return r;
  const boletos = r.data[Symbol.iterator]();
  return {
    ...r,
    data: pasan.map((si): BoletoExpo => (si ? boletos.next().value! : { status: 'omitido' })),
  };
}

async function pedirTandaExpo(
  env: Env,
  cuerpo: { to: string }[],
): Promise<{ status: number; data: BoletoExpo[] | null; codigo: string | null }> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json',
  };
  if (env.EXPO_ACCESS_TOKEN) headers.authorization = `Bearer ${env.EXPO_ACCESS_TOKEN}`;
  const enviar = async (lote: { to: string }[]) => {
    const pedir = () =>
      transporte(ENDPOINT, {
        method: 'POST',
        headers,
        body: JSON.stringify(lote),
        // C-LLAMADAS-CON-LIMITE: un Expo que no contesta no deja colgada la petición.
        signal: AbortSignal.timeout(10_000),
      });
    let res: Response | null = null;
    // C-AVISOS-REINTENTO: un 503 o un corte de red se reintenta; un tiempo agotado no (ya esperó 10 s).
    for (const [intento, espera] of [0, ...ESPERAS_REINTENTO_AVISOS_MS].entries()) {
      if (intento > 0) await esperar(espera);
      const ultimo = intento === ESPERAS_REINTENTO_AVISOS_MS.length;
      try {
        res = await pedir();
      } catch (e) {
        if (ultimo || (e instanceof Error && e.name === 'TimeoutError')) throw e;
        console.error('avisos: Expo no contestó, se reintenta', e);
        continue;
      }
      if (!REINTENTABLE.has(res.status) || ultimo) break;
      console.error(`avisos: Expo respondió ${res.status}, se reintenta`);
    }
    if (!res) throw new Error('avisos: sin respuesta de Expo');
    const r = (await res.json().catch(() => null)) as {
      data?: BoletoExpo[];
      errors?: { code?: string; details?: Record<string, unknown> }[];
    } | null;
    return { res, r };
  };
  // Una respuesta parcial no permite atribuir bajas a teléfonos por posición.
  const completos = (datos: BoletoExpo[] | undefined, n: number) =>
    Array.isArray(datos) &&
    datos.length === n &&
    datos.every(
      (b) =>
        (b?.status === 'ok' || b?.status === 'error') &&
        (b.id === undefined || typeof b.id === 'string') &&
        (b.message === undefined || typeof b.message === 'string') &&
        (b.details?.error === undefined || typeof b.details.error === 'string'),
    );
  const { res, r } = await enviar(cuerpo);
  if (res.ok && !completos(r?.data, cuerpo.length))
    return { status: res.status, data: null, codigo: 'respuesta_invalida' };
  const mezcla = r?.errors?.find((e) => e.code === 'PUSH_TOO_MANY_EXPERIENCE_IDS');
  const codigoDe = (status: number, errores?: { code?: string }[]) =>
    errores?.find((e) => e.code)?.code ?? `http_${status}`;
  if (res.ok || !mezcla || cuerpo.length < 2)
    return res.ok && r?.data
      ? { status: res.status, data: r.data, codigo: null }
      : { status: res.status, data: null, codigo: codigoDe(res.status, r?.errors) };
  const proyectoDe = new Map<string, string>();
  for (const [proyecto, tokens] of Object.entries(mezcla.details ?? {}))
    if (Array.isArray(tokens)) for (const t of tokens) proyectoDe.set(String(t), proyecto);
  const grupos = new Map<string, number[]>();
  cuerpo.forEach((m, i) => {
    const g = proyectoDe.get(m.to) ?? '?';
    grupos.set(g, [...(grupos.get(g) ?? []), i]);
  });
  if (grupos.size < 2)
    return { status: res.status, data: null, codigo: codigoDe(res.status, r?.errors) };
  const porIndice = new Map<number, BoletoExpo>();
  let status = 200;
  for (const indices of grupos.values()) {
    // Un timeout en un proyecto no invalida los boletos de los otros.
    const parte = await enviar(indices.flatMap((i) => cuerpo.slice(i, i + 1))).catch(() => null);
    const boletos =
      parte?.res.ok && completos(parte.r?.data, indices.length) ? parte.r?.data : undefined;
    const error = !parte
      ? 'red'
      : parte.res.ok
        ? 'respuesta_invalida'
        : codigoDe(parte.res.status, parte.r?.errors);
    if (!boletos) status = parte?.res.status ?? 503;
    indices.forEach((i, k) =>
      porIndice.set(i, boletos?.at(k) ?? { status: 'error', message: error, details: { error } }),
    );
  }
  const data = cuerpo.map(
    (_m, i): BoletoExpo => porIndice.get(i) ?? { status: 'error', message: 'sin enviar' },
  );
  return { status, data, codigo: null };
}

const contarPorCodigo = (codigos: string[]) => {
  const n = new Map<string, number>();
  for (const c of codigos) n.set(c, (n.get(c) ?? 0) + 1);
  return n;
};

export type MensajeAviso = {
  to: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  sound?: string;
};

export type ResultadoLote = {
  rechazados?: string[];
  /** C-PRUEBAS-SOLO-AUTORIZADOS: no salieron por no estar autorizados en el sitio de pruebas. */
  omitidos?: string[];
  ok: number;
  fallos: number;
  /** Teléfonos que ya no existen (app borrada): se apagan para no insistir. */
  noRegistrados: string[];
  motivo: string | null;
  /** C-RECIBOS-AVISOS: el ticket de Expo de cada aviso que tomó, para pedir su recibo después. */
  tickets: { token: string; id: string }[];
};

/**
 * C-MARKETING-AVISOS (5 dic 2026): habla con Expo por un lote de hasta 100 mensajes, sin idioma ni
 * canales por aparato (el aviso de marketing ya viene escrito por persona). Nunca lanza: devuelve
 * cuántos salieron y qué falló. Los avisos de siempre no pasan por aquí.
 */
export async function enviarALosTelefonos(
  env: Env,
  mensajes: MensajeAviso[],
): Promise<ResultadoLote> {
  if (!mensajes.length) return { ok: 0, fallos: 0, noRegistrados: [], motivo: null, tickets: [] };
  const cuerpo = mensajes.map((m) => ({
    ...m,
    data: m.data ?? {},
    sound: m.sound ?? 'default',
    priority: 'high',
    // Android: el canal que crea la app. Es el de siempre; un aviso de marketing no usa los
    // canales de pedido nuevo, pánico ni dinero.
    channelId: 'pedidos',
  }));
  try {
    const res = await mandarAExpo(env, cuerpo);
    const r = { data: res.data };
    if (!r.data) {
      ultimoErrorAviso = {
        cuando: new Date().toISOString(),
        motivo: `Expo respondió ${res.status}`,
      };
      console.error('avisos:', ultimoErrorAviso.motivo);
      await contar(env.DB, res.codigo ?? `http_${res.status}`, mensajes.length);
      return {
        ok: 0,
        fallos: mensajes.length,
        noRegistrados: [],
        motivo: ultimoErrorAviso.motivo,
        tickets: [],
      };
    }
    const noRegistrados: string[] = [];
    const omitidos: string[] = [];
    const fallos: string[] = [];
    const codigos: string[] = [];
    const tickets: { token: string; id: string }[] = [];
    for (const [i, d] of r.data.entries()) {
      if (d.status === 'ok') {
        const token = mensajes.at(i)?.to;
        if (d.id && token) tickets.push({ token, id: d.id });
        continue;
      }
      if (d.status === 'omitido') {
        omitidos.push(mensajes.at(i)!.to);
        continue;
      }
      if (d.details?.error === 'DeviceNotRegistered') noRegistrados.push(mensajes.at(i)?.to ?? '');
      else {
        fallos.push(d.message ?? 'error');
        codigos.push(d.details?.error ?? 'error');
      }
    }
    if (fallos.length) {
      ultimoErrorAviso = { cuando: new Date().toISOString(), motivo: fallos[0] ?? 'error' };
      console.error('avisos:', ultimoErrorAviso.motivo);
      for (const [codigo, n] of contarPorCodigo(codigos)) await contar(env.DB, codigo, n);
    }
    return {
      ok: r.data.filter((d) => d.status === 'ok').length,
      ...(r.data.some((d) => d.status === 'error')
        ? {
            rechazados: r.data.flatMap((d, i) =>
              d.status === 'error' ? [mensajes.at(i)!.to] : [],
            ),
          }
        : {}),
      ...(omitidos.length ? { omitidos } : {}),
      fallos: fallos.length,
      noRegistrados: noRegistrados.filter(Boolean),
      motivo: fallos[0] ?? null,
      tickets,
    };
  } catch (e) {
    ultimoErrorAviso = { cuando: new Date().toISOString(), motivo: String(e) };
    console.error('avisos: no se pudo hablar con Expo', e);
    await contar(env.DB, 'red', mensajes.length);
    return { ok: 0, fallos: mensajes.length, noRegistrados: [], motivo: String(e), tickets: [] };
  }
}

/**
 * C-DESPERTAR-SIN-SENAL: aviso SILENCIOSO de datos (sin título ni texto, prioridad alta) que despierta
 * a la app sin mostrarse: Expo lo manda como mensaje de datos de Firebase y Driver corre su tarea de
 * fondo. No se guarda en la campana ni escribe nada en la base (presupuesto de escrituras): un fallo
 * solo queda en el registro. Devuelve cuántos tomó Expo.
 */
export async function despertarTelefonos(
  env: Env,
  tokens: string[],
  datos: Record<string, string>,
  vigenciaSegundos: number,
): Promise<number> {
  if (!tokens.length) return 0;
  const cuerpo = tokens.map((to) => ({
    to,
    data: datos,
    priority: 'high',
    _contentAvailable: true,
    ttl: vigenciaSegundos,
  }));
  // Expo acepta como mucho 100 avisos por pedido: tandas de 100, todas a la vez (cada una con su
  // tope de 10 s), para no comerle el turno al reloj de cada minuto.
  const tandas: (typeof cuerpo)[] = [];
  for (let i = 0; i < cuerpo.length; i += EXPO_POR_PEDIDO)
    tandas.push(cuerpo.slice(i, i + EXPO_POR_PEDIDO));
  const enviados = await Promise.all(
    tandas.map(async (tanda) => {
      try {
        const res = await mandarAExpo(env, tanda);
        if (!res.data) {
          console.error('despertar: Expo respondió', res.status);
          return 0;
        }
        return res.data.filter((d) => d.status === 'ok').length;
      } catch (e) {
        console.error('despertar: no se pudo hablar con Expo', e);
        return 0;
      }
    }),
  );
  return enviados.reduce((a, b) => a + b, 0);
}

/** Tope de mensajes por pedido a Expo (su documentación: 100). */
export const EXPO_POR_PEDIDO = 100;

const RECIBOS = 'https://exp.host/--/api/v2/push/getReceipts';

export type Recibo = { status: string; message?: string; details?: { error?: string } };

/**
 * C-RECIBOS-AVISOS: pide a Expo los recibos de hasta 1000 tickets. Devuelve solo los que Expo ya
 * tiene; los que faltan siguen pendientes. Lanza si Expo no contesta (el reloj lo anota).
 */
export async function pedirRecibos(env: Env, ids: string[]): Promise<Record<string, Recibo>> {
  if (!ids.length) return {};
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json',
  };
  if (env.EXPO_ACCESS_TOKEN) headers.authorization = `Bearer ${env.EXPO_ACCESS_TOKEN}`;
  const res = await transporte(RECIBOS, {
    method: 'POST',
    headers,
    body: JSON.stringify({ ids }),
    signal: AbortSignal.timeout(10_000),
  });
  const r = (await res.json().catch(() => null)) as { data?: Record<string, Recibo> } | null;
  if (!res.ok || !r?.data) throw new Error(`recibos de avisos: Expo respondió ${res.status}`);
  return r.data;
}

/**
 * `sonido`: archivo de sonido incluido en la app (iOS lo toma del aviso; Android, del canal).
 * Sin él suena el sonido normal del teléfono.
 */
export type Aviso = {
  titulo: string;
  cuerpo: string;
  datos?: Record<string, string>;
  sonido?: string;
  /**
   * C-OFERTA-SUENA-EN-BUCLE: es una oferta al conductor. Al teléfono que trae el canal de ofertas
   * le llega por ese canal con el tono largo (29 s); a los demás, como siempre.
   */
  oferta?: boolean;
  /**
   * C-CANALES-AVISOS: el canal propio de Android (y su sonido en iPhone) para este aviso: pedido
   * nuevo, pánico, dinero o «llegó tu conductor». Solo se usa en el teléfono que lo declaró; los
   * demás lo reciben como siempre.
   */
  canal?: CanalAviso;
  /**
   * C-LLAMADA-SUENA: dos avisos con la misma etiqueta son uno solo en el teléfono: el nuevo reemplaza
   * al anterior y lo calla. Solo va al teléfono que declaró el `canal` del aviso.
   */
  etiqueta?: string;
  /**
   * C-OFERTA-NO-DISPONIBLE (8 dic 2026): segundos que sirve el aviso. Una oferta dura 30 o 45 s: si
   * el teléfono estaba sin señal o apagado, Expo/Google/Apple y el navegador NO lo entregan después
   * (antes lo guardaban hasta un mes y llegaba una oferta que ya no existía).
   */
  vigenciaSegundos?: number;
};

/**
 * C-AVISOS-IDIOMA (16 nov 2026, todos los países): un aviso se pide como una función del idioma
 * (`(i) => AVISOS.algo(i, …)`) y cada teléfono o navegador lo recibe en el SUYO: el que la persona
 * eligió en el selector de la app o, si no eligió, el del teléfono (lo manda la app al registrarse);
 * si ese aparato no lo dijo, el idioma de la cuenta; y si nada se sabe, inglés (el principal).
 * Un aviso de texto fijo (objeto) sale igual a todos: solo para textos sin idioma. Candado en
 * `avisosIdioma.test.ts`: ningún `notificar(` del servidor manda un texto fijo.
 */
export type Idioma = 'es' | 'en';
export type AvisoEnIdioma = Aviso | ((idioma: Idioma) => Aviso);

/** El idioma de un aparato: el suyo, si no el de la cuenta, si no inglés. */
export function idiomaAviso(
  delAparato: string | null | undefined,
  deLaCuenta?: string | null,
): Idioma {
  if (delAparato === 'es' || delAparato === 'en') return delAparato;
  if (deLaCuenta === 'es' || deLaCuenta === 'en') return deLaCuenta;
  return 'en';
}

/** El aviso en un idioma (memoriza: una vez por idioma, no una por aparato). */
export function avisoPara(aviso: AvisoEnIdioma): (i: Idioma) => Aviso {
  if (typeof aviso !== 'function') return () => aviso;
  const hechos = new Map<Idioma, Aviso>();
  return (i) => {
    let a = hechos.get(i);
    if (!a) {
      a = aviso(i);
      hechos.set(i, a);
    }
    return a;
  };
}

/**
 * Un aviso sale por todos los canales que la persona tenga: la app de la tienda (Expo) y la app
 * instalada desde el navegador (Web Push, C-AVISOS-WEB). Cada canal tiene su propio destino (un
 * token de Expo no es una suscripción web), así que el mismo aviso no llega dos veces al mismo canal.
 */
/**
 * C-CUENTA-UNICA-AVISOS (24 nov 2026, Richard; todos los países): a quién va el aviso. Con solo el id,
 * a todos sus teléfonos (como siempre). Con `{ id, app }`, solo a la app de ese papel: el aviso de
 * conductor llega a Driver y el de cliente a la app de clientes aunque sea la misma cuenta en el mismo
 * teléfono. Un aviso de oferta va siempre a Driver.
 */
export type DestinoAviso = string | { id: string; app: AppDeCelular };

export async function notificar(
  env: Env,
  db: D1Database,
  destino: DestinoAviso,
  aviso: AvisoEnIdioma,
) {
  const enIdioma = avisoPara(aviso);
  const usuarioId = typeof destino === 'string' ? destino : destino.id;
  const app: AppDeCelular | null =
    typeof destino === 'string'
      ? enIdioma('es').oferta === true
        ? 'repartidor'
        : null
      : destino.app;
  const [expo, web] = await Promise.all([
    notificarExpo(env, db, usuarioId, enIdioma, app),
    notificarWeb(env, db, usuarioId, enIdioma, app),
    // C-AVISOS-GUARDADOS: queda en su campana con su hora (UNA fila por aviso, no por aparato). Si no
    // se puede guardar, el aviso sale igual y la salud lo dice.
    guardarAviso(db, usuarioId, enIdioma).catch((e: unknown) => {
      ultimoErrorGuardarAviso = { cuando: new Date().toISOString(), motivo: String(e) };
      console.error('avisos: no se pudo guardar para la campana', e);
    }),
  ]);
  // C-OFERTA-ENTREGA: los tickets de Expo (para pedir el recibo de entrega) y cuántos teléfonos tenía.
  return { enviados: expo.enviados + web, tickets: expo.tickets, telefonos: expo.telefonos };
}

/**
 * C-LLAMADA-SUENA (27 dic 2026, todos los países): quien llamaba colgó. «Llamada perdida», callada y con
 * la etiqueta de la que sonaba, la reemplaza y la calla. Solo a los teléfonos que saben hacerlo (los demás
 * no timbran largo). No va a la campana ni a la web, y si falla
 * solo queda en el registro: no escribe nada (salvo apagar un teléfono que ya no existe). Nunca frena el
 * colgar.
 */
export async function avisarLlamadaPerdida(
  env: Env,
  db: D1Database,
  destino: { id: string; app: AppDeCelular },
  ll: { id: string; quien: string; datos: Record<string, string> },
) {
  const aviso = avisoPara((i) => ({
    titulo: i === 'en' ? 'Missed call' : 'Llamada perdida',
    cuerpo: i === 'en' ? `${ll.quien} called you.` : `${ll.quien} te llamó.`,
    datos: ll.datos,
    canal: 'llamada_perdida',
    etiqueta: etiquetaLlamada(ll.id),
    vigenciaSegundos: 10 * 60,
  }));
  const sale = notificarExpo(env, db, destino.id, aviso, destino.app, 'llamada_perdida').catch(
    (e: unknown) => console.error('llamada perdida: no se pudo avisar', String(e)),
  );
  if (env.ESPERAR_DESPUES) env.ESPERAR_DESPUES(sale);
  else await sale;
}

async function notificarExpo(
  env: Env,
  db: D1Database,
  usuarioId: string,
  enIdioma: (i: Idioma) => Aviso,
  app: AppDeCelular | null = null,
  soloConCanal: CanalAviso | null = null,
) {
  // C-CUENTA-UNICA-AVISOS: con la app del papel, solo sus tokens (y los viejos, sin app guardada).
  const { results: todos } = await db
    .prepare(
      `SELECT d.token, d.visto_en, d.idioma, d.capacidades, u.idioma AS idioma_cuenta FROM dispositivos d
         LEFT JOIN usuarios u ON u.id = d.usuario_id WHERE d.usuario_id = ?1 AND d.activo = 1
          AND (?2 IS NULL OR d.app IS NULL OR d.app = ?2)`,
    )
    .bind(usuarioId, app)
    .all<{
      token: string;
      visto_en: string;
      idioma: string | null;
      capacidades: string | null;
      idioma_cuenta: string | null;
    }>();
  const results = soloConCanal
    ? todos.filter((d) => (d.capacidades ?? '').split(',').includes(capacidadCanal(soloConCanal)))
    : todos;
  const nada = {
    enviados: 0,
    tickets: [] as { token: string; id: string; visto_en: string }[],
    telefonos: results.length,
  };
  if (!results.length) return nada;
  const mensajes = results.map((d) => {
    const aviso = enIdioma(idiomaAviso(d.idioma, d.idioma_cuenta));
    const capacidades = (d.capacidades ?? '').split(',');
    const bucle = aviso.oferta === true && capacidades.includes(CAPACIDAD_OFERTAS_BUCLE);
    // C-OFERTA-SOBRE-BLOQUEO: al Driver que la sabe pintar encima del bloqueo, la oferta va como aviso
    // de DATOS (Android no lo muestra): la app pone su aviso de pantalla completa, con el mismo canal
    // de ofertas y el tono largo. Dura lo que la oferta (ttl) y lleva sus textos en el idioma del aparato.
    if (aviso.oferta === true && capacidades.includes(CAPACIDAD_OFERTA_PANTALLA_COMPLETA))
      return {
        to: d.token,
        data: {
          ...(aviso.datos ?? {}),
          tipo: TIPO_OFERTA_PANTALLA,
          tipoOferta: aviso.datos?.tipo ?? 'oferta_operacion',
          titulo: aviso.titulo,
          cuerpo: aviso.cuerpo,
          segundos: String(Math.max(5, Math.round(aviso.vigenciaSegundos ?? 35))),
        },
        priority: 'high',
        ...(aviso.vigenciaSegundos != null
          ? { ttl: Math.max(0, Math.round(aviso.vigenciaSegundos)) }
          : {}),
      };
    // Android: el canal que crea la app (importancia máxima). Sin él, el aviso cae en el canal
    // genérico de Expo y puede llegar sin sonar ni aparecer arriba (C-AVISOS-CANAL). C-CANALES-AVISOS:
    // el canal propio del aviso solo si ese teléfono lo trae.
    const via = bucle
      ? { channelId: CANAL_OFERTAS, sound: SONIDO_OFERTAS }
      : canalParaAparato(aviso, capacidades);
    return {
      to: d.token,
      title: aviso.titulo,
      body: aviso.cuerpo,
      data: aviso.datos ?? {},
      ...(via.sound ? { sound: via.sound } : {}),
      priority: 'high',
      channelId: via.channelId,
      ...(aviso.etiqueta && via.channelId === aviso.canal
        ? { tag: aviso.etiqueta, collapseId: aviso.etiqueta }
        : {}),
      ...(aviso.vigenciaSegundos != null
        ? { ttl: Math.max(0, Math.round(aviso.vigenciaSegundos)) }
        : {}),
      // C-PANICO-INSISTE: el pánico atraviesa el modo «concentración» del iPhone donde se permita.
      ...(aviso.canal === 'panico' ? { interruptionLevel: 'time-sensitive' } : {}),
    };
  });
  // C-LLAMADA-SUENA: un aviso que solo informa («Llamada perdida») no ensucia lo que mira la salud si
  // falla: ni el conteo, ni la lista de personas sin aviso, ni el último error. Solo el registro.
  const informa = soloConCanal !== null;
  const anotar = (motivo: string) => {
    if (!informa) ultimoErrorAviso = { cuando: new Date().toISOString(), motivo };
    console.error(informa ? `avisos (${soloConCanal}):` : 'avisos:', motivo);
  };
  const sumar = async (codigo: string, n: number, persona: string | null) => {
    if (!informa) await contar(db, codigo, n, persona);
  };
  try {
    const res = await mandarAExpo(env, mensajes);
    const r = { data: res.data };
    if (!r.data) {
      anotar(`Expo respondió ${res.status}`);
      await sumar(res.codigo ?? `http_${res.status}`, mensajes.length, usuarioId);
      return nada;
    }
    // Un teléfono que ya no existe (app borrada) se apaga para no insistir.
    await Promise.all(
      mensajes.map((m, i) => {
        const d = r.data?.at(i);
        return d?.status === 'error' && d.details?.error === 'DeviceNotRegistered'
          ? bajaDelRegistro(db, m.to, { usuarioId, visto_en: results.at(i)!.visto_en }).run()
          : Promise.resolve();
      }),
    );
    const fallos = r.data.filter(
      (d) => d.status === 'error' && d.details?.error !== 'DeviceNotRegistered',
    );
    if (fallos.length) anotar(fallos[0]?.message ?? 'error');
    const enviados = r.data.filter((d) => d.status === 'ok').length;
    // C-AVISOS-CONTADOS: la persona cuenta como «sin aviso» solo si no le llegó a ningún teléfono.
    for (const [codigo, n] of contarPorCodigo(fallos.map((d) => d.details?.error ?? 'error')))
      await sumar(codigo, n, enviados ? null : usuarioId);
    const tickets = r.data.flatMap((d, i) => {
      const token = mensajes.at(i)?.to;
      return d.status === 'ok' && d.id && token
        ? [{ token, id: d.id, visto_en: results.at(i)!.visto_en }]
        : [];
    });
    // C-PRUEBAS-SOLO-AUTORIZADOS: un teléfono omitido es como si no estuviera: nada que reintentar.
    const omitidos = r.data.filter((d) => d.status === 'omitido').length;
    return { enviados, tickets, telefonos: results.length - omitidos };
  } catch (e) {
    anotar(`no se pudo hablar con Expo: ${String(e)}`);
    await sumar('red', mensajes.length, usuarioId);
    return nada;
  }
}

/** Los textos de cada aviso, en el idioma de la persona. */
export const AVISOS = {
  // ── Al repartidor (18 oct 2026, C-REPARTIDOR-GRANDES) ──
  repListo: (i: string, rest: string): Aviso =>
    i === 'en'
      ? { titulo: 'Order ready for pickup', cuerpo: `${rest} finished the order. Pick it up.` }
      : { titulo: 'Pedido listo para recoger', cuerpo: `${rest} terminó el pedido. Pasa por él.` },
  repCancelado: (i: string, rest: string): Aviso =>
    i === 'en'
      ? {
          titulo: 'Order canceled by the restaurant',
          cuerpo: `${rest} canceled the order. You’re free for the next one.`,
        }
      : {
          titulo: 'Pedido cancelado por el restaurante',
          cuerpo: `${rest} canceló el pedido. Quedas libre para el siguiente.`,
        },
  repDireccion: (i: string, direccion: string): Aviso =>
    i === 'en'
      ? { titulo: 'Delivery address changed', cuerpo: `New address: ${direccion}` }
      : { titulo: 'Cambió la dirección de entrega', cuerpo: `Nueva dirección: ${direccion}` },
  // C-AVISOS-IDIOMA: al restaurante con flota propia, cuando ninguno de sus repartidores está libre.
  flotaSinRepartidor: (i: string, codigo: string): Aviso =>
    i === 'en'
      ? {
          titulo: 'None of your couriers is free',
          cuerpo: `Order ${codigo} is waiting for a courier. Let your team know or turn on Divoox backup.`,
        }
      : {
          titulo: 'Ningún repartidor tuyo está libre',
          cuerpo: `El pedido ${codigo} espera repartidor. Avísale a tu equipo o enciende el respaldo de Divoox.`,
        },
  restNoListo: (i: string, codigo: string): Aviso =>
    i === 'en'
      ? {
          titulo: `Driver is waiting for order #${codigo}`,
          cuerpo: 'The driver is at your door and the order isn’t ready yet.',
        }
      : {
          titulo: `El repartidor espera el pedido #${codigo}`,
          cuerpo: 'El repartidor ya llegó y el pedido todavía no está listo.',
        },
  pedidoAceptado: (i: string, rest: string): Aviso =>
    i === 'en'
      ? { titulo: 'Your order is being prepared', cuerpo: `${rest} accepted your order.` }
      : { titulo: 'Tu pedido está en cocina', cuerpo: `${rest} aceptó tu pedido.` },
  enCamino: (i: string, nombre: string): Aviso =>
    i === 'en'
      ? { titulo: 'Your driver is on the way', cuerpo: `${nombre} picked up your food.` }
      : { titulo: 'Tu repartidor va en camino', cuerpo: `${nombre} ya recogió tu comida.` },
  repartidorAsignado: (i: string, nombre: string, vehiculo: string): Aviso =>
    i === 'en'
      ? {
          titulo: `${nombre} will deliver your order`,
          cuerpo: vehiculo
            ? `Heading to the restaurant · ${vehiculo}`
            : 'Heading to the restaurant.',
        }
      : {
          titulo: `${nombre} lleva tu pedido`,
          cuerpo: vehiculo ? `Va al restaurante · ${vehiculo}` : 'Va al restaurante.',
        },
  listo: (i: string, rest: string): Aviso =>
    i === 'en'
      ? {
          titulo: 'Your food is ready',
          cuerpo: `${rest} finished your order. Finding your driver.`,
        }
      : {
          titulo: 'Tu comida está lista',
          cuerpo: `${rest} terminó tu pedido. Buscando tu repartidor.`,
        },
  /** C-CLIENTE-AUSENTE: el repartidor esperó en la puerta y cerró el pedido sin entregarlo. */
  clienteAusente: (i: string): Aviso =>
    i === 'en'
      ? {
          titulo: 'We couldn’t deliver your order',
          cuerpo:
            'Your driver waited at your door and couldn’t reach you. If something went wrong, contact us from your order.',
        }
      : {
          titulo: 'No pudimos entregar tu pedido',
          cuerpo:
            'Tu repartidor esperó en tu puerta y no logró comunicarse contigo. Si algo salió mal, escríbenos desde tu pedido.',
        },
  noAparece: (i: string): Aviso =>
    i === 'en'
      ? {
          titulo: 'Your driver can’t find you',
          cuerpo:
            'They’re at your door. Reply in the chat or they’ll leave it in a safe spot in 5 minutes.',
        }
      : {
          titulo: 'Tu repartidor no te encuentra',
          cuerpo:
            'Está en tu puerta. Respóndele por el chat o en 5 minutos lo deja en un lugar seguro.',
        },
  mensaje: (i: string, nombre: string, texto: string): Aviso =>
    i === 'en'
      ? { titulo: `Message from ${nombre}`, cuerpo: texto.slice(0, 120) }
      : { titulo: `Mensaje de ${nombre}`, cuerpo: texto.slice(0, 120) },
  faltaPlato: (i: string, plato: string, rest: string): Aviso =>
    i === 'en'
      ? {
          titulo: `${rest} is out of ${plato}`,
          cuerpo:
            'Choose in the app: remove it (we refund that part) or cancel everything. In 5 minutes we remove it.',
        }
      : {
          titulo: `${rest} no tiene ${plato}`,
          cuerpo:
            'Elige en la app: quitarlo (te devolvemos su parte) o cancelar todo. En 5 minutos lo quitamos.',
        },
  /** C-TIENDAS-REEMPLAZOS: el producto que faltó se cambió por otro (nunca cuesta más). */
  platoReemplazado: (i: string, plato: string, nuevo: string): Aviso =>
    i === 'en'
      ? {
          titulo: `${plato} replaced`,
          cuerpo: `It was out of stock, so we added ${nuevo}. You never pay more.`,
        }
      : {
          titulo: `Cambiamos ${plato}`,
          cuerpo: `No había, así que va ${nuevo}. Nunca pagas de más.`,
        },
  platoQuitado: (i: string, plato: string, centavos: number, moneda = 'USD'): Aviso => {
    // C-MONEDA-RECORRIDO: en la moneda del pedido; en dólares, el texto de siempre.
    const monto =
      moneda === 'USD'
        ? `$${(centavos / 100).toFixed(2)}`
        : formatearMonto(centavos, moneda, i === 'en' ? 'en' : 'es');
    return i === 'en'
      ? {
          titulo: `${plato} removed`,
          cuerpo: `We refunded ${monto}. The rest of your order continues.`,
        }
      : {
          titulo: `Quitamos ${plato}`,
          cuerpo: `Te devolvimos ${monto}. El resto de tu pedido sigue.`,
        };
  },
  propinaExtra: (i: string, monto: string): Aviso =>
    i === 'en'
      ? {
          titulo: `Extra tip: ${monto}`,
          cuerpo: 'A customer added a tip after delivery. It’s in your balance.',
          canal: 'dinero',
        }
      : {
          titulo: `Propina extra: ${monto}`,
          cuerpo: 'Un cliente te dejó propina después de la entrega. Ya está en tu saldo.',
          canal: 'dinero',
        },
  // C-PAUSA-SIN-SENAL: la tienda dejó de recibir pedidos porque su app o su panel no responden.
  // C-TIENDA-SIN-SENAL-CLARO: dice QUÉ negocio es (antes «tu tienda», sin nombre) y cuántos minutos.
  tiendaSinSenal: (i: string, nombre = '', minutos = 5): Aviso =>
    i === 'en'
      ? {
          titulo: nombre ? `${nombre} isn’t receiving orders` : 'Your store isn’t receiving orders',
          cuerpo: `Divoox Merchant hasn’t connected for ${minutos} minutes, so customers can’t order from you. Open it to start receiving orders again.`,
        }
      : {
          titulo: nombre
            ? `${nombre} no está recibiendo pedidos`
            : 'Tu tienda no está recibiendo pedidos',
          cuerpo: `Divoox Merchant no se conecta hace ${minutos} minutos y los clientes no pueden pedirte. Ábrela para volver a recibir pedidos.`,
        },
  tiendaConSenal: (i: string): Aviso =>
    i === 'en'
      ? { titulo: 'You’re receiving orders again', cuerpo: 'Your store is back on Divoox.' }
      : {
          titulo: 'Ya recibes pedidos otra vez',
          cuerpo: 'Tu tienda volvió a aparecer en Divoox.',
        },
  abonoFallido: (i: string, monto: string): Aviso =>
    i === 'en'
      ? {
          titulo: `Your ${monto} payout didn’t go through`,
          cuerpo: 'Check your bank details in “Wallet.” The money is still in your balance.',
        }
      : {
          titulo: `Tu abono de ${monto} no llegó al banco`,
          cuerpo: 'Revisa los datos de tu cuenta en «Billetera». El dinero sigue en tu saldo.',
        },
  llega5: (i: string): Aviso =>
    i === 'en'
      ? { titulo: 'Arriving in 5 minutes', cuerpo: 'Your driver is about 5 minutes away.' }
      : { titulo: 'Llega en 5 minutos', cuerpo: 'Tu repartidor está a unos 5 minutos.' },
  salARecibir: (i: string): Aviso =>
    i === 'en'
      ? {
          titulo: 'Come out to meet your driver',
          cuerpo: 'About 2 minutes away. You chose hand delivery.',
        }
      : {
          titulo: 'Sal a recibir tu pedido',
          cuerpo: 'Llega en unos 2 minutos. Pediste entrega en mano.',
        },
  casiLlega: (i: string): Aviso =>
    i === 'en'
      ? { titulo: 'Almost here', cuerpo: 'Your driver is about a minute away.' }
      : { titulo: 'Casi llega', cuerpo: 'Tu repartidor está a un minuto.' },
  // C-SONIDOS-PROPIOS: «llegó tu conductor» suena con su campanita propia.
  llego: (i: string): Aviso =>
    i === 'en'
      ? {
          titulo: 'Your driver is at your door',
          cuerpo: 'Go meet them or check your delivery note.',
          canal: 'llego',
        }
      : {
          titulo: 'Tu repartidor está en tu puerta',
          cuerpo: 'Sal a recibirlo o revisa tus indicaciones de entrega.',
          canal: 'llego',
        },
  entregado: (i: string): Aviso =>
    i === 'en'
      ? { titulo: 'Delivered. Enjoy!', cuerpo: 'Tap to rate your order.' }
      : { titulo: '¡Entregado! Buen provecho', cuerpo: 'Toca para calificar tu pedido.' },
  // C-OFERTA-NO-DISPONIBLE: lleva su pedido y sus segundos; pasado ese tiempo no se entrega.
  ofertaNueva: (i: string, pago: string, km: string, pedidoId = '', segundos = 45): Aviso => ({
    ...(i === 'en'
      ? { titulo: `New delivery: ${pago}`, cuerpo: `${km} km from you. Accept it in the app.` }
      : { titulo: `Entrega nueva: ${pago}`, cuerpo: `A ${km} km de ti. Acéptala en la app.` }),
    sonido: 'oferta.wav',
    oferta: true,
    vigenciaSegundos: segundos,
    datos: pedidoId ? { tipo: 'oferta_pedido', pedidoOferta: pedidoId } : { tipo: 'oferta_pedido' },
  }),
  pedidoNuevo: (i: string, corto: string): Aviso =>
    i === 'en'
      ? {
          titulo: `New paid order #${corto}`,
          cuerpo: 'Accept it before the alarm wakes the block.',
          sonido: 'alarma.wav',
          canal: 'pedido_nuevo',
        }
      : {
          titulo: `Pedido nuevo pagado #${corto}`,
          cuerpo: 'Acéptalo antes de que la alarma despierte al barrio.',
          sonido: 'alarma.wav',
          canal: 'pedido_nuevo',
        },
};
