// Capturas REALES de «Ciudades y municipios» (C-CIUDADES-MUNICIPIOS) para la AYUDA INTERNA del panel.
// Arma un servidor LOCAL propio (carpeta .recorrido, solo servidor + el panel ya compilado), lo
// enciende, toma las capturas y lo apaga. NO toca el sitio de pruebas ni producción.
// La pantalla es la real; los números son de EJEMPLO (C-CAPTURAS-POR-IDIOMA): en español, ciudades de
// Aragua con cuentas inventadas; en inglés, ciudades cerca de Novi, Michigan. Ninguna persona real.
//   ciudades-municipios-lista-<es|en>    → la tabla con habitantes estimados y penetración
//   ciudades-municipios-segmentar-<es|en> → un eje elegido y la tabla por habitantes
//   ciudades-municipios-importar-<es|en> → «Importar lista» (en español, con la lista leída)
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio)
// Antes: npm run build -w @tumbite/panel
// Uso: node scripts/recorrido/capturas-ciudades-municipios.mjs
/* eslint-disable security/detect-non-literal-fs-filename -- guion local: carpetas fijas del repositorio y de la carpeta privada */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = '8796';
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

/** Una fila de ejemplo con su penetración calculada como la calcula el servidor. */
function fila(pais, estadoCodigo, estado, ciudad, municipio, habitantes, prioridad, zonaId, c) {
  const eje = EJES.get(`${pais}-${estadoCodigo}`)?.at(prioridad - 1) ?? '';
  const [clientes, conductores, comercios, verificados, pendientes] = c;
  const registrados = clientes + conductores + comercios;
  return {
    id: `${pais}-${estadoCodigo}-${municipio}-${ciudad}`.toLowerCase().replace(/\s+/g, '-'),
    pais,
    estadoCodigo,
    estado,
    ciudad,
    municipio,
    habitantes,
    prioridad,
    eje,
    zonaId,
    clientes,
    conductores,
    comercios,
    registrados,
    verificados,
    pendientes,
    penetracion: habitantes ? (registrados / habitantes) * 100 : null,
  };
}

// Los ejes de campaña: en español los de Aragua que nombró Richard; en inglés, ejemplos de Michigan.
const EJES = new Map([
  ['VE-D', ['Gran Maracay', 'Eje Este / Corredor Industrial', 'Costa, Montaña y Sur']],
  ['US-MI', ['Greater Novi', 'West Oakland Corridor', 'Outer Ring']],
]);

const EJEMPLO = {
  es: {
    ciudades: [
      fila(
        'VE',
        'D',
        'Aragua',
        'Maracay',
        'Girardot',
        475000,
        1,
        'VE-ARA-MARACAY',
        [412, 63, 18, 54, 27],
      ),
      fila(
        'VE',
        'D',
        'Aragua',
        'Turmero',
        'Santiago Mariño',
        250000,
        1,
        'VE-ARA-MARACAY',
        [138, 22, 6, 19, 9],
      ),
      fila(
        'VE',
        'D',
        'Aragua',
        'Santa Rita',
        'Francisco Linares Alcántara',
        147500,
        1,
        'VE-ARA-MARACAY',
        [61, 11, 3, 9, 5],
      ),
      fila(
        'VE',
        'D',
        'Aragua',
        'Palo Negro',
        'Libertador',
        137500,
        1,
        'VE-ARA-MARACAY',
        [44, 9, 2, 7, 4],
      ),
      fila(
        'VE',
        'D',
        'Aragua',
        'El Limón',
        'Mario Briceño Iragorry',
        117500,
        1,
        'VE-ARA-MARACAY',
        [39, 6, 1, 5, 2],
      ),
      fila(
        'VE',
        'D',
        'Aragua',
        'La Victoria',
        'José Félix Ribas',
        170000,
        2,
        'VE-ARA-MARACAY',
        [21, 4, 0, 2, 2],
      ),
      fila('VE', 'D', 'Aragua', 'Cagua', 'Sucre', 137500, 2, 'VE-ARA-MARACAY', [17, 3, 1, 3, 1]),
      fila(
        'VE',
        'D',
        'Aragua',
        'Villa de Cura',
        'Zamora',
        167500,
        2,
        'VE-ARA-MARACAY',
        [8, 1, 0, 0, 1],
      ),
      fila(
        'VE',
        'D',
        'Aragua',
        'La Colonia Tovar',
        'Tovar',
        22500,
        3,
        'VE-ARA-MARACAY',
        [0, 0, 0, 0, 0],
      ),
    ],
    zonas: [{ id: 'VE-ARA-MARACAY', nombre: 'Maracay', pais: 'VE' }],
    estados: [{ pais: 'VE', codigo: 'D', nombre: 'Aragua', ciudades: 18 }],
  },
  en: {
    ciudades: [
      fila(
        'US',
        'MI',
        'Michigan',
        'Novi',
        'Oakland County',
        66000,
        1,
        'US-MI-NOVI',
        [388, 52, 14, 47, 19],
      ),
      fila(
        'US',
        'MI',
        'Michigan',
        'Farmington Hills',
        'Oakland County',
        83000,
        1,
        'US-MI-NOVI',
        [205, 31, 9, 28, 12],
      ),
      fila(
        'US',
        'MI',
        'Michigan',
        'Wixom',
        'Oakland County',
        17000,
        2,
        'US-MI-NOVI',
        [42, 6, 2, 6, 2],
      ),
      fila(
        'US',
        'MI',
        'Michigan',
        'Northville',
        'Wayne County',
        6000,
        2,
        'US-MI-NOVI',
        [19, 2, 1, 2, 1],
      ),
      fila(
        'US',
        'MI',
        'Michigan',
        'South Lyon',
        'Oakland County',
        12000,
        3,
        'US-MI-NOVI',
        [0, 0, 0, 0, 0],
      ),
    ],
    zonas: [{ id: 'US-MI-NOVI', nombre: 'Novi', pais: 'US' }],
    estados: [{ pais: 'US', codigo: 'MI', nombre: 'Michigan', ciudades: 5 }],
  },
};

/** La lista que se importa en la captura en español: una parte de Carabobo, con una fila mal. */
const LISTA_CARABOBO = [
  {
    estado: 'Carabobo',
    ciudad: 'Valencia',
    municipio: 'Valencia',
    habitantes_estimados: 900000,
    prioridad: 1,
  },
  {
    estado: 'Carabobo',
    ciudad: 'Guacara',
    municipio: 'Guacara',
    habitantes_estimados: 200000,
    prioridad: 1,
  },
  {
    estado: 'Carabobo',
    ciudad: 'Puerto Cabello',
    municipio: 'Puerto Cabello',
    habitantes_estimados: 200000,
    prioridad: 2,
  },
  {
    estado: 'Carabobo',
    ciudad: 'Tocuyito',
    municipio: 'Libertador',
    habitantes_estimados: 180000,
    prioridad: 5,
  },
];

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
async function pedir(metodo, ruta, cuerpo, token) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.86.0.${++ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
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
  navegador = await chromium.launch();

  for (const idioma of ['es', 'en']) {
    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1600, height: 900 },
      deviceScaleFactor: 1,
      locale: idioma === 'en' ? 'en-US' : 'es-US',
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: dueno, domain: 'localhost', path: '/', httpOnly: true },
    ]);
    const s = await ctx.newPage();
    await s.route('**/datos/admin/ciudades-catalogo*', (r) =>
      r.fulfill({
        contentType: 'application/json',
        body: JSON.stringify(idioma === 'es' ? EJEMPLO.es : EJEMPLO.en),
      }),
    );
    const privada = async (nombre) => {
      const base = `ciudades-municipios-${nombre}-${idioma}`;
      const png = join(ORIGINALES_PRIVADAS, `${base}.png`);
      await s.screenshot({ path: png });
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        '82',
        png,
        '-o',
        join(CAPTURAS_PRIVADAS, `${base}.webp`),
      ]);
      console.log(base);
    };
    await s.goto(`/panel/${ruta}/cities-catalog`);
    await s.getByTestId('tabla-penetracion').waitFor({ timeout: 60_000 });
    await espera(1200);
    await privada('lista');
    // Segmentar: el eje de prioridad 1 y la tabla de mayor a menor por habitantes. El primer toque de
    // la página lo toma el aviso «activar la alarma de avisos»: se reintenta.
    const primerEje = s.getByTestId('suma-ejes').getByRole('button').first();
    for (let i = 0; i < 4; i++) {
      await primerEje.click();
      if ((await primerEje.getAttribute('aria-pressed')) === 'true') break;
      await espera(500);
    }
    await s.getByTestId('ordenar-habitantes').click();
    await espera(600);
    await privada('segmentar');
    await primerEje.click();
    // El primer toque de la página lo toma el aviso «activar la alarma de avisos»: se reintenta.
    for (let i = 0; i < 4; i++) {
      await s.getByTestId('ciudades-importar').click();
      if (await s.getByTestId('form-importar-ciudades').isVisible()) break;
      await espera(500);
    }
    await s.getByTestId('form-importar-ciudades').waitFor();
    if (idioma === 'es') {
      await s.getByTestId('importar-zona').fill('VE-CAR-VALENCIA');
      await s.getByTestId('importar-archivo').setInputFiles({
        name: 'carabobo.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(LISTA_CARABOBO)),
      });
      await s.getByTestId('importar-resumen').waitFor();
    }
    await s
      .getByTestId('form-importar-ciudades')
      .evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await espera(600);
    await privada('importar');
    await ctx.close();
  }
} finally {
  await navegador?.close();
  apagar();
}
console.log('capturas de Ciudades y municipios listas en la carpeta privada de la ayuda interna');
