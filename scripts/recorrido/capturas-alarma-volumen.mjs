/* eslint-disable security/detect-non-literal-fs-filename -- guion local: carpetas fijas del repositorio */
// C-VOLUMEN-ALARMA (14 dic 2026, Richard por Gerencia) — todos los países. Prueba EN PANTALLA, con el
// superadmin real contra el servidor LOCAL del recorrido (.recorrido; antes: node
// scripts/recorrido/preparar.mjs): el ícono de la alarma en la barra de arriba, abierto con el
// interruptor y la barra de volumen, y la tarjeta «Alarma de avisos» de Configuración con su barra y
// «Probar sonido». Cada paso se comprueba (la barra mueve el volumen y se guarda por cuenta).
//   → docs/capturas/alarma-volumen/<nombre>-<es|en>.png (escritorio, 1440 × 900)
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas}/alarma-volumen-<nombre>-<es|en> (ayuda interna)
// Uso: node scripts/recorrido/capturas-alarma-volumen.mjs
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
// Otra sesión puede tener el puerto del recorrido ocupado: RECORRIDO_URL elige otro (mismo estado).
const URL = process.env.RECORRIDO_URL ?? DATOS.url;
const SALIDA = join(RAIZ, 'docs', 'capturas', 'alarma-volumen');
for (const d of [SALIDA, ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS]) mkdirSync(d, { recursive: true });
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
      'cf-connecting-ip': `10.89.${Math.floor(++ip / 250) % 250}.${ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
function comprobar(cond, paso, evidencia) {
  if (!cond) throw new Error(`FALLA ${paso}: ${evidencia}`);
  console.log(`  ✓ ${paso}: ${evidencia}`);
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
  // La cuenta del equipo de este recorrido.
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
  for (const idioma of ['es', 'en']) {
    console.log(`— ${idioma}`);
    // Cada idioma arranca de fábrica: volumen a 100 y alarma encendida.
    await pedir(
      'PUT',
      '/datos/admin/preferencias/avisos',
      { valor: { sonido: 'si', aparato: 'no', volumen: '100' } },
      eq.token,
    );
    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1440, height: 900 },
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
    const foto = async (nombre) => {
      await espera(600);
      const png = join(SALIDA, `${nombre}-${idioma}.png`);
      await p.screenshot({ path: png });
      copyPrivada(png, nombre);
    };
    const copyPrivada = (png, nombre) => {
      const base = `alarma-volumen-${nombre}-${idioma}`;
      execFileSync('cp', [png, join(ORIGINALES_PRIVADAS, `${base}.png`)]);
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        '82',
        png,
        '-o',
        join(CAPTURAS_PRIVADAS, `${base}.webp`),
      ]);
      console.log(`  → ayuda interna: ${base}.webp`);
    };

    // 1. El acceso rápido de la barra de arriba, abierto.
    await p.goto(`/panel/${ruta}`);
    const nombreIcono = idioma === 'en' ? 'Alarm: sound and volume' : 'Alarma: sonido y volumen';
    const boton = p.getByRole('button', { name: nombreIcono });
    await boton.waitFor({ timeout: 90_000 });
    const barra = p.getByTestId('alarma-volumen');
    // La página puede volver a pintarse al cargar el idioma: se toca hasta que el menú quede abierto.
    for (let intento = 0; intento < 8; intento++) {
      if ((await boton.getAttribute('aria-expanded')) !== 'true') await boton.click();
      if (
        await barra.waitFor({ timeout: 4_000 }).then(
          () => true,
          () => false,
        )
      )
        break;
    }
    await barra.waitFor({ timeout: 5_000 });
    await barra.fill('30');
    comprobar(
      (await p.getByTestId('alarma-volumen-valor').textContent())?.trim() === '30 %',
      'la barra dice 30 %',
      '30 %',
    );
    await foto('acceso');
    // Se guarda por cuenta (1,5 s después del último cambio).
    await espera(2_500);
    const guardada = await pedir('GET', '/datos/admin/preferencias/avisos', undefined, eq.token);
    comprobar(
      guardada.valor?.volumen === '30',
      'el volumen quedó en la cuenta',
      guardada.valor?.volumen,
    );

    // 2. Configuración: la tarjeta de la alarma, con su barra y «Probar sonido».
    await p.goto(`/panel/${ruta}/configuration`);
    const tarjeta = p.getByTestId('ajuste-alarma');
    await tarjeta.waitFor({ timeout: 60_000 });
    comprobar(
      (await tarjeta.getByTestId('alarma-volumen').inputValue()) === '30',
      'Configuración arranca con el 30 % guardado',
      '30',
    );
    await tarjeta.scrollIntoViewIfNeeded();
    await foto('configuracion');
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
