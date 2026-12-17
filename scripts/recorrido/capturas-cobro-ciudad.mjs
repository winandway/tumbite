/* global window */
// C-TARIFA-MADRUGADA y C-TABULADOR-NUCLEO (17 dic 2026, orden de Richard) — Venezuela (El Vigía, Moto).
// Contra un servidor LOCAL propio (nunca el sitio de pruebas ni producción), PRUEBA «Cómo cobra la
// ciudad» y el precio de madrugada de una ruta en Viajes, con el tabulador real de El Vigía (la semilla
// del arranque), y toma las capturas de la ayuda interna:
//   cobro-ciudad-seccion-<es|en>  → «Cómo cobra la ciudad»: hoja tal cual, el grupo que es la ciudad y la madrugada
//   cobro-ciudad-ruta-<es|en>     → la ruta a Blanca Universidad: lo que paga el pasajero de día, de noche y de madrugada
//   cobro-ciudad-editar-<es|en>   → editar la ruta: «Precio de noche» y «Precio de madrugada»
//   cobro-ciudad-grupo-<es|en>    → «Grupo de sectores con un mismo precio» (C-GRUPO-SECTORES): La Blanca y Caño Seco
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// Comprueba: lo guardado en el panel llega al servidor, la ruta carga su 5,00 de madrugada al editar,
// la consola sin errores y nada crudo en pantalla.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8798 node scripts/recorrido/capturas-cobro-ciudad.mjs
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
      'cf-connecting-ip': `10.93.0.${++ip % 250}`,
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
    titulo: 'Cómo cobra la ciudad',
    guardar: 'Guardar cómo cobra',
    guardado: 'Guardado. Las cotizaciones nuevas ya cobran así.',
    madrugada: 'De madrugada',
    opciones: 'Opciones de la ruta',
    editar: 'Editar',
    ciudad: 'El Vigía',
  },
  en: {
    locale: 'en-US',
    titulo: 'How the city charges',
    guardar: 'Save how it charges',
    guardado: 'Saved. New quotes charge this way now.',
    madrugada: 'Late night',
    opciones: 'Route options',
    editar: 'Edit',
    ciudad: 'El Vigía',
  },
};
const ZONA = 'VE-MER-ELVIGIA';
const CRUDO =
  /\b(viajes\.ver|viajes\.configurar|grupo-sectores|precioNoche|rutas_precio_madrugada|tarifas_madrugada|tabulador_nucleo|recargoPb)\b/;

let navegador;
const fallos = [];
try {
  encender();
  await esperarServidor();
  // La ciudad y su tarifa de Moto (la de producción: 0,46 por km, mínimo 1,00, +30 % de 21 a 6).
  // La semilla corre en el arranque: se apaga y se vuelve a encender con la huella borrada.
  await sql(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES ('${ZONA}', 'El Vigía', 'VE', 'USD', 'America/Caracas', 8.6219, -71.6506, 25, 1)`,
  );
  await sql(
    `INSERT OR IGNORE INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo, espera_gratis_s,
      por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento, tope_dinamico_pb, redondeo, activa,
      umbral_precio_zona_pb, recargo_noche_pb)
     VALUES ('cobro-t-moto', 'moto', '${ZONA}', 'USD', 0, 46, 0, 100, 180, 5, 120, 50, 50, 10000, 1, 1, 0, 3000)`,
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

  // El precio de madrugada de la ida a Blanca Universidad (5,00): esta base local se arma nueva cada vez.
  const { rutas } = await pedir('GET', '/datos/admin/viajes/precios-zona', undefined, token);
  const blanca = rutas.find(
    (r) => r.zona === ZONA && r.servicio === 'moto' && r.hasta.nombre === 'Blanca Universidad',
  );
  if (!blanca) throw new Error('la semilla no dejó la ruta a Blanca Universidad');
  await pedir(
    'PUT',
    `/datos/admin/viajes/precios-zona/${blanca.id}`,
    {
      zona: blanca.zona,
      servicio: blanca.servicio,
      desde: blanca.desde,
      hasta: blanca.hasta,
      precio: blanca.precio,
      precioIdaVuelta: blanca.precioIdaVuelta,
      grupo: blanca.grupo ?? null,
      precioMadrugada: 500,
    },
    token,
  );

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

    await s.goto(`/panel/${ruta}/rides`);
    const seccion = s.getByTestId('cobro-ciudad');
    await seccion.waitFor({ timeout: 60_000 });
    await s.addStyleTag({
      content:
        'header, .pd-cabecera, [class*="cabecera"] { position: static !important; } *:focus, *:focus-visible { outline: none !important; }',
    });
    await s.mouse.click(2, 2);
    await seccion.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    // La ciudad: el selector único (País → Estado → Ciudad).
    await seccion.getByTestId('selector-ciudad-ciudad').click();
    await s.getByRole('option', { name: T.ciudad }).filter({ visible: true }).first().click();
    await seccion.getByTestId('cobro-ciudad-exacto').waitFor({ timeout: 30_000 });
    // La orden de Richard, tocada en la pantalla como lo haría el equipo.
    if (!(await seccion.getByTestId('cobro-ciudad-exacto').isChecked()))
      await seccion.getByTestId('cobro-ciudad-exacto').check();
    await seccion.getByTestId('cobro-ciudad-nucleo').selectOption('Carreras cortas');
    if (!(await seccion.getByTestId('cobro-ciudad-madrugada').isChecked()))
      await seccion.getByTestId('cobro-ciudad-madrugada').check();
    await seccion.getByRole('button', { name: T.guardar }).click();
    await seccion.getByText(T.guardado).waitFor({ timeout: 20_000 });
    await s.evaluate(() => window.document.activeElement?.blur?.());
    await espera(400);
    let texto = await seccion.innerText();
    if (!texto.includes(T.titulo)) fallos.push(`${idioma}: no sale «${T.titulo}»`);
    let crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en pantalla: ${crudo[0]}`);
    await seccion.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    const cajaS = await seccion.boundingBox();
    let png = join(ORIGINALES_PRIVADAS, `cobro-ciudad-seccion-${idioma}.png`);
    await s.screenshot({
      path: png,
      fullPage: true,
      clip: await clipDePagina(s, cajaS.x, cajaS.y, cajaS.width, cajaS.height),
    });
    guardar(png, `cobro-ciudad-seccion-${idioma}`);

    // La ruta a Blanca Universidad en «Precios de la zona»: día, noche y madrugada.
    const precios = s.getByTestId('precios-zona');
    await precios.getByTestId('precio-zona-buscar').fill('Blanca Universidad');
    const linea = precios
      .getByTestId('precio-zona-linea')
      .filter({ hasText: 'Blanca Universidad' })
      .filter({ hasText: T.madrugada })
      .first();
    await linea.waitFor({ timeout: 20_000 });
    const grupo = precios.getByTestId('precio-zona-grupo').first();
    await grupo.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await espera(300);
    texto = await precios.innerText();
    crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en los precios: ${crudo[0]}`);
    const cajaG = await grupo.boundingBox();
    png = join(ORIGINALES_PRIVADAS, `cobro-ciudad-ruta-${idioma}.png`);
    await s.screenshot({
      path: png,
      fullPage: true,
      clip: await clipDePagina(s, cajaG.x, cajaG.y - 8, cajaG.width, cajaG.height + 6),
    });
    guardar(png, `cobro-ciudad-ruta-${idioma}`);

    // Editar la ruta: los campos del precio de noche y de madrugada, ya cargados.
    await linea.getByRole('button', { name: T.opciones }).click();
    await s.getByRole('menuitem', { name: T.editar }).click();
    const madrugada = precios.getByTestId('precio-zona-madrugada');
    await madrugada.waitFor({ timeout: 10_000 });
    if ((await madrugada.inputValue()) !== '5.00')
      fallos.push(`${idioma}: el precio de madrugada no cargó 5.00 al editar`);
    const desde = await precios.getByTestId('precio-zona-precio').boundingBox();
    await madrugada.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await espera(300);
    const a = await precios.getByTestId('precio-zona-precio').boundingBox();
    const b = await madrugada.boundingBox();
    if (!desde) fallos.push(`${idioma}: no se ve el precio de la ruta`);
    png = join(ORIGINALES_PRIVADAS, `cobro-ciudad-editar-${idioma}.png`);
    const cajaP = await precios.boundingBox();
    await s.screenshot({
      path: png,
      fullPage: true,
      clip: await clipDePagina(s, cajaP.x, a.y - 40, cajaP.width, b.y + b.height + 16 - (a.y - 40)),
    });
    guardar(png, `cobro-ciudad-editar-${idioma}`);

    // C-GRUPO-SECTORES: el grupo de La Blanca y Caño Seco, 3 de día y 5 de noche, ida y vuelta.
    const seccionG = s.getByTestId('grupo-sectores');
    await seccionG.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await seccionG.getByTestId('selector-ciudad-ciudad').click();
    await s.getByRole('option', { name: T.ciudad }).filter({ visible: true }).first().click();
    await seccionG.getByTestId('grupo-sectores-grupo').waitFor({ timeout: 30_000 });
    await seccionG.getByTestId('grupo-sectores-grupo').fill('La Blanca y Caño Seco');
    await seccionG.getByTestId('grupo-sectores-precio').fill('3');
    await seccionG.getByTestId('grupo-sectores-noche').fill('5');
    await seccionG
      .getByTestId('grupo-sectores-lista')
      .fill(
        [
          'Caño Seco II; 8.6350337; -71.6186862; 0.5',
          '12 de Octubre; 8.6336; -71.6225; 0.5',
          'La Blanca; 8.6315; -71.621; 1',
        ].join('\n'),
      );
    await seccionG.getByTestId('grupo-sectores-guardar').click();
    await seccionG.getByRole('status').waitFor({ timeout: 20_000 });
    // Para la foto, la lista como la deja el equipo (al guardar se vacía).
    await seccionG
      .getByTestId('grupo-sectores-lista')
      .fill('Caño Seco II; 8.6350337; -71.6186862; 0.5\n12 de Octubre; 8.6336; -71.6225; 0.5');
    await seccionG.getByTestId('grupo-sectores-precio').fill('3');
    await seccionG.getByTestId('grupo-sectores-noche').fill('5');
    await s.evaluate(() => window.document.activeElement?.blur?.());
    await espera(400);
    texto = await seccionG.innerText();
    crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en el grupo: ${crudo[0]}`);
    const cajaGrupo = await seccionG.boundingBox();
    png = join(ORIGINALES_PRIVADAS, `cobro-ciudad-grupo-${idioma}.png`);
    await s.screenshot({
      path: png,
      fullPage: true,
      clip: await clipDePagina(s, cajaGrupo.x, cajaGrupo.y, cajaGrupo.width, cajaGrupo.height),
    });
    guardar(png, `cobro-ciudad-grupo-${idioma}`);
    await ctx.close();
  }

  // Lo guardado en la pantalla llegó al servidor. Lo que cobra cada franja lo prueba
  // apps/servidor/src/tarifaMadrugada.test.ts (aquí Moto no está abierta en la ciudad local).
  const cobro = (
    await pedir(
      'GET',
      `/datos/admin/viajes/cobro-ciudad?zona=${ZONA}&servicio=moto`,
      undefined,
      token,
    )
  ).cobro;
  const delGrupo = (
    await pedir(
      'GET',
      `/datos/admin/viajes/precios-zona?zona=${ZONA}&servicio=moto`,
      undefined,
      token,
    )
  ).rutas.filter((r) => r.grupo === 'La Blanca y Caño Seco');
  if (delGrupo.length < 6 || delGrupo.some((r) => r.precio !== 300 || r.precioNoche !== 500))
    fallos.push(`el grupo no quedó en 3 y 5: ${delGrupo.length} rutas`);
  if (!cobro.exacto || cobro.grupoNucleo !== 'Carreras cortas' || cobro.madrugada?.desdeH !== 0)
    fallos.push(`no quedó guardado lo del panel: ${JSON.stringify(cobro)}`);
} finally {
  await navegador?.close();
  apagar();
}
if (fallos.length) {
  console.error(fallos.join('\n'));
  process.exit(1);
}
console.log('«Cómo cobra la ciudad» probada en el panel; capturas en la carpeta privada');
