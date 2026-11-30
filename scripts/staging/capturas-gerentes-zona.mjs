#!/usr/bin/env node
/* eslint-disable security/detect-non-literal-fs-filename -- guion de la Mac del equipo: carpetas y nombres fijos del propio guion, sin entrada de terceros */
// C-GERENTE-ZONA (30 nov 2026): fotografía en el SITIO DE PRUEBAS la sección «Gerentes de Zona» del
// superadmin y el botón «Hacer Gerente de Zona» de la ficha de un conductor de prueba, en computadora
// y a 375 px, en español y en inglés. Son del superadmin: van a la carpeta privada de la ayuda interna
// (nunca al repositorio) y a la entrega. Solo mira: abre el selector de zona sin nombrar a nadie.
// Uso: node scripts/staging/capturas-gerentes-zona.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';
import { pedirConReintento } from './pedirConReintento.mjs';

const URL_PRUEBAS = 'https://staging.tumbite.com';
const CLAVE = process.env.CLAVE_DEMO ?? 'Demo2026!';
const ENTREGA = join(homedir(), 'Documents', 'Entregas', 'Divoox', 'gerentes-de-zona');
for (const d of [CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS, ENTREGA])
  mkdirSync(d, { recursive: true });

async function api(metodo, ruta, cuerpo, token) {
  const r = await pedirConReintento(`${URL_PRUEBAS}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
const equipo = await api('POST', '/datos/cuentas/entrar', {
  correo: 'demo.soporte@ejemplo.com',
  clave: CLAVE,
});
const ruta = (await api('GET', '/datos/admin/ruta', undefined, equipo.token)).ruta;
const conductor = (
  await api('POST', '/datos/cuentas/entrar', {
    correo: 'demo.repartidor@ejemplo.com',
    clave: CLAVE,
  })
).usuario.id;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const hechas = [];
const navegador = await chromium.launch();

async function foto(p, nombre, ancho, opciones = {}) {
  const png = join(ancho === 375 ? ENTREGA : ORIGINALES_PRIVADAS, `${nombre}.png`);
  await p.screenshot({ path: png, fullPage: !opciones.clip, ...opciones });
  hechas.push(png);
  if (ancho === 1440) {
    execFileSync('cwebp', [
      '-quiet',
      '-q',
      '82',
      png,
      '-o',
      join(CAPTURAS_PRIVADAS, `${nombre}.webp`),
    ]);
    execFileSync('cp', [png, join(ENTREGA, `${nombre}.png`)]);
  }
}

try {
  for (const idioma of ['es', 'en']) {
    for (const ancho of [1440, 375]) {
      const sufijo = `${idioma}${ancho === 375 ? '-375' : ''}`;
      const ctx = await navegador.newContext({
        viewport: { width: ancho, height: ancho === 375 ? 812 : 1000 },
        baseURL: URL_PRUEBAS,
        locale: idioma === 'en' ? 'en-US' : 'es-US',
      });
      await ctx.addCookies([
        { name: 'tumbite_sesion', value: equipo.token, url: URL_PRUEBAS, httpOnly: true },
      ]);
      await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
      const p = await ctx.newPage();
      const errores = [];
      p.on('pageerror', (e) => errores.push(String(e)));
      const pre = idioma === 'es' ? '/es' : '';
      // 1) La sección: porcentajes y las tarjetas de los Gerentes.
      await p.goto(`${pre}/panel/${ruta}/zone-managers`, { waitUntil: 'networkidle' });
      await p.getByTestId('super-gerentes-zona').waitFor({ timeout: 30_000 });
      await espera(1500);
      await p.evaluate(() => globalThis.scrollTo(0, 0));
      await foto(p, `gerentes-seccion-${sufijo}`, ancho);
      const desborde1 = await p.evaluate(
        () => globalThis.document.documentElement.scrollWidth > globalThis.innerWidth + 1,
      );
      // 2) La ficha del conductor con «Hacer Gerente de Zona» y el selector de zona abierto.
      await p.goto(`${pre}/panel/${ruta}/verifications/${conductor}`, {
        waitUntil: 'networkidle',
      });
      const boton = p.getByTestId('ficha-hacer-gerente').getByRole('button').first();
      await boton.waitFor({ timeout: 30_000 });
      await boton.click();
      await espera(1200);
      const caja = p.getByTestId('ficha-hacer-gerente');
      await caja.scrollIntoViewIfNeeded();
      await foto(p, `gerentes-hacer-${sufijo}`, ancho, { fullPage: false });
      const desborde2 = await p.evaluate(
        () => globalThis.document.documentElement.scrollWidth > globalThis.innerWidth + 1,
      );
      console.log(idioma, ancho, 'errores:', errores.length, 'desborde:', desborde1, desborde2);
      await ctx.close();
    }
  }
} finally {
  await navegador.close();
}
console.log(hechas.join('\n'));
