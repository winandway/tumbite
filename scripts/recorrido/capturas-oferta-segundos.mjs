/* global document */
// C-OFERTA-SEGUNDOS-PANEL (16 dic 2026) — todos los países. Contra un servidor LOCAL propio (nunca el
// sitio de pruebas ni producción), PRUEBA la tarjeta «Segundos para aceptar un viaje» de Configuración
// y toma las capturas de la ayuda interna:
//   oferta-segundos-tarjeta-<es|en>  → la tarjeta de fábrica (35 s, sin tiempos propios)
//   oferta-segundos-ajuste-<es|en>   → con un tiempo propio guardado y el mensaje verde
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// Comprueba: nace en 35, guardar deja el valor en la base y su auditoría con quién, el servidor lo da
// igual, un número fuera de 15 a 60 no se guarda; la consola sin errores y nada crudo en la pantalla.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8798 node scripts/recorrido/capturas-oferta-segundos.mjs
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
  (await sql("SELECT valor FROM config WHERE clave = 'oferta_segundos'")).results?.[0]?.valor ??
  null;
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
    titulo: 'Segundos para aceptar un viaje',
    fabrica: 'De fábrica: 35 segundos.',
    servicio: 'Servicio',
    pais: 'País',
    paisElegido: 'VE',
    verde: 'Guardado.',
    rango: 'de 15 a 60 segundos',
    quien: 'por Soporte Divoox',
  },
  en: {
    locale: 'en-US',
    titulo: 'Seconds to accept a ride',
    fabrica: 'Default: 35 seconds.',
    servicio: 'Service',
    pais: 'Country',
    paisElegido: 'US',
    verde: 'Saved.',
    rango: 'from 15 to 60 seconds',
    quien: 'by Soporte Divoox',
  },
};
const CRUDO = /\b(config\.editar|config\.ver|oferta_segundos|oferta-segundos|undefined|null|NaN)\b/;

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
    await sql("DELETE FROM config WHERE clave = 'oferta_segundos'");
    await sql("DELETE FROM auditoria_admin WHERE accion = 'oferta_segundos.cambiar'");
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
    const tarjeta = s.getByTestId('oferta-segundos');
    const general = s.getByTestId('oferta-segundos-general');
    await general.waitFor({ timeout: 60_000 }).catch(async (e) => {
      await s.screenshot({
        path: join(DIR, `oferta-segundos-fallo-${idioma}.png`),
        fullPage: true,
      });
      console.error((await s.evaluate(() => document.body.innerText)).slice(0, 1500));
      throw e;
    });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await tarjeta.scrollIntoViewIfNeeded();
    await espera(500);

    // 1) Nace en 35, sin tiempos propios.
    let texto = await tarjeta.innerText();
    if (!texto.includes(T.titulo)) fallos.push(`${idioma}: no sale la tarjeta`);
    if (!texto.includes(T.fabrica)) fallos.push(`${idioma}: no dice lo de fábrica`);
    if ((await general.inputValue()) !== '35') fallos.push(`${idioma}: no nace en 35`);
    let crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en la tarjeta: ${crudo[0]}`);
    let png = join(ORIGINALES_PRIVADAS, `oferta-segundos-tarjeta-${idioma}.png`);
    await tarjeta.screenshot({ path: png });
    guardar(png, `oferta-segundos-tarjeta-${idioma}`);

    // 2) Un número fuera de rango no se guarda y dice por qué.
    await general.fill('70');
    await s.getByTestId('oferta-segundos-guardar').click();
    await tarjeta.getByRole('alert').waitFor({ timeout: 20_000 });
    if (!(await tarjeta.getByRole('alert').innerText()).includes(T.rango))
      fallos.push(`${idioma}: fuera de rango no dice el rango`);
    if ((await valorGuardado()) !== null) fallos.push(`${idioma}: guardó un número fuera de rango`);

    // 3) Un tiempo propio para Carro en un país: se guarda, queda en la auditoría y dice quién.
    await general.fill('35');
    // El país: el de la pasada si la base local lo tiene; si no, el primero que tenga.
    const { paises } = await pedir('GET', '/datos/admin/oferta-segundos', undefined, token);
    const paisElegido = paises.includes(T.paisElegido) ? T.paisElegido : paises[0];
    await s.getByTestId('oferta-segundos-agregar').click();
    const fila = s.getByTestId('oferta-segundos-ajuste-0');
    await fila.getByLabel(T.servicio, { exact: true }).selectOption('carro');
    await fila.getByLabel(T.pais, { exact: true }).selectOption(paisElegido);
    await fila.locator('input[type="number"]').fill('45');
    await s.getByTestId('oferta-segundos-guardar').click();
    await tarjeta.getByRole('status').waitFor({ timeout: 20_000 });
    await tarjeta.getByText(T.quien).waitFor({ timeout: 20_000 });
    await espera(400);
    texto = await tarjeta.innerText();
    if (!texto.includes(T.verde)) fallos.push(`${idioma}: no dice «${T.verde}»`);
    crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo al guardar: ${crudo[0]}`);
    const valor = JSON.parse((await valorGuardado()) ?? '{}');
    if (
      valor.general !== 35 ||
      valor.ajustes?.[0]?.segundos !== 45 ||
      valor.ajustes?.[0]?.pais !== paisElegido
    )
      fallos.push(`${idioma}: la base guardó otra cosa: ${JSON.stringify(valor)}`);
    const servidor = await pedir('GET', '/datos/admin/oferta-segundos', undefined, token);
    if (servidor.ajustes?.[0]?.servicio !== 'carro')
      fallos.push(`${idioma}: el servidor no da el tiempo propio`);
    const auditoria = (
      await sql(
        "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'oferta_segundos.cambiar'",
      )
    ).results?.[0]?.n;
    if (Number(auditoria) !== 1)
      fallos.push(`${idioma}: la auditoría guardó ${auditoria} cambios de 1`);
    png = join(ORIGINALES_PRIVADAS, `oferta-segundos-ajuste-${idioma}.png`);
    await tarjeta.screenshot({ path: png });
    guardar(png, `oferta-segundos-ajuste-${idioma}`);
    await ctx.close();
  }
  await sql("DELETE FROM config WHERE clave = 'oferta_segundos'");
} finally {
  await navegador?.close();
  apagar();
}
if (fallos.length) {
  console.error(fallos.join('\n'));
  process.exit(1);
}
console.log('Segundos para aceptar un viaje probados en el panel; capturas en la carpeta privada');
