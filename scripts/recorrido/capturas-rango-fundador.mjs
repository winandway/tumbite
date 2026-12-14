// C-RANGO-FUNDADOR (14 dic 2026, orden de Richard por Gerencia) — todos los países. Capturas REALES
// del rango permanente de «Conductor fundador» contra un servidor LOCAL propio (nunca el sitio de
// pruebas ni producción):
//   rango-fundador-cuenta-<es|en>    → Divoox Driver, «Cuenta»: la tarjeta con su número y su frase
//   rango-fundador-perfil-<es|en>    → «Así te ven los pasajeros»: la cinta en el perfil del conductor
//     → docs/capturas-almacen/ (públicas: la guía de Docs, C-CAPTURAS-ALMACEN) y docs/capturas/funciones/
//   rango-fundador-tabla-<es|en>     → el superadmin: el tope de cada ciudad, fundadores y cupos
//   rango-fundador-registro-<es|en>  → el superadmin: el registro de quién cambió el tope
//     → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas: el superadmin no va a Docs)
// C-CAPTURAS-POR-IDIOMA: en español, Valencia (Venezuela); en inglés, Novi (Michigan). Nombres de
// ejemplo (C-DOCS-SIN-DATOS-REALES). Los fundadores de la tabla son filas de ejemplo de esta base local
// (se borra entera en cada corrida); el conductor de la foto recibe su rango #27 en la base, y las
// pantallas son las de las apps de verdad, sin respuestas inventadas.
// Antes: PUERTO_RECORRIDO=8797 node scripts/recorrido/preparar.mjs  (compila panel, cliente y Driver)
// Uso: PUERTO_RANGO=8797 node scripts/recorrido/capturas-rango-fundador.mjs
/* global document, window -- los evaluate() corren dentro del navegador */
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada; idiomas es/en */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = process.env.PUERTO_RANGO ?? '8797';
const DIR = join(RAIZ, '.recorrido');
execSync('node scripts/recorrido/preparar.mjs', {
  cwd: RAIZ,
  stdio: 'inherit',
  env: { ...process.env, SIN_COMPILAR: '1', PUERTO_RECORRIDO: PUERTO },
});
const DATOS = JSON.parse(readFileSync(join(DIR, 'datos.json'), 'utf8'));
const URL = DATOS.url;
// C-CAPTURAS-ALMACEN: las capturas públicas van al almacén (fuera del paquete, C-PAQUETE-DIETA);
// se suben con `node scripts/docs/subir-capturas-almacen.mjs` y se sirven en /docs/<nombre>.webp.
const PUBLICAS = join(RAIZ, 'docs', 'capturas-almacen');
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
      'cf-connecting-ip': `10.89.0.${++ip % 250}`,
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

// La versión de hoy del aviso de la IA (sin ella, Driver vuelve a mostrar el aviso y tapa la pantalla).
const VERSION_AVISO_IA = /VERSION_AVISO_IA = '([^']+)'/.exec(
  readFileSync(join(RAIZ, 'packages', 'compartido', 'src', 'avisoIaVersion.ts'), 'utf8'),
)?.[1];

const aWebp = (png, webp, ancho, calidad = 82) =>
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    String(calidad),
    '-m',
    '6',
    ...(ancho ? ['-resize', String(ancho), '0'] : []),
    png,
    '-o',
    webp,
  ]);

/** Las ciudades del ejemplo, con cuántos fundadores tienen ya en esta base local. */
const ZONAS = [
  // C-DOCS-SIN-DATOS-REALES: las fotos públicas de Driver van en una ciudad de ejemplo, sin lugar real.
  {
    id: 'EJ-CIUDAD-EJEMPLO',
    nombre: 'Ciudad Ejemplo',
    pais: 'VE',
    tz: 'America/Caracas',
    lat: 10.162,
    lng: -68.0077,
    fundadores: 40,
  },
  {
    id: 'EJ-SAMPLE-CITY',
    nombre: 'Sample City',
    pais: 'US',
    tz: 'America/Detroit',
    lat: 42.4806,
    lng: -83.4755,
    fundadores: 40,
  },
  {
    id: 'VE-CAR-VALENCIA',
    nombre: 'Valencia',
    pais: 'VE',
    tz: 'America/Caracas',
    lat: 10.162,
    lng: -68.0077,
    fundadores: 312,
  },
  {
    id: 'VE-MER-ELVIGIA',
    nombre: 'El Vigía, Mérida',
    pais: 'VE',
    tz: 'America/Caracas',
    lat: 8.6219,
    lng: -71.6506,
    fundadores: 300,
  },
  {
    id: 'VE-ARA-MARACAY',
    nombre: 'Maracay',
    pais: 'VE',
    tz: 'America/Caracas',
    lat: 10.2469,
    lng: -67.5958,
    fundadores: 41,
  },
  {
    id: 'US-MI-NOVI',
    nombre: 'Novi',
    pais: 'US',
    tz: 'America/Detroit',
    lat: 42.4806,
    lng: -83.4755,
    fundadores: 64,
  },
  {
    id: 'US-MI-DETROIT',
    nombre: 'Detroit',
    pais: 'US',
    tz: 'America/Detroit',
    lat: 42.3314,
    lng: -83.0458,
    fundadores: 118,
  },
];

/** Por idioma: la ciudad del conductor de la foto y sus datos de ejemplo. */
const CONDUCTOR = {
  es: {
    zona: 'EJ-CIUDAD-EJEMPLO',
    nombre: 'Luis Ejemplo',
    lugar: {
      pais: 'VE',
      estado: 'G',
      municipio: 'Valencia',
      ciudad: 'Valencia',
      lugarId: 'gn:3625549',
    },
    lat: 10.162,
    lng: -68.0077,
    vehiculo: ['Suzuki', 'EN 125', 2023, 'AB1C23D', 'Rojo', 'moto'],
  },
  en: {
    zona: 'EJ-SAMPLE-CITY',
    nombre: 'Taylor Example',
    lugar: {
      pais: 'US',
      estado: 'MI',
      municipio: 'Oakland County',
      ciudad: 'Novi',
      lugarId: 'gn:5004005',
    },
    lat: 42.4806,
    lng: -83.4755,
    vehiculo: ['Toyota', 'Camry', 2022, 'EXM2027', 'Gray', 'carro'],
  },
};
const NUMERO_FOTO = 27;

async function celular(navegador, idioma, cuenta) {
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
    [idioma, cuenta.token, cuenta.usuario.id],
  );
  return { cel, p };
}

/** Cierra las ventanas de aviso que salen al abrir (banners, «Ahora no»). */
async function cerrarAvisos(p, idioma) {
  for (let i = 0; i < 3; i++) {
    let cerro = false;
    for (const texto of idioma === 'en' ? ['Close', 'Not now'] : ['Cerrar', 'Ahora no']) {
      const b = p.getByText(texto, { exact: true }).first();
      if (await b.isVisible({ timeout: 2_500 }).catch(() => false)) {
        await b.click().catch(() => null);
        cerro = true;
        await espera(700);
      }
    }
    if (!cerro) return;
  }
}

async function fotoPublica(p, nombre, idioma, el) {
  await el.waitFor({ timeout: 60_000 }).catch(async (e) => {
    await p.screenshot({
      path: join(ORIGINALES_PUBLICAS, `fallo-rango-fundador-${nombre}-${idioma}.png`),
    });
    throw e;
  });
  await el.evaluate((x) => x.scrollIntoView({ block: 'start' }));
  await p.evaluate(() => document.fonts.ready);
  await espera(900);
  // C-PAQUETE-DIETA: solo la parte que importa (lo público del sitio tiene tope de peso).
  const png = join(ORIGINALES_PUBLICAS, `rango-fundador-${nombre}-${idioma}.png`);
  await el.screenshot({ path: png });
  aWebp(png, join(PUBLICAS, `rango-fundador-${nombre}-${idioma}.webp`), 540, 50);
  console.log(`captura: rango-fundador-${nombre}-${idioma}`);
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
  const token = (
    await pedir('POST', '/datos/cuentas/entrar', { correo: DATOS.correoEquipo, clave: DATOS.clave })
  ).token;
  const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, token)).ruta;

  // Las ciudades y sus fundadores de ejemplo (el número 27 de la ciudad de cada foto queda libre).
  for (const z of ZONAS) {
    await sql(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES ('${z.id}', '${z.nombre}', '${z.pais}', 'USD', '${z.tz}', ${z.lat}, ${z.lng}, 25, 1)`,
    );
    const libre = Object.values(CONDUCTOR).some((c) => c.zona === z.id) ? NUMERO_FOTO : 0;
    await sql(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${z.fundadores})
       INSERT OR IGNORE INTO rango_fundador (conductor_id, zona_id, numero, aprobado_en, origen)
       SELECT 'ejemplo-rf-${z.id}-' || i, '${z.id}', i, datetime('now', '-' || (400 - i) || ' hours'), 'retroactivo'
         FROM n WHERE i <> ${libre}`,
    );
  }
  // Dos cambios de tope en el registro, hechos por la pantalla de verdad: Novi baja a 150 y Maracay sube a 400.
  await pedir('PUT', '/datos/admin/rango-fundador/zonas/US-MI-NOVI', { tope: 150 }, token);
  await pedir('PUT', '/datos/admin/rango-fundador/zonas/VE-ARA-MARACAY', { tope: 400 }, token);
  await pedir('PUT', '/datos/admin/rango-fundador/zonas/US-MI-DETROIT', { tope: 250 }, token);

  navegador = await chromium.launch();

  for (const idioma of ['es', 'en']) {
    const c = CONDUCTOR[idioma];

    // ── Panel (escritorio): Sistema y configuración → Conductores fundadores ──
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
    // C-CAPTURAS-POR-IDIOMA: cada idioma muestra solo las ciudades de su país (la pantalla es la real;
    // solo se filtran las filas de la respuesta).
    const prefijo = idioma === 'en' ? 'US-' : 'VE-';
    await s.route('**/datos/admin/rango-fundador', async (x) => {
      const r = await x.fetch();
      const d = await r.json();
      d.ciudades = (d.ciudades ?? []).filter((z) => z.zonaId.startsWith(prefijo));
      d.cambios = (d.cambios ?? []).filter((z) => z.zonaId.startsWith(prefijo));
      await x.fulfill({ response: r, json: d });
    });
    await s.goto(`/panel/${ruta}/founding-drivers`);
    await s.getByTestId('rango-fundador-tabla').waitFor({ timeout: 60_000 });
    await s.evaluate(() => document.fonts.ready);
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await s.mouse.click(2, 2);
    await espera(600);
    for (const [nombre, testId] of [
      ['tabla', 'rango-fundador-tabla'],
      ['registro', 'rango-fundador-registro'],
    ]) {
      const el = nombre === 'tabla' ? s.getByTestId('rango-fundador') : s.getByTestId(testId);
      await el.scrollIntoViewIfNeeded();
      await espera(300);
      const png = join(ORIGINALES_PRIVADAS, `rango-fundador-${nombre}-${idioma}.png`);
      await el.screenshot({ path: png });
      aWebp(png, join(CAPTURAS_PRIVADAS, `rango-fundador-${nombre}-${idioma}.webp`));
      console.log(`captura: rango-fundador-${nombre}-${idioma}`);
    }
    // A 375 px nada se sale de la pantalla (se comprueba aquí, no se publica la foto).
    await s.setViewportSize({ width: 375, height: 812 });
    await espera(600);
    const ancho = await s.evaluate(() => document.documentElement.scrollWidth);
    if (ancho > 380) throw new Error(`${idioma}: el panel se sale a 375 px (${ancho})`);
    await ctx.close();

    // ── Driver (celular): el conductor #27 de su ciudad ──
    const cond = await pedir('POST', '/datos/cuentas/registro', {
      nombre: c.nombre,
      correo: `captura.rango.${idioma}.${Date.now().toString(36)}@recorrido.test`,
      clave: DATOS.clave,
      rol: 'repartidor',
      idioma,
    });
    await pedir('PUT', '/datos/conductor/ciudad', { zonaId: c.zona }, cond.token).catch(() => null);
    await pedir(
      'PUT',
      '/datos/cuentas/lugar',
      { lugar: { ...c.lugar, lat: c.lat, lng: c.lng } },
      cond.token,
    ).catch(() => null);
    await pedir(
      'POST',
      '/datos/conductor/aviso-ia',
      { acepto: true, plataforma: 'web', desde: 'aviso', aviso: VERSION_AVISO_IA },
      cond.token,
    ).catch(() => null);
    const [marca, modelo, anio, placa, color, tipo] = c.vehiculo;
    const vid = `ejemplo-vehiculo-${idioma}`;
    await sql(
      `INSERT OR IGNORE INTO vehiculos (id, conductor_id, tipo, marca, modelo, anio, color, placa, estado, aprobado_en)
       VALUES ('${vid}', '${cond.usuario.id}', '${tipo}', '${marca}', '${modelo}', ${anio}, '${color}', '${placa}', 'aprobado', datetime('now', '-30 days'))`,
    );
    await sql(
      `UPDATE repartidores SET zona_id = '${c.zona}', vehiculo_activo_id = '${vid}' WHERE usuario_id = '${cond.usuario.id}'`,
    );
    await sql(
      `INSERT INTO rango_fundador (conductor_id, zona_id, numero, aprobado_en, origen)
       VALUES ('${cond.usuario.id}', '${c.zona}', ${NUMERO_FOTO}, datetime('now', '-30 days'), 'retroactivo')`,
    );
    const d = await celular(navegador, idioma, cond);
    await d.p.goto('/driver/');
    await espera(3500);
    await cerrarAvisos(d.p, idioma);
    // «Cuenta» en la barra de abajo.
    await d.p
      .getByText(idioma === 'en' ? 'Account' : 'Cuenta', { exact: true })
      .last()
      .click();
    await espera(1500);
    // De la cabecera hasta un poco debajo de la tarjeta del rango (lo demás de «Cuenta» no cambia).
    await d.p.getByTestId('insignia-rango-fundador').waitFor({ timeout: 60_000 });
    await d.p.evaluate(() => window.scrollTo(0, 0));
    await d.p.evaluate(() => document.fonts.ready);
    await espera(900);
    const caja = await d.p.getByTestId('insignia-rango-fundador').boundingBox();
    const pngCuenta = join(ORIGINALES_PUBLICAS, `rango-fundador-cuenta-${idioma}.png`);
    await d.p.screenshot({
      path: pngCuenta,
      clip: { x: 0, y: 0, width: 375, height: Math.ceil(caja.y + caja.height + 150) },
    });
    aWebp(pngCuenta, join(PUBLICAS, `rango-fundador-cuenta-${idioma}.webp`), 540, 50);
    console.log(`captura: rango-fundador-cuenta-${idioma}`);
    // «Así te ven los pasajeros».
    await d.p
      .getByText(idioma === 'en' ? 'How riders see you' : 'Así te ven los pasajeros')
      .first()
      .click();
    await espera(1500);
    const tarjeta = d.p.getByTestId('asi-te-ven-perfil');
    await d.p.getByTestId('asi-te-ven-perfil-rango').waitFor({ timeout: 60_000 });
    await fotoPublica(d.p, 'perfil', idioma, tarjeta);
    await d.cel.close();
  }
} finally {
  await navegador?.close();
  apagar();
}
