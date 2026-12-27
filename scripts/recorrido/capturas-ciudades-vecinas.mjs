/* global document */
// C-CIUDADES-VECINAS (27 dic 2026) — todos los países. Contra un servidor LOCAL propio (nunca el sitio de
// pruebas ni producción), PRUEBA la tarjeta «Ciudades que comparten conductores» de Configuración y toma
// las capturas de la ayuda interna:
//   ciudades-vecinas-tarjeta-<es|en>    → sin parejas (de fábrica)
//   ciudades-vecinas-encendida-<es|en>  → con una pareja encendida y el mensaje verde
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// Comprueba: nace sin parejas, encender guarda los dos sentidos en '1', apagar los deja en '0', la
// auditoría queda, la consola sin errores y nada crudo en la pantalla.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8798 node scripts/recorrido/capturas-ciudades-vecinas.mjs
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
const guardadas = async () =>
  (await sql("SELECT clave, valor FROM config WHERE clave LIKE 'reparto_vecinas:%' ORDER BY clave"))
    .results ?? [];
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
    ninguna: 'Ninguna pareja todavía',
    primera: 'Primera ciudad',
    segunda: 'Segunda ciudad',
    boton: 'Compartir conductores',
    verde: 'ya comparten conductores',
    apagada: 'Cada una por su lado',
    a: { id: 'VE-CAR-VALENCIA', nombre: 'Valencia', pais: 'VE' },
    b: { id: 'VE-GUACARA', nombre: 'Guacara', pais: 'VE' },
  },
  en: {
    locale: 'en-US',
    ninguna: 'No pairs yet',
    primera: 'First city',
    segunda: 'Second city',
    boton: 'Share drivers',
    verde: 'now share drivers',
    apagada: 'Each on its own',
    a: { id: 'US-MI-NOVI', nombre: 'Novi', pais: 'US' },
    b: { id: 'US-MI-DETROIT', nombre: 'Detroit', pais: 'US' },
  },
};
const CRUDO =
  /\b(config\.editar|config\.ver|reparto_vecinas|ciudades-vecinas|undefined|null|NaN)\b/;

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
    await sql("DELETE FROM config WHERE clave LIKE 'reparto_vecinas:%'");
    // Las dos ciudades del ejemplo, si la base local no las trae.
    for (const z of [T.a, T.b])
      await sql(
        `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES ('${z.id}', '${z.nombre}', '${z.pais}', 'USD', 'America/New_York', 0, 0, 1, 1)`,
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
    await s.goto(`/panel/${ruta}/configuration`);
    const tarjeta = s.getByTestId('ciudades-vecinas');
    await tarjeta
      .getByText(T.ninguna)
      .waitFor({ timeout: 60_000 })
      .catch(async (e) => {
        console.error((await s.evaluate(() => document.body.innerText)).slice(0, 1500));
        throw e;
      });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await tarjeta.scrollIntoViewIfNeeded();
    await espera(500);

    const foto = async (nombre) => {
      const crudo = CRUDO.exec(await tarjeta.innerText());
      if (crudo) fallos.push(`${idioma}: código crudo en la tarjeta: ${crudo[0]}`);
      const png = join(ORIGINALES_PRIVADAS, `ciudades-vecinas-${nombre}-${idioma}.png`);
      await tarjeta.screenshot({ path: png });
      guardar(png, `ciudades-vecinas-${nombre}-${idioma}`);
    };
    const valen = async (valor) => {
      const v = await guardadas();
      return v.length === 2 && v.every((x) => x.valor === valor);
    };

    // 1) De fábrica, ninguna pareja.
    await foto('tarjeta');

    // 2) Encender una pareja: los dos sentidos quedan en '1'.
    await tarjeta.getByLabel(T.primera).selectOption(T.a.id);
    await tarjeta.getByLabel(T.segunda).selectOption(T.b.id);
    await tarjeta.getByRole('button', { name: T.boton }).click();
    await tarjeta.getByText(T.verde).waitFor({ timeout: 20_000 });
    const interruptor = tarjeta.getByRole('switch');
    await interruptor.waitFor({ timeout: 20_000 });
    await espera(400);
    if (!(await valen('1')))
      fallos.push(`${idioma}: encendida, la base no guardó los dos sentidos`);
    await foto('encendida');

    // 3) Apagarla: los dos sentidos quedan en '0'.
    await interruptor.click();
    await tarjeta.getByText(T.apagada).waitFor({ timeout: 20_000 });
    if (!(await valen('0'))) fallos.push(`${idioma}: apagada, la base no guardó los dos sentidos`);
    await ctx.close();
  }
  const auditoria = (
    await sql("SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'ciudades_vecinas.cambiar'")
  ).results?.[0]?.n;
  if (Number(auditoria) < 4) fallos.push(`la auditoría guardó ${auditoria} cambios de 4`);
} finally {
  await navegador?.close();
  apagar();
}
if (fallos.length) {
  console.error(fallos.join('\n'));
  process.exit(1);
}
console.log(
  'Ciudades que comparten conductores: probado en el panel; capturas en la carpeta privada',
);
