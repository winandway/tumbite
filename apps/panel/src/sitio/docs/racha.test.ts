import { existsSync } from 'node:fs';
import { CAPTURAS_EN_ALMACEN } from './capturasAlmacenPruebas';
import { join } from 'node:path';
import { HITOS_PUNTOS } from '@tumbite/compartido';
import { describe, expect, it } from 'vitest';
import { DOCS } from './guias';
import { GUIAS_RACHA, ID_GUIA_RACHA } from './racha';

/**
 * C-RACHA-DIVOOX y C-BARRA-RANGOS (14 dic 2026) — la guía pública ÚNICA para conductores, con la
 * Racha Divoox (parte 1) y los premios de rango (parte 2): completa en los dos idiomas, con las
 * capturas reales de su idioma, sin nada interno ni ciudades, con los premios sacados de la escalera
 * real y publicada en la sección de conductores con su enlace fijo (el del video).
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');

describe('C-RACHA-DIVOOX: la guía pública de la racha y los rangos', () => {
  it('está completa en español e inglés, con sus ocho capturas reales y sin nada prohibido', () => {
    const { es, en } = GUIAS_RACHA;
    expect(es.id).toBe(ID_GUIA_RACHA);
    expect(en.id).toBe(ID_GUIA_RACHA);
    expect(en.pasos.length).toBe(es.pasos.length);
    expect(en.explicacion?.length).toBe(es.explicacion?.length);
    for (const [idioma, g] of [
      ['es', es],
      ['en', en],
    ] as const) {
      expect(g.capturas?.length).toBe(4);
      for (const c of g.capturas ?? []) {
        expect(c.src).toContain(`-${idioma}.webp`);
        expect(existsSync(join(PUBLICO, c.src)) || CAPTURAS_EN_ALMACEN.has(c.src), c.src).toBe(
          true,
        );
      }
      for (const q of g.preguntas ?? []) expect(q).toMatch(/\?$/);
      const texto = JSON.stringify(g).toLowerCase();
      for (const p of [
        'pronto',
        'coming soon',
        'tumbite',
        '/datos',
        'superadmin',
        'el vigía',
        'novi',
        'asistente virtual',
      ])
        expect(texto, `${idioma}: ${p}`).not.toContain(p);
    }
  });

  it('arriba dice la diferencia y tiene dos partes: la racha (sin puntos ni efectivo) y el rango', () => {
    expect(GUIAS_RACHA.es.resumen).toMatch(
      /^La racha te baja la comisión; el rango te da premios en dólares\./,
    );
    expect(GUIAS_RACHA.en.resumen).toMatch(
      /^Your streak lowers your fee; your rank gives you rewards in dollars\./,
    );
    for (const [g, parte1, parte2] of [
      [GUIAS_RACHA.es, 'Parte 1 · ', 'Parte 2 · '],
      [GUIAS_RACHA.en, 'Part 1 · ', 'Part 2 · '],
    ] as const) {
      const ex = g.explicacion ?? [];
      const i1 = ex.findIndex((p) => p.startsWith(parte1));
      const i2 = ex.findIndex((p) => p.startsWith(parte2));
      expect(i1).toBe(0);
      expect(i2).toBeGreaterThan(i1);
      // La parte de la racha nunca habla de puntos (son del rango y no se mezclan).
      const racha = ex.slice(i1, i2).join(' ').toLowerCase();
      expect(racha).not.toMatch(/\bpuntos?\b|\bpoints?\b/);
    }
    const es = (GUIAS_RACHA.es.explicacion ?? []).join(' ').toLowerCase();
    const en = (GUIAS_RACHA.en.explicacion ?? []).join(' ').toLowerCase();
    expect(es).toContain('no es efectivo, no se retira');
    expect(en).toContain('it isn’t cash, it can’t be withdrawn');
    expect(es).toContain('hasta el 50 % de la comisión');
    expect(en).toContain('up to 50% of the divoox fee');
  });

  it('los ocho rangos salen con los puntos y el premio de la escalera real, de Bronce a Corona', () => {
    const es = (GUIAS_RACHA.es.explicacion ?? []).join('\n');
    const en = (GUIAS_RACHA.en.explicacion ?? []).join('\n');
    expect(HITOS_PUNTOS).toHaveLength(8);
    for (const h of HITOS_PUNTOS) {
      const usd = h.premioCentavos / 100;
      expect(es).toContain(
        `${h.es}: ${h.puntos.toLocaleString('es-VE')} puntos, premio de ${usd.toLocaleString('es-VE')} US$`,
      );
      expect(en).toContain(
        `${h.en}: ${h.puntos.toLocaleString('en-US')} points, $${usd.toLocaleString('en-US')} reward`,
      );
    }
    expect(es).toContain('Bronce: 2.000 puntos, premio de 20 US$');
    expect(en).toContain('Crown: 400,000 points, $1,000 reward');
  });

  it('está en la sección de conductores de Docs, una sola vez, en los dos idiomas', () => {
    for (const idioma of ['es', 'en'] as const) {
      const conductores = DOCS[idioma].find((s) => s.id === 'drivers');
      const ids = (conductores?.guias ?? []).map((g) => g.id);
      expect(ids.filter((id) => id === ID_GUIA_RACHA)).toHaveLength(1);
      expect(ids).not.toContain('divoox-streak');
      expect(ids).not.toContain('rank-rewards');
    }
  });
});
