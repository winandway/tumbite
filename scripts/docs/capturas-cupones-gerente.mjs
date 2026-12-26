// Capturas REALES de «Cupones de comida» en el panel del Gerente de Zona (C-CUPON-COMIDA-GERENTE)
// para su guía pública en Docs. Abre el panel compilado (apps/panel/dist) con «vite preview» y
// responde las peticiones /datos con datos de ejemplo: la pantalla es la de verdad; los comercios y
// los códigos, inventados y neutros (C-CAPTURAS-PUBLICAS-SIN-DATOS-REALES). No toca ninguna base.
// Salida: apps/panel/public/docs/gerente-cupones-<formulario|lote|tique>-<es|en>.webp
// Uso: npm run build -w @tumbite/panel && node scripts/docs/capturas-cupones-gerente.mjs
/* global document, window -- los evaluate() corren dentro del navegador */
/* eslint-disable security/detect-non-literal-fs-filename -- carpetas fijas de este guion */
import fs from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import sharp from 'sharp';
import { chromium } from 'playwright';

const RAIZ = process.cwd();
const PUBLICAS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
const ORIGINALES = join(RAIZ, 'docs', 'capturas', 'gerente-cupones');
fs.mkdirSync(ORIGINALES, { recursive: true });
const PUERTO = 4331;
const vista = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort'], {
  cwd: join(RAIZ, 'apps', 'panel'),
  stdio: 'ignore',
});
for (let i = 0; i < 60; i++) {
  const ok = await fetch(`http://localhost:${PUERTO}/panel`).then(
    (r) => r.ok,
    () => false,
  );
  if (ok) break;
  await new Promise((r) => setTimeout(r, 500));
}

// Como las manda el servidor: «AAAA-MM-DD HH:MM:SS» (hora universal), no ISO con T y Z.
const hace = (dias) =>
  new Date(Date.now() - dias * 86_400_000).toISOString().slice(0, 19).replace('T', ' ');
function datos(en) {
  const ciudad = en ? 'Sample City' : 'Ciudad de ejemplo';
  const c = (id, nombre, tipo, paso, productos, dias, recordatorios, abierto = false) => ({
    id,
    nombre,
    ciudad,
    tipo,
    paso,
    productos,
    abierto,
    registrado: hace((dias ?? 2) + 1),
    aprobado: paso === 'revision' ? null : hace(dias ?? 0),
    dias: paso === 'revision' ? null : dias,
    recordatorios,
  });
  const comercios = en
    ? [
        c('c1', 'Sample Hot Dogs', 'restaurante', 'sin_carta', 0, 6, 3),
        c('c2', 'Sample Bakery', 'restaurante', 'sin_carta', 0, 2, 1),
        c('c3', 'Sample Burgers', 'restaurante', 'pocos', 1, 4, 2),
        c('c4', 'Sample Coffee', 'restaurante', 'revision', 0, null, 0),
        c('c5', 'Sample Pizza', 'restaurante', 'listo', 12, 20, 0, true),
      ]
    : [
        c('c1', 'Perros de Ejemplo', 'restaurante', 'sin_carta', 0, 6, 3),
        c('c2', 'Panadería de Ejemplo', 'restaurante', 'sin_carta', 0, 2, 1),
        c('c3', 'Arepas de Ejemplo', 'restaurante', 'pocos', 1, 4, 2),
        c('c4', 'Café de Ejemplo', 'restaurante', 'revision', 0, null, 0),
        c('c5', 'Pizzas de Ejemplo', 'restaurante', 'listo', 12, 20, 0, true),
      ];
  return {
    me: {
      nombre: en ? 'Sample Manager' : 'Gerente Ejemplo',
      ciudad,
      servicioActivo: true,
      moneda: 'USD',
      pagaEn: 'USD',
      tasa: null,
      fondo: 35_000,
      fondoBajo: false,
      deuda: 0,
      pagadoHoy: 4_500,
      vendidoHoy: 6_000,
      topePago: 10_000,
      topeDia: 50_000,
      topeVenta: 10_000,
      ventaMinima: 100,
      topeDeuda: 50_000,
      pagosBloqueados: false,
      tienePin: true,
      pais: en ? 'US' : 'VE',
      zona: 'EJ',
      zonas: [{ id: 'EJ', nombre: ciudad }],
      permisos: {
        kyc: true,
        'comercios.ver': true,
        'comercios.cupones': true,
        'registros.contacto': false,
      },
    },
    team: {
      esGerente: true,
      zona: {
        id: 'EJ',
        nombre: ciudad,
        pais: 'US',
        tituloOpcional: false,
        recibeConductores: true,
      },
      equipo: {
        codigo: 'EJEMPLO01',
        contadores: {
          registrados: 18,
          aprobados: 18,
          listos: 18,
          conectados: 7,
          trabajando: 3,
          directos: 18,
          lesFalta: 0,
          solicitudes: 0,
          activos: 7,
          carreras: 40,
        },
        personas: [],
      },
    },
    comercios: {
      zonas: [{ id: 'EJ', nombre: ciudad }],
      paraEmpezar: 3,
      conContacto: false,
      totales: { sin_carta: 2, pocos: 1, revision: 1, listo: 1, pausado: 0 },
      comercios,
      limitado: false,
    },
    cupones: {
      topes: { porLote: 40, porDia: 100, sinUsar: 200, diasMaximo: 60, valorMaximo: 2000 },
      uso: { hoy: 0, sinUsar: 3 },
      comercios: [
        {
          id: 'c5',
          nombre: en ? 'Sample Pizza' : 'Pizzas de Ejemplo',
          ciudad,
          moneda: 'USD',
          hoy: hace(0).slice(0, 10),
          maximo: hace(-60).slice(0, 10),
        },
      ],
      sinCuenta: [],
      lotes: [
        {
          lote: 'lote-de-ejemplo',
          restaurante: en ? 'Sample Pizza' : 'Pizzas de Ejemplo',
          combo: en ? 'Slice of pizza with a soda' : 'Porción de pizza con refresco',
          valor: 500,
          moneda: 'USD',
          cantidad: 4,
          vence: hace(-20).slice(0, 10),
          libres: 3,
          enPedido: 0,
          usados: 1,
          vencidos: 0,
          anulados: 0,
        },
      ],
      siguiente: null,
    },
    tiques: ['EJEMPLO01', 'EJEMPLO02', 'EJEMPLO03', 'EJEMPLO04'].map((codigo, i) => ({
      codigo,
      lote: 'lote-de-ejemplo',
      restaurante: en ? 'Sample Pizza' : 'Pizzas de Ejemplo',
      valor: 500,
      moneda: 'USD',
      estado: i === 3 ? 'usado' : 'libre',
      vence: hace(-20).slice(0, 10),
      combo: en ? 'Slice of pizza with a soda' : 'Porción de pizza con refresco',
    })),
  };
}

async function guardar(buffer, nombre, idioma) {
  fs.writeFileSync(join(ORIGINALES, `gerente-cupones-${nombre}-${idioma}.png`), buffer);
  const webp = await sharp(buffer)
    .resize({ width: 480 })
    .webp({ quality: 55, effort: 6 })
    .toBuffer();
  fs.writeFileSync(join(PUBLICAS, `gerente-cupones-${nombre}-${idioma}.webp`), webp);
  console.log('captura pública:', `gerente-cupones-${nombre}-${idioma}.webp`);
}

// Un navegador por idioma: la casilla de fecha se dibuja en el idioma del NAVEGADOR (día/mes/año
// en español), no en el de la página.
let navegador = null;
const errores = [];
try {
  for (const idioma of ['es', 'en']) {
    const en = idioma === 'en';
    navegador = await chromium.launch({
      args: [`--lang=${en ? 'en-US' : 'es-MX'}`],
      env: {
        ...process.env,
        LANG: en ? 'en_US.UTF-8' : 'es_MX.UTF-8',
        LANGUAGE: en ? 'en_US' : 'es_MX',
      },
    });
    const d = datos(en);
    const ctx = await navegador.newContext({
      viewport: { width: 375, height: 812 },
      deviceScaleFactor: 2,
      // En español la casilla de fecha se lee día/mes/año, como en las ciudades de habla hispana.
      locale: en ? 'en-US' : 'es-MX',
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errores.push(`${idioma}: ${e.message}`));
    const responder = (r, cuerpo, status = 200) =>
      r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) });
    await p.route(
      (u) => u.pathname.startsWith('/datos/'),
      (r) => {
        const ruta = new URL(r.request().url()).pathname;
        if (ruta === '/datos/agent/me') return responder(r, { agente: d.me });
        if (ruta === '/datos/agent/team') return responder(r, d.team);
        if (ruta === '/datos/agent/city-businesses') return responder(r, d.comercios);
        if (ruta === '/datos/agent/food-coupons') return responder(r, d.cupones);
        if (ruta.startsWith('/datos/agent/food-coupons/'))
          return responder(r, { cupones: d.tiques });
        if (ruta === '/datos/agent/promo')
          return responder(r, {
            disponible: 0,
            moneda: 'USD',
            soloConductores: false,
            movimientos: [],
          });
        if (ruta === '/datos/agent/withdrawals')
          return responder(r, {
            horas: 24,
            tasa: null,
            retiros: [],
            caja: { enMano: 0, enRevision: 0 },
          });
        return responder(r, { error: 'no' }, 404);
      },
    );
    await p.goto(`http://localhost:${PUERTO}${en ? '/manager' : '/es/gerente'}`, {
      waitUntil: 'networkidle',
    });
    const pestana = p
      .locator('.agente-pestanas')
      .getByRole('button', { name: en ? 'Businesses' : 'Comercios' });
    await pestana.waitFor();
    await pestana.click();
    const forma = p.getByTestId('cupones-gerente-crear');
    await forma.waitFor();
    // El formulario, lleno como lo dejaría el Gerente después de comprar los combos.
    await forma.locator('select').selectOption('c5');
    const casillas = forma.locator('input:not([type=file]):not([type=date])');
    await casillas.nth(0).fill(en ? 'Slice of pizza with a soda' : 'Porción de pizza con refresco');
    await casillas.nth(1).fill('5');
    await casillas.nth(2).fill('30');
    await forma.locator('input[type=date]').fill(d.cupones.comercios[0].maximo);
    await p.evaluate(() => document.activeElement?.blur());
    await p.getByTestId('agente-cupones-comida').evaluate((e) => {
      // Desde el borde de la sección, sin el final de la anterior.
      window.scrollTo({
        top: e.getBoundingClientRect().top + window.scrollY + 3,
        behavior: 'instant',
      });
    });
    await p.waitForTimeout(400);
    // La casilla de fecha la dibuja el sistema de cada aparato (en esta computadora sale mes/día/año):
    // las capturas se recortan para no mostrarla en un formato que no es el del lector.
    const fecha = await forma.locator('input[type=date]').evaluate((e) => {
      const r = e.closest('.campo').getBoundingClientRect();
      return { arriba: r.top, abajo: r.bottom };
    });
    await guardar(
      await p.screenshot({
        clip: { x: 0, y: 0, width: 375, height: Math.floor(fecha.arriba - 10) },
      }),
      'formulario',
      idioma,
    );
    await p.getByTestId('cupones-gerente-total').scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
    const desde = await p
      .getByTestId('cupones-gerente-captura')
      .evaluate((e) => e.closest('.campo').getBoundingClientRect().top);
    const y = Math.max(0, Math.floor(desde - 14));
    await guardar(
      await p.screenshot({ clip: { x: 0, y, width: 375, height: 812 - y } }),
      'lote',
      idioma,
    );
    await p
      .getByTestId('cupones-gerente-lotes')
      .getByRole('button', { name: en ? 'See the tickets' : 'Ver los tiques' })
      .click();
    await p.getByTestId('tiques-cupon').waitFor();
    await p.evaluate(() => document.activeElement?.blur());
    await p.getByTestId('tique-cupon').first().scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
    await guardar(await p.screenshot(), 'tique', idioma);
    const desborde = await p.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    if (desborde > 0) {
      const quien = await p.evaluate(() => {
        const ancho = document.documentElement.clientWidth;
        return [...document.querySelectorAll('body *')]
          .filter((e) => e.getBoundingClientRect().right > ancho + 1)
          .slice(0, 6)
          .map((e) => `${e.tagName}.${e.className} ${Math.round(e.getBoundingClientRect().right)}`);
      });
      errores.push(`${idioma}: la pantalla se desborda ${desborde} px a 375: ${quien.join(' | ')}`);
    }
    await ctx.close();
    await navegador.close();
    navegador = null;
  }
} finally {
  await navegador?.close();
  vista.kill();
}
if (errores.length) {
  console.error('Errores:\n' + errores.join('\n'));
  process.exit(1);
}
console.log('Todo bien.');
