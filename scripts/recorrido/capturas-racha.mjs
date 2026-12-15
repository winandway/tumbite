// C-RACHA-DIVOOX y C-BARRA-RANGOS (14 dic 2026, Richard por Gerencia) — de fábrica, Venezuela; la
// pieza sirve a cualquier ciudad. Capturas REALES de Divoox Driver y del superadmin contra un servidor
// LOCAL propio (nunca el sitio de pruebas ni producción):
//   racha-tarjeta-<es|en>            → Driver: la tarjeta de la racha en el inicio
//   racha-cuenta-regresiva-<es|en>   → Driver: el aviso rojo «Vuelve en …» tras desconectarse
//   racha-historial-<es|en>          → Driver: la pantalla de la racha (saldo, semana, reglas, días)
//   racha-rangos-<es|en>             → Driver: la escalera de premios de rango (puntos de verdad)
//     → docs/capturas-almacen/ (públicas: las guías de Docs, servidas desde el almacén) y docs/capturas/funciones/
//   racha-super-costo-<es|en>        → el superadmin: costo del mes y ranking
//   racha-super-config-<es|en>       → el superadmin: la tarjeta de una ciudad en Configuración
//     → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas: el superadmin no va a Docs)
//   Y las pantallas enteras de Driver a 375 px → ~/Documents/Entregas/Divoox/racha-divoox/ (para Gerencia).
// C-CAPTURAS-POR-IDIOMA: en español, El Vigía (Venezuela); en inglés, Novi (Michigan). Nombres de
// ejemplo (C-DOCS-SIN-DATOS-REALES). La racha del conductor va con una respuesta fija (el servidor local
// no tiene horas conectadas reales); las pantallas son las de la app de verdad y los rangos, del servidor.
// Antes: PUERTO_RECORRIDO=8797 node scripts/recorrido/preparar.mjs  (compila panel, cliente y Driver)
// Uso: PUERTO_RACHA=8797 node scripts/recorrido/capturas-racha.mjs
/* global document, window -- los evaluate() corren dentro del navegador */
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada; idiomas es/en */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = process.env.PUERTO_RACHA ?? '8797';
const DIR = join(RAIZ, '.recorrido');
execSync('node scripts/recorrido/preparar.mjs', {
  cwd: RAIZ,
  stdio: 'inherit',
  env: { ...process.env, SIN_COMPILAR: '1', PUERTO_RECORRIDO: PUERTO },
});
const DATOS = JSON.parse(readFileSync(join(DIR, 'datos.json'), 'utf8'));
const URL = DATOS.url;
// C-CAPTURAS-ALMACEN: no caben en el paquete del sitio; se suben con scripts/docs/subir-capturas-almacen.mjs.
const PUBLICAS = join(RAIZ, 'docs', 'capturas-almacen');
const ORIGINALES_PUBLICAS = join(RAIZ, 'docs', 'capturas', 'funciones');
const ENTREGAS = join(homedir(), 'Documents', 'Entregas', 'Divoox', 'racha-divoox');
// SOLO_VIDEO=1: solo las pantallas enteras de Driver en español para el video (video-racha.mjs), con la
// cuenta ya activa (un conductor con racha está conectándose: sin «Activa tu cuenta» encima) y la caja
// de cada cosa que el video encierra en un círculo. No toca Docs ni la ayuda interna.
const SOLO_VIDEO = process.env.SOLO_VIDEO === '1';
const VIDEO = join(RAIZ, '.recorrido', 'video-racha');
if (SOLO_VIDEO) mkdirSync(VIDEO, { recursive: true });
for (const d of [ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS, PUBLICAS, ORIGINALES_PUBLICAS, ENTREGAS])
  mkdirSync(d, { recursive: true });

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
    // Otra sesión puede tener el puerto del inspector ocupado: uno propio, al lado del puerto.
    '--inspector-port',
    String(Number(PUERTO) + 1000),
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
      'cf-connecting-ip': `10.89.0.${++ip % 250}`,
      ...(metodo !== 'GET' ? { 'idempotency-key': crypto.randomUUID() } : {}),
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

// La versión de hoy del aviso de la IA (sin ella, Driver vuelve a mostrar el aviso y tapa el inicio).
const VERSION_AVISO_IA = /VERSION_AVISO_IA = '([^']+)'/.exec(
  readFileSync(join(RAIZ, 'packages', 'compartido', 'src', 'avisoIaVersion.ts'), 'utf8'),
)?.[1];

const aWebp = (png, webp, ancho, calidad = 82) =>
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    String(calidad),
    '-m',
    '6',
    ...(ancho ? ['-resize', String(ancho), '0'] : []),
    png,
    '-o',
    webp,
  ]);

const CIUDAD = {
  es: {
    id: 'VE-MER-ELVIGIA',
    nombre: 'El Vigía',
    pais: 'VE',
    tz: 'America/Caracas',
    lat: 8.6219,
    lng: -71.6506,
    lugar: {
      pais: 'VE',
      estado: 'L',
      municipio: 'Alberto Adriani',
      ciudad: 'El Vigía',
      lugarId: 'gn:3830307',
    },
    conductor: 'Luis Ejemplo',
    ranking: ['María Ejemplo', 'Carlos Ejemplo', 'José Ejemplo', 'Ana Ejemplo'],
  },
  en: {
    id: 'US-MI-NOVI',
    nombre: 'Novi',
    pais: 'US',
    tz: 'America/Detroit',
    lat: 42.4806,
    lng: -83.4755,
    lugar: {
      pais: 'US',
      estado: 'MI',
      municipio: 'Oakland County',
      ciudad: 'Novi',
      lugarId: 'gn:5004005',
    },
    conductor: 'Taylor Example',
    ranking: ['Jamie Example', 'Alex Example', 'Sam Example', 'Morgan Example'],
  },
};

/** AAAA-MM-DD en la zona horaria de la ciudad, `atras` días antes de hoy. */
const diaEn = (tz, atras = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(
    new Date(Date.now() - atras * 86_400_000),
  );

const REGLAS = {
  centavosHora: 1,
  horasDia: 4,
  minutosGracia: 25,
  rechazoMaxPct: 50,
  canjePct: 50,
  venceDias: 60,
  multiplicadores: [
    { desde: 1, milesimas: 1000 },
    { desde: 3, milesimas: 1200 },
    { desde: 5, milesimas: 1500 },
    { desde: 7, milesimas: 2000 },
  ],
  bonos: [
    { dias: 3, centavos: 2 },
    { dias: 7, centavos: 5 },
    { dias: 30, centavos: 30 },
  ],
};

/** Lo que ve el conductor: va por su día 6 (×1,5), hoy lleva 3 h 20 min. */
const rachaDe = (c, desconectado) => {
  const semana = [6, 5, 4, 3, 2, 1].map((n) => ({ dia: diaEn(c.tz, n), estado: 'cumplido' }));
  semana[0] = { dia: diaEn(c.tz, 6), estado: 'vacio' };
  semana.push({ dia: diaEn(c.tz, 0), estado: 'hoy' });
  return {
    activa: true,
    dias: 5,
    mejor: 9,
    protectores: 0,
    multiplicador: 1500,
    semana,
    hoy: {
      minutosValidos: 200,
      milicentavos: 5000,
      horasMeta: 4,
      asegurado: false,
      perdidoHoy: false,
    },
    saldo: { centavos: 23, proximoVence: null },
    enJuegoHasta: desconectado ? new Date(Date.now() + 23 * 60_000 + 59_000).toISOString() : null,
    logro: null,
    reglas: REGLAS,
  };
};
const historialDe = (c) => ({
  dias: [
    [1, 1500, 6],
    [2, 1200, 5],
    [3, 1200, 5],
    [4, 1000, 4],
    [5, 1000, 4],
  ].map(([n, mult, cent]) => ({
    dia: diaEn(c.tz, n),
    cerrado: 1,
    resultado: 'cumplido',
    minutos_validos: 240 + n * 17,
    multiplicador: mult,
    centavos: cent,
    bono_centavos: n === 3 ? 2 : 0,
    perdido_en: null,
  })),
  lotes: [],
  canjes: [
    {
      operacion_id: 'ejemplo-1',
      comision_centavos: 30,
      centavos: 6,
      creado_en: `${diaEn(c.tz, 1)} 18:20:00`,
    },
  ],
});

async function cuentaConLugar(c, idioma, rol, nombre) {
  const r = await pedir('POST', '/datos/cuentas/registro', {
    nombre,
    correo: `captura.racha.${rol}.${idioma}.${Date.now().toString(36)}@recorrido.test`,
    clave: DATOS.clave,
    rol,
    idioma,
  });
  if (rol === 'repartidor')
    await pedir('PUT', '/datos/conductor/ciudad', { zonaId: c.id }, r.token).catch(() => null);
  await pedir(
    'PUT',
    '/datos/cuentas/lugar',
    { lugar: { ...c.lugar, lat: c.lat, lng: c.lng } },
    r.token,
  ).catch(() => null);
  return r;
}

async function celular(navegador, idioma, cuenta, rutas) {
  const cel = await navegador.newContext({
    baseURL: URL,
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    locale: idioma === 'en' ? 'en-US' : 'es-US',
  });
  const p = await cel.newPage();
  await p.addInitScript(
    ([i, t, id]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', t);
      localStorage.setItem(`divoox.permisos.${id}`, '1');
      localStorage.setItem('divoox:anuncio-interno:flota-pesada-2027', '2999-12-31');
      // La celebración ya vista: la foto es la tarjeta, no la ventana de festejo.
      localStorage.setItem('divoox.racha.logroVisto', 'visto');
    },
    [idioma, cuenta.token, cuenta.usuario.id],
  );
  await rutas(p);
  return { cel, p };
}

/** Cierra las ventanas de aviso de la portada (banners) y «Ahora no», si salen. */
async function cerrarAvisos(p, idioma) {
  for (let i = 0; i < 3; i++) {
    let cerro = false;
    for (const texto of idioma === 'en' ? ['Close', 'Not now'] : ['Cerrar', 'Ahora no']) {
      const b = p.getByText(texto, { exact: true }).first();
      if (await b.isVisible({ timeout: 2_000 }).catch(() => false)) {
        await b.click().catch(() => null);
        cerro = true;
        await espera(700);
      }
    }
    if (!cerro) return;
  }
}

/** La parte que importa para Docs (pública, con tope de peso) y la pantalla entera para Gerencia. */
async function publica(p, nombre, idioma, testId, n, pantallaEntera = false) {
  const el = p.getByTestId(testId).first();
  await el.waitFor({ timeout: 60_000 }).catch(async (e) => {
    await p.screenshot({ path: join(ORIGINALES_PUBLICAS, `fallo-racha-${nombre}-${idioma}.png`) });
    throw e;
  });
  await p.evaluate(() => document.fonts.ready);
  const png = join(ORIGINALES_PUBLICAS, `racha-${nombre}-${idioma}.png`);
  const entera = join(ENTREGAS, `${n}-${nombre}-375-${idioma}.png`);
  if (pantallaEntera) {
    // Las pantallas enteras (historial, rangos) son más altas que el celular y van dentro de una
    // lista que se desplaza: la foto de la pieza sola sale en blanco o con el título encima. Se
    // muestran desde arriba, con su título, como las ve el conductor (la misma para Docs).
    await el.evaluate((x) => {
      x.scrollIntoView({ block: 'start' });
      for (let y = x.parentElement; y; y = y.parentElement) y.scrollTop = 0;
      window.scrollTo(0, 0);
    });
    await espera(900);
    await p.screenshot({ path: entera });
    await p.screenshot({ path: png });
  } else {
    await el.evaluate((x) => x.scrollIntoView({ block: 'center' }));
    await espera(900);
    await el.screenshot({ path: png });
    await espera(300);
    await p.screenshot({ path: entera });
  }
  aWebp(png, join(PUBLICAS, `racha-${nombre}-${idioma}.webp`), 540, 45);
  // A 375 px nada se sale de la pantalla.
  const ancho = await p.evaluate(() => document.documentElement.scrollWidth);
  if (ancho > 380) throw new Error(`${idioma}: ${nombre} se sale a 375 px (${ancho})`);
  console.log(`captura: racha-${nombre}-${idioma}`);
}

// Una pantalla entera para el video y las cajas (en píxeles de la foto) de lo que se va a resaltar.
async function tomaVideo(p, nombre, cajas, centrar) {
  await p.evaluate(() => document.fonts.ready);
  // Lo que el video va a mostrar, al centro de la pantalla (la lista se desplaza sola).
  if (centrar)
    await centrar(p)
      .first()
      .evaluate((x) => x.scrollIntoView({ block: 'center' }));
  await espera(900);
  await p.screenshot({ path: join(VIDEO, `${nombre}.png`) });
  const salida = {};
  for (const [clave, buscar] of Object.entries(cajas)) {
    const loc =
      typeof buscar === 'function'
        ? buscar(p)
        : typeof buscar === 'string'
          ? p.getByTestId(buscar)
          : p.getByText(buscar);
    const b = await loc
      .first()
      .boundingBox()
      .catch(() => null);
    if (!b) throw new Error(`video: no encontré «${clave}» en ${nombre}`);
    salida[clave] = [b.x * 2, b.y * 2, b.width * 2, b.height * 2].map(Math.round);
  }
  writeFileSync(join(VIDEO, `${nombre}.json`), JSON.stringify(salida));
  console.log(`video: ${nombre}`);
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
  const token = (
    await pedir('POST', '/datos/cuentas/entrar', { correo: DATOS.correoEquipo, clave: DATOS.clave })
  ).token;
  const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, token)).ruta;
  for (const c of Object.values(CIUDAD))
    await sql(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES ('${c.id}', '${c.nombre}', '${c.pais}', 'USD', '${c.tz}', ${c.lat}, ${c.lng}, 25, 0)`,
    );
  navegador = await chromium.launch();

  for (const idioma of SOLO_VIDEO ? ['es'] : ['es', 'en']) {
    const c = CIUDAD[idioma];
    await sql(`UPDATE zonas SET activa = CASE WHEN id = '${c.id}' THEN 1 ELSE 0 END`);
    await sql('DELETE FROM racha_config');
    // En inglés, la racha encendida en la ciudad de Estados Unidos (de fábrica va solo en Venezuela).
    await pedir(
      'PUT',
      '/datos/admin/racha/config',
      { zonaId: c.id, activa: true, ...REGLAS, minutosAviso: 15, topeMesPct: 50 },
      token,
    );

    // ── Driver (celular) ──
    const cond = await cuentaConLugar(c, idioma, 'repartidor', c.conductor);
    await pedir(
      'POST',
      '/datos/conductor/aviso-ia',
      { acepto: true, plataforma: 'web', desde: 'aviso', aviso: VERSION_AVISO_IA },
      cond.token,
    ).catch(() => null);
    // Los rangos son los del servidor: 2.600 puntos (Bronce ganado, el siguiente en camino).
    await sql(
      `INSERT INTO repartidores (usuario_id, zona_id, puntos) VALUES ('${cond.usuario.id}', '${c.id}', 2600)
       ON CONFLICT(usuario_id) DO UPDATE SET puntos = 2600`,
    );
    for (const desconectado of [false, true]) {
      const d = await celular(navegador, idioma, cond, async (p) => {
        await p.route('**/datos/repartidor/racha', (x) =>
          x.fulfill({ json: rachaDe(c, desconectado) }),
        );
        await p.route('**/datos/repartidor/racha/historial', (x) =>
          x.fulfill({ json: historialDe(c) }),
        );
        if (SOLO_VIDEO)
          await p.route('**/datos/conductor/que-te-falta', (x) =>
            x.fulfill({ json: { faltas: [], enEspera: false } }),
          );
      });
      await d.p.goto('/driver/');
      await espera(3000);
      await cerrarAvisos(d.p, idioma);
      if (SOLO_VIDEO) {
        const al = async (testId, bloque) => {
          await d.p.getByTestId(testId).first().waitFor({ timeout: 60_000 });
          await d.p
            .getByTestId(testId)
            .first()
            .evaluate((x, b) => x.scrollIntoView({ block: b }), bloque);
        };
        if (desconectado) {
          await al('racha-cuenta-regresiva', 'center');
          await tomaVideo(d.p, 'regresiva', {
            aviso: 'racha-cuenta-regresiva',
            tarjeta: 'tarjeta-racha',
          });
        } else {
          await al('tarjeta-racha', 'center');
          await tomaVideo(d.p, 'tarjeta', {
            tarjeta: 'tarjeta-racha',
            dias: 'racha-dias',
            mult: 'racha-multiplicador',
            semana: 'racha-semana',
            hoy: 'racha-hoy',
            horas: /de 4 h conectado/,
            barra: (q) => q.getByTestId('tarjeta-racha').getByRole('progressbar'),
            proximos: /Para tus próximos viajes/,
          });
          await d.p.getByTestId('tarjeta-racha').first().click();
          await al('historial-racha', 'start');
          await tomaVideo(d.p, 'historial', { saldo: 'racha-saldo', mejor: /Tu mejor racha/ });
          await tomaVideo(d.p, 'historial-abajo', { bonos: /Bonos:/ }, (q) =>
            q.getByText(/Bonos:/),
          );
          await d.p.goto('/driver/');
          await espera(2500);
          await cerrarAvisos(d.p, idioma);
          await d.p.getByTestId('tus-puntos').first().click();
          await al('escalera-rangos', 'start');
          await tomaVideo(d.p, 'rangos', {
            puntos: /2\.600 puntos de rango/,
            bronce: 'rango-bronce-ganado',
            plata: 'rango-plata-siguiente',
            oro: 'rango-oro-pendiente',
          });
          await tomaVideo(
            d.p,
            'rangos-abajo',
            { leyenda: 'rango-leyenda-pendiente', corona: 'rango-corona-pendiente' },
            (q) => q.getByTestId('rango-leyenda-pendiente'),
          );
        }
      } else if (desconectado) {
        await publica(d.p, 'cuenta-regresiva', idioma, 'racha-cuenta-regresiva', '02');
      } else {
        await publica(d.p, 'tarjeta', idioma, 'tarjeta-racha', '01');
        await d.p.getByTestId('tarjeta-racha').first().click();
        await publica(d.p, 'historial', idioma, 'historial-racha', '03', true);
        await d.p.goBack().catch(() => null);
        await d.p.goto('/driver/');
        await espera(2500);
        await cerrarAvisos(d.p, idioma);
        await d.p.getByTestId('tus-puntos').first().click();
        await publica(d.p, 'rangos', idioma, 'escalera-rangos', '04', true);
      }
      await d.cel.close();
    }
    if (SOLO_VIDEO) continue;

    // ── Panel (escritorio): Dinero → Racha Divoox y Configuración ──
    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1180, height: 900 },
      locale: idioma === 'en' ? 'en-US' : 'es-US',
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: token, domain: 'localhost', path: '/', httpOnly: true },
    ]);
    const s = await ctx.newPage();
    // Sin horas conectadas reales en el servidor local: el costo y el ranking, de ejemplo.
    await s.route('**/datos/admin/racha', async (x) => {
      const r = await x.fetch();
      const d = await r.json();
      d.costo = [
        {
          zona: c.id,
          ganado: 1840,
          usado: 1215,
          viajes: 233,
          vivo: 625,
          tope: 9000,
          servicioMesAnterior: 18000,
        },
      ];
      d.ranking = c.ranking.map((nombre, i) => ({
        id: `ejemplo-${i}`,
        nombre,
        zona: c.id,
        dias: [12, 9, 7, 5][i],
        mejor: [15, 9, 11, 6][i],
        protectores: i < 3 ? 1 : 0,
        saldo: [41, 33, 27, 18][i],
      }));
      await x.fulfill({ response: r, json: d });
    });
    const foto = async (pagina, testId, nombre, recortar, esperar) => {
      await s.goto(`/panel/${ruta}/${pagina}`);
      const el = s.getByTestId(testId);
      await el.waitFor({ timeout: 60_000 });
      // Lo que se recorta tiene que estar ya dibujado (la sección sale primero con «Cargando…»).
      await s.getByTestId(esperar).first().waitFor({ timeout: 60_000 });
      await s.evaluate(() => document.fonts.ready);
      await s.addStyleTag({
        content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
      });
      if (recortar) await el.evaluate(recortar, c.id);
      await el.scrollIntoViewIfNeeded();
      await espera(700);
      const png = join(ORIGINALES_PRIVADAS, `racha-super-${nombre}-${idioma}.png`);
      await el.screenshot({ path: png });
      aWebp(png, join(CAPTURAS_PRIVADAS, `racha-super-${nombre}-${idioma}.webp`));
      console.log(`captura: racha-super-${nombre}-${idioma}`);
      await s.setViewportSize({ width: 375, height: 812 });
      await espera(600);
      const ancho = await s.evaluate(() => document.documentElement.scrollWidth);
      if (ancho > 380) throw new Error(`${idioma}: ${pagina} se sale a 375 px (${ancho})`);
      await s.setViewportSize({ width: 1180, height: 900 });
    };
    await foto('streak', 'super-racha', 'costo', undefined, 'racha-ranking');
    // Solo la tarjeta de la ciudad de este idioma (sin la de todas ni el historial).
    await foto(
      'configuration',
      'racha-config',
      'config',
      (el, zona) => {
        for (const t of el.querySelectorAll('[data-testid^="racha-config-"]'))
          if (t.getAttribute('data-testid') !== `racha-config-${zona}`) t.remove();
        el.querySelector('[data-testid="racha-historial"]')?.previousElementSibling?.remove();
        el.querySelector('[data-testid="racha-historial"]')?.remove();
      },
      `racha-config-${c.id}`,
    );
    await ctx.close();
  }
} finally {
  await navegador?.close();
  apagar();
}
