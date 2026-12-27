import { describe, expect, it } from 'vitest';
import { capturaExiste } from './capturasAlmacenPruebas';
import { DOCS } from './guias';
import { CAMIONES_PUBLICADA, CAPTURAS_CAMIONES, GUIAS_CAMIONES } from './camiones';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard) — Venezuela, visible desde cualquier país.
 * Las dos guías (contratar un camión y ofrecer tu camión) están completas en los dos idiomas, cada
 * captura en su idioma, sin nada interno, y se publican en Docs exactamente cuando sus capturas reales
 * existen (ninguna guía sin capturas).
 */
const PARTES = ['cliente', 'conductor'] as const;

describe('C-CAMIONES-CLASIFICADOS: las guías públicas', () => {
  it('están completas en español e inglés, con sus capturas en su idioma', () => {
    for (const parte of PARTES) {
      const es = GUIAS_CAMIONES.es[parte];
      const en = GUIAS_CAMIONES.en[parte];
      expect(en.id).toBe(es.id);
      expect(en.pasos.length).toBe(es.pasos.length);
      expect(en.capturas?.length).toBe(es.capturas?.length);
      for (const [idioma, g] of [
        ['es', es],
        ['en', en],
      ] as const) {
        expect(g.capturas?.length).toBeGreaterThanOrEqual(3);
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
          'startup',
          'beta',
        ])
          expect(texto).not.toContain(p);
      }
    }
    const todas = PARTES.flatMap((p) => GUIAS_CAMIONES.es[p].capturas ?? []).map((c) => c.src);
    expect(todas).toEqual(CAPTURAS_CAMIONES.map((n) => `/docs/camiones-${n}-es.webp`));
  });

  it('al cliente no se le habla de la comisión, y Divoox no cobra el flete', () => {
    const es = JSON.stringify(GUIAS_CAMIONES.es.cliente).toLowerCase();
    const en = JSON.stringify(GUIAS_CAMIONES.en.cliente).toLowerCase();
    expect(es).not.toContain('comisión');
    expect(en).not.toContain('commission');
    expect(es).toContain('divoox no cobra ese dinero');
    expect(en).toContain('divoox does not collect that money');
    // El trato se cierra en el chat: es la regla que protege a los dos.
    expect(es).toContain('cierra tu trato');
    expect(en).toContain('close your deal');
  });

  it('C-CAMIONES-WEB-Y-APP: al camionero se le dice por dónde entra hoy, no un botón que su app no trae', () => {
    for (const idioma of ['es', 'en'] as const) {
      const g = GUIAS_CAMIONES[idioma].conductor;
      expect(g.pasos[0]).toContain('divoox.com/cargas');
      expect(g.explicacion?.[0]).toContain('divoox.com/cargas');
      expect(JSON.stringify(g)).not.toMatch(/toca «Camiones»|tap “Trucks/);
    }
    // Y que entrar por la web cierra la app sin apagar los avisos.
    expect(GUIAS_CAMIONES.es.conductor.explicacion?.[1]).toMatch(/se cierra en la app.*avisos/);
    expect(GUIAS_CAMIONES.en.conductor.explicacion?.[1]).toMatch(
      /signs you out of the app.*notices/,
    );
  });

  it('en inglés es una persona en Estados Unidos que contrata en Venezuela, sin ciudades ni pagos de allá', () => {
    const en = JSON.stringify(GUIAS_CAMIONES.en);
    expect(en).toContain('United States');
    expect(en).toContain('Venezuela');
    expect(en.toLowerCase()).not.toMatch(/el vig|valencia|bolívar|pago móvil|mobile payment/);
  });

  it('se publican en Docs si y solo si sus capturas existen', () => {
    const existen = (['es', 'en'] as const).every((i) =>
      PARTES.every((p) => (GUIAS_CAMIONES[i][p].capturas ?? []).every((c) => capturaExiste(c.src))),
    );
    expect(CAMIONES_PUBLICADA, 'cambia CAMIONES_PUBLICADA al tomar las capturas').toBe(existen);
    for (const idioma of ['es', 'en'] as const) {
      const ids = DOCS[idioma].flatMap((s) => s.guias.map((g) => g.id));
      expect(ids.includes('hire-a-truck')).toBe(CAMIONES_PUBLICADA);
      expect(ids.includes('offer-your-truck')).toBe(CAMIONES_PUBLICADA);
    }
  });
});
