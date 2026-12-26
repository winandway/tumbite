/**
 * C-CARRERA-DE-PRUEBA (26 dic 2026, Richard: «mandarle a esa persona una carrera de prueba… para ver
 * cómo estaba su aplicación») — todos los países. Las palabras de la carrera de prueba de UNA persona,
 * en una sola pieza: las leen el servidor (lo que contesta) y los paneles (botón, motivo y resultado).
 */

/** Por qué no se puede mandar ahora. Siempre se le dice al equipo; nunca un botón apagado y mudo. */
export type MotivoNoCarrera =
  | 'no_conductor'
  | 'no_puede_trabajar'
  | 'sin_avisos'
  | 'desconectado'
  | 'ocupado'
  | 'sin_servicio'
  | 'sin_zona'
  | 'en_curso'
  | 'muy_pronto'
  | 'muchas_hoy';

export const TEXTO_NO_CARRERA: Record<MotivoNoCarrera, { es: string; en: string }> = {
  no_conductor: {
    es: 'Esta cuenta no es de un conductor activo.',
    en: 'This is not an active driver account.',
  },
  no_puede_trabajar: {
    es: 'Todavía no puede trabajar. La luz de su ficha dice qué le falta; cuando pueda, se le manda la prueba.',
    en: 'They can’t work yet. The light on their profile says what is missing; once they can, the test can be sent.',
  },
  sin_avisos: {
    es: 'Su celular no está registrado para recibir avisos. Cuando abra Divoox Driver y toque «Permitir», se le manda la prueba.',
    en: 'Their phone is not registered for notifications. Once they open Divoox Driver and tap “Allow,” the test can be sent.',
  },
  desconectado: {
    es: 'Ahora está desconectado. La prueba sale solo con Divoox Driver conectado, igual que una oferta.',
    en: 'They are offline now. The test only goes out while Divoox Driver is online, like a real offer.',
  },
  ocupado: {
    es: 'Tiene un viaje, un pedido o una oferta de verdad ahora mismo. Se le manda cuando termine.',
    en: 'They have a real ride, order or offer right now. Send it when they finish.',
  },
  sin_servicio: {
    es: 'No tiene Moto ni Carro encendido. La prueba se hace con uno de esos dos servicios.',
    en: 'They don’t have Moto or Car turned on. The test uses one of those two services.',
  },
  sin_zona: {
    es: 'Todavía no tiene una ciudad asignada.',
    en: 'They don’t have a city assigned yet.',
  },
  en_curso: {
    es: 'Ya tiene una prueba abierta. Espera su resultado.',
    en: 'They already have a test open. Wait for its result.',
  },
  muy_pronto: {
    es: 'Se le mandó una hace menos de un minuto. Espera un momento para repetirla.',
    en: 'One was sent less than a minute ago. Wait a moment to send another.',
  },
  muchas_hoy: {
    es: 'Ya se le mandaron tres pruebas en las últimas 24 horas. Mira el resultado de la última.',
    en: 'Three tests were already sent in the last 24 hours. Check the result of the last one.',
  },
};

/** El motivo en palabras, en el idioma de quien mira. */
export function textoNoCarrera(motivo: MotivoNoCarrera, idioma: string): string {
  // eslint-disable-next-line security/detect-object-injection -- la clave es de una lista propia
  const t = TEXTO_NO_CARRERA[motivo];
  return idioma === 'en' ? t.en : t.es;
}

/** Quién la mandó: una persona (equipo o Gerente de Zona) o la pasada automática. */
export type OrigenCarrera = 'equipo' | 'automatica';

/**
 * Cómo salió. `interrumpida`: mientras la prueba estaba abierta le llegó una oferta de verdad, que
 * siempre manda; la prueba no dice nada de su celular.
 */
export type EstadoCarrera = 'en_curso' | 'bien' | 'fallo' | 'interrumpida';

export type CausaCarrera =
  'sin_aviso' | 'aviso_fallo' | 'aviso_llego_sin_oferta' | 'vista_sin_aceptar' | 'sin_senal';

export type ResultadoCarrera = {
  id: string;
  origen: OrigenCarrera;
  estado: EstadoCarrera;
  enviadaEn: string;
  segundos: number | null;
  rechazada: boolean;
  /** Solo si falló. */
  causa: CausaCarrera | null;
};

/** Lo que el panel sabe de la carrera de prueba de un conductor. */
export type CarreraDeConductor = {
  /** null: se puede mandar ahora. */
  motivoNo: MotivoNoCarrera | null;
  ultima: ResultadoCarrera | null;
};

const CAUSA: Record<CausaCarrera, { es: string; en: string }> = {
  sin_aviso: {
    es: 'no se pudo mandar, no tiene un celular registrado para avisos',
    en: 'it could not be sent, no phone registered for notifications',
  },
  aviso_fallo: {
    es: 'no se pudo mandar, el servicio de avisos no la entregó',
    en: 'it could not be sent, the notification service did not deliver it',
  },
  // El recibo dice que el servicio de avisos la entregó, no que sonó: no se afirma de más.
  aviso_llego_sin_oferta: {
    es: 'venció; el aviso salió hacia su celular pero su app no pidió la oferta',
    en: 'it expired; the notification went out to their phone but their app did not ask for the offer',
  },
  vista_sin_aceptar: {
    es: 'venció; su app la recibió pero no tocó Aceptar',
    en: 'it expired; their app got it but they did not tap Accept',
  },
  sin_senal: {
    es: 'venció; no hay señal de que le haya llegado',
    en: 'it expired; there is no sign it reached them',
  },
};

/** El resultado en palabras. No dice «arreglado»: una prueba aceptada no cierra el caso. */
export function textoResultadoCarrera(r: ResultadoCarrera, idioma: string): string {
  const en = idioma === 'en';
  if (r.estado === 'en_curso')
    return en ? 'Test sent. Waiting for their answer.' : 'Prueba enviada. Esperando su respuesta.';
  if (r.estado === 'interrumpida')
    return en
      ? 'Test interrupted: a real offer came in at the same time.'
      : 'Prueba interrumpida: le llegó una oferta de verdad al mismo tiempo.';
  if (r.estado === 'bien') {
    const s = r.segundos ?? 0;
    if (r.rechazada)
      return en
        ? `Test reached them: they declined it in ${s} s.`
        : `La prueba le llegó: la rechazó en ${s} s.`;
    return en ? `Test OK: accepted in ${s} s.` : `Prueba bien: la aceptó en ${s} s.`;
  }
  const causa = CAUSA[r.causa ? 'sin_senal' : 'sin_aviso'];
  return en ? `Test failed: ${causa.en}.` : `Prueba falló: ${causa.es}.`;
}

export type FinCarrera = 'aceptada' | 'rechazada' | 'vencida_vista' | 'vencida_sin_senal' | 'tarde';

/** Lo que se le dice al conductor al terminar. Nunca lo culpa ni habla de quién la mandó. */
export function textoFinCarrera(fin: FinCarrera, segundos: number, idioma: string): string {
  const en = idioma === 'en';
  switch (fin) {
    case 'aceptada':
      return en
        ? `That was a test of your app, there is no rider. It worked: you accepted in ${segundos} seconds.`
        : `Era una prueba de tu app, no hay pasajero. Salió bien: la aceptaste en ${segundos} segundos.`;
    case 'rechazada':
      return en
        ? 'That was a test of your app. It reached you. It does not count against you.'
        : 'Era una prueba de tu app. Te llegó bien. No cuenta en tu contra.';
    case 'vencida_vista':
      return en
        ? 'That was a test of your app. It arrived and the time ran out. Turn up the volume and keep Divoox Driver notifications on. It does not count against you.'
        : 'Era una prueba de tu app. Llegó y se acabó el tiempo. Sube el volumen y deja Divoox Driver con sus avisos encendidos. No cuenta en tu contra.';
    case 'vencida_sin_senal':
      return en
        ? 'We sent you a test and we cannot see that it reached you. Check notifications, battery saver and internet. It does not count against you.'
        : 'Te mandamos una prueba y no vemos que te haya llegado. Revisa notificaciones, ahorro de batería e internet. No cuenta en tu contra.';
    case 'tarde':
      return en
        ? 'That was a test of your app and it already ended. There is no rider and it does not count against you.'
        : 'Era una prueba de tu app y ya terminó. No hay pasajero y no cuenta en tu contra.';
  }
}
