import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS } from './guias';
import { CAPTURAS_CARGA_RAPIDA, GUIA_CARGA_RAPIDA } from './cargaRapida';
import { CAPTURAS_EN_ALMACEN } from './capturasAlmacenPruebas';

/**
 * C-CARTA-FACIL (14 dic 2026) — todos los países. La guía «Sube tu carta en minutos» está publicada en
 * los dos idiomas, primera en «Restaurantes», con sus capturas reales en su idioma y sin nombrar
 * proveedores de inteligencia artificial ni nada interno.
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');

describe('C-CARTA-FACIL: la guía pública de la carga rápida', () => {
  for (const idioma of ['es', 'en'] as const)
    it(`en ${idioma}: completa, con capturas reales y publicada primero`, () => {
      const g = GUIA_CARGA_RAPIDA[idioma];
      expect(g.id).toBe('quick-menu-upload');
      expect(g.capturas?.map((c) => c.src)).toEqual(
        CAPTURAS_CARGA_RAPIDA.map((n) => `/docs/recorrido-${n}-${idioma}.webp`),
      );
      // C-CAPTURAS-ALMACEN: viven en el almacén (fuera del paquete) y se sirven en /docs/<nombre>.webp.
      for (const c of g.capturas ?? [])
        expect(existsSync(join(PUBLICO, c.src)) || CAPTURAS_EN_ALMACEN.has(c.src)).toBe(true);
      expect(g.pasos.length).toBeGreaterThanOrEqual(3);
      for (const q of g.preguntas ?? []) expect(q).toMatch(/\?$/);
      const texto = JSON.stringify(g).toLowerCase();
      for (const p of [
        'pronto',
        'coming soon',
        'tumbite',
        '/datos',
        'superadmin',
        'deepseek',
        'gemini',
        'openai',
        'gpt',
        'inteligencia artificial',
        'asistente virtual',
      ])
        expect(texto).not.toContain(p);
      const seccion = DOCS[idioma].find((s) => s.id === 'restaurants');
      expect(seccion?.guias[0]?.id).toBe('quick-menu-upload');
    });
  it('en inglés, nada de Venezuela', () => {
    const t = JSON.stringify(GUIA_CARGA_RAPIDA.en).toLowerCase();
    for (const p of ['arepa', 'bolívar', 'pago móvil', 'bs.']) expect(t).not.toContain(p);
  });
});
