/* global document */
// C-PRUEBA-TIMBRE (17 dic 2026) — todos los países. Contra un servidor LOCAL propio (nunca el sitio de
// pruebas ni producción), PRUEBA la tarjeta «Probar timbre de la zona» de Operación de ciudad y toma las
// capturas de la ayuda interna:
//   prueba-timbre-boton-<es|en>      → la tarjeta antes de probar (todos «sin probar»)
//   prueba-timbre-resultado-<es|en>  → con el resultado por conductor (me llegó, sin respuesta, sin aviso, abierta)
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// No manda NINGÚN aviso real: los conductores y sus pruebas se siembran en la base local (nada sale a Expo).
// Comprueba: la tarjeta sale con selector, botón y «Repetir» apagado; el botón pide confirmación y no manda
// hasta que se confirma; el resultado dice cada caso; la consola sin errores y nada crudo en pantalla.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8799 node scripts/recorrido/capturas-prueba-timbre.mjs
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada; claves es/en propias */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = process.env.PUERTO_CAMPANA ?? '8799';
const DIR = join(RAIZ, '.recorrido');
const ZONA = 'US-FL-MIAMI';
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
      'cf-connecting-ip': `10.95.0.${++ip % 250}`,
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
    titulo: 'Probar timbre de la zona',
    probar: 'Probar timbre de la zona',
    repetir: 'Repetir solo a los que faltan',
    me: 'Me llegó',
    sinRespuesta: 'No respondió',
    sinAviso: 'Sin aviso registrado',
  },
  en: {
    locale: 'en-US',
    titulo: 'Test the zone’s ring',
    probar: 'Test the zone’s ring',
    repetir: 'Repeat only to those missing',
    me: 'Got it',
    sinRespuesta: 'No response',
    sinAviso: 'No notification on file',
  },
};
const CRUDO =
  /\b(repartidores\.editar|monitoreo\.ver|prueba-timbre|prueba_timbre|aviso_llego|sin_respuesta|sin_aviso|aviso_fallo|sin_probar|undefined|null|NaN)\b/;

// Conductores de muestra (nombres neutros). Cada uno con su teléfono (versión y canal de ofertas).
const CONDUCTORES = [
  { nombre: 'Daniel Rivera', version: '27.1.0', telefono: true },
  { nombre: 'Laura Gómez', version: '27.0.0', telefono: true },
  { nombre: 'Marcos Ortiz', version: '26.9.0', telefono: false },
  { nombre: 'Sofía Herrera', version: '27.1.0', telefono: true },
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

  // Los conductores de muestra: cuentas reales del servidor local, puestas en Miami con Moto activo.
  const ids = [];
  for (const [i, c] of CONDUCTORES.entries()) {
    const r = await pedir('POST', '/datos/cuentas/registro', {
      nombre: c.nombre,
      correo: `timbre.${i}@captura.test`,
      clave: DATOS.clave,
      rol: 'cliente',
      idioma: 'es',
    });
    ids.push(r.usuario?.id ?? r.id);
  }
  const adminId = (await sql(`SELECT id FROM usuarios WHERE correo = '${DATOS.correoEquipo}'`))
    .results?.[0]?.id;
  const lista = ids.map((x) => `'${x}'`).join(',');
  await sql(`UPDATE usuarios SET rol = 'repartidor' WHERE id IN (${lista})`);
  // Aquí se prueba la tarjeta, no el alta del conductor: los requisitos de Moto se quitan de ESTA base local.
  await sql("DELETE FROM servicio_requisitos WHERE servicio_id = 'moto'");
  for (const [i, id] of ids.entries()) {
    await sql(
      `INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id) VALUES ('${id}', ${i === 2 ? 0 : 1}, 25.7617, -80.1918, datetime('now'), '${ZONA}') ON CONFLICT(usuario_id) DO UPDATE SET conectado = excluded.conectado, zona_id = excluded.zona_id`,
    );
    await sql(
      `INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES ('${id}', 'moto', 1) ON CONFLICT DO NOTHING`,
    );
    await sql(
      `INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en) VALUES ('${id}', 'moto', 'aprobada', '${adminId}', datetime('now')) ON CONFLICT DO NOTHING`,
    );
    if (CONDUCTORES[i].telefono)
      await sql(
        `INSERT INTO dispositivos (token, usuario_id, plataforma, app, version, capacidades) VALUES ('ExponentPushToken[captura-${i}]', '${id}', 'android', 'repartidor', '${CONDUCTORES[i].version}', 'ofertas-bucle')`,
      );
  }
  navegador = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});

  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    await sql('DELETE FROM pruebas_timbre');
    await sql("DELETE FROM auditoria_admin WHERE accion = 'conductor.prueba_timbre'");
    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1700, height: 1200 },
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
    await s.goto(`/panel/${ruta}/city-operations`);
    const tarjeta = s.locator('section.prueba-timbre');
    await tarjeta.waitFor({ timeout: 60_000 }).catch(async (e) => {
      await s.screenshot({ path: join(DIR, `prueba-timbre-fallo-${idioma}.png`), fullPage: true });
      console.error((await s.evaluate(() => document.body.innerText)).slice(0, 1500));
      throw e;
    });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await tarjeta.scrollIntoViewIfNeeded();
    await espera(800);

    // 1) La tarjeta antes de probar: botón visible, «Repetir» apagado, los cuatro conductores sin probar.
    let texto = await tarjeta.innerText();
    if (!texto.includes(T.probar)) fallos.push(`${idioma}: no sale el botón de probar`);
    if (!(await s.getByRole('button', { name: T.repetir }).isDisabled()))
      fallos.push(`${idioma}: «Repetir» debía estar apagado antes de probar`);
    for (const c of CONDUCTORES)
      if (!texto.includes(c.nombre)) fallos.push(`${idioma}: falta ${c.nombre} en la lista`);
    let crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en la tarjeta: ${crudo[0]}`);
    let png = join(ORIGINALES_PRIVADAS, `prueba-timbre-boton-${idioma}.png`);
    await tarjeta.screenshot({ path: png });
    guardar(png, `prueba-timbre-boton-${idioma}`);

    // 2) El botón pide confirmación y NO manda nada hasta que se confirma.
    await s.getByRole('button', { name: T.probar, exact: true }).click();
    await s.getByTestId('prueba-confirmar').waitFor({ timeout: 20_000 });
    const antes = Number(
      (await sql('SELECT COUNT(*) AS n FROM pruebas_timbre')).results?.[0]?.n ?? -1,
    );
    if (antes !== 0) fallos.push(`${idioma}: mandó la prueba sin confirmar (${antes})`);

    // 3) El resultado por conductor, sembrado (sin avisos reales): uno confirmó, uno no respondió, uno
    //    sin teléfono (sin aviso) y uno con la prueba abierta ahora.
    const [a, b, c, d] = ids;
    const fila = (id, conductor, extra) =>
      sql(
        `INSERT INTO pruebas_timbre (id, tanda, zona_id, servicio_id, conductor_id, creada_en, expira_en, creada_por, aviso_estado, version_app, canal_ofertas, vista_en, respuesta, respondida_en, segundos) VALUES ('${id}', 'tanda-captura', '${ZONA}', 'moto', '${conductor}', ${extra})`,
      );
    await fila(
      'ptb_captura_a',
      a,
      "datetime('now','-3 minutes'), datetime('now','-2 minutes','-25 seconds'), NULL, 'enviado', '27.1.0', 1, datetime('now','-2 minutes','-50 seconds'), 'aceptada', datetime('now','-2 minutes','-48 seconds'), 12",
    );
    await fila(
      'ptb_captura_b',
      b,
      "datetime('now','-3 minutes'), datetime('now','-2 minutes','-25 seconds'), NULL, 'enviado', '27.0.0', 1, NULL, NULL, NULL, NULL",
    );
    await fila(
      'ptb_captura_c',
      c,
      "datetime('now','-3 minutes'), datetime('now','-2 minutes','-25 seconds'), NULL, 'sin_telefono', NULL, 0, NULL, NULL, NULL, NULL",
    );
    await fila(
      'ptb_captura_d',
      d,
      "datetime('now'), datetime('now','+25 minutes'), NULL, 'enviado', '27.1.0', 1, NULL, NULL, NULL, NULL",
    );
    await s.reload();
    await tarjeta.waitFor({ timeout: 60_000 });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await s.getByText(T.me).first().waitFor({ timeout: 30_000 });
    await tarjeta.scrollIntoViewIfNeeded();
    await espera(800);
    texto = await tarjeta.innerText();
    if (!texto.includes(T.me)) fallos.push(`${idioma}: no dice «${T.me}»`);
    if (!texto.includes(T.sinRespuesta)) fallos.push(`${idioma}: no dice «${T.sinRespuesta}»`);
    if (!texto.includes(T.sinAviso)) fallos.push(`${idioma}: no dice «${T.sinAviso}»`);
    for (const v of ['27.1.0', '27.0.0'])
      if (!texto.includes(v)) fallos.push(`${idioma}: no sale la versión ${v}`);
    crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en el resultado: ${crudo[0]}`);
    if (await s.getByRole('button', { name: T.repetir }).isDisabled())
      fallos.push(`${idioma}: «Repetir» debía poder usarse con conductores sin respuesta`);
    png = join(ORIGINALES_PRIVADAS, `prueba-timbre-resultado-${idioma}.png`);
    await tarjeta.screenshot({ path: png });
    guardar(png, `prueba-timbre-resultado-${idioma}`);
    await ctx.close();
  }
  await sql('DELETE FROM pruebas_timbre');
} finally {
  await navegador?.close();
  apagar();
}
if (fallos.length) {
  console.error(fallos.join('\n'));
  process.exit(1);
}
console.log('Prueba de timbre probada en el panel; capturas en la carpeta privada');
