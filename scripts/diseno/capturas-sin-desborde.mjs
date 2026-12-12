// C-FILA-CABE (12 dic 2026, orden de Richard por Gerencia) — todos los países. Fotografía las
// pantallas principales de Driver y de la app del cliente (la versión web, el mismo código de las
// apps) en 320, 360, 375 y 430 puntos de ancho, con la letra normal y con la letra grande, en
// español y en inglés, contra el servidor LOCAL del recorrido. NO toca el sitio de pruebas ni
// producción. En cada pantalla mide si algo se sale por los lados y lo anota en el informe.
// Antes: PUERTO_RECORRIDO=<puerto> node scripts/recorrido/preparar.mjs, el servidor encendido
//   (npx wrangler dev -c .recorrido/wrangler.jsonc --port <puerto> --persist-to .recorrido/estado)
//   y URL_PRUEBAS=http://localhost:<puerto> RELOJ_SECRETO=… node scripts/staging/probar-moto-venezuela.mjs
// Uso: ETIQUETA=despues node scripts/diseno/capturas-sin-desborde.mjs
//   (CARPETA_RECORRIDO=.recorrido-antes ETIQUETA=antes para la versión anterior)
/* eslint-disable security/detect-non-literal-fs-filename, no-undef -- guion local: carpetas fijas; `document` corre dentro del navegador */
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const RAIZ = join(import.meta.dirname, '..', '..');
const CARPETA = process.env.CARPETA_RECORRIDO ?? '.recorrido';
const ETIQUETA = process.env.ETIQUETA ?? 'despues';
const DATOS = JSON.parse(readFileSync(join(RAIZ, CARPETA, 'datos.json'), 'utf8'));
const URL = DATOS.url;
const SALIDA =
  process.env.SALIDA ??
  join(homedir(), 'Documents', 'Entregas', 'Divoox', 'pantallas-sin-desborde', ETIQUETA);
const ANCHOS = (process.env.ANCHOS ?? '320,360,375,430').split(',').map(Number);
const IDIOMAS = (process.env.IDIOMAS ?? 'es,en').split(',');
const LETRAS = (process.env.LETRAS ?? 'normal,grande').split(',');
// La letra grande del sistema: 1,3 veces, el paso «grande» de Android y de iPhone.
const ESCALA_GRANDE = 1.3;
// C-PERMISO-DEL-TEXTO-DE-HOY: el permiso se contesta diciendo qué texto se mostró.
const VERSION_AVISO_IA = /VERSION_AVISO_IA = '([^']+)'/.exec(
  readFileSync(join(RAIZ, 'packages', 'compartido', 'src', 'avisoIaVersion.ts'), 'utf8'),
)[1];
const IDS = { cliente: 'zz-mtve-c', conductor: 'zz-mtve-k' };

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.92.${Math.floor(++ip / 250) % 250}.${ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
const sql = async (q) =>
  (
    await pedir('POST', '/datos/interno/diagnostico/sql', { sql: q }, undefined, {
      'x-reloj-secreto': DATOS.relojSecreto,
    })
  ).results ?? [];
const sesion = async (id) => {
  const token = randomBytes(24).toString('hex');
  await sql(
    `INSERT INTO sesiones (id, usuario_id, expira_en) VALUES ('${createHash('sha256').update(token).digest('hex')}', '${id}', datetime('now', '+180 minutes'))`,
  );
  return token;
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** Agranda toda la letra de la pantalla, como la letra grande del sistema (no cambia las cajas). */
const letraGrande = (p) =>
  p.evaluate((k) => {
    for (const el of Array.from(document.querySelectorAll('body *'))) {
      if (el.dataset.letra) continue;
      const tieneTexto = Array.from(el.childNodes).some(
        (n) => n.nodeType === 3 && n.textContent.trim(),
      );
      if (!tieneTexto && el.tagName !== 'INPUT') continue;
      const s = getComputedStyle(el);
      const t = Number.parseFloat(s.fontSize);
      const a = Number.parseFloat(s.lineHeight);
      el.dataset.letra = '1';
      el.style.fontSize = `${t * k}px`;
      if (Number.isFinite(a)) el.style.lineHeight = `${a * k}px`;
    }
  }, ESCALA_GRANDE);

/** Lo que se sale por los lados o queda recortado por su caja (mismo criterio que C-DESBORDES-360). */
const desbordes = (p) =>
  p.evaluate(() => {
    const ancho = document.documentElement.clientWidth;
    const fallos = [];
    if (document.documentElement.scrollWidth > ancho + 1)
      fallos.push(`la pantalla se mueve de lado: ${document.documentElement.scrollWidth} px`);
    const deslizable = (el) => {
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const o = getComputedStyle(a).overflowX;
        if (o === 'auto' || o === 'scroll') return true;
      }
      return false;
    };
    const nombre = (el) =>
      el.getAttribute('data-testid') ||
      (el.textContent ?? '').trim().slice(0, 40) ||
      el.tagName.toLowerCase();
    for (const el of Array.from(document.querySelectorAll('body *'))) {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || s.opacity === '0') continue;
      if (deslizable(el)) continue;
      const conTexto = Array.from(el.childNodes).some(
        (n) => n.nodeType === 3 && n.textContent.trim(),
      );
      if (!conTexto) continue;
      // El texto se sale de la pantalla, o de la tarjeta que lo recorta.
      if (r.right > ancho + 1 || r.left < -1)
        fallos.push(`se sale de la pantalla: «${nombre(el)}» (hasta ${Math.round(r.right)} px)`);
      else
        for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
          const ra = a.getBoundingClientRect();
          const o = getComputedStyle(a).overflowX;
          if ((o === 'hidden' || o === 'clip') && r.right > ra.right + 1) {
            fallos.push(`cortado por su caja: «${nombre(el)}»`);
            break;
          }
          // Se sale del borde dibujado de su tarjeta.
          if (
            Number.parseFloat(getComputedStyle(a).borderRightWidth) > 0 &&
            ra.width > 80 &&
            r.right > ra.right + 1
          ) {
            fallos.push(`se sale de su tarjeta: «${nombre(el)}»`);
            break;
          }
        }
    }
    return [...new Set(fallos)];
  });

const navegador = await chromium.launch();
const informe = [];

async function telefono(idioma, ancho, cuenta) {
  const ctx = await navegador.newContext({
    viewport: { width: ancho, height: 780 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    baseURL: URL,
    locale: idioma === 'en' ? 'en-US' : 'es-US',
    timezoneId: 'America/Caracas',
    geolocation: { latitude: 8.6219, longitude: -71.6506 },
    permissions: ['geolocation'],
  });
  await ctx.addInitScript(
    ([pase, u, i]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', pase);
      localStorage.setItem(`divoox.permisos.${u}`, '1');
    },
    [cuenta.token, cuenta.id, idioma],
  );
  // El anuncio del día taparía los botones: cuenta como ya visto hoy (igual que en el recorrido).
  await ctx.addInitScript(() => {
    const leer = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k) {
      const v = leer.call(this, k);
      if (v === null && k.startsWith('divoox:anuncio-interno:')) {
        const d = new Date();
        const dos = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
      }
      return v;
    };
  });
  // Ganancias con un regalo en revisión y dos cargas, para ver todas las filas de dinero juntas.
  await ctx.route('**/datos/repartidor/saldo-prepago', async (ruta) => {
    const r = await ruta.fetch();
    const cuerpo = await r.json().catch(() => null);
    if (!cuerpo || typeof cuerpo !== 'object') return ruta.fulfill({ response: r });
    return ruta.fulfill({
      response: r,
      json: { ...cuerpo, regalosEnRevision: { monto: 500, viajes: 1 } },
    });
  });
  return ctx;
}

async function foto(p, app, pantalla, idioma, ancho, letra) {
  await p.evaluate(() => document.fonts.ready.then(() => true));
  await espera(700);
  if (letra === 'grande') {
    await letraGrande(p);
    await espera(300);
  }
  const dir = join(SALIDA, app);
  mkdirSync(dir, { recursive: true });
  const nombre = `${pantalla}-${idioma}-${ancho}${letra === 'grande' ? '-letra-grande' : ''}.png`;
  await p.screenshot({ path: join(dir, nombre), fullPage: true });
  const fallos = await desbordes(p);
  informe.push({ app, pantalla, idioma, ancho, letra, fallos });
  console.log(
    `${fallos.length ? '✗' : '✓'} ${app}/${nombre}${fallos.length ? `  ${fallos.length} fallos` : ''}`,
  );
}

const paso = async (nombre, f) => {
  try {
    await f();
  } catch (e) {
    console.log(`· ${nombre}: no se pudo (${String(e).split('\n')[0].slice(0, 120)})`);
    if (process.env.DEPURAR && globalThis.__pagina)
      await globalThis.__pagina
        .screenshot({ path: join(SALIDA, `fallo-${nombre.replace(/\W+/g, '-')}.png`) })
        .catch(() => null);
  }
};

const tokens = { conductor: await sesion(IDS.conductor), cliente: await sesion(IDS.cliente) };
// Sin ciudad la cuenta no pasa de «¿Dónde vives?»: las dos viven en la ciudad de pruebas.
const LUGAR = {
  pais: 'VE',
  estado: 'L',
  municipio: 'Alberto Adriani',
  ciudad: 'El Vigía',
  lugarId: 'gn:3830307',
  lat: 8.6219,
  lng: -71.6506,
};
for (const t of Object.values(tokens))
  await pedir('PUT', '/datos/cuentas/lugar', { lugar: LUGAR }, t).catch((e) =>
    console.log(`lugar: ${String(e).slice(0, 120)}`),
  );
// El permiso de la revisión de documentos lo da la persona en su primera pantalla; aquí, por la API.
await pedir('POST', '/datos/kyc/consentimiento', { acepto: true }, tokens.conductor).catch((e) =>
  console.log(`permiso: ${String(e).slice(0, 120)}`),
);
await pedir(
  'POST',
  '/datos/conductor/aviso-ia',
  { acepto: true, plataforma: 'web', desde: 'aviso', aviso: VERSION_AVISO_IA },
  tokens.conductor,
).catch((e) => console.log(`aviso: ${String(e).slice(0, 120)}`));

for (const idioma of IDIOMAS)
  for (const ancho of ANCHOS)
    for (const letra of LETRAS) {
      const en = idioma === 'en';
      // ---- Driver ----
      const ctx = await telefono(idioma, ancho, { id: IDS.conductor, token: tokens.conductor });
      const d = await ctx.newPage();
      globalThis.__pagina = d;
      const f = (pantalla) => foto(d, 'driver', pantalla, idioma, ancho, letra);
      await paso('driver inicio', async () => {
        await d.goto('/driver/');
        await d.getByTestId('estado-servicios').waitFor({ timeout: 90_000 });
        await f('01-inicio');
      });
      await paso('driver ganancias', async () => {
        await d
          .getByRole('tab', { name: en ? 'Earnings' : 'Ganancias' })
          .click({ timeout: 20_000 });
        await d.getByTestId('segmento-ganancias').waitFor({ timeout: 20_000 });
        await espera(1500);
        await f('02-ganancias');
      });
      await paso('driver billetera', async () => {
        await d.getByTestId('segmento-billetera').click({ timeout: 10_000 });
        await d.getByTestId('saldo-prepago').waitFor({ timeout: 30_000 });
        await f('03-billetera');
      });
      await paso('driver cuenta', async () => {
        await d.getByRole('tab', { name: en ? 'Account' : 'Cuenta' }).click({ timeout: 20_000 });
        await espera(1500);
        await f('04-cuenta');
      });
      await ctx.close();
      // ---- Cliente ----
      const ctxC = await telefono(idioma, ancho, { id: IDS.cliente, token: tokens.cliente });
      const c = await ctxC.newPage();
      const fc = (pantalla) => foto(c, 'cliente', pantalla, idioma, ancho, letra);
      for (const [ruta, nombre] of [
        ['/app/', '01-inicio'],
        ['/app/account', '02-cuenta'],
        ['/app/wallet', '03-billetera'],
        ['/app/rides', '04-mis-viajes'],
        ['/app/orders', '05-pedidos'],
      ])
        await paso(`cliente ${nombre}`, async () => {
          await c.goto(ruta);
          await c.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => null);
          await espera(1500);
          await fc(nombre);
        });
      await ctxC.close();
    }

await navegador.close();
mkdirSync(SALIDA, { recursive: true });
writeFileSync(join(SALIDA, 'informe.json'), JSON.stringify(informe, null, 2));
const conFallos = informe.filter((x) => x.fallos.length);
console.log(
  `\n${informe.length} capturas, ${conFallos.length} con algo que se sale (${ETIQUETA}).`,
);
