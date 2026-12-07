/* global document */
// C-AVISO-ACTUALIZAR (6 dic 2026) — todos los países. Contra un servidor LOCAL propio (nunca el
// sitio de pruebas ni producción), PRUEBA la tarjeta «Versiones de las apps» de Configuración y toma
// las capturas de la ayuda interna:
//   versiones-apps-tarjeta-<es|en>   → la tarjeta con las tres apps
//   versiones-apps-guardado-<es|en>  → la fila de Driver guardada, con el mensaje verde
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// Comprueba: lo guardado lo lee la ruta pública de las apps, la consola sin errores y nada crudo.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8798 node scripts/recorrido/capturas-versiones-apps.mjs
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
      'cf-connecting-ip': `10.91.0.${++ip % 250}`,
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

const L = {
  es: {
    locale: 'es-US',
    guardado: 'Guardado.',
    titulo: 'Versiones de las apps',
    version: '0.1.52',
  },
  en: { locale: 'en-US', guardado: 'Saved.', titulo: 'App versions', version: '0.1.53' },
};
const CRUDO = /\b(config\.editar|versiones_app)\b/;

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
  navegador = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});

  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    await sql('DELETE FROM versiones_app');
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
    const tarjeta = s.getByTestId('versiones-apps');
    await tarjeta
      .getByTestId('version-repartidor')
      .waitFor({ timeout: 60_000 })
      .catch(async (e) => {
        await s.screenshot({ path: join(DIR, `versiones-fallo-${idioma}.png`), fullPage: true });
        console.error(`URL: ${s.url()}`);
        console.error((await s.evaluate(() => document.body.innerText)).slice(0, 1500));
        throw e;
      });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await tarjeta.scrollIntoViewIfNeeded();
    await espera(500);
    let texto = await s.evaluate(() => document.body.innerText);
    if (!texto.includes(T.titulo)) fallos.push(`${idioma}: no sale la tarjeta`);
    let png = join(ORIGINALES_PRIVADAS, `versiones-apps-tarjeta-${idioma}.png`);
    await tarjeta.screenshot({ path: png });
    guardar(png, `versiones-apps-tarjeta-${idioma}`);

    // Guardar la última de Driver y ver el mensaje verde.
    await s.getByTestId('version-repartidor-ultima').fill(T.version);
    await s.getByTestId('version-repartidor-guardar').click();
    const fila = s.getByTestId('version-repartidor');
    await fila.getByRole('status').waitFor({ timeout: 20_000 });
    await espera(300);
    texto = await fila.innerText();
    if (!texto.includes(T.guardado)) fallos.push(`${idioma}: no dice «${T.guardado}»`);
    const crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en pantalla: ${crudo[0]}`);
    png = join(ORIGINALES_PRIVADAS, `versiones-apps-guardado-${idioma}.png`);
    await fila.screenshot({ path: png });
    guardar(png, `versiones-apps-guardado-${idioma}`);

    // Lo guardado es lo que leen las apps.
    const publica = await pedir('GET', '/datos/version-app/repartidor');
    if (publica.ultima !== T.version)
      fallos.push(`${idioma}: la ruta de las apps dice ${publica.ultima}, no ${T.version}`);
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
console.log('Versiones de las apps probada en el panel; capturas en la carpeta privada');
