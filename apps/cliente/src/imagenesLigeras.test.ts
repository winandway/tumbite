// C-IMAGENES-APPS-LIGERAS (10 dic 2026) — todos los países. Las tres apps web viajan dentro del paquete
// del sitio, que tiene tope (C-PAQUETE-TOPE, 112 MB). El 10 dic el primer tren llegó justo al tope:
// siete fotos de relleno del inicio del cliente pesaban 2,4 MB en PNG; en WebP pesan 230 KB. Ninguna
// imagen de las apps pasa de 200 KB: una foto grande va en WebP.
// C-PAQUETE-ILUSTRACIONES-WEBP (12 dic 2026): el paquete llegó a 112,7 MB y las once ilustraciones
// del inicio del cliente (y la de Comida de Driver) pesaban casi 1 MB en PNG; en WebP, unos 150 KB.
// Ningún PNG que use el código de las apps pasa de 70 KB: una ilustración o foto va en WebP.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = join(__dirname, '..', '..', '..');
const CARPETAS = ['apps/cliente/assets', 'apps/repartidor/assets', 'apps/restaurante/assets'];
const TOPE = 200 * 1024;

function imagenes(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const ruta = join(dir, e.name);
    if (e.isDirectory()) return imagenes(ruta);
    return /\.(png|jpe?g|webp)$/i.test(e.name) ? [ruta] : [];
  });
}

describe('C-IMAGENES-APPS-LIGERAS', () => {
  it('ninguna imagen de las apps pasa de 200 KB', () => {
    const pesadas = CARPETAS.flatMap((c) => imagenes(join(RAIZ, c)))
      .map((ruta) => ({
        ruta: ruta.slice(RAIZ.length + 1),
        kb: Math.round(statSync(ruta).size / 1024),
      }))
      .filter((f) => f.kb * 1024 > TOPE);
    expect(pesadas).toEqual([]);
  });
});

const TOPE_PNG = 70 * 1024;

function fuentes(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const ruta = join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : fuentes(ruta);
    return /\.(tsx?)$/.test(e.name) && !/\.test\./.test(e.name) ? [ruta] : [];
  });
}

describe('C-PAQUETE-ILUSTRACIONES-WEBP', () => {
  it('ningún PNG que usa el código de las apps pasa de 70 KB', () => {
    const usados = new Set<string>();
    for (const app of ['apps/cliente', 'apps/repartidor', 'apps/restaurante'])
      for (const f of fuentes(join(RAIZ, app, 'src'))) {
        const texto = readFileSync(f, 'utf8');
        for (const m of texto.matchAll(/['"](\.{1,2}\/[^'"]+\.png)['"]/g))
          if (m[1]) usados.add(resolve(dirname(f), m[1]));
      }
    expect(usados.size).toBeGreaterThan(5);
    const pesados = [...usados]
      .filter((r) => statSync(r).size > TOPE_PNG)
      .map((r) => r.slice(RAIZ.length + 1));
    expect(pesados).toEqual([]);
  });
});
