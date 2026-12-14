import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAPTURAS_EN_ALMACEN } from './capturasAlmacenPruebas';
import { DOCS } from './guias';
import {
  CAPTURAS_ESPERA_PUNTOS,
  ESPERA_PUNTOS_PUBLICADA,
  GUIA_ESPERA_PUNTOS,
} from './esperaPuntos';

/**
 * C-ESPERA-PUNTOS (13 dic 2026) — Venezuela. La guía del pasajero está completa en los dos idiomas,
 * sin nada interno ni bolívares en inglés, y se publica en Docs exactamente cuando sus capturas existen.
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');

describe('C-ESPERA-PUNTOS: la guía pública', () => {
  it('está completa en español e inglés', () => {
    const es = GUIA_ESPERA_PUNTOS.es;
    const en = GUIA_ESPERA_PUNTOS.en;
    expect(en.id).toBe(es.id);
    expect(en.pasos.length).toBe(es.pasos.length);
    expect(en.explicacion?.length).toBe(es.explicacion?.length);
    expect(en.preguntas?.length).toBe(es.preguntas?.length);
    for (const [idioma, g] of [
      ['es', es],
      ['en', en],
    ] as const) {
      expect(g.capturas?.length).toBe(CAPTURAS_ESPERA_PUNTOS.length);
      for (const q of g.preguntas ?? []) expect(q).toMatch(/\?$/);
      for (const c of g.capturas ?? []) expect(c.src).toContain(`-${idioma}.webp`);
      const texto = JSON.stringify(g).toLowerCase();
      for (const p of ['pronto', 'coming soon', 'tumbite', '/datos', 'superadmin', 'stripe'])
        expect(texto).not.toContain(p);
      // La regla aprobada: desde el minuto 2, 1 punto por minuto, tope 10, 10 puntos = 1 dólar.
      expect(texto).toContain('2');
      expect(texto).toContain('10');
    }
    expect(JSON.stringify(en).toLowerCase()).not.toMatch(/bol[ií]var|venezuela|bs\b/);
  });

  it('se publica en Docs si y solo si sus capturas existen', () => {
    const existen = (['es', 'en'] as const).every((i) =>
      (GUIA_ESPERA_PUNTOS[i].capturas ?? []).every(
        (c) => existsSync(join(PUBLICO, c.src)) || CAPTURAS_EN_ALMACEN.has(c.src),
      ),
    );
    expect(ESPERA_PUNTOS_PUBLICADA, 'cambia ESPERA_PUNTOS_PUBLICADA al tomar las capturas').toBe(
      existen,
    );
    for (const idioma of ['es', 'en'] as const) {
      const pedir = DOCS[idioma].find((s) => s.id === 'ordering')?.guias ?? [];
      expect(pedir.some((g) => g.id === 'ride-wait-points')).toBe(ESPERA_PUNTOS_PUBLICADA);
    }
  });
});
