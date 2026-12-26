// Capturas REALES de «Vehículo sin fotos» (C-VEHICULO-SIN-FOTOS) — todos los países. Arma un servidor
// LOCAL propio (carpeta .recorrido, solo servidor + el panel ya compilado), lo enciende, toma las
// capturas y lo apaga. NO toca el sitio de pruebas ni producción, y no manda ningún mensaje.
// Las pantallas son las reales; sus datos son de EJEMPLO (nombres «… Ejemplo», ciudades «Zona
// Norte» y «Zona Sur», celulares imposibles; ninguna persona real).
//   cuentas-trabadas-sin-fotos-lista-<es|en>        → la lista dentro de «Cuentas trabadas» (ayuda interna)
//   cuentas-trabadas-sin-fotos-recordatorio-<es|en> → el interruptor por ciudad en Configuración (ayuda interna)
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio)
//   gerente-vehiculo-sin-fotos-<es|en>.png  → la lista en el panel del Gerente (Docs públicos), en
//   .recorrido/gerente (de ahí se pasa a WebP en apps/panel/public/docs)
// Antes: npm run build -w @tumbite/panel
// Uso: node scripts/recorrido/capturas-vehiculo-sin-fotos.mjs
/* eslint-disable security/detect-non-literal-fs-filename -- guion local: carpetas fijas del repositorio y de la carpeta privada */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

/** Hace `h` horas, como lo guarda el servidor («AAAA-MM-DD HH:MM:SS» en UTC). */
const hace = (h) =>
  new Date(Date.now() - h * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');
const ejemplo = (idioma) => {
  const en = idioma === 'en';
  const norte = en ? 'North Zone' : 'Zona Norte';
  const sur = en ? 'South Zone' : 'Zona Sur';
  const tel = (n) => (en ? `+1248555010${n}` : `+58414555010${n}`);
  const fila = (n, nombre, ciudad, tipo, horas, extra = {}) => ({
    conductorId: `ejemplo-${n}`,
    nombre,
    telefono: tel(n),
    zonaId: ciudad === norte ? 'XX-NORTE' : 'XX-SUR',
    ciudad,
    tipo,
    desde: hace(horas),
    identidad: 'aprobado',
    conApp: true,
    ultimoMensajeEn: null,
    ...extra,
  });
  return {
    conductores: [
      fila(1, en ? 'Daniel Sample' : 'Daniel Ejemplo', norte, 'moto', 290),
      fila(2, en ? 'Laura Sample' : 'Laura Ejemplo', norte, 'carro', 130, {
        conApp: false,
        identidad: 'sin_enviar',
      }),
      fila(3, en ? 'Mateo Sample' : 'Mateo Ejemplo', sur, 'moto', 52, {
        ultimoMensajeEn: hace(26),
      }),
    ],
  };
};
const ciudades = (idioma) => {
  const en = idioma === 'en';
  const c = (zonaId, ciudad, sinFotos, conWhatsapp, conIdentidad, todoEncendido) => ({
    zonaId,
    ciudad,
    pais: en ? 'US' : 'XX',
    sinFotos,
    conWhatsapp,
    conIdentidad,
    alcanzables: Math.round(sinFotos * 0.6),
    todoEncendido,
    encendido: todoEncendido,
  });
  return {
    ciudades: [
      c('XX-NORTE', en ? 'North Zone' : 'Zona Norte', 40, 22, 27, false),
      c('XX-SUR', en ? 'South Zone' : 'Zona Sur', 35, 19, 24, false),
      c('XX-ESTE', en ? 'East Zone' : 'Zona Este', 14, 9, 11, true),
    ],
  };
};

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = '8797';
const DIR = join(RAIZ, '.recorrido');
execSync('node scripts/recorrido/preparar.mjs', {
  cwd: RAIZ,
  stdio: 'inherit',
  env: { ...process.env, SOLO_SERVIDOR: '1', PUERTO_RECORRIDO: PUERTO },
});
cpSync(join(RAIZ, 'apps/panel/dist'), join(DIR, 'sitio'), { recursive: true });
const DATOS = JSON.parse(readFileSync(join(DIR, 'datos.json'), 'utf8'));
const URL = DATOS.url;
mkdirSync(ORIGINALES_PRIVADAS, { recursive: true });
mkdirSync(CAPTURAS_PRIVADAS, { recursive: true });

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
      'cf-connecting-ip': `10.85.0.${++ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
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
    const ok = await fetch(`${URL}/datos/salud`)
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) break;
    if (i > 90) throw new Error('el servidor local no encendió');
    await espera(2000);
  }
  const reg = await pedir('POST', '/datos/cuentas/registro', {
    nombre: 'Divoox Soporte',
    correo: DATOS.correoEquipo,
    clave: DATOS.clave,
    rol: 'cliente',
    idioma: 'es',
  });
  await pedir('POST', '/datos/cuentas/hacer-admin', { semilla: DATOS.semilla }, reg.token);
  const dueno = (
    await pedir('POST', '/datos/cuentas/entrar', { correo: DATOS.correoEquipo, clave: DATOS.clave })
  ).token;
  const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, dueno)).ruta;
  // El mapa de Google solo abre en los dominios de Divoox: con CAPTURA_HOST (p. ej. el sitio de
  // pruebas) el navegador llama a este servidor local con ese nombre y el mapa sale en la foto.
  const host = process.env.CAPTURA_HOST;
  navegador = await chromium.launch(
    host ? { args: [`--host-resolver-rules=MAP ${host}:80 127.0.0.1:${PUERTO}`] } : {},
  );

  for (const idioma of ['es', 'en']) {
    const ctx = await navegador.newContext({
      baseURL: host ? `http://${host}` : URL,
      viewport: { width: 1180, height: 860 },
      deviceScaleFactor: 1,
      locale: idioma === 'en' ? 'en-US' : 'es-US',
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    await ctx.addCookies([
      {
        name: 'tumbite_sesion',
        value: dueno,
        domain: host ?? 'localhost',
        path: '/',
        httpOnly: true,
      },
    ]);
    const s = await ctx.newPage();
    const fijo = (cuerpo) => (r) =>
      r.request().method() === 'GET'
        ? r.fulfill({ contentType: 'application/json', body: JSON.stringify(cuerpo) })
        : r.abort();
    await s.route('**/datos/admin/vehiculos-sin-fotos', fijo(ejemplo(idioma)));
    await s.route('**/datos/admin/recordatorio-foto-vehiculo', fijo(ciudades(idioma)));
    const guardar = async (elemento, nombre) => {
      await s.addStyleTag({
        content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
      });
      await elemento.scrollIntoViewIfNeeded();
      await espera(800);
      const png = join(ORIGINALES_PRIVADAS, `${nombre}-${idioma}.png`);
      await elemento.screenshot({ path: png });
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        '82',
        png,
        '-o',
        join(CAPTURAS_PRIVADAS, `${nombre}-${idioma}.webp`),
      ]);
      console.log(`${nombre}-${idioma}`);
    };

    // 1. La lista, dentro de «Cuentas trabadas».
    await s.goto(`/panel/${ruta}/stuck-accounts`);
    const lista = s.getByTestId('vehiculos-sin-fotos');
    await lista.getByTestId('vehiculo-sin-fotos').first().waitFor({ timeout: 60_000 });
    const texto = await lista.innerText();
    if (!/WhatsApp/.test(texto))
      throw new Error(`${idioma}: la lista no trae el botón de WhatsApp`);
    await guardar(lista, 'cuentas-trabadas-sin-fotos-lista');

    // 2. El interruptor por ciudad, en Configuración.
    await s.goto(`/panel/${ruta}/configuration`);
    const tarjeta = s.getByTestId('recordatorio-foto-vehiculo');
    await tarjeta.getByTestId('recordatorio-foto-vehiculo-XX-NORTE').waitFor({ timeout: 60_000 });
    await guardar(tarjeta, 'cuentas-trabadas-sin-fotos-recordatorio');
    await ctx.close();
  }

  // 3. La lista en el panel del Gerente de Zona (Docs públicos), con el guion de su panel.
  execFileSync(
    'node',
    ['scripts/docs/capturar-panel-gerente.mjs', URL, join(DIR, 'gerente'), 'vehiculo-sin-fotos'],
    { cwd: RAIZ, stdio: 'inherit' },
  );
} finally {
  await navegador?.close();
  apagar();
}
console.log('capturas de Vehículo sin fotos listas');
