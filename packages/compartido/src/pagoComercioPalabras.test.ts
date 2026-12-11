import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  TEXTOS_PAGO_COMIDA_CLIENTE,
  TEXTOS_PAGO_COMIDA_CONDUCTOR,
  TEXTOS_PAGO_COMIDA_RESTAURANTE,
  textosPagoParaComercio,
} from './pagoComidaVista';

/**
 * C-PAGO-COMERCIO-PALABRAS (9 dic 2026) — Venezuela y todo país con pago directo al comercio. Un
 * mercado, una farmacia o una recargadora de agua nunca leen «la comida» ni «el restaurante» en el
 * pago directo: leen «la compra» y «el comercio». Un restaurante sigue leyendo lo de siempre.
 */
const todos = (x: unknown): string[] =>
  typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(todos) : [];
const RAIZ = join(__dirname, '..', '..', '..');

describe('C-PAGO-COMERCIO-PALABRAS', () => {
  for (const [nombre, textos] of [
    ['cliente', TEXTOS_PAGO_COMIDA_CLIENTE],
    ['comercio', TEXTOS_PAGO_COMIDA_RESTAURANTE],
    ['conductor', TEXTOS_PAGO_COMIDA_CONDUCTOR],
  ] as const)
    it(`en una tienda, los textos del ${nombre} no dicen comida ni restaurante`, () => {
      const es = todos(textosPagoParaComercio(textos.es, 'es', true)).join(' ');
      const en = todos(textosPagoParaComercio(textos.en, 'en', true)).join(' ');
      expect(es).not.toMatch(/comida|restaurante/i);
      expect(en).not.toMatch(/\bfood\b|restaurant/i);
      // Un restaurante sigue igual.
      expect(textosPagoParaComercio(textos.es, 'es', false)).toBe(textos.es);
    });

  it('cada pantalla del pago directo pasa por la pieza', () => {
    for (const f of [
      'apps/cliente/src/PagoComida.tsx',
      'apps/restaurante/src/PagoComidaRest.tsx',
      'apps/restaurante/src/Inicio.tsx',
      'apps/panel/src/panel/PagoComidaPanel.tsx',
      'apps/panel/src/panel/CuentaSaldoRestaurante.tsx',
      'apps/repartidor/src/grandes/SalidaPagoComida.tsx',
    ])
      expect(readFileSync(join(RAIZ, f), 'utf8'), f).toContain('textosPagoParaComercio(');
  });

  it('el servidor dice en cada pago si el comercio es una tienda', () => {
    const s = readFileSync(join(RAIZ, 'apps/servidor/src/internacional/pagoComida.ts'), 'utf8');
    expect(s).toContain('tienda: !conMenu(f.tipo_comercio)');
  });
});
