// Pasa las capturas REALES de la portada a WebP livianas (C-PORTADA-CAMPANA, 30 nov 2026): cada una
// recortada a la pantalla de un celular (proporción del Pixel 7, la de los guiones) y achicada a
// 432 px de ancho (nítidas en un celular de pantalla densa), para que la portada cargue rápido en un celular de Venezuela (< 60 KB cada una,
// lo exige portadaCampana.test.tsx). Las originales quedan en docs/capturas/portada/.
// Fuentes: capturas-portada.mjs (moto, carro, envios, bienvenida, registro, ganancias) y los guiones de
// Docs de hoy (oferta de Moto, Mi equipo, el restaurante en Divoox Merchant, el menú del cliente).
// Uso: node scripts/recorrido/portada-webp.mjs [--copiar]
/* eslint-disable security/detect-non-literal-fs-filename -- guion local: rutas fijas del repositorio */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const RAIZ = join(import.meta.dirname, '..', '..');
const ORIGINALES = join(RAIZ, 'docs', 'capturas', 'portada');
const RECORRIDO = join(RAIZ, 'docs', 'capturas', 'recorrido');
const REFERIDOS = join(RAIZ, 'docs', 'capturas', 'referidos');
const DESTINO = join(RAIZ, 'apps', 'panel', 'public', 'portada');
mkdirSync(DESTINO, { recursive: true });

/** De dónde sale cada pantalla de la portada, por idioma (las de otros guiones se copian aquí). */
const FUENTES = {
  oferta: {
    es: join(RECORRIDO, 'moto-ve-driver-oferta-v2-es.png'),
    en: join(RECORRIDO, 'moto-us-driver-oferta-v2-en.png'),
  },
  equipo: {
    es: join(REFERIDOS, 'driver-equipo-arriba-es.png'),
    en: join(REFERIDOS, 'driver-equipo-arriba-en.png'),
  },
  comida: {
    es: join(RECORRIDO, 'comida-ve-carrito-total-v3-es.png'),
    en: join(RECORRIDO, 'comida-us-carrito-total-v2-en.png'),
  },
};
const NOMBRES = [
  'moto',
  'carro',
  'envios',
  'comida',
  'bienvenida',
  'registro',
  'oferta',
  'ganancias',
  'equipo',
  'merchant',
];
const COPIAR = process.argv.includes('--copiar');
const PROPORCION = 915 / 412; // alto / ancho de la pantalla del Pixel 7

/** Ancho y alto de un PNG (cabecera IHDR). */
function medidas(png) {
  const b = readFileSync(png);
  return { ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20) };
}

let faltan = 0;
for (const nombre of NOMBRES)
  for (const idioma of ['es', 'en']) {
    const original = join(ORIGINALES, `${nombre}-${idioma}.png`);
    // eslint-disable-next-line security/detect-object-injection -- nombres e idiomas de listas fijas
    const fuente = FUENTES[nombre]?.[idioma];
    // Las de otros guiones se copian solo con --copiar, justo después de tomarlas: si no, una vuelta
    // posterior pisaría la original buena con lo que haya quedado en esa carpeta.
    if (COPIAR && fuente && existsSync(fuente)) copyFileSync(fuente, original);
    if (!existsSync(original)) {
      console.error(`portada: falta ${nombre}-${idioma}.png`);
      faltan++;
      continue;
    }
    const { ancho, alto } = medidas(original);
    const altoPantalla = Math.min(alto, Math.round(ancho * PROPORCION));
    const salida = join(DESTINO, `${nombre}-${idioma}.webp`);
    for (const q of [62, 56, 50, 44]) {
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        String(q),
        '-m',
        '6',
        '-crop',
        '0',
        '0',
        String(ancho),
        String(altoPantalla),
        '-resize',
        '432',
        '0',
        original,
        '-o',
        salida,
      ]);
      if (statSync(salida).size < 26_000) break;
    }
    console.log(`portada: ${nombre}-${idioma}.webp ${Math.round(statSync(salida).size / 1024)} KB`);
  }
if (faltan) process.exitCode = 1;
