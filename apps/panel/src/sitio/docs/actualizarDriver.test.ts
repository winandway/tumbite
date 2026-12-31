import { describe, expect, it } from 'vitest';
import {
  ACTUALIZAR_DRIVER_PUBLICADA,
  CAPTURAS_ACTUALIZAR_DRIVER,
  GUIA_ACTUALIZAR_DRIVER,
} from './actualizarDriver';
import { capturaExiste } from './capturasAlmacenPruebas';
import { DOCS } from './guias';

/** C-LO-NUEVO-EN-TU-APP — todos los países. La guía, completa en los dos idiomas y nunca sin capturas. */
describe('C-LO-NUEVO-EN-TU-APP: la guía pública', () => {
  const { es, en } = GUIA_ACTUALIZAR_DRIVER;
  it('está completa en español e inglés, y no promete nada de la ubicación', () => {
    expect(en.id).toBe(es.id);
    expect(en.pasos.length).toBe(es.pasos.length);
    expect(en.explicacion?.length).toBe(es.explicacion?.length);
    for (const [idioma, g] of [
      ['es', es],
      ['en', en],
    ] as const) {
      expect(g.capturas?.map((c) => c.src)).toEqual(
        CAPTURAS_ACTUALIZAR_DRIVER.map((n) => `/docs/driver-actualizar-${n}-${idioma}.webp`),
      );
      const texto = JSON.stringify(g).toLowerCase();
      for (const p of ['pronto', 'coming soon', 'tumbite', '/datos', 'superadmin', 'ubicaci'])
        expect(texto).not.toContain(p);
    }
  });
  it('sale en Docs si y solo si sus capturas existen', () => {
    const existen = [es, en].every((g) => (g.capturas ?? []).every((c) => capturaExiste(c.src)));
    expect(ACTUALIZAR_DRIVER_PUBLICADA, 'enciéndela al tomar las capturas').toBe(existen);
    for (const idioma of ['es', 'en'] as const) {
      const guias = DOCS[idioma].find((s) => s.id === 'drivers')?.guias ?? [];
      expect(guias.some((g) => g.id === 'drive-update-app')).toBe(ACTUALIZAR_DRIVER_PUBLICADA);
    }
  });
});
