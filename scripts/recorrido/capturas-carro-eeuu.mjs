// C-CARRO-EEUU y C-ZONA-IDIOMA (26 dic 2026) — Estados Unidos y todos los países. Capturas REALES de la
// ayuda interna del equipo, contra un servidor LOCAL propio con datos neutros. NO toca el sitio de
// pruebas ni producción, y nunca confirma la apertura de la compuerta: abre la pregunta y cancela.
//   carro-eeuu-<compuerta|confirmar|formulario|tarifa|tarifa-actual>-<es|en> → «Países y servicios»
//   idioma-zona-casilla-<es|en> → la casilla «Idioma de la ciudad» en Zonas
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio)
// En español, Miami (Carro es de Estados Unidos) y El Vigía (idioma); en inglés, Novi, Michigan.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CARRO_EEUU=8798 node scripts/recorrido/capturas-carro-eeuu.mjs
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
// Otro puerto que el del recorrido (8790), por si otra sesión lo está usando.
const PUERTO = process.env.PUERTO_CARRO_EEUU ?? '8798';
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

const NOVI = {
  id: 'US-MI-NOVI',
  nombre: 'Novi',
  pais: 'US',
  lat: 42.4806,
  lng: -83.4755,
  radioKm: 15,
  region: 'MI',
  municipio: 'Oakland County',
};
const EL_VIGIA = {
  id: 'VE-MER-ELVIGIA',
  nombre: 'El Vigía',
  pais: 'VE',
  lat: 8.6159,
  lng: -71.6442,
  radioKm: 10,
  region: 'MER',
  municipio: 'El Vigía',
};
const L = {
  es: {
    locale: 'es-US',
    zonas: [EL_VIGIA],
    // Miami viene en la base local de fábrica (schema.sql).
    ciudad: 'US-FL-MIAMI',
    nombreCiudad: 'Miami',
    abrirPais: 'Abrir en producción',
    cancelar: 'Cancelar',
    codigo: 'Código de la ciudad',
    nombre: 'Nombre de la ciudad',
    moneda: 'Moneda de los viajes (opcional)',
    traer: 'Usar los datos de esta zona',
    tarifa: 'Tarifa que se va a cobrar (tarifa de mercado del país)',
    actual: 'Tarifa que ya tiene esta ciudad',
    otra: 'Escribir otra tarifa',
    guia: 'Zonas: el idioma de cada ciudad',
  },
  en: {
    locale: 'en-US',
    zonas: [NOVI],
    ciudad: 'US-MI-NOVI',
    nombreCiudad: 'Novi',
    abrirPais: 'Open in production',
    cancelar: 'Cancel',
    codigo: 'City code',
    nombre: 'City name',
    moneda: 'Ride currency (optional)',
    traer: 'Use this zone’s details',
    tarifa: 'Pricing that will be charged (the country’s market pricing)',
    actual: 'Pricing this city already has',
    otra: 'Enter new pricing',
    guia: 'Zones: each city’s language',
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
    // Solo las ciudades de este idioma en la lista (C-CAPTURAS-POR-IDIOMA).
    await sql("DELETE FROM zonas WHERE id LIKE 'VE-%' OR id LIKE 'US-MI-%'").catch(() => null);
    await sql('DELETE FROM preferencias_internas').catch(() => null);
    for (const z of T.zonas)
      await pedir('PUT', '/datos/admin/zonas', { ...z, activa: false, idioma }, token);

    const ctx = await navegador.newContext({
      baseURL: URL,
      // Ventana alta: la barra fija de arriba no tapa los recortes.
      viewport: { width: 1180, height: 2600 },
      deviceScaleFactor: 2,
      locale: T.locale,
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: token, domain: 'localhost', path: '/', httpOnly: true },
    ]);
    const s = await ctx.newPage();
    const privada = async (archivo, foto) => {
      const png = join(ORIGINALES_PRIVADAS, `${archivo}-${idioma}.png`);
      await foto(png);
      const webp = join(CAPTURAS_PRIVADAS, `${archivo}-${idioma}.webp`);
      execFileSync('cwebp', ['-quiet', '-q', '82', '-resize', '1200', '0', png, '-o', webp]);
      console.log(`captura: ${archivo}-${idioma}`);
    };
    /** Recorta desde el borde de arriba de una pieza hasta el de abajo de otra. */
    const tramo = async (desde, hasta) => {
      await desde.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await espera(500);
      const a = await desde.boundingBox();
      const b = await hasta.boundingBox();
      if (!a || !b) throw new Error('el recorte no está en pantalla');
      const x = Math.min(a.x, b.x) - 16;
      return {
        x,
        y: a.y - 16,
        width: Math.max(a.x + a.width, b.x + b.width) + 16 - x,
        height: b.y + b.height - a.y + 32,
      };
    };

    // 1. Países y servicios: la compuerta de Carro en Estados Unidos, cerrada, y su pregunta.
    await s.goto(`/panel/${ruta}/moto`);
    const fila = s.getByTestId('pais-US-carro');
    await fila.waitFor({ timeout: 60_000 });
    comprobar(
      /Cerrado|Closed/.test(await fila.innerText()),
      `${idioma}: Carro en Estados Unidos nace cerrado`,
    );
    await espera(800);
    await privada('carro-eeuu-compuerta', (path) => fila.screenshot({ path }));
    await fila.getByRole('button', { name: T.abrirPais }).click();
    await fila.getByRole('group').waitFor();
    await espera(400);
    await privada('carro-eeuu-confirmar', (path) => fila.screenshot({ path }));
    await fila.getByRole('button', { name: T.cancelar }).click();

    // 2. Abrir un servicio en una ciudad que ya existe, con los datos de su zona.
    const form = s.locator('[data-testid="super-moto"] form').first();
    await form.locator('select').selectOption('carro');
    await form.getByLabel(T.codigo).fill(T.ciudad);
    await form.getByRole('button', { name: T.traer }).click();
    await form.getByRole('status').waitFor();
    comprobar(
      (await form.getByLabel(T.nombre, { exact: true }).inputValue()) === T.nombreCiudad,
      `${idioma}: el botón trae los datos de ${T.ciudad}`,
    );
    const recorte = await tramo(form.getByLabel(T.codigo), form.getByLabel(T.moneda));
    // Un poco más arriba: el rótulo de la casilla del código.
    recorte.y -= 10;
    recorte.height += 10;
    await privada('carro-eeuu-formulario', (path) => s.screenshot({ path, clip: recorte }));
    const tarifa = form.locator(`[aria-label="${T.tarifa}"]`);
    await tarifa.waitFor();
    comprobar(/9[.,]00/.test(await tarifa.innerText()), `${idioma}: tarifa de Estados Unidos`);
    await privada('carro-eeuu-tarifa', (path) => tarifa.screenshot({ path }));
    // La misma ciudad con su propia tarifa: se enseña y no se pide de nuevo.
    await pedir(
      'POST',
      '/datos/admin/viajes/tarifas',
      {
        servicio: 'carro',
        zona: T.ciudad,
        tarifa: { base: 350, porKm: 90, porMinuto: 30, minimo: 1000 },
        motivo: 'Ejemplo de la ayuda interna',
      },
      token,
    );
    await form.getByLabel(T.codigo).fill('');
    await form.getByLabel(T.codigo).fill(T.ciudad);
    const actual = form.getByRole('group', { name: T.actual });
    await actual.waitFor();
    comprobar(/10[.,]00/.test(await actual.innerText()), `${idioma}: enseña la que ya tiene`);
    const clipActual = await tramo(actual, form.getByRole('button', { name: T.otra }));
    await privada('carro-eeuu-tarifa-actual', (path) => s.screenshot({ path, clip: clipActual }));
    // Se dejan vacías las casillas para no guardar un borrador de ejemplo.
    await form.getByLabel(T.codigo).fill('');

    // 3. Zonas: la casilla «Idioma de la ciudad» en la tarjeta de la ciudad.
    await s.goto(`/panel/${ruta}/zones`);
    const casilla = s.getByTestId(`zona-idioma-${T.zonas[0].id}`);
    await casilla.waitFor({ timeout: 60_000 });
    comprobar((await casilla.inputValue()) === idioma, `${idioma}: la casilla dice su idioma`);
    await espera(1200);
    const tarjeta = casilla.locator('xpath=ancestor::li[1]');
    const caja = await tramo(tarjeta.locator(':scope > *').first(), casilla.locator('xpath=..'));
    await privada('idioma-zona-casilla', (path) => s.screenshot({ path, clip: caja }));
    // El «?» abre la guía de esta parte, y a 375 px nada se sale de la pantalla.
    await casilla.locator('xpath=..').locator('[data-ayuda="city-language"]').click();
    await s.getByRole('dialog').getByRole('heading', { name: T.guia }).waitFor();
    comprobar(true, `${idioma}: el «?» de la casilla abre su guía`);
    await s.keyboard.press('Escape');
    await s.setViewportSize({ width: 375, height: 812 });
    for (const seccion of ['zones', 'moto']) {
      await s.goto(`/panel/${ruta}/${seccion}`);
      await s
        .getByTestId(seccion === 'moto' ? 'pais-US-carro' : `zona-idioma-${T.zonas[0].id}`)
        .waitFor({ timeout: 60_000 });
      await espera(600);
      const ancho = await s.evaluate('document.documentElement.scrollWidth');
      comprobar(ancho <= 375, `${idioma}: ${seccion} cabe a 375 px (${ancho})`);
    }
    await ctx.close();
  }
} finally {
  await navegador?.close();
  apagar();
}
console.log('capturas de Carro en Estados Unidos y del idioma de la ciudad en la carpeta privada');
