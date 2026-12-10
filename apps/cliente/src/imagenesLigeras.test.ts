// C-IMAGENES-APPS-LIGERAS (10 dic 2026) — todos los países. Las tres apps web viajan dentro del paquete
// del sitio, que tiene tope (C-PAQUETE-TOPE, 112 MB). El 10 dic el primer tren llegó justo al tope:
// siete fotos de relleno del inicio del cliente pesaban 2,4 MB en PNG; en WebP pesan 230 KB. Ninguna
// imagen de las apps pasa de 200 KB: una foto grande va en WebP.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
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
