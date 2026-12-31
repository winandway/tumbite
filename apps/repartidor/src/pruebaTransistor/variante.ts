import type { MotorNativo as Motor } from '../motorNativo';

/**
 * PRUEBA DE TRANSISTOR: qué copia es esta. «transistor» = el motor del SDK; «propio» = el nuestro, medido
 * por la misma puerta. Sin la variable de compilación, Driver es el de siempre y nada de esto existe.
 */
export type MotorDePrueba = 'transistor' | 'propio' | null;

export const MOTOR_DE_PRUEBA: MotorDePrueba =
  process.env.EXPO_PUBLIC_MOTOR_PRUEBA === 'transistor'
    ? 'transistor'
    : process.env.EXPO_PUBLIC_MOTOR_PRUEBA === 'propio'
      ? 'propio'
      : null;

/* eslint-disable @typescript-eslint/no-require-imports -- carga condicionada: Driver no lleva el SDK */
/** El motor que usa esta copia. Se carga con `require` para que Driver no arrastre el SDK. */
export function motorDeEstaCopia(nuestro: Motor | null): Motor | null {
  if (!MOTOR_DE_PRUEBA || !nuestro) return nuestro;
  if (MOTOR_DE_PRUEBA === 'transistor')
    return (
      require('./motorTransistor') as typeof import('./motorTransistor')
    ).crearMotorTransistor(nuestro);
  return (require('./motorPropio') as typeof import('./motorPropio')).conMedida(nuestro);
}
