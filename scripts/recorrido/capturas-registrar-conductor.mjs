/* global document, getComputedStyle */
// C-ALTA-EQUIPO (29 nov 2026, prueba piloto) — todos los países. Contra un servidor LOCAL propio (nunca
// el sitio de pruebas ni producción), PRUEBA «Registrar conductor» del panel de punta a punta con el
// navegador (escribir, subir las fotos, marcar el consentimiento, registrar) y toma las capturas de la
// ayuda interna:
//   alta-equipo-formulario-<es|en>     → el formulario lleno, antes de registrar
//   alta-equipo-listo-<es|en>          → «Cuenta creada y aprobada» con la luz
//   alta-equipo-entrar-driver-<es|en>  → la página de la contraseña nueva terminada con el correo para
//                                        Driver (C-ALTA-EQUIPO-PUENTE; las respuestas del código van
//                                        simuladas en el navegador: la pantalla es la real)
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// Comprueba: la cuenta queda aprobada en la base, «Ver su ficha» abre la ficha (no «no existe»), la
// consola sin errores y que a 375 px el formulario no se desborda.
// En español, El Vigía; en inglés, Novi (Estados Unidos). Datos neutros.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8797 node scripts/recorrido/capturas-registrar-conductor.mjs
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
      'cf-connecting-ip': `10.87.0.${++ip % 250}`,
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

// Fotos neutras de verdad (rectángulos grises), una por casilla.
const FOTO = join(DIR, 'foto-neutra.jpg');
writeFileSync(
  FOTO,
  execFileSync('python3', [
    '-c',
    `import io,sys
from PIL import Image, ImageDraw
i = Image.new('RGB', (480, 320), (226, 229, 234))
d = ImageDraw.Draw(i)
d.rectangle((60, 150, 420, 230), fill=(160, 166, 175))
d.ellipse((70, 210, 150, 290), fill=(120, 126, 135))
d.ellipse((330, 210, 410, 290), fill=(120, 126, 135))
b = io.BytesIO(); i.save(b, 'JPEG', quality=85); sys.stdout.buffer.write(b.getvalue())`,
  ]),
);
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
    zona: {
      id: 'VE-MER-ELVIGIA',
      nombre: 'El Vigía',
      lat: 8.6136,
      lng: -71.6566,
      radioKm: 15,
      zonaHoraria: 'America/Caracas',
    },
    datos: {
      nombre: 'Carlos Méndez Ejemplo',
      telefono: '04241230000',
      fechaNacimiento: '1995-04-12',
      cedula: '20123456',
      marca: 'Motos Ejemplo',
      modelo: 'M150',
      color: 'Azul',
      anio: '2023',
      placa: 'AB1C23D',
    },
    abrir: 'Registrar conductor',
    registrar: 'Registrar y aprobar',
    verFicha: 'Ver su ficha',
    olvide: '/es/forgot-password',
  },
  en: {
    locale: 'en-US',
    zona: {
      id: 'US-MI-NOVI-PRUEBAS',
      nombre: 'Novi',
      lat: 42.4806,
      lng: -83.4755,
      radioKm: 15,
      zonaHoraria: 'America/Detroit',
    },
    datos: {
      nombre: 'James Wilson Example',
      telefono: '2485550100',
      fechaNacimiento: '1994-06-20',
      cedula: 'W1234567',
      marca: 'Example Motors',
      modelo: 'M150',
      color: 'Black',
      anio: '2023',
      placa: 'JKL4321',
      placaEstado: 'MI',
    },
    abrir: 'Register driver',
    registrar: 'Register and approve',
    verFicha: 'Open their profile',
    olvide: '/forgot-password',
  },
};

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
    const z = T.zona;
    // La ciudad local con Moto disponible y su tarifa (así el panel la lista en «Ciudad»).
    await sql(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES ('${z.id}', '${z.nombre}', '${idioma === 'es' ? 'VE' : 'US'}', 'USD', '${z.zonaHoraria}', ${z.lat}, ${z.lng}, ${z.radioKm}, 1)`,
    );
    await sql("UPDATE servicios SET estado = 'disponible' WHERE id = 'moto'");
    await sql(
      `INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES ('moto', '${z.id}', 'disponible')
       ON CONFLICT DO UPDATE SET estado = 'disponible'`,
    );
    await pedir(
      'POST',
      '/datos/admin/viajes/tarifas',
      {
        servicio: 'moto',
        zona: z.id,
        tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 700 },
        dePrueba: false,
        motivo: 'Capturas de la guía de Registrar conductor (servidor local)',
      },
      token,
    ).catch((x) => console.log(`tarifa ${z.id}: ${x.message}`));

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

    await s.goto(`/panel/${ruta}/drivers`);
    await s.getByTestId('abrir-registrar-conductor').click({ timeout: 60_000 });
    const f = s.locator('form.registrar-conductor');
    for (const [c, v] of Object.entries(T.datos)) {
      if (c === 'placaEstado') continue;
      await f.locator(`input[name="${c}"]`).fill(v);
    }
    await f.getByRole('combobox').selectOption(z.id);
    if (T.datos.placaEstado) await f.locator('input[name="placaEstado"]').fill(T.datos.placaEstado);
    const entradas = f.locator('input[type="file"]');
    const n = await entradas.count();
    for (let i = 0; i < n; i++) await entradas.nth(i).setInputFiles(FOTO);
    await f.locator('input[type="checkbox"]').check();
    // La cabecera fija no tapa el recorte del formulario.
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await espera(800);
    let png = join(ORIGINALES_PRIVADAS, `alta-equipo-formulario-${idioma}.png`);
    await f.screenshot({ path: png });
    guardar(png, `alta-equipo-formulario-${idioma}`);

    // A 375 px el formulario no se desborda.
    await s.setViewportSize({ width: 375, height: 812 });
    await espera(600);
    const ancho = await s.evaluate(() => document.documentElement.scrollWidth);
    if (ancho > 380) {
      const culpables = await s.evaluate(() => {
        const recortado = (e) => {
          for (let a = e.parentElement; a; a = a.parentElement)
            if (['auto', 'hidden', 'scroll', 'clip'].includes(getComputedStyle(a).overflowX))
              return true;
          return false;
        };
        return [...document.querySelectorAll('body *')]
          .filter((e) => e.getBoundingClientRect().right > 380 && !recortado(e))
          .slice(0, 8)
          .map(
            (e) =>
              `${e.tagName}.${String(e.className).slice(0, 40)} «${(e.textContent ?? '').slice(0, 30)}»`,
          );
      });
      fallos.push(`${idioma}: se desborda a 375 px (${ancho}): ${culpables.join(' | ')}`);
    }
    await s.setViewportSize({ width: 1280, height: 900 });

    await f.getByRole('button', { name: T.registrar }).click();
    const hecho = s.getByTestId('registro-hecho');
    try {
      await hecho.waitFor({ timeout: 30_000 });
    } catch {
      const error = await s
        .locator('.error-campo')
        .textContent()
        .catch(() => '');
      fallos.push(`${idioma}: no se registró (${error})`);
      await ctx.close();
      continue;
    }
    await espera(800);
    png = join(ORIGINALES_PRIVADAS, `alta-equipo-listo-${idioma}.png`);
    await hecho.screenshot({ path: png });
    guardar(png, `alta-equipo-listo-${idioma}`);
    const fila = await sql(
      `SELECT u.id, u.correo, u.alta_equipo_por AS alta,
              (SELECT estado FROM kyc k WHERE k.usuario_id = u.id) AS kyc,
              (SELECT estado FROM vehiculos v WHERE v.conductor_id = u.id LIMIT 1) AS moto
         FROM usuarios u WHERE u.nombre = '${T.datos.nombre}'`,
    );
    const txt = JSON.stringify(fila);
    console.log(`${idioma}: ${txt}`);
    if (!/"kyc":"aprobad/.test(txt) || !/"moto":"aprobad/.test(txt))
      fallos.push(`${idioma}: la identidad o la moto no quedó aprobada`);

    // «Ver su ficha» abre la ficha (antes llevaba a una dirección que no existía).
    await s.getByRole('button', { name: T.verFicha }).click();
    await s.getByTestId('detalle-conductor').waitFor({ timeout: 30_000 });
    console.log(`${idioma}: «${T.verFicha}» abre la ficha`);
    const correo = (/"correo":"([^"]+)"/.exec(txt) ?? [])[1] ?? '';

    // C-ALTA-EQUIPO-PUENTE: la página de la contraseña nueva le dice con qué entrar en Driver.
    const o = await ctx.newPage();
    await o.route('**/datos/cuentas/recuperar/codigo', (r) =>
      r.fulfill({ json: { ok: true, mensaje: '', venceEnMinutos: 5 } }),
    );
    await o.route('**/datos/cuentas/recuperar/verificar', (r) =>
      r.fulfill({
        json: {
          ok: true,
          cuentas: [
            {
              pase: 'pase-local',
              rol: 'repartidor',
              nombre: 'Carlos',
              correo: null,
              entrarCon: correo,
            },
          ],
        },
      }),
    );
    await o.route('**/datos/cuentas/restablecer', (r) => r.fulfill({ json: { ok: true } }));
    await o.goto(T.olvide);
    await o.getByTestId('pais-telefono').selectOption(idioma === 'es' ? 'VE' : 'US');
    await o
      .getByLabel(idioma === 'es' ? 'Celular' : 'Cell phone')
      .first()
      .fill(T.datos.telefono);
    await o
      .getByRole('button', { name: idioma === 'es' ? 'Mandarme el código' : /Send me the code/ })
      .click();
    await o.getByLabel(idioma === 'es' ? 'Código de 6 números' : /6-digit code/).fill('123456');
    await o
      .getByRole('button', { name: idioma === 'es' ? 'Verificar el código' : /Verify the code/ })
      .click();
    await o
      .getByLabel(idioma === 'es' ? 'Contraseña nueva' : 'New password')
      .fill('Clave-Local-2026');
    await o
      .getByLabel(idioma === 'es' ? 'Repite la contraseña' : 'Repeat the password')
      .fill('Clave-Local-2026');
    await o
      .getByRole('button', { name: idioma === 'es' ? 'Guardar contraseña' : 'Save password' })
      .click();
    const listo = o.getByTestId('recuperar-listo');
    await listo.waitFor({ timeout: 20_000 });
    if (!(await o.getByTestId('entrar-con-driver').textContent())?.includes(correo))
      fallos.push(`${idioma}: la página no muestra el correo para Driver`);
    png = join(ORIGINALES_PRIVADAS, `alta-equipo-entrar-driver-${idioma}.png`);
    await o.locator('main').screenshot({ path: png });
    guardar(png, `alta-equipo-entrar-driver-${idioma}`);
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
console.log('«Registrar conductor» probado de punta a punta; capturas en la carpeta privada');
