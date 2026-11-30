#!/usr/bin/env node
// C-CATALOGO-FOTO (29 nov 2026): fotografía en el SITIO DE PRUEBAS «Leer la foto» y «Foto de una
// lista de precios» en el panel de la tienda de prueba «Mercado Demo», en español y en inglés, para
// la guía pública «Carga tus productos con una foto». Las fotos de muestra (una etiqueta y una lista
// de precios con datos neutros, «Marca Ejemplo») se dibujan aquí mismo. La lectura es real (la IA del
// sitio de pruebas). No guarda ningún producto: solo rellena la ficha y muestra la vista previa.
// Salida: apps/panel/public/docs/tiendas-{leer-foto,foto-lista}-{es,en}.webp
// Uso: node scripts/staging/capturas-catalogo-foto.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { pedirConReintento } from './pedirConReintento.mjs';

const URL_PRUEBAS = 'https://staging.tumbite.com';
const CLAVE = process.env.CLAVE_DEMO ?? 'Demo2026!';
const SALIDA = join(import.meta.dirname, '..', '..', 'apps', 'panel', 'public', 'docs');
const tmp = mkdtempSync(join(tmpdir(), 'catalogo-foto-'));

const r = await pedirConReintento(`${URL_PRUEBAS}/datos/cuentas/entrar`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ correo: 'demo.mercado@ejemplo.com', clave: CLAVE }),
});
const { token } = await r.json();
if (!token) throw new Error('no se pudo entrar con la tienda de prueba');

const MUESTRAS = {
  es: {
    etiqueta: ['Marca Ejemplo', 'Arroz blanco', '1 kg', '$2.80'],
    lista: [
      ['Arroz blanco 1 kg', '2.80'],
      ['Harina de maíz 1 kg', '1.90'],
      ['Aceite vegetal 1 L', '3.50'],
      ['Azúcar 1 kg', '1.60'],
      ['Café molido 500 g', '6.50'],
      ['Pasta corta 500 g', '1.20'],
    ],
    tituloLista: 'Lista de precios',
  },
  en: {
    etiqueta: ['Brand Sample', 'White rice', '2 lb', '$2.80'],
    lista: [
      ['White rice 2 lb', '2.80'],
      ['Corn flour 2 lb', '1.90'],
      ['Vegetable oil 32 oz', '3.50'],
      ['Sugar 2 lb', '1.60'],
      ['Ground coffee 16 oz', '6.50'],
      ['Short pasta 16 oz', '1.20'],
    ],
    tituloLista: 'Price list',
  },
};

const espera = (ms) => new Promise((x) => setTimeout(x, ms));
const webp = (png, nombre) =>
  execFileSync('cwebp', ['-quiet', '-q', '82', png, '-o', join(SALIDA, nombre)]);
const navegador = await chromium.launch();
try {
  // 1. Las fotos de muestra.
  const dibujo = await navegador.newPage({ viewport: { width: 800, height: 800 } });
  const archivos = {};
  for (const [idioma, m] of Object.entries(MUESTRAS)) {
    const [marca, nombre, tam, precio] = m.etiqueta;
    await dibujo.setContent(`<body style="margin:0;display:grid;place-items:center;height:800px;background:#e9e4da;font-family:Helvetica,Arial">
      <div style="width:520px;padding:48px;background:#fff;border-radius:24px;text-align:center;box-shadow:0 8px 30px #0002">
        <div style="font-size:30px;color:#666">${marca}</div>
        <div style="font-size:72px;font-weight:800;margin:20px 0">${nombre}</div>
        <div style="font-size:40px">${tam}</div>
        <div style="font-size:56px;font-weight:800;color:#C20A1A;margin-top:24px">${precio}</div>
      </div></body>`);
    archivos[`etiqueta-${idioma}`] = join(tmp, `etiqueta-${idioma}.png`);
    await dibujo.screenshot({ path: archivos[`etiqueta-${idioma}`] });
    const filas = m.lista
      .map(
        ([n, p]) =>
          `<tr><td style="padding:14px 0;border-bottom:2px dotted #999">${n}</td><td style="text-align:right;border-bottom:2px dotted #999">$${p}</td></tr>`,
      )
      .join('');
    await dibujo.setContent(`<body style="margin:0;display:grid;place-items:center;height:800px;background:#d9d3c7;font-family:Georgia,serif">
      <div style="width:600px;padding:44px;background:#fffdf6;font-size:34px">
        <div style="font-size:48px;font-weight:700;text-align:center;margin-bottom:20px">${m.tituloLista}</div>
        <table style="width:100%;border-collapse:collapse">${filas}</table></div></body>`);
    archivos[`lista-${idioma}`] = join(tmp, `lista-${idioma}.png`);
    await dibujo.screenshot({ path: archivos[`lista-${idioma}`] });
  }

  // 2. El panel de la tienda.
  for (const idioma of ['es', 'en']) {
    const ctx = await navegador.newContext({
      viewport: { width: 1280, height: 1000 },
      baseURL: URL_PRUEBAS,
      locale: idioma === 'en' ? 'en-US' : 'es-US',
    });
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: token, url: URL_PRUEBAS, httpOnly: true },
    ]);
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    const p = await ctx.newPage();
    const ir = async () => {
      await p.goto(`${idioma === 'es' ? '/es' : ''}/panel/products`, { waitUntil: 'networkidle' });
      await p.getByTestId('productos-tienda').waitFor({ timeout: 30_000 });
    };
    const fotos = p.locator('input[type=file][accept^="image"]');

    // 2a. Leer la foto de un producto: la ficha queda rellenada (sin guardar).
    await ir();
    await fotos.last().setInputFiles(archivos[`etiqueta-${idioma}`]);
    await p.getByTestId('leer-foto').waitFor({ timeout: 60_000 });
    await p.getByTestId('leer-foto').click();
    await p
      .getByRole('status')
      .filter({ hasText: idioma === 'es' ? 'leímos la foto' : 'we read the photo' })
      .waitFor({ timeout: 60_000 });
    await espera(800);
    const form = p.locator('form.flex-form').last();
    await form.evaluate((x) => x.scrollIntoView({ block: 'start' }));
    await p.evaluate(() => globalThis.scrollBy(0, -170));
    await espera(500);
    const caja = await form.boundingBox();
    const png1 = join(tmp, `leer-foto-${idioma}.png`);
    await p.screenshot({
      path: png1,
      clip: {
        x: Math.max(0, caja.x - 16),
        y: Math.max(0, caja.y - 150),
        width: caja.width + 32,
        height: Math.min(caja.height + 150, 980),
      },
    });
    webp(png1, `tiendas-leer-foto-${idioma}.webp`);

    // 2b. Foto de una lista de precios: la vista previa de la planilla (sin guardar).
    await ir();
    await fotos.first().setInputFiles(archivos[`lista-${idioma}`]);
    const previa = p.getByTestId('previa-planilla');
    await previa.waitFor({ timeout: 90_000 });
    await espera(800);
    await previa.evaluate((x) => x.scrollIntoView({ block: 'center' }));
    await espera(500);
    const png2 = join(tmp, `foto-lista-${idioma}.png`);
    const c2 = await previa.boundingBox();
    await p.screenshot({
      path: png2,
      clip: {
        x: Math.max(0, c2.x - 16),
        y: Math.max(0, c2.y - 360),
        width: c2.width + 32,
        height: Math.min(c2.height + 380, 980),
      },
    });
    webp(png2, `tiendas-foto-lista-${idioma}.webp`);
    console.log(idioma, 'listo', png1, png2);
    await ctx.close();
  }
} finally {
  await navegador.close();
}
