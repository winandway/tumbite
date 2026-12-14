/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y llaves de idioma fijas «es» y «en» */
// C-CAMBIAR-CLAVE-APPS y C-CLAVE-FACIL-PRUEBA (14 dic 2026, orden de Richard por Gerencia) — todos los
// países. Prueba EN PANTALLA, con las apps web reales (/driver y /app) y el panel contra el servidor
// LOCAL del recorrido (.recorrido; antes: node scripts/recorrido/preparar.mjs). Cada paso se comprueba:
//   1. Divoox Driver: Cuenta → «Cambiar contraseña» → la hoja → «Listo»; después entra con la nueva.
//   2. La app de Divoox: la tarjeta «Cambiar contraseña» en Cuenta.
//   3. El superadmin (ayuda interna, fuera del repo): «Poner contraseña fácil» en una cuenta de prueba.
// Español con nombres hispanos; inglés con nombres de Estados Unidos (C-CAPTURAS-POR-IDIOMA). Correos
// de ejemplo y sin ciudades a la vista (C-DOCS-SIN-DATOS-REALES).
//   → docs/capturas/cambiar-clave/<nombre>-<es|en>.png
//   → apps/panel/public/docs/recorrido-cambiar-clave-<nombre>-<es|en>.webp (Docs públicos)
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas}/clave-facil-<nombre>-<es|en> (ayuda interna)
// Uso: node scripts/recorrido/capturas-cambiar-clave.mjs
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
// Otra sesión puede tener el puerto del recorrido ocupado: RECORRIDO_URL elige otro (mismo estado).
const URL = process.env.RECORRIDO_URL ?? DATOS.url;
const SALIDA = join(RAIZ, 'docs', 'capturas', 'cambiar-clave');
const DOCS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
for (const d of [SALIDA, DOCS, ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS])
  mkdirSync(d, { recursive: true });
// En español, una ciudad de habla hispana; en inglés, una de Estados Unidos (C-CAPTURAS-POR-IDIOMA).
const LUGARES = {
  es: {
    pais: 'VE',
    estado: 'L',
    municipio: 'Alberto Adriani',
    ciudad: 'El Vigía',
    lugarId: 'gn:3830307',
    lat: 8.6227,
    lng: -71.6514,
  },
  en: {
    pais: 'US',
    estado: 'FL',
    municipio: null,
    ciudad: 'Miami',
    lugarId: 'gn:4164138',
    lat: 25.774,
    lng: -80.194,
  },
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const huella = (t) => createHash('sha256').update(t).digest('hex');
const sufijo = Date.now().toString(36);
const NUEVA = { es: 'nueva-clave-2026', en: 'new-password-2026' };

const servidor = spawn(
  'npx',
  [
    'wrangler',
    'dev',
    '-c',
    '.recorrido/wrangler.jsonc',
    '--port',
    new globalThis.URL(URL).port,
    '--persist-to',
    '.recorrido/estado',
  ],
  { cwd: RAIZ, stdio: 'ignore', detached: true },
);

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.88.${Math.floor(++ip / 250) % 250}.${ip % 250}`,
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
function comprobar(cond, paso, evidencia) {
  if (!cond) throw new Error(`FALLA ${paso}: ${evidencia}`);
  console.log(`  ✓ ${paso}: ${evidencia}`);
}

const L = {
  es: { locale: 'es-US', conductor: 'Laura Pérez', cliente: 'Daniel Rojas' },
  en: { locale: 'en-US', conductor: 'Jamie Lee', cliente: 'Taylor Brooks' },
};

function webp(origen, destino) {
  execFileSync('cwebp', ['-quiet', '-q', '82', '-resize', '540', '0', origen, '-o', destino]);
}

let navegador;
try {
  for (let i = 0; ; i++) {
    if (
      await fetch(`${URL}/datos/salud`).then(
        () => true,
        () => false,
      )
    )
      break;
    if (i > 90) throw new Error('el servidor local no encendió');
    await espera(2_000);
  }
  navegador = await chromium.launch();
  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    console.log(`— ${idioma}`);
    const crear = async (nombre, rol, app) => {
      // Correo de ejemplo con el nombre de la persona, del dominio de ejemplo de cada idioma.
      const usuario = nombre
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z]+/g, '.');
      const correo = `${usuario}.${sufijo}@${idioma === 'en' ? 'example.com' : 'ejemplo.com'}`;
      const r = await pedir(
        'POST',
        '/datos/cuentas/registro',
        { nombre, correo, clave: DATOS.clave, rol, idioma, lugar: LUGARES[idioma] },
        undefined,
        { 'x-tumbite-app': `${app}/0.1.70 web` },
      );
      await sql(
        `UPDATE usuarios SET correo_confirmado_en = datetime('now'), telefono_verificado_en = datetime('now') WHERE id = '${r.usuario.id}'`,
      );
      await sql(
        `UPDATE sesiones SET expira_en = datetime('now', '+90 minutes') WHERE id = '${huella(r.token)}'`,
      );
      return { token: r.token, id: r.usuario.id, correo };
    };
    const movil = async (token, id) => {
      const ctx = await navegador.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        baseURL: URL,
        locale: T.locale,
      });
      await ctx.addInitScript(
        ([pase, u, i]) => {
          localStorage.clear();
          localStorage.setItem('tumbite.idioma', i);
          localStorage.setItem('tumbite.sesion', pase);
          localStorage.setItem(`divoox.permisos.${u}`, '1');
          localStorage.setItem(`divoox.lugar-preguntado.${u}`, '1');
          localStorage.setItem('divoox:anuncio-interno:flota-pesada-2027', '2999-12-31');
        },
        [token, id, idioma],
      );
      return ctx;
    };
    const foto = async (p, nombre) => {
      await espera(700);
      const png = join(SALIDA, `${nombre}-${idioma}.png`);
      await p.screenshot({ path: png });
      webp(png, join(DOCS, `recorrido-cambiar-clave-${nombre}-${idioma}.webp`));
      console.log(`  → recorrido-cambiar-clave-${nombre}-${idioma}.webp`);
    };

    // 1. Divoox Driver.
    const conductor = await crear(T.conductor, 'repartidor', 'repartidor');
    await pedir(
      'POST',
      '/datos/conductor/aviso-ia',
      // La versión vigente del aviso: con la vieja, la app lo vuelve a mostrar.
      { acepto: true, plataforma: 'web', desde: 'aviso', aviso: 'aviso-2026-12-10' },
      conductor.token,
    ).catch(() => null);
    const ctx1 = await movil(conductor.token, conductor.id);
    const d = await ctx1.newPage();
    const tocar = async (testId) => {
      const x = d.getByTestId(testId).first();
      await x.waitFor({ timeout: 90_000 }).catch(async (e) => {
        await d.screenshot({ path: join(SALIDA, `diagnostico-${idioma}.png`) });
        throw e;
      });
      await x.evaluate((el) => el.click());
    };
    await d.goto('/driver/');
    await tocar('pestana-cuenta');
    const fila = d.getByTestId('cuenta-cambiar-clave');
    await fila.waitFor({ timeout: 60_000 }).catch(async (e) => {
      await d.screenshot({ path: join(SALIDA, `diagnostico-${idioma}.png`), fullPage: true });
      throw e;
    });
    await fila.scrollIntoViewIfNeeded();
    await foto(d, 'driver-cuenta');
    await tocar('cuenta-cambiar-clave');
    const hoja = d.getByTestId('cambiar-clave');
    await hoja.waitFor({ timeout: 30_000 });
    const casillas = hoja.locator('input');
    comprobar((await casillas.count()) === 2, 'la hoja pide la actual y la nueva', '2 casillas');
    await casillas.nth(0).fill(DATOS.clave);
    await casillas.nth(1).fill(NUEVA[idioma]);
    // El ojito de la nueva: se ve lo que se escribió.
    const ojos = hoja
      .getByRole('button')
      .filter({ hasNot: d.getByTestId('cambiar-clave-guardar') });
    if ((await ojos.count()) >= 2) await ojos.nth(1).click();
    await foto(d, 'hoja');
    await tocar('cambiar-clave-guardar');
    await d.getByTestId('cambiar-clave-listo').waitFor({ timeout: 30_000 });
    await foto(d, 'listo');
    const entra = await pedir('POST', '/datos/cuentas/entrar', {
      correo: conductor.correo,
      clave: NUEVA[idioma],
    }).catch(() => null);
    comprobar(Boolean(entra?.token), 'con la contraseña nueva entra', conductor.correo);
    await ctx1.close();

    // 2. La app de Divoox.
    const cliente = await crear(T.cliente, 'cliente', 'cliente');
    const ctx2 = await movil(cliente.token, cliente.id);
    const c = await ctx2.newPage();
    await c.goto('/app/account');
    const tarjeta = c.getByTestId('ir-cambiar-clave');
    await tarjeta.waitFor({ timeout: 90_000 });
    await tarjeta.scrollIntoViewIfNeeded();
    await foto(c, 'cliente-cuenta');
    await ctx2.close();

    // 3. El superadmin: «Poner contraseña fácil» (ayuda interna, fuera del repositorio).
    const reg = await pedir('POST', '/datos/cuentas/registro', {
      nombre: 'Divoox Soporte',
      correo: DATOS.correoEquipo,
      clave: DATOS.clave,
      rol: 'cliente',
      idioma: 'es',
      lugar: LUGARES.en,
    }).catch(() => null);
    if (reg)
      await pedir(
        'POST',
        '/datos/cuentas/hacer-admin',
        { semilla: DATOS.semilla },
        reg.token,
      ).catch(() => null);
    const eq = await pedir('POST', '/datos/cuentas/entrar', {
      correo: DATOS.correoEquipo,
      clave: DATOS.clave,
    }).catch(() => null);
    if (!eq) {
      console.log('  (sin cuenta del equipo en esta base: la captura del panel se salta)');
      continue;
    }
    await sql(`UPDATE usuarios SET es_prueba = 1 WHERE id = '${conductor.id}'`);
    const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, eq.token)).ruta;
    const ctx3 = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1440, height: 900 },
      locale: T.locale,
    });
    await ctx3.addInitScript((i) => {
      localStorage.clear();
      localStorage.setItem('tumbite.idioma', i);
    }, idioma);
    await ctx3.addCookies([
      { name: 'tumbite_sesion', value: eq.token, domain: 'localhost', path: '/', httpOnly: true },
    ]);
    const p = await ctx3.newPage();
    p.on('dialog', (x) => void x.accept());
    await p.goto(`/panel/${ruta}/drivers/${conductor.id}`);
    const mas = p
      .getByRole('button', {
        name: idioma === 'en' ? 'More account actions' : 'Más acciones de la cuenta',
      })
      .first();
    await mas.waitFor({ timeout: 60_000 });
    // La opción sale solo con la ficha ya cargada como cuenta de prueba.
    await p.getByTestId('etiqueta-prueba').first().waitFor({ timeout: 60_000 });
    await mas.click();
    const opcion = p.getByRole('menuitem', {
      name: idioma === 'en' ? 'Set easy password' : 'Poner contraseña fácil',
    });
    await opcion.waitFor({ timeout: 15_000 });
    const privada = async (nombre, zona) => {
      await espera(500);
      const png = join(ORIGINALES_PRIVADAS, `clave-facil-${nombre}-${idioma}.png`);
      // Solo la cabecera de la ficha: el menú y la tarjeta de la contraseña.
      await zona.screenshot({ path: png, clip: { x: 0, y: 0, width: 1440, height: 560 } });
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        '82',
        png,
        '-o',
        join(CAPTURAS_PRIVADAS, `clave-facil-${nombre}-${idioma}.webp`),
      ]);
      console.log(`  → ayuda interna: clave-facil-${nombre}-${idioma}.webp`);
    };
    await privada('menu', p);
    await opcion.click();
    const mostrada = p.getByTestId('clave-facil-mostrada');
    await mostrada.waitFor({ timeout: 30_000 });
    const clave = (await p.getByTestId('clave-facil-valor').textContent()) ?? '';
    comprobar(/^[a-z]{2,8}-[a-z]{2,8}-[1-9]\d$/.test(clave), 'palabra-palabra-número', clave);
    const conFacil = await pedir('POST', '/datos/cuentas/entrar', {
      correo: conductor.correo,
      clave,
    }).catch(() => null);
    comprobar(Boolean(conFacil?.token), 'con la contraseña fácil entra', conductor.correo);
    await privada('mostrada', p);
    await ctx3.close();
  }
  console.log('capturas: todo salió');
} finally {
  await navegador?.close();
  try {
    process.kill(-servidor.pid);
  } catch {
    // ya estaba apagado
  }
}
