// Capturas REALES de «Comisiones por ciudad» (C-COMISIONES-POR-CIUDAD) para la AYUDA INTERNA del
// panel — todos los países. Arma un servidor LOCAL propio (carpeta .recorrido), lo enciende, escribe
// reglas de EJEMPLO por las rutas de siempre, guarda un porcentaje desde la pantalla, toma las
// capturas y lo apaga. NO toca el sitio de pruebas ni producción. Las ciudades son de ejemplo
// («Zona Norte», «Zona Sur»). Además deja en la carpeta privada la vista a 375 px de cada idioma.
//   comisiones-ciudad-<ciudad|general|entrada>-<es|en>
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio)
// Antes: npm run build -w @tumbite/panel
// Uso: node scripts/recorrido/capturas-comisiones-ciudad.mjs
/* eslint-disable security/detect-non-literal-fs-filename -- guion local: carpetas fijas del repositorio y de la carpeta privada */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = '8797';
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
  const NOTA = 'Revisión legal de ejemplo para las capturas';
  const regla = (servicio, tipoCuenta, ciudad, pb, prioridad) =>
    pedir(
      'POST',
      '/datos/admin/finanzas/politicas',
      {
        nombre: 'Comisión de ejemplo',
        servicio,
        tipoCuenta,
        pais: 'VE',
        ciudad,
        modalidad: 'prepago',
        moneda: 'USD',
        regla: { tipo: 'porcentaje', pb },
        prioridad,
        motivo: 'Ejemplo para las capturas',
        revisionLegalAprobada: true,
        revisionLegalNota: NOTA,
      },
      dueno,
    );
  await regla('ride', 'conductor', null, 1500, 1);
  await regla('car', 'conductor', null, 1500, 1);
  await regla('food', 'restaurante', null, 1500, 90);
  await regla('ride', 'conductor', 'VE-EJE-NORTE', 1000, 1);

  const zonasDe = (idioma) => ({
    zonas: [
      ['VE-EJE-NORTE', idioma === 'en' ? 'North Zone' : 'Zona Norte', true],
      ['VE-EJE-SUR', idioma === 'en' ? 'South Zone' : 'Zona Sur', false],
    ].map(([id, nombre, activa]) => ({ id, nombre, activa, pais: 'VE', moneda: 'USD' })),
  });
  navegador = await chromium.launch();

  for (const idioma of ['es', 'en']) {
    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1180, height: 860 },
      deviceScaleFactor: 1,
      locale: idioma === 'en' ? 'en-US' : 'es-US',
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: dueno, domain: 'localhost', path: '/', httpOnly: true },
    ]);
    const s = await ctx.newPage();
    await s.route('**/datos/admin/zonas', (r) =>
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(zonasDe(idioma)) }),
    );
    const foto = async (donde, nombre) => {
      const png = join(ORIGINALES_PRIVADAS, `comisiones-ciudad-${nombre}-${idioma}.png`);
      await donde.screenshot({ path: png });
      const webp = join(CAPTURAS_PRIVADAS, `comisiones-ciudad-${nombre}-${idioma}.webp`);
      execFileSync('cwebp', ['-quiet', '-q', '82', png, '-o', webp]);
      console.log(`comisiones-ciudad-${nombre}-${idioma}`);
    };
    await s.goto(`/panel/${ruta}/configuration`);
    await s.locator('#comisiones-titulo').waitFor({ timeout: 60_000 });
    await espera(1200);
    await foto(s, 'entrada');
    await s.goto(`/panel/${ruta}/configuration/commissions`);
    // Ventana alta: la barra fija de arriba no tapa la foto de cada bloque.
    await s.setViewportSize({ width: 1180, height: 2000 });
    await s.locator('#com-ciudad').selectOption('VE-EJE-NORTE');
    await s.getByTestId('com-c-comercios').waitFor();
    await espera(800);
    await foto(s.locator('section[aria-labelledby="comisiones-ciudad-titulo"]'), 'ciudad');
    await foto(s.locator('section[aria-labelledby="comisiones-general-titulo"]'), 'general');
    await s.setViewportSize({ width: 375, height: 812 });
    await espera(800);
    const ancho = await s.evaluate('document.documentElement.scrollWidth');
    console.log(`375 px (${idioma}): ancho de la página ${ancho}`);
    await s.screenshot({
      path: join(ORIGINALES_PRIVADAS, `comisiones-ciudad-375-${idioma}.png`),
      fullPage: true,
    });
    await ctx.close();
  }
} finally {
  await navegador?.close();
  apagar();
}
console.log('capturas de Comisiones por ciudad listas en la carpeta privada de la ayuda interna');
