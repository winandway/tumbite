// C-PROMOCIONES-PANEL y C-REFERIDOS-CLIENTES-CONDUCTOR (8 dic 2026, orden de Richard) — todos los países.
// Capturas REALES contra un servidor LOCAL propio (nunca el sitio de pruebas ni producción):
//   promociones-bienvenida-<es|en> → Dinero → Regalos: el fin del regalo de bienvenida por tipo de cuenta
//   promociones-clientes-<es|en>   → el programa «Clientes de conductores» de la ciudad
//     → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas: el superadmin no va a Docs)
//   invita-clientes-<es|en>        → «Invita a tus clientes» en Divoox Driver (celular de 375 px a 2x)
//     → apps/panel/public/docs/ (pública: la guía de Docs para conductores) y docs/capturas/funciones/
// C-CAPTURAS-POR-IDIOMA: en español, una ciudad de Venezuela; en inglés, una de Estados Unidos. Los
// nombres y los códigos son de ejemplo (C-DOCS-SIN-DATOS-REALES).
// Antes: npm run build -w @tumbite/panel && URL_API=http://localhost:8797 npm run build:repartidor-web
// Uso: PUERTO_PROMOS=8797 node scripts/recorrido/capturas-promociones.mjs
/* global document -- los evaluate() corren dentro del navegador */
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada; idiomas es/en */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

// C-AVISO-IA: la misma versión que manda la app (packages/compartido/src/avisoIaVersion.ts).
const VERSION_AVISO_IA = /VERSION_AVISO_IA = '([^']+)'/.exec(
  readFileSync(
    join(import.meta.dirname, '..', '..', 'packages/compartido/src/avisoIaVersion.ts'),
    'utf8',
  ),
)?.[1];

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = process.env.PUERTO_PROMOS ?? '8797';
const DIR = join(RAIZ, '.recorrido');
execSync('node scripts/recorrido/preparar.mjs', {
  cwd: RAIZ,
  stdio: 'inherit',
  env: { ...process.env, SIN_COMPILAR: '1', PUERTO_RECORRIDO: PUERTO },
});
const DATOS = JSON.parse(readFileSync(join(DIR, 'datos.json'), 'utf8'));
const URL = DATOS.url;
const PUBLICAS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
const ORIGINALES_PUBLICAS = join(RAIZ, 'docs', 'capturas', 'funciones');
for (const d of [ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS, PUBLICAS, ORIGINALES_PUBLICAS])
  mkdirSync(d, { recursive: true });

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
      'cf-connecting-ip': `10.87.0.${++ip % 250}`,
      ...(metodo !== 'GET' ? { 'idempotency-key': crypto.randomUUID() } : {}),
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

const aWebp = (png, webp, ancho) =>
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '82',
    ...(ancho ? ['-resize', String(ancho), '0'] : []),
    png,
    '-o',
    webp,
  ]);

// La ciudad de cada idioma: El Vigía (Venezuela) en español; Novi (Michigan) en inglés.
const CIUDAD = {
  es: {
    id: 'VE-MER-ELVIGIA',
    nombre: 'El Vigía',
    pais: 'VE',
    tz: 'America/Caracas',
    lat: 8.6219,
    lng: -71.6506,
  },
  en: {
    id: 'US-MI-NOVI',
    nombre: 'Novi',
    pais: 'US',
    tz: 'America/Detroit',
    lat: 42.4806,
    lng: -83.4755,
  },
};

// Lo que ve el conductor (respuesta fija y neutra: no hay viajes reales en el servidor local).
const misClientes = (idioma) => ({
  codigo: 'EJEMPLO01',
  enlace: 'https://divoox.com/join/EJEMPLO01?para=cliente',
  activo: true,
  porcentaje: 50,
  minimo: 50,
  moneda: 'USD',
  clientes: idioma === 'es' ? 7 : 5,
  clientesConViajes: idioma === 'es' ? 4 : 3,
  viajes: idioma === 'es' ? 23 : 14,
  ganado: idioma === 'es' ? 100 : 50,
  porAcreditar: idioma === 'es' ? 27 : 31,
  esteMes: idioma === 'es' ? 64 : 42,
});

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
  const token = (
    await pedir('POST', '/datos/cuentas/entrar', { correo: DATOS.correoEquipo, clave: DATOS.clave })
  ).token;
  const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, token)).ruta;
  for (const c of Object.values(CIUDAD))
    await sql(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES ('${c.id}', '${c.nombre}', '${c.pais}', 'USD', '${c.tz}', ${c.lat}, ${c.lng}, 25, 0)`,
    );
  navegador = await chromium.launch();

  for (const idioma of ['es', 'en']) {
    const c = CIUDAD[idioma];
    // Solo la ciudad de este idioma queda abierta (la otra y la de fábrica, cerradas).
    await sql(`UPDATE zonas SET activa = CASE WHEN id = '${c.id}' THEN 1 ELSE 0 END`);
    await sql('DELETE FROM programa_clientes_conductor');
    await sql('DELETE FROM intentos_limite').catch(() => null);
    // El corte del regalo de clientes en una fecha y el de conductores ya apagado.
    await pedir(
      'PUT',
      '/datos/admin/regalos-divoox/promociones/corte/clientes',
      { fin: '2026-12-12 04:00:00', gracia: '2026-12-19 04:00:00' },
      token,
    );
    await pedir(
      'PUT',
      '/datos/admin/regalos-divoox/promociones/corte/conductores',
      { fin: null, ahora: true },
      token,
    );
    await pedir(
      'PUT',
      `/datos/admin/clientes-conductor/${c.id}`,
      { activo: true, porcentaje: 50, meses: 6, topeMes: null, minimo: 50, presupuesto: 10000 },
      token,
    );

    // ── Panel (escritorio): Dinero → Regalos ──
    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1180, height: 900 },
      locale: idioma === 'en' ? 'en-US' : 'es-US',
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: token, domain: 'localhost', path: '/', httpOnly: true },
    ]);
    const s = await ctx.newPage();
    await s.goto(`/panel/${ruta}/gift-codes`);
    await s.getByTestId('bienvenida-clientes').waitFor({ timeout: 60_000 });
    await s.evaluate(() => document.fonts.ready);
    const privada = async (nombre, localizador) => {
      await localizador.scrollIntoViewIfNeeded();
      await espera(500);
      const png = join(ORIGINALES_PRIVADAS, `promociones-${nombre}-${idioma}.png`);
      await localizador.screenshot({ path: png });
      aWebp(png, join(CAPTURAS_PRIVADAS, `promociones-${nombre}-${idioma}.webp`));
      console.log(`captura: promociones-${nombre}-${idioma}`);
    };
    await privada('bienvenida', s.getByTestId('bienvenida-conductores'));
    await privada('clientes', s.getByTestId(`clientes-${c.id}`));
    // A 375 px nada se sale de la pantalla (se comprueba aquí, no se publica la foto).
    await s.setViewportSize({ width: 375, height: 812 });
    await espera(600);
    const ancho = await s.evaluate(() => document.documentElement.scrollWidth);
    if (ancho > 380) throw new Error(`${idioma}: el panel se sale a 375 px (${ancho})`);
    await ctx.close();

    // ── Driver (celular): Cuenta → Invita a tus clientes ──
    const cond = await pedir('POST', '/datos/cuentas/registro', {
      nombre: idioma === 'en' ? 'Alex Example' : 'Carlos Ejemplo',
      correo: `captura.invita.${idioma}.${Date.now().toString(36)}@recorrido.test`,
      clave: DATOS.clave,
      rol: 'repartidor',
      idioma,
    });
    await pedir('PUT', '/datos/conductor/ciudad', { zonaId: c.id }, cond.token).catch(() => null);
    // Ya eligió dónde vive (si no, «¿Dónde vives?» tapa todo).
    const lugar =
      idioma === 'es'
        ? {
            pais: 'VE',
            estado: 'L',
            municipio: 'Alberto Adriani',
            ciudad: 'El Vigía',
            lugarId: 'gn:3830307',
          }
        : {
            pais: 'US',
            estado: 'MI',
            municipio: 'Oakland County',
            ciudad: 'Novi',
            lugarId: 'gn:5004005',
          };
    await pedir(
      'PUT',
      '/datos/cuentas/lugar',
      { lugar: { ...lugar, lat: c.lat, lng: c.lng } },
      cond.token,
    );
    await pedir(
      'POST',
      '/datos/conductor/aviso-ia',
      // La versión vigente del aviso: sin ella Driver lo vuelve a mostrar y tapa la cuenta.
      { acepto: true, plataforma: 'web', desde: 'aviso', aviso: VERSION_AVISO_IA },
      cond.token,
    ).catch(() => null);
    const cel = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 375, height: 812 },
      deviceScaleFactor: 2,
      locale: idioma === 'en' ? 'en-US' : 'es-US',
    });
    const p = await cel.newPage();
    await p.addInitScript(
      ([i, t, id]) => {
        localStorage.setItem('tumbite.idioma', i);
        localStorage.setItem('tumbite.sesion', t);
        localStorage.setItem(`divoox.permisos.${id}`, '1');
      },
      [idioma, cond.token, cond.usuario.id],
    );
    await p.route('**/datos/repartidor/clientes', (x) => x.fulfill({ json: misClientes(idioma) }));
    await p.goto('/driver/');
    const ahoraNo = p.getByText(idioma === 'en' ? 'Not now' : 'Ahora no', { exact: true });
    if (await ahoraNo.isVisible({ timeout: 8_000 }).catch(() => false)) await ahoraNo.click();
    const pestana = p.getByTestId('pestana-cuenta');
    await pestana.waitFor({ timeout: 60_000 });
    await espera(1500);
    await pestana.evaluate((el) => el.click());
    // Una hoja de bienvenida puede tapar la lista: el toque va directo al botón.
    const fila = p.getByTestId('cuenta-invita-clientes');
    await fila.waitFor({ timeout: 30_000 });
    await fila.evaluate((el) => el.click());
    await p
      .getByTestId('invita-clientes-cifras')
      .waitFor({ timeout: 30_000 })
      .catch(async (e) => {
        await p.screenshot({ path: join(ORIGINALES_PUBLICAS, `fallo-invita-${idioma}.png`) });
        throw e;
      });
    await p.evaluate(() => document.fonts.ready);
    await espera(800);
    const png = join(ORIGINALES_PUBLICAS, `invita-clientes-${idioma}.png`);
    await p.screenshot({ path: png });
    aWebp(png, join(PUBLICAS, `invita-clientes-${idioma}.webp`), 540);
    // La parte de abajo: lo ganado y cómo cuenta.
    await p.evaluate(() => {
      const el = document.querySelector('[data-testid="invita-clientes-cifras"]');
      el?.scrollIntoView({ block: 'start' });
    });
    await espera(600);
    const png2 = join(ORIGINALES_PUBLICAS, `invita-clientes-ganado-${idioma}.png`);
    await p.screenshot({ path: png2 });
    aWebp(png2, join(PUBLICAS, `invita-clientes-ganado-${idioma}.webp`), 540);
    console.log(`captura: invita-clientes-${idioma} e invita-clientes-ganado-${idioma}`);
    await cel.close();
  }
} finally {
  await navegador?.close();
  apagar();
}
