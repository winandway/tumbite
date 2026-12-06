/* global document, window */
// C-PUNTOS-POR-COMISION (6 dic 2026): las capturas de Docs de «Tus puntos» en Driver, sacadas de la pantalla
// REAL de Driver en la web (un sitio de pruebas o una vista previa), con datos neutros fijos (la
// respuesta del servidor se fija aquí, como en el candado visual). Celular de 375 px a 2x → 750 × 1624.
// Uso: node scripts/docs/capturar-puntos.mjs <https://sitio-de-pruebas> <carpeta-de-salida>
import { chromium } from '@playwright/test';
import { join } from 'node:path';

const [base, salida] = process.argv.slice(2);
if (!base || !salida) {
  console.error('Uso: node scripts/docs/capturar-puntos.mjs <url> <carpeta>');
  process.exit(2);
}
if (/(^|\.)divoox\.com|tumbite\.com(?!.*staging)/.test(new URL(base).host) && !/staging/.test(base))
  throw new Error('Solo contra un sitio de pruebas o una vista previa, nunca producción.');

// Los puntos de ejemplo: 3.450 puntos (Bronce), le faltan 1.550 para Plata, premio de 30 USD.
const PUNTOS = 3_450;

const navegador = await chromium.launch();
for (const idioma of ['es', 'en']) {
  const r = await fetch(`${base}/datos/cuentas/registro`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      nombre: idioma === 'en' ? 'Alex Turner' : 'Carlos Rivera',
      correo: `captura.puntos.${Date.now().toString(36)}@recorrido.test`,
      clave: `Clave-${Math.random().toString(36).slice(2)}9`,
      rol: 'repartidor',
      idioma,
    }),
  });
  const d = await r.json();
  if (!d.token) throw new Error(`registro: ${JSON.stringify(d).slice(0, 200)}`);
  // Con su ciudad (si no, Driver pide elegirla antes de todo). Ciudad de ejemplo de EE. UU.
  const ciudad = await fetch(`${base}/datos/conductor/ciudad`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${d.token}` },
    body: JSON.stringify({ zonaId: 'US-MI-DETROIT' }),
  });
  if (!ciudad.ok) throw new Error(`ciudad: ${ciudad.status} ${await ciudad.text()}`);
  // Y su lugar (si no, la app pregunta «¿Dónde vives?» antes de todo).
  const lugar = await fetch(`${base}/datos/cuentas/lugar`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${d.token}` },
    body: JSON.stringify({
      lugar: {
        pais: 'US',
        estado: 'MI',
        municipio: 'Wayne',
        ciudad: 'Detroit',
        lugarId: 'gn:4990729',
        lat: 42.3314,
        lng: -83.0458,
      },
    }),
  });
  if (!lugar.ok) throw new Error(`lugar: ${lugar.status} ${await lugar.text()}`);
  // El aviso de la revisión con IA, ya contestado (si no, Driver lo muestra antes de todo).
  const ia = await fetch(`${base}/datos/conductor/aviso-ia`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${d.token}` },
    body: JSON.stringify({ acepto: true, plataforma: 'web', desde: 'aviso' }),
  });
  if (!ia.ok) throw new Error(`aviso IA: ${ia.status} ${await ia.text()}`);
  const ctx = await navegador.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-01T20:00:00Z'));
  await page.addInitScript(
    ([i, t, id]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', t);
      localStorage.setItem(`divoox.permisos.${id}`, '1');
    },
    [idioma, d.token, d.usuario.id],
  );
  // La respuesta REAL del servidor, con los puntos de ejemplo (la pantalla y el cálculo son los reales).
  await page.route('**/datos/repartidor/estado', async (x) => {
    const r = await x.fetch();
    const json = await r.json();
    const sig = json.nivel?.siguiente;
    await x.fulfill({
      response: r,
      json: {
        ...json,
        puntos: PUNTOS,
        nivel: {
          ...json.nivel,
          clave: 'bronce',
          indice: 1,
          es: 'Bronce',
          en: 'Bronze',
          puntos: PUNTOS,
          siguiente: {
            ...(sig ?? {}),
            clave: 'plata',
            es: 'Plata',
            en: 'Silver',
            puntos: 5_000,
            faltan: 5_000 - PUNTOS,
            premioCentavos: 3_000,
          },
          avance: (PUNTOS - 2_000) / 3_000,
        },
      },
    });
  });
  await page.goto(`${base}/driver`);
  const ahoraNo = page.getByText(idioma === 'en' ? 'Not now' : 'Ahora no', { exact: true });
  if (await ahoraNo.isVisible({ timeout: 8_000 }).catch(() => false)) {
    await ahoraNo.click();
    await page.goto(`${base}/driver`);
  }
  const tarjeta = page.getByTestId('tus-puntos');
  await tarjeta.waitFor({ state: 'visible', timeout: 60_000 }).catch(async (e) => {
    await page.screenshot({ path: join(salida, `fallo-puntos-${idioma}.png`) });
    throw e;
  });
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.evaluate(() => document.fonts.ready);
  await tarjeta.scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="tus-puntos"]');
    if (el) window.scrollBy(0, el.getBoundingClientRect().top - 120);
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(salida, `driver-puntos-${idioma}.png`) });
  await ctx.close();
  console.log(`listo: ${idioma}`);
}
await navegador.close();
