import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  CARPETA_ALMACEN,
  CARPETA_PUBLICA_DOCS,
  capturasDeLaWeb,
  vaAlAlmacen,
} from '../../../scripts/docs/capturasPaquete.mjs';

/**
 * C-PAQUETE-DIETA (21 nov 2026, orden de Gerencia) — todos los países. El paquete del sitio tiene un
 * tope en la plataforma (a 133 MB falló con «Memory limit exceeded»; ver C-PAQUETE-TOPE). El 21 nov
 * llegó a 120,2 MB y una publicación se quedó sin salir. Este candado falla ANTES de publicar, en la
 * máquina de quien trabaja: lo público que viaja en el paquete no puede crecer sin que alguien lo vea.
 * Lo pesado que no es código (PDF, videos, capturas nítidas) vive en el almacén del sitio.
 */
const PUBLICO = join(process.cwd(), 'apps', 'panel', 'public');
/**
 * Hoy pesa unos 44 MB (25 nov: con el catálogo de lugares en formato compacto y 351 capturas de Docs
 * recomprimidas). Al pasar de aquí hay que adelgazar o mandar cosas al almacén.
 */
// 7 dic 2026 (tren de publicación de Gerencia): 46,6 MB con las capturas nuevas de Mi equipo y Tu
// Gerente. Las capturas ya estaban comprimidas (recomprimir daba 0,05 MB). Sube a 47 y queda en FILA.md
// adelgazar: 26 capturas de public/flex son copias exactas de public/docs/flex-* (1,06 MB).
// 7 dic 2026: hecho (C-PAQUETE-DIETA en Flex.tsx, FLEX_EN_DOCS); con las capturas del panel del Gerente
// quedó en 46,5 MB.
// 8 dic 2026 (C-GERENTE-OPERACIONES): con las ocho capturas de «Agregar un Gerente de Operaciones»
// (0,29 MB, ya a calidad 62) llega a 47,05 MB. Sube a 48: el paquete entero sigue muy por debajo del
// límite de la plataforma (C-PAQUETE-TOPE). Lo próximo grande va al almacén.
// 9 dic 2026 (vagón del crédito del conductor): 47,5 MB con las 14 capturas nuevas de «Crédito» y
// «Pasar ganancias a tu saldo» (ya en WebP; recomprimirlas daba 0,09 MB perdiendo nitidez). Se quitaron
// 4 copias exactas de public/flex (FLEX_COPIA_DE_DOCS).
// 11 dic 2026 (sexto tren): con el crédito y las capturas de Operaciones juntos llega a 48,4 MB. Sube a
// 49; el paquete sigue muy por debajo del límite de la plataforma (C-PAQUETE-TOPE). Queda en FILA.md
// quitar las 13 capturas de Docs que son copias exactas de otra (mismos bytes, otro nombre).
// 13 dic 2026 (C-MOTOCARGA): 49,06 MB con las cuatro capturas de las guías de la Motocarga (0,09 MB,
// solo las que usan las guías). Ya no quedan copias exactas que quitar. Sube a 49,5; el paquete sigue
// muy por debajo del límite de la plataforma (C-PAQUETE-TOPE). Lo próximo grande va al almacén.
// 14 dic 2026 (C-CARGA-REFRIGERADA): las diez capturas del camión refrigerado van al almacén
// (C-CAPTURAS-ALMACEN), fuera del paquete.
// 17 dic 2026 (C-LLEGUE-LEJOS-HONESTO): main estaba en 49,49 MB y la guía «Tu conductor dice que llegó»
// suma 3 capturas de 0,08 MB en total (ya a calidad 55 y 480 de ancho; las 12 más pesadas de Docs ya
// están comprimidas, recomprimirlas no ahorra nada). Sube a 49,7; sigue muy por debajo del límite de la
// plataforma (C-PAQUETE-TOPE).
// 18 dic 2026 (C-TIMBRE-BIENVENIDA): main estaba en 49,54 MB y la guía «La prueba de timbre» suma 10
// capturas REALES de Driver (0,25 MB en total, ya en WebP a calidad 62 y 540 de ancho; recomprimirlas
// más las deja ilegibles). Sube a 50; sigue muy por debajo del límite de la plataforma (C-PAQUETE-TOPE).
const TOPE_PUBLICO_MB = 50;
const TOPE_ARCHIVO_KB = 400;
const PROHIBIDAS = /\.(pdf|mp4|mov|webm|zip|psd|ai|wav\.bak)$/i;

function recorrer(dir: string): { ruta: string; bytes: number }[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const ruta = join(dir, e.name);
    return e.isDirectory() ? recorrer(ruta) : [{ ruta, bytes: statSync(ruta).size }];
  });
}

describe('C-PAQUETE-DIETA: lo público del sitio no engorda el paquete', () => {
  const archivos = recorrer(PUBLICO);

  it(`todo lo público pesa menos de ${TOPE_PUBLICO_MB} MB`, () => {
    const mb = archivos.reduce((s, a) => s + a.bytes, 0) / 1048576;
    expect(
      mb,
      `apps/panel/public pesa ${mb.toFixed(1)} MB: recomprime imágenes o manda lo pesado al almacén`,
    ).toBeLessThan(TOPE_PUBLICO_MB);
  });

  it('ni PDF ni videos ni comprimidos viajan en el paquete: van al almacén', () => {
    expect(archivos.filter((a) => PROHIBIDAS.test(a.ruta)).map((a) => a.ruta)).toEqual([]);
  });

  it(`ningún archivo público pasa de ${TOPE_ARCHIVO_KB} KB`, () => {
    const pesados = archivos
      .filter((a) => a.bytes > TOPE_ARCHIVO_KB * 1024)
      .map((a) => `${a.ruta.replace(PUBLICO, '')} (${Math.round(a.bytes / 1024)} KB)`);
    expect(pesados).toEqual([]);
  });
});

/**
 * C-PAQUETE-LIVIANO (22 dic 2026, orden de Gerencia) — todos los países. Al juntar Flex China lo
 * público llegó a 50,02 MB con tope de 50 y se salvó comprimiendo una letra: cada rama nueva lo iba a
 * romper. Las capturas del recorrido (815, 22,9 MB) pasaron al almacén (C-CAPTURAS-ALMACEN) y lo
 * público bajó a unos 27 MB. Este candado avisa en ROJO con menos de 5 MB libres, para adelgazar
 * con tiempo y nunca a la carrera en medio de un tren.
 */
const MARGEN_MINIMO_MB = 5;
/** Una letra reducida a sus caracteres (latino) pesa menos de 40 KB; la completa, 70 o más. */
const TOPE_LETRA_KB = 48;

describe('C-PAQUETE-LIVIANO: lo público deja margen y lo pesado vive en el almacén', () => {
  const archivos = recorrer(PUBLICO);

  it(`quedan al menos ${MARGEN_MINIMO_MB} MB libres bajo el tope de ${TOPE_PUBLICO_MB} MB`, () => {
    const mb = archivos.reduce((s, a) => s + a.bytes, 0) / 1048576;
    const libres = TOPE_PUBLICO_MB - mb;
    expect(
      libres,
      `apps/panel/public pesa ${mb.toFixed(2)} MB y deja ${libres.toFixed(2)} MB libres: manda capturas ` +
        'al almacén (docs/capturas-almacen/ y node scripts/docs/subir-capturas-almacen.mjs) antes de seguir',
    ).toBeGreaterThanOrEqual(MARGEN_MINIMO_MB);
  });

  it('las capturas del recorrido viven en el almacén, salvo las que usa la web fuera de Docs', () => {
    const deLaWeb = capturasDeLaWeb();
    const enElPaquete = readdirSync(CARPETA_PUBLICA_DOCS).filter((n) => vaAlAlmacen(n, deLaWeb));
    expect(
      enElPaquete,
      'muévelas a docs/capturas-almacen/ (npm run recorrido:docs ya lo hace)',
    ).toEqual([]);
  });

  it('la web fuera de Docs tiene sus capturas en el paquete (el candado visual no ve el almacén)', () => {
    const faltan = [...capturasDeLaWeb()].filter((n) => !existsSync(join(CARPETA_PUBLICA_DOCS, n)));
    expect(faltan).toEqual([]);
  });

  it('ninguna captura está dos veces (en el paquete y en el almacén)', () => {
    const almacen = new Set(readdirSync(CARPETA_ALMACEN));
    expect(readdirSync(CARPETA_PUBLICA_DOCS).filter((n) => almacen.has(n))).toEqual([]);
  });

  it(`las letras del paquete van en woff2 y reducidas a sus caracteres (menos de ${TOPE_LETRA_KB} KB)`, () => {
    const malas = archivos
      .filter((a) => /\.(woff2?|ttf|otf|eot)$/i.test(a.ruta))
      .filter((a) => !a.ruta.endsWith('.woff2') || a.bytes > TOPE_LETRA_KB * 1024)
      .map((a) => `${a.ruta.replace(PUBLICO, '')} (${Math.round(a.bytes / 1024)} KB)`);
    expect(malas, 'conviértela a woff2 con solo el alfabeto que usa la página').toEqual([]);
  });
});
