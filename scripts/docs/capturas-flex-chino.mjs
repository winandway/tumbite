// Capturas en CHINO de las guías públicas de Divoox Flex (C-FLEX-DOCS-CHINO, 22 dic 2026, Richard por
// Gerencia; C-CAPTURAS-POR-IDIOMA). Son las pantallas REALES del panel de empresas (apps/flex, servidor
// de desarrollo de esta computadora) con el panel en chino y datos de ejemplo servidos por el propio
// guion: no toca ninguna base ni el sitio de pruebas. Los ejemplos son de China (una empresa de Yiwu,
// sus centros en Yiwu y Shenzhen, productos con nombre en chino), con nombres neutros y códigos que el
// servidor nunca genera.
// Salida: docs/capturas/funciones/flex-zh-<nombre>-zh.png (originales) y
//         docs/capturas-almacen/flex-zh-<nombre>-zh.webp (las de Docs: no caben en el paquete,
//         C-PAQUETE-DIETA; se suben con scripts/docs/subir-capturas-almacen.mjs, C-CAPTURAS-ALMACEN).
// Uso: node scripts/docs/capturas-flex-chino.mjs [nombre…]   (sin nombres: todas)
/* global document, window -- código que corre dentro de la página del navegador */
import fs from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { DATOS, responder } from './capturas-flex-chino-datos.mjs';

const RAIZ = process.cwd();
const ORIGINALES = join(RAIZ, 'docs', 'capturas', 'funciones');
const ALMACEN = join(RAIZ, 'docs', 'capturas-almacen');
const PUERTO = Number(process.env.PUERTO_FLEX ?? 5199);
const BASE = `http://localhost:${PUERTO}`;
const E = DATOS.empresa.id;
const RAIZ_EMPRESA = `/panel/business/${E}`;
const PRUEBA = process.env.PRUEBA_DIR; // vistas rápidas para mirar, sin tocar el repositorio
fs.mkdirSync(ORIGINALES, { recursive: true });
fs.mkdirSync(ALMACEN, { recursive: true });

/**
 * Cada captura: su nombre, la pantalla y lo que hay que hacer antes de tomarla. `celular` la toma con
 * el ancho de un teléfono; `lleno` toma la página entera.
 */
const CAPTURAS = [
  { nombre: 'inicio', ruta: '', espera: '[data-testid="pasos-listos"]' },
  { nombre: 'perfil', ruta: '/profile', espera: 'form' },
  {
    nombre: 'menu-celular',
    ruta: '',
    celular: true,
    espera: '[data-testid="pasos-listos"]',
    antes: async (p) => {
      await p.locator('.pd-menu-boton, .armazon-menu-boton, button[aria-controls]').first().click();
      await p.waitForTimeout(400);
    },
  },
  { nombre: 'equipo', ruta: '/team', espera: 'table, .super-lista' },
  { nombre: 'conductores', ruta: '/drivers', espera: 'table, .super-lista' },
  { nombre: 'centros', ruta: '/hubs', espera: 'table, .super-lista' },
  { nombre: 'envios', ruta: '/shipments', espera: '.super-lista li' },
  { nombre: 'nuevo-envio', ruta: '/shipments/new', espera: 'form' },
  { nombre: 'envio', ruta: `/shipments/${DATOS.envio.id}`, espera: 'h1' },
  { nombre: 'envio-retiro', ruta: `/shipments/${DATOS.envios[1].id}`, espera: 'h1' },
  { nombre: 'envio-cobro', ruta: `/shipments/${DATOS.envios[2].id}`, espera: 'h1' },
  { nombre: 'paquetes', ruta: '/packages', espera: 'table' },
  { nombre: 'paquete', ruta: `/packages/${DATOS.paquetes[0].id}`, espera: 'h1' },
  {
    nombre: 'importar-vista',
    ruta: '/import',
    espera: 'textarea',
    antes: async (p) => {
      await p
        .locator('textarea')
        .first()
        .fill('reference,recipient,address\nZH-2026-0001,张伟,浙江省义乌市稠州北路 168 号');
      await p.locator('button', { hasText: '预览' }).first().click();
      await p.locator('.flex-importacion').waitFor({ timeout: 10000 });
      // La foto empieza en el resultado: el botón de archivo del navegador sale en el idioma de la computadora.
      await p.evaluate(() => {
        const r = document.querySelector('.flex-importacion')?.getBoundingClientRect();
        if (r) window.scrollBy(0, r.top - 74);
      });
      await p.waitForTimeout(300);
    },
  },
  {
    nombre: 'etiquetas',
    ruta: `/labels?importacion=${DATOS.importacion.id}`,
    espera: '[data-testid="pdf-termico"]',
  },
  {
    nombre: 'manifiesto',
    ruta: `/manifests/${DATOS.manifiesto.id}`,
    espera: '[data-testid="detalle-manifiesto"]',
  },
  { nombre: 'clasificar', ruta: `/sort/${DATOS.lotes[0].id}`, espera: 'h1, h2' },
  { nombre: 'rutas', ruta: '/operativas', espera: 'h1' },
  { nombre: 'nueva-ruta', ruta: '/routes', espera: 'h1' },
  { nombre: 'ruta', ruta: `/operativas/${DATOS.rutas[0].id}`, espera: 'h1' },
  { nombre: 'operaciones', ruta: '/operations', espera: 'h1' },
  { nombre: 'vehiculos', ruta: '/vehicles', espera: 'h1' },
  { nombre: 'integraciones', ruta: '/integrations', espera: 'h1' },
  { nombre: 'billetera', ruta: '/wallet', espera: 'h1' },
  { nombre: 'billetera-local', ruta: '/wallet/local', espera: 'h1' },
  { nombre: 'claves', ruta: '/keys', espera: 'h1' },
  { nombre: 'devoluciones', ruta: '/returns', espera: 'h1' },
  { nombre: 'incidencias', ruta: '/incidents', espera: 'h1' },
];

const elegidas = process.argv.slice(2);
const vite = spawn('npx', ['vite', '--port', String(PUERTO), '--strictPort'], {
  cwd: join(RAIZ, 'apps', 'flex'),
  env: { ...process.env, DATOS_URL: 'http://127.0.0.1:9' },
  stdio: 'ignore',
});
const sinAtender = new Set();
try {
  for (let i = 0; i < 90; i++) {
    const ok = await fetch(`${BASE}/`)
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  // Chrome de la computadora (si está) trae los textos del navegador en chino («选择文件»).
  const navegador = await chromium
    .launch({ channel: 'chrome', args: ['--lang=zh-CN', '-AppleLanguages', '(zh-CN)'] })
    .catch(() => chromium.launch({ args: ['--lang=zh-CN'] }));
  const fallos = [];
  for (const c of CAPTURAS.filter((x) => !elegidas.length || elegidas.includes(x.nombre))) {
    const pagina = await navegador.newPage({
      viewport: c.celular ? { width: 390, height: 844 } : { width: 1280, height: 900 },
      deviceScaleFactor: 2,
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai',
    });
    await pagina.addInitScript(() => localStorage.setItem('tumbite.idioma', 'zh'));
    pagina.on('pageerror', (x) => fallos.push(`${c.nombre}: ${String(x).slice(0, 300)}`));
    await pagina.route('**/datos/**', async (ruta) => {
      const pedido = ruta.request();
      const url = new URL(pedido.url());
      if (!url.pathname.startsWith('/datos/')) return ruta.continue();
      const r = responder(pedido.method(), url.pathname, url.searchParams);
      if (r === undefined) {
        sinAtender.add(`${pedido.method()} ${url.pathname}`);
        return ruta.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      }
      return ruta.fulfill({
        status: r.status ?? 200,
        contentType: 'application/json',
        body: JSON.stringify(r.cuerpo ?? r),
      });
    });
    await pagina.goto(`${BASE}${RAIZ_EMPRESA}${c.ruta}`);
    try {
      await pagina.locator(c.espera).first().waitFor({ timeout: 20000 });
    } catch {
      fallos.push(`${c.nombre}: no apareció ${c.espera}`);
    }
    await pagina.waitForTimeout(900);
    if (c.antes) await c.antes(pagina);
    const destino = PRUEBA
      ? join(PRUEBA, `${c.nombre}.png`)
      : join(ORIGINALES, `flex-zh-${c.nombre}-zh.png`);
    await pagina.screenshot({ path: destino, fullPage: Boolean(c.lleno) });
    if (!PRUEBA)
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        '62',
        '-resize',
        c.celular ? '540' : '1200',
        '0',
        destino,
        '-o',
        join(ALMACEN, `flex-zh-${c.nombre}-zh.webp`),
      ]);
    console.log(`captura: flex-zh-${c.nombre}-zh`);
    await pagina.close();
  }
  await navegador.close();
  if (sinAtender.size) console.log(`Sin datos de ejemplo:\n${[...sinAtender].join('\n')}`);
  if (fallos.length) {
    console.error(fallos.join('\n'));
    process.exit(1);
  }
} finally {
  vite.kill();
}
