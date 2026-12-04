import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-RECARGA-TRAS-PUBLICAR (4 dic 2026): Richard estaba aprobando una ficha de verificación cuando la
 * publicación del panel cambió el nombre de los archivos; la pestaña abierta pidió el viejo y el botón
 * «Aprobar» devolvió «Failed to fetch dynamically imported module». La pestaña tiene que recargarse sola
 * una vez y seguir funcionando.
 */
describe('C-RECARGA-TRAS-PUBLICAR: la pestaña abierta se recupera cuando se publica', () => {
  const fuente = readFileSync(join(__dirname, 'main.tsx'), 'utf8');

  it('escucha el fallo de los archivos con nombre nuevo de Vite', () => {
    expect(fuente).toMatch(/addEventListener\('vite:preloadError'/);
    expect(fuente).toMatch(/preventDefault\(\)/);
  });

  it('recarga una sola vez y no entra en bucle', () => {
    expect(fuente).toMatch(/sessionStorage\.getItem\(CLAVE_RECARGA\)/);
    expect(fuente).toMatch(/60_000/);
    expect(fuente).toMatch(/window\.location\.reload\(\)/);
  });

  it('la escucha se registra antes de montar la app', () => {
    const escucha = fuente.indexOf('vite:preloadError');
    const monta = fuente.indexOf('createRoot(');
    expect(escucha).toBeGreaterThan(-1);
    expect(escucha).toBeLessThan(monta);
  });
});
