/* global document */
// C-CODIGO-LLEGA (guía interna phone-verification-team) y C-GUIA-CAPTURA-CON-GUION (13 dic 2026,
// Gerencia por el tren 17) — todos los países. Contra un servidor LOCAL propio (nunca el sitio de
// pruebas ni producción), PRUEBA el filtro «Celular sin verificar» de Clientes y el botón «Mandarle el
// enlace para verificar» de la ficha, y toma las capturas de la ayuda interna:
//   verificar-celular-equipo-lista-<es|en> → Clientes con el filtro y su número, y «Enviar a todos»
//   verificar-celular-equipo-ficha-<es|en> → la ficha de un cliente con el celular sin verificar y el botón
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// Datos neutros: «Ana Ejemplo», «Luis Muestra», correos de .test, celulares 555 y NINGÚN lugar real
// (C-DOCS-SIN-DATOS-REALES): las cuentas no tienen ciudad y el guion falla si en la captura aparece una
// ciudad, estado o zona real. No se toca ningún botón que mande algo: nada sale por WhatsApp.
// Comprueba: el filtro con su número, el envío a todos, el botón de la ficha, la consola sin errores y
// nada crudo.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8798 node scripts/recorrido/capturas-verificar-celular-equipo.mjs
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
const nombreCaptura = (que, idioma) => `verificar-celular-equipo-${que}-${idioma}`;

const L = {
  es: {
    locale: 'es-US',
    filtro: 'Celular sin verificar',
    enviarTodos: 'Enviar a todos los sin verificar',
    enlace: 'Mandarle el enlace para verificar',
  },
  en: {
    locale: 'en-US',
    filtro: 'Phone not verified',
    enviarTodos: 'Send to everyone not verified',
    enlace: 'Send them the link to verify',
  },
};
// Ningún lugar real en una captura (C-DOCS-SIN-DATOS-REALES); además, las zonas de la base local.
const LUGARES_REALES = [
  'Miami',
  'Novi',
  'Detroit',
  'Michigan',
  'Florida',
  'Vigía',
  'Vigia',
  'Mérida',
  'Caracas',
  'Tucaní',
  'Nueva Bolivia',
  'Caja Seca',
  'Guayana',
  'Ica',
  'Lima',
  'Bogotá',
  'Venezuela',
  'Gilroy',
  'Ocala',
];
const palabras = (t) => ` ${t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
const lugarReal = (texto, extra) => {
  const t = palabras(texto);
  return [...LUGARES_REALES, ...extra].find((l) => l.length > 2 && t.includes(palabras(l)));
};
const CRUDO = /\b(telefono_verificado_en|usuarios|undefined|null|NaN)\b/;

// Las cuentas de ejemplo: clientes reales (no de prueba), sin ciudad y con el celular sin confirmar.
// Las más nuevas de la base, para que encabecen la lista sin buscar (el buscador va por el inicio del
// nombre y el filtro puesto cambiaría el botón por «Ver todos»).
const PERSONAS = [
  { clave: 'ana', nombre: 'Ana Ejemplo', tel: '+13055550141', hace: 1 },
  { clave: 'luis', nombre: 'Luis Muestra', tel: '+13055550142', hace: 2 },
  { clave: 'rosa', nombre: 'Rosa Ejemplo', tel: '+13055550143', hace: 3 },
];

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
  const zonas = ((await sql('SELECT nombre FROM zonas')).results ?? [])
    .map((z) => String(z.nombre ?? '').trim())
    .filter(Boolean);

  const ids = {};
  for (const p of PERSONAS) {
    const correo = `${p.clave}.celular.equipo@recorrido.test`;
    const hecho = await pedir('POST', '/datos/cuentas/registro', {
      nombre: p.nombre,
      correo,
      clave: DATOS.clave,
      rol: 'cliente',
      idioma: 'es',
    }).catch(() => null);
    const id =
      hecho?.usuario?.id ??
      (await sql(`SELECT id FROM usuarios WHERE correo = '${correo}'`)).results?.[0]?.id;
    if (!id) throw new Error(`no se pudo crear a ${p.nombre}`);
    ids[p.clave] = id;
    await sql(
      `UPDATE usuarios SET telefono = '${p.tel}', telefono_verificado_en = NULL, zona_id = NULL, es_prueba = 0,
         activo = 1, creado_en = datetime('now', '+${p.hace} hours') WHERE id = '${id}'`,
    );
    await sql(`DELETE FROM rezagados_bajas WHERE usuario_id = '${id}'`);
  }

  navegador = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});
  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1280, height: 900 },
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
    const fijarCabecera = () =>
      s.addStyleTag({
        content:
          'header, .pd-cabecera, [class*="cabecera"] { position: static !important; } .alarma-activar { display: none !important; }',
      });
    const revisar = (que, texto, debe) => {
      for (const d of debe) if (!texto.includes(d)) fallos.push(`${idioma} ${que}: no dice «${d}»`);
      const lugar = lugarReal(texto, zonas);
      if (lugar) fallos.push(`${idioma} ${que}: la captura nombra un lugar real: ${lugar}`);
      const crudo = CRUDO.exec(texto);
      if (crudo) fallos.push(`${idioma} ${que}: código crudo en pantalla: ${crudo[0]}`);
    };

    // 1) Clientes: el filtro con su número y el envío a todos, con la lista de los de ejemplo.
    await s.goto(`/panel/${ruta}/customers`);
    const filtro = s.getByTestId('filtro-sin-verificar');
    await filtro.waitFor({ timeout: 60_000 }).catch(async (e) => {
      await s.screenshot({ path: join(DIR, `celular-lista-fallo-${idioma}.png`), fullPage: true });
      console.error((await s.evaluate(() => document.body.innerText)).slice(0, 1500));
      throw e;
    });
    await s.getByTestId('enviar-todos-sin-verificar').waitFor({ timeout: 30_000 });
    await s.getByText('Rosa Ejemplo').first().waitFor({ timeout: 30_000 });
    await fijarCabecera();
    await espera(600);
    // El recorte: del buscador a la tercera fila de la lista (ahí están los tres de ejemplo). Fuera
    // quedan los tableros de arriba y el resto de las cuentas de la base local.
    const buscador = s.locator('section.super .super-busqueda').first();
    const filas = s.locator('section.super ul.super-bandeja > li');
    const caja = await buscador.boundingBox();
    const ultima = await filas.nth(2).boundingBox();
    if (!caja || !ultima) throw new Error(`${idioma}: no se encontró la lista de clientes`);
    // El texto que se ve: el buscador sin las opciones de sus listas, la fila del filtro y tres filas.
    const textoLista = [
      await s.getByTestId('sin-verificar-lista').innerText(),
      ...(await Promise.all([0, 1, 2].map((i) => filas.nth(i).innerText()))),
    ].join('\n');
    if (!/\d/.test(await filtro.innerText()))
      fallos.push(`${idioma} lista: el filtro no muestra su número`);
    revisar('lista', textoLista, [T.filtro, T.enviarTodos, 'Ana Ejemplo', 'Luis Muestra']);
    const pngLista = join(ORIGINALES_PRIVADAS, `${nombreCaptura('lista', idioma)}.png`);
    await s.screenshot({
      path: pngLista,
      fullPage: true,
      clip: {
        x: caja.x - 16,
        y: caja.y - 16,
        width: caja.width + 32,
        height: ultima.y + ultima.height - caja.y + 32,
      },
    });
    guardar(pngLista, nombreCaptura('lista', idioma));

    // 2) La ficha de Ana: el celular sin verificar y el botón del enlace (no se toca: nada sale).
    await s.goto(`/panel/${ruta}/customers/${ids.ana}`);
    const boton = s.getByTestId('mandar-enlace-verificar');
    await boton.waitFor({ timeout: 60_000 }).catch(async (e) => {
      await s.screenshot({ path: join(DIR, `celular-ficha-fallo-${idioma}.png`), fullPage: true });
      console.error((await s.evaluate(() => document.body.innerText)).slice(0, 1500));
      throw e;
    });
    await fijarCabecera();
    await espera(600);
    // El recorte: de arriba de la ficha al final de «Datos personales». Fuera queda la actividad, que
    // nombra la red aproximada desde donde se creó la cuenta (en la base local, la de esta computadora).
    const ficha = s.locator('section.super').first();
    const datos = boton.locator('xpath=ancestor::dl[1]');
    const arriba = await ficha.boundingBox();
    const abajo = await datos.boundingBox();
    if (!arriba || !abajo) throw new Error(`${idioma}: no se encontró la ficha`);
    const titulo = await s.locator('section.super h1, section.super h2').first().innerText();
    revisar('ficha', `${titulo}\n${await datos.innerText()}`, [T.enlace, 'Ana Ejemplo']);
    const pngFicha = join(ORIGINALES_PRIVADAS, `${nombreCaptura('ficha', idioma)}.png`);
    await s.screenshot({
      path: pngFicha,
      fullPage: true,
      clip: {
        x: arriba.x,
        y: arriba.y,
        width: arriba.width,
        height: abajo.y + abajo.height - arriba.y + 28,
      },
    });
    guardar(pngFicha, nombreCaptura('ficha', idioma));
    await ctx.close();
  }
} finally {
  await navegador?.close();
  apagar();
}
if (fallos.length) {
  console.error(fallos.join('\n'));
  process.exit(1);
}
console.log('Celular sin verificar probado en el panel; capturas en la carpeta privada');
