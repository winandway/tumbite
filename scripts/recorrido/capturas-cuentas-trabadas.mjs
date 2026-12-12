// Capturas REALES de «Cuentas trabadas» (C-CUENTAS-TRABADAS) para la AYUDA INTERNA del panel —
// todos los países. Arma un servidor LOCAL propio (carpeta .recorrido, solo servidor + el panel ya
// compilado), lo enciende, toma la captura y lo apaga. NO toca el sitio de pruebas ni producción.
// La pantalla es la real; sus datos son de EJEMPLO («Zona Norte», nombres «Soporte …», códigos
// imposibles; ninguna persona real).
//   cuentas-trabadas-lista-<es|en> → cada conductor trabado con el motivo y el botón que lo arregla
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio)
// Antes: npm run build -w @tumbite/panel
// Uso: node scripts/recorrido/capturas-cuentas-trabadas.mjs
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
  const zona = idioma === 'en' ? 'North Zone' : 'Zona Norte';
  // C-TRABADAS-AUTO: en qué va cada caso (lo que necesita a una persona sale arriba).
  const caso = (estado, avisos, porque = null) => ({
    estado,
    avisos,
    via: avisos ? 'whatsapp' : null,
    porque,
    ultimoAvisoEn: avisos ? hace(5) : null,
  });
  const fila = (n, nombre, motivo, horas, conectado = false, suCaso = caso('en_espera', 0)) => ({
    caso: suCaso,
    conductorId: `ejemplo-${n}`,
    nombre,
    codigo: `XX-EJE-00000${n}`,
    zonaId: idioma === 'en' ? 'US-EJEMPLO' : 'XX-EJEMPLO',
    zona,
    conectado,
    motivos: [{ motivo, desde: hace(horas), referencia: null }],
    desde: hace(horas),
  });
  return {
    cuentas: [
      fila(
        1,
        idioma === 'en' ? 'Support Driver One' : 'Soporte Conductor Uno',
        'viaje_trabado',
        4,
        false,
        caso('necesita_persona', 1, 'viaje'),
      ),
      fila(
        2,
        idioma === 'en' ? 'Support Driver Two' : 'Soporte Conductor Dos',
        'ofertas_sin_respuesta',
        2,
        true,
        caso('avisado', 1),
      ),
      fila(
        3,
        idioma === 'en' ? 'Support Driver Three' : 'Soporte Conductor Tres',
        'sin_avisos',
        30,
        false,
        caso('avisado', 2),
      ),
      fila(
        4,
        idioma === 'en' ? 'Support Driver Four' : 'Soporte Conductor Cuatro',
        'nunca_conectado',
        50,
      ),
      fila(
        5,
        idioma === 'en' ? 'Support Driver Five' : 'Soporte Conductor Cinco',
        'sin_conectarse',
        110,
        false,
        caso('necesita_persona', 2, 'sin_cambio'),
      ),
    ],
    destrabadas: [
      {
        conductorId: 'ejemplo-6',
        nombre: idioma === 'en' ? 'Support Driver Six' : 'Soporte Conductor Seis',
        zona,
        cerradoEn: hace(3),
        avisos: 1,
        via: 'whatsapp',
      },
    ],
    ajustes: { avisos: true, desconectar: true, ofertasSeguidas: 3 },
  };
};

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = '8795';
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
    await s.route('**/datos/admin/cuentas-trabadas', (r) =>
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(ejemplo(idioma)) }),
    );
    await s.goto(`/panel/${ruta}/stuck-accounts`);
    await s.getByTestId('trabada-motivos-ejemplo-1').waitFor({ timeout: 60_000 });
    await espera(1200);
    const png = join(ORIGINALES_PRIVADAS, `cuentas-trabadas-lista-${idioma}.png`);
    await s.screenshot({ path: png, fullPage: true });
    execFileSync('cwebp', [
      '-quiet',
      '-q',
      '82',
      png,
      '-o',
      join(CAPTURAS_PRIVADAS, `cuentas-trabadas-lista-${idioma}.webp`),
    ]);
    console.log(`cuentas-trabadas-lista-${idioma}`);
    await ctx.close();
  }
} finally {
  await navegador?.close();
  apagar();
}
console.log('capturas de Cuentas trabadas listas en la carpeta privada de la ayuda interna');
