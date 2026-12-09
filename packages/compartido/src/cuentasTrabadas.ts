/**
 * C-CUENTAS-TRABADAS (8 dic 2026) — todos los países. Una sola pieza con los motivos por los que un
 * conductor que «puede trabajar» no trabaja, en palabras para el equipo y para el Gerente de Zona, y
 * el mensaje de WhatsApp que se le manda al conductor para que lo arregle. La usan el servidor (la
 * alerta), el panel del superadmin y el del Gerente: todos dicen lo mismo.
 */
export const OFERTAS_SIN_RESPUESTA_SEGUIDAS = 3;
/** Días sin conectarse para que un conductor que puede trabajar salga en la lista. */
export const DIAS_SIN_CONECTARSE = 3;
/** Horas de un viaje a medias (asignado, llegó o en curso) para darlo por trabado. */
export const HORAS_VIAJE_TRABADO = 3;

export type MotivoTrabada =
  'viaje_trabado' | 'ofertas_sin_respuesta' | 'sin_avisos' | 'nunca_conectado' | 'sin_conectarse';

/** En el orden en que se muestran (lo que más frena, primero). */
export const MOTIVOS_TRABADA: readonly MotivoTrabada[] = [
  'viaje_trabado',
  'ofertas_sin_respuesta',
  'sin_avisos',
  'nunca_conectado',
  'sin_conectarse',
];

/** Los que hacen esperar a pasajeros ahora mismo: el número del menú se pone en rojo. */
export const MOTIVOS_TRABADA_URGENTES: readonly MotivoTrabada[] = [
  'viaje_trabado',
  'ofertas_sin_respuesta',
];

type Texto = { es: string; en: string };

/** El motivo exacto, en palabras, para el equipo. */
export const MOTIVO_TRABADA: Record<MotivoTrabada, Texto> = {
  viaje_trabado: {
    es: `Tiene un viaje a medias desde hace más de ${HORAS_VIAJE_TRABADO} horas`,
    en: `Has a trip stuck for more than ${HORAS_VIAJE_TRABADO} hours`,
  },
  ofertas_sin_respuesta: {
    es: `Le llegan ofertas y no las ve: ${OFERTAS_SIN_RESPUESTA_SEGUIDAS} o más vencieron seguidas sin respuesta`,
    en: `Gets requests but doesn’t see them: ${OFERTAS_SIN_RESPUESTA_SEGUIDAS}+ expired in a row with no answer`,
  },
  sin_avisos: {
    es: 'Su celular no está registrado para recibir avisos: con la app cerrada no le suena ninguna oferta',
    en: 'No phone registered for notifications: with the app closed, no request rings',
  },
  nunca_conectado: {
    es: 'Puede trabajar y nunca se ha conectado',
    en: 'Can work and has never gone online',
  },
  sin_conectarse: {
    es: `Puede trabajar y no se conecta desde hace más de ${DIAS_SIN_CONECTARSE} días`,
    en: `Can work and hasn’t gone online in more than ${DIAS_SIN_CONECTARSE} days`,
  },
};

/** Qué hace el equipo para arreglarlo. */
export const ARREGLO_TRABADA: Record<MotivoTrabada, Texto> = {
  viaje_trabado: {
    es: 'Llámalo. Si el viaje no se hizo, ciérralo aquí: se cancela sin cargo y el conductor queda libre.',
    en: 'Call them. If the trip didn’t happen, close it here: it’s canceled at no charge and the driver is free.',
  },
  ofertas_sin_respuesta: {
    es: 'Escríbele por WhatsApp: que actualice Divoox Driver, permita las notificaciones y deje la app abierta mientras trabaja.',
    en: 'WhatsApp them: update Divoox Driver, allow notifications and keep the app open while working.',
  },
  sin_avisos: {
    es: 'Escríbele por WhatsApp: que abra Divoox Driver y toque «Permitir» en las notificaciones.',
    en: 'WhatsApp them: open Divoox Driver and tap “Allow” for notifications.',
  },
  nunca_conectado: {
    es: 'Escríbele por WhatsApp: su cuenta ya está lista, solo falta que toque «Conectarse».',
    en: 'WhatsApp them: the account is ready, they only need to tap “Go online”.',
  },
  sin_conectarse: {
    es: 'Escríbele por WhatsApp para saber si sigue trabajando y si algo le impide conectarse.',
    en: 'WhatsApp them to ask whether they’re still driving and if something stops them from going online.',
  },
};

/**
 * C-CUENTAS-TRABADAS-GERENTE (9 dic 2026): lo que cambia cuando quien arregla es el Gerente de Zona.
 * El viaje trabado no lo cierra él (no tiene ese botón): lo cierra el equipo de Divoox.
 */
export const ARREGLO_TRABADA_GERENTE: Partial<Record<MotivoTrabada, Texto>> = {
  viaje_trabado: {
    es: 'Llámalo. Si el viaje no se hizo, avísale al equipo de Divoox desde «Ayuda» para que lo cierre sin cargo y el conductor quede libre.',
    en: 'Call them. If the trip didn’t happen, tell the Divoox team from “Help” so they close it at no charge and the driver is free.',
  },
};

/**
 * El mensaje de WhatsApp para el conductor, en su idioma, según su motivo principal. `de` dice quién
 * lo manda: el equipo de Divoox (superadmin) o su Gerente de Zona, desde su propio WhatsApp.
 */
export function mensajeConductorTrabado(
  motivo: MotivoTrabada,
  nombre: string,
  idioma: 'es' | 'en',
  de: 'equipo' | 'gerente' = 'equipo',
): string {
  const n = nombre.trim().split(/\s+/)[0] ?? '';
  const hola =
    de === 'gerente'
      ? idioma === 'en'
        ? `Hi ${n}, this is your Divoox Zone Manager.`
        : `Hola ${n}, te escribe tu Gerente de Zona de Divoox.`
      : idioma === 'en'
        ? `Hi ${n}, this is the Divoox team.`
        : `Hola ${n}, te escribe el equipo de Divoox.`;
  const cuerpo: Record<MotivoTrabada, Texto> = {
    viaje_trabado: {
      es: 'Vemos un viaje tuyo abierto desde hace horas. ¿Se hizo? Cuéntanos y lo cerramos para que sigas recibiendo viajes.',
      en: 'We see a trip of yours open for hours. Did it happen? Tell us and we’ll close it so you keep getting trips.',
    },
    ofertas_sin_respuesta: {
      es: 'Te llegaron varias ofertas y no alcanzaste a verlas. Actualiza Divoox Driver en la tienda, permite las notificaciones y deja la app abierta mientras trabajas. Luego toca «Conectarse» y listo.',
      en: 'Several requests reached you and you couldn’t see them. Update Divoox Driver in the store, allow notifications and keep the app open while you drive. Then tap “Go online”.',
    },
    sin_avisos: {
      es: 'Tu cuenta está lista, pero tu celular no tiene activadas las notificaciones de Divoox Driver y no te suenan las ofertas. Abre la app y toca «Permitir». Si no te lo pide, actívalas en los ajustes del celular.',
      en: 'Your account is ready, but Divoox Driver notifications are off on your phone, so requests don’t ring. Open the app and tap “Allow”. If it doesn’t ask, turn them on in your phone settings.',
    },
    nunca_conectado: {
      es: 'Tu cuenta ya está aprobada y puedes trabajar. Abre Divoox Driver y toca «Conectarse» para empezar a recibir viajes.',
      en: 'Your account is approved and you can drive. Open Divoox Driver and tap “Go online” to start getting trips.',
    },
    sin_conectarse: {
      es: 'Hace unos días que no te conectas. ¿Todo bien? Si algo te impide trabajar, cuéntanos y te ayudamos.',
      en: 'You haven’t gone online in a few days. Everything OK? If something keeps you from driving, tell us and we’ll help.',
    },
  };
  // eslint-disable-next-line security/detect-object-injection -- claves cerradas del tipo
  return `${hola} ${cuerpo[motivo][idioma]}`;
}

/** El motivo en palabras, en el idioma de quien mira. */
export function textoMotivoTrabada(motivo: MotivoTrabada, idioma: 'es' | 'en'): string {
  // eslint-disable-next-line security/detect-object-injection -- claves cerradas del tipo
  return MOTIVO_TRABADA[motivo][idioma];
}

/** Lo que hace el equipo (o el Gerente de Zona) para arreglarlo, en el idioma de quien mira. */
export function arregloTrabada(
  motivo: MotivoTrabada,
  idioma: 'es' | 'en',
  quien: 'equipo' | 'gerente' = 'equipo',
): string {
  // eslint-disable-next-line security/detect-object-injection -- claves cerradas del tipo
  const propio = quien === 'gerente' ? ARREGLO_TRABADA_GERENTE[motivo] : undefined;
  // eslint-disable-next-line security/detect-object-injection -- claves cerradas del tipo
  return (propio ?? ARREGLO_TRABADA[motivo])[idioma];
}
