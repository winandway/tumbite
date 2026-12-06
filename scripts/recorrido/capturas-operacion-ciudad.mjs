// Capturas REALES de «Operación de ciudad» (C-OPERACION-CIUDAD) para la AYUDA INTERNA del panel —
// todos los países. Arma un servidor LOCAL propio (carpeta .recorrido, solo servidor + el panel ya
// compilado), lo enciende, toma las capturas y lo apaga. NO toca el sitio de pruebas ni producción.
// La pantalla es la real; sus datos son los de EJEMPLO del candado visual (operacionCiudadEjemplo.ts:
// «Zona Norte», nombres «Soporte …», teléfonos enmascarados; ninguna persona real).
//   operacion-ciudad-resumen-<es|en> → los números grandes de la ciudad
//   operacion-ciudad-avisos-<es|en>  → quién no recibe avisos y cómo se arregla
//   operacion-ciudad-lista-<es|en>   → cada conductor con Llamar y WhatsApp
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio)
// Antes: npm run build -w @tumbite/panel
// Uso: node scripts/recorrido/capturas-operacion-ciudad.mjs
/* global window */
/* eslint-disable security/detect-non-literal-fs-filename -- guion local: carpetas fijas del repositorio y de la carpeta privada; `window` corre dentro del navegador */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';
import {
  operacionEjemplo,
  zonasEjemplo,
} from '../../apps/panel/src/panel/operacionCiudadEjemplo.ts';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = '8794';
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
      'cf-connecting-ip': `10.85.0.${++ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}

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
  });
  await pedir('POST', '/datos/cuentas/hacer-admin', { semilla: DATOS.semilla }, reg.token);
  const dueno = (
    await pedir('POST', '/datos/cuentas/entrar', { correo: DATOS.correoEquipo, clave: DATOS.clave })
  ).token;
  const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, dueno)).ruta;
  // El mapa de Google solo abre en los dominios de Divoox: con CAPTURA_HOST (p. ej. el sitio de
  // pruebas) el navegador llama a este servidor local con ese nombre y el mapa sale en la foto.
  const host = process.env.CAPTURA_HOST;
  navegador = await chromium.launch(
    host ? { args: [`--host-resolver-rules=MAP ${host}:80 127.0.0.1:${PUERTO}`] } : {},
  );

  for (const idioma of ['es', 'en']) {
    const ctx = await navegador.newContext({
      baseURL: host ? `http://${host}` : URL,
      viewport: { width: 1180, height: 860 },
      deviceScaleFactor: 1,
      locale: idioma === 'en' ? 'en-US' : 'es-US',
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    await ctx.addCookies([
      {
        name: 'tumbite_sesion',
        value: dueno,
        domain: host ?? 'localhost',
        path: '/',
        httpOnly: true,
      },
    ]);
    const s = await ctx.newPage();
    await s.route('**/datos/admin/operacion-ciudad*', (r) =>
      r.fulfill({
        contentType: 'application/json',
        body: JSON.stringify(
          r.request().url().includes('zona=') ? operacionEjemplo(idioma) : zonasEjemplo(idioma),
        ),
      }),
    );
    const privada = async (nombre) => {
      const png = join(ORIGINALES_PRIVADAS, `operacion-ciudad-${nombre}-${idioma}.png`);
      await s.screenshot({ path: png });
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        '82',
        png,
        '-o',
        join(CAPTURAS_PRIVADAS, `operacion-ciudad-${nombre}-${idioma}.webp`),
      ]);
      console.log(`operacion-ciudad-${nombre}-${idioma}`);
    };
    await s.goto(`/panel/${ruta}/city-operations`);
    await s.getByTestId('sin-avisos').waitFor({ timeout: 60_000 });
    await espera(1200);
    await privada('resumen');
    await s.getByTestId('sin-avisos').evaluate((el) => {
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 90);
    });
    await espera(600);
    await privada('avisos');
    await s
      .locator('.pd-tabla')
      .first()
      .evaluate((el) => {
        window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 120);
      });
    await espera(600);
    await privada('lista');
    await ctx.close();
  }
} finally {
  await navegador?.close();
  apagar();
}
console.log('capturas de Operación de ciudad listas en la carpeta privada de la ayuda interna');
