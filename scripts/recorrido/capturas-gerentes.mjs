// C-POSTULACION-GERENTE (30 nov 2026) — todos los países. Contra un servidor LOCAL propio (nunca el
// sitio de pruebas ni producción), PRUEBA la página «Gerente de Zona» y su formulario de punta a punta
// con el navegador (llenar, enviar, ver la confirmación, revisar en el superadmin) y toma las capturas:
//   docs/capturas/recorrido/web-gerentes-{pagina,formulario,enviado}-<es|en>.png → Docs públicos
//   ~/Divoox-privado/ayuda-interna/capturas/postulaciones-gerente-{lista,ficha}-<es|en>.webp → ayuda interna
// Comprueba también que a 375 px la página no se desborda y que la consola queda sin errores.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8797 node scripts/recorrido/capturas-gerentes.mjs
/* global document */
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = process.env.PUERTO_CAMPANA ?? '8797';
const DIR = join(RAIZ, '.recorrido');
const ORIGINALES = join(RAIZ, 'docs', 'capturas', 'recorrido');
const DOCS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
execSync('node scripts/recorrido/preparar.mjs', {
  cwd: RAIZ,
  stdio: 'inherit',
  env: { ...process.env, SOLO_SERVIDOR: '1', PUERTO_RECORRIDO: PUERTO },
});
cpSync(join(RAIZ, 'apps/panel/dist'), join(DIR, 'sitio'), { recursive: true });
const DATOS = JSON.parse(readFileSync(join(DIR, 'datos.json'), 'utf8'));
const URL = DATOS.url;
mkdirSync(ORIGINALES_PRIVADAS, { recursive: true });
mkdirSync(CAPTURAS_PRIVADAS, { recursive: true });

const servidor = spawn(
  'npx',
  [
    'wrangler',
    'dev',
    '-c',
    '.recorrido/wrangler.jsonc',
    '--port',
    PUERTO,
    '--persist-to',
    '.recorrido/estado',
  ],
  { cwd: RAIZ, stdio: 'ignore', detached: true },
);
const apagar = () => {
  try {
    process.kill(-servidor.pid);
  } catch {
    /* ya estaba apagado */
  }
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.88.0.${++ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}

const webpDocs = (png, nombre) => {
  // Livianas (C-PAQUETE-DIETA): 860 px y calidad 50 bastan para leer la página.
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '50',
    '-resize',
    '860',
    '0',
    png,
    '-o',
    join(DOCS, `recorrido-${nombre}.webp`),
  ]);
  console.log(`docs: ${nombre}`);
};
const webpPrivada = (png, nombre) => {
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '82',
    png,
    '-o',
    join(CAPTURAS_PRIVADAS, `${nombre}.webp`),
  ]);
  console.log(`ayuda interna: ${nombre}`);
};

// Datos neutros (C-DOCS-SIN-DATOS-REALES): nombres y documentos de ejemplo, sin ciudades reales.
const L = {
  es: {
    locale: 'es-US',
    ruta: '/es/zone-managers',
    datos: {
      nombre: 'Andrea Rojas Ejemplo',
      documento: 'V-00000000',
      celular: '+58 412 0000000',
      correo: 'andrea.postulacion@ejemplo.com',
      zona: 'Tu ciudad',
      localDireccion: 'Avenida principal, local 1',
      dedicacion: 'Tengo una tienda de repuestos para motos.',
      negocioCual: 'Tienda de repuestos para motos',
      experiencia: 'Dirijo un equipo de seis vendedores desde hace cinco años.',
      comoConsigue: 'Reuniones en mi local, alianzas con comercios y publicidad en mis redes.',
      porque: 'Quiero crecer con una empresa de tecnología en mi zona.',
    },
    pais: 'Venezuela',
    si: 'Sí',
    no: 'No',
    enviar: 'Enviar mi postulación',
  },
  en: {
    locale: 'en-US',
    ruta: '/zone-managers',
    datos: {
      nombre: 'Andrea Rojas Sample',
      documento: 'A00000000',
      celular: '+1 248 555 0100',
      correo: 'andrea.application@example.com',
      zona: 'Your city',
      localDireccion: 'Main Street, Suite 1',
      dedicacion: 'I own a motorbike parts store.',
      negocioCual: 'Motorbike parts store',
      experiencia: 'I have led a team of six salespeople for five years.',
      comoConsigue:
        'Meetings at my store, partnerships with local shops and ads on my social media.',
      porque: 'I want to grow with a technology company in my area.',
    },
    pais: 'United States',
    si: 'Yes',
    no: 'No',
    enviar: 'Send my application',
  },
};

let navegador;
const fallos = [];
try {
  for (let i = 0; ; i++) {
    const ok = await fetch(`${URL}/datos/salud`)
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) break;
    if (i > 90) throw new Error('el servidor local no encendió');
    await espera(2000);
  }
  const reg = await pedir('POST', '/datos/cuentas/registro', {
    nombre: 'Soporte Divoox',
    correo: DATOS.correoEquipo,
    clave: DATOS.clave,
    rol: 'cliente',
    idioma: 'es',
  }).catch(() => null);
  if (reg) await pedir('POST', '/datos/cuentas/hacer-admin', { semilla: DATOS.semilla }, reg.token);
  const token = (
    await pedir('POST', '/datos/cuentas/entrar', { correo: DATOS.correoEquipo, clave: DATOS.clave })
  ).token;
  const rutaAdmin = (await pedir('GET', '/datos/admin/ruta', undefined, token)).ruta;
  navegador = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});

  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    const vigilar = (p) => {
      p.on('console', (m) => {
        if (m.type() === 'error' && !/Failed to load resource/.test(m.text()))
          fallos.push(`${idioma} consola: ${m.text()}`);
      });
      p.on('pageerror', (e) => fallos.push(`${idioma} página: ${e.message}`));
    };

    // 375 px: nada se sale de la pantalla.
    const cel = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 375, height: 812 },
      locale: T.locale,
    });
    await cel.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    const c = await cel.newPage();
    vigilar(c);
    await c.goto(T.ruta);
    await c.locator('h1').waitFor();
    const ancho = await c.evaluate(() => document.documentElement.scrollWidth);
    if (ancho > 375) fallos.push(`${idioma}: a 375 px la página mide ${ancho} px de ancho`);
    // La de 375 px es solo la prueba: queda en .recorrido (fuera de git y de Docs).
    await c.screenshot({ path: join(DIR, `cel-gerentes-${idioma}.png`), fullPage: true });
    await cel.close();

    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1280, height: 900 },
      deviceScaleFactor: 1,
      locale: T.locale,
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    const p = await ctx.newPage();
    vigilar(p);
    await p.goto(T.ruta);
    await p.locator('h1').waitFor();
    let png = join(ORIGINALES, `web-gerentes-pagina-${idioma}.png`);
    await p.screenshot({ path: png });
    webpDocs(png, `web-gerentes-pagina-${idioma}`);

    const f = p.locator('form.form-gerente');
    // Las preguntas de sí o no, en orden: negocio propio, local o punto, vehículo, líneas de taxi.
    const sino = (n, valor) =>
      f.locator('fieldset.gerentes-sino').nth(n).getByRole('radio', { name: valor }).check();
    await sino(0, T.si);
    await sino(1, T.si);
    for (const [campo, valor] of Object.entries(T.datos))
      await f.locator(`[name="${campo}"]`).fill(valor);
    await f.locator('select[name="pais"]').selectOption(T.pais);
    // C-CANDIDATO-CAPITAL: el perfil de emprendedor y el capital de lanzamiento.
    for (const [campo, valor] of [
      ['residencia', 'mas_5'],
      ['ocupacion', 'negocio_propio'],
      ['equipo', '6_20'],
      ['comercios', '6_20'],
      ['horas', '5-6'],
      ['capital', '3000_5000'],
      ['origenCapital', 'propio'],
      ['inicio', 'un_mes'],
    ])
      await f.locator(`select[name="${campo}"]`).selectOption(valor);
    await sino(2, T.no);
    await sino(3, T.no);
    for (const casilla of await f.getByRole('checkbox').all()) await casilla.check();
    await f.locator('[name="nombre"]').scrollIntoViewIfNeeded();
    await f.getByTestId('gerentes-encabezado').scrollIntoViewIfNeeded();
    png = join(ORIGINALES, `web-gerentes-formulario-${idioma}.png`);
    await p.screenshot({ path: png });
    webpDocs(png, `web-gerentes-formulario-${idioma}`);
    await f.locator('select[name="capital"]').scrollIntoViewIfNeeded();
    await p.evaluate(() =>
      document.querySelector('select[name="capital"]')?.scrollIntoView({ block: 'center' }),
    );
    png = join(ORIGINALES, `web-gerentes-capital-${idioma}.png`);
    await p.screenshot({ path: png });
    webpDocs(png, `web-gerentes-capital-${idioma}`);

    await f.getByRole('button', { name: T.enviar }).click();
    await p.locator('.ld-form-listo').waitFor({ timeout: 30_000 });
    await p.locator('#postulacion').scrollIntoViewIfNeeded();
    png = join(ORIGINALES, `web-gerentes-enviado-${idioma}.png`);
    await p.locator('#postulacion').screenshot({ path: png });
    webpDocs(png, `web-gerentes-enviado-${idioma}`);
    await ctx.close();

    // El superadmin: la lista en «Nueva» y la ficha.
    const adm = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1280, height: 900 },
      deviceScaleFactor: 1,
      locale: T.locale,
    });
    await adm.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    await adm.addCookies([
      { name: 'tumbite_sesion', value: token, domain: 'localhost', path: '/', httpOnly: true },
    ]);
    const s = await adm.newPage();
    vigilar(s);
    await s.goto(`/panel/${rutaAdmin}/zone-manager-applications?estado=`);
    await s.getByTestId('postulaciones-gerente').waitFor({ timeout: 60_000 });
    png = join(ORIGINALES_PRIVADAS, `postulaciones-gerente-lista-${idioma}.png`);
    await s.screenshot({ path: png });
    webpPrivada(png, `postulaciones-gerente-lista-${idioma}`);
    await s.getByTestId('postulaciones-gerente').locator('a').first().click();
    await s.getByTestId('ficha-postulacion').waitFor({ timeout: 30_000 });
    png = join(ORIGINALES_PRIVADAS, `postulaciones-gerente-ficha-${idioma}.png`);
    await s.screenshot({ path: png, fullPage: true });
    webpPrivada(png, `postulaciones-gerente-ficha-${idioma}`);
    await adm.close();
  }
} finally {
  await navegador?.close();
  apagar();
}
if (fallos.length) {
  console.error(`capturas-gerentes: ${fallos.length} fallos\n${fallos.join('\n')}`);
  process.exit(1);
}
console.log('capturas-gerentes: todo en orden');
