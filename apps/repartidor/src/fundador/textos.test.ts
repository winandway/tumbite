import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXTOS_FUNDADOR } from './textos';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR (12 dic 2026, Richard: «tiene que salir un banner y decir lo que hay y si
 * acepta o no… que acepte con un chulito») — el aviso de Divoox Driver explica lo que gana, aclara que
 * son carreras de clientes de hasta 2 dólares por las que Divoox no le paga dinero, pide la casilla
 * «Quiero ser Conductor Fundador» y deja «Ahora no». Nunca promete dinero, no nombra marcas de
 * terceros y no tiene botón para salirse.
 */
const datos = {
  monto: '2 $',
  carrerasMax: 20,
  topeDiario: 6,
  puntos: 100,
  dias: 15,
  premios: 100,
  fechaTope: '11 de enero',
};

const todo = (idioma: 'es' | 'en') => {
  const t = TEXTOS_FUNDADOR[idioma];
  return [
    JSON.stringify(t),
    ...t.ganas(datos),
    t.como(datos),
    ...t.condiciones(datos),
    ...t.condiciones({ ...datos, fechaTope: null }),
  ].join(' ');
};

describe('C-PROMO-CONDUCTOR-FUNDADOR: el aviso de Driver con su chulito', () => {
  it('pide la casilla «Quiero ser Conductor Fundador», con «Aceptar» y «Ahora no»', () => {
    expect(TEXTOS_FUNDADOR.es.casilla).toBe('Quiero ser Conductor Fundador');
    expect(TEXTOS_FUNDADOR.en.casilla).toBe('I want to be a Founding Driver');
    expect(TEXTOS_FUNDADOR.es.aceptar).toBe('Aceptar');
    expect(TEXTOS_FUNDADOR.es.ahoraNo).toBe('Ahora no');
    expect(TEXTOS_FUNDADOR.en.ahoraNo).toBe('Not now');
  });

  it('lo que gana: los 15 días, los puntos, el chulito con el título y Bronce a las 20', () => {
    const es = TEXTOS_FUNDADOR.es.ganas(datos).join(' ');
    expect(es).toMatch(/15 días sin que Divoox te cobre/);
    expect(es).toMatch(/100 puntos por cada carrera/);
    expect(es).toMatch(/chulito/);
    expect(es).toMatch(/Bronce/);
    expect(es).toMatch(/primeros 100 conductores/);
    const en = TEXTOS_FUNDADOR.en.ganas(datos).join(' ');
    expect(en).toMatch(/15 days with no Divoox fees/);
    expect(en).toMatch(/green check/);
  });

  it('aclara en una línea que son carreras de clientes hasta 2 dólares y que Divoox no le paga dinero', () => {
    expect(TEXTOS_FUNDADOR.es.como(datos)).toMatch(
      /clientes nuevos.*hasta 2 \$.*Divoox no te paga dinero/,
    );
    expect(TEXTOS_FUNDADOR.en.como(datos)).toMatch(
      /new customers.*up to 2 \$.*doesn.t pay you money/,
    );
  });

  it('nunca promete dinero ni nombra marcas de terceros; la salida va por el Gerente de Zona', () => {
    for (const idioma of ['es', 'en'] as const) {
      const texto = todo(idioma);
      expect(texto).not.toMatch(
        /te pagamos|ganas dinero|bono en efectivo|we pay you|cash bonus|earn money/i,
      );
      expect(texto).not.toMatch(/Uber|DiDi|Yummy|Ridery|Cabify|InDrive|Rappi|DoorDash/i);
      expect(texto).not.toMatch(/socio|partner/i);
    }
    expect(TEXTOS_FUNDADOR.es.condiciones(datos).at(-1)).toMatch(/Gerente de Zona/);
    expect(TEXTOS_FUNDADOR.en.condiciones(datos).at(-1)).toMatch(/Zone Manager/);
  });

  it('la tarjeta acepta con la casilla marcada y no tiene botón para salirse', () => {
    const tarjeta = readFileSync(join(__dirname, 'TarjetaFundador.tsx'), 'utf8');
    expect(tarjeta).toMatch(/accessibilityRole="checkbox"/);
    expect(tarjeta).toMatch(/fundador-casilla/);
    expect(tarjeta).toMatch(/ruta === 'apuntarme' && !marcada/);
    expect(tarjeta).toMatch(/\/datos\/conductor\/fundador\/visto/);
    expect(tarjeta).not.toMatch(/salirme/);
    // Va en el Inicio, nunca en una ventana encima de una oferta.
    expect(tarjeta).not.toMatch(/<Modal\b/);
  });
});
