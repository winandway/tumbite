import { TEXTOS_ERROR_PROGRAMADAS as T } from './programadasTextos';

/**
 * C-PROGRAMADA-ANTICIPADA (17 dic 2026): los mensajes de las carreras programadas con aceptación
 * anticipada, en inglés. Se suman a MENSAJES_EN (candado C-INGLES-PRINCIPAL): un conductor de Estados
 * Unidos ve cada error en su idioma.
 */
export const MENSAJES_EN_PROGRAMADAS: [string, string][] = [
  [T.noDisponible, 'This scheduled ride is no longer available.'],
  [T.otro, 'Another driver already took it.'],
  [T.cerrada, 'This ride is about to start: it’s offered to online drivers close to the time.'],
  [T.apagadas, 'Scheduled rides aren’t available right now.'],
  [
    T.noElegible,
    'To take scheduled rides you need to be online, in this city, with a vehicle approved for this service.',
  ],
  [T.propia, 'You can’t take a ride you requested yourself.'],
  [T.choque, 'You already have another scheduled ride too close to that time.'],
  [
    T.pagoMovil,
    'This ride is paid by Pago Móvil: add your account to receive it before you take it.',
  ],
  [T.saldo, 'Your prepaid balance doesn’t cover the commission for this ride. Top up to take it.'],
  [T.menor, 'This ride carries a minor: your vehicle must be marked as able to carry minors.'],
  [T.noEsTuya, 'That scheduled ride is no longer yours.'],
  [T.yaRechazada, 'You declined or released it before: it’s now for another driver.'],
  [T.tope(1), 'You already have 1 scheduled ride that day, the maximum.'],
  // Las del guion de pruebas (solo sitio de pruebas o local).
  ['Falta la ciudad de pruebas de Venezuela.', 'The Venezuela test city is missing.'],
  [
    'El conductor de pruebas no tiene una moto aprobada: corre antes probar-moto-venezuela.mjs.',
    'The test driver has no approved motorcycle: run probar-moto-venezuela.mjs first.',
  ],
];

/** Con el número del tope o de las faltas. */
export const MENSAJES_EN_PATRONES_PROGRAMADAS: [RegExp, (m: RegExpExecArray) => string][] = [
  [
    /^Ya tienes (\d+) carreras programadas ese día, el máximo\.$/,
    (m) => `You already have ${m[1]} scheduled rides that day, the maximum.`,
  ],
  [
    /^Por (\d+) faltas en carreras programadas perdiste el acceso a ellas por un tiempo\.$/,
    (m) => `With ${m[1]} misses on scheduled rides, you lost access to them for a while.`,
  ],
];
