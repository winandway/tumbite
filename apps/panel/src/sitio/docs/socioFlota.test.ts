import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAPTURAS_EN_ALMACEN } from './capturasAlmacenPruebas';
import { DOCS } from './guias';
import { CAPTURAS_SOCIO_FLOTA, GUIAS_SOCIO_FLOTA, SOCIO_FLOTA_PUBLICADA } from './socioFlota';

/**
 * C-SOCIO-FLOTA (16 dic 2026) — todos los países. La guía «Socio de Flota: tu código QR y tu flota»
 * está completa en los dos idiomas, cada captura en su idioma, sin nada interno ni datos reales, y se
 * publica en Docs exactamente cuando sus capturas reales existen (ninguna guía sin capturas). Las
 * capturas viven en docs/capturas-almacen/ (C-CAPTURAS-ALMACEN: el paquete no tiene sitio).
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');

describe('C-SOCIO-FLOTA: la guía pública', () => {
  it('está completa en español e inglés, con sus capturas en su idioma', () => {
    const { es, en } = GUIAS_SOCIO_FLOTA;
    expect(en.id).toBe(es.id);
    expect(en.pasos.length).toBe(es.pasos.length);
    for (const [idioma, g] of [
      ['es', es],
      ['en', en],
    ] as const) {
      expect(g.capturas?.length).toBe(CAPTURAS_SOCIO_FLOTA.length);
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
        'luis',
        'asistente virtual',
        '3 %',
        'crédito',
        'credit',
      ])
        expect(texto).not.toContain(p);
    }
  });

  it('se publica en Docs si y solo si sus capturas existen', () => {
    const existen = (['es', 'en'] as const).every((i) =>
      (GUIAS_SOCIO_FLOTA[i].capturas ?? []).every(
        (c) => existsSync(join(PUBLICO, c.src)) || CAPTURAS_EN_ALMACEN.has(c.src),
      ),
    );
    expect(SOCIO_FLOTA_PUBLICADA, 'cambia SOCIO_FLOTA_PUBLICADA al tomar las capturas').toBe(
      existen,
    );
    for (const idioma of ['es', 'en'] as const) {
      const ids = DOCS[idioma].flatMap((s) => s.guias.map((g) => g.id));
      expect(ids.includes('fleet-partner')).toBe(SOCIO_FLOTA_PUBLICADA);
    }
  });
});
