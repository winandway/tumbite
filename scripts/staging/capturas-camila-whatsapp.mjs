#!/usr/bin/env node
/* eslint-disable security/detect-non-literal-fs-filename -- guion de la Mac del equipo: carpetas fijas del propio guion */
// C-CAMILA-FORMULARIO / C-CAMILA-DOCUMENTOS (1 dic 2026): fotografía en el SITIO DE PRUEBAS, con la
// cuenta de soporte de pruebas, lo que dejó `probar-camila-whatsapp.mjs`: la conversación de WhatsApp
// tal como la guarda Camila, la postulación a Gerente de Zona en el panel y la verificación con las
// fotos que llegaron por WhatsApp. Solo lee. Datos de guion («Carlos Ejemplo», número ficticio).
// Uso: node scripts/staging/capturas-camila-whatsapp.mjs <resultado.json del guion de prueba>
import { mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { sql, q } from '../aceptacion/base-pruebas.mjs';
import { pedirConReintento } from './pedirConReintento.mjs';

const URL_PRUEBAS = 'https://staging.tumbite.com';
const CLAVE = process.env.CLAVE_DEMO ?? 'Demo2026!';
const ENTREGA = join(homedir(), 'Documents', 'Entregas', 'Divoox', 'camila');
mkdirSync(ENTREGA, { recursive: true });
const { usuarioId, postulacion } = JSON.parse(readFileSync(process.argv[2], 'utf8'));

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
const [persona] = await sql(
  `SELECT id FROM camila_personas WHERE usuario_id = ${q(usuarioId)} LIMIT 1`,
);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const navegador = await chromium.launch();
const hechas = [];
try {
  const ctx = await navegador.newContext({
    viewport: { width: 1440, height: 1000 },
    baseURL: URL_PRUEBAS,
    locale: 'es-US',
  });
  await ctx.addCookies([
    { name: 'tumbite_sesion', value: equipo.token, url: URL_PRUEBAS, httpOnly: true },
  ]);
  await ctx.addInitScript(() => localStorage.setItem('tumbite.idioma', 'es'));
  const p = await ctx.newPage();
  const ir = async (sub) => {
    await p.goto(`/es/panel/${ruta}${sub}`, { waitUntil: 'networkidle' });
    await espera(2000);
  };
  const foto = async (nombre, selector) => {
    const archivo = join(ENTREGA, `${nombre}.png`);
    if (selector) await p.locator(selector).first().screenshot({ path: archivo });
    else await p.screenshot({ path: archivo, fullPage: true });
    hechas.push(archivo);
  };
  // 1. La conversación de WhatsApp, entera, como la ve el equipo.
  await ir(`/camila?view=conversacion&person=${encodeURIComponent(persona.id)}`);
  await p.locator('[data-testid="camila-hilo"]').first().waitFor({ timeout: 20_000 });
  // El hilo tiene su propio desplazamiento: se abre entero para que la foto tenga todos los mensajes.
  await p
    .locator('[data-testid="camila-hilo"]')
    .first()
    .evaluate((hilo) => {
      for (const x of [hilo, ...hilo.querySelectorAll('*')]) {
        const e = globalThis.getComputedStyle(x);
        if (/(auto|scroll)/.test(e.overflowY) || e.maxHeight !== 'none') {
          x.style.maxHeight = 'none';
          x.style.overflow = 'visible';
        }
      }
    });
  await espera(500);
  await foto('1-conversacion-whatsapp', '[data-testid="camila-hilo"]');
  // 2. La postulación en la bandeja de Postulaciones de Gerente y su ficha.
  await ir('/zone-manager-applications');
  await foto('2-postulaciones-gerente', '[data-testid="postulaciones-gerente"]');
  await ir(`/zone-manager-applications/${postulacion.id}`);
  await foto('3-postulacion-ficha', '[data-testid="ficha-postulacion"]');
  // 3. La verificación del conductor con el documento que llegó por WhatsApp.
  await ir(`/verifications/${usuarioId}`);
  await foto('4-verificacion');
} finally {
  await navegador.close();
}
console.log(hechas.join('\n'));
