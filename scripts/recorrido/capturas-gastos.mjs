// Capturas de la sección «Gastos» del superadmin (C-GASTOS-ENVIOS, 2 dic 2026) para la AYUDA INTERNA
// — todos los países. Es el panel REAL (servidor de desarrollo de esta computadora) con datos de
// ejemplo servidos por el propio guion: no toca ninguna base ni el sitio de pruebas. En español los
// ejemplos son de Venezuela; en inglés, de Estados Unidos (C-CAPTURAS-POR-IDIOMA).
//   gastos-resumen-<es|en>  → los cuatro periodos y el detalle del mes
//   gastos-cuadre-<es|en>   → lo que sale gratis y el cuadre contra la factura
//   gastos-proveedores-<es|en> → el total, la atención y cada proveedor (C-GASTOS-CONECTADOS)
//   gastos-cobros-<es|en>   → los próximos cobros y la estimación de mapas
//   gastos-limites-<es|en>  → «Límites que nos pusimos», con la lista real y lo usado inventado
//   gastos-tarifas-<es|en>  → las tarifas, los fijos y las facturas, editables
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (nunca al repositorio: es del superadmin)
// Uso: node scripts/recorrido/capturas-gastos.mjs
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection, no-undef -- guion local: carpetas fijas y los idiomas fijos «es» y «en»; `window` corre dentro del navegador */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
for (const d of [ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS]) mkdirSync(d, { recursive: true });
const PUERTO = 5199;

// Los límites salen de la lista real del servidor (sus números no son secretos); lo usado hoy es inventado.
const carpeta = join(RAIZ, 'apps', 'servidor', 'src', 'pruebas');
const armado = join(carpeta, '.limites-captura.mjs');
await build({
  stdin: {
    contents: `import '../app'; export { limitesPropios } from '../gastosLimites'; export { crearBasePruebas } from './d1';`,
    resolveDir: carpeta,
  },
  outfile: armado,
  bundle: true,
  platform: 'node',
  format: 'esm',
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
  logLevel: 'error',
});
const LIMITES = await import(pathToFileURL(armado).href)
  .then(async ({ limitesPropios, crearBasePruebas }) => {
    const db = crearBasePruebas();
    return limitesPropios({}, db, [{ celda: null, db }]);
  })
  .finally(() => rmSync(armado, { force: true }));
for (const l of LIMITES) if (l.usado) l.usado.n = Math.round(l.limite[0].n * 24) / 100;
for (const l of LIMITES) if (l.usado && l.usado.unidad !== 'usd') l.usado.n = Math.round(l.usado.n);

const META = {
  'North America': [0.025, 0.0034, 0.0034, null, 0.0034],
  'Rest of Latin America': [0.074, 0.0113, 0.0113, null, 0.0113],
  Colombia: [0.0125, 0.0008, 0.0008, null, 0.0008],
  Peru: [0.0703, 0.03, 0.03, null, 0.03],
  Mexico: [0.0397, 0.0085, 0.0085, null, 0.0085],
  Other: [0.0604, 0.0077, 0.0077, null, 0.0077],
};
const TARIFAS = {
  actualizadas: '2026-12-02',
  whatsapp: {
    vigentesDesde: '2026-10-01',
    fuente: 'https://developers.facebook.com/docs/whatsapp/pricing',
    servicioGratisMes: 1000,
    mercados: META,
  },
  sms: {
    twilio: { US: 0.0123, VE: 0.2257, '*': 0.09 },
    smsmasivo: { VE: 0.045, '*': 0.045 },
  },
  correoUsd: 0,
  pushUsd: 0,
  fijos: [
    { id: 'metricool', nombre: 'Metricool', usd: 25, cada: 'mes' },
    { id: 'expo', nombre: 'Expo (plan Starter)', usd: 19, cada: 'mes' },
    { id: 'apple', nombre: 'Apple Developer', usd: 99, cada: 'anio' },
    { id: 'google-play', nombre: 'Google Play (registro)', usd: 25, cada: 'unico' },
  ],
  inicioFactura: '2026-12-02',
  facturas: [
    {
      id: 'ejemplo',
      proveedor: 'whatsapp',
      desde: '2026-11-22',
      hasta: '2026-12-01',
      usd: 1.19,
      nota: 'Ejemplo',
    },
  ],
};

const linea = (canal, categoria, donde, cantidad, tarifaUsd, sinConfirmar = 0) => ({
  canal,
  categoria,
  donde,
  cantidad,
  sinConfirmar,
  tarifaUsd,
  usd: Math.round(cantidad * tarifaUsd * 10000) / 10000,
});

const LINEAS = {
  es: [
    linea('whatsapp', 'autenticacion', 'Rest of Latin America', 84, 0.0113, 2),
    linea('whatsapp', 'utilidad', 'Rest of Latin America', 21, 0.0113),
    linea('sms', 'sms', 'smsmasivo · VE', 6, 0.045),
    linea('whatsapp', 'servicio_gratis', 'Rest of Latin America', 37, 0),
    linea('whatsapp', 'recibido', 'Rest of Latin America', 52, 0),
    linea('correo', 'correo', '', 140, 0),
    linea('push', 'push', '', 410, 0),
  ],
  en: [
    linea('whatsapp', 'autenticacion', 'North America', 120, 0.0034, 3),
    linea('whatsapp', 'utilidad', 'North America', 35, 0.0034),
    linea('sms', 'sms', 'twilio · US', 18, 0.0123),
    linea('whatsapp', 'servicio_gratis', 'North America', 44, 0),
    linea('whatsapp', 'recibido', 'North America', 61, 0),
    linea('correo', 'correo', '', 160, 0),
    linea('push', 'push', '', 520, 0),
  ],
};

function resumen(idioma, factor, fijos) {
  const lineas = LINEAS[idioma].map((l) => ({
    ...l,
    cantidad: Math.max(1, Math.round(l.cantidad * factor)),
    usd: Math.round(l.usd * factor * 10000) / 10000,
    sinConfirmar: l.sinConfirmar ? Math.max(1, Math.round(l.sinConfirmar * factor)) : 0,
  }));
  const porCanal = { whatsapp: 0, sms: 0, correo: 0, push: 0, ia: 0 };
  for (const l of lineas)
    porCanal[l.canal] = Math.round((porCanal[l.canal] + l.usd) * 10000) / 10000;
  const variable = Object.values(porCanal).reduce((s, x) => s + x, 0);
  // C-GASTOS-META-OFICIAL: lo que dice Meta, al lado (aquí un poco más que lo anotado: el aviso).
  const whatsapp = lineas.filter((l) => l.canal === 'whatsapp' && l.usd > 0);
  const segunMeta = {
    ok: true,
    usd: Math.round((whatsapp.reduce((s2, l) => s2 + l.usd, 0) + 0.0339) * 10000) / 10000,
    cobrados: whatsapp.reduce((s2, l) => s2 + l.cantidad, 0) + 3,
    gratis: lineas
      .filter((l) => l.categoria === 'servicio_gratis')
      .reduce((s2, l) => s2 + l.cantidad, 0),
    lineas: whatsapp.map((l) => ({
      categoria: l.categoria,
      tipo: 'cobrado',
      pais: idioma === 'en' ? 'US' : 'VE',
      cantidad: l.cantidad + (l.categoria === 'autenticacion' ? 3 : 0),
      usd: Math.round((l.usd + (l.categoria === 'autenticacion' ? 0.0339 : 0)) * 10000) / 10000,
    })),
  };
  return {
    segunMeta,
    desde: '2026-12-01 00:00:00',
    hasta: '2026-12-02 18:00:00',
    porCanal,
    fijosUsd: fijos,
    totalUsd: Math.round((variable + fijos) * 10000) / 10000,
    lineas: lineas.sort((a, b) => b.usd - a.usd || b.cantidad - a.cantidad),
  };
}

// C-GASTOS-CONECTADOS: cifras inventadas; el «0000» no es una tarjeta de nadie.
const control = (idioma) => {
  const base = {
    tipo: 'proveedor',
    estado: 'ok',
    fuente: 'oficial',
    hoyUsd: null,
    pagoRechazado: false,
    tarjeta: '0000',
    leidoEn: '2026-12-02T18:00:00.000Z',
  };
  const plan = idioma === 'en' ? 'Sample plan' : 'Plan de ejemplo';
  const sinPermiso = { estado: 'falta_permiso', mesUsd: null, tarjeta: undefined };
  return {
    mes: '2026-12',
    totalUsd: 74.5,
    estimadoUsd: 15,
    unaVez: [{ nombre: idioma === 'en' ? 'Sample registration' : 'Registro de ejemplo', usd: 25 }],
    sinDato: ['google_cloud', 'meta_ads', 'cloudflare', 'fal'],
    filas: [
      {
        ...base,
        id: 'whatsapp',
        mesUsd: 32.4,
        topeUsd: 40,
        ultimoPago: { estado: 'pagado', fecha: '2026-12-01', usd: 28.1 },
      },
      {
        ...base,
        id: 'google_cloud',
        ...sinPermiso,
        fuente: 'estimacion',
        mesUsd: 15,
        topeUsd: 50,
        mapas: [
          { tipo: 'rutas', cantidad: 8200, gratis: 10000, usd: 0 },
          { tipo: 'llegada', cantidad: 6500, gratis: 5000, usd: 15 },
          { tipo: 'sugerencias', cantidad: 9400, gratis: 10000, usd: 0 },
        ],
      },
      {
        ...base,
        id: 'plan',
        nombre: plan,
        tipo: 'fijo',
        estado: 'anotado',
        fuente: 'anotado',
        mesUsd: 12,
        leidoEn: undefined,
        pagoRechazado: true,
        ultimoPago: { estado: 'rechazado', fecha: '2026-12-01', usd: 12 },
        proximo: { fecha: '2026-12-20', usd: 12 },
      },
      {
        ...base,
        id: 'elevenlabs',
        mesUsd: 11,
        topeUsd: 15,
        proximo: { fecha: '2026-12-05', usd: 11 },
      },
      { ...base, id: 'deepseek', fuente: 'contador', mesUsd: 2.6, saldoUsd: 3.2, topeUsd: 10 },
      { ...base, id: 'smsmasivo', fuente: 'contador', mesUsd: 0.9 },
      { ...base, id: 'twilio', fuente: 'contador', mesUsd: 0.6 },
      { ...base, id: 'meta_ads', ...sinPermiso },
      { ...base, id: 'cloudflare', ...sinPermiso },
      { ...base, id: 'fal', ...sinPermiso },
    ],
    atencion: [
      { tipo: 'rechazado', id: 'plan', nombre: plan, usd: 12, tarjeta: '0000' },
      { tipo: 'tope', id: 'whatsapp', nivel: 80, usd: 32.4, contraUsd: 40 },
      { tipo: 'saldo', id: 'deepseek', usd: 3.2, contraUsd: 5 },
      { tipo: 'cobro', id: 'elevenlabs', usd: 11, fecha: '2026-12-05', tarjeta: '0000' },
    ],
  };
};

const datos = (idioma) => ({
  control: control(idioma),
  limites: LIMITES,
  tarifas: {
    ...TARIFAS,
    facturas: TARIFAS.facturas.map((f) => ({
      ...f,
      usd: idioma === 'en' ? 0.53 : 1.19,
      nota: idioma === 'en' ? 'Sample invoice' : 'Factura de ejemplo',
    })),
  },
  periodos: {
    hoy: resumen(idioma, 0.08, 1.75),
    semana: resumen(idioma, 0.15, 3.49),
    mes: resumen(idioma, 0.15, 3.49),
    factura: resumen(idioma, 0.08, 1.75),
  },
  cuadres: [
    {
      ...TARIFAS.facturas[0],
      usd: idioma === 'en' ? 0.53 : 1.19,
      nota: idioma === 'en' ? 'Sample invoice' : 'Factura de ejemplo',
      calculadoUsd: idioma === 'en' ? 0.527 : 1.187,
      diferenciaUsd: idioma === 'en' ? 0.003 : 0.003,
      segunMeta: {
        ok: true,
        usd: idioma === 'en' ? 0.53 : 1.19,
        cobrados: 0,
        gratis: 0,
        lineas: [],
      },
      mensajes: idioma === 'en' ? 155 : 105,
      sinConfirmar: idioma === 'en' ? 3 : 2,
      lineas: [],
    },
  ],
});

const vite = spawn('npx', ['vite', '--port', String(PUERTO), '--strictPort'], {
  cwd: join(RAIZ, 'apps', 'panel'),
  env: { ...process.env, DATOS_URL: 'http://127.0.0.1:9' },
  stdio: 'ignore',
});
try {
  for (let i = 0; i < 60; i++) {
    const ok = await fetch(`http://localhost:${PUERTO}/`)
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  const navegador = await chromium.launch();
  for (const idioma of ['es', 'en']) {
    const pagina = await navegador.newPage({
      viewport: { width: 1366, height: 900 },
      deviceScaleFactor: 2,
    });
    await pagina.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    pagina.on('pageerror', (x) => console.log('ERROR', String(x).slice(0, 300)));
    await pagina.route('**/datos/**', async (ruta) => {
      const url = new URL(ruta.request().url());
      const p = url.pathname;
      if (!p.startsWith('/datos/')) return ruta.continue();
      const json = (x, status = 200) =>
        ruta.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) });
      if (p.endsWith('/cuentas/yo'))
        return json({
          usuario: {
            id: 'equipo1',
            nombre: idioma === 'en' ? 'Support Team' : 'Equipo de Soporte',
            correo: 'soporte@ejemplo.com',
            rol: 'admin',
            idioma,
          },
        });
      if (p.endsWith('/admin/ruta')) return json({ ruta: 'equipo' });
      if (p.endsWith('/admin/panico/sin-atender')) return json({ cantidad: 0, ultimo: null });
      if (p.endsWith('/admin/equipo/yo'))
        return json({
          id: 'equipo1',
          permisos: [],
          fuentes: {},
          alcance: { total: true },
          topes: {},
          dueno: true,
          origen: 'dueno',
          segundoFactor: { activo: true, vigente: true },
        });
      if (p.endsWith('/admin/gastos')) return json(datos(idioma));
      return json({});
    });
    const foto = async (nombre, elemento, completa = false) => {
      const png = join(ORIGINALES_PRIVADAS, `gastos-${nombre}-${idioma}.png`);
      await (elemento ?? pagina).screenshot({ path: png, ...(completa ? { fullPage: true } : {}) });
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        '80',
        png,
        '-o',
        join(CAPTURAS_PRIVADAS, `gastos-${nombre}-${idioma}.webp`),
      ]);
      console.log(`capturas-gastos: ${nombre}-${idioma}`);
    };
    const prefijo = idioma === 'es' ? '/es' : '';
    await pagina.goto(`http://localhost:${PUERTO}${prefijo}/panel/equipo/costs`);
    const seccion = pagina.getByTestId('gastos');
    await seccion.waitFor({ timeout: 30_000 }).catch(async (x) => {
      console.log((await pagina.locator('body').innerText()).slice(0, 1500));
      throw x;
    });
    await pagina.addStyleTag({
      content: 'header, [class*="cabecera"] { position: static !important; }',
    });
    await new Promise((r) => setTimeout(r, 500));
    const tarjetas = seccion.locator('.super-tarjetas');
    const detalle = pagina.getByTestId('gastos-envios');
    // 0. Lo que se debe a cada proveedor, en dos fotos.
    const recortar = async (nombre, primero, ultimo) => {
      const y0 = await pagina.evaluate(() => window.scrollY);
      const [a, z] = [await primero.boundingBox(), await ultimo.boundingBox()];
      const panel = await pagina.getByTestId('gastos-control').boundingBox();
      const png = join(ORIGINALES_PRIVADAS, `gastos-${nombre}-${idioma}.png`);
      await pagina.screenshot({
        path: png,
        fullPage: true,
        clip: {
          x: panel.x - 8,
          y: a.y + y0 - 8,
          width: panel.width + 16,
          height: z.y + z.height - a.y + 16,
        },
      });
      const webp = join(CAPTURAS_PRIVADAS, `gastos-${nombre}-${idioma}.webp`);
      execFileSync('cwebp', ['-quiet', '-q', '80', png, '-o', webp]);
      console.log(`capturas-gastos: ${nombre}-${idioma}`);
    };
    await recortar(
      'proveedores',
      pagina.getByTestId('gastos-control-total').locator('..'),
      pagina.getByTestId('gastos-proveedores'),
    );
    await recortar(
      'cobros',
      pagina.getByTestId('gastos-proximos'),
      pagina.getByTestId('gastos-mapas'),
    );
    const limites = pagina.getByTestId('gastos-limites');
    await recortar('limites', limites, limites);
    // 1. Los cuatro periodos y el detalle del mes.
    await tarjetas.scrollIntoViewIfNeeded();
    const desplazado = await pagina.evaluate(() => window.scrollY);
    const caja = await tarjetas.boundingBox();
    const cajaD = await detalle.boundingBox();
    const png1 = join(ORIGINALES_PRIVADAS, `gastos-resumen-${idioma}.png`);
    await pagina.screenshot({
      path: png1,
      fullPage: true,
      clip: {
        x: Math.min(caja.x, cajaD.x) - 8,
        y: caja.y + desplazado - 130,
        width: Math.max(caja.width, cajaD.width) + 16,
        height: cajaD.y + cajaD.height - caja.y + 140,
      },
    });
    execFileSync('cwebp', [
      '-quiet',
      '-q',
      '80',
      png1,
      '-o',
      join(CAPTURAS_PRIVADAS, `gastos-resumen-${idioma}.webp`),
    ]);
    console.log(`capturas-gastos: resumen-${idioma}`);
    // 2. Lo gratis y el cuadre.
    const gratis = pagina.getByTestId('gastos-gratis');
    const cuadre = pagina.getByTestId('gastos-cuadre');
    await gratis.scrollIntoViewIfNeeded();
    const g = await gratis.boundingBox();
    const c = await cuadre.boundingBox();
    const png2 = join(ORIGINALES_PRIVADAS, `gastos-cuadre-${idioma}.png`);
    await pagina.screenshot({
      path: png2,
      fullPage: true,
      clip: {
        x: g.x - 8,
        y: g.y + (await pagina.evaluate(() => window.scrollY)) - 8,
        width: g.width + 16,
        height: c.y + c.height - g.y + 16,
      },
    });
    execFileSync('cwebp', [
      '-quiet',
      '-q',
      '80',
      png2,
      '-o',
      join(CAPTURAS_PRIVADAS, `gastos-cuadre-${idioma}.webp`),
    ]);
    console.log(`capturas-gastos: cuadre-${idioma}`);
    // 3. Las tarifas abiertas.
    const tarifas = seccion.locator('details.gastos-tarifas');
    await tarifas.locator('summary').click();
    await new Promise((r) => setTimeout(r, 400));
    await foto('tarifas', tarifas);
    await pagina.close();
  }
  await navegador.close();
} finally {
  vite.kill();
}
