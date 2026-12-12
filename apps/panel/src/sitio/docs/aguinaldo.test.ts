import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS } from './guias';
import { GUIAS_AGUINALDO } from './aguinaldo';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR (11 dic 2026) — Venezuela hoy; la guía sirve a cualquier zona. Las dos
 * guías de «El Aguinaldo Divoox» (cliente y conductor) están completas en los dos idiomas, con sus
 * capturas reales, sin nada interno ni ciudades, nunca dicen «saldo» ni «socio», y están publicadas.
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');

describe('C-PROMO-CONDUCTOR-FUNDADOR: las guías públicas de El Aguinaldo Divoox', () => {
  it('están completas en español e inglés, con capturas reales y sin nada prohibido', () => {
    for (const quien of ['cliente', 'conductor'] as const) {
      const es = GUIAS_AGUINALDO.es[quien];
      const en = GUIAS_AGUINALDO.en[quien];
      expect(en.id).toBe(es.id);
      expect(en.pasos.length).toBe(es.pasos.length);
      for (const [idioma, g] of [
        ['es', es],
        ['en', en],
      ] as const) {
        expect(g.capturas?.length).toBeGreaterThan(0);
        for (const c of g.capturas ?? []) {
          expect(c.src).toContain(`-${idioma}.webp`);
          expect(existsSync(join(PUBLICO, c.src)), c.src).toBe(true);
        }
        for (const q of g.preguntas ?? []) expect(q).toMatch(/\?$/);
        const texto = JSON.stringify(g).toLowerCase();
        for (const p of [
          'pronto',
          'coming soon',
          'tumbite',
          '/datos',
          'superadmin',
          'saldo',
          'socio',
          'partner',
          'guayana',
          'el vigía',
          'novi',
        ])
          expect(texto, `${idioma}/${quien}: ${p}`).not.toContain(p);
      }
    }
    // En inglés no se enseña Pago Móvil (C-CAPTURAS-POR-IDIOMA).
    expect(JSON.stringify(GUIAS_AGUINALDO.en)).not.toMatch(/pago m[oó]vil/i);
  });

  it('12 dic 2026: la del conductor enseña el aviso con su chulito, «Ahora no» y la salida por el Gerente', () => {
    const es = JSON.stringify(GUIAS_AGUINALDO.es.conductor);
    const en = JSON.stringify(GUIAS_AGUINALDO.en.conductor);
    expect(es).toMatch(/«Quiero ser Conductor Fundador»/);
    expect(en).toMatch(/“I want to be a Founding Driver”/);
    expect(es).toMatch(/«Ahora no»/);
    expect(en).toMatch(/“Not now”/);
    // Nunca promete dinero: lo dice claro.
    expect(es).toMatch(/Divoox no te paga dinero/);
    expect(en).toMatch(/Divoox doesn’t pay you money/);
    expect(es).toMatch(/Gerente de Zona/);
    expect(en).toMatch(/Zone Manager/);
    // Nada del modelo de «todos por defecto» ni de cupos de entrada.
    expect(es).not.toMatch(/Ya participas|sin hacer nada|cupos|Acepto y me apunto/i);
    expect(en).not.toMatch(/already part of|with nothing to do|spots|I accept and join/i);
  });

  it('la del cliente va en «Para pedir» y la del conductor en «Para conductores»', () => {
    for (const idioma of ['es', 'en'] as const) {
      const secc = (id: string) => DOCS[idioma].find((s) => s.id === id)?.guias ?? [];
      expect(secc('ordering').some((g) => g.id === 'divoox-aguinaldo-first-ride')).toBe(true);
      expect(secc('drivers').some((g) => g.id === 'founding-driver-aguinaldo')).toBe(true);
    }
  });
});
