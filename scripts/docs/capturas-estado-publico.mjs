/* global document */
// C-PAGINA-ESTADO (15 dic 2026) — todos los países. La prueba en navegador de la página pública de
// estado (/status y /es/estado) y las capturas de «Estado público» del superadmin, siempre contra el
// servidor LOCAL del recorrido (nunca una base de la nube).
//
// 1. De punta a punta con el servidor de verdad: verde al empezar; el superadmin publica un incidente
//    y la franja sale roja con su hora y un contador que corre; publica «Identificado» y «Resuelto» y
//    la franja vuelve a verde con el incidente en el historial. Capturas para revisar a 375 y 1280 px
//    en .recorrido/capturas-estado/ (no son de Docs).
// 2. Las capturas de la ayuda interna (C-GUIA-CAPTURA-CON-GUION): estado-publico-ahora,
//    estado-publico-nuevo, estado-publico-en-curso y estado-publico-celular, en la carpeta privada.
//    Después: node scripts/docs/subir-ayuda-interna.mjs
//
// Uso:
//   node scripts/recorrido/preparar.mjs
//   npx wrangler dev -c .recorrido/wrangler.jsonc --persist-to .recorrido/estado --port 8790 --local
//   node scripts/docs/capturas-estado-publico.mjs
import fs from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from './ayudaPrivada.mjs';

/* eslint-disable security/detect-non-literal-fs-filename -- carpetas fijas de este guion */
const RAIZ = process.cwd();
const datos = JSON.parse(fs.readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const API = datos.url;
if (!/^http:\/\/localhost:\d+$/.test(API))
  throw new Error('Este guion solo corre contra el servidor local del recorrido.');
const REVISAR = join(RAIZ, '.recorrido', 'capturas-estado');
for (const d of [ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS, REVISAR])
  fs.mkdirSync(d, { recursive: true });
const errores = [];
const afirmar = (ok, que) => {
  if (!ok) throw new Error(`NO se cumplió: ${que}`);
  console.log('  bien:', que);
};

async function llamar(metodo, ruta, cuerpo, token) {
  const r = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.92.0.${(Date.now() % 200) + 20}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  return { estado: r.status, datos: await r.json().catch(() => ({})) };
}
function exigir(r, que) {
  if (r.estado >= 300) throw new Error(`${que}: ${r.estado} ${JSON.stringify(r.datos)}`);
  return r.datos;
}

async function entrarDueno() {
  const entrar = () =>
    llamar('POST', '/datos/cuentas/entrar', { correo: datos.correoEquipo, clave: datos.clave });
  let r = await entrar();
  if (r.estado >= 300)
    r = await llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Soporte Divoox',
      correo: datos.correoEquipo,
      clave: datos.clave,
      rol: 'cliente',
      idioma: 'es',
    });
  await llamar('POST', '/datos/cuentas/hacer-admin', { semilla: datos.semilla }, r.datos.token);
  return exigir(await entrar(), 'entrar dueño').token;
}
const dueno = await entrarDueno();
const rutaSecreta = exigir(await llamar('GET', '/datos/admin/ruta', undefined, dueno), 'ruta').ruta;
const BASE = `${API}/panel${rutaSecreta ? `/${rutaSecreta}` : ''}`;

// Lo que queda de una corrida anterior se borra (la base del recorrido es local).
for (const i of exigir(await llamar('GET', '/datos/admin/estado-publico', undefined, dueno), 'leer')
  .incidentes)
  await llamar('DELETE', `/datos/admin/estado-publico/${i.id}`, undefined, dueno);

const navegador = await chromium.launch();
async function pagina(idioma, ancho, cookie) {
  const ctx = await navegador.newContext({
    viewport: { width: ancho, height: ancho < 500 ? 812 : 900 },
    deviceScaleFactor: 2,
    isMobile: ancho < 500,
    hasTouch: ancho < 500,
    locale: idioma === 'es' ? 'es-US' : 'en-US',
    timezoneId: 'America/Detroit',
    baseURL: API,
  });
  await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
  if (cookie)
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: cookie, domain: 'localhost', path: '/' },
    ]);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(`${idioma}/${ancho}: ${e.message}`));
  return { ctx, p };
}
const sinDesborde = async (p, que) => {
  const d = await p.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  afirmar(d <= 1, `${que}: nada se sale de la pantalla a lo ancho`);
};
const clase = (p) => p.locator('.est-franja').first().getAttribute('class');
async function guardar(buffer, nombre, idioma) {
  const archivo = `estado-publico-${nombre}-${idioma}`;
  fs.writeFileSync(join(ORIGINALES_PRIVADAS, `${archivo}.png`), buffer);
  fs.writeFileSync(
    join(CAPTURAS_PRIVADAS, `${archivo}.webp`),
    await sharp(buffer).webp({ quality: 82 }).toBuffer(),
  );
  console.log('captura privada:', `${archivo}.webp`);
}
const direccion = (idioma) => (idioma === 'en' ? '/status' : '/es/estado');

// ───────────────────── 1. La página pública de punta a punta ─────────────────────
async function mirar(idioma, ancho, nombre) {
  const { ctx, p } = await pagina(idioma, ancho);
  await p.goto(direccion(idioma), { waitUntil: 'networkidle' });
  await p.locator('.est-franja').first().waitFor({ timeout: 30_000 });
  await sinDesborde(p, `/status ${nombre} a ${ancho} px (${idioma})`);
  await p.screenshot({ path: join(REVISAR, `${nombre}-${idioma}-${ancho}.png`), fullPage: true });
  return { ctx, p };
}

for (const idioma of ['es', 'en']) {
  for (const ancho of [375, 1280]) {
    const { ctx, p } = await mirar(idioma, ancho, 'verde');
    afirmar((await clase(p)).includes('est-operativo'), `franja verde al empezar (${idioma})`);
    if (idioma === 'es') {
      afirmar(p.url().endsWith('/es/status'), '/es/estado lleva a la página en español');
      afirmar(
        (await p.locator('h1').textContent()) === 'Estado de Divoox',
        'el título va en español',
      );
    }
    await ctx.close();
  }
}

const inicio = new Date(Date.now() - 7 * 60_000).toISOString();
const { id } = exigir(
  await llamar(
    'POST',
    '/datos/admin/estado-publico',
    {
      tipo: 'incidente',
      tituloEs: 'Errores intermitentes en las apps y el panel',
      tituloEn: 'Intermittent errors in the apps and dashboards',
      componentes: ['clientes', 'driver', 'restaurantes', 'web'],
      gravedad: 'mayor',
      estado: 'investigando',
      inicio,
      textoEs:
        'Estamos investigando errores intermitentes. Algunas pantallas pueden tardar en cargar o mostrar un error.',
      textoEn:
        'We are investigating intermittent errors. Some screens may load slowly or show an error.',
    },
    dueno,
  ),
  'crear incidente',
);
exigir(
  await llamar(
    'POST',
    `/datos/admin/estado-publico/${id}/actualizacion`,
    {
      estado: 'identificado',
      textoEs:
        'Identificamos alta demanda sobre la base de datos tras una actualización. Estamos aplicando el arreglo.',
      textoEn: 'We identified high demand on the database after an update. We are applying a fix.',
    },
    dueno,
  ),
  'identificado',
);

for (const idioma of ['es', 'en'])
  for (const ancho of [375, 1280]) {
    const { ctx, p } = await mirar(idioma, ancho, 'rojo');
    afirmar(
      (await clase(p)).includes('est-caida'),
      `franja roja con el incidente (${idioma}, ${ancho})`,
    );
    const antes = await p.locator('.est-contador strong').textContent();
    await p.waitForTimeout(2200);
    const despues = await p.locator('.est-contador strong').textContent();
    afirmar(antes !== despues, `el contador corre solo (${antes} → ${despues})`);
    afirmar((await p.locator('.est-franja .est-utc').count()) > 0, 'la hora de inicio dice UTC');
    await ctx.close();
  }

// ───────────────────── 2. Capturas de la ayuda interna, con el incidente en curso ─────────────────
for (const idioma of ['es', 'en']) {
  const en = idioma === 'en';
  for (const ancho of [1280, 375]) {
    const { ctx, p } = await pagina(idioma, ancho, dueno);
    await p.goto(`${BASE}/public-status`, { waitUntil: 'networkidle' });
    await p.getByTestId('estado-publico').waitFor({ timeout: 30_000 });
    await p.getByTestId('ep-incidente').first().waitFor();
    await p.waitForTimeout(600);
    await sinDesborde(p, `Estado público a ${ancho} px (${idioma})`);
    if (ancho === 375) {
      await guardar(await p.screenshot(), 'celular', idioma);
      await ctx.close();
      continue;
    }
    await guardar(await p.screenshot(), 'ahora', idioma);
    await p
      .getByLabel(en ? 'Title in Spanish' : 'Título en español')
      .fill('Pagos con tarjeta lentos');
    await p.getByLabel(en ? 'Title in English' : 'Título en inglés').fill('Slow card payments');
    await p.getByRole('checkbox', { name: en ? 'Payments' : 'Pagos' }).check();
    await p
      .getByRole('button', { name: en ? 'Sample texts' : 'Textos de ejemplo' })
      .first()
      .click();
    await p
      .getByRole('heading', {
        name: en ? 'New incident or maintenance' : 'Nuevo incidente o mantenimiento',
      })
      .scrollIntoViewIfNeeded();
    await p.waitForTimeout(400);
    await guardar(await p.screenshot(), 'nuevo', idioma);
    await p.getByTestId('ep-incidente').first().scrollIntoViewIfNeeded();
    await p.waitForTimeout(400);
    await guardar(await p.screenshot(), 'en-curso', idioma);
    // El borrador del formulario no queda para la siguiente corrida.
    await p.evaluate(() => localStorage.clear());
    await ctx.close();
  }
}

// ───────────────────── 3. Resuelto: la franja vuelve a verde y queda en el historial ─────────────
exigir(
  await llamar(
    'POST',
    `/datos/admin/estado-publico/${id}/actualizacion`,
    {
      estado: 'resuelto',
      textoEs: 'Todo funciona con normalidad. Gracias por tu paciencia.',
      textoEn: 'Everything is working normally. Thank you for your patience.',
    },
    dueno,
  ),
  'resuelto',
);
for (const idioma of ['es', 'en'])
  for (const ancho of [375, 1280]) {
    const { ctx, p } = await mirar(idioma, ancho, 'resuelto');
    afirmar((await clase(p)).includes('est-operativo'), `franja verde al resolver (${idioma})`);
    afirmar((await p.locator('.est-dia').count()) > 0, 'el incidente queda en el historial');
    await ctx.close();
  }
await llamar('DELETE', `/datos/admin/estado-publico/${id}`, undefined, dueno);
await navegador.close();
if (errores.length) {
  console.error('Errores de página:\n' + errores.join('\n'));
  process.exit(1);
}
console.log('Todo bien.');
