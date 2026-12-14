// Capturas de la ayuda INTERNA para «Puntos de espera» en la ficha del cliente (C-ESPERA-PUNTOS,
// 13 dic 2026) — Venezuela. Contra el servidor LOCAL del recorrido, después de
// scripts/recorrido/capturas-espera-puntos.mjs (que deja a la persona de prueba con puntos ganados,
// usados y devueltos). Abre la ficha del cliente en el superadmin y recorta la sección; y la promoción
// de Configuración → «Espera con puntos» (C-ESPERA-PUNTOS-PROMO): en español con Venezuela y una ciudad
// de habla hispana, en inglés con Estados Unidos y una ciudad de allá (C-CAPTURAS-POR-IDIOMA).
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// Uso: node scripts/recorrido/capturas-espera-puntos-panel.mjs
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const IDS = { cliente: 'zz-mtve-c', equipo: 'zz-mtve-a' };
// eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas de la ayuda privada
mkdirSync(ORIGINALES_PRIVADAS, { recursive: true });
// eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas de la ayuda privada
mkdirSync(CAPTURAS_PRIVADAS, { recursive: true });

async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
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
const token = randomBytes(24).toString('hex');
await sql(
  `INSERT INTO sesiones (id, usuario_id, expira_en) VALUES ('${createHash('sha256').update(token).digest('hex')}', '${IDS.equipo}', datetime('now', '+90 minutes'))`,
);
const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, token)).ruta;
const puntos = await pedir(
  'GET',
  `/datos/admin/clientes/${IDS.cliente}/puntos-espera`,
  undefined,
  token,
);
if (!puntos.movimientos?.length)
  throw new Error('la persona de prueba no tiene movimientos de puntos');

// La promoción: una regla del país (10 puntos = 0,50 USD) y una propia de la ciudad, para que la
// pantalla muestre las dos tarjetas y el historial con su antes → después.
const promo = await pedir('GET', '/datos/admin/espera-puntos/promo', undefined, token);
const ciudadDe = (pais, preferida) => {
  const zs = promo.ciudades.filter((z) => z.pais === pais);
  return zs.find((z) => preferida.test(z.nombre)) ?? zs[0];
};
const LUGAR = new Map([
  ['es', { pais: 'VE', ciudad: ciudadDe('VE', /Vig/i) }],
  ['en', { pais: 'US', ciudad: ciudadDe('US', /Novi/i) }],
]);
const FABRICA = promo.fabrica;
for (const { pais, ciudad } of LUGAR.values()) {
  if (!ciudad) throw new Error(`no hay una ciudad de ${pais} en la base del recorrido`);
  await pedir(
    'PUT',
    '/datos/admin/espera-puntos/promo',
    { pais, regla: { ...FABRICA, centavosUnidad: 50 } },
    token,
  );
  await pedir(
    'PUT',
    '/datos/admin/espera-puntos/promo',
    { pais, ciudad: ciudad.id, regla: { ...FABRICA, centavosUnidad: 50, tope: 8 } },
    token,
  );
}

const navegador = await chromium.launch();
try {
  for (const idioma of ['es', 'en']) {
    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1440, height: 1000 },
      deviceScaleFactor: 1,
      locale: idioma === 'en' ? 'en-US' : 'es-VE',
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: token, domain: 'localhost', path: '/', httpOnly: true },
    ]);
    const s = await ctx.newPage();
    await s.goto(`/panel/${ruta}/customers/${IDS.cliente}`);
    const seccion = s.getByTestId('ficha-puntos-espera');
    await seccion.getByTestId('puntos-espera-movimientos').waitFor({ timeout: 60_000 });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await seccion.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await s.waitForTimeout(600);
    const png = join(ORIGINALES_PRIVADAS, `puntos-espera-ficha-${idioma}.png`);
    await seccion.screenshot({ path: png });
    execFileSync('cwebp', [
      '-quiet',
      '-q',
      '82',
      png,
      '-o',
      join(CAPTURAS_PRIVADAS, `puntos-espera-ficha-${idioma}.webp`),
    ]);
    console.log(`captura: puntos-espera-ficha-${idioma}`);

    // La promoción en Configuración: solo el país y la ciudad de este idioma, y su historial.
    const { pais, ciudad } = LUGAR.get(idioma);
    await s.goto(`/panel/${ruta}/configuration`);
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    const promoSec = s.getByTestId('promo-espera-puntos');
    await promoSec.getByTestId(`promo-espera-${pais}:${ciudad.id}`).waitFor({ timeout: 60_000 });
    await promoSec.evaluate(
      (el, { pais, ciudad }) => {
        const dejar = new Set([`promo-espera-${pais}:`, `promo-espera-${pais}:${ciudad}`]);
        for (const t of el.querySelectorAll('[data-testid^="promo-espera-"]')) {
          const id = t.getAttribute('data-testid') ?? '';
          if (id.includes(':') && !dejar.has(id)) t.closest('div[class]')?.remove();
        }
        for (const li of el.querySelectorAll('[data-testid="promo-espera-historial"] > li'))
          if (!(li.textContent ?? '').startsWith(`${pais} ·`)) li.remove();
        el.scrollIntoView({ block: 'start' });
      },
      { pais, ciudad: ciudad.id },
    );
    await s.waitForTimeout(600);
    const pngPromo = join(ORIGINALES_PRIVADAS, `puntos-espera-promo-${idioma}.png`);
    await promoSec.screenshot({ path: pngPromo });
    execFileSync('cwebp', [
      '-quiet',
      '-q',
      '82',
      pngPromo,
      '-o',
      join(CAPTURAS_PRIVADAS, `puntos-espera-promo-${idioma}.webp`),
    ]);
    console.log(`captura: puntos-espera-promo-${idioma}`);
    await ctx.close();
  }
} finally {
  await navegador.close();
}
