import { expect, it } from 'vitest';
import { TAREAS_DE_CADA_BASE, TAREAS_SOLO_CENTRAL, correEnEstaBase } from './relojPorBase';
import { TAREAS_RELOJ } from './rutas/operacion';

/** C-RELOJ-CENTRAL-O-ESTADO (1 ene 2027): una tarea nueva dice si corre una vez o en cada estado. */
it('cada tarea del reloj está en una sola lista, y la lista no nombra tareas que ya no existen', () => {
  const nombres = TAREAS_RELOJ.map((t) => t.nombre).sort();
  expect([...TAREAS_SOLO_CENTRAL, ...TAREAS_DE_CADA_BASE].sort()).toEqual(nombres);
  expect(correEnEstaBase('tasa_bcv', 'VE-CAR')).toBe(false);
  expect(correEnEstaBase('tasa_bcv', undefined)).toBe(true);
  expect(correEnEstaBase('operaciones', 'VE-CAR')).toBe(true);
});
