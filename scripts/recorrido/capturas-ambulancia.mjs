/* global document */
// C-AMBULANCIA (17 dic 2026) — todos los países. Contra un servidor LOCAL propio (nunca el sitio de
// pruebas ni producción), PRUEBA la tarjeta «Ambulancia por zona» de «Países y servicios» y toma las
// capturas de la ayuda interna:
//   ambulancia-zonas-<es|en>        → la zona apagada, sin ambulancia aprobada
//   ambulancia-encendida-<es|en>    → la zona encendida con su ambulancia aprobada
//   ambulancia-solicitudes-<es|en>  → el registro con una solicitud del cliente
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// Comprueba: el dueño registra su ambulancia, no se aprueba sola, el interruptor la muestra al cliente
// solo con una aprobada, la solicitud llega al registro; la consola sin errores.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8799 node scripts/recorrido/capturas-ambulancia.mjs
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

const ZONA_ES = 'VE-MER-ELVIGIA';
// En inglés, todo es de Estados Unidos (C-CAPTURAS-POR-IDIOMA): su zona, su celular y su dirección.
const ZONA_EN = 'US-FL-MIAMI';
const ZONA = ZONA_ES;
const T = {
  es: {
    zona: ZONA_ES,
    tel: '0414 555 0147',
    telCliente: '0412 555 0188',
    locale: 'es-US',
    titulo: 'Ambulancia por zona',
    encender: 'Encender',
    apagar: 'Apagar',
  },
  en: {
    zona: ZONA_EN,
    tel: '305 555 0147',
    telCliente: '305 555 0188',
    locale: 'en-US',
    titulo: 'Ambulance by zone',
    encender: 'Turn on',
    apagar: 'Turn off',
  },
};
const CRUDO = /\b(ambulancia_solicitudes|vehiculoId|undefined|null|NaN)\b/;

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
  // El Vigía (Venezuela) como zona de pruebas del servidor local, si la semilla no la trae.
  await sql(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES ('${ZONA}', 'El Vigía', 'VE', 'USD', 'America/Caracas', 8.6219, -71.6506, 15, 1)`,
  );
  const zonas = {};
  for (const id of [ZONA_ES, ZONA_EN]) {
    zonas[id] = (await sql(`SELECT lat, lng FROM zonas WHERE id = '${id}'`)).results?.[0];
    if (!zonas[id]) throw new Error(`la zona ${id} no existe en el servidor local`);
  }

  // Limpieza de corridas anteriores.
  await sql('DELETE FROM ambulancia_solicitudes');
  await sql('DELETE FROM ambulancias');
  await sql(`UPDATE servicios_zona SET estado = 'proximamente' WHERE servicio_id = 'ambulancia'`);

  // El dueño registra su ambulancia (como carro, carrocería ambulancia) con su celular.
  const sufijo = Date.now().toString(36);
  const dueno = await pedir('POST', '/datos/cuentas/registro', {
    nombre: 'Ramón Dueño',
    correo: `ambulancia-${sufijo}@ejemplo.com`,
    clave: 'clave-segura-1',
    rol: 'repartidor',
  });
  const veh = await pedir(
    'POST',
    '/datos/conductor/vehiculos',
    {
      tipo: 'carro',
      marca: 'Mercedes',
      modelo: 'Sprinter',
      anio: 2018,
      color: 'Blanco',
      placa: `AMB${sufijo.slice(-4).toUpperCase()}`.slice(0, 7),
      placaEstado: 'FL',
      plazas: 3,
      carroceria: 'ambulancia',
    },
    dueno.token,
  );
  await pedir(
    'PUT',
    `/datos/conductor/vehiculos/${veh.id}/ambulancia`,
    { telefono: '0414 555 0147', disponible: true, zonaId: ZONA_ES },
    dueno.token,
  );
  const cliente = await pedir('POST', '/datos/cuentas/registro', {
    nombre: 'Paula Cliente',
    correo: `paula-${sufijo}@ejemplo.com`,
    clave: 'clave-segura-1',
    rol: 'cliente',
  });
  // Sin papeles no se aprueba sola: la base lo impide.
  await sql(`UPDATE vehiculos SET estado = 'en_revision' WHERE id = '${veh.id}'`);
  const sinPapeles = await fetch(`${URL}/datos/admin/vehiculos/${veh.id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ estado: 'aprobado', motivo: 'ok' }),
  });
  if (sinPapeles.status !== 422)
    fallos.push(`se aprobó sin permiso sanitario: ${sinPapeles.status}`);

  // El equipo la aprueba con sus papeles (permiso sanitario y seguro).
  for (const tipo of ['registro', 'seguro', 'permiso_sanitario'])
    await sql(
      `INSERT OR REPLACE INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES ('amb-${tipo}-${veh.id}', '${veh.id}', '${tipo}', 'doc', 'aprobado')`,
    );
  const aprobada = await fetch(`${URL}/datos/admin/vehiculos/${veh.id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ estado: 'aprobado', motivo: 'ok' }),
  });
  if (aprobada.status >= 300) fallos.push(`no aprobó con papeles: ${aprobada.status}`);

  navegador = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});

  for (const idioma of ['es', 'en']) {
    const L = T[idioma];
    const zona = zonas[L.zona];
    // Estado inicial de cada idioma: apagada y sin ambulancia aprobada.
    await sql('DELETE FROM ambulancia_solicitudes');
    await sql(
      `UPDATE ambulancias SET disponible = 0, zona_id = '${L.zona}', telefono = '${L.tel}' WHERE vehiculo_id = '${veh.id}'`,
    );
    await sql(`UPDATE servicios_zona SET estado = 'proximamente' WHERE servicio_id = 'ambulancia'`);
    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1280, height: 900 },
      deviceScaleFactor: 1,
      locale: L.locale,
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
    await s.goto(`/panel/${ruta}/moto`);
    const tarjeta = s.getByTestId('ambulancia-zonas');
    const fila = s.getByTestId(`ambulancia-zona-${L.zona}`);
    await fila.waitFor({ timeout: 60_000 }).catch(async (e) => {
      await s.screenshot({ path: join(DIR, `ambulancia-fallo-${idioma}.png`), fullPage: true });
      console.error((await s.evaluate(() => document.body.innerText)).slice(0, 1500));
      throw e;
    });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await tarjeta.scrollIntoViewIfNeeded();
    await espera(500);

    // 1) Apagada y sin ambulancia aprobada: así nace.
    let texto = await tarjeta.innerText();
    if (!texto.includes(L.titulo)) fallos.push(`${idioma}: no sale la tarjeta`);
    let crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en la tarjeta: ${crudo[0]}`);
    let png = join(ORIGINALES_PRIVADAS, `ambulancia-zonas-${idioma}.png`);
    await tarjeta.screenshot({ path: png });
    guardar(png, `ambulancia-zonas-${idioma}`);

    // 2) La ambulancia ya aprobada queda disponible y se enciende la zona.
    await sql(`UPDATE ambulancias SET disponible = 1 WHERE vehiculo_id = '${veh.id}'`);
    await s.reload();
    await fila.waitFor({ timeout: 60_000 });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await fila.getByRole('button', { name: L.encender }).click();
    await fila.getByRole('button', { name: L.apagar }).waitFor({ timeout: 20_000 });
    await espera(400);
    // El cliente la ve solo ahora.
    const lista = await pedir(
      'GET',
      `/datos/ambulancias?lat=${zona.lat}&lng=${zona.lng}`,
      undefined,
      cliente.token,
    );
    if (!lista.abierto || lista.ambulancias?.length !== 1)
      fallos.push(`${idioma}: el cliente no ve la ambulancia encendida: ${JSON.stringify(lista)}`);
    texto = await tarjeta.innerText();
    crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo al encender: ${crudo[0]}`);
    png = join(ORIGINALES_PRIVADAS, `ambulancia-encendida-${idioma}.png`);
    await tarjeta.scrollIntoViewIfNeeded();
    await tarjeta.screenshot({ path: png });
    guardar(png, `ambulancia-encendida-${idioma}`);

    // 3) El cliente manda su ubicación: llega al registro.
    await pedir(
      'POST',
      `/datos/ambulancias/${veh.id}/solicitud`,
      {
        lat: zona.lat,
        lng: zona.lng,
        telefono: L.telCliente,
        direccion: idioma === 'es' ? 'Av. 15 con calle 8, El Vigía' : '1200 Brickell Ave, Miami',
        nota: idioma === 'es' ? 'Un adulto mayor' : 'An elderly person',
      },
      cliente.token,
    );
    await s.reload();
    await s.getByTestId('ambulancia-solicitudes').waitFor({ timeout: 60_000 });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    const tabla = s.getByTestId('ambulancia-solicitudes');
    await tabla.scrollIntoViewIfNeeded();
    await espera(500);
    texto = await tabla.innerText();
    crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en las solicitudes: ${crudo[0]}`);
    png = join(ORIGINALES_PRIVADAS, `ambulancia-solicitudes-${idioma}.png`);
    await s.getByTestId('ambulancia-zonas').screenshot({ path: png });
    guardar(png, `ambulancia-solicitudes-${idioma}`);
    await ctx.close();
  }
  await sql('DELETE FROM ambulancia_solicitudes');
  await sql(`UPDATE servicios_zona SET estado = 'proximamente' WHERE servicio_id = 'ambulancia'`);
} finally {
  await navegador?.close();
  apagar();
}
if (fallos.length) {
  console.error(fallos.join('\n'));
  process.exit(1);
}
console.log('Ambulancia por zona probada en el panel; capturas en la carpeta privada');
