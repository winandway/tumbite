import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAPTURAS_EN_ALMACEN } from './capturasAlmacenPruebas';
import { DOCS } from './guias';
import { AMBULANCIA_PUBLICADA, CAPTURAS_AMBULANCIA, GUIAS_AMBULANCIA } from './ambulancia';

/**
 * C-AMBULANCIA (17 dic 2026) — todos los países. Las dos guías (llamar a una ambulancia y registrar
 * la ambulancia en Driver) están completas en los dos idiomas, cada captura en su idioma, sin nada
 * interno ni tarifas, y se publican en Docs exactamente cuando sus capturas reales existen (ninguna
 * guía sin capturas).
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');
const PARTES = ['cliente', 'conductor'] as const;

describe('C-AMBULANCIA: las guías públicas', () => {
  it('están completas en español e inglés, con sus capturas en su idioma', () => {
    for (const parte of PARTES) {
      const es = GUIAS_AMBULANCIA.es[parte];
      const en = GUIAS_AMBULANCIA.en[parte];
      expect(en.id).toBe(es.id);
      expect(en.pasos.length).toBe(es.pasos.length);
      for (const [idioma, g] of [
        ['es', es],
        ['en', en],
      ] as const) {
        expect(g.capturas?.length).toBeGreaterThanOrEqual(1);
        for (const q of g.preguntas ?? []) expect(q).toMatch(/\?$/);
        for (const c of g.capturas ?? []) expect(c.src).toContain(`-${idioma}.webp`);
        const texto = JSON.stringify(g).toLowerCase();
        for (const p of [
          'pronto',
          'coming soon',
          'tumbite',
          '/datos',
          'superadmin',
          'asistente virtual',
          'gerente',
        ])
          expect(texto).not.toContain(p);
      }
      // Divoox no cobra ni pone tarifas, y la línea de emergencias nunca falta en la guía del cliente.
      if (parte === 'cliente') {
        expect(JSON.stringify(es)).toContain('911/171');
        expect(JSON.stringify(en)).toContain('911');
        expect(JSON.stringify(es)).toMatch(/no cobra/);
        expect(JSON.stringify(en)).toMatch(/does not charge/);
      }
    }
    // En inglés, los ejemplos son de Estados Unidos: nada de El Vigía ni bolívares.
    expect(JSON.stringify(GUIAS_AMBULANCIA.en).toLowerCase()).not.toMatch(/el vig|bolívar|171/);
  });

  it('se publican en Docs si y solo si sus capturas existen', () => {
    const existen = (['es', 'en'] as const).every((i) =>
      PARTES.every((p) =>
        (GUIAS_AMBULANCIA[i][p].capturas ?? []).every(
          (c) => existsSync(join(PUBLICO, c.src)) || CAPTURAS_EN_ALMACEN.has(c.src),
        ),
      ),
    );
    expect(CAPTURAS_AMBULANCIA.length).toBeGreaterThan(0);
    expect(AMBULANCIA_PUBLICADA, 'cambia AMBULANCIA_PUBLICADA al tomar las capturas').toBe(existen);
    for (const idioma of ['es', 'en'] as const) {
      const ids = DOCS[idioma].flatMap((s) => s.guias.map((g) => g.id));
      expect(ids.includes('call-an-ambulance')).toBe(AMBULANCIA_PUBLICADA);
      expect(ids.includes('list-your-ambulance')).toBe(AMBULANCIA_PUBLICADA);
    }
  });
});
