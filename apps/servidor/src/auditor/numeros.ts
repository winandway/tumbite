import { partirRazon, QUIENES } from './depende';
import type { Estado, Razon } from './reglas';

/**
 * C-CAMILA-AUDITOR: los tres números, que salen siempre juntos y suman el total. Lo que no se puede saber
 * no cuenta a favor ni en contra, y nunca se esconde. Debajo, de dónde sale cada uno.
 */
export const GRUPOS = ['con_prueba', 'no_resuelto', 'no_se_sabe'] as const;
export type Grupo = (typeof GRUPOS)[number];
export type FilaContada = { estado: Estado; razon: string; n: number };

/** Por el prefijo, para no escribir aquí los dos estados que solo escribe `puedeConfirmar`. */
export const estaResuelto = (e: Estado) => e.startsWith('resuelto_');

export function grupoDe(estado: Estado, razon: string): Grupo {
  if (estaResuelto(estado)) return 'con_prueba';
  if (estado === 'fallido' || estado === 'reabierto') return 'no_resuelto';
  const abierto: readonly string[] = ['caso_abierto', 'ticket_abierto'] satisfies Razon[];
  return estado === 'pendiente' && abierto.includes(partirRazon(razon).razon)
    ? 'no_resuelto'
    : 'no_se_sabe';
}

export function tresNumeros(filas: readonly FilaContada[]) {
  return GRUPOS.map((clave) => ({
    clave,
    cuantos: filas.filter((f) => grupoDe(f.estado, f.razon) === clave).reduce((t, f) => t + f.n, 0),
  }));
}

/** Lo no resuelto: ¿consta en un registro, o es porque la persona lo dijo? */
export const CONSTANCIAS = ['registro', 'palabras'] as const;
const constanciaDe = (razon: string): (typeof CONSTANCIAS)[number] => {
  const dichas: readonly string[] = [
    'dice_que_sigue',
    'volvio_a_reclamar',
    'volvio_mismo_tema',
  ] satisfies Razon[];
  return dichas.includes(razon) ? 'palabras' : 'registro';
};
/** Lo que no se puede saber: por qué. */
export const PORQUES = ['sin_fuente', 'sin_antes', 'plazo', 'sin_cuenta', 'error', 'otra'] as const;
const PORQUE_DE = new Map<string, (typeof PORQUES)[number]>([
  ['tema_sin_senal', 'sin_fuente'],
  ['sin_antes', 'sin_antes'],
  ['plazo_corre', 'plazo'],
  ['falta_aprobacion', 'plazo'],
  ['sin_despues', 'plazo'],
  ['sin_cuenta', 'sin_cuenta'],
  ['no_se_pudo_medir', 'error'],
] satisfies [Razon, (typeof PORQUES)[number]][]);

/** Cada lista suma exactamente su número. */
export function desgloses(filas: readonly FilaContada[]) {
  const contar = <C extends string>(
    grupo: Grupo,
    claves: readonly C[],
    cual: (guardada: string) => C,
  ) =>
    claves.map((clave) => ({
      clave,
      cuantos: filas
        .filter((f) => grupoDe(f.estado, f.razon) === grupo && cual(f.razon) === clave)
        .reduce((t, f) => t + f.n, 0),
    }));
  return {
    constancia: contar('no_resuelto', CONSTANCIAS, (r) => constanciaDe(partirRazon(r).razon)),
    dependen: contar('no_resuelto', QUIENES, (r) => partirRazon(r).depende ?? 'sin_saber'),
    porques: contar('no_se_sabe', PORQUES, (r) => PORQUE_DE.get(partirRazon(r).razon) ?? 'otra'),
  };
}
