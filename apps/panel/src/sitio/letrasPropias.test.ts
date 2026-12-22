import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-LETRAS-PROPIAS (21 dic 2026, importadora de China) — todos los países. El sitio y los paneles se abren
 * desde China, donde Google Fonts tarda o no abre: Poppins y Montserrat se sirven desde el propio
 * sitio (`public/letras`), sin pedir nada a fonts.googleapis.com ni a fonts.gstatic.com.
 */
const raiz = resolve(__dirname, '../..');
const html = readFileSync(resolve(raiz, 'index.html'), 'utf8');

describe('C-LETRAS-PROPIAS: las letras salen del propio sitio', () => {
  it('la página no pide letras a Google', () => {
    expect(html).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/);
  });

  it('cada letra que declara la página existe en public/letras', () => {
    const archivos = [...html.matchAll(/url\((\/letras\/[^)]+)\)/g)].map((m) => m[1] as string);
    expect(archivos.length).toBeGreaterThanOrEqual(5);
    for (const a of archivos) expect(existsSync(resolve(raiz, 'public', `.${a}`)), a).toBe(true);
    // Los pesos que usa el diseño: Poppins 600 a 900 y Montserrat de 400 a 700.
    const pesosPoppins = [...html.matchAll(/font-family: Poppins;[^}]*?font-weight: (\d+);/g)].map(
      (m) => m[1],
    );
    for (const peso of ['600', '700', '800', '900']) expect(pesosPoppins).toContain(peso);
    expect(html).toMatch(/font-family: Montserrat;[\s\S]*?font-weight: 400 700;/);
  });
});
