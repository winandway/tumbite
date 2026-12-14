// Capturas REALES del enlace de invitación que une solo (C-ENLACE-INVITA-SOLO, 14 dic 2026, orden de
// Richard por Gerencia) para sus guías de Docs — todos los países. Contra un servidor LOCAL propio
// (.recorrido, armado con `PUERTO_RECORRIDO=8798 node scripts/recorrido/preparar.mjs`), con la página
// real del enlace y la app web real del cliente. NO toca el sitio de pruebas ni producción. Quién
// invita sale de una respuesta fija con nombre y código de ejemplo (C-DOCS-SIN-DATOS-REALES): «Andrés
// Ejemplo» / «Andrew Sample», EJEMPLO01. Español e inglés, cada uno con su pantalla
// (C-CAPTURAS-POR-IDIOMA), en un celular de 375 de ancho.
//   enlace-invita-equipo-<es|en>   → la página del enlace de un Gerente de Zona (sin código a la vista)
//   enlace-invita-cliente-<es|en>  → la página del enlace «Invita a tus clientes» de un conductor
//   enlace-invita-registro-<es|en> → «Crear mi cuenta» en la app web: «Te invitó …», sin escribir nada
// Originales en docs/capturas/recorrido/; en Docs: apps/panel/public/docs/recorrido-<nombre>-<es|en>.webp
// Uso: node scripts/recorrido/capturas-enlace-invita.mjs
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from '@playwright/test';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const PUERTO = new globalThis.URL(URL).port;
const ORIGINALES = join(RAIZ, 'docs', 'capturas', 'recorrido');
const PUBLICAS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
mkdirSync(ORIGINALES, { recursive: true });

const servidor = spawn(
  'npx',
  [
    'wrangler',
    'dev',
    '-c',
    '.recorrido/wrangler.jsonc',
    '--port',
    PUERTO,
    '--persist-to',
    '.recorrido/estado',
  ],
  { cwd: RAIZ, stdio: 'ignore', detached: true },
);
const apagar = () => {
  try {
    process.kill(-servidor.pid);
  } catch {
    /* ya estaba apagado */
  }
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const QUIEN = {
  es: { nombre: 'ANDRÉS EJEMPLO', equipo: 'Equipo Ejemplo', ciudad: 'Ciudad de ejemplo' },
  en: { nombre: 'ANDREW SAMPLE', equipo: 'Sample Team', ciudad: 'Sample City' },
};

async function foto(p, nombre, idioma) {
  const png = join(ORIGINALES, `${nombre}-${idioma}.png`);
  await espera(800);
  await p.screenshot({ path: png });
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '82',
    '-resize',
    '540',
    '0',
    png,
    '-o',
    join(PUBLICAS, `recorrido-${nombre}-${idioma}.webp`),
  ]);
  console.log(`captura: ${nombre}-${idioma}`);
}

let navegador;
try {
  for (let i = 0; ; i++) {
    const ok = await fetch(`${URL}/datos/salud`)
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) break;
    if (i > 90) throw new Error('el servidor local no encendió');
    await espera(2000);
  }
  navegador = await chromium.launch();
  for (const idioma of ['es', 'en']) {
    const q = idioma === 'en' ? QUIEN.en : QUIEN.es;
    const ctx = await navegador.newContext({
      ...devices['iPhone 13'],
      viewport: { width: 375, height: 760 },
      baseURL: URL,
      locale: idioma === 'en' ? 'en-US' : 'es-US',
    });
    await ctx.addInitScript((i) => {
      localStorage.setItem('tumbite.idioma', i);
      for (const id of ['flota-pesada-2027', 'restaurantes-2027'])
        localStorage.setItem(`divoox:anuncio-interno:${id}`, '2999-12-31');
    }, idioma);
    // Quién invita: una respuesta fija, con nombre y código de ejemplo.
    let gerente = true;
    await ctx.route('**/datos/publico/invitacion/**', (r) =>
      r.fulfill({
        json: {
          invitacion: {
            codigo: 'EJEMPLO01',
            nombre: q.nombre,
            equipo: gerente ? q.equipo : null,
            ciudad: gerente ? q.ciudad : null,
            gerente,
            linea: false,
            deConductor: !gerente,
          },
        },
      }),
    );
    const p = await ctx.newPage();
    const ruta = idioma === 'es' ? '/es/join/EJEMPLO01' : '/join/EJEMPLO01';

    // 1 · El enlace de un Gerente de Zona: sin código a la vista.
    await p.goto(ruta);
    await p.getByTestId('invitacion-guardada').waitFor({ timeout: 30_000 });
    await foto(p, 'enlace-invita-equipo', idioma);

    // 2 · El enlace «Invita a tus clientes» de un conductor.
    gerente = false;
    await p.goto(`${ruta}?para=cliente`);
    await p.getByTestId('invitacion-web-cliente').waitFor({ timeout: 30_000 });
    await foto(p, 'enlace-invita-cliente', idioma);

    // 3 · «Crear mi cuenta»: la app web abre y dice quién lo invitó, sin casilla que llenar.
    await p.getByTestId('invitacion-web-cliente').click();
    await p.waitForURL(/\/app\//);
    // La pantalla de entrar se anima al abrir: el enlace a «Crear cuenta» se toca sin esperar a que pare.
    const crear = p.getByText(
      idioma === 'en' ? 'New here? Create your account' : '¿Eres nuevo? Crea tu cuenta',
    );
    await crear.waitFor({ state: 'attached', timeout: 60_000 });
    await espera(1500);
    await crear.dispatchEvent('click');
    await p.getByTestId('registro-te-invito').waitFor({ timeout: 30_000 });
    await foto(p, 'enlace-invita-registro', idioma);
    await ctx.close();
  }
} finally {
  await navegador?.close().catch(() => null);
  apagar();
}
