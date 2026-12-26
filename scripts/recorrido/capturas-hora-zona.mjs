// C-ZONA-HORA-ESTADO (26 dic 2026) — todos los países. Capturas REALES de la ayuda interna del equipo,
// contra un servidor LOCAL propio con datos neutros. NO toca el sitio de pruebas ni producción. De paso
// corrige de verdad la hora de una ciudad desde la tarjeta y comprueba que no cambió nada más.
//   hora-zona-<tarjeta|corregir>-<es|en>
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio)
// En español, Miami; en inglés, Novi, Michigan.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_HORA_ZONA=8799 node scripts/recorrido/capturas-hora-zona.mjs
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
// Otro puerto que el del recorrido (8790), por si otra sesión lo está usando.
const PUERTO = process.env.PUERTO_HORA_ZONA ?? '8799';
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
      'cf-connecting-ip': `10.86.0.${++ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
const sql = (q) =>
  pedir('POST', '/datos/interno/diagnostico/sql', { sql: q }, undefined, {
    'x-reloj-secreto': DATOS.relojSecreto,
  });
const comprobar = (ok, que) => {
  if (!ok) throw new Error(`NO: ${que}`);
  console.log(`ok: ${que}`);
};

const L = {
  es: {
    locale: 'es-US',
    ciudad: { id: 'US-FL-MIAMI', pais: 'US', nombre: 'Miami', lat: 25.7617, lng: -80.1918 },
    correcta: 'America/New_York',
    corregir: 'Corregir hora o cobertura',
    hora: 'Zona horaria',
    guardar: 'Guardar cambios',
    aviso: /Por su ubicación podría ser/,
    guia: /la hora y la cobertura de una ciudad/,
  },
  en: {
    locale: 'en-US',
    ciudad: { id: 'US-MI-NOVI', pais: 'US', nombre: 'Novi', lat: 42.4806, lng: -83.4755 },
    correcta: 'America/Detroit',
    corregir: 'Fix time zone or coverage',
    hora: 'Time zone',
    guardar: 'Save changes',
    aviso: /Based on its location, it could be/,
    guia: /a city’s time zone and coverage/,
  },
};

let navegador;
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
    nombre: 'Divoox Soporte',
    correo: DATOS.correoEquipo,
    clave: DATOS.clave,
    rol: 'cliente',
    idioma: 'es',
  }).catch(() =>
    pedir('POST', '/datos/cuentas/entrar', { correo: DATOS.correoEquipo, clave: DATOS.clave }),
  );
  await pedir('POST', '/datos/cuentas/hacer-admin', { semilla: DATOS.semilla }, reg.token).catch(
    () => null,
  );
  const token = (
    await pedir('POST', '/datos/cuentas/entrar', { correo: DATOS.correoEquipo, clave: DATOS.clave })
  ).token;
  const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, token)).ruta;
  navegador = await chromium.launch();

  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    // Solo la ciudad de este idioma en la lista (C-CAPTURAS-POR-IDIOMA).
    await sql(`UPDATE zonas SET activa = 0 WHERE id <> '${T.ciudad.id}'`).catch(() => null);
    await sql('DELETE FROM preferencias_internas').catch(() => null);
    const zona = async () =>
      (await pedir('GET', '/datos/admin/zonas', undefined, token)).zonas.find(
        (z) => z.id === T.ciudad.id,
      );
    // Con la hora mal puesta a propósito, para corregirla después desde la tarjeta.
    await pedir(
      'PUT',
      '/datos/admin/zonas',
      { ...T.ciudad, idioma, radioKm: 25, zonaHoraria: 'America/Chicago' },
      token,
    );
    const antes = await zona();

    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1180, height: 2600 },
      deviceScaleFactor: 2,
      locale: T.locale,
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: token, domain: 'localhost', path: '/', httpOnly: true },
    ]);
    const s = await ctx.newPage();
    const privada = async (archivo, pieza) => {
      const png = join(ORIGINALES_PRIVADAS, `${archivo}-${idioma}.png`);
      await pieza.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await espera(500);
      await pieza.screenshot({ path: png });
      const webp = join(CAPTURAS_PRIVADAS, `${archivo}-${idioma}.webp`);
      execFileSync('cwebp', ['-quiet', '-q', '82', '-resize', '1200', '0', png, '-o', webp]);
      console.log(`captura: ${archivo}-${idioma}`);
    };

    await s.goto(`/panel/${ruta}/zones`);
    const caja = s.getByTestId(`zona-hora-${T.ciudad.id}`);
    await caja.waitFor({ timeout: 60_000 });
    comprobar(T.aviso.test(await caja.innerText()), `${idioma}: avisa que la hora no cuadra`);
    await caja.getByRole('button', { name: T.corregir }).click();
    await caja.getByLabel(T.hora, { exact: true }).fill(T.correcta);
    await privada('hora-zona-corregir', caja);
    await caja.getByRole('button', { name: T.guardar }).click();
    await caja.getByRole('button', { name: T.corregir }).waitFor();
    await caja.getByText(T.correcta).waitFor();
    const despues = await zona();
    comprobar(
      JSON.stringify(despues) === JSON.stringify({ ...antes, zonaHoraria: T.correcta }),
      `${idioma}: corregir la hora de ${T.ciudad.id} no cambió nada más`,
    );
    await privada('hora-zona-tarjeta', caja);
    await caja.locator('[data-ayuda="city-time-zone"]').click();
    await s.getByRole('dialog').getByRole('heading', { name: T.guia }).waitFor();
    comprobar(true, `${idioma}: el «?» de la hora abre su guía`);
    await s.keyboard.press('Escape');
    await s.setViewportSize({ width: 375, height: 812 });
    await caja.getByRole('button', { name: T.corregir }).click();
    await espera(600);
    const ancho = await s.evaluate('document.documentElement.scrollWidth');
    comprobar(ancho <= 375, `${idioma}: el formulario cabe a 375 px (${ancho})`);
    await ctx.close();
  }
} finally {
  await navegador?.close();
  apagar();
}
console.log('capturas de la hora y la cobertura en la carpeta privada');
