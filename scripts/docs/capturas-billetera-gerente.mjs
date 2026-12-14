/* global document, window -- lo que corre dentro del navegador (evaluate) */
// C-BILLETERA-GANANCIAS (14 dic 2026): las capturas de la guía «Tu billetera de Gerente de Zona»,
// sobre la pantalla REAL del panel con datos neutros fijos (C-DOCS-SIN-DATOS-REALES). En español,
// «Ciudad de ejemplo» con ventas en dólares y bolívares; en inglés, «Sample City», todo en dólares
// (C-CAPTURAS-POR-IDIOMA). Las respuestas del servidor se simulan en el navegador: nada toca una base.
//
// Uso:
//   (en apps/panel) npx vite --port 5187
//   PANEL=http://localhost:5187 node scripts/docs/capturas-billetera-gerente.mjs
// Salida: docs/capturas-almacen/billetera-gz-<paso>-<es|en>.webp (originales en
// docs/capturas/billetera-gerente/), y copias a 375 y 1280 en .recorrido/capturas-billetera.
import fs from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';

const RAIZ = process.cwd();
const PANEL = process.env.PANEL ?? 'http://localhost:5187';
if (!/^http:\/\/localhost:\d+$/.test(PANEL))
  throw new Error('Este guion solo corre contra el panel local.');
// C-CAPTURAS-ALMACEN: las capturas nuevas no van al paquete del sitio sino al almacén
// (docs/capturas-almacen/), que se sube con scripts/docs/subir-capturas-almacen.mjs.
const ALMACEN = join(RAIZ, 'docs', 'capturas-almacen');
const ORIGINALES = join(RAIZ, 'docs', 'capturas', 'billetera-gerente');
const REVISAR = join(RAIZ, '.recorrido', 'capturas-billetera');
for (const d of [ORIGINALES, REVISAR])
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas de este guion
  fs.mkdirSync(d, { recursive: true });
const errores = [];
const afirmar = (ok, que) => {
  if (!ok) throw new Error(`NO se cumplió: ${que}`);
  console.log('  bien:', que);
};
const fila = (semana, origen, total, estado, referencia = null) => ({
  id: estado === 'en_curso' || estado === 'calculando' ? null : `l-${semana}-${origen}`,
  semana,
  moneda: 'USD',
  origen,
  total,
  estado,
  pagadaEn: estado === 'pagada' ? `${semana} 12:00:00` : null,
  referencia,
});

function datos(en) {
  const ciudad = en ? 'Sample City' : 'Ciudad de ejemplo';
  const me = {
    nombre: en ? 'Sample Manager' : 'Gerente Ejemplo',
    ciudad,
    servicioActivo: true,
    moneda: 'USD',
    pagaEn: en ? 'USD' : 'VES',
    tasa: en ? null : { tasa: 400, fecha: '2026-12-13' },
    fondo: 35_000,
    fondoBajo: false,
    deuda: 0,
    pagadoHoy: 0,
    vendidoHoy: 6_000,
    topePago: 10_000,
    topeDia: 50_000,
    topeVenta: 10_000,
    ventaMinima: 200,
    topeDeuda: 50_000,
    pagosBloqueados: false,
    tienePin: true,
    pais: en ? 'US' : 'VE',
    zona: 'EJ',
    zonas: [{ id: 'EJ', nombre: ciudad }],
    permisos: { kyc: true },
  };
  const historial = [
    fila('2026-12-14', 'venta', 400, 'en_curso'),
    fila('2026-12-14', 'equipo', 650, 'en_curso'),
    fila('2026-12-07', 'equipo', 2_220, 'calculando'),
    fila('2026-12-07', 'venta', 600, 'pagada', 'SUMADA-AL-SALDO'),
    fila('2026-11-30', 'equipo', 1_800, 'por_pagar'),
    fila('2026-11-23', 'equipo', 1_200, 'pagada'),
  ];
  const billetera = {
    porCobrar: [{ moneda: 'USD', total: 5_070 }],
    enCurso: [{ moneda: 'USD', total: 1_050 }],
    porPagar: [{ moneda: 'USD', total: 4_020 }],
    cobrado: [{ moneda: 'USD', total: 1_800 }],
    ganado: [{ moneda: 'USD', total: 6_870 }],
    meses: [
      { mes: '2026-12', moneda: 'USD', venta: 1_000, equipo: 2_870, total: 3_870 },
      { mes: '2026-11', moneda: 'USD', venta: 0, equipo: 3_000, total: 3_000 },
    ],
    historial,
    pctVenta: 10,
    pctEquipo: 15,
    tasa: en ? null : { tasa: 400, fecha: '2026-12-13' },
    ventas: {
      prepago: !en,
      cobrado: en
        ? { usd: 6_000, bs: 0, usdDeBs: 0, ventas: 4 }
        : { usd: 2_000, bs: 1_600_000, usdDeBs: 4_000, ventas: 4 },
      entregado: { usd: 0, bs: 0, usdDeBs: 0 },
      enSuPoder: en ? { usd: 6_000, bs: 0 } : { usd: 2_000, bs: 1_600_000 },
      debe: 0,
      cuadre: { ventasUsd: 6_000, libroUsd: 6_000, cuadra: true, descuadradas: [] },
      movimientos: [],
    },
  };
  return { me, billetera };
}

const navegador = await chromium.launch();
async function pagina(idioma, ancho) {
  const ctx = await navegador.newContext({
    viewport: { width: ancho, height: ancho < 500 ? 812 : 900 },
    deviceScaleFactor: 2,
    locale: idioma === 'es' ? 'es-US' : 'en-US',
  });
  await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(`${idioma}/${ancho}: ${e.message}`));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|401|403|404|502|503/.test(m.text()))
      errores.push(`${idioma}/${ancho} consola: ${m.text()}`);
  });
  return { ctx, p };
}
const responder = (r, cuerpo, status = 200) =>
  r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) });
const sinDesborde = async (p, que) => {
  const d = await p.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  afirmar(d <= 1, `${que}: nada se sale de la pantalla a lo ancho`);
};

async function guardar(buffer, nombre, idioma, ancho) {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta fija del guion
  fs.writeFileSync(join(REVISAR, `${nombre}-${idioma}-${ancho}.png`), buffer);
  if (ancho !== 375) return;
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion
  fs.writeFileSync(join(ORIGINALES, `billetera-gz-${nombre}-${idioma}.png`), buffer);
  const webp = await sharp(buffer)
    .resize({ width: 480 })
    .webp({ quality: 55, effort: 6 })
    .toBuffer();
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion
  fs.writeFileSync(join(ALMACEN, `billetera-gz-${nombre}-${idioma}.webp`), webp);
  console.log('captura al almacén:', `billetera-gz-${nombre}-${idioma}.webp`);
}

async function gerente(idioma, ancho) {
  const en = idioma === 'en';
  const d = datos(en);
  const { ctx, p } = await pagina(idioma, ancho);
  await p.route(
    (u) => u.pathname.startsWith('/datos/'),
    (r) => {
      const ruta = new URL(r.request().url()).pathname;
      if (ruta === '/datos/agent/me') return responder(r, { agente: d.me });
      if (ruta === '/datos/agent/wallet') return responder(r, { billetera: d.billetera });
      if (ruta === '/datos/agent/recharges') return responder(r, { pendientes: [], atendidas: [] });
      if (ruta === '/datos/agent/team')
        return responder(r, { esGerente: true, puedeKyc: true, equipo: null, zona: null });
      return responder(r, { error: 'no' }, 404);
    },
  );
  await p.goto(`${PANEL}${en ? '/manager' : '/es/gerente'}`, { waitUntil: 'networkidle' });
  const pestana = p
    .locator('.agente-pestanas')
    .getByRole('button', { name: en ? /My wallet/ : /Mi billetera/ });
  await pestana.waitFor();
  await pestana.click();
  await p.getByTestId('billetera-por-cobrar').waitFor();
  afirmar(
    (await p.getByTestId('billetera-por-cobrar').textContent())?.includes('50.70'),
    `${idioma} ${ancho}: el total por cobrar es lo grande de arriba`,
  );
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(300);
  await sinDesborde(p, `billetera ${idioma} ${ancho}`);
  await guardar(await p.screenshot(), 'arriba', idioma, ancho);
  await p.getByTestId('billetera-mes-2026-12-USD').scrollIntoViewIfNeeded();
  await p.evaluate(() => window.scrollBy(0, -60));
  await p.waitForTimeout(300);
  await guardar(await p.screenshot(), 'meses', idioma, ancho);
  await p.getByTestId('billetera-historial').scrollIntoViewIfNeeded();
  await p.evaluate(() => window.scrollBy(0, -60));
  await p.waitForTimeout(300);
  await guardar(await p.screenshot(), 'liquidaciones', idioma, ancho);
  // La pantalla entera, solo para revisar (no va a Docs).
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta fija del guion
  fs.writeFileSync(
    join(REVISAR, `completa-${idioma}-${ancho}.png`),
    await p.screenshot({ fullPage: true }),
  );
  await ctx.close();
}

try {
  for (const idioma of ['es', 'en']) for (const ancho of [375, 1280]) await gerente(idioma, ancho);
} finally {
  await navegador.close();
}
if (errores.length) {
  console.error('Errores de consola o de página:\n' + errores.join('\n'));
  process.exit(1);
}
console.log('Todo bien: sin errores de consola.');
