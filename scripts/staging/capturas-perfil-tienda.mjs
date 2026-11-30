#!/usr/bin/env node
/* eslint-disable security/detect-non-literal-fs-filename -- guion de la Mac del equipo: carpetas y nombres fijos del propio guion, sin entrada de terceros */
// C-PERFIL-TIENDA (29 nov 2026): fotografía en el SITIO DE PRUEBAS el perfil de la tienda de prueba
// «Mercado Demo» (Verificaciones → Divoox Merchant → la tienda): cada pestaña en computadora y a
// 375 px, en español y en inglés. Las capturas son del superadmin: van a la carpeta privada de la
// ayuda interna (nunca al repositorio) y a la entrega. Entra por la API con la cuenta de soporte de
// pruebas (cookie de sesión). Solo mira: no guarda nada.
// Uso: node scripts/staging/capturas-perfil-tienda.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';
import { pedirConReintento } from './pedirConReintento.mjs';

const URL_PRUEBAS = 'https://staging.tumbite.com';
const CLAVE = process.env.CLAVE_DEMO ?? 'Demo2026!';
const ENTREGA = join(homedir(), 'Documents', 'Entregas', 'Divoox', 'perfil-de-tienda');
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
const tienda = (
  await api('POST', '/datos/cuentas/entrar', { correo: 'demo.mercado@ejemplo.com', clave: CLAVE })
).usuario.id;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const PESTANAS = ['resumen', 'productos', 'pedidos', 'documentos', 'conexiones'];
const hechas = [];
const navegador = await chromium.launch();
try {
  for (const idioma of ['es', 'en']) {
    for (const ancho of [1440, 375]) {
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
      await p.goto(`${idioma === 'es' ? '/es' : ''}/panel/${ruta}/verifications/${tienda}`, {
        waitUntil: 'networkidle',
      });
      await p.getByTestId('perfil-tienda').waitFor({ timeout: 30_000 });
      for (const pestana of PESTANAS) {
        await p.locator(`#pestana-${pestana}`).click();
        await espera(1800);
        const nombre = `perfil-${pestana}-${idioma}${ancho === 375 ? '-375' : ''}`;
        const png = join(ancho === 375 ? ENTREGA : ORIGINALES_PRIVADAS, `${nombre}.png`);
        // La página entera desde arriba: la cabecera fija del panel no tapa el nombre de la tienda.
        await p.evaluate(() => globalThis.scrollTo(0, 0));
        await p.screenshot({ path: png, fullPage: true });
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
      const desborde = await p.evaluate(
        () => globalThis.document.documentElement.scrollWidth > globalThis.innerWidth + 1,
      );
      console.log(idioma, ancho, 'errores:', errores.length, 'desborde:', desborde);
      await ctx.close();
    }
  }
} finally {
  await navegador.close();
}
console.log(hechas.join('\n'));
