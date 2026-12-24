import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * T7 (23 dic 2026, Gerencia) — todos los países · las tres apps. «¿Olvidaste tu contraseña?» abría la
 * página en inglés con la app en español: la dirección salía sin el idioma. Vista en ROJO.
 */
describe('las páginas de divoox.com que abre el acceso van en el idioma de la app', () => {
  it('ninguna dirección fija sale sin su idioma', () => {
    const acceso = readFileSync(join(import.meta.dirname, 'Acceso.tsx'), 'utf8');
    expect(acceso).not.toMatch(/abrirPagina\(`\$\{URL_SERVIDOR\}\//);
    expect(
      acceso.split(
        "abrirPagina(`${URL_SERVIDOR}${enIdiomaDireccion('/forgot-password', idioma)}`)",
      ),
    ).toHaveLength(3);
  });
});
