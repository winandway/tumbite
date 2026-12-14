import { existsSync } from 'node:fs';
import { CAPTURAS_EN_ALMACEN } from './capturasAlmacenPruebas';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS } from './guias';
import { CAPTURAS_REFRIGERADO, GUIAS_REFRIGERADO, REFRIGERADO_PUBLICADA } from './cargaRefrigerada';

/**
 * C-CARGA-REFRIGERADA (13 dic 2026) — todos los países. Las dos guías (pedir carga refrigerada y
 * registrar el camión refrigerado en Driver)
 * están completas en los dos idiomas, cada captura en su idioma, sin nada interno, y se publican en
 * Docs exactamente cuando sus capturas reales existen (ninguna guía sin capturas).
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');
const PARTES = ['cliente', 'conductor'] as const;

describe('C-CARGA-REFRIGERADA: las guías públicas', () => {
  it('están completas en español e inglés, con sus capturas en su idioma', () => {
    for (const parte of PARTES) {
      const es = GUIAS_REFRIGERADO.es[parte];
      const en = GUIAS_REFRIGERADO.en[parte];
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
          'el vigía',
          'bolívar',
          'asistente virtual',
        ])
          expect(texto).not.toContain(p);
      }
      expect(JSON.stringify(es)).toContain('refrigerad');
      expect(JSON.stringify(en)).toContain('efrigerated');
      // Lo que el cliente decide (temperatura y mercancía) y los papeles del camión, en los dos idiomas.
      expect(JSON.stringify(es)).toMatch(/temperatura|permiso sanitario/);
      expect(JSON.stringify(en)).toMatch(/temperature|health permit/);
    }
  });

  it('se publican en Docs si y solo si sus capturas existen', () => {
    const existen = (['es', 'en'] as const).every((i) =>
      PARTES.every((p) =>
        (GUIAS_REFRIGERADO[i][p].capturas ?? []).every(
          (c) => existsSync(join(PUBLICO, c.src)) || CAPTURAS_EN_ALMACEN.has(c.src),
        ),
      ),
    );
    expect(CAPTURAS_REFRIGERADO.length).toBeGreaterThan(0);
    expect(REFRIGERADO_PUBLICADA, 'cambia REFRIGERADO_PUBLICADA al tomar las capturas').toBe(
      existen,
    );
    for (const idioma of ['es', 'en'] as const) {
      const ids = DOCS[idioma].flatMap((s) => s.guias.map((g) => g.id));
      expect(ids.includes('refrigerated-cargo')).toBe(REFRIGERADO_PUBLICADA);
      expect(ids.includes('drive-refrigerated-truck')).toBe(REFRIGERADO_PUBLICADA);
    }
  });
});
