// Capturas REALES del aviso de restaurantes (C-ANUNCIO-RESTAURANTES, 14 dic 2026, orden urgente de
// Richard por Gerencia) para su guía de Docs — todos los países. Contra un servidor LOCAL propio
// (.recorrido, armado con `PUERTO_RECORRIDO=8797 node scripts/recorrido/preparar.mjs`), con la app web
// real del cliente, la portada y el panel. NO toca el sitio de pruebas ni producción. Datos neutros:
// cuentas «Soporte …» de ejemplo.com y la ciudad como «Ciudad de ejemplo» / «Sample City»
// (C-DOCS-SIN-DATOS-REALES). Español e inglés, cada uno con su pantalla (C-CAPTURAS-POR-IDIOMA), en un
// celular de 375 de ancho. La fecha del navegador va fija dentro del aviso (14 dic 2026).
//   anuncio-restaurantes-cliente-<es|en>  → el aviso al abrir la app Divoox
//   anuncio-restaurantes-web-<es|en>      → el mismo aviso en la web, en el celular
//   anuncio-restaurantes-registro-<es|en> → «Registrar mi restaurante»: el panel en «Crear cuenta»
// Originales en docs/capturas/recorrido/; en Docs: apps/panel/public/docs/recorrido-<nombre>-<es|en>.webp
// Uso: node scripts/recorrido/capturas-anuncio-restaurantes.mjs
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from '@playwright/test';
import { ciudadNeutra, mapaSinRotulos } from './neutro.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const PUERTO = new globalThis.URL(URL).port;
const ORIGINALES = join(RAIZ, 'docs', 'capturas', 'recorrido');
const PUBLICAS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
mkdirSync(ORIGINALES, { recursive: true });
const HORA = new Date('2026-12-14T10:00:00-05:00');
const MIAMI = { latitude: 25.774, longitude: -80.194 };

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

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.88.0.${++ip % 250}`,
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
const LUGAR = {
  pais: 'US',
  estado: 'FL',
  municipio: null,
  ciudad: 'Miami',
  lugarId: 'gn:4164138',
  lat: 25.774,
  lng: -80.194,
};
const NOMBRES = {
  es: { cliente: 'Soporte Cliente Ejemplo', conductor: 'Soporte Conductor Ejemplo' },
  en: { cliente: 'Support Rider Sample', conductor: 'Support Driver Sample' },
};

async function cuenta(rol, idioma) {
  const nombres = idioma === 'en' ? NOMBRES.en : NOMBRES.es;
  const d = await pedir('POST', '/datos/cuentas/registro', {
    nombre: rol === 'cliente' ? nombres.cliente : nombres.conductor,
    correo: `${rol}.anuncio-rest.${idioma}.${Date.now().toString(36)}@ejemplo.com`,
    clave: DATOS.clave,
    rol,
    idioma,
    lugar: LUGAR,
  });
  if (rol === 'repartidor')
    await pedir(
      'POST',
      '/datos/conductor/aviso-ia',
      { acepto: true, plataforma: 'web', desde: 'aviso' },
      d.token,
    ).catch(() => null);
  return { token: d.token, id: d.usuario.id };
}

async function foto(p, nombre, idioma) {
  const png = join(ORIGINALES, `${nombre}-${idioma}.png`);
  await espera(800);
  await p.screenshot({ path: png });
  // Igual que scripts/recorrido/a-docs.mjs: las del celular a 540 de ancho; las de computadora, enteras.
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
let restaurar = null;
try {
  for (let i = 0; ; i++) {
    const ok = await fetch(`${URL}/datos/salud`)
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) break;
    if (i > 90) throw new Error('el servidor local no encendió');
    await espera(2000);
  }
  navegador = mapaSinRotulos(await chromium.launch());

  for (const idioma of ['es', 'en']) {
    restaurar = await ciudadNeutra(sql, 'US-FL-MIAMI', idioma);
    const contexto = async (sesion) => {
      const ctx = await navegador.newContext({
        ...devices['iPhone 13'],
        viewport: { width: 375, height: 760 },
        baseURL: URL,
        locale: idioma === 'en' ? 'en-US' : 'es-US',
        geolocation: MIAMI,
        permissions: ['geolocation'],
      });
      await ctx.addInitScript(
        ([i, pase, id]) => {
          localStorage.setItem('tumbite.idioma', i);
          if (pase) localStorage.setItem('tumbite.sesion', pase);
          if (id) {
            localStorage.setItem(`divoox.permisos.${id}`, '1');
            localStorage.setItem(`divoox.lugar-preguntado.${id}`, '1');
          }
        },
        [idioma, sesion?.token ?? '', sesion?.id ?? ''],
      );
      return ctx;
    };
    const conHora = async (ctx) => {
      const p = await ctx.newPage();
      await p.clock.setFixedTime(HORA);
      return p;
    };

    // 1 · La app Divoox del cliente.
    const cli = await cuenta('cliente', idioma);
    const ctxC = await contexto(cli);
    const c = await conHora(ctxC);
    await c.goto('/app');
    await c.getByTestId('anuncio-interno-restaurantes-2027').waitFor({ timeout: 60_000 });
    await foto(c, 'anuncio-restaurantes-cliente', idioma);
    await ctxC.close();

    // 2 y 3 · La web en el celular y su botón, que abre el panel en «Crear cuenta».
    const ctxW = await contexto(null);
    const w = await conHora(ctxW);
    await w.goto(idioma === 'es' ? '/es' : '/');
    await w.getByTestId('anuncio-interno-restaurantes-2027').waitFor({ timeout: 30_000 });
    await foto(w, 'anuncio-restaurantes-web', idioma);
    await w.getByTestId('anuncio-interno-boton').click();
    await w.waitForURL(/\/panel\?registro=restaurante/);
    await w.getByTestId('registro-continuar').waitFor({ timeout: 30_000 });
    await foto(w, 'anuncio-restaurantes-registro', idioma);
    await ctxW.close();

    await restaurar?.();
    restaurar = null;
  }
} finally {
  await restaurar?.().catch(() => null);
  await navegador?.close().catch(() => null);
  apagar();
}
