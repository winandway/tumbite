/* eslint-disable security/detect-non-literal-fs-filename -- carpetas temporales propias de la prueba */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { unaSolaVez } from '../una-sola-vez.mjs';

/**
 * C-FUENTES-UNA-VEZ (12 dic 2026, dieta del paquete, orden de Gerencia) — todos los países. Las tres
 * apps web (cliente en /app, Driver en /driver, Merchant en /restaurant) traían cada una su copia de
 * las mismas fuentes e íconos (unos 4 MB repetidos). Driver y Merchant pasan a pedir la copia de /app:
 * mismos bytes, misma dirección para el navegador de las tres, y el paquete sigue bajo su tope.
 */
const dirs = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function paquete(archivos) {
  const d = mkdtempSync(join(tmpdir(), 'paquete-'));
  dirs.push(d);
  for (const [ruta, contenido] of Object.entries(archivos)) {
    mkdirSync(dirname(join(d, ruta)), { recursive: true });
    writeFileSync(join(d, ruta), contenido);
  }
  return d;
}
const FUENTE = 'assets/__node_modules/_expo-google-fonts/poppins/700Bold/Poppins_700Bold.08c2.ttf';

describe('C-FUENTES-UNA-VEZ: lo idéntico de las apps web viaja una sola vez', () => {
  it('Driver y Merchant piden la copia de /app y la suya no viaja', () => {
    const d = paquete({
      [`app/${FUENTE}`]: 'BYTES',
      [`driver/${FUENTE}`]: 'BYTES',
      [`restaurant/${FUENTE}`]: 'BYTES',
      'driver/_expo/static/js/web/entry.js': `x("/driver/${FUENTE}")`,
      'restaurant/_expo/static/js/web/entry.js': `x("/restaurant/${FUENTE}")`,
      'app/_expo/static/js/web/entry.js': `x("/app/${FUENTE}")`,
    });
    const r = unaSolaVez(d);
    expect(r.quitados).toBe(2);
    expect(r.bytes).toBe(10);
    expect(existsSync(join(d, `app/${FUENTE}`))).toBe(true);
    expect(existsSync(join(d, `driver/${FUENTE}`))).toBe(false);
    expect(existsSync(join(d, `restaurant/${FUENTE}`))).toBe(false);
    expect(readFileSync(join(d, 'driver/_expo/static/js/web/entry.js'), 'utf8')).toBe(
      `x("/app/${FUENTE}")`,
    );
    expect(readFileSync(join(d, 'restaurant/_expo/static/js/web/entry.js'), 'utf8')).toBe(
      `x("/app/${FUENTE}")`,
    );
    expect(readFileSync(join(d, 'app/_expo/static/js/web/entry.js'), 'utf8')).toBe(
      `x("/app/${FUENTE}")`,
    );
  });

  it('un archivo con el mismo nombre pero otros bytes se queda donde está', () => {
    const d = paquete({
      [`app/${FUENTE}`]: 'BYTES',
      [`driver/${FUENTE}`]: 'OTROS',
      'driver/_expo/static/js/web/entry.js': `x("/driver/${FUENTE}")`,
    });
    expect(unaSolaVez(d).quitados).toBe(0);
    expect(existsSync(join(d, `driver/${FUENTE}`))).toBe(true);
    expect(readFileSync(join(d, 'driver/_expo/static/js/web/entry.js'), 'utf8')).toBe(
      `x("/driver/${FUENTE}")`,
    );
  });

  it('lo que solo tiene una app no se toca', () => {
    const d = paquete({ [`driver/${FUENTE}`]: 'BYTES' });
    expect(unaSolaVez(d).quitados).toBe(0);
    expect(existsSync(join(d, `driver/${FUENTE}`))).toBe(true);
  });

  it('el empaquetado lo corre antes de revisar el paquete', () => {
    const guion = readFileSync(new URL('../empaquetar.sh', import.meta.url), 'utf8');
    const paso = guion.indexOf('node scripts/una-sola-vez.mjs "$SALIDA"');
    expect(paso).toBeGreaterThan(guion.indexOf('node scripts/sin-arroba.mjs "$SALIDA/restaurant"'));
    expect(paso).toBeLessThan(guion.indexOf('node scripts/verificar-paquete.mjs'));
  });
});

describe('C-TROZOS-UNA-VEZ: el guion solo toca una página si la puede armar idéntica', () => {
  const pie = '<footer class="pie"><a href="/x">Divoox</a></footer>';
  const barra = (activa) =>
    `<aside class="docs-barra"><nav><details${activa ? ' open' : ''}><summary>A</summary><ul><li><a href="/a"${activa === '/a' ? ' class="activo"' : ''}>a</a></li><li><a href="/b"${activa === '/b' ? ' class="activo"' : ''}>b</a></li></ul></details></nav></aside>`;
  const pagina = (cuerpo) => `<html><body>${cuerpo}${pie}</body></html>`;

  it('lo repetido viaja una vez y cada página se arma con sus bytes', async () => {
    const { compactar, armar } = await import('../trozos-una-vez.mjs');
    const paginas = new Map([
      ['a', pagina(barra('/a'))],
      ['b', pagina(barra('/b'))],
      ['c', pagina(barra(''))],
      ['sola', '<html><body>sin pie</body></html>'],
    ]);
    const { nuevas, trozos, ahorro } = compactar(paginas);
    expect(trozos.size).toBe(2);
    expect(nuevas.has('sola')).toBe(false);
    expect(ahorro).toBeGreaterThan(0);
    for (const [ruta, html] of nuevas) {
      expect(html).not.toContain('<footer');
      expect(armar(html, (n) => trozos.get(n))).toBe(paginas.get(ruta));
    }
  });

  it('un bloque que solo tiene una página, o una página con dos pies, no se toca', async () => {
    const { compactar } = await import('../trozos-una-vez.mjs');
    const { nuevas } = compactar(
      new Map([
        ['una', pagina('')],
        ['doble', `<html>${pie}${pie}</html>`],
      ]),
    );
    expect(nuevas.size).toBe(0);
  });

  it('el empaquetado lo corre antes de revisar el paquete y de mover las páginas', () => {
    const guion = readFileSync(new URL('../empaquetar.sh', import.meta.url), 'utf8');
    const paso = guion.indexOf('node scripts/trozos-una-vez.mjs "$SALIDA"');
    expect(paso).toBeGreaterThan(0);
    expect(paso).toBeLessThan(guion.indexOf('node scripts/verificar-paquete.mjs'));
    expect(paso).toBeLessThan(guion.indexOf('node scripts/paginas-por-servidor.mjs'));
  });
});
