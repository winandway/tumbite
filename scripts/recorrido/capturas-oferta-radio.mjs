/* global document */
// C-RADIO-OFERTA-PRECIO (17 dic 2026) — todos los países. Contra un servidor LOCAL propio (nunca el
// sitio de pruebas ni producción), PRUEBA la tarjeta «Distancia máxima hasta la recogida» de
// Configuración y toma las capturas de la ayuda interna:
//   oferta-radio-tarjeta-<es|en>  → la tarjeta de fábrica (lo de cada servicio, sin distancias propias)
//   oferta-radio-ajuste-<es|en>   → con distancias propias guardadas y el mensaje verde
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// Comprueba: nace sin ajustes y dice lo de fábrica, un inicio mayor que el tope no se guarda, guardar
// deja el valor en la base y su auditoría con quién, el servidor lo da igual; la consola sin errores y
// nada crudo en la pantalla.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8799 node scripts/recorrido/capturas-oferta-radio.mjs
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
  (await sql("SELECT valor FROM config WHERE clave = 'oferta_radio'")).results?.[0]?.valor ?? null;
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
    titulo: 'Distancia máxima hasta la recogida',
    fabrica: 'empieza en 3 km',
    sinAjustes: 'Ningún servicio tiene distancias propias',
    servicio: 'Servicio',
    pais: 'País',
    paisElegido: 'VE',
    verde: 'Guardado.',
    mayor: 'no puede ser mayor',
    quien: 'por Soporte Divoox',
  },
  en: {
    locale: 'en-US',
    titulo: 'Maximum distance to pickup',
    fabrica: 'starts at 3 km',
    sinAjustes: 'No service has custom distances',
    servicio: 'Service',
    pais: 'Country',
    paisElegido: 'US',
    verde: 'Saved.',
    mayor: 'cannot be greater',
    quien: 'by Soporte Divoox',
  },
};
const CRUDO =
  /\b(config\.editar|config\.ver|oferta_radio|oferta-radio|inicialKm|techoKm|undefined|null|NaN)\b/;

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
    await sql("DELETE FROM config WHERE clave = 'oferta_radio'");
    await sql("DELETE FROM auditoria_admin WHERE accion = 'oferta_radio.cambiar'");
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
    const tarjeta = s.getByTestId('oferta-radio');
    const agregar = s.getByTestId('oferta-radio-agregar');
    await agregar.waitFor({ timeout: 60_000 }).catch(async (e) => {
      await s.screenshot({ path: join(DIR, `oferta-radio-fallo-${idioma}.png`), fullPage: true });
      console.error((await s.evaluate(() => document.body.innerText)).slice(0, 1500));
      throw e;
    });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await tarjeta.scrollIntoViewIfNeeded();
    await espera(500);

    // 1) Nace sin distancias propias y dice lo de fábrica de cada servicio.
    let texto = await tarjeta.innerText();
    if (!texto.includes(T.titulo)) fallos.push(`${idioma}: no sale la tarjeta`);
    if (!texto.includes(T.fabrica)) fallos.push(`${idioma}: no dice lo de fábrica`);
    if (!texto.includes(T.sinAjustes)) fallos.push(`${idioma}: no nace sin distancias propias`);
    let crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en la tarjeta: ${crudo[0]}`);
    let png = join(ORIGINALES_PRIVADAS, `oferta-radio-tarjeta-${idioma}.png`);
    await tarjeta.screenshot({ path: png });
    guardar(png, `oferta-radio-tarjeta-${idioma}`);

    // 2) Un inicio mayor que el tope no se guarda y dice por qué.
    await agregar.click();
    const fila = s.getByTestId('oferta-radio-ajuste-0');
    await s.getByTestId('oferta-radio-inicialKm-0').fill('9');
    await s.getByTestId('oferta-radio-guardar').click();
    await tarjeta.getByRole('alert').waitFor({ timeout: 20_000 });
    if (!(await tarjeta.getByRole('alert').innerText()).includes(T.mayor))
      fallos.push(`${idioma}: un inicio mayor que el tope no dice por qué`);
    if ((await valorGuardado()) !== null)
      fallos.push(`${idioma}: guardó un inicio mayor que el tope`);

    // 3) Moto en un país: empieza en 2 km y nunca más de 6. Se guarda, queda en la auditoría y dice quién.
    const { paises } = await pedir('GET', '/datos/admin/oferta-radio', undefined, token);
    const paisElegido = paises.includes(T.paisElegido) ? T.paisElegido : paises[0];
    await fila.getByLabel(T.servicio, { exact: true }).selectOption('moto');
    await fila.getByLabel(T.pais, { exact: true }).selectOption(paisElegido);
    await s.getByTestId('oferta-radio-inicialKm-0').fill('2');
    await s.getByTestId('oferta-radio-techoKm-0').fill('6');
    await s.getByTestId('oferta-radio-guardar').click();
    await tarjeta.getByRole('status').waitFor({ timeout: 20_000 });
    await tarjeta.getByText(T.quien).waitFor({ timeout: 20_000 });
    await espera(400);
    texto = await tarjeta.innerText();
    if (!texto.includes(T.verde)) fallos.push(`${idioma}: no dice «${T.verde}»`);
    crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo al guardar: ${crudo[0]}`);
    const valor = JSON.parse((await valorGuardado()) ?? '{}');
    const a = valor.ajustes?.[0];
    if (a?.servicio !== 'moto' || a?.pais !== paisElegido || a?.inicialKm !== 2 || a?.techoKm !== 6)
      fallos.push(`${idioma}: la base guardó otra cosa: ${JSON.stringify(valor)}`);
    const servidor = await pedir('GET', '/datos/admin/oferta-radio', undefined, token);
    if (servidor.ajustes?.[0]?.techoKm !== 6)
      fallos.push(`${idioma}: el servidor no da la distancia propia`);
    const auditoria = (
      await sql("SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'oferta_radio.cambiar'")
    ).results?.[0]?.n;
    if (Number(auditoria) !== 1)
      fallos.push(`${idioma}: la auditoría guardó ${auditoria} cambios de 1`);
    png = join(ORIGINALES_PRIVADAS, `oferta-radio-ajuste-${idioma}.png`);
    await tarjeta.screenshot({ path: png });
    guardar(png, `oferta-radio-ajuste-${idioma}`);
    await ctx.close();
  }
  await sql("DELETE FROM config WHERE clave = 'oferta_radio'");
} finally {
  await navegador?.close();
  apagar();
}
if (fallos.length) {
  console.error(fallos.join('\n'));
  process.exit(1);
}
console.log(
  'Distancia máxima hasta la recogida probada en el panel; capturas en la carpeta privada',
);
