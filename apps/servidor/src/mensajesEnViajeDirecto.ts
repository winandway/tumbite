import { VIAJE_DIRECTO } from '@tumbite/compartido';
import { TEXTO_DIRECTO } from './viajeDirectoTextos';

/**
 * C-VIAJE-DIRECTO (17 dic 2026): los mensajes del viaje directo por código, en inglés. Se suman a
 * MENSAJES_EN (candado C-INGLES-PRINCIPAL).
 */
export const MENSAJES_EN_VIAJE_DIRECTO: [string, string][] = [
  [TEXTO_DIRECTO.codigo, 'Enter the driver’s code: the numbers they tell you (for example, 0428).'],
  [
    TEXTO_DIRECTO.lejos,
    'That driver isn’t near your pickup point. A direct ride is for when you’re already with them.',
  ],
  [
    TEXTO_DIRECTO.ocupado,
    'That driver is busy on another ride. Request a regular ride and the nearest driver will come.',
  ],
  [
    TEXTO_DIRECTO.topeCliente,
    `You’ve already made ${VIAJE_DIRECTO.porClienteDia} direct requests today. Request a regular ride and the nearest driver will come.`,
  ],
  [
    TEXTO_DIRECTO.topeConductor,
    'That driver has already received many direct requests this hour. Request a regular ride and the nearest driver will come.',
  ],
  [
    TEXTO_DIRECTO.muchasBusquedas,
    'You searched many codes in a row. Wait a few minutes and try again.',
  ],
  [TEXTO_DIRECTO.programado, 'A direct ride is for leaving now, not for booking ahead.'],
  ['Vuelve a calcular el precio del viaje.', 'Get the ride price again.'],
];

/** Con el código que escribió la persona. */
export const MENSAJES_EN_PATRONES_VIAJE_DIRECTO: [RegExp, (m: RegExpExecArray) => string][] = [
  [
    /^No encontramos un conductor conectado con el código (.+) en tu ciudad\. Pídele que abra Divoox Driver y se conecte\.$/,
    (m) =>
      `We couldn’t find an online driver with code ${m[1]} in your city. Ask them to open Divoox Driver and go online.`,
  ],
];
