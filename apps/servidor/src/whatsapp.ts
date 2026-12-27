import type { Env } from './env';
import { OMITIDO_EN_PRUEBAS, esOmitido, exigirAutorizado, puedeSalir } from './destinosDePruebas';
import { nuevoId } from './cripto';
import { TEXTO_CODIGO_WHATSAPP, prefijoDestino } from './comunicaciones';
import { TIPO_OMITIDO, smsConfigurado, twilio } from './sms';
import { motivoSeguro } from './smsMasivo';

/**
 * C-CODIGO-WHATSAPP (23 nov 2026, decisión de Richard por Gerencia): el código de verificación sale
 * PRIMERO por WhatsApp; el SMS queda de respaldo. Dos adaptadores intercambiables, elegidos con
 * WHATSAPP_PROVEEDOR:
 *  - «meta» (de fábrica): la API de la nube de WhatsApp de Meta, directo, sin intermediario. Plantilla
 *    de AUTENTICACIÓN (META_WHATSAPP_PLANTILLA, de fábrica «divoox_codigo», en «es» y «en») con el botón
 *    «Copiar código»: el código va en el cuerpo y en el botón.
 *  - «twilio»: WhatsApp por Twilio (plantilla aprobada en Twilio, una por idioma), por si Meta directo
 *    se traba.
 * Nace APAGADO (WHATSAPP_ENCENDIDO=si y las credenciales del proveedor). Cada envío queda en
 * sms_enviados con proveedor «whatsapp_meta» o «whatsapp_twilio» (tipo del mensaje, estado y referencia),
 * así el gasto y los topes se cuentan igual que los SMS. El token nunca se escribe en el código.
 *
 * Qué NO tocar: el presupuesto del canal, la dirección fija de Meta (solo localhost para el simulador)
 * y que un fallo de WhatsApp pase al SMS de respaldo en vez de dejar a la persona sin código.
 */
const META_REAL = 'https://graph.facebook.com';
const VERSION_META = 'v25.0';
const TIEMPO_MS = 10_000;
/** C-CODIGO-CANALES: lo que cuesta un código por WhatsApp (autenticación, el país más caro que usamos). */
export const COSTO_WHATSAPP_USD = 0.018;
/** Presupuesto diario del canal WhatsApp (se cambia con WHATSAPP_PRESUPUESTO_DIA_USD). */
export const PRESUPUESTO_WHATSAPP_DIA_USD = 10;
export const PROVEEDORES_WHATSAPP = ['whatsapp_meta', 'whatsapp_twilio'] as const;

export let ultimoErrorWhatsapp: { cuando: string; motivo: string } | null = null;
/**
 * C-CANARIO-WHATSAPP-UN-FALLO (18 dic 2026): las personas distintas cuyo envío Meta rechazó SEGUIDO
 * en este proceso, sin un envío aceptado en medio. Un rechazo suelto («Something went wrong», fallo
 * pasajero de Meta) no pone la pieza en rojo: hacen falta FALLOS_SEGUIDOS_AVERIA personas.
 * `ultimoErrorWhatsapp` queda solo como diagnóstico (cuándo y por qué fue el último).
 */
const personasConEnvioRechazado = new Set<string>();
export const whatsappRechazaSeguido = () =>
  personasConEnvioRechazado.size >= FALLOS_SEGUIDOS_AVERIA;
/** Solo para pruebas. */
export function olvidarErrorWhatsapp() {
  ultimoErrorWhatsapp = null;
  personasConEnvioRechazado.clear();
}

export const proveedorWhatsapp = (env: Env): 'meta' | 'twilio' =>
  env.WHATSAPP_PROVEEDOR === 'twilio' ? 'twilio' : 'meta';

/** Configurado: las credenciales del proveedor elegido. */
export function whatsappConfigurado(env: Env): boolean {
  if (proveedorWhatsapp(env) === 'twilio')
    return Boolean(
      smsConfigurado(env) &&
      env.TWILIO_WHATSAPP_FROM &&
      env.TWILIO_WHATSAPP_PLANTILLA_ES &&
      env.TWILIO_WHATSAPP_PLANTILLA_EN,
    );
  return Boolean(env.META_WHATSAPP_TOKEN && env.META_WHATSAPP_PHONE_ID);
}
/** Encendido de verdad: el interruptor y las credenciales. Uno solo no basta. */
export const whatsappEncendido = (env: Env) =>
  env.WHATSAPP_ENCENDIDO === 'si' && whatsappConfigurado(env);

/** A qué países sale el código por WhatsApp (de fábrica Estados Unidos y Venezuela). */
export function whatsappDestinoPermitido(env: Env, para: string): boolean {
  return (env.WHATSAPP_PREFIJOS ?? '+1,+58')
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.startsWith('+'))
    .some((p) => para.startsWith(p));
}

export function presupuestoWhatsappDia(env: Env): number {
  const n = Number(env.WHATSAPP_PRESUPUESTO_DIA_USD);
  return env.WHATSAPP_PRESUPUESTO_DIA_USD && Number.isFinite(n) && n >= 0 && n <= 100_000
    ? n
    : PRESUPUESTO_WHATSAPP_DIA_USD;
}

function baseMeta(env: Env) {
  try {
    const o = new URL(env.META_WHATSAPP_API_URL ?? META_REAL);
    return o.hostname === 'localhost' || o.hostname === '127.0.0.1' ? o.origin : META_REAL;
  } catch {
    return META_REAL;
  }
}

/** El mensaje de Meta: plantilla de autenticación con el código en el cuerpo y en «Copiar código». */
export function cuerpoMeta(env: Env, para: string, codigo: string, idioma: 'es' | 'en') {
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: para.replace(/\D/g, ''),
    type: 'template',
    template: {
      name: env.META_WHATSAPP_PLANTILLA ?? 'divoox_codigo',
      language: { code: idioma },
      components: [
        { type: 'body', parameters: [{ type: 'text', text: codigo }] },
        {
          type: 'button',
          sub_type: 'url',
          index: '0',
          parameters: [{ type: 'text', text: codigo }],
        },
      ],
    },
  };
}

async function enviarPorMeta(env: Env, para: string, codigo: string, idioma: 'es' | 'en') {
  await exigirAutorizado(env, 'numero', para);
  const version = /^v\d+\.\d+$/.test(env.META_WHATSAPP_VERSION ?? '')
    ? env.META_WHATSAPP_VERSION!
    : VERSION_META;
  const res = await fetch(
    `${baseMeta(env)}/${version}/${encodeURIComponent(env.META_WHATSAPP_PHONE_ID ?? '')}/messages`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.META_WHATSAPP_TOKEN}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(cuerpoMeta(env, para, codigo, idioma)),
      signal: AbortSignal.timeout(TIEMPO_MS),
    },
  );
  const r = (await res.json().catch(() => null)) as {
    messages?: { id?: string }[];
    error?: { message?: string; code?: number };
  } | null;
  const id = r?.messages?.[0]?.id;
  if (!res.ok || !id)
    throw new Error(
      `Meta WhatsApp: ${r?.error?.code ?? res.status} ${r?.error?.message ?? 'sin identificador'}`,
    );
  return id;
}

function enviarPorTwilio(env: Env, para: string, codigo: string, idioma: 'es' | 'en') {
  return twilio(env, 'Messages', {
    To: `whatsapp:${para}`,
    From: `whatsapp:${env.TWILIO_WHATSAPP_FROM}`,
    ContentSid: (idioma === 'en'
      ? env.TWILIO_WHATSAPP_PLANTILLA_EN
      : env.TWILIO_WHATSAPP_PLANTILLA_ES)!,
    ContentVariables: JSON.stringify({ '1': codigo }),
  });
}

/**
 * Manda el código por WhatsApp. Devuelve la referencia del mensaje (wamid) si el proveedor lo aceptó, o null. Nunca lanza: un fallo queda
 * anotado (sms_enviados y el canario) y quien llama pasa al SMS de respaldo.
 */
export async function enviarCodigoWhatsapp(
  env: Env,
  db: D1Database,
  a: { usuarioId: string; para: string; codigo: string; idioma: 'es' | 'en' },
): Promise<string | null> {
  const proveedor = proveedorWhatsapp(env);
  const nombre = proveedor === 'twilio' ? 'whatsapp_twilio' : 'whatsapp_meta';
  const id = nuevoId();
  try {
    const referencia =
      proveedor === 'twilio'
        ? await enviarPorTwilio(env, a.para, a.codigo, a.idioma)
        : await enviarPorMeta(env, a.para, a.codigo, a.idioma);
    await db
      .prepare(
        "INSERT INTO sms_enviados (id, usuario_id, pedido_id, tipo, estado, proveedor, referencia, texto, prefijo_destino) VALUES (?, ?, NULL, 'codigo_telefono', 'enviado', ?, ?, ?, ?)",
      )
      // C-HISTORIAL-COMUNICACIONES: en la ficha se ve que salió el código, nunca el código.
      // C-GASTOS-ENVIOS: el prefijo del destino da la tarifa de Meta por país.
      .bind(id, a.usuarioId, nombre, referencia, TEXTO_CODIGO_WHATSAPP, prefijoDestino(a.para))
      .run();
    ultimoErrorWhatsapp = null;
    personasConEnvioRechazado.clear();
    return referencia;
  } catch (e) {
    const motivo = String(e);
    // C-PRUEBAS-SOLO-AUTORIZADOS: omitido en pruebas no es un rechazo de Meta ni una avería.
    const omitido = esOmitido(e);
    if (!omitido) {
      ultimoErrorWhatsapp = { cuando: new Date().toISOString(), motivo };
      personasConEnvioRechazado.add(a.usuarioId);
      console.error('whatsapp:', motivo);
    }
    await db
      .prepare(
        'INSERT INTO sms_enviados (id, usuario_id, pedido_id, tipo, estado, proveedor, texto, prefijo_destino, entrega_error) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?)',
      )
      // C-CODIGO-LLEGA: la causa real queda en la fila (sin números ni llaves).
      .bind(
        id,
        a.usuarioId,
        omitido ? `${TIPO_OMITIDO}codigo_telefono` : 'codigo_telefono',
        omitido ? 'omitido' : 'error',
        omitido ? null : nombre,
        TEXTO_CODIGO_WHATSAPP,
        omitido ? null : prefijoDestino(a.para),
        motivoSeguro(e instanceof Error ? e.message : motivo),
      )
      .run()
      .catch((x: unknown) => console.error('whatsapp: no se pudo anotar el fallo', String(x)));
    return null;
  }
}

/** Segundos que se espera el «delivered» de un código por WhatsApp antes de mandarlo por SMS. */
export const SEGUNDOS_ENTREGA_WHATSAPP = 30;

/**
 * C-WHATSAPP-ENTREGA (23 nov 2026, Gerencia): WhatsApp se da por bueno SOLO con entregas vistas.
 * Mientras haya avería, el código sale directo por SMS; a la media hora se vuelve a intentar UNA vez
 * por WhatsApp.
 *
 * C-WHATSAPP-AVERIA-REAL (6 dic 2026, Gerencia) — todos los países. Un solo mensaje que no llega a UN
 * destinatario no es avería del canal: un código a un número sin WhatsApp (Meta 131026 «Message
 * undeliverable») o un «sent» viejo sin «delivered» (el celular sin conexión, normal en Venezuela)
 * pusieron la salud en 503 y frenaron toda publicación. Ahora, mirando los WhatsApp de la última media
 * hora del más nuevo al más viejo:
 * - una entrega vista («delivered» o «read») dice que el canal anda: no hay avería;
 * - un envío rechazado (estado «error»), un «failed» (del destinatario o del canal) o un «sent» sin
 *   entregar pasados SEGUNDOS_ENTREGA_WHATSAPP cuentan como UNA persona fallida; la avería se declara
 *   solo con FALLOS_SEGUIDOS_AVERIA personas distintas seguidas (así también se ve un webhook caído:
 *   nada llega a «delivered»);
 * - lo que todavía está dentro de su espera no dice nada.
 *
 * C-CANARIO-WHATSAPP-UN-FALLO (18 dic 2026, 14:19 UTC en producción) — todos los países. Antes, la
 * primera fila «error» (y todo «failed» que no fuera del destinatario) era avería enseguida: un solo
 * «Something went wrong» pasajero de Meta, con el mismo código ya entregado por SMS un segundo después,
 * puso la pieza `whatsapp` en rojo y la página pública de estado en «Rendimiento degradado» hasta el
 * siguiente WhatsApp entregado. Una caída real sigue en rojo: varias personas seguidas, o el número que
 * no responde en Meta (numeroWhatsappVivo, credenciales vencidas).
 * El código de esa persona igual sale por SMS de respaldo (anotarEstadosWhatsapp y el reloj); lo que
 * cambia es que los demás siguen recibiendo por WhatsApp.
 */
export const FALLOS_SEGUIDOS_AVERIA = 3;
/**
 * Códigos de la Cloud API de Meta que son problema del número que recibe, no del canal (lista pública
 * de códigos de error de WhatsApp Cloud API): 131026 mensaje no entregable (sin WhatsApp, versión
 * vieja, no aceptó los términos), 131021 destinatario igual al remitente, 131030 número fuera de la
 * lista permitida, 131047 fuera de la ventana de 24 horas de esa persona, 131049 Meta no lo entregó a
 * esa persona (tope por persona), 131050 la persona dejó de recibir mensajes de la empresa y 130472
 * número dentro de un experimento de Meta.
 */
export const CODIGOS_META_DEL_DESTINATARIO = new Set([
  '131026',
  '131021',
  '131030',
  '131047',
  '131049',
  '131050',
  '130472',
]);
/** El código de Meta va al principio de entrega_error («131026 Message undeliverable»). */
export const fallaDelDestinatario = (entregaError: string | null | undefined) =>
  CODIGOS_META_DEL_DESTINATARIO.has(/^\s*(\d+)/.exec(entregaError ?? '')?.[1] ?? '');

type FilaEntrega = {
  estado: string;
  entrega: string | null;
  entrega_error: string | null;
  quien: string;
  viejo: number;
};
export function averiaEnEntregas(filas: FilaEntrega[]): boolean {
  const personas = new Set<string>();
  for (const f of filas) {
    if (f.entrega === 'delivered' || f.entrega === 'read') return false;
    // C-CANARIO-WHATSAPP-UN-FALLO: un rechazo o un «failed» es UNA persona más, nunca avería sola.
    if (f.estado !== 'error' && f.entrega !== 'failed' && Number(f.viejo) !== 1) continue;
    personas.add(f.quien);
    if (personas.size >= FALLOS_SEGUIDOS_AVERIA) return true;
  }
  return false;
}

export async function whatsappConAveria(db: D1Database): Promise<boolean> {
  const r = await db
    .prepare(
      `SELECT estado, entrega, entrega_error, COALESCE(usuario_id, id) AS quien,
              creado_en < datetime('now', '-${SEGUNDOS_ENTREGA_WHATSAPP} seconds') AS viejo
         FROM sms_enviados WHERE proveedor IN ('whatsapp_meta','whatsapp_twilio')
          AND creado_en >= datetime('now', '-30 minutes') ORDER BY creado_en DESC, rowid DESC LIMIT 50`,
    )
    .all<FilaEntrega>()
    .catch(() => null);
  return averiaEnEntregas(r?.results ?? []);
}

/** C-WHATSAPP-ENTREGA: la firma del aviso de Meta (X-Hub-Signature-256 = sha256 HMAC del cuerpo crudo). */
export async function firmaMetaValida(
  secreto: string | undefined,
  cuerpo: string,
  cabecera: string | undefined,
): Promise<boolean> {
  if (!secreto || !cabecera?.startsWith('sha256=')) return false;
  const llave = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secreto),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const firma = new Uint8Array(
    await crypto.subtle.sign('HMAC', llave, new TextEncoder().encode(cuerpo)),
  );
  const esperada = [...firma].map((b) => b.toString(16).padStart(2, '0')).join('');
  const dada = cabecera.slice('sha256='.length).toLowerCase();
  if (dada.length !== esperada.length) return false;
  let diferencia = 0;
  for (let i = 0; i < esperada.length; i++)
    diferencia |= esperada.charCodeAt(i) ^ dada.charCodeAt(i);
  return diferencia === 0;
}

export type EstadoEntrega = 'sent' | 'delivered' | 'read' | 'failed';
type AvisoMeta = {
  entry?: {
    changes?: {
      field?: string;
      value?: {
        statuses?: {
          id?: string;
          status?: string;
          errors?: { code?: number; title?: string; message?: string }[];
        }[];
      };
    }[];
  }[];
};

/**
 * C-WHATSAPP-ENTREGA: anota en sms_enviados cada estado que manda Meta (sent → delivered → read, o
 * failed con su código de error). Un estado nunca retrocede. Devuelve las referencias que fallaron
 * (para mandar el código por SMS enseguida).
 */
export async function anotarEstadosWhatsapp(db: D1Database, aviso: AvisoMeta): Promise<string[]> {
  const fallidas: string[] = [];
  const orden = new Map<string, number>([
    ['sent', 1],
    ['delivered', 2],
    ['read', 3],
    ['failed', 4],
  ]);
  for (const entrada of aviso.entry ?? [])
    for (const cambio of entrada.changes ?? [])
      for (const e of cambio.value?.statuses ?? []) {
        const estado = e.status as EstadoEntrega;
        const rango = orden.get(String(estado));
        if (!e.id || !rango) continue;
        const err = e.errors?.[0];
        const motivo = err
          ? `${err.code ?? ''} ${err.title ?? err.message ?? ''}`.trim().slice(0, 200)
          : null;
        // C-ENTREGA-NO-RETROCEDE (3 dic 2026): un «failed» que llega después de «delivered» o «read» no
        // pisa la entrega: el mensaje llegó y Meta lo cobró. Tampoco dispara el SMS de respaldo.
        const r = await db
          .prepare(
            `UPDATE sms_enviados SET entrega = ?1, entrega_error = COALESCE(?2, entrega_error), entrega_en = datetime('now')
              WHERE referencia = ?3 AND proveedor IN ('whatsapp_meta','whatsapp_twilio')
                AND (CASE COALESCE(entrega,'') WHEN 'sent' THEN 1 WHEN 'delivered' THEN 2 WHEN 'read' THEN 3 WHEN 'failed' THEN 4 ELSE 0 END) < ?4
                AND NOT (?1 = 'failed' AND COALESCE(entrega,'') IN ('delivered','read'))`,
          )
          .bind(estado, motivo, e.id, rango)
          .run();
        if (estado === 'failed' && !Number(r.meta?.changes ?? 0)) continue;
        if (estado === 'failed') {
          fallidas.push(e.id);
          console.error('whatsapp: Meta no entregó el código', motivo ?? '');
        }
      }
  return fallidas;
}

/**
 * C-CODIGO-WHATSAPP: el canario comprueba el propio número en Meta
 * (`GET /<version>/<META_WHATSAPP_PHONE_ID>?fields=verified_name,code_verification_status`), porque con
 * este token la consulta de plantillas da error de permisos. Recuerda el resultado cinco minutos para no
 * llamar a Meta en cada vuelta del canario. Con Twilio no hay nada que mirar: vale el último envío.
 */
const MEMORIA_NUMERO_MS = 5 * 60_000;
let numeroComprobado: { cuando: number; ok: boolean; motivo: string } | null = null;
/** Solo para pruebas. */
export function olvidarNumeroComprobado() {
  numeroComprobado = null;
}
export async function numeroWhatsappVivo(
  env: Env,
  ahora = Date.now(),
): Promise<{ ok: boolean; motivo: string }> {
  if (proveedorWhatsapp(env) !== 'meta') return { ok: true, motivo: 'twilio' };
  if (numeroComprobado && ahora - numeroComprobado.cuando < MEMORIA_NUMERO_MS)
    return numeroComprobado;
  const version = /^v\d+\.\d+$/.test(env.META_WHATSAPP_VERSION ?? '')
    ? env.META_WHATSAPP_VERSION!
    : VERSION_META;
  let r: { ok: boolean; motivo: string };
  try {
    const res = await fetch(
      `${baseMeta(env)}/${version}/${encodeURIComponent(env.META_WHATSAPP_PHONE_ID ?? '')}?fields=verified_name,code_verification_status`,
      {
        headers: { authorization: `Bearer ${env.META_WHATSAPP_TOKEN}` },
        signal: AbortSignal.timeout(5_000),
      },
    );
    const d = (await res.json().catch(() => null)) as {
      verified_name?: string;
      error?: { message?: string; code?: number };
    } | null;
    r =
      res.ok && d?.verified_name
        ? { ok: true, motivo: d.verified_name }
        : { ok: false, motivo: `Meta ${d?.error?.code ?? res.status} ${d?.error?.message ?? ''}` };
  } catch (e) {
    r = { ok: false, motivo: String(e) };
  }
  if (!r.ok) console.error('whatsapp: el número no responde en Meta', r.motivo);
  numeroComprobado = { cuando: ahora, ...r };
  return r;
}

/**
 * C-CODIGO-LLEGA (6 dic 2026, urgente de Richard): el número oficial de WhatsApp de Divoox, el que
 * recibe los mensajes por el aviso de Meta. «Verificar por WhatsApp» abre un chat hacia él.
 * Primero la variable WHATSAPP_NUMERO_OFICIAL (solo dígitos); si no está, el que dice Meta para
 * META_WHATSAPP_PHONE_ID (`display_phone_number`, recordado una hora). Sin ninguno: null y el botón no
 * sale (nunca se abre un chat hacia un número que no nos llega).
 */
const MEMORIA_OFICIAL_MS = 60 * 60_000;
let numeroOficial: { cuando: number; numero: string | null } | null = null;
/** Solo para pruebas. */
export function olvidarNumeroOficial() {
  numeroOficial = null;
}
export async function numeroOficialWhatsapp(env: Env, ahora = Date.now()): Promise<string | null> {
  const fijo = (env.WHATSAPP_NUMERO_OFICIAL ?? '').replace(/\D/g, '');
  if (fijo.length >= 8 && fijo.length <= 15) return fijo;
  if (!whatsappConfigurado(env) || proveedorWhatsapp(env) !== 'meta') return null;
  if (numeroOficial && ahora - numeroOficial.cuando < MEMORIA_OFICIAL_MS)
    return numeroOficial.numero;
  const version = /^v\d+\.\d+$/.test(env.META_WHATSAPP_VERSION ?? '')
    ? env.META_WHATSAPP_VERSION!
    : VERSION_META;
  let numero: string | null = null;
  try {
    const res = await fetch(
      `${baseMeta(env)}/${version}/${encodeURIComponent(env.META_WHATSAPP_PHONE_ID ?? '')}?fields=display_phone_number`,
      {
        headers: { authorization: `Bearer ${env.META_WHATSAPP_TOKEN}` },
        signal: AbortSignal.timeout(5_000),
      },
    );
    const d = (await res.json().catch(() => null)) as { display_phone_number?: string } | null;
    const digitos = String(d?.display_phone_number ?? '').replace(/\D/g, '');
    numero = res.ok && digitos.length >= 8 && digitos.length <= 15 ? digitos : null;
    if (!numero) console.error('whatsapp: Meta no dio el número oficial', res.status);
  } catch (e) {
    console.error('whatsapp: no se pudo leer el número oficial', String(e));
  }
  // Un fallo se recuerda solo un minuto: se vuelve a intentar pronto.
  numeroOficial = { cuando: numero ? ahora : ahora - MEMORIA_OFICIAL_MS + 60_000, numero };
  return numero;
}

/**
 * C-WHATSAPP-ENTRANTE (25 nov 2026): un mensaje de SESIÓN (texto libre, sin plantilla) por la API de
 * Meta. Meta solo lo deja salir dentro de las 24 horas desde el último mensaje de la persona; esa
 * ventana la comprueba quien llama (camila/canales.ts). Solo con Meta (Twilio no lo tiene aquí).
 */
export async function enviarTextoWhatsapp(
  env: Env,
  para: string,
  texto: string,
): Promise<{ ok: boolean; motivo?: string; referencia?: string }> {
  if (!whatsappConfigurado(env) || proveedorWhatsapp(env) !== 'meta')
    return { ok: false, motivo: 'sin_proveedor' };
  if (!(await puedeSalir(env, 'numero', para))) return { ok: false, motivo: OMITIDO_EN_PRUEBAS };
  const version = /^v\d+\.\d+$/.test(env.META_WHATSAPP_VERSION ?? '')
    ? env.META_WHATSAPP_VERSION!
    : VERSION_META;
  try {
    const res = await fetch(
      `${baseMeta(env)}/${version}/${encodeURIComponent(env.META_WHATSAPP_PHONE_ID ?? '')}/messages`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${env.META_WHATSAPP_TOKEN}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: para.replace(/\D/g, ''),
          type: 'text',
          text: { preview_url: false, body: texto.slice(0, 4000) },
        }),
        signal: AbortSignal.timeout(TIEMPO_MS),
      },
    );
    const r = (await res.json().catch(() => null)) as {
      messages?: { id?: string }[];
      error?: { message?: string; code?: number };
    } | null;
    const id = r?.messages?.[0]?.id;
    if (!res.ok || !id) {
      const motivo = `meta ${r?.error?.code ?? res.status} ${r?.error?.message ?? ''}`.trim();
      console.error('whatsapp: la respuesta de sesión no salió', motivo);
      return { ok: false, motivo: motivo.slice(0, 200) };
    }
    return { ok: true, referencia: id };
  } catch (e) {
    console.error('whatsapp: la respuesta de sesión no salió', String(e));
    return { ok: false, motivo: String(e).slice(0, 200) };
  }
}

/**
 * C-CODIGOS-AVISO (12 dic 2026): pieza del canario. En rojo si Meta rechazó algún mensaje por el pago
 * de la cuenta (error 131042, «Business eligibility payment issue») en las últimas 2 horas. El 12 dic
 * pasó siete horas así sin que nadie se enterara. Lee por el índice sms_enviados_dia.
 */
export const ERROR_META_PAGO = '131042';
export async function saludPagoWhatsapp(db: D1Database): Promise<'ok' | 'error'> {
  const f = await db
    .prepare(
      `SELECT 1 AS si FROM sms_enviados WHERE creado_en >= datetime('now', '-2 hours')
          AND proveedor IN ('whatsapp_meta', 'whatsapp_twilio') AND entrega_error LIKE ?1 LIMIT 1`,
    )
    .bind(`${ERROR_META_PAGO}%`)
    .first<{ si: number }>();
  return f ? 'error' : 'ok';
}
