#!/usr/bin/env node
/* global document */
/* eslint-disable security/detect-object-injection -- guion local: las llaves son los idiomas fijos «es» y «en» */
/* eslint-disable security/detect-non-literal-fs-filename -- guion de la Mac del equipo: carpetas y nombres fijos del propio guion */
// C-CORREGIR-NOMBRE (26 dic 2026): las capturas de la guía interna «Corregir el nombre de una cuenta»,
// sacadas de la ficha de verificación REAL del sitio de pruebas. Registra un conductor de ejemplo por
// idioma (El Vigía en español, Novi en inglés) con una letra cambiada en el apellido, le sube dos
// dibujos como documento y cara (nunca la cara de una persona real), envía su verificación y recorre
// «Corregir nombre» hasta el final.
//   → PNG originales en ~/Divoox-privado/ayuda-interna/originales y WebP en .../capturas
//     (corregir-nombre-{boton,formulario,confirmar,listo}-{es,en}).
// Entra por la API con la cuenta de soporte de pruebas (la cookie de sesión).
// Uso: node scripts/docs/capturas-corregir-nombre.mjs            (sitio de pruebas)
//      URL_PRUEBAS=http://localhost:8790 node scripts/docs/capturas-corregir-nombre.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from './ayudaPrivada.mjs';

const URL_PRUEBAS = process.env.URL_PRUEBAS ?? 'https://staging.tumbite.com';
const anfitrion = new URL(URL_PRUEBAS).hostname;
if (
  !['staging.tumbite.com', 'localhost', '127.0.0.1'].includes(anfitrion) &&
  !/^divoox-preview-[a-z0-9-]+\.windoce1\.workers\.dev$/.test(anfitrion)
)
  throw new Error('Este guion solo corre en el sitio de pruebas, en una vista previa o en local.');
const CLAVE = process.env.CLAVE_DEMO ?? 'Demo2026!';
const CORREO_EQUIPO = process.env.CORREO_EQUIPO ?? 'demo.soporte@ejemplo.com';
for (const d of [CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS]) mkdirSync(d, { recursive: true });

const sello = Date.now().toString(36);
let ip = 0;
async function api(metodo, ruta, cuerpo, token, tipo = 'application/json') {
  const r = await fetch(`${URL_PRUEBAS}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': tipo,
      'cf-connecting-ip': `10.97.${Math.floor(++ip / 250)}.${ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body:
      cuerpo === undefined
        ? undefined
        : tipo === 'application/json'
          ? JSON.stringify(cuerpo)
          : cuerpo,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}

const EJEMPLOS = {
  es: {
    mal: 'Andrés Peres Rondón',
    bien: 'Andrés Pérez Rondón',
    zona: 'VE-MER-ELVIGIA',
    telefono: `+58414${String(Date.now()).slice(-7)}`,
    motivo: 'Una letra cambiada: su documento dice Pérez',
    boton: 'Corregir nombre',
    campo: 'Nombre y apellido',
    revisar: 'Revisar el cambio',
    si: /^Sí, corregir el nombre a/,
  },
  en: {
    mal: 'Mike Jonhson',
    bien: 'Mike Johnson',
    zona: 'US-MI-NOVI',
    telefono: `+1248${String(Date.now()).slice(-7)}`,
    motivo: 'Two letters swapped: their document says Johnson',
    boton: 'Fix name',
    campo: 'First and last name',
    revisar: 'Review the change',
    si: /^Yes, fix the name to/,
  },
};

const equipo = await api('POST', '/datos/cuentas/entrar', { correo: CORREO_EQUIPO, clave: CLAVE });
const { ruta } = await api('GET', '/datos/admin/ruta', undefined, equipo.token);
const navegador = await chromium.launch();
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** Un dibujo neutro (silueta) para el documento y la cara: nunca una persona real. */
const lienzo = await (await navegador.newContext()).newPage();
const dibujo = async (color) => {
  const url = await lienzo.evaluate((c) => {
    const k = document.createElement('canvas');
    k.width = 600;
    k.height = 600;
    const g = k.getContext('2d');
    g.fillStyle = '#e9ebef';
    g.fillRect(0, 0, 600, 600);
    g.fillStyle = c;
    g.beginPath();
    g.arc(300, 612, 240, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#c8956c';
    g.beginPath();
    g.arc(300, 240, 132, 0, Math.PI * 2);
    g.fill();
    return k.toDataURL('image/jpeg', 0.9);
  }, color);
  return Buffer.from(url.split(',')[1], 'base64');
};
const FOTO = await dibujo('#666b73');

const hechas = [];
try {
  for (const idioma of ['es', 'en']) {
    const e = EJEMPLOS[idioma];
    const conductor = await api('POST', '/datos/cuentas/registro', {
      nombre: e.mal,
      correo: `nombre.${idioma}.${sello}@ejemplo.com`,
      clave: CLAVE,
      telefono: e.telefono,
      rol: 'repartidor',
      zonaId: e.zona,
      idioma,
    });
    const id = conductor.usuario.id;
    for (const pieza of ['doc_frente', 'selfie'])
      await api('POST', `/datos/kyc/foto/${pieza}`, FOTO, conductor.token, 'image/jpeg');
    await api('POST', '/datos/kyc/enviar', { docTipo: 'pasaporte' }, conductor.token);

    const ctx = await navegador.newContext({
      viewport: { width: 1280, height: 900 },
      baseURL: URL_PRUEBAS,
      locale: idioma === 'en' ? 'en-US' : 'es-US',
    });
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: equipo.token, url: URL_PRUEBAS, httpOnly: true },
    ]);
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    const p = await ctx.newPage();
    p.on('dialog', (d) => {
      throw new Error(`ventana del navegador inesperada: ${d.message()}`);
    });
    const foto = async (nombre, elemento) => {
      const png = join(ORIGINALES_PRIVADAS, `corregir-nombre-${nombre}-${idioma}.png`);
      await (elemento ?? p).screenshot({ path: png });
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        '82',
        png,
        '-o',
        join(CAPTURAS_PRIVADAS, `corregir-nombre-${nombre}-${idioma}.webp`),
      ]);
      hechas.push(`corregir-nombre-${nombre}-${idioma}.webp`);
    };

    await p.goto(
      `${idioma === 'es' ? '/es' : ''}/panel/${ruta ? `${ruta}/` : ''}verifications/${id}`,
    );
    const cabecera = p.getByTestId('cabecera-ficha');
    await cabecera.getByRole('heading', { level: 1, name: e.mal }).waitFor({ timeout: 40_000 });
    const abrir = p.getByTestId('corregir-nombre-abrir');
    await abrir.waitFor({ timeout: 30_000 });
    await espera(1500);
    await foto('boton', cabecera);

    await abrir.click();
    const form = p.getByTestId('corregir-nombre');
    await form.getByLabel(e.campo).fill(e.bien);
    await form.getByTestId('corregir-nombre-motivo').fill(e.motivo);
    await espera(600);
    await foto('formulario', form);

    await form.getByRole('button', { name: e.revisar }).click();
    await p.getByTestId('corregir-nombre-confirmar').waitFor({ timeout: 10_000 });
    await espera(400);
    await foto('confirmar', form);

    await form.getByRole('button', { name: e.si }).click();
    await p.getByTestId('corregir-nombre-aviso').waitFor({ timeout: 40_000 });
    await cabecera.getByRole('heading', { level: 1, name: e.bien }).waitFor({ timeout: 30_000 });
    await p.evaluate(() => globalThis.scrollTo(0, 0));
    await espera(1200);
    await p.setViewportSize({ width: 1280, height: 520 });
    await foto('listo');
    await ctx.close();
  }
} finally {
  await navegador.close();
}
console.log(`capturas listas:\n  ${hechas.join('\n  ')}`);
