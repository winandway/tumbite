// C-AGENTE-OFERTA (17 dic 2026) — todos los países. La captura de la guía pública «Por qué te llega un aviso
// de viajes cerca» (Docs, conductores): el aviso tal como llega al celular, con el ícono REAL de Divoox
// Driver y los textos REALES que manda el servidor (los mismos de `textoAvisoConductor`). Es una imagen del
// aviso, no de una pantalla de la app: se arma con una página local y se marca como maqueta fiel en su pie.
// Ejemplos neutros (C-DOCS-SIN-DATOS-REALES): «Ciudad Ejemplo» / «Example City», nada de ciudades reales.
// C-CAPTURAS-POR-IDIOMA: cada idioma con su texto. Salida: docs/capturas-almacen/driver-aviso-viajes-cerca-<es|en>.webp
// (C-CAPTURAS-ALMACEN: se sube con scripts/docs/subir-capturas-almacen.mjs ANTES de publicar la guía).
// Uso: node scripts/docs/capturas-agente-oferta-docs.mjs
/* eslint-disable security/detect-object-injection -- guion local: claves es/en propias */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const RAIZ = join(import.meta.dirname, '..', '..');
const SALIDA = join(RAIZ, 'docs', 'capturas-almacen');
const ORIGINALES = join(RAIZ, 'docs', 'capturas', 'agente-oferta');
mkdirSync(SALIDA, { recursive: true });
mkdirSync(ORIGINALES, { recursive: true });
const icono = `data:image/png;base64,${readFileSync(join(RAIZ, 'apps/repartidor/assets/icon.png')).toString('base64')}`;

const TEXTOS = {
  es: {
    app: 'Divoox Driver',
    ahora: 'ahora',
    titulo: 'Hay 3 viajes de Carro esperando en Ciudad Ejemplo ahora',
    cuerpo:
      'Hay 3 clientes esperando un conductor de Carro en Ciudad Ejemplo. Abre Divoox Driver y conéctate si puedes tomarlos.',
  },
  en: {
    app: 'Divoox Driver',
    ahora: 'now',
    titulo: '3 Car rides are waiting in Example City right now',
    cuerpo:
      '3 riders are waiting for a Car driver in Example City. Open Divoox Driver and go online if you can take them.',
  },
};

const navegador = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});
try {
  for (const idioma of ['es', 'en']) {
    const T = TEXTOS[idioma];
    const pagina = await navegador.newPage({ viewport: { width: 760, height: 280 } });
    await pagina.setContent(`<!doctype html><html lang="${idioma}"><body style="margin:0;background:#dfe3e8;font-family:Roboto,'Helvetica Neue',Arial,sans-serif;display:flex;align-items:center;justify-content:center;height:280px">
<div id="aviso" style="width:680px;background:#fff;border-radius:26px;padding:22px 26px;box-shadow:0 2px 10px rgba(0,0,0,.18)">
  <div style="display:flex;align-items:center;gap:12px;color:#5f6368;font-size:20px">
    <img src="${icono}" width="30" height="30" style="border-radius:8px" alt="">
    <span>${T.app}</span><span>·</span><span>${T.ahora}</span>
  </div>
  <div style="margin-top:12px;font-size:26px;font-weight:600;color:#101010;line-height:1.25">${T.titulo}</div>
  <div style="margin-top:6px;font-size:23px;color:#3c4043;line-height:1.35">${T.cuerpo}</div>
</div></body></html>`);
    const png = join(ORIGINALES, `driver-aviso-viajes-cerca-${idioma}.png`);
    await pagina.locator('#aviso').screenshot({ path: png });
    execFileSync('cwebp', [
      '-quiet',
      '-q',
      '82',
      png,
      '-o',
      join(SALIDA, `driver-aviso-viajes-cerca-${idioma}.webp`),
    ]);
    console.log(`captura: driver-aviso-viajes-cerca-${idioma}`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
