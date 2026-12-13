// C-FILA-CABE (12 dic 2026): barre las páginas públicas del sitio y la entrada de los paneles en
// ancho de celular (320, 360, 375 y 430), en español y en inglés, contra el servidor LOCAL del
// recorrido, y dice qué página se mueve de lado o tiene algo que se sale de la pantalla.
// Uso: node scripts/diseno/barrido-web-celular.mjs   (CAPTURAS=1 guarda la foto de cada página)
/* eslint-disable security/detect-non-literal-fs-filename, no-undef -- guion local; `document` corre en el navegador */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const RAIZ = join(import.meta.dirname, '..', '..');
const CARPETA = process.env.CARPETA_RECORRIDO ?? '.recorrido';
const ETIQUETA = process.env.ETIQUETA ?? 'despues';
const URL = JSON.parse(readFileSync(join(RAIZ, CARPETA, 'datos.json'), 'utf8')).url;
const SALIDA = join(
  homedir(),
  'Documents',
  'Entregas',
  'Divoox',
  'pantallas-sin-desborde',
  ETIQUETA,
  'web',
);
const ANCHOS = (process.env.ANCHOS ?? '320,360,375,430').split(',').map(Number);
const PAGINAS = [
  '/',
  '/how-it-works',
  '/download',
  '/flex',
  '/zone-managers',
  '/register-line',
  '/calculator',
  '/contact',
  '/support',
  '/track',
  '/brand',
  '/docs',
  '/privacy',
  '/terms',
  '/driver-terms',
  '/restaurant-terms',
  '/promo-terms',
  '/sms-consent',
  '/delete-account',
  '/es',
  '/es/how-it-works',
  '/es/download',
  '/es/flex',
  '/es/zone-managers',
  '/es/register-line',
  '/es/calculator',
  '/es/contact',
  '/es/support',
  '/es/track',
  '/es/brand',
  '/es/docs',
  '/es/privacy',
  '/es/terms',
  '/es/driver-terms',
  '/es/restaurant-terms',
  '/es/promo-terms',
  '/es/sms-consent',
  '/es/delete-account',
  '/panel',
  '/panel/business',
  '/panel/restaurant',
  '/franchise',
  '/es/franchise',
];
const medir = () => {
  const ancho = document.documentElement.clientWidth;
  const fallos = [];
  if (document.documentElement.scrollWidth > ancho + 1)
    fallos.push(`la página se mueve de lado: ${document.documentElement.scrollWidth} px`);
  const aSalvo = (el) => {
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const o = getComputedStyle(a).overflowX;
      if (o === 'auto' || o === 'scroll') return true;
      if (o === 'hidden' || o === 'clip') {
        const r = a.getBoundingClientRect();
        if (r.left >= -1 && r.right <= ancho + 1) return true;
      }
    }
    return false;
  };
  for (const el of Array.from(document.querySelectorAll('body *'))) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.opacity === '0' || s.position === 'fixed') continue;
    if (aSalvo(el)) continue;
    if (r.right > ancho + 1 || r.left < -1)
      fallos.push(
        `se sale: <${el.tagName.toLowerCase()} class="${String(el.className).slice(0, 50)}"> «${(el.textContent ?? '').trim().slice(0, 30)}» (${Math.round(r.left)} a ${Math.round(r.right)})`,
      );
  }
  return [...new Set(fallos)].slice(0, 6);
};
// El panel del equipo por dentro: una cuenta del equipo de esta corrida local (su correo está en la
// lista del servidor local) y la dirección que el servidor le da. Nada de esto existe fuera de aquí.
const DATOS = JSON.parse(readFileSync(join(RAIZ, CARPETA, 'datos.json'), 'utf8'));
let pase = null;
try {
  const cab = { 'content-type': 'application/json', 'cf-connecting-ip': '10.94.1.7' };
  let r = await fetch(`${URL}/datos/cuentas/entrar`, {
    method: 'POST',
    headers: cab,
    body: JSON.stringify({ correo: DATOS.correoEquipo, clave: DATOS.clave }),
  });
  if (!r.ok)
    r = await fetch(`${URL}/datos/cuentas/registro`, {
      method: 'POST',
      headers: cab,
      body: JSON.stringify({
        nombre: 'Soporte Equipo',
        correo: DATOS.correoEquipo,
        clave: DATOS.clave,
        rol: 'cliente',
        lugar: {
          pais: 'US',
          estado: 'FL',
          municipio: null,
          ciudad: 'Miami',
          lugarId: 'gn:4164138',
          lat: 25.774,
          lng: -80.194,
        },
      }),
    });
  const d = await r.json();
  // Igual que el recorrido: la semilla de esta corrida local vuelve del equipo a la cuenta.
  await fetch(`${URL}/datos/cuentas/hacer-admin`, {
    method: 'POST',
    headers: { ...cab, authorization: `Bearer ${d.token}` },
    body: JSON.stringify({ semilla: DATOS.semilla }),
  });
  const rr = await fetch(`${URL}/datos/admin/ruta`, {
    headers: { authorization: `Bearer ${d.token}` },
  });
  const { ruta } = await rr.json();
  if (d.token && ruta) {
    pase = d.token;
    for (const x of [
      '',
      'verifications',
      'customers',
      'restaurants',
      'campaign',
      'city-operations',
      'stuck-accounts',
      'live',
      'orders',
      'tickets',
      'camila',
      'rides',
      'moderation',
      'signup-reminders',
      'drivers',
      'zone-managers',
      'zone-manager-applications',
      'signups',
      'cities-catalog',
      'city-waitlist',
      'settings',
    ])
      PAGINAS.push(`/panel/${ruta}${x ? `/${x}` : ''}`);
  } else console.log('panel del equipo: sin sesión; se mide solo lo público');
} catch (e) {
  console.log(`panel del equipo: ${String(e).slice(0, 120)}`);
}
const navegador = await chromium.launch();
const informe = [];
for (const ancho of ANCHOS) {
  const ctx = await navegador.newContext({
    viewport: { width: ancho, height: 780 },
    isMobile: true,
    hasTouch: true,
    baseURL: URL,
    deviceScaleFactor: 2,
  });
  if (pase)
    await ctx.addCookies([{ name: 'tumbite_sesion', value: pase, domain: 'localhost', path: '/' }]);
  await ctx.addInitScript(() => localStorage.setItem('tumbite.idioma', 'es'));
  const p = await ctx.newPage();
  for (const ruta of PAGINAS) {
    try {
      const r = await p.goto(ruta, { waitUntil: 'networkidle', timeout: 30_000 });
      if (!r || r.status() >= 400) {
        console.log(`· ${ruta}: ${r?.status()}`);
        continue;
      }
      await p.evaluate(() => document.fonts.ready.then(() => true));
      await p.waitForTimeout(400);
      const fallos = await p.evaluate(medir);
      informe.push({ ruta: ruta.replace(/^\/panel\/[^/]+/, '/panel/…'), ancho, fallos });
      if (process.env.CAPTURAS || fallos.length) {
        mkdirSync(SALIDA, { recursive: true });
        await p.screenshot({
          path: join(
            SALIDA,
            `${
              ruta
                .replace(/^\/panel\/[^/]+/, '/panel/equipo')
                .replace(/\W+/g, '-')
                .replace(/^-|-$/g, '') || 'portada'
            }-${ancho}.png`,
          ),
          fullPage: false,
        });
      }
      const visible = ruta.replace(/^\/panel\/[^/]+/, '/panel/…');
      if (fallos.length) console.log(`✗ ${visible} @${ancho}\n   ${fallos.join('\n   ')}`);
    } catch (e) {
      console.log(`· ${ruta}: ${String(e).split('\n')[0].slice(0, 100)}`);
    }
  }
  await ctx.close();
}
await navegador.close();
mkdirSync(SALIDA, { recursive: true });
writeFileSync(join(SALIDA, 'informe-web.json'), JSON.stringify(informe, null, 2));
console.log(
  `\n${informe.length} páginas medidas, ${informe.filter((x) => x.fallos.length).length} con algo que se sale (${ETIQUETA}).`,
);
