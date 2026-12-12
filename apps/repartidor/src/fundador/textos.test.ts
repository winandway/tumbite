import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXTOS_FUNDADOR } from './textos';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR (12 dic 2026, Richard: «que quede abierto como conductores fundadores por
 * defecto todos») — Divoox Driver ya no invita a apuntarse: dice que el conductor YA participa, y la
 * salida es por su Gerente de Zona (no hay botón). Si vuelve un «apúntate» o el botón de apuntarse,
 * esta prueba se pone en rojo.
 */
const condiciones = (idioma: 'es' | 'en') =>
  TEXTOS_FUNDADOR[idioma].condiciones({
    monto: '2 $',
    carrerasMax: 20,
    topeDiario: 6,
    puntos: 100,
    dias: 15,
    premios: 100,
    fechaTope: '11 de enero',
  });

const todo = (idioma: 'es' | 'en') =>
  JSON.stringify(TEXTOS_FUNDADOR[idioma]) + condiciones(idioma).join(' ');

describe('C-PROMO-CONDUCTOR-FUNDADOR: en Driver todos participan por defecto', () => {
  it('ningún texto invita a apuntarse ni dice que no se puede salir', () => {
    expect(todo('es')).not.toMatch(/ap[uú]nta|apuntad|acepto|no podr[aá]s salirte|cupo/i);
    expect(todo('en')).not.toMatch(/\bjoin\b|I accept|can.t leave|spots? left/i);
  });

  it('dice que ya participa, sin hacer nada, y que la salida va por el Gerente de Zona', () => {
    expect(TEXTOS_FUNDADOR.es.participas).toMatch(/^Ya participas/);
    expect(TEXTOS_FUNDADOR.en.participas).toMatch(/already part/);
    expect(condiciones('es')[0]).toMatch(/autom[aá]ticamente/);
    expect(condiciones('en')[0]).toMatch(/automatically/);
    expect(condiciones('es').at(-1)).toMatch(/Gerente de Zona/);
    expect(condiciones('en').at(-1)).toMatch(/Zone Manager/);
    // El techo de 100 es de premios Bronce, no de entrada.
    expect(condiciones('es').join(' ')).toMatch(/primeros 100 conductores/);
    expect(condiciones('en').join(' ')).toMatch(/first 100 drivers/);
  });

  it('la tarjeta no tiene botón para apuntarse ni para salirse', () => {
    const tarjeta = readFileSync(join(__dirname, 'TarjetaFundador.tsx'), 'utf8');
    expect(tarjeta).not.toMatch(/apuntarme|salirme|fundador-quiero|fundador-acepto/);
    expect(tarjeta).toMatch(/fundador-participas/);
  });
});
