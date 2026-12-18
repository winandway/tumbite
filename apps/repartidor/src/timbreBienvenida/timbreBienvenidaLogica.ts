import type { Idioma } from '@tumbite/compartido';

/**
 * C-TIMBRE-BIENVENIDA (18 dic 2026, Richard por Gerencia) — todos los países. La parte de Driver:
 * «Vamos a probar que te lleguen los viajes». Una tarjeta en el inicio (cuenta aprobada y conectado), una
 * hoja con la cuenta regresiva «3, 2, 1» y el resultado, y una fila en Cuenta para repetirla. Todo lo
 * que decide (qué pasó, qué revisar) lo dice el servidor; aquí solo están las palabras y la cuenta.
 * Estándar: Uber ofrece un «viaje de práctica» antes del primero y DoorDash una demostración; ninguno
 * comprueba el aviso y el sonido: nosotros sí
 * (docs/investigaciones-rea/2026-12-18-prueba-timbre-bienvenida.md).
 */

export type Diagnostico =
  | 'ok'
  | 'esperando'
  | 'en_curso'
  | 'sin_aviso'
  | 'aviso_fallo'
  | 'aviso_llego_sin_oferta'
  | 'vista_sin_aceptar'
  | 'sin_senal'
  | 'abandonada';

export type Revisar = 'notificaciones' | 'sonido' | 'bateria' | 'internet';

export type IntentoServidor = {
  id: string;
  diagnostico: Diagnostico;
  abierta: boolean;
  segundos: number | null;
  revisar: Revisar[];
};

export type EstadoServidor = {
  puede: boolean;
  motivoNo: string | null;
  verificado: { en: string; segundos: number | null } | null;
  mostrarTarjeta: boolean;
  segundosCuenta: number;
  intento: IntentoServidor | null;
};

/** «Ahora no» calla la tarjeta del inicio unas horas (no para siempre: la prueba es lo primero que importa). */
export const LLAVE_TIMBRE_AHORA_NO = 'divoox.timbre-ahora-no';
export const AHORA_NO_TIMBRE_MS = 6 * 60 * 60 * 1000;

export function tarjetaVisible(o: {
  estado: EstadoServidor | null;
  conectado: boolean;
  ocupado: boolean;
  ahoraNoEn: string | null;
  ahora: number;
}): boolean {
  if (!o.estado?.mostrarTarjeta || !o.conectado || o.ocupado) return false;
  const antes = o.ahoraNoEn ? Number(o.ahoraNoEn) : NaN;
  return !(Number.isFinite(antes) && o.ahora - antes < AHORA_NO_TIMBRE_MS);
}

/** Cuántos segundos faltan para el ¡pam! (el reloj del teléfono; nunca negativo). */
export function segundosQueFaltan(finEn: number, ahora: number): number {
  return Math.max(0, Math.ceil((finEn - ahora) / 1000));
}

/** ¿Ya terminó la prueba (bien o mal)? Mientras no, la hoja sigue esperando. */
export const esFinal = (d: Diagnostico) => d !== 'esperando' && d !== 'en_curso';

/**
 * ¿Se puede dar ya el resultado? Con la oferta de prueba todavía abierta solo vale «ok» (tocó Aceptar):
 * aunque el aviso no haya salido, la oferta puede llegar por la app y aceptarse, y el resultado de
 * fallo no debe adelantarse. Con la oferta cerrada vale cualquier resultado final.
 */
export const resultadoListo = (i: Pick<IntentoServidor, 'diagnostico' | 'abierta'>) =>
  esFinal(i.diagnostico) && (i.diagnostico === 'ok' || !i.abierta);

/** Cuánto espera la hoja a que llegue la oferta antes de dar el resultado que diga el servidor. */
export const ESPERA_RESULTADO_MS = 60_000;

const T = {
  es: {
    tarjetaTitulo: 'Vamos a probar que te lleguen los viajes',
    tarjetaCuerpo:
      'Te mandamos una oferta de prueba, sin costo ni consecuencias. Así sabes que el aviso y el sonido funcionan antes de tu primer viaje.',
    hacerPrueba: 'Hacer la prueba',
    ahoraNo: 'Ahora no',
    preparaTitulo: 'Prueba de timbre',
    preparaCuerpo: (s: number) =>
      `Te mandamos una oferta de prueba en ${s} segundos. Deja la app abierta y el volumen alto.`,
    preparaNota: 'No es un viaje: no cobras ni pagas nada.',
    empezar: 'Empezar la cuenta',
    cancelar: 'Cancelar',
    cuentaTitulo: 'Prepárate…',
    cuentaPam: '¡Ahora!',
    esperandoTitulo: 'Te mandamos la oferta',
    esperandoCuerpo: 'Toca Aceptar en la oferta de prueba para confirmar que te llegó.',
    okTitulo: '¡Te llegó!',
    okCuerpo: (s: number | null) =>
      s != null
        ? `Respondiste en ${s} segundos. Así te van a llegar los viajes.`
        : 'Así te van a llegar los viajes.',
    falloTitulo: 'No te llegó bien',
    falloPorque: {
      sin_aviso: 'Este celular no tiene los avisos activados.',
      aviso_fallo: 'No pudimos entregarte el aviso.',
      aviso_llego_sin_oferta: 'El aviso llegó, pero la oferta no apareció en la app.',
      vista_sin_aceptar: 'La oferta apareció, pero no tocaste Aceptar a tiempo.',
      sin_senal: 'No tuvimos señal de que te llegara.',
    } as Record<string, string>,
    revisar: {
      notificaciones: 'Activa las notificaciones de Divoox Driver en los ajustes del celular.',
      sonido: 'Sube el volumen y quita el modo silencio o «No molestar».',
      bateria: 'Deja Divoox Driver «sin restricciones» en la batería del celular.',
      internet: 'Comprueba que tienes internet.',
    } as Record<Revisar, string>,
    otraVez: 'Probar otra vez',
    cerrar: 'Cerrar',
    listo: 'Listo',
    filaTitulo: 'Probar el timbre',
    filaDetalle: 'Comprueba que te llegan las ofertas',
    filaDesconectado: 'Conéctate para hacer la prueba',
    errorGeneral: 'No pudimos hacer la prueba. Intenta otra vez en un momento.',
  },
  en: {
    tarjetaTitulo: 'Let’s test that trips reach you',
    tarjetaCuerpo:
      'We send you a test offer, at no cost and with no consequences. That way you know the alert and the sound work before your first trip.',
    hacerPrueba: 'Do the test',
    ahoraNo: 'Not now',
    preparaTitulo: 'Ring test',
    preparaCuerpo: (s: number) =>
      `We send you a test offer in ${s} seconds. Keep the app open and the volume up.`,
    preparaNota: 'It is not a trip: you are not paid or charged.',
    empezar: 'Start the countdown',
    cancelar: 'Cancel',
    cuentaTitulo: 'Get ready…',
    cuentaPam: 'Now!',
    esperandoTitulo: 'We sent you the offer',
    esperandoCuerpo: 'Tap Accept on the test offer to confirm it reached you.',
    okTitulo: 'It reached you!',
    okCuerpo: (s: number | null) =>
      s != null
        ? `You answered in ${s} seconds. This is how trips will reach you.`
        : 'This is how trips will reach you.',
    falloTitulo: 'It did not reach you well',
    falloPorque: {
      sin_aviso: 'This phone does not have notifications turned on.',
      aviso_fallo: 'We could not deliver the notification.',
      aviso_llego_sin_oferta: 'The notification arrived, but the offer did not show in the app.',
      vista_sin_aceptar: 'The offer showed up, but you did not tap Accept in time.',
      sin_senal: 'We had no sign that it reached you.',
    } as Record<string, string>,
    revisar: {
      notificaciones: 'Turn on Divoox Driver notifications in your phone settings.',
      sonido: 'Turn the volume up and turn off silent mode or “Do not disturb”.',
      bateria: 'Set Divoox Driver to “Unrestricted” in your phone’s battery settings.',
      internet: 'Check that you have internet.',
    } as Record<Revisar, string>,
    otraVez: 'Try again',
    cerrar: 'Close',
    listo: 'Done',
    filaTitulo: 'Test the ring',
    filaDetalle: 'Check that offers reach you',
    filaDesconectado: 'Go online to do the test',
    errorGeneral: 'We could not do the test. Try again in a moment.',
  },
} as const;

export const textosTimbre = (idioma: Idioma) => (idioma === 'en' ? T.en : T.es);

/** Lo que dice la hoja de un resultado que falló: por qué y los pasos para arreglarlo. */
export function resumenFallo(
  d: Diagnostico,
  revisar: readonly Revisar[],
  idioma: Idioma,
): { porque: string; pasos: string[] } {
  const t = textosTimbre(idioma);
  const porque = new Map(Object.entries(t.falloPorque));
  const pasos = new Map(Object.entries(t.revisar));
  return {
    porque: porque.get(d) ?? porque.get('sin_senal') ?? '',
    pasos: revisar.map((r) => pasos.get(r) ?? '').filter(Boolean),
  };
}

/** El texto de un motivo del servidor (409) cuando la prueba no se puede hacer ahora. */
export const motivoLegible = (motivo: unknown, idioma: Idioma, fallback: string) =>
  motivo === 'desconectado' ? textosTimbre(idioma).filaDesconectado : fallback;
