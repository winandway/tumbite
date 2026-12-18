/* global document */
// C-AGENTE-OFERTA (17 dic 2026) — todos los países. Contra un servidor LOCAL propio (nunca el sitio de
// pruebas ni producción), PRUEBA la tarjeta «Agente de oferta» de Configuración y toma la captura de la
// ayuda interna:
//   agente-oferta-config-<es|en> → la tarjeta con sus ciudades, topes y el resumen de 7 días
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// No manda NINGÚN aviso: los avisos del resumen se siembran en la base local (nada sale a Expo ni a SMS).
// Comprueba: la tarjeta sale con interruptor, ciudades y topes; apagar una ciudad se guarda y no apaga las
// demás; la consola sin errores y nada crudo en pantalla.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8799 node scripts/recorrido/capturas-agente-oferta.mjs
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada; claves es/en propias */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = process.env.PUERTO_CAMPANA ?? '8799';
const DIR = join(RAIZ, '.recorrido');
const ZONA = 'US-FL-MIAMI';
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
      'cf-connecting-ip': `10.95.0.${++ip % 250}`,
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
  es: { locale: 'es-US', titulo: 'Avisos de oferta' },
  en: { locale: 'en-US', titulo: 'Supply alerts' },
};
const CRUDO = /\b(agente_oferta|config\.ver|config\.editar|zonasApagadas|undefined|null|NaN)\b/;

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

  // Dos conductores de muestra para que el resumen de 7 días tenga números (avisos sembrados, ninguno real).
  const ids = [];
  for (const [i, nombre] of ['Daniel Rivera', 'Laura Gómez'].entries()) {
    const r = await pedir('POST', '/datos/cuentas/registro', {
      nombre,
      correo: `oferta.${i}@captura.test`,
      clave: DATOS.clave,
      rol: 'cliente',
      idioma: 'es',
    });
    ids.push(r.usuario?.id ?? r.id);
  }
  const fila = (op, id, zona, conectado, canal) =>
    sql(
      `INSERT INTO agente_oferta_avisos (operacion_id, conductor_id, zona_id, servicio_id, motivo, km, canal, creado_en, conectado_en, escalado_en, escalado_canal) VALUES ('${op}', '${id}', '${zona}', 'carro', 'sin_conectados', 2.5, 'app', datetime('now','-2 hours'), ${conectado ? "datetime('now','-100 minutes')" : 'NULL'}, ${canal ? "datetime('now','-110 minutes')" : 'NULL'}, ${canal ? `'${canal}'` : 'NULL'})`,
    );
  await fila('op_captura_1', ids[0], ZONA, true, null);
  await fila('op_captura_2', ids[1], ZONA, false, 'sms');
  await fila('op_captura_3', ids[0], ZONA, false, null);
  navegador = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});

  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1700, height: 1400 },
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
    const tarjeta = s.getByTestId('agente-oferta');
    await tarjeta.waitFor({ timeout: 60_000 }).catch(async (e) => {
      await s.screenshot({ path: join(DIR, `agente-oferta-fallo-${idioma}.png`), fullPage: true });
      console.error((await s.evaluate(() => document.body.innerText)).slice(0, 1500));
      throw e;
    });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await s.getByTestId('agente-oferta-general').waitFor({ timeout: 30_000 });
    await tarjeta.scrollIntoViewIfNeeded();
    await espera(800);
    let texto = await tarjeta.innerText();
    if (!texto.includes(T.titulo)) fallos.push(`${idioma}: no sale el título`);
    if (!texto.includes('3')) fallos.push(`${idioma}: el resumen no cuenta los avisos sembrados`);
    const crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en la tarjeta: ${crudo[0]}`);

    const png = join(ORIGINALES_PRIVADAS, `agente-oferta-config-${idioma}.png`);
    await tarjeta.screenshot({ path: png });
    guardar(png, `agente-oferta-config-${idioma}`);

    // Apagar UNA ciudad se guarda y no apaga las demás.
    const miami = s.getByTestId(`agente-oferta-ciudad-${ZONA}`);
    const antes = await miami.isChecked();
    await miami.click();
    await tarjeta.locator('.texto-exito').waitFor({ timeout: 20_000 });
    const estado = await sql("SELECT valor FROM config WHERE clave = 'agente_oferta'");
    if (!estado.results?.[0]) fallos.push(`${idioma}: el cambio no quedó guardado`);
    await miami.click();
    await espera(800);
    if ((await miami.isChecked()) !== antes)
      fallos.push(`${idioma}: la ciudad no volvió a su estado`);

    await ctx.close();
  }
  await sql('DELETE FROM agente_oferta_avisos');
} finally {
  await navegador?.close();
  apagar();
}
if (fallos.length) {
  console.error(fallos.join('\n'));
  process.exit(1);
}
console.log('Agente de oferta probado en el panel; capturas en la carpeta privada');
