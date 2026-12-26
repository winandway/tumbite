import { correoDelDueno, esCorreoDeNegocio } from './cuentaUnica';
import { APP_STORE, CORREOS_SOPORTE, GOOGLE_PLAY, MARCA } from '@tumbite/compartido';
import type { Env } from './env';
import { anotarCorreoEnHistorial } from './comunicaciones';
import {
  CUPO_SOLO_INDISPENSABLES,
  CUPO_VACIAR_APLAZADOS,
  DIAS_APLAZADO,
  DIAS_CUENTAS,
  LOTE_APLAZADOS,
  contarCorreo,
  cuentasCorreoDia,
  cupoDelDia,
  cupoPasado,
  tipoDeCorreo,
  type CuentasCorreoDia,
  type PrioridadCorreo,
} from './correoCupo';

/**
 * Correos que manda el sitio, por la API de YaDominios Cloud (incluida en el plan,
 * firmada con DKIM desde divoox.com). Un solo lugar para enviar: nada manda correos por fuera.
 * Nunca falla en silencio: el último error queda en el canario de /datos/salud.
 */
export const SITIO = 'tumbite';
/**
 * Dominio del remitente (27 oct 2026): divoox.com, activado en YaDominios Cloud y conectado al sitio
 * de producción. El sitio de pruebas sigue en tumbite.com (divoox.com no está conectado ahí y el
 * envío sería rechazado): `dominioCorreo` lo decide por la dirección pública del sitio.
 */
export const DOMINIO_CORREO = 'divoox.com';
const DOMINIO_CORREO_PRUEBAS = 'tumbite.com';
/** Lo que ve la gente al pie de cada correo: la marca y su dominio público. */
export const DOMINIO_PUBLICO = 'divoox.com';

export function dominioCorreo(env: Pick<Env, 'SITIO_URL'>): string {
  const host = env.SITIO_URL ? new URL(env.SITIO_URL).hostname : DOMINIO_PUBLICO;
  return host === DOMINIO_PUBLICO || host.endsWith(`.${DOMINIO_PUBLICO}`)
    ? DOMINIO_CORREO
    : DOMINIO_CORREO_PRUEBAS;
}

/** Remitentes oficiales (en inglés, como pidió Richard). Nombre visible bilingüe no hace falta. */
export const REMITENTES = {
  avisos: { address: `no-reply@${DOMINIO_CORREO}`, name: MARCA.nombre },
  soporte: { address: `support@${DOMINIO_CORREO}`, name: `${MARCA.nombre} Support` },
  ventas: { address: `sales@${DOMINIO_CORREO}`, name: `${MARCA.nombre} Sales` },
  pedidos: { address: `orders@${DOMINIO_CORREO}`, name: `${MARCA.nombre} Orders` },
  cuentas: { address: `billing@${DOMINIO_CORREO}`, name: `${MARCA.nombre} Billing` },
  hola: { address: `hello@${DOMINIO_CORREO}`, name: MARCA.nombre },
} as const;
export type Remitente = keyof typeof REMITENTES;

/** El remitente con el dominio que corresponde al sitio (producción: divoox.com; pruebas: tumbite.com). */
export function remitente(env: Pick<Env, 'SITIO_URL'>, de: Remitente) {
  // «de» es una de las llaves fijas de REMITENTES (tipo Remitente), no texto de fuera.
  // eslint-disable-next-line security/detect-object-injection
  const r = REMITENTES[de];
  return { ...r, address: r.address.replace(`@${DOMINIO_CORREO}`, `@${dominioCorreo(env)}`) };
}

/**
 * C-CAMILA-CORREO-HILO (20 nov 2026): la única dirección de divoox.com que se acepta como «responder
 * a»: la de una conversación de Camila («support+c…» en divoox.com). Entra por Cloudflare Email Routing al
 * Worker «divoox-correo», que se la pasa a Camila. Cualquier otra de divoox.com sigue cambiándose por
 * el buzón de soporte (C-CORREO-SIN-RECIBIR-DIVOOX).
 */
// C-CANDIDATO-ESCRIBIRLE: «+g…» es la conversación de la ficha de un candidato a Gerente de Zona.
// C-CASOS-SOPORTE: «+s…» es la conversación de un caso de soporte de una gerencia.
const RECIBE_EN_DIVOOX = /^support\+[cgs][0-9a-f]{20}@divoox\.com$/;

/** Un «responder a» en una dirección de divoox.com que nadie recibe se perdería: va al buzón de soporte. */
function responderA(pedido: string | undefined): string {
  const limpio = pedido?.trim() ?? '';
  const d = limpio.toLowerCase();
  if (RECIBE_EN_DIVOOX.test(d)) return d;
  if (!d || d.endsWith('@divoox.com') || d.endsWith('.divoox.com')) return CORREOS_SOPORTE.divoox;
  return limpio;
}

export type Correo = {
  /** Gerencia concilia una entrega incierta antes de volver a enviar. */
  intentoUnico?: boolean;
  de: Remitente;
  para: string;
  asunto: string;
  texto: string;
  html?: string;
  responderA?: string;
  /** Idioma de los botones y del pie. Sin él se deduce del texto. */
  idioma?: 'es' | 'en';
  /** Una foto debajo del primer párrafo (C-CORREO-ENTREGA: la foto de la entrega). */
  imagen?: { url: string; alt: string };
  /**
   * C-CAMILA-CORREO-HILO: cabeceras de hilo de una respuesta («In-Reply-To» y «References»). Solo
   * esas dos; cualquier otra se descarta.
   */
  cabeceras?: Record<string, string>;
  /**
   * C-HISTORIAL-COMUNICACIONES: `false` cuando el correo ya queda en otro hilo de la persona (Camila,
   * un ticket), para no escribir dos veces lo mismo. Por defecto se anota en su ficha.
   */
  historial?: false;
  /** Quién lo manda, para el historial: el sistema (por defecto), Camila o una persona de Soporte. */
  autor?: 'sistema' | 'camila' | 'soporte';
  autorId?: string;
  /**
   * C-CORREO-CUPO: con el cupo del día sobre el 80 %, solo salen los «indispensable». Los «normal»
   * (por defecto) se aplazan al día siguiente y los «momento» (avisos que solo sirven ahora) se omiten.
   */
  prioridad?: PrioridadCorreo;
  /** C-CORREO-CUPO: el tipo para las cuentas del día. Sin él, sale del comienzo del asunto. */
  tipo?: string;
};

const CABECERAS_DE_HILO = ['In-Reply-To', 'References'] as const;
function cabecerasDeHilo(c: Record<string, string> | undefined) {
  const dadas = new Map(Object.entries(c ?? {}));
  const limpias = CABECERAS_DE_HILO.flatMap((nombre) => {
    // Sin saltos de renglón: una cabecera nunca abre otra.
    const valor = (dadas.get(nombre) ?? '')
      .replace(/[\r\n]+/g, ' ')
      .trim()
      .slice(0, 1800);
    const ids = valor.split(/\s+/);
    return ids.every((id) => /^<[^<>\s]{3,300}>$/.test(id))
      ? [[nombre, ids.join(' ')] as const]
      : [];
  });
  return limpias.length ? Object.fromEntries(limpias) : null;
}

export type ResultadoCorreo =
  | { ok: true; id: string; rebotado: false }
  | {
      ok: false;
      motivo: string;
      rebotado: boolean;
      /**
       * C-CORREO-CUPO: no salió hoy por el cupo del día. «aplazado» sale solo mañana; «omitido» no
       * sale. No es un fallo del sistema (el canario no se pone rojo por esto), pero tampoco salió.
       */
      porCupo?: 'aplazado' | 'omitido';
    };

const ENDPOINT = 'https://yapanel.yadominios.com/api/hosting/correo/enviar';

/** Último fallo de envío (para el canario). null = todo bien o nada enviado aún. */
export let ultimoErrorCorreo: { cuando: string; motivo: string } | null = null;
/**
 * C-CORREO-FALLO-VENCE (13 dic 2026, todos los países): el fallo en la memoria de la instancia cuenta
 * para el canario solo 24 horas, como los de la base. Antes no vencía nunca: una instancia despierta
 * seguía en rojo aunque el correo ya saliera bien.
 */
export const HORAS_FALLO_CORREO = 24;
export function errorCorreoVigente(ahora = Date.now()): boolean {
  if (!ultimoErrorCorreo) return false;
  return ahora - Date.parse(ultimoErrorCorreo.cuando) < HORAS_FALLO_CORREO * 3600_000;
}
/** Día (UTC) en que ya se anotó la alarma del cupo, para no escribirla en cada envío. */
let cupoAvisadoEl = '';

type Transporte = (entrada: string, init: RequestInit) => Promise<Response>;
let transporte: Transporte = (e, i) => fetch(e, i);
/** Con el servicio real, las direcciones de prueba nunca salen (C-CORREO-RESERVADO). */
let omitirDePrueba = true;
/** Solo para pruebas: nunca se le pega al servicio real desde una prueba. */
export function usarTransporteCorreo(
  t: Transporte | null,
  opciones?: { omitirDePrueba?: boolean },
) {
  transporte = t ?? ((e, i) => fetch(e, i));
  // Con un transporte simulado las pruebas miran los correos a direcciones de ejemplo.
  omitirDePrueba = t === null ? true : (opciones?.omitirDePrueba ?? false);
  ultimoErrorCorreo = null;
  cupoAvisadoEl = '';
}

/** Tiempo máximo para hablar con el servicio de correo (C-LLAMADAS-CON-LIMITE). */
export let TIEMPO_CORREO_MS = 10_000;
/** Solo para pruebas. */
export function usarTiempoCorreo(ms: number | null) {
  TIEMPO_CORREO_MS = ms ?? 10_000;
}

export function correoConfigurado(env: Env): boolean {
  return Boolean(env.YAD_TOKEN);
}

/**
 * C-CORREO-RESERVADO (2 nov 2026): dominios que no existen (RFC 2606 y 6761) y el de las cuentas de
 * demostración. Las cuentas del recorrido del sitio de pruebas viven ahí; mandarles correo gastaba el
 * cupo diario de la cuenta y dejaba sin salir los correos de soporte de gente real.
 */
const DOMINIOS_DE_PRUEBA = ['example.com', 'example.net', 'example.org', 'ejemplo.com'];
const TERMINACIONES_DE_PRUEBA = ['.test', '.invalid', '.example', '.localhost'];

export function esCorreoDePrueba(correo: string): boolean {
  const dominio = correo.trim().toLowerCase().split('@').pop() ?? '';
  return (
    TERMINACIONES_DE_PRUEBA.some((t) => dominio.endsWith(t)) ||
    DOMINIOS_DE_PRUEBA.some((d) => dominio === d || dominio.endsWith(`.${d}`))
  );
}

/** Las direcciones nunca quedan escritas en un motivo que se guarda o se muestra en el canario. */
export const sinDirecciones = (t: string) =>
  t.replace(/[^\s@<>"',;:]+@[^\s@<>"',;:]+/g, '<correo>').slice(0, 300);

/**
 * C-CORREO-HONESTO (19 nov 2026): ¿el proveedor dice que la dirección no existe o está bloqueada?
 * Pasó en producción: Gmail respondió «550 5.1.1 The email account that you tried to reach does not
 * exist», Cloudflare puso la dirección en su lista de bloqueo y el segundo envío volvió con
 * `recipient_suppressed`. Eso es un problema de la dirección, no del sistema.
 *
 * Segunda vuelta (20 nov 2026, devuelto por el revisor): SOLO esas dos señales. Antes bastaba con
 * «suppress», «no existe» o «does not exist» en cualquier parte, y un error del sistema («El sitio no
 * existe», «token no existe») dejaba una dirección buena bloqueada y escondía la caída al canario.
 * La lista `rebotados[]` de la respuesta se mira aparte, en `enviarCorreo`.
 */
const SENAL_REBOTE = [
  /\brecipient_suppressed\b/,
  /\b5\.1\.1\b/,
  /\bemail account\b[^.]*\bdoes not exist\b/,
];
export function esFalloDeDestinatario(motivo: string, codigo?: string): boolean {
  const t = `${codigo ?? ''} ${motivo}`.toLowerCase();
  return SENAL_REBOTE.some((r) => r.test(t));
}

/**
 * C-CORREO-HONESTO: un rebote vale 30 días; después se le puede volver a escribir (el buzón pudo
 * crearse o desbloquearse). Se filtra al leer, sin escrituras de más; las filas vencidas se borran
 * solo cuando ya se está escribiendo un rebote nuevo.
 */
export const DIAS_REBOTE = 30;
export const REBOTE_VIGENTE = `datetime('now', '-${DIAS_REBOTE} days')`;
/**
 * C-REBOTE-TEMPORAL (21 nov 2026, caso del primer líder de El Vigía): `recipient_suppressed` SOLO dice
 * que Cloudflare frenó la dirección; puede ser por un rebote temporal de Gmail (soft bounce, que
 * Cloudflare congela 24 horas) y no por un buzón que no existe. Ese freno vale un día, nunca 30, y la
 * ficha lo dice como «frenado por unas horas», no como «el buzón no existe». Un 5.1.1 sigue valiendo 30.
 */
export const HORAS_FRENO_TEMPORAL = 24;
export const esFrenoTemporal = (motivo: string) =>
  /recipient_suppressed/i.test(motivo) && !/\b5\.1\.1\b|does not exist/i.test(motivo);
/** El rebote sigue vigente (SQL; `a` = alias de `correos_rebotados`, vacío si no hay). */
export const reboteVigenteSql = (a = '') => {
  const c = a ? `${a}.` : '';
  return `(${c}creado_en > CASE WHEN ${c}motivo LIKE '%recipient_suppressed%' AND ${c}motivo NOT LIKE '%5.1.1%' THEN datetime('now', '-${HORAS_FRENO_TEMPORAL} hours') ELSE ${REBOTE_VIGENTE} END)`;
};

/** Cuota del día a partir de la que el canario avisa, antes de quedarse sin correos. */
export const CUPO_ALARMA = 0.8;
async function anotarFallo(env: Env, tipo: 'sistema' | 'cupo', motivo: string) {
  if (!env.DB) return;
  try {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO correo_fallos (tipo, motivo) VALUES (?, ?)').bind(
        tipo,
        sinDirecciones(motivo),
      ),
      env.DB.prepare(
        'DELETE FROM correo_fallos WHERE id <= (SELECT MAX(id) FROM correo_fallos) - 200',
      ),
    ]);
  } catch (e) {
    console.error('correo: no se pudo anotar el fallo en la base', e);
  }
}

async function anotarRebote(env: Env, para: string, motivo: string) {
  if (!env.DB) return;
  try {
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO correos_rebotados (correo, motivo) VALUES (?, ?)
         ON CONFLICT(correo) DO UPDATE SET motivo = excluded.motivo, creado_en = datetime('now')`,
      ).bind(para.trim().toLowerCase(), sinDirecciones(motivo)),
      // Las vencidas ya no cuentan: se van aquí, sin un reloj aparte (usa el índice por fecha).
      env.DB.prepare(`DELETE FROM correos_rebotados WHERE creado_en <= ${REBOTE_VIGENTE}`),
    ]);
  } catch (e) {
    console.error('correo: no se pudo anotar el rebote en la base', e);
  }
}

/** ¿Esta dirección ya rebotó? Entonces no se le vuelve a escribir. */
export async function correoRebotado(env: Pick<Env, 'DB'>, para: string): Promise<boolean> {
  return (await reboteVigente(env, para)) !== null;
}

/** El motivo del rebote vigente de esa dirección, o null (C-REBOTE-TEMPORAL: para decirlo bien). */
export async function reboteVigente(env: Pick<Env, 'DB'>, para: string): Promise<string | null> {
  if (!env.DB) return null;
  try {
    const f = await env.DB.prepare(
      `SELECT motivo FROM correos_rebotados WHERE correo = ? AND ${reboteVigenteSql()}`,
    )
      .bind(para.trim().toLowerCase())
      .first<{ motivo: string }>();
    return f ? String(f.motivo) : null;
  } catch (e) {
    console.error('correo: no se pudo mirar la lista de rebotes', e);
    return null;
  }
}

async function falloDeSistema(env: Env, motivo: string, para: string): Promise<ResultadoCorreo> {
  ultimoErrorCorreo = { cuando: new Date().toISOString(), motivo };
  console.error('correo:', motivo, para);
  await anotarFallo(env, 'sistema', motivo);
  return { ok: false, motivo, rebotado: false };
}

async function falloDeDestinatario(
  env: Env,
  motivo: string,
  para: string,
): Promise<ResultadoCorreo> {
  // No pinta de rojo el canario (es la dirección, no el sistema), pero queda contado y escrito.
  console.error('correo: la dirección no recibe:', motivo);
  await anotarRebote(env, para, motivo);
  return { ok: false, motivo, rebotado: true };
}

/**
 * C-HISTORIAL-COMUNICACIONES (2 dic 2026): el ÚNICO punto de salida del correo. Lo que sale (o no
 * sale) queda en la ficha de la persona dueña de esa dirección: UNA escritura por envío. Si el
 * historial no se puede anotar, el correo igual cuenta como enviado.
 */
export async function enviarCorreo(env: Env, correo: Correo): Promise<ResultadoCorreo> {
  const r = await entregarCorreo(env, correo);
  if (correo.historial === false || !env.DB || (r.ok && r.id === 'omitido-de-prueba')) return r;
  await anotarCorreoEnHistorial(env.DB, {
    para: correo.para,
    asunto: correo.asunto,
    texto: correo.texto,
    estado: r.ok ? 'enviado' : r.porCupo ? r.porCupo : r.rebotado ? 'rebotado' : 'fallido',
    autor: correo.autor ?? 'sistema',
    autorId: correo.autorId ?? null,
  }).catch((e: unknown) => console.error('correo: no quedó en el historial', String(e)));
  return r;
}

async function entregarCorreo(env: Env, correoPedido: Correo): Promise<ResultadoCorreo> {
  // C-CUENTA-UNICA-RESTAURANTE: la cuenta de un restaurante de una persona no tiene buzón propio; lo
  // que se le escribe al restaurante le llega a su dueño. Una sola lectura, y solo para esas cuentas.
  let correo = correoPedido;
  if (esCorreoDeNegocio(correo.para)) {
    const dueno = env.DB ? await correoDelDueno(env.DB, correo.para).catch(() => null) : null;
    if (!dueno)
      return { ok: false, motivo: 'El restaurante no tiene dueño con correo.', rebotado: false };
    correo = { ...correo, para: dueno };
  }
  // No es un fallo: esa dirección no existe, así que no se gasta un envío en ella.
  if (omitirDePrueba && esCorreoDePrueba(correo.para))
    return { ok: true, id: 'omitido-de-prueba', rebotado: false };
  if (!env.YAD_TOKEN)
    return falloDeSistema(env, 'Falta YAD_TOKEN: el sitio no puede mandar correos.', correo.para);
  // C-CORREO-HONESTO: a una dirección que ya rebotó no se le escribe otra vez.
  const previo = await reboteVigente(env, correo.para);
  if (previo !== null)
    return {
      ok: false,
      // C-REBOTE-TEMPORAL: un freno del proveedor por un rechazo temporal se dice como tal.
      motivo: esFrenoTemporal(previo)
        ? 'El proveedor frenó esta dirección por unas horas (recipient_suppressed, rechazo temporal).'
        : 'Esa dirección ya rebotó antes: no existe o no recibe correos.',
      rebotado: true,
    };
  // C-CORREO-CUPO: con el día sobre el 80 % del cupo, solo salen los indispensables.
  const tipo = tipoDeCorreo(correo);
  const prioridad = correo.prioridad ?? 'normal';
  // C-CORREO-CUPO-NACIONAL: el cupo y la fila de aplazados son UNO para toda la cuenta de correo. Con un
  // estado en su propia base se leen y se escriben en la central (allí corre el reloj que los manda).
  const dbCentral = env.DB_CENTRAL ?? env.DB;
  if (prioridad !== 'indispensable' && dbCentral) {
    const cupo = await cupoDelDia(dbCentral).catch((e: unknown) => {
      console.error('correo: no se pudo leer el cupo del día', String(e));
      return null;
    });
    if (cupoPasado(cupo, CUPO_SOLO_INDISPENSABLES))
      return guardarParaMañana(dbCentral, correo, tipo, prioridad);
  }
  const hilo = cabecerasDeHilo(correo.cabeceras);
  const cuerpo = {
    sitio: SITIO,
    token: env.YAD_TOKEN,
    from: remitente(env, correo.de),
    to: [{ address: correo.para }],
    subject: correo.asunto,
    text: correo.texto,
    html: correo.html ?? aHtml(correo.texto, correo.idioma, correo.imagen),
    // C-CORREO-RESPONDER-A y C-CORREO-SIN-RECIBIR-DIVOOX: divoox.com nunca recibe correo (sin MX);
    // las respuestas van al buzón de soporte que sí recibe, salvo que el correo pida otro que reciba.
    reply_to: { address: responderA(correo.responderA) },
  };
  // C-CAMILA-CORREO-HILO: una respuesta en hilo sale por el Worker «divoox-correo», que sí pone
  // «In-Reply-To» y «References» (el servicio de correo del sitio no las deja pasar). Si esa puerta
  // no está o falla, la respuesta sale igual por el camino de siempre, sin ellas: que llegue importa
  // más que dónde se acomoda.
  if (hilo && env.CORREO_HILO_URL && env.GERENTE_SECRETO) {
    const porHilo = await transporte(new URL('/enviar', env.CORREO_HILO_URL).toString(), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${env.GERENTE_SECRETO}`,
      },
      body: JSON.stringify({
        de: cuerpo.from,
        para: correo.para,
        asunto: cuerpo.subject,
        texto: cuerpo.text,
        html: cuerpo.html,
        responderA: cuerpo.reply_to.address,
        cabeceras: hilo,
      }),
      signal: AbortSignal.timeout(TIEMPO_CORREO_MS),
    })
      .then(async (r) => (r.ok ? ((await r.json()) as { ok?: boolean; id?: string }) : null))
      .catch(() => null);
    if (porHilo?.ok) return { ok: true, id: porHilo.id ?? '', rebotado: false };
    if (correo.intentoUnico)
      return falloDeSistema(env, 'Entrega en hilo sin confirmar.', correo.para);
  }
  let res: Response;
  const enviar = () =>
    transporte(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(cuerpo),
      // C-LLAMADAS-CON-LIMITE: si el servicio de correo no contesta, la petición de la persona no
      // se queda colgada (antes podía esperar para siempre y trabar la entrega).
      signal: AbortSignal.timeout(TIEMPO_CORREO_MS),
    });
  try {
    try {
      res = await enviar();
    } catch (primero) {
      if (correo.intentoUnico) throw primero;
      // C-CORREO-REINTENTO (24 nov 2026): un corte de red o de tiempo suelto no es un fallo del
      // correo. Se reintenta una vez; solo si el segundo intento también falla se anota el fallo
      // (antes un único corte dejaba el canario en rojo 24 horas y trancaba las publicaciones).
      console.error('correo: primer intento sin respuesta, se reintenta una vez', String(primero));
      res = await enviar();
    }
  } catch (e) {
    return falloDeSistema(
      env,
      `No se pudo hablar con el servicio de correo: ${String(e)}`,
      correo.para,
    );
  }
  const datos = (await res.json().catch(() => null)) as {
    success?: boolean;
    message_id?: string;
    error?: string;
    codigo?: string;
    code?: string;
    rebotados?: string[];
    enviados_hoy?: number;
    incluidos_por_dia?: number;
  } | null;
  if (!res.ok || !datos?.success) {
    const motivo = datos?.error ?? `El servicio de correo respondió ${res.status}.`;
    const codigo = datos?.codigo ?? datos?.code;
    // C-CORREO-CUPO: se acabó el cupo del día. Lo que no es indispensable espera a mañana.
    // C-CORREO-REENVIAR-PERDIDOS (13 dic 2026): lo indispensable ya no se pierde: queda como fallo del
    // sistema (el canario lo pinta de rojo) Y en la fila de aplazados, que lo manda primero apenas el
    // cupo se reinicia. La noche del 12 se perdieron así 38 confirmaciones y 2 avisos de cobro.
    if ((res.status === 429 || codigo === 'limite_alcanzado') && dbCentral) {
      if (prioridad !== 'indispensable')
        return guardarParaMañana(
          dbCentral,
          correo,
          tipo,
          prioridad,
          `Cupo del día agotado (${motivo})`,
        );
      // C-CORREO-FALLO-VENCE: también en la memoria de la instancia, como todo fallo del sistema.
      ultimoErrorCorreo = { cuando: new Date().toISOString(), motivo };
      await anotarFallo(env, 'sistema', motivo);
      return guardarParaMañana(
        dbCentral,
        correo,
        tipo,
        prioridad,
        `Cupo del día agotado (${motivo})`,
      );
    }
    if (datos?.rebotados?.length || esFalloDeDestinatario(motivo, codigo))
      return falloDeDestinatario(env, motivo, correo.para);
    return falloDeSistema(env, motivo, correo.para);
  }
  if (datos.rebotados?.length)
    // Un «enviado» no es un «llegó»: la dirección no existe. Se avisa, no se reintenta.
    return falloDeDestinatario(
      env,
      `Rebote permanente: ${datos.rebotados.join(', ')}`,
      correo.para,
    );
  // C-CORREO-HONESTO: el canario avisa ANTES de que se acabe el cupo diario (una vez por día).
  const hoy = new Date().toISOString().slice(0, 10);
  if (
    datos.enviados_hoy &&
    datos.incluidos_por_dia &&
    datos.enviados_hoy >= datos.incluidos_por_dia * CUPO_ALARMA &&
    cupoAvisadoEl !== hoy
  ) {
    cupoAvisadoEl = hoy;
    await anotarFallo(
      env,
      'cupo',
      `Van ${datos.enviados_hoy} de ${datos.incluidos_por_dia} correos del día.`,
    );
  }
  // C-CORREO-CUPO: cada envío queda contado por tipo, con lo que dice el servicio del día.
  if (dbCentral)
    await contarCorreo(
      dbCentral,
      tipo,
      'enviados',
      datos.enviados_hoy && datos.incluidos_por_dia
        ? { enviados: datos.enviados_hoy, incluidos: datos.incluidos_por_dia }
        : undefined,
    );
  return { ok: true, id: datos.message_id ?? '', rebotado: false };
}

/**
 * C-CORREO-CUPO: un correo que no sale hoy por el cupo. Los «normal» quedan en la fila de aplazados
 * (salen solos mañana); los «momento» se omiten. Los dos quedan contados. Si ni siquiera se puede
 * guardar, se cuenta como omitido y se dice en el registro: nunca se pierde en silencio.
 */
async function guardarParaMañana(
  db: D1Database,
  correo: Correo,
  tipo: string,
  prioridad: PrioridadCorreo,
  causa = 'El cupo diario de correo pasó del 80 %',
): Promise<ResultadoCorreo> {
  if (prioridad === 'normal' || prioridad === 'indispensable') {
    try {
      await db
        .prepare('INSERT INTO correos_aplazados (para, tipo, correo_json) VALUES (?, ?, ?)')
        .bind(correo.para.trim().toLowerCase(), tipo, JSON.stringify(correo))
        .run();
      await contarCorreo(db, tipo, 'aplazados');
      return {
        ok: false,
        motivo: `${causa}: sale solo mañana.`,
        rebotado: false,
        porCupo: 'aplazado',
      };
    } catch (e) {
      console.error('correo: no se pudo aplazar; queda omitido', tipo, String(e));
    }
  }
  await contarCorreo(db, tipo, 'omitidos');
  return { ok: false, motivo: `${causa}: no sale.`, rebotado: false, porCupo: 'omitido' };
}

/**
 * C-CORREO-CUPO: reloj «correos_aplazados». Mientras el día va por debajo de la mitad del cupo, manda
 * los aplazados más viejos (de a LOTE_APLAZADOS). Los que pasaron DIAS_APLAZADO días sin salir se
 * dan por vencidos y quedan contados como omitidos. Borra las cuentas de más de DIAS_CUENTAS días.
 */
export async function enviarCorreosAplazados(
  env: Env,
  db: D1Database,
): Promise<{ enviados: number; vencidos: number }> {
  const vencidos = await db
    .prepare(
      `DELETE FROM correos_aplazados WHERE creado_en < datetime('now', '-${DIAS_APLAZADO} days')
       RETURNING tipo`,
    )
    .all<{ tipo: string }>();
  for (const v of vencidos.results ?? []) await contarCorreo(db, `${v.tipo} (vencido)`, 'omitidos');
  await db
    .prepare(`DELETE FROM correo_cuentas WHERE dia < date('now', '-${DIAS_CUENTAS} days')`)
    .run();
  if (cupoPasado(await cupoDelDia(db), CUPO_VACIAR_APLAZADOS))
    return { enviados: 0, vencidos: vencidos.results?.length ?? 0 };
  const lote = await db
    // C-CORREO-REENVIAR-PERDIDOS: lo indispensable sale primero.
    .prepare(
      `SELECT id, correo_json FROM correos_aplazados
        ORDER BY (json_extract(correo_json, '$.prioridad') = 'indispensable') DESC, id LIMIT ?`,
    )
    .bind(LOTE_APLAZADOS)
    .all<{ id: number; correo_json: string }>();
  let enviados = 0;
  for (const f of lote.results ?? []) {
    // Se saca de la fila antes de mandarlo: si el cupo volvió a subir, enviarCorreo lo aplaza otra vez.
    await db.prepare('DELETE FROM correos_aplazados WHERE id = ?').bind(f.id).run();
    const correo = JSON.parse(f.correo_json) as Correo;
    const r = await enviarCorreo(env, correo);
    if (!r.ok && r.porCupo) break;
    if (r.ok) enviados += 1;
  }
  return { enviados, vencidos: vencidos.results?.length ?? 0 };
}

/**
 * Pieza «correo» del canario, leída de la base (vale en todas las instancias): «error» si hubo un
 * fallo del sistema en las últimas 24 horas o si el día pasó del 80 % del cupo. Los rebotes de
 * direcciones mal escritas no la ponen en rojo: se cuentan aparte.
 */
export async function saludCorreo(db: D1Database): Promise<{
  estado: 'ok' | 'error';
  fallos24h: number;
  ultimoFallo: string | null;
  cupoAlto: boolean;
  rebotes24h: number;
  enlaces24h: number;
  /** C-CORREO-REBOTES-CANARIO: la tasa de rebote de las últimas 24 h (ok, atrasado o error). */
  rebotes: EstadoRebotes;
  /** C-CORREO-CUPO: los totales del día (sin el detalle por tipo, que es del equipo). */
  hoy: Omit<CuentasCorreoDia, 'porTipo'> | null;
}> {
  // Una sola lectura: cada conteo baja por su índice (correo_fallos_tipo, correos_rebotados_creado y
  // confirmaciones_creada).
  const f = await db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM correo_fallos WHERE tipo = 'sistema' AND creado_en > datetime('now', '-1 day')) AS fallos,
        (SELECT MAX(creado_en) FROM correo_fallos WHERE tipo = 'sistema') AS ultimo,
        (SELECT COUNT(*) FROM correo_fallos WHERE tipo = 'cupo' AND creado_en >= date('now')) AS cupo,
        (SELECT COUNT(*) FROM correos_rebotados WHERE creado_en > datetime('now', '-1 day')) AS rebotes,
        (SELECT COUNT(*) FROM confirmaciones WHERE creada_en > datetime('now', '-1 day')) AS enlaces`,
    )
    .first<{
      fallos: number;
      ultimo: string | null;
      cupo: number;
      rebotes: number;
      enlaces: number;
    }>();
  const fallos24h = Number(f?.fallos ?? 0);
  const cupoAlto = Number(f?.cupo ?? 0) > 0;
  const rebotes24h = Number(f?.rebotes ?? 0);
  const enlaces24h = Number(f?.enlaces ?? 0);
  return {
    estado: fallos24h > 0 || cupoAlto ? 'error' : 'ok',
    fallos24h,
    ultimoFallo: f?.ultimo ?? null,
    cupoAlto,
    rebotes24h,
    enlaces24h,
    rebotes: estadoRebotes(rebotes24h, enlaces24h),
    hoy: await cuentasCorreoDia(db)
      .then((c) => ({
        dia: c.dia,
        proveedor: c.proveedor,
        enviados: c.enviados,
        aplazados: c.aplazados,
        omitidos: c.omitidos,
        pendientes: c.pendientes,
      }))
      .catch((e: unknown) => {
        console.error('salud: cuentas del correo', String(e));
        return null;
      }),
  };
}

export type EstadoRebotes = 'ok' | 'atrasado' | 'error';
/** Con menos enlaces que esto en 24 h, la tasa no dice nada (dos cuentas no hacen una alarma). */
export const MINIMO_ENLACES_TASA = 20;
/** Amarillo desde el 10 % de rebotes; rojo desde el 25 % (la reputación de divoox.com en peligro). */
export const TASA_REBOTE_AMARILLA = 0.1;
export const TASA_REBOTE_ROJA = 0.25;

/**
 * C-CORREO-REBOTES-CANARIO (23 nov 2026): direcciones que rebotaron en 24 h contra los enlaces de
 * confirmación que salieron. Con poco volumen, siempre «ok». Pieza pura.
 */
export function estadoRebotes(rebotes: number, enlaces: number): EstadoRebotes {
  const total = Math.max(enlaces, rebotes);
  if (total < MINIMO_ENLACES_TASA) return 'ok';
  const tasa = rebotes / total;
  if (tasa >= TASA_REBOTE_ROJA) return 'error';
  if (tasa >= TASA_REBOTE_AMARILLA) return 'atrasado';
  return 'ok';
}

export const escaparCorreo = (s: string): string => escapar(s);

function escapar(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

type Lengua = 'es' | 'en' | 'zh';
const en3 = (l: Lengua, es: string, en: string, zh: string) =>
  l === 'zh' ? zh : l === 'en' ? en : es;

/** Etiqueta del botón según la página a la que lleva el enlace (español, inglés o chino). */
function etiquetaBoton(url: string, l: Lengua): string {
  // C-CORREO-BOTON-CON-SU-NOMBRE: el enlace a la ficha de una app en la tienda dice qué app se
  // descarga. Antes decía «Abrir Divoox» aunque llevara a la tienda de Divoox Merchant.
  const ficha = limpiarDireccion(url);
  // La ficha entera o con parámetros detrás («&hl=es»): la de clientes es prefijo de las otras dos.
  const esFicha = (u?: string) => !!u && (ficha === u || ficha.startsWith(`${u}&`));
  if (esFicha(GOOGLE_PLAY.restaurantes) || esFicha(APP_STORE.restaurantes))
    return en3(l, 'Descargar Divoox Merchant', 'Get Divoox Merchant', '下载 Divoox Merchant');
  if (esFicha(GOOGLE_PLAY.driver) || esFicha(APP_STORE.driver))
    return en3(l, 'Descargar Divoox Driver', 'Get Divoox Driver', '下载 Divoox Driver');
  if (esFicha(GOOGLE_PLAY.cliente) || esFicha(APP_STORE.cliente))
    return en3(l, 'Descargar Divoox', 'Get Divoox', '下载 Divoox');
  const ruta = url.replace(/^https?:\/\/[^/]+/, '');
  // La app web de Merchant (el aviso de tienda sin señal lleva ahí).
  if (/^\/restaurant\/?$/.test(ruta))
    return en3(l, 'Abrir Divoox Merchant', 'Open Divoox Merchant', '打开 Divoox Merchant');
  if (ruta.includes('/confirm-email'))
    return en3(l, 'Confirmar mi correo', 'Confirm my email', '确认我的邮箱');
  if (ruta.includes('/reset-password'))
    return en3(l, 'Restablecer mi contraseña', 'Reset my password', '重设我的密码');
  // C-DOCS-VIDEO: el enlace al video de una guía.
  if (/^\/(es\/)?docs\/[^#]+#video$/.test(ruta))
    return en3(l, 'Ver el video', 'Watch the video', '观看视频');
  // C-CAMILA-ENLACE-GUIA: el enlace a una guía de Docs lleva el mismo texto que en el chat.
  if (/^\/(es\/)?docs\//.test(ruta))
    return en3(l, 'Ver la guía con capturas', 'See the guide with screenshots', '查看带截图的指南');
  // C-RECIBO-VIAJE: el enlace del recibo de un viaje.
  if (/^\/(es\/)?receipt\//.test(ruta))
    return en3(l, 'Ver mi recibo', 'View my receipt', '查看我的收据');
  if (ruta.includes('/team-invite')) return en3(l, 'Unirme al equipo', 'Join the team', '加入团队');
  if (ruta.includes('/app/order/'))
    return en3(l, 'Seguir mi pedido', 'Follow my order', '跟踪我的订单');
  if (/^\/t\//.test(ruta))
    return en3(l, 'Ver la conversación', 'Open the conversation', '查看对话');
  if (/\/tickets\//.test(ruta))
    return en3(l, 'Responder en el panel', 'Reply in the panel', '在后台回复');
  if (ruta.includes('/panel')) return en3(l, 'Abrir mi panel', 'Open my panel', '打开我的后台');
  // C-INVITAR-LIDER-UN-PASO: el enlace personal del líder abre Driver con su correo y su línea.
  if (ruta.includes('/driver/lead/'))
    return en3(l, 'Crear mi cuenta de líder', 'Create my leader account', '创建我的负责人账户');
  if (ruta.includes('/driver'))
    return en3(l, 'Abrir Divoox Driver', 'Open Divoox Driver', '打开 Divoox Driver');
  return en3(l, 'Abrir Divoox', 'Open Divoox', '打开 Divoox');
}

/**
 * C-CORREO-CHINO (22 dic 2026): un correo escrito en chino (Camila a una empresa de China) llega
 * marcado como inglés y se reconoce por su texto: al menos veinte caracteres chinos y más que letras
 * latinas. Solo se mira cuando el correo viene marcado como inglés (ver `aHtml`).
 */
function esCorreoEnChino(texto: string): boolean {
  const sinEnlaces = texto.replace(/https?:\/\/[!-~]+/g, '');
  const chinos = (sinEnlaces.match(/[\u3400-\u9fff]/g) ?? []).length;
  const latinas = (sinEnlaces.match(/[a-záéíóúñ]/gi) ?? []).length;
  return chinos >= 20 && chinos > latinas;
}

/**
 * Un enlace termina en el primer carácter que no es ASCII: así «（https://…）中标签» o «https://…。»
 * no se tragan la puntuación china ni la frase que sigue (C-CORREO-CHINO).
 */
const ENLACE = /https?:\/\/[!-~]+/g;
/** La dirección completa bajo el botón, por si el botón no se ve. */
const DIRECCION_DEBAJO =
  '<p style="margin:0 0 18px;font-size:12px;line-height:1.5;color:#666B73;word-break:break-all">URL</p>';
/** La dirección sin lo que la rodea en la frase: corta en «<», «>» o «"» y quita la puntuación final. */
const limpiarDireccion = (m: string): string =>
  m.split(/[<>"]/)[0]!.replace(/['`).,;:!?*\]}]+$/, '');

/** Sin idioma explícito: español si el texto tiene acentos, eñes o palabras típicas del español. */
function pareceEspanol(texto: string): boolean {
  return /[áéíóúñ¿¡]|\b(el|los|las|del|tu|tus|que|para|con|una|está|por)\b/i.test(texto);
}

/** Un párrafo de líneas «Etiqueta: valor» (detalle del pedido) se pinta como tabla limpia. */
function esDetalle(lineas: string[]): boolean {
  return lineas.length >= 2 && lineas.every((l) => /^[^:]{1,40}:\s.+$/.test(l));
}

/**
 * Plantilla de todos los correos (27 oct 2026, pedido de Richard: diseño serio). Logo real de la
 * marca, texto limpio, los enlaces como botón con etiqueta (y la dirección completa debajo, por si el
 * botón no se ve), los detalles en tabla y un pie con la empresa y el soporte. Sin franjas gruesas de
 * color ni adornos: borde fino y sombra suave, como en la web.
 */
export function aHtml(
  texto: string,
  idioma?: 'es' | 'en',
  imagen?: { url: string; alt: string },
): string {
  const limpio = texto.trim();
  // Solo un correo marcado como inglés puede ser chino: Camila manda así los suyos en chino
  // (camila/canales.ts). Un aviso interno en español que cita un mensaje en chino sigue en español.
  const zh = idioma === 'en' && esCorreoEnChino(limpio);
  const en = idioma ? idioma === 'en' : !pareceEspanol(limpio);
  const lengua: Lengua = zh ? 'zh' : en ? 'en' : 'es';
  // C-CORREO-ENLACE-UNA-VEZ: si la dirección ya quedó escrita en la frase de arriba, el botón no la
  // repite debajo (salía tres veces: en la frase, en el botón y bajo el botón).
  const boton = (crudo: string, yaEscrita = false) => {
    const url = escapar(crudo);
    const debajo = yaEscrita
      ? '<p style="margin:0 0 18px"></p>'
      : DIRECCION_DEBAJO.replace('URL', url);
    return `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:20px 0 8px"><tr><td style="background:#F20D20;border-radius:10px"><a href="${url}" style="display:inline-block;padding:14px 28px;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;font-family:Arial,Helvetica,sans-serif">${etiquetaBoton(crudo, lengua)}</a></td></tr></table>${debajo}`;
  };
  // C-ENLACE-EN-FRASE: la dirección que se queda escrita en una frase va como enlace. Se busca
  // sobre el texto sin escapar y se escapa cada trozo, para que la comilla, el «>» o la
  // puntuación que la cierran queden fuera del enlace.
  const enlazar = (linea: string) => {
    let html = '';
    let fin = 0;
    for (const m of linea.matchAll(ENLACE)) {
      const u = limpiarDireccion(m[0]);
      html += `${escapar(linea.slice(fin, m.index))}<a href="${escapar(u)}" style="color:#101010">${escapar(u)}</a>`;
      fin = m.index + u.length;
    }
    return html + escapar(linea.slice(fin));
  };
  const parrafo = (lineas: string[]) =>
    lineas.length
      ? `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#101010">${lineas.map(enlazar).join('<br>')}</p>`
      : '';
  const parrafos = limpio.split(/\n{2,}/).map((p) => {
    const lineas = p.trim().split('\n');
    if (esDetalle(lineas))
      return `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:6px 0 18px;border-collapse:collapse;width:100%">${lineas
        .map((l) => {
          const i = l.indexOf(':');
          const k = escapar(l.slice(0, i).trim());
          const v = escapar(l.slice(i + 1).trim());
          const total = /^total$/i.test(k);
          return `<tr><td style="padding:8px 0;border-bottom:1px solid #ECECEC;color:#666B73;font-size:15px${total ? ';font-weight:700;color:#101010' : ''}">${k}</td><td align="right" style="padding:8px 0;border-bottom:1px solid #ECECEC;font-size:15px${total ? ';font-weight:700' : ''}">${v}</td></tr>`;
        })
        .join('')}</table>`;
    // Cada enlace, esté solo en su línea o al final de una frase, se vuelve botón con su nombre;
    // el texto que lo acompaña queda como párrafo encima.
    let html = '';
    let texto: string[] = [];
    for (const linea of lineas) {
      const urls = linea.match(ENLACE);
      if (!urls) {
        texto.push(linea);
        continue;
      }
      // C-REZAGADOS: el enlace de baja de los recordatorios va discreto, en letra pequeña; nunca
      // como botón rojo (el botón del correo es el del paso que le falta a la persona).
      if (urls.length === 1 && urls[0]!.includes('/datos/reminders/off')) {
        html += parrafo(texto);
        texto = [];
        html += `<p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#666B73">${escapar(linea.replace(urls[0]!, '').trim())} <a href="${escapar(urls[0]!)}" style="color:#666B73">${en3(lengua, 'dejar de recibirlos', 'stop these reminders', '不再接收这些提醒')}</a></p>`;
        continue;
      }
      // El enlace entre paréntesis se va con sus paréntesis («（https://…）», «(https://…)»).
      const sinParentesis = linea
        .replace(/（\s*https?:\/\/[!-~]+?\s*）/g, '')
        .replace(/\(\s*https?:\/\/[!-'*-~]+\s*\)/g, '');
      // C-ENLACE-EN-FRASE: la dirección suelta solo se quita del texto cuando está sola al final,
      // tras «:» o «→» («Entra aquí: https://…»). Si es parte de la frase («El panel es https://…
      // Entra…», «企业面板是 https://…。»), se queda escrita y el botón sale igual debajo.
      const sueltos = sinParentesis.match(ENLACE) ?? [];
      const ultimo = sueltos[sueltos.length - 1] ?? '';
      const antes = sinParentesis.slice(0, sinParentesis.lastIndexOf(ultimo)).trimEnd();
      const despues = sinParentesis.slice(sinParentesis.lastIndexOf(ultimo) + ultimo.length);
      const soloAlFinal =
        sueltos.length <= 1 &&
        /^[\s.,;!?。，；！？]*$/.test(despues) &&
        (!antes || /[:：→]$/.test(antes));
      const resto = sinParentesis
        .replace(ENLACE, (m) => (soloAlFinal ? '' : m))
        // Sin el enlace no quedan paréntesis vacíos («企业面板（）中…», «el panel () abre…»).
        .replace(/（\s*）|\(\s*\)/g, '')
        .replace(/ {2,}/g, ' ')
        // La etiqueta del enlace a una guía ya va en su botón: no se repite encima.
        .replace(
          /(Ver la guía con capturas|See the guide with screenshots|Ver el video|Watch the video) →/g,
          '',
        )
        .trim();
      if (resto) texto.push(resto);
      html += parrafo(texto);
      texto = [];
      for (const u of urls) {
        const d = limpiarDireccion(u);
        html += boton(d, !soloAlFinal && resto.includes(d));
      }
    }
    return html + parrafo(texto);
  });
  if (imagen && parrafos.length)
    parrafos.splice(
      1,
      0,
      `<img src="${escapar(imagen.url)}" alt="${escapar(imagen.alt)}" width="500" style="display:block;width:100%;max-width:500px;height:auto;border:0;border-radius:10px;margin:0 0 18px">`,
    );
  return envolverCorreo(parrafos.join(''), en, zh);
}

/** La envoltura de marca de todos los correos (logo, tarjeta blanca y pie), con el cuerpo ya en HTML. */
export function envolverCorreo(cuerpo: string, en: boolean, zh = false): string {
  const pie = zh
    ? `需要帮助？<a href="https://${DOMINIO_PUBLICO}/support" style="color:#101010">${DOMINIO_PUBLICO}/support</a>`
    : en
      ? `Need help? <a href="https://${DOMINIO_PUBLICO}/support" style="color:#101010">${DOMINIO_PUBLICO}/support</a>`
      : `¿Necesitas ayuda? <a href="https://${DOMINIO_PUBLICO}/es/support" style="color:#101010">${DOMINIO_PUBLICO}/support</a>`;
  const anio = new Date().getUTCFullYear();
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${MARCA.nombre}</title></head><body style="margin:0;padding:0;background:#F4F4F4;font-family:Arial,Helvetica,sans-serif;color:#101010"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F4F4F4"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px"><tr><td style="padding:0 0 20px"><img src="https://${DOMINIO_PUBLICO}/marca/divoox-logo-correo.png" width="160" height="39" alt="${MARCA.nombre}" style="display:block;border:0"></td></tr><tr><td style="background:#FFFFFF;border:1px solid #E6E6E6;border-radius:12px;padding:32px 28px">${cuerpo}</td></tr><tr><td style="padding:20px 8px 0;font-size:12px;line-height:1.7;color:#666B73;text-align:center">${pie}<br>© ${anio} ${MARCA.empresa} · <a href="https://${DOMINIO_PUBLICO}" style="color:#666B73">${DOMINIO_PUBLICO}</a></td></tr></table></td></tr></table></body></html>`;
}
