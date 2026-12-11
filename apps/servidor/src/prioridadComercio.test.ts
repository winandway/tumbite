import { describe, expect, it } from 'vitest';
import { conPrioridad, idsConPublicidad, pagaPublicidad } from './prioridadComercio';

// C-COMISION-10-13: el 3 % de más paga prioridad en la app (y publicidad y banner).
describe('C-COMISION-10-13: prioridad del comercio que paga el 13 %', () => {
  const ahora = new Date('2027-06-01T00:00:00Z');
  const viejo = { id: 'v', aprobado_en: '2027-01-01 00:00:00', creado_en: null };
  const nuevo = { id: 'n', aprobado_en: '2027-05-01 00:00:00', creado_en: null };

  it('solo el que ya pasó sus tres meses paga publicidad', () => {
    expect(pagaPublicidad(viejo, ahora)).toBe(true);
    expect(pagaPublicidad(nuevo, ahora)).toBe(false);
  });

  it('sube dentro de los abiertos, sin pasar nunca a un abierto si está cerrado', () => {
    const ids = idsConPublicidad(
      [viejo, nuevo, { id: 'c', aprobado_en: '2027-01-01 00:00:00' }],
      ahora,
    );
    const lista = conPrioridad(
      [
        { id: 'n', abiertoAhora: true },
        { id: 'c', abiertoAhora: false },
        { id: 'v', abiertoAhora: true },
      ],
      ids,
    );
    expect(lista.map((r) => r.id)).toEqual(['v', 'n', 'c']);
    expect(lista[0]).toMatchObject({ destacado: true });
    expect(lista[1]).not.toHaveProperty('destacado');
  });
});
