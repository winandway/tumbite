import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { revisarPaquete } from './revisar-paquete.mjs';

/** C-DOMINIO-DIVISIONES: el paquete del panel de empresas no lleva nada del equipo. */
function paquete(
  js,
  {
    html = '<meta name="robots" content="noindex" />',
    robots = 'User-agent: *\nDisallow: /\n',
    worker = 'export default { fetch: (r, env) => env.ASSETS.fetch(r) };',
  } = {},
) {
  const dir = mkdtempSync(join(tmpdir(), 'flex-paquete-'));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.html'), html);
  writeFileSync(join(dir, 'robots.txt'), robots);
  writeFileSync(join(dir, '_worker.js'), worker);
  writeFileSync(join(dir, 'assets', 'index.js'), js);
  return dir;
}

describe('C-DOMINIO-DIVISIONES: revisar el paquete del panel de empresas', () => {
  it('un paquete limpio que apunta a divoox.com pasa', () => {
    expect(revisarPaquete(paquete('fetch("https://divoox.com"+"/datos/v1/flex")'))).toEqual([]);
  });

  it('una ruta del equipo lo frena', () => {
    const f = revisarPaquete(paquete('x="https://divoox.com";y="/datos/admin/ayuda"'));
    expect(f.join(' ')).toMatch(/ruta del equipo/);
  });

  it('la pieza del sitio que toca la base lo frena', () => {
    const f = revisarPaquete(
      paquete('"https://divoox.com"', { worker: 'export default { fetch: (r, env) => env.DB };' }),
    );
    expect(f.join(' ')).toMatch(/toca la base/);
  });

  it('sin la dirección de la API, o indexable, lo frena', () => {
    expect(revisarPaquete(paquete('fetch("/datos/v1/flex")')).join(' ')).toMatch(/VITE_DATOS_URL/);
    expect(
      revisarPaquete(paquete('"https://divoox.com"', { html: '<title>x</title>', robots: '' })),
    ).toHaveLength(2);
  });
});
