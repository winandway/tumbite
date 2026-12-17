import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS } from './guias';
import { CAPTURAS_EN_ALMACEN } from './capturasAlmacenPruebas';
import {
  CAPTURAS_VIAJE_DIRECTO,
  GUIAS_VIAJE_DIRECTO,
  VIAJE_DIRECTO_PUBLICADA,
} from './viajeDirecto';

/**
 * C-VIAJE-DIRECTO (17 dic 2026) — todos los países. Las dos guías públicas
 * están completas en los dos idiomas, sin nada interno, y se publican en Docs exactamente cuando sus
 * capturas reales existen (ninguna guía sin capturas; ninguna captura sin su guía publicada).
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');
const CLAVES = ['pasajero', 'conductor'] as const;

describe('C-VIAJE-DIRECTO: las guías públicas', () => {
  it('están completas en español e inglés, con los mismos pasos, capturas y preguntas', () => {
    const usadas = new Set<string>();
    for (const k of CLAVES) {
      const es = GUIAS_VIAJE_DIRECTO.es[k];
      const en = GUIAS_VIAJE_DIRECTO.en[k];
      expect(en.id).toBe(es.id);
      expect(en.pasos.length).toBe(es.pasos.length);
      expect(en.explicacion?.length).toBe(es.explicacion?.length);
      expect(en.capturas?.length).toBe(es.capturas?.length);
      expect(en.preguntas?.length).toBe(es.preguntas?.length);
      for (const [idioma, g] of [
        ['es', es],
        ['en', en],
      ] as const) {
        expect(g.capturas?.length).toBeGreaterThan(1);
        for (const q of g.preguntas ?? []) expect(q).toMatch(/\?$/);
        for (const c of g.capturas ?? []) {
          expect(c.src).toContain(`-${idioma}.webp`);
          usadas.add(c.src.replace(/^\/docs\/recorrido-viaje-directo-|-(es|en)\.webp$/g, ''));
        }
        const texto = JSON.stringify(g).toLowerCase();
        for (const p of [
          'pronto',
          'coming soon',
          'tumbite',
          '/datos',
          'superadmin',
          'stripe',
          'monitoreo',
        ])
          expect(texto).not.toContain(p);
      }
    }
    expect([...usadas].sort()).toEqual([...CAPTURAS_VIAJE_DIRECTO].sort());
  });

  it('se publican en Docs si y solo si sus capturas reales existen', () => {
    const existen = (['es', 'en'] as const).every((i) =>
      CLAVES.every((k) =>
        (GUIAS_VIAJE_DIRECTO[i][k].capturas ?? []).every(
          // C-CAPTURAS-ALMACEN: viven en docs/capturas-almacen/ (fuera del paquete, C-PAQUETE-DIETA).
          (c) => existsSync(join(PUBLICO, c.src)) || CAPTURAS_EN_ALMACEN.has(c.src),
        ),
      ),
    );
    expect(VIAJE_DIRECTO_PUBLICADA, 'cambia VIAJE_DIRECTO_PUBLICADA al tomar las capturas').toBe(
      existen,
    );
    const en = (seccion: string, id: string) =>
      DOCS.es.find((s) => s.id === seccion)?.guias.some((g) => g.id === id) ?? false;
    expect(en('ordering', 'direct-ride')).toBe(VIAJE_DIRECTO_PUBLICADA);
    expect(en('drivers', 'rider-code')).toBe(VIAJE_DIRECTO_PUBLICADA);
  });
});
