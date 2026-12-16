/* global document */
// C-PREGUNTA-CORTA (F0-6, 16 dic 2026) — todos los países. Contra un servidor LOCAL propio (nunca el
// sitio de pruebas ni producción), PRUEBA la tarjeta «Pregunta corta de las apps» de Configuración y
// toma las capturas de la ayuda interna:
//   pregunta-corta-tarjeta-<es|en>  → la tarjeta con las cuatro apps apagadas (como nace)
//   pregunta-corta-ciudad-<es|en>   → Driver encendida en una ciudad, con el mensaje verde
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// Comprueba: nace apagada, encenderla para Driver en una ciudad la guarda solo para Driver y esa
// ciudad, deja su auditoría y el servidor la da así; apagarla otra vez la deja apagada; la consola sin
// errores y nada crudo en la pantalla.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8799 node scripts/recorrido/capturas-pregunta-corta.mjs
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada; claves es/en propias */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = process.env.PUERTO_CAMPANA ?? '8799';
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
      'cf-connecting-ip': `10.94.0.${++ip % 250}`,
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
const valorGuardado = async () =>
  JSON.parse(
    (await sql("SELECT valor FROM config WHERE clave = 'pregunta_corta'")).results?.[0]?.valor ??
      '{}',
  );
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
    titulo: 'Pregunta corta de las apps',
    apagada: 'Apagada.',
    soloCiudades: 'Solo en estas ciudades',
    apagar: 'Apagada (como antes)',
    guardar: 'Guardar',
    verde: 'Divoox Driver: guardado.',
    unaCiudad: 'Encendida en una ciudad.',
  },
  en: {
    locale: 'en-US',
    titulo: 'Apps’ quick check',
    apagada: 'Off.',
    soloCiudades: 'Only in these cities',
    apagar: 'Off (as before)',
    guardar: 'Save',
    verde: 'Divoox Driver: saved.',
    unaCiudad: 'On in one city.',
  },
};
const CRUDO = /\b(config\.editar|config\.ver|pregunta_corta|pregunta-corta|undefined|null|NaN)\b/;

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

  const zona = (await pedir('GET', '/datos/admin/zonas', undefined, token)).zonas?.[0];
  if (!zona) throw new Error('el servidor local no tiene ciudades');

  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    await sql("DELETE FROM config WHERE clave = 'pregunta_corta'");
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
    const tarjeta = s.getByTestId('pregunta-corta');
    const driver = s.getByTestId('pregunta-corta-driver');
    await driver.waitFor({ timeout: 60_000 }).catch(async (e) => {
      await s.screenshot({ path: join(DIR, `pregunta-corta-fallo-${idioma}.png`), fullPage: true });
      console.error((await s.evaluate(() => document.body.innerText)).slice(0, 1500));
      throw e;
    });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await tarjeta.scrollIntoViewIfNeeded();
    await espera(500);

    // 1) Nace apagada en las cuatro apps.
    let texto = await tarjeta.innerText();
    if (!texto.includes(T.titulo)) fallos.push(`${idioma}: no sale la tarjeta`);
    for (const app of ['driver', 'restaurante', 'panel', 'cliente']) {
      const resumen = await s.getByTestId(`pregunta-corta-${app}-resumen`).innerText();
      if (resumen.trim() !== T.apagada) fallos.push(`${idioma}: ${app} no nace apagada`);
    }
    let crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en la tarjeta: ${crudo[0]}`);
    let png = join(ORIGINALES_PRIVADAS, `pregunta-corta-tarjeta-${idioma}.png`);
    await tarjeta.screenshot({ path: png });
    guardar(png, `pregunta-corta-tarjeta-${idioma}`);

    // 2) Encenderla para Driver en una ciudad: se guarda solo para Driver y esa ciudad.
    await driver.getByRole('radio', { name: T.soloCiudades }).check();
    await driver.getByRole('checkbox', { name: zona.nombre }).check();
    await driver.getByRole('button', { name: T.guardar }).click();
    await driver.getByRole('status').waitFor({ timeout: 20_000 });
    await s.getByTestId('pregunta-corta-driver-resumen').getByText(T.unaCiudad).waitFor({
      timeout: 20_000,
    });
    await espera(400);
    texto = await driver.innerText();
    if (!texto.includes(T.verde)) fallos.push(`${idioma}: no dice «${T.verde}»`);
    crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo al encenderla: ${crudo[0]}`);
    const guardado = await valorGuardado();
    if (guardado.driver?.modo !== 'ciudades' || guardado.driver?.ciudades?.[0] !== zona.id)
      fallos.push(`${idioma}: la base no guardó Driver en ${zona.id}`);
    if (guardado.cliente) fallos.push(`${idioma}: se guardó también el cliente`);
    const servidor = await pedir('GET', '/datos/admin/pregunta-corta', undefined, token);
    if (servidor.apps?.driver?.modo !== 'ciudades')
      fallos.push(`${idioma}: el servidor no la da encendida para Driver`);
    if (servidor.apps?.restaurante?.modo !== 'apagada')
      fallos.push(`${idioma}: el restaurante dejó de estar apagado`);
    png = join(ORIGINALES_PRIVADAS, `pregunta-corta-ciudad-${idioma}.png`);
    await driver.screenshot({ path: png });
    guardar(png, `pregunta-corta-ciudad-${idioma}`);

    // 3) Apagarla otra vez.
    await driver.getByRole('radio', { name: T.apagar }).check();
    await driver.getByRole('button', { name: T.guardar }).click();
    await s.getByTestId('pregunta-corta-driver-resumen').getByText(T.apagada).waitFor({
      timeout: 20_000,
    });
    if ((await valorGuardado()).driver?.modo !== 'apagada')
      fallos.push(`${idioma}: apagada, la base no guardó 'apagada'`);
    await ctx.close();
  }
  const auditoria = (
    await sql("SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'pregunta_corta.cambiar'")
  ).results?.[0]?.n;
  if (Number(auditoria) < 4) fallos.push(`la auditoría guardó ${auditoria} cambios de 4`);
} finally {
  await navegador?.close();
  apagar();
}
if (fallos.length) {
  console.error(fallos.join('\n'));
  process.exit(1);
}
console.log('Pregunta corta probada en el panel; capturas en la carpeta privada');
