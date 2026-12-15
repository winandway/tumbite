/* eslint-disable security/detect-non-literal-fs-filename -- guion local: carpetas fijas del repositorio */
/* global document */
// C-FOTO-CONTROL-SOSPECHA (14 dic 2026, Richard por Gerencia) — todos los países. La sección «Fotos de
// control por revisar» de Verificaciones con el superadmin REAL contra el servidor LOCAL del recorrido
// (antes: node scripts/recorrido/preparar.mjs). La lista y las dos fotos se sirven desde el guion
// (dibujos neutros, nunca la cara de una persona real): el recorrido local no tiene la comparación
// automática que las deja en duda.
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas}/foto-control-revisar-<es|en> (ayuda interna)
// Uso: node scripts/recorrido/capturas-foto-control.mjs
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = process.env.RECORRIDO_URL ?? DATOS.url;
for (const d of [ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS]) mkdirSync(d, { recursive: true });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const LUGAR_EN = {
  pais: 'US',
  estado: 'FL',
  municipio: null,
  ciudad: 'Miami',
  lugarId: 'gn:4164138',
  lat: 25.774,
  lng: -80.194,
};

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
async function pedir(metodo, ruta, cuerpo, token) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.88.${Math.floor(++ip / 250) % 250}.${ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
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
  const reg = await pedir('POST', '/datos/cuentas/registro', {
    nombre: 'Divoox Soporte',
    correo: DATOS.correoEquipo,
    clave: DATOS.clave,
    rol: 'cliente',
    idioma: 'es',
    lugar: LUGAR_EN,
  }).catch(() => null);
  if (reg)
    await pedir('POST', '/datos/cuentas/hacer-admin', { semilla: DATOS.semilla }, reg.token).catch(
      () => null,
    );
  const eq = await pedir('POST', '/datos/cuentas/entrar', {
    correo: DATOS.correoEquipo,
    clave: DATOS.clave,
  });
  const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, eq.token)).ruta;
  navegador = await chromium.launch();

  // Dibujos neutros de una persona (el registro y el de control), hechos en el navegador.
  const lienzo = await (await navegador.newContext()).newPage();
  const dibujo = async (color) =>
    Buffer.from(
      (
        await lienzo.evaluate((c) => {
          const k = document.createElement('canvas');
          k.width = 480;
          k.height = 480;
          const g = k.getContext('2d');
          g.fillStyle = '#e9ebef';
          g.fillRect(0, 0, 480, 480);
          g.fillStyle = c;
          g.beginPath();
          g.arc(240, 490, 190, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#c8956c';
          g.beginPath();
          g.arc(240, 190, 105, 0, Math.PI * 2);
          g.fill();
          return k.toDataURL('image/png');
        }, color)
      ).split(',')[1],
      'base64',
    );
  const REGISTRO = await dibujo('#666b73');
  const CONTROL = await dibujo('#1f4d69');

  for (const idioma of ['es', 'en']) {
    console.log(`— ${idioma}`);
    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1280, height: 900 },
      locale: idioma === 'en' ? 'en-US' : 'es-US',
    });
    await ctx.addInitScript((i) => {
      localStorage.clear();
      localStorage.setItem('tumbite.idioma', i);
    }, idioma);
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: eq.token, domain: 'localhost', path: '/', httpOnly: true },
    ]);
    const p = await ctx.newPage();
    await p.route('**/datos/admin/kyc/controles', (r) =>
      r.fulfill({
        json: {
          controles: [
            {
              cid: 'ejemplo-control',
              id: 'ejemplo-conductor',
              nombre: idioma === 'en' ? 'Ralph Sample' : 'Rafael Ejemplo',
              motivo: 'aparato_nuevo',
              lectura: idioma === 'en' ? 'different' : 'distinta',
              similitud: 41,
              tomadaEn: new Date(Date.now() - 20 * 60_000)
                .toISOString()
                .slice(0, 19)
                .replace('T', ' '),
              bloquea: true,
            },
          ],
        },
      }),
    );
    await p.route('**/datos/admin/kyc/ejemplo-conductor/foto/selfie', (r) =>
      r.fulfill({ body: REGISTRO, contentType: 'image/png' }),
    );
    await p.route('**/datos/admin/kyc/ejemplo-conductor/control/ejemplo-control', (r) =>
      r.fulfill({ body: CONTROL, contentType: 'image/png' }),
    );
    await p.goto(`/panel/${ruta}/verifications`);
    const bloque = p.getByTestId('fotos-control');
    await bloque.waitFor({ timeout: 90_000 });
    await espera(1_500);
    const png = join(ORIGINALES_PRIVADAS, `foto-control-revisar-${idioma}.png`);
    await bloque.screenshot({ path: png });
    execFileSync('cwebp', [
      '-quiet',
      '-q',
      '82',
      png,
      '-o',
      join(CAPTURAS_PRIVADAS, `foto-control-revisar-${idioma}.webp`),
    ]);
    console.log(`  → ayuda interna: foto-control-revisar-${idioma}.webp`);
    await ctx.close();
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
