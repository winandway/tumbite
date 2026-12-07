/* global document */
// C-TICKET-CUENTA, C-TICKET-ESPERA y C-MEJORAR-REDACCION (guía interna support-ticket-account) y
// C-GUIA-CAPTURA-CON-GUION (6 dic 2026, Gerencia) — todos los países. Contra un servidor LOCAL propio
// (nunca el sitio de pruebas ni producción), PRUEBA un ticket de la lista de espera con la cuenta que
// coincide y toma la captura de la ayuda interna:
//   soporte-ticket-cuenta-<es|en> → la franja de la cuenta, «Ya creó su cuenta el …», la etiqueta de
//   la lista de espera y el botón «Mejorar redacción» con una respuesta escrita
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// Datos neutros: «Ana Ejemplo», correos de .test, celular 555 y NINGÚN lugar real: la ciudad es «Tu
// zona» / «Your area» (C-DOCS-SIN-DATOS-REALES, regla de Richard por Gerencia, 6 dic 2026). El guion
// falla si en la captura aparece una ciudad, estado o zona real (la lista fija y las zonas de la base
// local). Nada se escribe al mirar.
// Comprueba: la franja dice «Cliente», la nota de después, la etiqueta, la consola sin errores y nada crudo.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8798 node scripts/recorrido/capturas-soporte-ticket.mjs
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
    ciudad: 'Tu zona',
    cliente: 'Cliente',
    despues: 'Ya creó su cuenta',
    espera: 'Lista de espera',
    mejorar: 'Mejorar redacción',
    respuesta:
      'Hola Ana, gracias por escribirnos. Te avisamos apenas abramos en tu zona. Mientras tanto, tu cuenta ya está lista.',
  },
  en: {
    locale: 'en-US',
    ciudad: 'Your area',
    cliente: 'Customer',
    despues: 'Created their account',
    espera: 'Waitlist',
    mejorar: 'Improve writing',
    respuesta:
      'Hi Ana, thanks for reaching out. We will let you know as soon as we open in your area. In the meantime, your account is all set.',
  },
};
// Ningún lugar real en una captura (C-DOCS-SIN-DATOS-REALES): ciudades, estados y zonas donde
// trabajamos o probamos. Además se suman los nombres de las zonas de la base local.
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
// Palabras sueltas en minúsculas, separadas por un espacio: «en Tu Zona.» → « en tu zona ».
const palabras = (t) => ` ${t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
const lugarReal = (texto, extra) => {
  const t = palabras(texto);
  return [...LUGARES_REALES, ...extra].find((l) => l.length > 2 && t.includes(palabras(l)));
};
const CRUDO = /\b(espera_comensal|tickets|usuarios|undefined|null)\b/;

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
  navegador = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});

  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    // Ana se anotó en la lista de espera de una ciudad sin servicio y creó su cuenta cinco minutos después.
    const correo = `ana.ejemplo.ticket.${idioma}@recorrido.test`;
    const ana = await pedir('POST', '/datos/cuentas/registro', {
      nombre: 'Ana Ejemplo',
      correo,
      clave: DATOS.clave,
      rol: 'cliente',
      idioma,
    });
    const id = ana.usuario.id;
    const tel = idioma === 'es' ? '+13055550131' : '+13055550132';
    await sql(
      `UPDATE usuarios SET telefono = '${tel}', creado_en = '2026-11-28 15:05:00', telefono_verificado_en = '2026-11-28 15:06:00' WHERE id = '${id}'`,
    );
    const ticket = `ticket-ayuda-espera-${idioma}`;
    await sql(`DELETE FROM ticket_mensajes WHERE ticket_id = '${ticket}'`);
    await sql(`DELETE FROM tickets WHERE id = '${ticket}'`);
    await sql(`INSERT INTO tickets (id, codigo, tipo, estado, nombre, correo, ciudad, idioma, asunto, creado_en, actualizado_en)
      VALUES ('${ticket}', 'ejemplo0${idioma === 'es' ? '1' : '2'}00000000000000000000000000000000', 'espera_comensal', 'abierto',
        'Ana Ejemplo', '${correo}', '${T.ciudad}', '${idioma}', '${T.espera} · ${T.ciudad}',
        '2026-11-28 15:00:00', '2026-11-28 15:00:00')`);
    await sql(`INSERT INTO ticket_mensajes (id, ticket_id, autor, texto, creado_en)
      VALUES ('tm-ayuda-espera-${idioma}', '${ticket}', 'persona', '${T.espera} · ${T.ciudad}', '2026-11-28 15:00:00')`);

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

    await s.goto(`/panel/${ruta}/tickets/${ticket}`);
    const seccion = s.locator('section.super.ticket');
    await s
      .getByTestId('ticket-cuenta')
      .waitFor({ timeout: 60_000 })
      .catch(async (e) => {
        await s.screenshot({ path: join(DIR, `ticket-fallo-${idioma}.png`), fullPage: true });
        console.error(`URL: ${s.url()}`);
        console.error((await s.evaluate(() => document.body.innerText)).slice(0, 1500));
        throw e;
      });
    await s.locator('section.super.ticket textarea').fill(T.respuesta);
    await s.addStyleTag({
      content:
        'header, .pd-cabecera, [class*="cabecera"] { position: static !important; } .alarma-activar { display: none !important; }',
    });
    await espera(500);
    const texto = await seccion.innerText();
    if ((await s.getByTestId('ticket-cuenta').getAttribute('data-cuenta')) !== 'si')
      fallos.push(`${idioma}: la franja no encontró la cuenta`);
    for (const debe of [T.cliente, T.despues, T.espera, T.mejorar, T.ciudad])
      if (!texto.includes(debe)) fallos.push(`${idioma}: no dice «${debe}»`);
    const lugar = lugarReal(texto, zonas);
    if (lugar) fallos.push(`${idioma}: la captura nombra un lugar real: ${lugar}`);
    const crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en pantalla: ${crudo[0]}`);
    const png = join(ORIGINALES_PRIVADAS, `soporte-ticket-cuenta-${idioma}.png`);
    await seccion.screenshot({ path: png });
    guardar(png, `soporte-ticket-cuenta-${idioma}`);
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
console.log('Ticket de soporte probado en el panel; capturas en la carpeta privada');
