import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACUERDO_GERENTE_VERSION } from '@tumbite/compartido';
import {
  type GerenteDriver,
  estadoLiquidacion,
  necesitaAcuerdo,
  textoAcuerdo,
  textoGana,
} from './gerenteZonaTextos';

/**
 * C-GERENTE-ZONA (30 nov 2026) — todos los países. En «Mi equipo» de Divoox Driver, el Gerente de Zona
 * ve «Mis ganancias de Gerente de Zona» (semana en curso, últimas liquidaciones con su estado y hasta
 * cuándo gana) y, si no aceptó el acuerdo vigente, la tarjeta del acuerdo con «Acepto» arriba de todo.
 * Datos de `GET /datos/repartidor/mi-equipo` (`gerente`) y `POST /datos/repartidor/mi-equipo/acuerdo`.
 */
const G = (o: Partial<GerenteDriver> = {}): GerenteDriver => ({
  id: 'gz-1',
  cargo: 'gerente',
  zona: { id: 'VE-EJ-UNO', nombre: 'Zona Uno' },
  inicioEn: '2026-11-01 10:00:00',
  venceEn: '2027-11-01 10:00:00',
  pctSaldo: 10,
  pctEquipo: 15,
  acuerdo: { version: ACUERDO_GERENTE_VERSION, aceptadoEn: '2026-11-02 10:00:00' },
  ganancias: { semanaEnCurso: [], liquidaciones: [] },
  ...o,
});

describe('C-GERENTE-ZONA · el acuerdo del Gerente en Driver', () => {
  it('pide el acuerdo si no lo aceptó o si aceptó una versión vieja', () => {
    expect(necesitaAcuerdo(G())).toBe(false);
    expect(necesitaAcuerdo(G({ acuerdo: { version: null, aceptadoEn: null } }))).toBe(true);
    expect(
      necesitaAcuerdo(G({ acuerdo: { version: '2020-01-01', aceptadoEn: '2020-01-02 10:00:00' } })),
    ).toBe(true);
  });

  it('C-ACUERDO-FUNDADOR: el acuerdo no vence, no echa a nadie y el traspaso se acuerda juntos', () => {
    const es = textoAcuerdo(G({ pctEquipo: 20 }), 'es');
    expect(es).toContain('Ganas el 10 % del saldo que vendes y el 20 %');
    expect(es).toContain('sin fecha de vencimiento');
    expect(es).toContain(
      'acordamos juntos un traspaso ordenado de tu equipo, con un arreglo justo entre las partes',
    );
    for (const t of [es, textoAcuerdo(G(), 'en')])
      expect(t).not.toMatch(
        /meses|months|retira|withdrawn|incumpl|non-compliance|pasa a otro|moves to another|son de Divoox|belong to Divoox/,
      );
    expect(textoAcuerdo(G(), 'en')).toContain('You earn 10% of the balance you sell');
  });

  it('C-ACUERDO-FUNDADOR: si el servidor manda el texto, se muestra ese', () => {
    const g = G({
      acuerdo: {
        version: ACUERDO_GERENTE_VERSION,
        aceptadoEn: null,
        texto: { es: 'Texto del servidor', en: 'Server text' },
      },
    });
    expect(textoAcuerdo(g, 'es')).toBe('Texto del servidor');
    expect(textoAcuerdo(g, 'en')).toBe('Server text');
  });
});

describe('C-GERENTE-ZONA · las ganancias en Driver', () => {
  it('C-ACUERDO-FUNDADOR: sin vencimiento dice «sin fecha de vencimiento», nunca «hasta el —»', () => {
    expect(textoGana(G({ venceEn: null }), 'es')).toBe(
      'Ganas el 10 % del saldo que vendes y el 15 % de lo que Divoox gana con tu equipo, sin fecha de vencimiento.',
    );
    expect(textoGana(G({ venceEn: null }), 'en')).toMatch(/with no end date\.$/);
  });
  it('dice cuánto gana y hasta cuándo (si algún acuerdo futuro vence)', () => {
    expect(textoGana(G(), 'es')).toMatch(
      /^Ganas el 10 % del saldo que vendes y el 15 % de lo que Divoox gana con tu equipo, hasta el 1 nov 2027\.$/,
    );
    expect(textoGana(G(), 'en')).toMatch(/^You earn 10% .* until Nov 1, 2027\.$/);
  });
  it('cada liquidación con su estado: pagada en verde, por pagar en espera', () => {
    expect(estadoLiquidacion('pagada', 'es')).toEqual({ texto: 'Pagada', tono: 'exito' });
    expect(estadoLiquidacion('por_pagar', 'es')).toEqual({ texto: 'Por pagar', tono: 'espera' });
    expect(estadoLiquidacion('por_pagar', 'en').texto).toBe('To be paid');
  });
});

describe('C-GERENTE-ZONA · la pantalla «Mi equipo» del Gerente', () => {
  const lider = readFileSync(join(import.meta.dirname, 'EquipoDelLider.tsx'), 'utf8');
  const g = readFileSync(join(import.meta.dirname, 'GerenteZonaDriver.tsx'), 'utf8');
  it('lee el cargo de mi-equipo y acepta con la versión vigente', () => {
    expect(g).toContain("'/datos/repartidor/mi-equipo?acuerdo=2'");
    expect(g).toContain("'/datos/repartidor/mi-equipo/acuerdo'");
    expect(g).toMatch(/version: ACUERDO_GERENTE_VERSION/);
    expect(g).toContain('formatearMonto(');
  });
  it('el acuerdo va arriba de todo y las ganancias en la pantalla del Gerente', () => {
    const acuerdo = lider.indexOf('<AcuerdoGerente');
    expect(acuerdo).toBeGreaterThan(-1);
    expect(acuerdo).toBeLessThan(lider.indexOf('{t.equipo}'));
    expect(lider).toContain('<GananciasGerente');
  });
  it('C-BILLETERA-GANANCIAS: las ganancias se muestran como la billetera (total por cobrar arriba, sin cortes de semana)', () => {
    const b = readFileSync(join(import.meta.dirname, 'BilleteraGerenteDriver.tsx'), 'utf8');
    expect(g).toContain('<BilleteraGerenteDriver datos={g.ganancias.billetera}');
    expect(b.indexOf('billetera-por-cobrar')).toBeLessThan(b.indexOf('billetera-historial'));
    for (const pieza of [
      'datos.tasa',
      'enBolivaresBilletera',
      'datos.porCobrar',
      'datos.meses',
      'datos.historial',
      'datos.ventas',
      'calculando',
    ])
      expect(b).toContain(pieza);
  });
  it('dice «equipo» y «Gerente de Zona», nunca «línea» ni «gratis»', () => {
    const textos = readFileSync(join(import.meta.dirname, 'gerenteZonaTextos.ts'), 'utf8');
    for (const s of [g, textos]) {
      expect(s).not.toMatch(/línea|\blines?\b|gratis|sin costo|free/i);
    }
    expect(textos).toContain("'Mis ganancias de Gerente de Zona'");
    expect(textos).toContain("'My Zone Manager earnings'");
  });
});

// C-REPARTO-ZONA (9 dic 2026): con puntos de cada viaje o toda la zona, la app dice su parte en palabras.
describe('C-REPARTO-ZONA · «Mis ganancias» con la parte del servidor', () => {
  it('Elensi: 5 puntos de cada viaje de toda la zona; sin parte especial, lo de siempre', () => {
    const parteEquipo = {
      es: '5 puntos de cada viaje de toda la zona (la comisión es del 15 %)',
      en: '5 points of every trip in the whole zone (the commission is 15%)',
    };
    expect(textoGana(G({ venceEn: null, pctSaldo: 10, pctEquipo: 33, parteEquipo }), 'es')).toBe(
      'Ganas el 10 % del saldo que vendes y 5 puntos de cada viaje de toda la zona (la comisión es del 15 %), sin fecha de vencimiento.',
    );
    expect(textoGana(G({ venceEn: null, pctSaldo: 10, pctEquipo: 33, parteEquipo }), 'en')).toBe(
      'You earn 10% of the balance you sell and 5 points of every trip in the whole zone (the commission is 15%), with no end date.',
    );
    expect(textoGana(G({ venceEn: null, parteEquipo: null }), 'es')).not.toContain('puntos');
  });
});
