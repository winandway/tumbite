import { rutaPanelGerente } from '@tumbite/compartido';
import { puedeSalir } from './destinosDePruebas';
import type { Env } from './env';
import { AVISO, envioAvisoEnMeta, plantillaAviso, textoAviso } from './whatsappPlantillasAvisos';

/**
 * C-AGENTE-SOLO-CELULAR (30 nov 2026, Richard por Gerencia: «los agentes solo tienen celular») —
 * todos los países. El Agente Divoox entra SOLO con su celular: número, código por WhatsApp y su PIN
 * de 4 números. El correo es opcional.
 *
 * La tabla `agentes` ya existe en producción con `correo NOT NULL UNIQUE` (cambiarlo pide rehacer la
 * tabla). Un agente sin correo guarda una dirección INTERNA, única e imposible de entregar (dominio
 * `.invalid`, RFC 2606): nunca se le manda nada ahí ni se muestra.
 */
const DOMINIO_INTERNO = '@agentes.divoox.invalid';

export const correoInterno = (agenteId: string) => `sin-correo+${agenteId}${DOMINIO_INTERNO}`;
export const esCorreoInterno = (correo: string | null | undefined) =>
  String(correo ?? '').endsWith(DOMINIO_INTERNO);

/** El enlace del panel del agente en su idioma. */
export const enlaceAgente = (idioma: 'es' | 'en') =>
  `https://divoox.com${rutaPanelGerente(idioma)}`;

/** El mensaje de bienvenida (el mismo texto de la plantilla), para mandarlo a mano si hace falta. */
export function mensajeBienvenida(nombre: string, ciudad: string, idioma: 'es' | 'en') {
  const p = plantillaAviso(AVISO.agenteBienvenida, idioma);
  return textoAviso(p, [nombre.split(' ')[0] ?? nombre, ciudad]);
}

/** Enlace de WhatsApp que abre el chat con ese número y el mensaje ya escrito (envío a mano). */
export function enlaceWhatsappA(telefono: string, mensaje: string) {
  return `https://wa.me/${telefono.replace(/\D/g, '')}?text=${encodeURIComponent(mensaje)}`;
}

/** La bienvenida para mandarla a mano (sin enviar nada): cuando su panel ya existía. */
export function bienvenidaManual(
  nombre: string,
  telefono: string | null,
  idioma: 'es' | 'en',
  ciudad: string,
): Bienvenida {
  const mensaje = mensajeBienvenida(nombre, ciudad, idioma);
  return {
    enviado: false,
    mensaje,
    enlace: enlaceAgente(idioma),
    whatsapp: telefono ? enlaceWhatsappA(telefono, mensaje) : null,
  };
}

export type Bienvenida = {
  /** true si salió sola por WhatsApp (plantilla aprobada por Meta). */
  enviado: boolean;
  mensaje: string;
  enlace: string;
  whatsapp: string | null;
};

/**
 * Le manda la bienvenida por WhatsApp con la plantilla de utilidad. Si Meta todavía no la aprobó (o
 * WhatsApp no está encendido), no sale nada y el panel muestra el mensaje con «Copiar mensaje para
 * WhatsApp» y el botón que abre el chat (C-AGENTE-SOLO-CELULAR). Nunca lanza.
 */
export async function bienvenidaAgente(
  env: Env | undefined,
  db: D1Database,
  a: {
    nombre: string;
    telefono: string | null;
    idioma: 'es' | 'en';
    ciudad: string;
    /** C-ENTREGA-NO-RETROCEDE: la cuenta de la persona, para dejar la fila del envío en su historial. */
    usuarioId?: string | null;
    agenteId?: string;
  },
): Promise<Bienvenida> {
  const mensaje = mensajeBienvenida(a.nombre, a.ciudad, a.idioma);
  const base = {
    mensaje,
    enlace: enlaceAgente(a.idioma),
    whatsapp: a.telefono ? enlaceWhatsappA(a.telefono, mensaje) : null,
  };
  if (!a.telefono || !env?.META_WHATSAPP_TOKEN || !env.META_WHATSAPP_PHONE_ID)
    return { enviado: false, ...base };
  if (env.WHATSAPP_PROVEEDOR === 'twilio' || env.WHATSAPP_ENCENDIDO !== 'si')
    return { enviado: false, ...base };
  try {
    const def = plantillaAviso(AVISO.agenteBienvenida, a.idioma);
    const wf = await import('./whatsappFalta');
    if (!wf.plantillaUsable(await wf.estadoDePlantilla(db, def)))
      return { enviado: false, ...base };
    if (!(await puedeSalir(env, 'numero', a.telefono))) return { enviado: false, ...base };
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
        body: JSON.stringify(
          envioAvisoEnMeta(def, a.telefono, [a.nombre.split(' ')[0] ?? a.nombre, a.ciudad]),
        ),
        signal: AbortSignal.timeout(8_000),
      },
    );
    const j = (await res.json().catch(() => null)) as { messages?: { id?: string }[] } | null;
    const wamid = j?.messages?.[0]?.id ?? null;
    // C-ENTREGA-NO-RETROCEDE (3 dic 2026): la bienvenida deja SU fila, como todo aviso por WhatsApp
    // (antes no dejaba ninguna: Meta la cobraba y ni «Gastos» ni el historial la veían). Una escritura
    // por envío; su entrega la anota el mismo aviso de Meta que los demás avisos.
    if (a.usuarioId)
      await db
        .prepare(
          `INSERT OR IGNORE INTO rezagados_mensajes (id, usuario_id, paso, canal, origen, estado, referencia, texto)
           VALUES (?, ?, 'agente_bienvenida', 'whatsapp_aviso', ?, ?, ?, ?)`,
        )
        .bind(
          crypto.randomUUID(),
          a.usuarioId,
          `agente:${a.agenteId ?? ''}`.slice(0, 120),
          wamid ? 'enviado' : 'fallido',
          wamid,
          textoAviso(def, [a.nombre.split(' ')[0] ?? a.nombre, a.ciudad]).slice(0, 1000),
        )
        .run()
        .catch((e: unknown) => console.error('agentes: la bienvenida no quedó anotada', String(e)));
    return { enviado: Boolean(wamid), ...base };
  } catch (e) {
    console.error('agentes: la bienvenida por WhatsApp no salió', String(e));
    return { enviado: false, ...base };
  }
}
