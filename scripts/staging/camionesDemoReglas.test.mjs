import { describe, expect, it } from 'vitest';
import { motivosParaNoAvisar } from './camionesDemoReglas.mjs';

const robot = { correo: 'camion-0abc@ejemplo.com', telefonos: 0 };
describe('una carga de ejemplo en el sitio de pruebas no le suena a nadie más', () => {
  it('solo con cuentas de prueba sin teléfono y los mensajes de texto apagados, se puede', () => {
    const otros = [
      robot,
      { correo: 'zz@aceptacion.test', telefonos: 0 },
      { correo: 'a@robots.invalid', telefonos: 0 },
    ];
    expect(motivosParaNoAvisar({ smsActivo: false, otros })).toEqual([]);
  });
  it.each(['ana@gmail.com', 'ana@ejemplo.com.ve', 'ana@test.com', 'ana@invalid.org', '', null])(
    'con un correo que puede ser de alguien (%s), no',
    (correo) => {
      const m = motivosParaNoAvisar({ smsActivo: false, otros: [{ correo, telefonos: 0 }] });
      expect(m).toHaveLength(1);
      if (correo) expect(m[0]).not.toContain(correo);
    },
  );
  it('con otra cuenta de prueba abierta en un teléfono, no', () => {
    expect(
      motivosParaNoAvisar({ smsActivo: false, otros: [{ ...robot, telefonos: 1 }] }),
    ).toHaveLength(1);
  });
  it.each([true, undefined])('con los mensajes de texto en %s, no', (smsActivo) => {
    expect(motivosParaNoAvisar({ smsActivo, otros: [] })).toHaveLength(1);
  });
});
