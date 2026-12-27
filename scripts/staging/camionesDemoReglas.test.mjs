import { describe, expect, it } from 'vitest';
import {
  motivosParaNoMontar,
  motivosParaNoPublicar,
  motivosParaNoPublicarATodos,
} from './camionesDemoReglas.mjs';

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

  const mio = { id: 'c', correo: null, aparatos: 1, autorizados: 1 };
  const otro = { id: 'x', correo: 'x@prueba.invalid', aparatos: 3, autorizados: 0 };
  const bien = {
    filtro: { filtra: true, lista: 'ok', destinos: 2, sinFiltro: ['correo'] },
    ...{ lista: ['a', 'b'], camiones: [mio, otro], conductorId: 'c' },
  };
  it('para todos, sale si solo puede sonar el aparato de la prueba', () => {
    expect(motivosParaNoPublicarATodos(bien)).toEqual([]);
    for (const correo of [null, 'a@ejemplo.com', 'a@x.test', 'a@example.org', ' A@B.INVALID '])
      expect(
        motivosParaNoPublicarATodos({ ...bien, camiones: [mio, { ...otro, correo }] }),
      ).toEqual([]);
  });
  it.each([
    ['sin filtro', { filtro: undefined }, 'autorizados'],
    ['filtro apagado', { filtro: { ...bien.filtro, filtra: false } }, 'autorizados'],
    ['lista ilegible', { filtro: { ...bien.filtro, lista: 'ilegible' } }, 'autorizados'],
    ['lista a medias', { lista: ['a'] }, 'entera'],
    ['otro canal abierto', { filtro: { ...bien.filtro, sinFiltro: ['correo', 'sms'] } }, 'sms'],
    ['canales sin decir', { filtro: { ...bien.filtro, sinFiltro: undefined } }, 'no filtra'],
    ['sin camiones', { camiones: undefined }, 'a quién'],
    ['sin el mío', { camiones: [otro] }, 'no la recibiría'],
    ['el mío sin autorizar', { camiones: [{ ...mio, autorizados: 0 }, otro] }, 'autorizado'],
    ['el mío con dos', { camiones: [{ ...mio, aparatos: 2 }, otro] }, 'un solo aparato'],
    ['solo el mío', { camiones: [mio] }, 'no hay más camiones'],
    ['otro autorizado', { camiones: [mio, { ...otro, autorizados: 1 }] }, 'le sonaría'],
    ['otro sin saber', { camiones: [mio, { ...otro, autorizados: undefined }] }, 'le sonaría'],
    ['correo real', { camiones: [mio, { ...otro, correo: 'x@gmail.com' }] }, 'correo'],
    [
      'correo de negocio',
      { camiones: [mio, { ...otro, correo: 'x@negocio.divoox.invalid' }] },
      'correo',
    ],
    ['correo parecido', { camiones: [mio, { ...otro, correo: 'x@miejemplo.com' }] }, 'correo'],
  ])('para todos, con %s, no', (_que, cambio, dice) => {
    const m = motivosParaNoPublicarATodos({ ...bien, ...cambio });
    expect(m).toHaveLength(1);
    expect(m[0]).toContain(dice);
  });
});
