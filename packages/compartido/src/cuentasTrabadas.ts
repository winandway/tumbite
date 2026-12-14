/**
 * C-CUENTAS-TRABADAS (8 dic 2026) — todos los países. Una sola pieza con los motivos por los que un
 * conductor que «puede trabajar» no trabaja, en palabras para el equipo y para el Gerente de Zona, y
 * el mensaje de WhatsApp que se le manda al conductor para que lo arregle. La usan el servidor (la
 * alerta), el panel del superadmin y el del Gerente: todos dicen lo mismo.
 */
export const OFERTAS_SIN_RESPUESTA_SEGUIDAS = 3;
/**
 * C-TRABADAS-AUTO (11 dic 2026, Richard: «todo lo repetitivo hay que automatizarlo… que se envíe por
 * nuestro propio WhatsApp») — todos los países. El aviso al conductor trabado sale solo, desde el
 * WhatsApp oficial de Divoox, y el caso se sigue solo. Como mucho estos avisos por caso…
 */
export const MAX_AVISOS_TRABADA = 2;
/** …y uno cada tantas horas por persona. Después del último, otras tantas horas y pasa a una persona. */
export const HORAS_ENTRE_AVISOS_TRABADA = 24;
/** Entre cuántas ofertas seguidas sin respuesta se puede mover el umbral que desconecta. */
export const UMBRAL_OFERTAS_MIN = 2;
export const UMBRAL_OFERTAS_MAX = 10;
/** Días sin conectarse para que un conductor que puede trabajar salga en la lista. */
export const DIAS_SIN_CONECTARSE = 3;
/** Horas de un viaje a medias (asignado, llegó o en curso) para darlo por trabado. */
export const HORAS_VIAJE_TRABADO = 3;
/**
 * C-ESPERA-CON-TOPE (12 dic 2026, orden de Richard por el viaje AFD709 de Guayana, 119 minutos en
 * «esperando al pasajero»): minutos con «Llegué» marcado y el viaje sin empezar para darlo por
 * trabado. Ninguna plataforma publica un tope; 30 minutos es decisión de producto (seis veces la
 * espera gratis de 5 minutos). Ficha: docs/investigaciones-rea/2026-12-12-viaje-sin-senal-y-colgado.md.
 *
 * C-VIAJE-SIN-EMPEZAR (14 dic 2026, orden de Gerencia, viaje 595c9cac de Valencia: viajaron sin empezar
 * el viaje en la app): baja a 15. A los 5 minutos se recuerda a los dos (viajeSinEmpezar.ts); a los 15
 * el viaje sale en Operación y en el panel del Gerente para que alguien lo atienda.
 */
export const MINUTOS_ESPERA_TRABADA = 15;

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
    es: `Tiene un viaje a medias: espera al pasajero hace más de ${MINUTOS_ESPERA_TRABADA} minutos o lleva más de ${HORAS_VIAJE_TRABADO} horas sin moverse`,
    en: `Has a stuck trip: waiting for the rider for over ${MINUTOS_ESPERA_TRABADA} minutes, or no progress for over ${HORAS_VIAJE_TRABADO} hours`,
  },
  ofertas_sin_respuesta: {
    es: 'Le llegan ofertas y no las ve: varias vencieron seguidas sin respuesta',
    en: 'Gets requests but doesn’t see them: several expired in a row with no answer',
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

/** El mensaje de WhatsApp para el conductor, en su idioma, según su motivo principal. */
export function mensajeConductorTrabado(
  motivo: MotivoTrabada,
  nombre: string,
  idioma: 'es' | 'en',
): string {
  const n = nombre.trim().split(/\s+/)[0] ?? '';
  const hola =
    idioma === 'en'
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

/** Lo que hace el equipo para arreglarlo, en el idioma de quien mira. */
export function arregloTrabada(motivo: MotivoTrabada, idioma: 'es' | 'en'): string {
  // eslint-disable-next-line security/detect-object-injection -- claves cerradas del tipo
  return ARREGLO_TRABADA[motivo][idioma];
}

// ───────────────────────── C-TRABADAS-AUTO: en qué va cada caso ─────────────────────────

/**
 * En qué va el caso de un conductor trabado. `en_espera`: en fila para su aviso (o esperando su turno
 * del día). `avisado`: ya se le escribió y se espera a que lo arregle. `necesita_persona`: se le avisó
 * dos veces y sigue igual, o no hay por dónde avisarle, o solo el equipo lo puede arreglar: es lo
 * ÚNICO que mira el equipo. `destrabado`: se arregló y el caso se cerró solo.
 */
export type EstadoCasoTrabada = 'en_espera' | 'avisado' | 'necesita_persona' | 'destrabado';
export const ESTADOS_CASO_TRABADA: readonly EstadoCasoTrabada[] = [
  'necesita_persona',
  'avisado',
  'en_espera',
  'destrabado',
];

/** Lo que de verdad lo traba, para elegir su mensaje (los motivos del panel, más «app vieja»). */
export type CausaTrabada = MotivoTrabada | 'app_vieja';

/** Por dónde salió el aviso. */
export type ViaAvisoTrabada = 'whatsapp' | 'app';

/** Por qué un caso necesita a una persona. */
export type PorqueNecesitaPersona = 'sin_cambio' | 'sin_canal' | 'viaje';

export const ESTADO_CASO_TRABADA: Record<EstadoCasoTrabada, Texto> = {
  en_espera: { es: 'En espera', en: 'Waiting' },
  avisado: { es: 'Avisado', en: 'Notified' },
  necesita_persona: { es: 'Necesita a una persona', en: 'Needs a person' },
  destrabado: { es: 'Destrabado', en: 'Unstuck' },
};

export const PORQUE_NECESITA_PERSONA: Record<PorqueNecesitaPersona, Texto> = {
  sin_cambio: {
    es: `Se le avisó ${MAX_AVISOS_TRABADA} veces y sigue igual.`,
    en: `Notified ${MAX_AVISOS_TRABADA} times and nothing changed.`,
  },
  sin_canal: {
    es: 'No hay por dónde avisarle solo: no confirmó su celular por WhatsApp y no tiene la app con avisos.',
    en: 'No way to notify them automatically: no WhatsApp-confirmed phone and no app with notifications.',
  },
  viaje: {
    es: 'Tiene un viaje abierto: solo el equipo lo puede cerrar.',
    en: 'Has an open trip: only the team can close it.',
  },
};

/** Lo que el panel dice del caso, en una línea. */
export function detalleCasoTrabada(
  caso: {
    estado: EstadoCasoTrabada;
    avisos: number;
    via: ViaAvisoTrabada | null;
    porque: PorqueNecesitaPersona | null;
  },
  idioma: 'es' | 'en',
): string {
  const en = idioma === 'en';
  const via =
    caso.via === 'whatsapp' ? 'WhatsApp' : caso.via === 'app' ? (en ? 'the app' : 'la app') : '';
  if (caso.estado === 'necesita_persona')
    // eslint-disable-next-line security/detect-object-injection -- claves cerradas del tipo
    return PORQUE_NECESITA_PERSONA[caso.porque ?? 'sin_cambio'][idioma];
  if (caso.estado === 'destrabado')
    return en ? 'Fixed. The case closed by itself.' : 'Se arregló. El caso se cerró solo.';
  if (caso.estado === 'avisado')
    return caso.avisos >= MAX_AVISOS_TRABADA
      ? en
        ? `Second and last notice sent by ${via}. If nothing changes in ${HORAS_ENTRE_AVISOS_TRABADA} hours, it goes to a person.`
        : `Segundo y último aviso enviado por ${via}. Si en ${HORAS_ENTRE_AVISOS_TRABADA} horas sigue igual, pasa a una persona.`
      : en
        ? `First notice sent by ${via}. If nothing changes in ${HORAS_ENTRE_AVISOS_TRABADA} hours, a second and last one goes out.`
        : `Primer aviso enviado por ${via}. Si en ${HORAS_ENTRE_AVISOS_TRABADA} horas sigue igual, sale el segundo y último.`;
  return caso.avisos
    ? en
      ? 'Waiting for the next notice (one per day per person).'
      : 'En espera del siguiente aviso (uno por día por persona).'
    : en
      ? 'In line: the notice goes out on the next hourly check.'
      : 'En fila: el aviso sale en la próxima revisión de la hora.';
}
