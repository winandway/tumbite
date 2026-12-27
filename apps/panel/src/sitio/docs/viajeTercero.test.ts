import { describe, expect, it } from 'vitest';
import { capturaExiste } from './capturasAlmacenPruebas';
import { DOCS } from './guias';
import {
  CAPTURAS_VIAJE_TERCERO,
  GUIA_VIAJE_TERCERO,
  VIAJE_TERCERO_PUBLICADA,
} from './viajeTercero';

/**
 * C-VIAJE-TERCERO (6 dic 2026) — todos los países con Moto o Carro. La guía «Pide un viaje para otra
 * persona» está completa en los dos idiomas (quien pide, la persona sin app y Driver), sin nada
 * interno, y se publica en Docs exactamente cuando sus capturas existen (ninguna guía sin capturas).
 */

describe('C-VIAJE-TERCERO: la guía pública', () => {
  it('está completa y pareja en español e inglés', () => {
    const { es, en } = GUIA_VIAJE_TERCERO;
    expect(en.id).toBe(es.id);
    expect(en.pasos.length).toBe(es.pasos.length);
    expect(en.explicacion?.length).toBe(es.explicacion?.length);
    expect(en.preguntas?.length).toBe(es.preguntas?.length);
    for (const [idioma, g] of [
      ['es', es],
      ['en', en],
    ] as const) {
      expect(g.capturas?.map((c) => c.src)).toEqual(
        CAPTURAS_VIAJE_TERCERO.map((n) => `/docs/recorrido-viaje-tercero-${n}-${idioma}.webp`),
      );
      for (const q of g.preguntas ?? []) expect(q).toMatch(/\?$/);
      const texto = JSON.stringify(g).toLowerCase();
      for (const p of ['pronto', 'coming soon', 'tumbite', '/datos', 'superadmin', 'stripe'])
        expect(texto).not.toContain(p);
      // Habla de las tres partes: quien pide, la persona y el conductor.
      expect(texto).toMatch(idioma === 'es' ? /conductor/ : /driver/);
    }
    // En inglés, nada de pago móvil (C-CAPTURAS-POR-IDIOMA: ejemplos de Estados Unidos).
    expect(JSON.stringify(en).toLowerCase()).not.toContain('pago móvil');
  });

  it('C-WEB-EMERGENCIA-PRIMERO: un cobro indebido va a soporte; el botón es solo para emergencias', () => {
    const { es, en } = GUIA_VIAJE_TERCERO;
    expect(es.nota).toMatch(/intenta cobrarle, escríbele a soporte/);
    expect(es.nota).toContain('El botón «Seguridad» es solo para emergencias.');
    expect(en.nota).toMatch(/tries to charge them, contact support/);
    expect(en.nota).toContain('The “Safety” button is only for emergencies.');
    for (const g of [es, en]) expect(g.nota).toContain('divoox.com/support');
  });

  it('se publica en Docs si y solo si sus capturas existen', () => {
    const existen = (['es', 'en'] as const).every((i) =>
      (GUIA_VIAJE_TERCERO[i].capturas ?? []).every((c) => capturaExiste(c.src)),
    );
    expect(VIAJE_TERCERO_PUBLICADA, 'cambia VIAJE_TERCERO_PUBLICADA al tomar las capturas').toBe(
      existen,
    );
    for (const idioma of ['es', 'en'] as const) {
      const pedir = DOCS[idioma].find((s) => s.id === 'ordering')?.guias ?? [];
      expect(pedir.some((g) => g.id === 'ride-for-someone-else')).toBe(VIAJE_TERCERO_PUBLICADA);
    }
  });
});
