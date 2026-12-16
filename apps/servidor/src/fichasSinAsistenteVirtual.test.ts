import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * C-FICHAS-SIN-ASISTENTE-VIRTUAL (16 dic 2026, Gerencia) — todos los países, las tres apps. Las
 * fichas públicas de Google Play y del App Store nunca dicen «asistente virtual», «virtual
 * assistant», «bot» ni «inteligencia artificial» (C-CAMILA-SIN-AVISO). El 16 dic las cuatro fichas
 * publicadas de Driver todavía lo decían; Gerencia las corrigió en la consola y este candado
 * impide que un envío por la API lo vuelva a meter.
 */
const leer = (ruta: string) =>
  readFileSync(fileURLToPath(new URL(`../../../${ruta}`, import.meta.url).href), 'utf8');

const FICHAS = [
  'scripts/tiendas/fichas-google-play.json',
  'scripts/tiendas/ficha-apple-cliente-viajes.json',
  'scripts/tiendas/fichas-app-store.mjs',
  'scripts/tiendas/fichaApple.mjs',
  'scripts/tiendas/ficha-por-app.mjs',
];

const PROHIBIDO =
  /asistente virtual|virtual assistant|inteligencia artificial|artificial intelligence|chatbot|\bbot\b/i;

describe('C-FICHAS-SIN-ASISTENTE-VIRTUAL', () => {
  for (const ruta of FICHAS)
    it(`${ruta} no presenta a soporte como una máquina`, () => {
      expect(leer(ruta)).not.toMatch(PROHIBIDO);
    });

  it('la regla atrapa las frases viejas', () => {
    expect('our virtual assistant or a person on the team answers').toMatch(PROHIBIDO);
    expect('te responde nuestra asistente virtual').toMatch(PROHIBIDO);
  });
});
