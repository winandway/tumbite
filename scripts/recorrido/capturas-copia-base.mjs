/* global document */
// C-COPIA-A-SU-HORA (16 dic 2026, fase cero F0-9) — todos los países. Contra un servidor LOCAL propio
// (nunca el sitio de pruebas ni producción), PRUEBA la copia de la base de punta a punta y toma las
// capturas de la ayuda interna:
//   copia-base-tarjeta-<es|en>  → la tarjeta «Copia de la base» de Configuración, con la última copia
//   copia-base-apagado-<es|en>  → el interruptor apagado (solo GitHub, como antes), con el mensaje verde
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// Comprueba: la copia pedida a mano termina con su marca «completa», la salud la ve «ok», la tarjeta
// dice «Al día» con sus tablas y filas, el interruptor se apaga y se vuelve a encender, la consola sin
// errores y nada crudo.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8798 node scripts/recorrido/capturas-copia-base.mjs
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada; claves es/en propias */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = process.env.PUERTO_CAMPANA ?? '8798';
const DIR = join(RAIZ, '.recorrido');
execSync('node scripts/recorrido/preparar.mjs', {
  cwd: RAIZ,
  stdio: 'inherit',
  env: { ...process.env, SOLO_SERVIDOR: '1', PUERTO_RECORRIDO: PUERTO },
});
cpSync(join(RAIZ, 'apps/panel/dist'), join(DIR, 'sitio'), { recursive: true });
const DATOS = JSON.parse(readFileSync(join(DIR, 'datos.json'), 'utf8'));
const URL = DATOS.url;
if (!/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(URL))
  throw new Error(`Este guion corre solo contra un servidor local, no contra ${URL}`);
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
      'cf-connecting-ip': `10.93.0.${++ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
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

const L = {
  es: {
    locale: 'es-US',
    titulo: 'Copia de la base',
    alDia: 'Al día',
    tablas: 'tablas',
    apagado: 'Apagado. La copia queda solo con el reloj de GitHub.',
    encendido: 'Encendido. La próxima copia la empieza el reloj a su hora.',
  },
  en: {
    locale: 'en-US',
    titulo: 'Database backup',
    alDia: 'Up to date',
    tablas: 'tables',
    apagado: 'Off. Only the GitHub clock makes the copy.',
    encendido: 'On. The clock starts the next copy on time.',
  },
};
const CRUDO =
  /\b(config\.editar|respaldo_copia|respaldo_por_reloj|_copia\.json|a_pedido|en_curso)\b/;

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
  const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, token)).ruta;

  // 1) Una copia completa pedida a mano (la misma ruta que usa el equipo antes de publicar).
  const copia = await pedir('POST', '/datos/respaldo', undefined, undefined, {
    'x-reloj-secreto': DATOS.relojSecreto,
  });
  if (!copia.ok || !(copia.tablas > 10))
    fallos.push(`la copia no terminó: ${JSON.stringify(copia)}`);
  const salud = await pedir('GET', '/datos/salud');
  if (salud.piezas?.respaldo !== 'ok')
    fallos.push(`la salud no ve la copia: ${salud.piezas?.respaldo}`);
  // Pedida otra vez «si hace falta» (como GitHub), no copia de nuevo.
  const otra = await pedir('POST', '/datos/respaldo?siHaceFalta=1', undefined, undefined, {
    'x-reloj-secreto': DATOS.relojSecreto,
  });
  if (!otra.omitido) fallos.push('pedida otra vez, volvió a copiar');

  navegador = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});
  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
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
    const tarjeta = s.getByTestId('copia-base');
    await tarjeta
      .getByTestId('copia-base-ultima')
      .waitFor({ timeout: 60_000 })
      .catch(async (e) => {
        await s.screenshot({ path: join(DIR, `copia-base-fallo-${idioma}.png`), fullPage: true });
        console.error((await s.evaluate(() => document.body.innerText)).slice(0, 1500));
        throw e;
      });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await tarjeta.scrollIntoViewIfNeeded();
    await espera(500);
    let texto = await tarjeta.innerText();
    if (!texto.includes(T.titulo)) fallos.push(`${idioma}: no sale la tarjeta`);
    if (!texto.includes(T.alDia)) fallos.push(`${idioma}: no dice «${T.alDia}»`);
    if (!texto.includes(T.tablas)) fallos.push(`${idioma}: no dice cuántas tablas`);
    let crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en la tarjeta: ${crudo[0]}`);
    let png = join(ORIGINALES_PRIVADAS, `copia-base-tarjeta-${idioma}.png`);
    await tarjeta.screenshot({ path: png });
    guardar(png, `copia-base-tarjeta-${idioma}`);

    // 2) El interruptor: apagado (solo GitHub, como antes), con su mensaje; y otra vez encendido.
    await s.getByTestId('copia-base-interruptor').click();
    await tarjeta.getByRole('status').waitFor({ timeout: 20_000 });
    await espera(400);
    texto = await tarjeta.innerText();
    if (!texto.includes(T.apagado)) fallos.push(`${idioma}: no dice «${T.apagado}»`);
    crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo al apagar: ${crudo[0]}`);
    png = join(ORIGINALES_PRIVADAS, `copia-base-apagado-${idioma}.png`);
    await tarjeta.screenshot({ path: png });
    guardar(png, `copia-base-apagado-${idioma}`);
    const vista = await pedir('GET', '/datos/admin/copia-base', undefined, token);
    if (vista.porReloj !== false) fallos.push(`${idioma}: apagado, el servidor lo sigue encendido`);
    await s.getByTestId('copia-base-interruptor').click();
    await tarjeta.getByText(T.encendido).waitFor({ timeout: 20_000 });
    if ((await pedir('GET', '/datos/admin/copia-base', undefined, token)).porReloj !== true)
      fallos.push(`${idioma}: encendido otra vez, el servidor lo sigue apagado`);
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
  'Copia de la base probada en el servidor y en el panel; capturas en la carpeta privada',
);
