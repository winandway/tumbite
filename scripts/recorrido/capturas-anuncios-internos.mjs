/* global document */
// C-ANUNCIOS-CON-TOPE (16 dic 2026, Richard) — todos los países. Contra un servidor LOCAL propio
// (nunca el sitio de pruebas ni producción), PRUEBA los anuncios emergentes de punta a punta y toma
// las capturas de la ayuda interna:
//   anuncios-internos-tarjeta-<es|en>  → la tarjeta «Anuncios emergentes» de Configuración
//   anuncios-internos-apagado-<es|en>  → el anuncio apagado con el interruptor, con el mensaje verde
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// y la ventana de la portada (para Gerencia) en .recorrido/anuncio-restaurantes-<es|en>.png.
// Comprueba: la ventana sale en la portada, una sola fila de alcance por persona, NO sale otra vez el
// mismo día ni al día siguiente, sí al tercero y nunca una tercera vez; cerrada no vuelve; apagada
// con el interruptor no sale; la consola sin errores y nada crudo.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8797 node scripts/recorrido/capturas-anuncios-internos.mjs
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada; claves es/en propias */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = process.env.PUERTO_CAMPANA ?? '8797';
const DIR = join(RAIZ, '.recorrido');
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
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.92.0.${++ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
const sql = (s) =>
  pedir('POST', '/datos/interno/diagnostico/sql', { sql: s }, undefined, {
    'x-reloj-secreto': DATOS.relojSecreto,
  });
function guardar(png, nombre) {
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '82',
    png,
    '-o',
    join(CAPTURAS_PRIVADAS, `${nombre}.webp`),
  ]);
  console.log(`captura: ${nombre}`);
}

const ID = 'restaurantes-divoox-2027';
const L = {
  es: {
    locale: 'es-US',
    portada: '/es',
    titulo: 'Anuncios emergentes',
    anuncio: '¿Tienes un restaurante o un comercio?',
    apagado: 'Apagado.',
  },
  en: {
    locale: 'en-US',
    portada: '/',
    titulo: 'Pop-up announcements',
    anuncio: 'Do you have a restaurant or a store?',
    apagado: 'Off.',
  },
};
const CRUDO = /\b(config\.editar|anuncios_estado|anuncios_alcance|restaurantes-divoox-2027)\b/;
// Un navegador de persona: el servidor no cuenta a los robots (y «HeadlessChrome» lo es).
const NAVEGADOR_PERSONA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const DIA = (d) => new Date(`2026-12-${d}T15:00:00`);

let navegador;
const fallos = [];
const alcance = async () =>
  (await sql(`SELECT COUNT(*) AS n FROM anuncios_alcance WHERE anuncio_id = '${ID}'`)).results?.[0]
    ?.n;

/** Abre la portada en un día dado (mismo navegador: mismo conteo) y dice si salió la ventana. */
async function portada(ctx, idioma, dia, foto) {
  const s = await ctx.newPage();
  s.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text()))
      fallos.push(`${idioma} portada consola: ${m.text()}`);
  });
  s.on('pageerror', (e) => fallos.push(`${idioma} portada: ${e.message}`));
  await s.clock.setFixedTime(DIA(dia));
  await s.goto(L[idioma].portada);
  const ventana = s.getByTestId(`anuncio-interno-${ID}`);
  const salio = await ventana
    .waitFor({ timeout: 8_000 })
    .then(() => true)
    .catch(() => false);
  if (salio && foto) {
    await espera(600);
    const texto = await ventana.innerText();
    if (!texto.includes(L[idioma].anuncio)) fallos.push(`${idioma}: la ventana no dice su título`);
    const crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en la ventana: ${crudo[0]}`);
    await s.screenshot({ path: join(DIR, `anuncio-restaurantes-${idioma}.png`) });
    console.log(`captura: anuncio-restaurantes-${idioma}`);
  }
  return { s, salio };
}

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
  const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, token)).ruta;
  navegador = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});

  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    await sql('DELETE FROM anuncios_estado');
    await sql('DELETE FROM anuncios_alcance');
    await espera(31_000); // lo que el servidor guarda en memoria

    // 1) La portada: dos veces como mucho por persona, nunca dos días seguidos.
    const web = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1280, height: 860 },
      deviceScaleFactor: 1,
      locale: T.locale,
      userAgent: NAVEGADOR_PERSONA,
    });
    await web.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    const p1 = await portada(web, idioma, 16, true);
    if (!p1.salio) fallos.push(`${idioma}: la ventana no salió la primera vez`);
    await espera(1500);
    if ((await alcance()) !== 1) fallos.push(`${idioma}: el alcance no contó una persona`);
    await p1.s.close();
    if ((await portada(web, idioma, 16)).salio)
      fallos.push(`${idioma}: salió dos veces el mismo día`);
    if ((await portada(web, idioma, 17)).salio) fallos.push(`${idioma}: salió dos días seguidos`);
    const p3 = await portada(web, idioma, 18);
    if (!p3.salio) fallos.push(`${idioma}: no salió la segunda vez, dos días después`);
    if ((await portada(web, idioma, 25)).salio) fallos.push(`${idioma}: salió una tercera vez`);
    if ((await alcance()) !== 1) fallos.push(`${idioma}: verlo otra vez escribió en la base`);
    await web.close();

    // 2) Cerrarlo: no vuelve.
    const otra = await navegador.newContext({
      baseURL: URL,
      locale: T.locale,
      userAgent: NAVEGADOR_PERSONA,
    });
    await otra.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    const c1 = await portada(otra, idioma, 16);
    if (c1.salio) await c1.s.getByTestId('anuncio-interno-ahora-no').click();
    if ((await portada(otra, idioma, 20)).salio) fallos.push(`${idioma}: cerrado, volvió a salir`);
    await otra.close();

    // 3) El interruptor de Configuración.
    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1280, height: 900 },
      deviceScaleFactor: 1,
      locale: T.locale,
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: token, domain: 'localhost', path: '/', httpOnly: true },
    ]);
    const s = await ctx.newPage();
    s.on('console', (m) => {
      if (m.type() === 'error' && !/Failed to load resource/.test(m.text()))
        fallos.push(`${idioma} consola: ${m.text()}`);
    });
    s.on('pageerror', (e) => fallos.push(`${idioma} página: ${e.message}`));
    await s.goto(`/panel/${ruta}/configuration`);
    const ficha = s.getByTestId(`anuncio-interno-config-${ID}`);
    await ficha.waitFor({ timeout: 60_000 }).catch(async (e) => {
      await s.screenshot({ path: join(DIR, `anuncios-fallo-${idioma}.png`), fullPage: true });
      console.error((await s.evaluate(() => document.body.innerText)).slice(0, 1500));
      throw e;
    });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    const tarjeta = s.getByTestId('anuncios-internos');
    await tarjeta.scrollIntoViewIfNeeded();
    await espera(500);
    let texto = await tarjeta.innerText();
    if (!texto.includes(T.titulo)) fallos.push(`${idioma}: no sale la tarjeta`);
    let crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en la tarjeta: ${crudo[0]}`);
    let png = join(ORIGINALES_PRIVADAS, `anuncios-internos-tarjeta-${idioma}.png`);
    await tarjeta.screenshot({ path: png });
    guardar(png, `anuncios-internos-tarjeta-${idioma}`);

    await s.getByTestId(`anuncio-interruptor-${ID}`).click();
    await ficha.getByRole('status').waitFor({ timeout: 20_000 });
    await espera(400);
    texto = await ficha.innerText();
    if (!texto.includes(T.apagado)) fallos.push(`${idioma}: no dice «${T.apagado}»`);
    crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en la ficha: ${crudo[0]}`);
    png = join(ORIGINALES_PRIVADAS, `anuncios-internos-apagado-${idioma}.png`);
    await ficha.screenshot({ path: png });
    guardar(png, `anuncios-internos-apagado-${idioma}`);
    await espera(31_000);
    const vivos = await pedir('GET', '/datos/anuncios-internos');
    if (vivos.vivos?.includes(ID))
      fallos.push(`${idioma}: apagado, el servidor lo sigue dando vivo`);
    const nuevo = await navegador.newContext({
      baseURL: URL,
      locale: T.locale,
      userAgent: NAVEGADOR_PERSONA,
    });
    if ((await portada(nuevo, idioma, 16)).salio)
      fallos.push(`${idioma}: apagado, salió en la portada`);
    await nuevo.close();
    await ctx.close();
  }
} finally {
  await navegador?.close();
  apagar();
}
if (fallos.length) {
  console.error(fallos.join('\n'));
  process.exit(1);
}
console.log(
  'Anuncios emergentes probados en la portada y en el panel; capturas en la carpeta privada',
);
