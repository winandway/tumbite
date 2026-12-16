/* global document */
// C-MEDIDOR-BASES (F0-4, 16 dic 2026) — todos los países. Contra un servidor LOCAL propio (nunca el
// sitio de pruebas ni producción), PRUEBA el medidor de las bases en el panel y toma las capturas de
// la ayuda interna:
//   medidor-bases-resumen-<es|en> → la tarjeta «Capacidad de las bases» del Resumen
//   medidor-bases-topes-<es|en>   → la tarjeta «Topes del medidor» de Configuración, recién guardada
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// Comprueba: el reloj mide la base y deja la fila de la hora; el Resumen muestra los conductores en
// línea contra su tope con su estado en palabras; guardar los topes los deja en la base con su
// auditoría y el servidor los devuelve; la consola sin errores y nada crudo en la pantalla.
// Los topes son de ejemplo, solo para la foto: los de verdad los pone el equipo en Configuración.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8799 node scripts/recorrido/capturas-medidor-bases.mjs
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
const conSecreto = { 'x-reloj-secreto': DATOS.relojSecreto };
const sql = (s) =>
  pedir('POST', '/datos/interno/diagnostico/sql', { sql: s }, undefined, conSecreto);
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

// Conductores de ejemplo con el interruptor encendido y señal reciente (solo en la base local).
const EN_LINEA = 12;
// Topes de ejemplo para la foto: dejan todo en «Bien» (por debajo del 70 %).
const TOPES = { conductores: 40, viajesHora: 400, cuentas: 5000, tamanoGb: 7 };
const L = {
  es: {
    locale: 'es-US',
    resumen: 'Capacidad de las bases',
    central: 'Base central',
    conductores: 'Conductores en línea',
    bien: 'Bien',
    estadoOk: 'Todo por debajo del 70 % de sus topes',
    topes: 'Topes del medidor',
    guardar: 'Guardar topes',
    guardado: 'Guardado.',
  },
  en: {
    locale: 'en-US',
    resumen: 'Database capacity',
    central: 'Central database',
    conductores: 'Drivers online',
    bien: 'Fine',
    estadoOk: 'Everything is below 70 % of its limits',
    topes: 'Meter limits',
    guardar: 'Save limits',
    guardado: 'Saved.',
  },
};
const CRUDO =
  /\b(monitoreo\.ver|config\.editar|config\.ver|medidor_topes|medidor_bases|capacity-meter|viajesHora|tamanoGb|undefined|null|NaN)\b/;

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

  // Conductores en línea de ejemplo y los topes de la foto.
  await sql("DELETE FROM repartidores WHERE usuario_id LIKE 'medido-%'");
  for (let i = 0; i < EN_LINEA; i++) {
    await sql(
      `INSERT OR IGNORE INTO usuarios (id, correo, nombre, rol, clave_hash)
       VALUES ('medido-${i}', 'medido-${i}@ejemplo.com', 'Conductor de ejemplo', 'repartidor', 'x')`,
    );
    await sql(
      `INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en)
       VALUES ('medido-${i}', 1, 42.48, -83.47, datetime('now', '-30 seconds'))`,
    );
  }
  await pedir('PUT', '/datos/admin/medidor/topes', TOPES, token);

  // Una vuelta del reloj: mide la base, guarda la fila de la hora y decide el estado.
  const vuelta = await pedir('POST', '/datos/reloj', undefined, undefined, conSecreto);
  if (vuelta.pausado) throw new Error('el reloj local está en pausa: no se puede medir');
  const fila = (
    await sql(
      "SELECT conductores, cuentas FROM medidor_bases WHERE base = 'central' ORDER BY hora DESC LIMIT 1",
    )
  ).results?.[0];
  if (!fila) fallos.push('el reloj no dejó la fila de la hora');
  else if (Number(fila.conductores) < EN_LINEA)
    fallos.push(`la fila guardó ${fila.conductores} conductores de ${EN_LINEA}`);
  const estado = (await sql("SELECT estado FROM alertas_canario WHERE pieza = 'capacidad'"))
    .results?.[0]?.estado;
  if (estado !== 'ok') fallos.push(`el medidor quedó en «${estado}» y no en «ok»`);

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
    const fallo = (nombre) => async (e) => {
      await s.screenshot({ path: join(DIR, `${nombre}-fallo-${idioma}.png`), fullPage: true });
      console.error((await s.evaluate(() => document.body.innerText)).slice(0, 1500));
      throw e;
    };

    // 1) El Resumen: la base central con sus conductores en línea contra su tope.
    await s.goto(`/panel/${ruta}`);
    const tarjeta = s.getByTestId('medidor-bases');
    await s
      .getByTestId('medidor-central-conductores')
      .waitFor({ timeout: 60_000 })
      .catch(fallo('medidor-resumen'));
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await tarjeta.scrollIntoViewIfNeeded();
    await espera(500);
    let texto = await tarjeta.innerText();
    for (const debe of [T.resumen, T.central, T.conductores, T.bien, T.estadoOk])
      if (!texto.includes(debe)) fallos.push(`${idioma}: el Resumen no dice «${debe}»`);
    const conductores = await s.getByTestId('medidor-central-conductores').innerText();
    if (!conductores.includes(String(EN_LINEA)) || !conductores.includes(String(TOPES.conductores)))
      fallos.push(`${idioma}: los conductores en línea no salen contra su tope: ${conductores}`);
    let crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en el Resumen: ${crudo[0]}`);
    let png = join(ORIGINALES_PRIVADAS, `medidor-bases-resumen-${idioma}.png`);
    await tarjeta.screenshot({ path: png });
    guardar(png, `medidor-bases-resumen-${idioma}`);

    // 2) Configuración: cambiar un tope y guardarlo; queda en la base y el servidor lo devuelve.
    await s.goto(`/panel/${ruta}/configuration`);
    const topes = s.getByTestId('topes-medidor');
    const casilla = s.getByTestId('tope-viajesHora');
    await casilla.waitFor({ timeout: 60_000 }).catch(fallo('medidor-topes'));
    await s.waitForFunction(
      () => !document.querySelector('[data-testid="tope-viajesHora"]')?.hasAttribute('disabled'),
    );
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await topes.scrollIntoViewIfNeeded();
    const nuevo = idioma === 'es' ? 450 : 500;
    await casilla.fill(String(nuevo));
    await topes.getByRole('button', { name: T.guardar }).click();
    await topes.getByRole('status').waitFor({ timeout: 20_000 });
    await espera(400);
    texto = await topes.innerText();
    if (!texto.includes(T.topes)) fallos.push(`${idioma}: no sale «${T.topes}»`);
    if (!texto.includes(T.guardado)) fallos.push(`${idioma}: no dice «${T.guardado}»`);
    crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en los topes: ${crudo[0]}`);
    const servidorTopes = await pedir('GET', '/datos/admin/medidor/topes', undefined, token);
    if (servidorTopes.topes?.viajesHora !== nuevo)
      fallos.push(`${idioma}: el servidor no devuelve el tope guardado (${nuevo})`);
    png = join(ORIGINALES_PRIVADAS, `medidor-bases-topes-${idioma}.png`);
    await topes.screenshot({ path: png });
    guardar(png, `medidor-bases-topes-${idioma}`);
    await ctx.close();
  }
  const auditoria = (
    await sql("SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'medidor.topes'")
  ).results?.[0]?.n;
  if (Number(auditoria) < 3) fallos.push(`la auditoría guardó ${auditoria} cambios de 3`);
} finally {
  await navegador?.close();
  apagar();
}
if (fallos.length) {
  console.error(fallos.join('\n'));
  process.exit(1);
}
console.log('Medidor de las bases probado en el panel; capturas en la carpeta privada');
