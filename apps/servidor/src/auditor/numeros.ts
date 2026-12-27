import type { Estado, Razon } from './reglas';

/**
 * C-CAMILA-AUDITOR: los tres números, que salen siempre juntos y suman el total. Lo que no se puede saber
 * no cuenta a favor ni en contra, y nunca se esconde.
 */
export const GRUPOS = ['con_prueba', 'no_resuelto', 'no_se_sabe'] as const;
export type Grupo = (typeof GRUPOS)[number];

/** Por el prefijo, para no escribir aquí los dos estados que solo escribe `puedeConfirmar`. */
export const estaResuelto = (e: Estado) => e.startsWith('resuelto_');

export function grupoDe(estado: Estado, razon: string): Grupo {
  if (estaResuelto(estado)) return 'con_prueba';
  if (estado === 'fallido' || estado === 'reabierto') return 'no_resuelto';
  const abierto: readonly string[] = ['caso_abierto', 'ticket_abierto'] satisfies Razon[];
  return estado === 'pendiente' && abierto.includes(razon) ? 'no_resuelto' : 'no_se_sabe';
}

export function tresNumeros(filas: readonly { estado: Estado; razon: string; n: number }[]) {
  return GRUPOS.map((clave) => ({
    clave,
    cuantos: filas.filter((f) => grupoDe(f.estado, f.razon) === clave).reduce((t, f) => t + f.n, 0),
  }));
}
