import { describe, expect, it } from 'vitest';
import { motivosParaNoAvisar } from './camionesDemoReglas.mjs';

const robot = { correo: 'camion-0abc@ejemplo.com', telefono: '+584000000001', telefonos: 0 };
const propias = { equipo: 0, cliente: 0, conductor: 0 };
const apagados = { smsActivo: false, whatsappActivo: false, propias };
const con = (cambio) => motivosParaNoAvisar({ ...apagados, otros: [{ ...robot, ...cambio }] });
describe('una carga de ejemplo en el sitio de pruebas no le suena a nadie más', () => {
  it('solo con cuentas de nadie, sin teléfono abierto y los mensajes apagados, se puede', () => {
    const otros = [
      robot,
      { correo: 'zz@aceptacion.test', telefono: null, telefonos: 0 },
      { correo: 'a@robots.invalid', telefono: '+1 (305) 555-0123', telefonos: 0 },
    ];
    expect(motivosParaNoAvisar({ ...apagados, otros })).toEqual([]);
  });
  it.each(['ana@gmail.com', 'ana@ejemplo.com.ve', 'ana@test.com', 'ana@invalid.org', '', null])(
    'con un correo que puede ser de alguien (%s), no',
    (correo) => {
      const m = con({ correo });
      expect(m).toHaveLength(1);
      if (correo) expect(m[0]).not.toContain(correo);
    },
  );
  it.each(['+584120000000', '04120000000', '+13055551234', '+5840000000012'])(
    'con un correo de nadie y un celular que puede ser de alguien (%s), no',
    (telefono) => {
      const m = con({ telefono });
      expect(m).toHaveLength(1);
      expect(m[0]).not.toContain(telefono);
    },
  );
  it.each([1, undefined])('con otra cuenta abierta en un teléfono, o sin saberlo (%s), no', (n) => {
    expect(con({ telefonos: n })).toHaveLength(1);
  });
  it.each([true, undefined])('con SMS o WhatsApp en %s, no', (activo) => {
    expect(motivosParaNoAvisar({ ...apagados, smsActivo: activo, otros: [] })).toHaveLength(1);
    expect(motivosParaNoAvisar({ ...apagados, whatsappActivo: activo, otros: [] })).toHaveLength(1);
  });
  it.each([
    [{ equipo: 1 }, 'equipo'],
    [{ equipo: undefined }, 'equipo'],
    [{ cliente: 1 }, 'cliente'],
    [{ conductor: 2 }, 'conductor'],
  ])('con un teléfono de más en las cuentas del guion (%j), no', (cambio, quien) => {
    const m = motivosParaNoAvisar({ ...apagados, propias: { ...propias, ...cambio }, otros: [] });
    expect(m).toHaveLength(1);
    expect(m[0]).toContain(quien);
  });
  it('el teléfono de la prueba, en el conductor de ejemplo, sí', () => {
    const p = { ...propias, conductor: 1 };
    expect(motivosParaNoAvisar({ ...apagados, propias: p, otros: [] })).toEqual([]);
  });
});
