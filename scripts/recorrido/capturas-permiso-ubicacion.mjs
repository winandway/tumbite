// Capturas REALES del permiso para que el Gerente vea la ubicación (C-GERENTE-VE-CON-PERMISO, 7 dic
// 2026) — todos los países. Con Divoox Driver web contra el servidor LOCAL del recorrido (antes:
// node scripts/recorrido/preparar.mjs). Datos de ejemplo, sin ciudades ni personas reales.
//   → docs/capturas/permiso-ubicacion/<nombre>-<es|en>.png y apps/panel/public/docs/<nombre>-<es|en>.webp
// Uso: node scripts/recorrido/capturas-permiso-ubicacion.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const SALIDA = join(RAIZ, 'docs', 'capturas', 'permiso-ubicacion');
mkdirSync(SALIDA, { recursive: true });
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
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const interno = async (ruta, cuerpo = {}) => {
  const r = await fetch(`${URL}/datos/interno/diagnostico/${ruta}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-reloj-secreto': DATOS.relojSecreto },
    body: JSON.stringify(cuerpo),
  });
  if (!r.ok) throw new Error(`${ruta}: ${r.status}`);
  return r.json();
};
const sql = (q) => interno('sql', { sql: q });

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
  navegador = await chromium.launch();
  for (const idioma of ['es', 'en']) {
    const en = idioma === 'en';
    const nombre = en ? 'Megan Ross' : 'Mariana Rojas';
    const correo = `permiso-${idioma}-${Date.now()}@recorrido.test`;
    const alta = await fetch(`${URL}/datos/cuentas/registro`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        correo,
        clave: DATOS.clave,
        nombre: en ? 'James Carter' : 'Luis Pérez',
        rol: 'repartidor',
        idioma,
      }),
    }).then((r) => r.json());
    if (!alta.token) throw new Error(`no se creó la cuenta: ${JSON.stringify(alta)}`);
    // Con ciudad puesta, para que no salga el paso «¿Dónde vives?» detrás.
    await sql(
      `UPDATE usuarios SET zona_id = (SELECT id FROM zonas WHERE pais = '${en ? 'US' : 'VE'}' ORDER BY activa DESC LIMIT 1) WHERE id = '${alta.usuario.id}'`,
    );
    await fetch(`${URL}/datos/conductor/aviso-ia`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${alta.token}` },
      body: JSON.stringify({ acepto: true, plataforma: 'web', desde: 'aviso' }),
    });
    const ctx = await navegador.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      baseURL: URL,
      locale: en ? 'en-US' : 'es-US',
    });
    await ctx.addInitScript(
      ([pase, u, i]) => {
        localStorage.setItem('tumbite.idioma', i);
        localStorage.setItem('tumbite.sesion', pase);
        localStorage.setItem(`divoox.permisos.${u}`, '1');
        localStorage.setItem(`divoox.lugar-preguntado.${u}`, '1');
      },
      [alta.token, alta.usuario.id, idioma],
    );
    const p = await ctx.newPage();
    // C-DOCS-SIN-DATOS-REALES: el código de la captura es uno imposible.
    await p.route('**/datos/repartidor/invitaciones', async (r) => {
      const real = await r.fetch();
      const texto = await real.text();
      const codigo = /"codigo":"([^"]+)"/.exec(texto)?.[1];
      return r.fulfill({
        response: real,
        body: codigo ? texto.replaceAll(codigo, 'EJEMPLO01') : texto,
      });
    });
    await p.route('**/datos/cuentas/lugar', async (r) => {
      if (r.request().method() !== 'GET') return r.fallback();
      const real = await r.fetch();
      return r.fulfill({ response: real, json: { ...(await real.json()), falta: false } });
    });
    let permitido = null;
    await p.route('**/datos/repartidor/mi-gerente', (r) =>
      r.fulfill({
        json: {
          tipo: 'gerente',
          nuevo: false,
          ubicacionLider: { nombre, permitido },
          gerente: {
            nombre,
            iniciales: 'MR',
            esUsted: false,
            conductores: 48,
            pais: en ? 'US' : 'VE',
            telefono: null,
            telefonoUrl: null,
            whatsappUrl: null,
            grupoUrl: null,
            venta: null,
            pagoMovil: null,
            formasPago: [],
          },
        },
      }),
    );
    await p.route('**/datos/repartidor/mi-gerente/ubicacion', (r) =>
      r.fulfill({ json: { nombre, permitido: true } }),
    );
    const captura = async (n) => {
      await p.screenshot({ path: join(SALIDA, `${n}-${idioma}.png`) });
      console.log(`✓ ${n}-${idioma}.png`);
    };
    await p.goto('/driver');
    await p
      .getByTestId('permiso-ubicacion-lider')
      .waitFor({ timeout: 45_000 })
      .catch(async (x) => {
        await captura('fallo');
        throw x;
      });
    await espera(1_500);
    await captura('permiso-gerente-pregunta');
    await p.getByTestId('permiso-ubicacion-permitir').click();
    await p.getByTestId('permiso-ubicacion-lider').waitFor({ state: 'detached' });
    permitido = true;
    await p.goto('/driver/equipo');
    const sw = p.getByTestId('permiso-ubicacion-interruptor');
    await sw.waitFor({ timeout: 45_000 });
    await sw.scrollIntoViewIfNeeded();
    await espera(1_000);
    await captura('permiso-gerente-interruptor');
    await ctx.close();
  }
} finally {
  await navegador?.close();
  try {
    process.kill(-servidor.pid);
  } catch {
    /* ya apagado */
  }
}
