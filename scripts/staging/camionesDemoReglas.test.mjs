import { describe, expect, it } from 'vitest';
import { motivosParaNoMontar, motivosParaNoPublicar } from './camionesDemoReglas.mjs';

const propias = { equipo: 0, cliente: 0, celularCliente: null, conductor: 0 };
describe('una carga de ejemplo en el sitio de pruebas no le suena a nadie más', () => {
  it.each([0, 1])('con las cuentas limpias y %s teléfonos del conductor, se monta', (conductor) => {
    const p = { ...propias, conductor };
    expect(motivosParaNoMontar({ smsActivo: false, propias: p })).toEqual([]);
  });
  it.each([true, undefined])('con los mensajes de texto en %s, no', (smsActivo) => {
    expect(motivosParaNoMontar({ smsActivo, propias })).toHaveLength(1);
  });
  it.each([
    [{ equipo: 1 }, 'equipo'],
    [{ equipo: undefined }, 'equipo'],
    [{ cliente: 1 }, 'cliente'],
    [{ celularCliente: '+584120000000' }, 'celular'],
    [{ celularCliente: undefined }, 'celular'],
    [{ conductor: 2 }, 'conductor'],
  ])('con algo de más en las cuentas del guion (%j), no', (cambio, quien) => {
    const m = motivosParaNoMontar({ smsActivo: false, propias: { ...propias, ...cambio } });
    expect(m).toHaveLength(1);
    expect(m[0]).toContain(quien);
  });
  it('solo publica para una cuenta, la del conductor de ejemplo, con un aparato', () => {
    const el = { id: 'c', telefonos: 1 };
    expect(motivosParaNoPublicar([el], 'c')).toEqual([]);
    expect(motivosParaNoPublicar([el, { id: 'x', telefonos: 0 }], 'c')).toHaveLength(1);
    expect(motivosParaNoPublicar([el], 'otra')).toHaveLength(1);
    expect(motivosParaNoPublicar([el], undefined)).toHaveLength(1);
    for (const telefonos of [0, 2, undefined])
      expect(motivosParaNoPublicar([{ ...el, telefonos }], 'c')).toHaveLength(1);
    for (const nada of [[], undefined]) expect(motivosParaNoPublicar(nada, 'c')).toHaveLength(1);
  });
});
