/* global document */
// C-FLEX-ALTA-POR-EQUIPO (21 dic 2026) — todos los países. Contra un servidor LOCAL propio (nunca el
// sitio de pruebas ni producción), PRUEBA «Empresas Flex» del superadmin y toma las capturas de la
// ayuda interna:
//   empresas-flex-lista-<es|en>  → la lista de empresas con su tarjeta y el formulario
//   empresas-flex-ficha-<es|en>  → la ficha con la invitación del dueño pendiente
//   empresas-flex-dueno-<es|en>  → la página que abre el dueño desde su correo
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// C-CAPTURAS-POR-IDIOMA: en español, una importadora con su centro en Valencia (Venezuela); en inglés,
// una de Estados Unidos con su centro en Novi (Michigan).
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8797 node scripts/recorrido/capturas-empresas-flex.mjs
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada; claves es/en propias */
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = process.env.PUERTO_CAMPANA ?? '8797';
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

// Cada idioma con SUS ejemplos (C-CAPTURAS-POR-IDIOMA). Nombres y correos inventados.
const L = {
  es: {
    locale: 'es-US',
    alta: {
      empresa: {
        nombre: 'Importadora Andina',
        razonSocial: 'Importadora Andina, C.A.',
        pais: 'VE',
        moneda: 'USD',
        numeroFiscal: '',
        direccionFiscal: 'Av. Bolívar Norte, Valencia, Carabobo',
        representante: 'Carmen Rojas',
        telefono: '',
      },
      centro: {
        nombre: 'Centro Valencia',
        direccion: 'Zona Industrial Castillito, Valencia, Carabobo',
        ciudad: 'Valencia',
      },
      dueno: { nombre: 'Carmen Rojas', correo: 'carmen@importadora-andina.example.com' },
      idioma: 'es',
    },
    lista: 'Empresas Flex',
    buscar: 'Buscar por nombre, razón social o número fiscal',
    pendiente: 'Mandar de nuevo la invitación',
    dueno: 'Divoox creó la cuenta',
  },
  en: {
    locale: 'en-US',
    alta: {
      empresa: {
        nombre: 'Pacific Trade Imports',
        razonSocial: 'Pacific Trade Imports LLC',
        pais: 'US',
        moneda: 'USD',
        numeroFiscal: '',
        direccionFiscal: '43000 Grand River Ave, Novi, MI 48375',
        representante: 'Jordan Smith',
        telefono: '',
      },
      centro: {
        nombre: 'Novi Warehouse',
        direccion: '43000 Grand River Ave, Novi, MI 48375',
        ciudad: 'Novi',
      },
      dueno: { nombre: 'Jordan Smith', correo: 'jordan@pacifictrade.example.com' },
      idioma: 'en',
    },
    lista: 'Flex businesses',
    buscar: 'Search by name, legal name or tax ID',
    pendiente: 'Send the invitation to',
    dueno: 'Divoox set up',
  },
};
const CRUDO = /\b(restaurantes\.editar|empresa_invitaciones_dueno|pendiente_dueno|undefined|NaN)\b/;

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
  navegador = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});

  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    // Una empresa por idioma, con su invitación pendiente (el correo no sale en el servidor local).
    const creada = await pedir('POST', '/datos/admin/flex/empresas', T.alta, token).catch(
      async (e) => {
        if (!/409/.test(String(e))) throw e;
        return null;
      },
    );
    const lista = await pedir('GET', '/datos/admin/flex/empresas', undefined, token);
    const empresa =
      creada?.empresa ?? lista.empresas.find((x) => x.nombre === T.alta.empresa.nombre);
    if (!empresa) throw new Error(`${idioma}: no se creó la empresa`);
    // El enlace del dueño solo viaja por correo: para la captura se fija uno conocido en la base.
    const enlace = randomBytes(24).toString('base64url');
    const huella = createHash('sha256').update(enlace).digest('hex');
    await sql(
      `UPDATE empresa_invitaciones_dueno SET token_hash = '${huella}' WHERE empresa_id = '${empresa.id}' AND estado = 'pendiente'`,
    );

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
    const mirar = async (nombre, elemento) => {
      await s.addStyleTag({
        content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
      });
      await espera(500);
      const texto = await s.evaluate(() => document.body.innerText);
      const crudo = CRUDO.exec(texto);
      if (crudo) fallos.push(`${idioma} ${nombre}: texto crudo en pantalla: ${crudo[0]}`);
      const png = join(ORIGINALES_PRIVADAS, `empresas-flex-${nombre}-${idioma}.png`);
      await (elemento ?? s).screenshot({ path: png, ...(elemento ? {} : { fullPage: false }) });
      guardar(png, `empresas-flex-${nombre}-${idioma}`);
    };

    await s.goto(`/panel/${ruta}/flex-businesses`);
    await s
      .getByText(T.alta.empresa.nombre)
      .first()
      .waitFor({ timeout: 60_000 })
      .catch(async (e) => {
        console.error(`URL: ${s.url()}`);
        console.error((await s.evaluate(() => document.body.innerText)).slice(0, 1500));
        throw e;
      });
    // Cada idioma muestra solo SU empresa de ejemplo (C-CAPTURAS-POR-IDIOMA).
    await s.getByRole('searchbox', { name: T.buscar }).fill(T.alta.empresa.nombre);
    await espera(800);
    const otra = idioma === 'es' ? L.en.alta.empresa.nombre : L.es.alta.empresa.nombre;
    if (await s.getByText(otra).count()) fallos.push(`${idioma}: la lista muestra ${otra}`);
    if (!(await s.getByRole('heading', { name: T.lista }).count()))
      fallos.push(`${idioma}: no sale el título «${T.lista}»`);
    await mirar('lista');

    await s.goto(`/panel/${ruta}/flex-businesses/${empresa.id}`);
    await s.getByRole('button', { name: T.pendiente }).waitFor({ timeout: 30_000 });
    await mirar('ficha');

    // El dueño, sin sesión, abre su enlace.
    const dueno = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1280, height: 900 },
      deviceScaleFactor: 1,
      locale: T.locale,
    });
    await dueno.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    const d = await dueno.newPage();
    d.on('pageerror', (e) => fallos.push(`${idioma} dueño: ${e.message}`));
    await d.goto(`/panel/business/owner/${enlace}`);
    await d.getByText(T.dueno).first().waitFor({ timeout: 30_000 });
    const correo = await d.locator('input[type="email"]').first().inputValue();
    if (correo !== T.alta.dueno.correo)
      fallos.push(`${idioma}: el correo del dueño no viene escrito (${correo})`);
    await espera(500);
    const png = join(ORIGINALES_PRIVADAS, `empresas-flex-dueno-${idioma}.png`);
    await d.screenshot({ path: png });
    guardar(png, `empresas-flex-dueno-${idioma}`);
    await dueno.close();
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
console.log('Empresas Flex probada en el panel; capturas en la carpeta privada');
