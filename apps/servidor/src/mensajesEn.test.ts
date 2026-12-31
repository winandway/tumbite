import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enIdiomaDePeticion, MENSAJES_EN } from './mensajesEn';
import { mundo } from './pruebas/ayuda';

/**
 * Candado C-INGLES-PRINCIPAL: todo mensaje que el servidor le muestra a una persona tiene su
 * versión en inglés. Si alguien escribe un ErrorDatos nuevo o un mensaje de validación nuevo sin
 * agregarlo a MENSAJES_EN, esta prueba se pone en rojo.
 */
const archivos = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const r = join(dir, n);
    if (statSync(r).isDirectory()) return n === 'pruebas' ? [] : archivos(r);
    return r.endsWith('.ts') && !r.endsWith('.test.ts') ? [r] : [];
  });

const ESPANOL =
  /[ñáéíóú¿¡]|\b(el|la|de|que|tu|un|una|no|para|ya|se|es|esa|ese|este|esta|los|las|con|en|debe|ser|fecha)\b/i;

/** Los textos entre comillas dentro de cada «new ErrorDatos(…)». */
function deErrorDatos(s: string): string[] {
  const out: string[] = [];
  for (let i = s.indexOf('new ErrorDatos('); i !== -1; i = s.indexOf('new ErrorDatos(', i + 1)) {
    let p = 1;
    let j = i + 'new ErrorDatos('.length;
    const desde = j;
    while (j < s.length && p > 0) {
      if (s[j] === '(') p++;
      else if (s[j] === ')') p--;
      j++;
    }
    for (const m of s.slice(desde, j - 1).matchAll(/'((?:[^'\\]|\\.)*)'/g))
      if (m[1] && m[1].includes(' ') && ESPANOL.test(m[1])) out.push(m[1]);
  }
  return out;
}

/** Los mensajes de los esquemas de validación (lo que sale cuando un campo está mal). */
function deEsquemas(s: string): string[] {
  const out: string[] = [];
  for (const m of s.matchAll(
    /(?:(?:message|error):\s*|\.(?:min|max|email|regex|length|url|int|positive|nonnegative|gte|lte|refine)\([^'`)]*?)'((?:[^'\\]|\\.)+)'/g,
  ))
    if (m[1] && m[1].includes(' ') && ESPANOL.test(m[1])) out.push(m[1]);
  return out;
}

/**
 * C-INGLES-LIMITE (2 dic 2026): los textos que se traducen a mano con `enIdiomaDePeticion('…')` (el
 * aviso de «demasiados intentos» salía en español en la app en inglés porque nadie los revisaba).
 */
function deTraduccionAMano(s: string): string[] {
  const out: string[] = [];
  for (const m of s.matchAll(/enIdiomaDePeticion\(\s*'((?:[^'\\]|\\.)+)'/g))
    if (m[1] && ESPANOL.test(m[1])) out.push(m[1]);
  return out;
}

/** Textos de pantalla con su versión en inglés en el mismo archivo (no los traduce el servidor). */
const CON_SU_INGLES = /(camilaChat|permisoIaPorPlataforma)\.ts$/;

describe('mensajes del servidor en inglés', () => {
  it('cada mensaje para la persona tiene su traducción', () => {
    const servidor = archivos(join(__dirname));
    const compartido = archivos(join(__dirname, '..', '..', '..', 'packages', 'compartido', 'src'));
    const faltan = new Set<string>();
    for (const f of [...servidor, ...compartido]) {
      const s = readFileSync(f, 'utf8');
      const msgs = [
        ...deErrorDatos(s),
        ...deTraduccionAMano(s),
        // C-INGLES-LIMITE (2 dic 2026): los mensajes de validación de TODOS los archivos (antes solo
        // algunos, y se colaban textos en español en la app en inglés). Los diccionarios de pantalla
        // que ya traen su inglés al lado (`es: {…}, en: {…}`) no pasan por el servidor.
        ...(CON_SU_INGLES.test(f) ? [] : deEsquemas(s)),
      ];
      for (const m of msgs) if (!MENSAJES_EN.has(m)) faltan.add(m);
    }
    expect([...faltan]).toEqual([]);
  });

  it('C-SCOOTER-ES-MOTO: lo que falta para cambiar el tipo del vehículo también sale en inglés', () => {
    expect(
      enIdiomaDePeticion(
        'Para pasarlo a carro, primero sube en su ficha: la foto del interior, el seguro.',
        'en',
      ),
    ).toBe('To change it to car, first upload in their file: the interior photo, the insurance.');
  });

  it('el servidor contesta en el idioma que pide la app', async () => {
    const m = mundo();
    const pedir = (idioma: string) =>
      m.crudo('/datos/cuentas/entrar', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-idioma': idioma,
          'cf-connecting-ip': '10.9.9.9',
        },
        body: JSON.stringify({ correo: 'nadie@ejemplo.com', clave: 'clave-que-no-existe' }),
      });
    // C-MENSAJES-ACCESO (24 nov 2026): un correo sin cuenta se dice tal cual, en los dos idiomas.
    expect(((await (await pedir('en')).json()) as { error: string }).error).toBe(
      'There’s no account with that email.',
    );
    expect(((await (await pedir('es')).json()) as { error: string }).error).toBe(
      'No hay ninguna cuenta con ese correo.',
    );
  });
});

describe('mensajes con datos variables (Flex)', () => {
  it('se traducen las palabras fijas y se conservan los datos', async () => {
    const { enIdiomaDePeticion } = await import('./mensajesEn');
    expect(
      enIdiomaDePeticion('Faltan 3 paquetes por escanear (o márcalos como faltantes).', 'en'),
    ).toBe('3 packages still need to be scanned (or marked as missing).');
    expect(enIdiomaDePeticion('Para entregar falta: la foto, el PIN.', 'en')).toBe(
      'To deliver you still need: the photo, the PIN.',
    );
    expect(enIdiomaDePeticion('Para entregar falta: la foto, el PIN.', 'es')).toBe(
      'Para entregar falta: la foto, el PIN.',
    );
  });
});

// C-COPIA-A-SU-HORA (F0-9, 16 dic 2026): la vuelta dice cuántos archivos tiene la copia y cuántos dice
// su marca; ese mensaje lleva números y se traduce por patrón.
describe('mensajes con datos variables (copia de la base)', () => {
  it('«esa copia no cuadra» sale en inglés con sus dos números', async () => {
    const { enIdiomaDePeticion } = await import('./mensajesEn');
    expect(
      enIdiomaDePeticion('Esa copia no cuadra: tiene 497 archivos y su marca dice 498.', 'en'),
    ).toBe('That backup doesn’t add up: it has 497 files and its marker says 498.');
  });
});
