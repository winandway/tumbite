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
 */
export const MINUTOS_ESPERA_TRABADA = 30;

/**
 * C-VEHICULO-SIN-FOTOS (26 dic 2026): horas con el vehículo guardado y sin la foto del frente para
 * que el conductor entre a «Cuentas trabadas» (quien está a media inscripción hoy no está trabado).
 */
export const HORAS_VEHICULO_SIN_FOTOS_TRABADA = 24;

export type MotivoTrabada =
  | 'viaje_trabado'
  | 'ofertas_sin_respuesta'
  | 'sin_avisos'
  | 'vehiculo_sin_fotos'
  | 'nunca_conectado'
  | 'sin_conectarse';

/**
 * C-VEHICULO-SIN-FOTOS: los motivos de quien todavía NO puede trabajar (los demás son de quien puede
 * y no trabaja). No pasan por la regla de «puede trabajar», no reciben el aviso automático de
 * trabadas (su recordatorio es el del registro, con su interruptor por ciudad) y no disparan la
 * alerta de «conductores nuevos trabados».
 */
export const MOTIVOS_TRABADA_SIN_PODER_TRABAJAR: readonly MotivoTrabada[] = ['vehiculo_sin_fotos'];

/** En el orden en que se muestran (lo que más frena, primero). */
export const MOTIVOS_TRABADA: readonly MotivoTrabada[] = [
  'viaje_trabado',
  'ofertas_sin_respuesta',
  'sin_avisos',
  'vehiculo_sin_fotos',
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
    es: 'Varias ofertas vencieron seguidas sin respuesta',
    en: 'Several requests expired in a row without a response',
  },
  sin_avisos: {
    es: 'Su celular no está registrado para recibir avisos: con la app cerrada no le suena ninguna oferta',
    en: 'No phone registered for notifications: with the app closed, no request rings',
  },
  vehiculo_sin_fotos: {
    es: 'Guardó su vehículo y no subió la foto del frente: sin ella no puede conectarse',
    en: 'Saved their vehicle but never uploaded the front photo: they can’t go online without it',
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
    es: 'Revisa en Camila si reportó un problema. Una oferta vencida no demuestra que fallaron los avisos.',
    en: 'Check Camila for reported issues. An expired request alone does not prove a notification failure.',
  },
  sin_avisos: {
    es: 'Si pide ayuda, indícale que abra Divoox Driver y toque «Permitir» en las notificaciones.',
    en: 'If asked, suggest they open Divoox Driver and tap “Allow” for notifications.',
  },
  vehiculo_sin_fotos: {
    es: 'Escríbele o llámalo: que abra Divoox Driver y le tome la foto de frente a su vehículo. Si no puede, el equipo la sube desde su ficha.',
    en: 'Message or call them: they should open Divoox Driver and take the front photo of their vehicle. If they can’t, the team can upload it from their profile.',
  },
  nunca_conectado: {
    es: 'Puede conectarse cuando decida trabajar.',
    en: 'Drivers can go online when they choose.',
  },
  sin_conectarse: {
    es: 'La inactividad por sí sola no indica un bloqueo.',
    en: 'Inactivity alone does not indicate a blocked account.',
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
    vehiculo_sin_fotos: {
      es: 'Tu vehículo ya quedó guardado en Divoox Driver. Todavía falta su foto para seguir con tu registro. Abre la app y tómale la foto de frente, entero. Si algo no te deja subirla, respóndenos por aquí y te ayudamos.',
      en: 'Your vehicle is already saved in Divoox Driver. Its photo is still missing to continue your sign-up. Open the app and take a front photo of the whole vehicle. If anything stops you, reply here and we’ll help.',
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
    es: 'Sin canal autorizado disponible. Revisa el historial.',
    en: 'No authorized channel available. Check the history.',
  },
  viaje: {
    es: 'Tiene un viaje abierto: solo el equipo lo puede cerrar.',
    en: 'Has an open trip: only the team can close it.',
  },
};

/**
 * C-VEHICULO-SIN-FOTOS: el caso de quien guardó su vehículo sin la foto pasa de una vez a una persona,
 * sin «por qué» guardado (la tabla del caso tiene su lista cerrada): el texto sale del motivo.
 */
export const DETALLE_VEHICULO_SIN_FOTOS: Texto = {
  es: 'Le falta la foto de su vehículo: escríbele o llámalo.',
  en: 'Their vehicle photo is missing: message or call them.',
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
  /** Los motivos abiertos del conductor (para el caso sin «por qué» guardado). */
  motivos: readonly MotivoTrabada[] = [],
): string {
  const en = idioma === 'en';
  if (caso.estado === 'necesita_persona' && !caso.porque && motivos.includes('vehiculo_sin_fotos'))
    // eslint-disable-next-line security/detect-object-injection -- claves cerradas del tipo
    return DETALLE_VEHICULO_SIN_FOTOS[idioma];
  const via =
    caso.via === 'whatsapp' ? 'WhatsApp' : caso.via === 'app' ? (en ? 'the app' : 'la app') : '';
  if (caso.estado === 'necesita_persona' && caso.porque === 'sin_cambio' && caso.avisos < 2)
    return en
      ? `Notices sent: ${caso.avisos}. Check the history.`
      : `Avisos enviados: ${caso.avisos}. Revisa el historial.`;
  if (caso.estado === 'necesita_persona')
    // eslint-disable-next-line security/detect-object-injection -- claves cerradas del tipo
    return PORQUE_NECESITA_PERSONA[caso.porque ?? 'sin_cambio'][idioma];
  if (caso.estado === 'destrabado')
    return en ? 'Fixed. The case closed by itself.' : 'Se arregló. El caso se cerró solo.';
  if (caso.estado === 'avisado')
    return caso.avisos >= MAX_AVISOS_TRABADA
      ? en
        ? `Second and last notice sent by ${via}. Monitoring continues without further reminders.`
        : `Segundo y último aviso enviado por ${via}. El seguimiento continúa sin más recordatorios.`
      : en
        ? `First notice sent by ${via}. A follow-up requires new evidence of the same issue.`
        : `Primer aviso enviado por ${via}. Solo se repite con evidencia nueva de la misma falla.`;
  return caso.avisos
    ? en
      ? 'Waiting for the next notice (one per day per person).'
      : 'En espera del siguiente aviso (uno por día por persona).'
    : en
      ? 'Under review. No alert has been sent.'
      : 'En evaluación. Aún no se envió ningún aviso.';
}

// ───────────────────────── C-VEHICULO-SIN-FOTOS: la lista de los paneles ─────────────────────────

/** Un conductor con el vehículo guardado y sin la foto del frente (la lista «Vehículo sin fotos»). */
export type VehiculoSinFotos = {
  conductorId: string;
  nombre: string;
  /** Su celular en formato internacional (null si no tiene uno válido). */
  telefono: string | null;
  zonaId: string | null;
  ciudad: string;
  /** carro, moto, scooter, bicicleta o a_pie. */
  tipo: string;
  /** Desde cuándo está guardado el vehículo (UTC). */
  desde: string;
  /** El estado de su identidad: aprobado, pendiente, rechazado, sin_enviar… */
  identidad: string;
  /** ¿Tiene Divoox Driver con avisos en algún celular? */
  conApp: boolean;
  /** El último mensaje de registro que se le mandó sobre su vehículo (null: ninguno). */
  ultimoMensajeEn: string | null;
};

const NOMBRE_VEHICULO: Record<string, Texto> = {
  moto: { es: 'moto', en: 'motorcycle' },
  scooter: { es: 'scooter', en: 'scooter' },
  carro: { es: 'carro', en: 'car' },
  bicicleta: { es: 'bicicleta', en: 'bicycle' },
};

/** «moto», «carro»… en el idioma dado («vehículo» si el tipo no tiene nombre propio). */
export function nombreVehiculoSinFotos(tipo: string, idioma: 'es' | 'en'): string {
  // eslint-disable-next-line security/detect-object-injection -- tabla propia; lo desconocido cae en «vehículo»
  const n = Object.hasOwn(NOMBRE_VEHICULO, tipo) ? NOMBRE_VEHICULO[tipo] : undefined;
  if (!n) return idioma === 'en' ? 'vehicle' : 'vehículo';
  return idioma === 'en' ? n.en : n.es;
}

/**
 * El mensaje que el equipo o el Gerente le escribe por WhatsApp con un toque (se abre escrito; lo
 * manda la persona desde su WhatsApp). En el idioma del conductor: aquí, el de quien mira su ciudad.
 */
export function mensajeVehiculoSinFotos(
  p: { nombre: string; tipo: string; identidad?: string },
  idioma: 'es' | 'en',
): string {
  const n = p.nombre.trim().split(/\s+/)[0] ?? '';
  const v = nombreVehiculoSinFotos(p.tipo, idioma);
  // «Solo falta su foto» se dice únicamente a quien ya tiene la identidad aprobada: a los demás les
  // queda algo más por hacer y decirles «solo» sería falso.
  const solo = p.identidad === 'aprobado';
  if (idioma === 'en') {
    const falta = solo
      ? 'Only its photo is missing to finish your sign-up and get trips.'
      : 'Its photo is still missing to continue your sign-up.';
    return `Hi ${n}, this is the Divoox support team. Your ${v} is already saved in Divoox Driver. ${falta} Open Divoox Driver and take a front photo of the whole ${v}. If anything stops you, reply here and we’ll help.`;
  }
  const falta = solo
    ? 'Solo falta su foto para terminar tu registro y recibir viajes.'
    : 'Todavía falta su foto para seguir con tu registro.';
  return `Hola, ${n}. Te escribe el equipo de soporte de Divoox. Ya tenemos los datos de tu ${v} en Divoox Driver. ${falta} Abre Divoox Driver y tómale una foto de frente, que salga completa. Si algo no te deja subirla, respóndenos por aquí y te ayudamos.`;
}

/** El enlace que abre WhatsApp con ese mensaje escrito (null sin celular válido). */
export function enlaceWhatsappVehiculoSinFotos(
  p: { nombre: string; tipo: string; telefono: string | null; identidad?: string },
  idioma: 'es' | 'en',
): string | null {
  const digitos = (p.telefono ?? '').replace(/\D/g, '');
  if (digitos.length < 8) return null;
  return `https://wa.me/${digitos}?text=${encodeURIComponent(mensajeVehiculoSinFotos(p, idioma))}`;
}
