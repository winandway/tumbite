// C-DIVOOX-ONE (13 dic 2026) — todos los países. Saca la captura de la ayuda interna «divoox-one-panel»
// (Configuración → Divoox One del superadmin) contra un servidor de prueba local ya preparado con
// scripts/recorrido/preparar.mjs. Usa nombres neutros (zona «Zona Centro» en español y «Downtown» en
// inglés, C-DOCS-SIN-DATOS-REALES) y deja la original en ~/Divoox-privado/ayuda-interna/originales.
// Las capturas de la guía pública de Docs (divoox-one-entrada, -permiso, -duda y -tarjeta) se tomaron en
// el mismo servidor local, en la app web del cliente a 375 de ancho; sus originales están en
// docs/capturas/divoox-one.
// Uso: node scripts/docs/capturas-divoox-one.mjs <carpeta-del-recorrido> <es|en> [puerto]
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const [carpeta, idioma, puerto = '8796'] = process.argv.slice(2);
if (!carpeta || (idioma !== 'es' && idioma !== 'en')) {
  console.error(
    'Uso: node scripts/docs/capturas-divoox-one.mjs <carpeta-del-recorrido> <es|en> [puerto]',
  );
  process.exit(1);
}
// eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta que da quien corre el guion
const d = JSON.parse(readFileSync(join(carpeta, 'datos.json'), 'utf8'));
const base = `http://localhost:${puerto}`;
const salida = join(
  homedir(),
  'Divoox-privado',
  'ayuda-interna',
  'originales',
  `divoox-one-panel-${idioma}.png`,
);
const r = await fetch(`${base}/datos/cuentas/entrar`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ correo: d.correoEquipo, clave: d.clave }),
});
const { token } = await r.json();
const ruta = (
  await (
    await fetch(`${base}/datos/admin/ruta`, { headers: { authorization: `Bearer ${token}` } })
  ).json()
).ruta;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 2 });
await p.goto(`${base}/panel`);
await p.evaluate((i) => localStorage.setItem('tumbite.idioma', i), idioma);
await p.goto(`${base}/panel`);
await p.locator('input[type=email]').fill(d.correoEquipo);
await p.locator('input[type=password]').fill(d.clave);
await p.locator('input[type=password]').press('Enter');
await p.waitForURL((u) => u.pathname.includes(ruta));
await p.goto(`${base}/panel/${ruta}/configuration`);
await p.getByTestId('divoox-one-medicion').waitFor();
await p.getByTestId('divoox-one-panel').screenshot({ path: salida });
await b.close();
console.log(
  `Lista: ${salida}. Después: cwebp -q 82 -resize 1200 0 y node scripts/docs/subir-ayuda-interna.mjs --solo=divoox-one`,
);
