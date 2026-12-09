/* global document, window */
// C-TABULADOR-SECTORES (8 dic 2026, orden de Richard) — Venezuela (Ciudad Guayana). Contra un servidor
// LOCAL propio (nunca el sitio de pruebas ni producción), PRUEBA «Tarifas por país o ciudad» de
// Configuración con el tabulador real del equipo (la semilla del arranque) y toma las capturas de la
// ayuda interna:
//   tabulador-sectores-tabla-<es|en>     → la tabla de sectores con zona, moto, carro y estado
//   tabulador-sectores-importar-<es|en>  → «Importar»: lo que cambia antes de guardar
//   tabulador-sectores-calibrar-<es|en>  → la tarifa por km de ahora y la calibrada
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// Comprueba: la semilla cargó los 33 sectores, Core 8 cobra 5,00 en moto, la consola sin errores y nada crudo.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8799 node scripts/recorrido/capturas-tabulador-sectores.mjs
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

let servidor = null;
const encender = () => {
  servidor = spawn(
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
};
const apagar = () => {
  try {
    if (servidor) process.kill(-servidor.pid);
  } catch {
    /* ya estaba apagado */
  }
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function esperarServidor() {
  for (let i = 0; ; i++) {
    const ok = await fetch(`${URL}/datos/salud`)
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) return;
    if (i > 90) throw new Error('el servidor local no encendió');
    await espera(2000);
  }
}

/** Un recorte de la ventana (coordenadas de la pantalla) pasado a la página entera. */
async function clipDePagina(s, x, y, width, height) {
  const arriba = await s.evaluate(() => window.scrollY);
  return { x, y: y + arriba, width, height };
}

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.92.0.${++ip % 250}`,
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
    titulo: 'Tarifas por país o ciudad',
    pegar: 'Tabulador',
    ver: 'Ver qué cambia',
    cambia: 'Cambia',
    calibrada: 'Calibrada',
    importar: 'Importar desde texto o CSV',
    guardarUno: 'Guardar 1 sector',
    calibrar: 'Tarifa por km para lo que no está en la tabla',
  },
  en: {
    locale: 'en-US',
    titulo: 'Fares by country or city',
    pegar: 'Fare table',
    ver: 'See what changes',
    cambia: 'Changes',
    calibrada: 'Calibrated',
    importar: 'Import from text or CSV',
    guardarUno: 'Save 1 area',
    calibrar: 'Distance fare for anything not in the table',
  },
};
// Lo que se pega en «Importar»: Core 8 sube 20 centavos en moto y un sector se queda igual.
const PEGAR = 'sector;zona;moto;carro\nCore 8;3;5,20;7,50\nVilla Asia;1;1,40;2,50';
const CRUDO = /\b(viajes\.ver|viajes\.aprobar_tabulador|rutas_precio_zona|tabulador_ciudades)\b/;

let navegador;
const fallos = [];
try {
  encender();
  await esperarServidor();
  // La ciudad del tabulador. La semilla corre en el arranque, así que se apaga y se vuelve a encender
  // con la huella del esquema borrada (corre la migración completa y, con ella, la semilla).
  await sql(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES ('VE-BOL-GUAYANA', 'Puerto Ordaz y San Félix', 'VE', 'USD', 'America/Caracas', 8.296, -62.711, 30, 1),
            ('VE-BOL-UPATA', 'Upata', 'VE', 'USD', 'America/Caracas', 8.0093, -62.4016, 15, 1)`,
  );
  // Las tarifas por km que tiene hoy la ciudad (la semilla las calibra con el tabulador).
  for (const [id, servicio, base, porKm, porMinuto, minimo] of [
    ['tab-t-moto', 'moto', 50, 22, 3, 100],
    ['tab-t-carro', 'carro', 150, 45, 6, 250],
  ])
    await sql(
      `INSERT OR IGNORE INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo, espera_gratis_s,
        por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento, tope_dinamico_pb, redondeo, activa)
       VALUES ('${id}', '${servicio}', 'VE-BOL-GUAYANA', 'USD', ${base}, ${porKm}, ${porMinuto}, ${minimo}, 180, 5, 120, 100, 100, 10000, 1, 1)`,
    );
  await sql("DELETE FROM config WHERE clave = 'esquema_huella'");
  apagar();
  await espera(3000);
  encender();
  await esperarServidor();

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

  const vista = await pedir(
    'GET',
    '/datos/admin/tabulador/sectores?zona=VE-BOL-GUAYANA',
    undefined,
    token,
  );
  if (vista.sectores?.length !== 33)
    fallos.push(`la semilla dejó ${vista.sectores?.length ?? 0} sectores, no 33`);
  const core8 = vista.sectores?.find((s) => s.nombre === 'Core 8');
  if (core8?.moto?.precio !== 500) fallos.push(`Core 8 en moto: ${core8?.moto?.precio}, no 500`);
  if (!vista.exacto) fallos.push('Guayana no quedó con el precio exacto encendido');

  navegador = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});
  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1600, height: 1100 },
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
    const seccion = s.getByTestId('tarifas-ciudad');
    await seccion
      .getByTestId('sector-Core 8')
      .waitFor({ timeout: 60_000 })
      .catch(async (e) => {
        await s.screenshot({ path: join(DIR, `tabulador-fallo-${idioma}.png`), fullPage: true });
        console.error(`URL: ${s.url()}`);
        console.error((await s.evaluate(() => document.body.innerText)).slice(0, 1500));
        throw e;
      });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    // Un primer toque quita el aviso «el navegador pide un primer toque» (C-ALARMA-INSISTENTE).
    await s.mouse.click(2, 2);
    await seccion.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await espera(500);
    let texto = await seccion.innerText();
    if (!texto.includes(T.titulo)) fallos.push(`${idioma}: no sale «${T.titulo}»`);
    let crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en pantalla: ${crudo[0]}`);

    // 1) La tabla: el título, la casilla del precio exacto y los primeros sectores (lo que cabe en
    // la ventana, desde el borde de arriba de la sección).
    let png = join(ORIGINALES_PRIVADAS, `tabulador-sectores-tabla-${idioma}.png`);
    const caja = await seccion.boundingBox();
    await s.screenshot({
      path: png,
      clip: {
        x: caja.x,
        y: Math.max(0, caja.y),
        width: caja.width,
        height: 1100 - Math.max(0, caja.y),
      },
    });
    guardar(png, `tabulador-sectores-tabla-${idioma}`);

    // 2) Importar: lo que cambia antes de guardar (no se guarda nada).
    await seccion.getByRole('textbox', { name: T.pegar, exact: true }).fill(PEGAR);
    await seccion.getByRole('button', { name: T.ver }).click();
    const previa = seccion.getByRole('table', { name: /importar|import/i });
    await previa.waitFor({ timeout: 20_000 });
    await espera(300);
    if (!(await previa.innerText()).includes(T.cambia))
      fallos.push(`${idioma}: la vista previa no dice «${T.cambia}»`);
    // Del título «Importar» hasta el botón «Guardar»: lo pegado y lo que cambia.
    const desde = await seccion.getByRole('heading', { name: T.importar }).boundingBox();
    const hasta = await seccion.getByRole('button', { name: T.guardarUno }).boundingBox();
    png = join(ORIGINALES_PRIVADAS, `tabulador-sectores-importar-${idioma}.png`);
    await s.screenshot({
      path: png,
      fullPage: true,
      clip: await clipDePagina(
        s,
        caja.x,
        desde.y,
        caja.width,
        hasta.y + hasta.height + 16 - desde.y,
      ),
    });
    guardar(png, `tabulador-sectores-importar-${idioma}`);

    // 3) La tarifa por km calibrada: del título hasta el final de la sección.
    const titulo = seccion.getByRole('heading', { name: T.calibrar });
    await titulo.scrollIntoViewIfNeeded();
    const tCal = await titulo.boundingBox();
    const fin = await seccion.boundingBox();
    texto = await seccion.innerText();
    if (!texto.toLowerCase().includes(T.calibrada.toLowerCase()))
      fallos.push(`${idioma}: no sale la tarifa «${T.calibrada}»`);
    png = join(ORIGINALES_PRIVADAS, `tabulador-sectores-calibrar-${idioma}.png`);
    await s.screenshot({
      path: png,
      fullPage: true,
      clip: await clipDePagina(s, fin.x, tCal.y - 8, fin.width, fin.y + fin.height - tCal.y + 8),
    });
    guardar(png, `tabulador-sectores-calibrar-${idioma}`);
    await ctx.close();
  }
  // Importar no guardó nada: Core 8 sigue en 5,00.
  const despues = await pedir(
    'GET',
    '/datos/admin/tabulador/sectores?zona=VE-BOL-GUAYANA',
    undefined,
    token,
  );
  if (despues.sectores.find((x) => x.nombre === 'Core 8')?.moto?.precio !== 500)
    fallos.push('«Ver qué cambia» guardó sin tocar «Guardar»');
} finally {
  await navegador?.close();
  apagar();
}
if (fallos.length) {
  console.error(fallos.join('\n'));
  process.exit(1);
}
console.log('Tarifas por país o ciudad probada en el panel; capturas en la carpeta privada');
