import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-COMERCIO-SIN-PRONTO (14 dic 2026, orden de Gerencia) — todos los países · Merchant y panel del
 * comercio. Lo que ve un comercio no promete lo que viene: nada de «muy pronto», «próximamente»,
 * «coming soon» ni «en construcción» (C-SOLO-LO-TERMINADO). Lo que no está abierto se dice en
 * positivo y sin fecha («Te avisamos apenas…»). Promociones decía «Promotions are coming very soon».
 */
const RAIZ = join(__dirname, '..', '..', '..', '..');
const PROHIBIDO =
  /muy pronto|llegan? pronto|pr[oó]ximamente|coming (very )?soon|en construcci[oó]n|under construction/i;

const sinComentarios = (fuente: string) =>
  fuente
    .split('\n')
    .filter((l) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l))
    .join('\n');

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const ruta = join(dir, n);
    if (statSync(ruta).isDirectory()) return archivos(ruta);
    return /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [ruta] : [];
  });
}

const MERCHANT = archivos(join(RAIZ, 'apps', 'restaurante', 'src'));
const PANEL_COMERCIO = [
  'Promociones.tsx',
  'Anuncios.tsx',
  'MiRestaurante.tsx',
  'MisRestaurantes.tsx',
  'TableroRestaurante.tsx',
  'CuentaSaldoRestaurante.tsx',
].map((n) => join(RAIZ, 'apps', 'panel', 'src', 'panel', n));

describe('lo que ve el comercio no dice «pronto» (C-COMERCIO-SIN-PRONTO)', () => {
  it('revisa la app Merchant entera', () => {
    expect(MERCHANT.length).toBeGreaterThan(20);
  });
  it.each([...MERCHANT, ...PANEL_COMERCIO].map((r) => [r.slice(RAIZ.length + 1), r]))(
    '%s',
    (_n, ruta) => {
      expect(sinComentarios(readFileSync(ruta, 'utf8'))).not.toMatch(PROHIBIDO);
    },
  );
});
