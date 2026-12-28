/* global document */
// C-CAMIONES-CLASIFICADOS (26 dic 2026) — Venezuela, visible desde cualquier país. Contra un servidor
// LOCAL propio (nunca el sitio de pruebas ni producción), recorre Camiones de punta a punta con las apps
// web reales del cliente (/app) y de Driver (/driver) y toma sus capturas:
//   Ayuda interna (panel) → ~/Divoox-privado/ayuda-interna/{originales,capturas} (C-AYUDA-INTERNA):
//     camiones-ciudades-<es|en>   todas las ciudades apagadas
//     camiones-ajustes-<es|en>    los interruptores y los topes
//     camiones-acuerdos-<es|en>   los acuerdos, con la comisión y el botón de cancelar
//   Públicas para Docs (la lista está en PASOS; las guías de apps/panel/src/sitio/docs/camiones.ts usan
//     estos mismos nombres): la original en docs/capturas/camiones/camiones-<paso>-<es|en>.png y la
//     liviana en docs/capturas-almacen/. Después se suben con node scripts/docs/subir-capturas-almacen.mjs
//     y se pone CAMIONES_PUBLICADA en true. No van a la carpeta del recorrido: su paso a Docs les pone
//     delante «recorrido-» y las guías no las encontrarían.
// Dos pasadas: en español, un cliente que está en la ciudad de Venezuela; en inglés, una persona en
// Novi, Michigan, que contrata un camión en Venezuela y escoge la ciudad. No hay camiones dentro de
// Estados Unidos (decisión de Gerencia).
// Comprueba además: la consola sin errores, ningún código crudo en pantalla, el aviso amarillo, la
// comisión cobrada una vez al entregar y que ninguna pantalla del cliente muestra el celular de la
// cuenta de un conductor.
// Datos neutros: cuentas de ejemplo, celulares de la serie 555 y direcciones genéricas.
// Antes, compilar contra el MISMO puerto (si no, las apps llamarían a producción; el guion lo frena):
//   DIVOOX_ESTADO_SIN_RED=1 npm run build -w @tumbite/panel
//   URL_API=http://localhost:8799 npm run build:app-web
//   URL_API=http://localhost:8799 npm run build:repartidor-web
// Contra la vista previa de la rama, sin compilar ni levantar nada (toma además las dos del rango en
// .recorrido/): VISTA_PREVIA=camiones-clasificados node scripts/recorrido/capturas-camiones.mjs
// Para el EMULADOR (27 dic 2026): con VISTA_PREVIA, EMULADOR=<paso> prepara cuentas y datos, sin capturas:
//   preparar   conductor con camión, foto y saldo; cliente; las dos ciudades encendidas y una carga
//   carga      publica otra carga, como si llegara ahora
//   vencida    una carga que se le avisó desconectado y ya venció («Mientras estabas desconectado»)
//   viaje      le pone un viaje en curso · fin-viaje lo termina
//   limpiar    borra las cargas, apaga las ciudades y cierra la comisión de ejemplo (siempre al final)
// Las cuentas quedan en ~/.config/tumbite/camiones-emulador.json, nunca en el repositorio.
// Uso: PUERTO_CAMPANA=8799 node scripts/recorrido/capturas-camiones.mjs   (SOLO_IDIOMA=es|en: una pasada)
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada; claves es/en propias */
import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { execFileSync, execSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';
import { CARPETA_ALMACEN } from '../docs/capturasPaquete.mjs';
import { DIRECCION, mapaSinRotulos } from './neutro.mjs';
import { SQL_TASA_EJEMPLO } from './tasaEjemplo.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = process.env.PUERTO_CAMPANA ?? '8799';
const DIR = join(RAIZ, '.recorrido');
const PUBLICAS = join(RAIZ, 'docs', 'capturas', 'camiones');
// La vista previa de esta rama (VISTA_PREVIA=<rama>), con su base aparte: nada se compila aquí. Solo entra
// a un sitio y a una base que se llamen divoox-preview-<rama>, nunca al compartido ni a producción.
const RAMA = process.env.VISTA_PREVIA ?? '';
const MODO = process.env.EMULADOR ?? '';
const PASOS_EMULADOR = ['preparar', 'carga', 'vencida', 'viaje', 'fin-viaje', 'limpiar'];
const VISTA = /^[a-z0-9-]+$/.test(RAMA) ? `divoox-preview-${RAMA}` : '';
if (RAMA && !VISTA) throw new Error('VISTA_PREVIA es el nombre corto de la rama');
const vuelta = VISTA ? Date.now().toString(36) : '';
if (MODO && (!VISTA || !PASOS_EMULADOR.includes(MODO)))
  throw new Error(`EMULADOR va con VISTA_PREVIA y es uno de: ${PASOS_EMULADOR.join(', ')}`);
let DATOS;
if (VISTA) {
  DATOS = {
    url: `https://${VISTA}.windoce1.workers.dev`,
    correoEquipo: `equipo-${vuelta}@ejemplo.com`,
    clave: randomBytes(18).toString('base64url'),
  };
  mkdirSync(DIR, { recursive: true });
} else {
  execSync('node scripts/recorrido/preparar.mjs', {
    cwd: RAIZ,
    stdio: 'inherit',
    // Con las apps ya compiladas (panel, cliente y Driver): preparar.mjs las copia y avisa si falta una.
    env: { ...process.env, SOLO_SERVIDOR: '', SIN_COMPILAR: '1', PUERTO_RECORRIDO: PUERTO },
  });
  DATOS = JSON.parse(readFileSync(join(DIR, 'datos.json'), 'utf8'));
}
const URL = DATOS.url;
for (const carpeta of [ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS, PUBLICAS, CARPETA_ALMACEN])
  mkdirSync(carpeta, { recursive: true });

const servidor = VISTA
  ? null
  : spawn(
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
  if (!servidor) return;
  try {
    process.kill(-servidor.pid);
  } catch {
    /* ya estaba apagado */
  }
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

let ip = 0;
let idiomaActual = 'es';
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'x-idioma': idiomaActual,
      // En la vista previa la pone Cloudflare: mandarla la rechaza.
      ...(VISTA ? {} : { 'cf-connecting-ip': `10.95.${Math.floor(++ip / 250) % 250}.${ip % 250}` }),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
/** Un archivo tal cual (una foto o un PDF), como lo manda el teléfono. */
async function mandarArchivo(rutaArchivo, bytes, tipo, pase) {
  const r = await fetch(`${URL}${rutaArchivo}`, {
    method: 'POST',
    headers: { 'content-type': tipo, authorization: `Bearer ${pase}`, 'x-idioma': idiomaActual },
    body: bytes,
  });
  if (!r.ok) throw new Error(`POST ${rutaArchivo}: ${r.status} ${await r.text()}`);
}
/** Tres vistas de un camión de ejemplo, hechas con el dibujo propio de Divoox: nunca el de un conductor. */
function fotosDeEjemplo() {
  const dibujo = join(RAIZ, 'packages', 'movil', 'assets', 'anuncios', 'camion-mudanza.webp');
  const vistas = ['scale=860:-1', 'scale=860:-1,hflip', 'crop=330:330:0:140,scale=700:-1'];
  return vistas.map((vista, i) => {
    const salida = join(DIR, `camion-ejemplo-${i + 1}.jpg`);
    execFileSync('ffmpeg', [
      ...['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=0xE9ECEF:s=1000x750', '-i', dibujo],
      ...['-filter_complex', `[1]${vista}[c];[0][c]overlay=(W-w)/2:(H-h)/2`],
      ...['-frames:v', '1', salida],
    ]);
    return readFileSync(salida);
  });
}
const PDF_DE_EJEMPLO =
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n';
const CUENTA_CF = '4d9e131f2c18bc10ac4700d689d5556c';
let baseVista;
/** La base de la vista previa, por la API de Cloudflare y por su nombre exacto. */
async function sqlVista(consulta) {
  const llave = readFileSync(
    join(homedir(), '.config', 'tumbite', 'cloudflare-vistas-previas'),
    'utf8',
  ).trim();
  const api = async (cola, cuerpo) => {
    const r = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${CUENTA_CF}/d1/database${cola}`,
      {
        method: cuerpo ? 'POST' : 'GET',
        headers: { authorization: `Bearer ${llave}`, 'content-type': 'application/json' },
        body: cuerpo && JSON.stringify(cuerpo),
      },
    );
    const d = await r.json();
    if (!d.success) throw new Error(`base de la vista previa: ${JSON.stringify(d.errors)}`);
    return d.result;
  };
  baseVista ??= (await api(`?name=${VISTA}`)).find((b) => b.name === VISTA)?.uuid;
  if (!baseVista) throw new Error(`no existe la base ${VISTA}`);
  const [r] = await api(`/${baseVista}/query`, { sql: consulta });
  return { results: r.results };
}
const sql = (s) =>
  VISTA
    ? sqlVista(s)
    : pedir('POST', '/datos/interno/diagnostico/sql', { sql: s }, undefined, {
        'x-reloj-secreto': DATOS.relojSecreto,
      });
function guardar(png, nombre, carpeta = CAPTURAS_PRIVADAS, extra = []) {
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '82',
    ...extra,
    png,
    '-o',
    join(carpeta, `${nombre}.webp`),
  ]);
  console.log(`captura: ${nombre}`);
}

const CIUDAD = { id: 'VE-MER-ELVIGIA', nombre: 'El Vigía', lat: 8.6219, lng: -71.6506 };
/** Otro punto de la misma ciudad, a unos cinco kilómetros, para la carga de ejemplo. */
const ENTREGA_EJEMPLO = { lat: 8.6549, lng: -71.6206 };
// La segunda ciudad encendida hace que quien está fuera de las dos tenga que escoger.
const OTRA = { id: 'VE-CAR-VALENCIA', nombre: 'Valencia', lat: 10.162, lng: -68.0077 };
const NOVI = { id: 'US-MI-NOVI', nombre: 'Novi', lat: 42.4806, lng: -83.4755 };

const CLAVE = 'clave-segura-1';
// Los celulares de las cuentas de los conductores: nunca deben salir en una pantalla del cliente.
const CELULARES = ['+584245550102', '+584245550103'];
const PRECIO = 18_000;
const PRECIO_OTRO = 21_000;
const PRECIO_SEGUNDO = 12_000;

const T = {
  es: {
    lugar: CIUDAD,
    vive: ['VE', 'Mérida', 'El Vigía', 've-mer-el-vigia'],
    locale: 'es-VE',
    localePanel: 'es-US',
    tz: 'America/Caracas',
    titulo: 'Camiones por ciudad',
    encender: 'Encender en El Vigía',
    apagar: 'Apagar en El Vigía',
    cancelar: /^Cancelar el flete de /,
    cliente: 'Paula Cliente',
    telCliente: '+584125550101',
    carga: 'Una nevera, un juego de sala y diez cajas',
    carga2: 'Veinte sacos de cemento',
    nota: 'Con ayudante y lona.',
    hola: 'Buenas. Tengo lona y un ayudante para cargar.',
    conCelular: 'Perfecto. Mi número es 0412 555 01 01 para cualquier cosa.',
    sigue: 'Listo, seguimos por aquí. Te envío el acuerdo.',
    comentario: 'Llegó a la hora y cuidó todo.',
    papeles: ['Lista de la mudanza', 'Permiso del edificio'],
  },
  en: {
    lugar: NOVI,
    vive: ['US', 'MI', 'Novi', 'us-mi-novi'],
    locale: 'en-US',
    localePanel: 'en-US',
    tz: 'America/Detroit',
    titulo: 'Trucks by city',
    encender: 'Turn on in El Vigía',
    apagar: 'Turn off in El Vigía',
    cancelar: /^Cancel .+ haul with /,
    cliente: 'Sam Customer',
    telCliente: '+12485550101',
    carga: 'A refrigerator, a living room set and ten boxes',
    carga2: 'Twenty bags of cement',
    nota: 'Helper and tarp included.',
    hola: 'Hi. I have a tarp and a helper to load.',
    conCelular: 'Great. My family there is at 0412 555 01 01 if you need anything.',
    sigue: 'Got it, let’s keep it here. I’m sending you the deal.',
    comentario: 'On time and careful with everything.',
    papeles: ['Inventory list', 'Building move permit'],
  },
};
const CRUDO = /\b(camiones_\w+|vehiculoId|conductorId|en_viaje|undefined|null|NaN)\b/;

/** Pasado mañana, para que el día del viaje valga en cualquier zona horaria. */
const DIA = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);

let navegador;
let token;
let ruta;
const fallos = [];

/** Lo que se comprueba en toda página: consola limpia y ni una llamada a un sitio de verdad. */
async function vigilar(ctx, donde) {
  // Una app compilada sin URL_API llamaría a producción: se corta aquí y el guion falla.
  const deVerdad = ({ hostname }) =>
    ['divoox.com', 'tumbite.com'].some((d) => hostname === d || hostname.endsWith(`.${d}`));
  await ctx.route(deVerdad, async (r) => {
    if (r.request().url().includes('/datos/'))
      fallos.push(`${donde}: la app llamó a un sitio de verdad; compílala con URL_API=${URL}`);
    await r.abort();
  });
  const p = await ctx.newPage();
  p.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text()))
      fallos.push(`${donde} consola: ${m.text()}`);
  });
  p.on('pageerror', (e) => fallos.push(`${donde} página: ${e.message}`));
  return p;
}

async function abrirPanel(L, idioma) {
  const ctx = await navegador.newContext({
    baseURL: URL,
    viewport: { width: 1280, height: 900 },
    deviceScaleFactor: 1,
    locale: L.localePanel,
  });
  await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
  await ctx.addCookies([
    {
      name: 'tumbite_sesion',
      value: token,
      domain: new globalThis.URL(URL).hostname,
      path: '/',
      httpOnly: true,
      secure: Boolean(VISTA),
    },
  ]);
  const s = await vigilar(ctx, `${idioma} panel`);
  const cargarPanel = async () => {
    await s.goto(`/panel/${ruta}/moto`);
    await s
      .getByTestId(`camiones-zona-${CIUDAD.id}`)
      .waitFor({ timeout: 60_000 })
      .catch(async (e) => {
        await s.screenshot({ path: join(DIR, `camiones-fallo-panel-${idioma}.png`) });
        console.error((await s.evaluate(() => document.body.innerText)).slice(0, 1500));
        throw e;
      });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await espera(500);
  };
  const foto = async (localizador, nombre) => {
    await localizador.scrollIntoViewIfNeeded();
    await espera(400);
    const crudo = CRUDO.exec(await localizador.innerText());
    if (crudo) fallos.push(`${nombre}: código crudo: ${crudo[0]}`);
    const png = join(ORIGINALES_PRIVADAS, `${nombre}.png`);
    await localizador.screenshot({ path: png });
    guardar(png, nombre);
  };
  return { ctx, s, cargarPanel, foto };
}

/** Una app real en un celular de 375 puntos, con su sesión, su idioma y su ubicación. */
async function abrirApp(persona, { lugar, locale, tz }, idioma, donde) {
  const ctx = await navegador.newContext({
    ...devices['Pixel 7'],
    viewport: { width: 375, height: 812 },
    screen: { width: 375, height: 812 },
    baseURL: URL,
    locale,
    timezoneId: tz,
    geolocation: { latitude: lugar.lat, longitude: lugar.lng },
    permissions: ['geolocation'],
  });
  await ctx.addInitScript(
    ([pase, u, i]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', pase);
      localStorage.setItem(`divoox.permisos.${u}`, '1');
      // El anuncio del día y «Baja la app» ya se vieron: no son parte de la pantalla que se enseña.
      localStorage.setItem(
        'divoox:anuncio-interno:flota-pesada-2027',
        new Date().toISOString().slice(0, 10),
      );
      localStorage.setItem('divoox.bajar-app-cerrado', String(Date.now()));
    },
    [persona.token, persona.id, idioma],
  );
  const p = await vigilar(ctx, `${idioma} ${donde}`);
  const esDelCliente = donde === 'cliente';
  /** Se comprueba en cada pantalla, no solo en las que se fotografían. */
  const revisar = async (paso) => {
    const texto = await p.evaluate(() => document.body.innerText);
    const crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${paso}-${idioma}: código crudo: ${crudo[0]}`);
    if (!esDelCliente) return;
    const cifras = texto.replace(/\D/g, '');
    // Los últimos diez números: así salga con +58, con 0 o con espacios.
    if (CELULARES.some((c) => cifras.includes(c.slice(-10))))
      fallos.push(`${paso}-${idioma}: el cliente ve el celular de un conductor`);
  };
  const ver = async (localizador, bloque = 'center') => {
    await localizador.waitFor({ timeout: 60_000 }).catch(async (e) => {
      await p.screenshot({ path: join(DIR, `camiones-fallo-${donde}-${idioma}.png`) });
      console.error((await p.evaluate(() => document.body.innerText)).slice(0, 1500));
      throw e;
    });
    await localizador.evaluate((x, b) => x.scrollIntoView({ block: b }), bloque);
  };
  const cerrarAvisos = async () => {
    const cerrar = p.getByTestId('anuncio-interno-cerrar').first();
    if (await cerrar.isVisible().catch(() => false)) {
      await cerrar.evaluate((x) => x.click());
      await p
        .getByTestId('anuncio-interno')
        .waitFor({ state: 'hidden', timeout: 10_000 })
        .catch(() => null);
    }
    const ahoraNo = p.getByText(idioma === 'en' ? 'Not now' : 'Ahora no', { exact: true }).first();
    if (await ahoraNo.isVisible().catch(() => false)) await ahoraNo.click().catch(() => null);
  };
  const foto = async (paso) => {
    await espera(900);
    await revisar(paso);
    const png = join(PUBLICAS, `camiones-${paso}-${idioma}.png`);
    await p.screenshot({ path: png });
    // A 540 de ancho, como las demás capturas de celular de Docs.
    guardar(png, `camiones-${paso}-${idioma}`, CARPETA_ALMACEN, ['-resize', '540', '0']);
    tomadas.add(`${paso}-${idioma}`);
  };
  return { ctx, p, ver, foto, revisar, cerrarAvisos };
}

// Las capturas públicas de cada pasada. `cliente-elegir-ciudad` sale solo en inglés: quien ya está en la ciudad
// entra directo a ella.
const PASOS = [
  'cliente-inicio',
  'cliente-mas-servicios',
  'cliente-portada',
  'cliente-ficha',
  'cliente-publicar',
  'cliente-precios',
  'cliente-chat',
  'cliente-acuerdo',
  'cliente-documentos',
  'cliente-guia',
  'cliente-mover-dia',
  'cliente-tarjeta-viva',
  'cliente-pago',
  'cliente-calificar',
  'driver-entrada',
  'driver-cargas',
  'driver-chat',
  'driver-acuerdo',
  'driver-fletes',
  'driver-aviso',
  'driver-permisos',
];
const tomadas = new Set();

const limpiar = async () => {
  for (const tabla of [
    'camiones_documentos',
    'camiones_calificaciones',
    'camiones_avisos',
    'camiones_mensajes',
    'camiones_acuerdos',
    'camiones_respuestas',
    'camiones_cargas',
  ])
    await sql(`DELETE FROM ${tabla}`);
  // Los papeles, no las fotos: la revisión de cada foto vive en la misma tabla y sin ella no se publican.
  await sql("DELETE FROM camiones_permisos WHERE tipo != 'foto'");
  for (const z of [CIUDAD, OTRA])
    await pedir('PUT', `/datos/admin/camiones/zonas/${z.id}`, { activo: false }, token);
};

/**
 * La comisión de ejemplo no puede quedar rigiendo: en la vista previa las pruebas de Carro y de Carga usan
 * esa misma ciudad y cobrarían otro porcentaje (pasó el 26 dic). Se cierra al empezar (por si una vuelta
 * anterior se cortó) y al terminar, también si algo falla.
 */
const COMISION_DE_EJEMPLO = 'Comisión de Camiones de ejemplo';
const cerrarComisionDeEjemplo = async () => {
  if (!token) return;
  const { results: vivas } = await sql(
    `SELECT id FROM politicas_financieras WHERE activa = 1 AND vigente_hasta IS NULL AND nombre IN ('${COMISION_DE_EJEMPLO}', 'Comisión de prueba de Camiones')`,
  );
  for (const { id } of vivas)
    await pedir(
      'POST',
      `/datos/admin/finanzas/politicas/${id}/cerrar`,
      { motivo: 'Terminaron las capturas de Camiones' },
      token,
    );
};

async function registrar(nombre, correo, rol, telefono, lugar, [pais, estado, ciudad, lugarId]) {
  const r = await pedir('POST', '/datos/cuentas/registro', {
    nombre,
    correo,
    clave: CLAVE,
    rol,
    idioma: 'es',
  });
  // Con su celular ya confirmado y su ciudad ya elegida, como una cuenta de siempre.
  // Los celulares de ejemplo de una vuelta anterior quedan libres.
  if (VISTA) await sql(`UPDATE usuarios SET telefono = NULL WHERE telefono = '${telefono}'`);
  await sql(
    `UPDATE usuarios SET telefono = '${telefono}', telefono_verificado_en = datetime('now'), zona_id = '${lugar.id}',
       lugar_pais = '${pais}', lugar_estado = '${estado}', lugar_ciudad = '${ciudad}', lugar_id = '${lugarId}',
       lugar_lat = ${lugar.lat}, lugar_lng = ${lugar.lng}, lugar_en = datetime('now')
     WHERE id = '${r.usuario.id}'`,
  );
  return { id: r.usuario.id, token: r.token };
}

/** Un conductor de la ciudad con su cuenta y su camión aprobados. */
async function camionero(n, nombre, carroceria, camion, equipo) {
  const c = await registrar(
    nombre,
    `camion-${n}${vuelta}@ejemplo.com`,
    'repartidor',
    CELULARES[n],
    CIUDAD,
    T.es.vive,
  );
  await sql(
    `INSERT INTO repartidores (usuario_id, zona_id) VALUES ('${c.id}', '${CIUDAD.id}')
     ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
  );
  if (VISTA) await sql(`UPDATE vehiculos SET placa = id WHERE placa = '${camion.placa}'`);
  const v = await pedir(
    'POST',
    '/datos/conductor/vehiculos',
    { tipo: 'carro', anio: 2016, color: 'Blanco', plazas: 2, carroceria, ...camion },
    c.token,
  );
  await sql(`UPDATE vehiculos SET estado = 'en_revision' WHERE id = '${v.id}'`);
  for (const tipo of ['registro', 'seguro', 'foto_frente'])
    await sql(
      `INSERT OR REPLACE INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES ('cam-${tipo}-${v.id}', '${v.id}', '${tipo}', 'doc', 'aprobado')`,
    );
  await sql(`UPDATE vehiculos SET estado = 'aprobado' WHERE id = '${v.id}'`);
  await sql(
    `INSERT INTO kyc (usuario_id, estado, doc_tipo, doc_frente, selfie, enviado_en, revisado_en, revisado_por)
     VALUES ('${c.id}', 'aprobado', 'identificacion', 'zz', 'zz', datetime('now'), datetime('now'), '${equipo}')
     ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado', selfie = 'zz', revisado_en = datetime('now')`,
  );
  // El aviso de la revisión de documentos y los términos, ya contestados (si no, tapan el inicio).
  await sql(
    `INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version)
     VALUES ('${c.id}', 0, 'aviso-2026-12-10/web')
     ON CONFLICT(conductor_id) DO UPDATE SET texto_version = 'aviso-2026-12-10/web'`,
  );
  const { terminosPorAceptar } = await pedir('GET', '/datos/repartidor/estado', undefined, c.token);
  if (terminosPorAceptar)
    await pedir('POST', '/datos/repartidor/terminos', { version: terminosPorAceptar }, c.token);
  return { ...c, camion: v.id };
}

/** Conectado de verdad (con ubicación reciente) o desconectado, para lo que ve el cliente. */
const conectar = (c, si) =>
  sql(
    `UPDATE repartidores SET conectado = ${si ? 1 : 0}, pausado = 0, lat = ${CIUDAD.lat}, lng = ${CIUDAD.lng},
       ubicacion_en = datetime('now') WHERE usuario_id = '${c.id}'`,
  );

async function pasada(idioma, { cliente, uno, dos }) {
  idiomaActual = idioma;
  const L = T[idioma];
  const D = DIRECCION[idioma];
  const yo = (metodo, r, cuerpo) => pedir(metodo, r, cuerpo, cliente.token);
  const conductor = (metodo, r, cuerpo) => pedir(metodo, r, cuerpo, uno.token);
  await limpiar();
  await sql(
    `UPDATE usuarios SET idioma = '${idioma}' WHERE id IN ('${cliente.id}', '${uno.id}', '${dos.id}')`,
  );
  await sql(
    `UPDATE vehiculos SET color = '${idioma === 'en' ? 'White' : 'Blanco'}' WHERE id IN ('${uno.camion}', '${dos.camion}')`,
  );
  for (const [c, kilos, volumenM3] of [
    [uno, 6000, 27],
    [dos, 3500, 0],
  ])
    await pedir(
      'PUT',
      '/datos/conductor/camiones/ficha',
      { vehiculoId: c.camion, capacidadKg: kilos, volumenM3, nota: L.nota, visible: true },
      c.token,
    );
  await conectar(uno, true);
  await conectar(dos, false);

  // ───────── Panel: así nace (todo apagado), se enciende la ciudad con su botón, y los ajustes.
  const panel = await abrirPanel(L, idioma);
  const { s } = panel;
  await panel.cargarPanel();
  const tarjeta = s.getByTestId('camiones-zonas');
  if (!(await tarjeta.innerText()).includes(L.titulo)) fallos.push(`${idioma}: no sale la tarjeta`);
  // Solo la lista de ciudades: los ajustes y los acuerdos llevan su propia captura.
  const soloCiudades = await s.addStyleTag({
    content:
      '[data-testid="camiones-zonas"] > :not(h2, .pista, .tabla-ancha), [data-testid="camiones-zonas"] > .tabla-ancha ~ .pista { display: none !important; }',
  });
  await panel.foto(tarjeta, `camiones-ciudades-${idioma}`);
  await soloCiudades.evaluate((x) => x.remove());

  const apagado = await yo('GET', `/datos/camiones?zona=${CIUDAD.id}`);
  if (apagado.abierto || apagado.camiones?.length)
    fallos.push(`${idioma}: con la ciudad apagada el cliente ve camiones`);
  const fila = s.getByTestId(`camiones-zona-${CIUDAD.id}`);
  await fila.getByRole('button', { name: L.encender }).click();
  await fila.getByRole('button', { name: L.apagar }).waitFor({ timeout: 20_000 });
  await pedir('PUT', `/datos/admin/camiones/zonas/${OTRA.id}`, { activo: true }, token);
  const lista = await yo('GET', `/datos/camiones?zona=${CIUDAD.id}`);
  if (!lista.abierto || lista.camiones?.length !== 2)
    fallos.push(`${idioma}: el cliente no ve los dos camiones: ${JSON.stringify(lista)}`);
  await panel.foto(s.getByTestId('camiones-ajustes'), `camiones-ajustes-${idioma}`);

  // ───────── Cliente: el inicio, «Más servicios», la portada, la ficha y el formulario.
  const app = await abrirApp(cliente, L, idioma, 'cliente');
  const c = app.p;
  await c.goto('/app/');
  await app.ver(c.getByTestId('servicio-camiones'));
  await espera(1_500);
  await app.cerrarAvisos();
  // El banner «Contrata camiones» sale solo donde hay Camiones: en Novi no va (C-ANUNCIOS-CON-TOPE).
  if (idioma === 'es') {
    const promos = c.getByTestId('inicio-promos');
    await app.ver(promos, 'end');
    // El carrusel gira cada cuatro segundos: la foto va con el primero, «Contrata camiones».
    await promos.evaluate((x) => {
      if (x.firstElementChild) x.firstElementChild.scrollLeft = 0;
    });
  }
  await app.foto('cliente-inicio');
  await c.getByTestId('servicio-mas').click();
  const filas = c.getByTestId('mas-servicios-filas');
  await app.ver(filas);
  const primero = await filas.locator('[data-testid^="mas-"]').first().getAttribute('data-testid');
  if (primero !== 'mas-licores')
    fallos.push(`${idioma}: el primero de «Más servicios» es ${primero}, no Licores`);
  await app.foto('cliente-mas-servicios');

  await c.goto('/app/trucks');
  const elegir = c.getByTestId('camiones-elegir-ciudad');
  const suCamion = c.getByTestId(`camiones-camion-${uno.camion}`);
  await app.ver(elegir.or(suCamion).first(), 'nearest');
  if (idioma === 'en') {
    if (!(await elegir.isVisible())) fallos.push('en: desde Novi no pidió escoger la ciudad');
    else {
      await app.foto('cliente-elegir-ciudad');
      await c.getByTestId(`camiones-ciudad-${CIUDAD.id}`).click();
    }
  } else if (await elegir.isVisible()) {
    fallos.push('es: quien está en la ciudad tuvo que escogerla');
    await c.getByTestId(`camiones-ciudad-${CIUDAD.id}`).click();
  }
  await suCamion.waitFor({ timeout: 30_000 });
  await app.ver(c.getByTestId('camiones-publica'));
  await app.foto('cliente-portada');

  await c.goto(`/app/truck/${uno.camion}`);
  await app.ver(c.getByTestId('camiones-avisarle'), 'nearest');
  await app.foto('cliente-ficha');

  // C-CAMIONES-SEGUIR-LA-CARGA: seis fotos para el visto de Gerencia, en .recorrido/ (no van a Docs).
  const suya = (
    await yo('POST', '/datos/camiones/cargas', {
      zonaId: CIUDAD.id,
      queLleva: L.carga,
      recoger: D.origen,
      entregar: D.destino,
      dia: DIA,
      camionId: uno.camion,
    })
  ).id;
  const paraFirmar = async (nombre, testID, bloque) => {
    await app.ver(c.getByTestId(testID), bloque);
    await espera(700);
    await c.screenshot({ path: join(DIR, `camiones-seguir-${nombre}-${idioma}.png`) });
  };
  const nadieMas = async (cuando) => {
    const { carga: g } = await yo('GET', `/datos/camiones/cargas/${suya}`);
    if (g.camionId !== uno.camion || g.avisados !== 1)
      fallos.push(`${idioma}: ${cuando} avisó a otro camión`);
  };
  await c.goto(`/app/haul/${suya}`);
  await paraFirmar('espera', 'camiones-cambiar-dia', 'nearest');
  await c.getByTestId('camiones-cambiar-dia').click();
  await paraFirmar('dia', 'camiones-dia-guardar', 'nearest');
  await c.getByTestId('camiones-cambiar-dia').click();
  await c.getByTestId('camiones-abrir-a-todos').click();
  await paraFirmar('hoja', 'camiones-abrir-no', 'nearest');
  await nadieMas('tocar «Abrirla a todos»');
  await c.getByTestId('camiones-abrir-no').click();
  await c.getByTestId('camiones-abrir-hoja').waitFor({ state: 'hidden', timeout: 10_000 });
  await nadieMas('dejarla con uno solo');
  await c.goto(`/app/truck/${dos.camion}`);
  await c.getByTestId('camiones-avisarle').click();
  await paraFirmar('ya-tienes', 'camiones-seguir-pedido', 'nearest');
  await paraFirmar('otro-camion', 'camiones-otra-carga', 'nearest');
  await yo('POST', `/datos/camiones/cargas/${suya}/cerrar`, {});
  await c.goto(`/app/haul/new?zona=${CIUDAD.id}`);
  await paraFirmar('ultima', 'camiones-que-llevas', 'nearest');
  if ((await c.getByTestId('camiones-que-llevas').inputValue()) !== L.carga)
    fallos.push(`${idioma}: los datos de la última carga no salieron puestos`);

  await c.goto(`/app/haul/new?zona=${CIUDAD.id}`);
  // C-CAMIONES-ASISTENTE: las cuatro preguntas, tal como las contesta una persona.
  const seguir = () => c.getByTestId('camiones-siguiente').click();
  const lugar = async (punta, texto) => {
    await c.getByTestId(`camiones-${punta}`).fill(texto);
    await paraFirmar(`pregunta-${punta}`, `camiones-${punta}`, 'nearest');
    await c.getByTestId('camiones-sin-marcar').click();
  };
  const extra = async (cual, poner) => {
    await c.getByTestId(`camiones-extra-${cual}`).click();
    await poner();
    await paraFirmar(`extra-${cual}`, 'camiones-extra-listo', 'nearest');
    await c.getByTestId('camiones-extra-listo').click();
  };
  await app.ver(c.getByTestId('camiones-que-llevas'), 'nearest');
  await c.getByTestId('camiones-que-llevas').fill(L.carga);
  await paraFirmar('pregunta-que', 'camiones-que-llevas', 'nearest');
  await seguir();
  await lugar('recoger', D.origen);
  await lugar('entregar', D.destino);
  await c.getByTestId('camiones-que-dia-otro').click();
  // La casilla del día se escribe con números, en el orden del teléfono: en Estados Unidos, el mes primero.
  // Sale con el de la última carga: se borra antes.
  await c.getByTestId('camiones-dia').fill('');
  await c
    .getByTestId('camiones-dia')
    .pressSequentially(
      (idioma === 'en' ? DIA.slice(5, 7) + DIA.slice(8, 10) : DIA.slice(8, 10) + DIA.slice(5, 7)) +
        DIA.slice(0, 4),
    );
  // La carga de antes no tenía hora: «Cualquier hora» ya viene puesta.
  if ((await c.getByTestId('camiones-cualquier-hora-si').getAttribute('aria-checked')) !== 'true')
    await c.getByTestId('camiones-cualquier-hora-si').click();
  await paraFirmar('pregunta-cuando', 'camiones-siguiente', 'nearest');
  await seguir();
  await extra('ayudantes', () => c.getByTestId('camiones-ayudantes-2').click());
  await extra('pisos', async () => {
    await c.getByTestId('camiones-piso-recoger-0').click();
    await c.getByTestId('camiones-piso-entregar-2').click();
    await c.getByTestId('camiones-ascensor-entregar-no').click();
  });
  for (const cual of ['fotos', 'tipo', 'referencia', 'recibe', 'peso'])
    await extra(cual, async () => {});
  await app.ver(c.getByTestId('camiones-fila-que'));
  await app.foto('cliente-publicar');
  // Se publica por la ruta (la misma que llama ese botón), con el día fijo del recorrido.
  const datosCarga = {
    zonaId: CIUDAD.id,
    queLleva: L.carga,
    recoger: D.origen,
    entregar: D.destino,
    dia: DIA,
    quienCarga: 'conductor',
    pisoRecoger: 0,
    pisoEntregar: 2,
    // C-CAMIONES-SOLO-SECTOR: con sus puntos, el conductor ve el sector y la distancia.
    recogerLat: CIUDAD.lat,
    recogerLng: CIUDAD.lng,
    entregarLat: ENTREGA_EJEMPLO.lat,
    entregarLng: ENTREGA_EJEMPLO.lng,
  };
  for (const [p, sector] of [
    [CIUDAD, 'Centro'],
    [ENTREGA_EJEMPLO, 'Los Pinos'],
  ])
    await sql(
      `INSERT OR REPLACE INTO sectores_google (celda, zona_id, sector, localidad)
       VALUES ('${p.lat.toFixed(3)},${p.lng.toFixed(3)}', '${CIUDAD.id}', '${sector}', '${CIUDAD.nombre}')`,
    );
  const carga = (await yo('POST', '/datos/camiones/cargas', datosCarga)).id;

  // ───────── Driver: la entrada, las cargas de su ciudad y su precio.
  // Desconectado: conectado, la hoja del inicio va recogida para dejar ver el mapa.
  await conectar(uno, false);
  const driver = await abrirApp(
    uno,
    { lugar: CIUDAD, locale: L.locale, tz: T.es.tz },
    idioma,
    'driver',
  );
  const d = driver.p;
  const entrar = async () => {
    await d.goto('/driver/');
    await driver.ver(d.getByTestId('camiones-entrada-inicio'));
    await espera(1_500);
    await driver.cerrarAvisos();
    // La hoja «Cargas para tu camión» salta sola al abrir: se cierra para seguir por la entrada.
    const cerrarHoja = d.getByTestId('camiones-hoja-cerrar');
    // Salta cuando llega su lista: también en local puede tardar unos segundos.
    await cerrarHoja.waitFor({ timeout: 8_000 }).catch(() => null);
    if (await cerrarHoja.count()) {
      await cerrarHoja.click();
      await cerrarHoja.waitFor({ state: 'hidden', timeout: 10_000 });
    }
  };
  await entrar();
  await driver.ver(d.getByTestId('camiones-entrada-inicio'));
  await driver.foto('driver-entrada');
  // El precio de referencia nace apagado: solo en la vista previa se enciende un momento, con una ruta de
  // ejemplo de 100 km, para las dos fotos que decide Gerencia. No van a Docs.
  if (VISTA) {
    const rango = (precioReferencia) =>
      pedir('PUT', '/datos/admin/camiones/config', { precioReferencia }, token);
    await rango(true);
    try {
      await sql(`UPDATE camiones_cargas SET ruta_m = 100000 WHERE id = '${carga}'`);
      await d.getByTestId('camiones-entrada-inicio').click();
      await c.goto(`/app/haul/${carga}`);
      for (const [quien, donde, p] of [
        ['cliente', app, c],
        ['conductor', driver, d],
      ]) {
        await donde.ver(p.getByTestId('camiones-referencia').first());
        await espera(900);
        await p.screenshot({ path: join(DIR, `camiones-rango-${quien}-${idioma}.png`) });
      }
    } finally {
      await rango(false);
      await sql(`UPDATE camiones_cargas SET ruta_m = NULL WHERE id = '${carga}'`);
    }
    await entrar();
    await driver.ver(d.getByTestId('camiones-entrada-inicio'));
  }
  await d.getByTestId('camiones-entrada-inicio').click();
  const casilla = d.getByTestId(`camiones-precio-${carga}`);
  await driver.ver(casilla);
  await casilla.fill(String(PRECIO / 100));
  await driver.ver(d.getByTestId('camiones-ganancia').first());
  await driver.foto('driver-cargas');
  await d.getByTestId(`camiones-enviar-precio-${carga}`).click();
  await driver.ver(d.getByTestId('camiones-precio-enviado').first());
  await pedir(
    'PUT',
    `/datos/conductor/camiones/cargas/${carga}/respuesta`,
    { precio: PRECIO_OTRO },
    dos.token,
  );

  // ───────── Cliente: los dos precios recibidos y el chat con el aviso amarillo.
  await conectar(uno, true);
  await c.goto(`/app/haul/${carga}`);
  await app.ver(c.getByTestId(`camiones-precio-${dos.id}`));
  await app.ver(c.getByTestId(`camiones-precio-${uno.id}`));
  await app.foto('cliente-precios');

  const delConductor = `/datos/conductor/camiones/cargas/${carga}/chat`;
  const delCliente = `/datos/camiones/cargas/${carga}/chat/${uno.id}`;
  await conductor('POST', delConductor, { texto: L.hola });
  // El celular que se escribe es del propio cliente: así la foto enseña el aviso sin el de un conductor.
  const { mensaje } = await yo('POST', delCliente, { texto: L.conCelular });
  if (!mensaje.avisoCelular)
    fallos.push(`${idioma}: el celular escrito no trajo el aviso amarillo`);
  await conductor('POST', delConductor, { texto: L.sigue });
  const chat = `/app/haul/chat?carga=${carga}&conductor=${uno.id}`;
  await c.goto(chat);
  await app.ver(c.getByTestId(`camiones-aviso-celular-${mensaje.id}`));
  if (!(await c.getByTestId('camiones-respaldo').isVisible()))
    fallos.push(`${idioma}: el chat del cliente no muestra la línea del respaldo`);
  await app.foto('cliente-chat');

  // ───────── Driver: el chat y la tarjeta de acuerdo, que se envía con su botón.
  await conectar(uno, false);
  await d.getByTestId(`camiones-escribir-${carga}`).click();
  await driver.ver(d.getByTestId(`camiones-aviso-celular-${mensaje.id}`));
  if (!(await d.getByTestId('camiones-respaldo').isVisible()))
    fallos.push(`${idioma}: el chat de Driver no muestra la línea del respaldo`);
  await driver.foto('driver-chat');
  await d.getByTestId('camiones-chat-acuerdo').click();
  await driver.ver(d.getByTestId('camiones-acuerdo-precio'));
  await driver.ver(d.getByTestId('camiones-ganancia').first());
  await driver.foto('driver-acuerdo');
  await d.getByTestId('camiones-acuerdo-enviar').click();
  await driver.ver(d.getByTestId('camiones-acuerdo-enviado'));

  // ───────── Cliente: acepta el acuerdo con un toque.
  await c.goto(chat);
  await app.ver(c.getByTestId('camiones-aceptar'));
  await app.ver(c.getByTestId('camiones-acuerdo'));
  await app.foto('cliente-acuerdo');
  await c.getByTestId('camiones-aceptar').click();
  await app.ver(c.locator('[data-testid^="camiones-viva-"]').first(), 'start');
  await app.revisar('contratado');
  const vivo = (await yo('GET', '/datos/camiones/contratos/vivo')).contratos[0];
  if (vivo?.paso !== 'contratado' || vivo.precio !== PRECIO)
    throw new Error(`${idioma}: el acuerdo no quedó contratado: ${JSON.stringify(vivo)}`);
  const acuerdo = vivo.id;
  if (vivo.pagoMovil) fallos.push(`${idioma}: los datos de pago salieron antes de entregar`);
  const paso = (nombre) =>
    conductor('POST', `/datos/conductor/camiones/acuerdos/${acuerdo}/${nombre}`, {});

  // ───────── Cliente: los documentos del viaje, que solo ve el conductor contratado.
  for (const [i, nombre] of L.papeles.entries())
    await mandarArchivo(
      `/datos/camiones/acuerdos/${acuerdo}/documentos?nombre=${encodeURIComponent(nombre)}&subida=ejemplo-papel-${i + 1}`,
      `${PDF_DE_EJEMPLO}% ${nombre}\n`,
      'application/pdf',
      cliente.token,
    );
  const ajeno = await fetch(`${URL}/datos/camiones/acuerdos/${acuerdo}/documentos`, {
    headers: { authorization: `Bearer ${dos.token}` },
  });
  if (ajeno.ok) fallos.push(`${idioma}: un conductor sin contratar ve los documentos`);
  await c.goto(`/app/haul/documents?id=${acuerdo}`);
  await app.ver(c.getByTestId('camiones-documentos-filas'), 'nearest');
  await app.foto('cliente-documentos');
  // C-CAMIONES-PERMISOS: los datos del camión para la guía, y proponer otro día.
  await c.getByTestId('camiones-datos-guia-ver').click();
  await app.ver(c.getByTestId('camiones-datos-guia'), 'nearest');
  await app.foto('cliente-guia');
  await c.goto(`/app/haul/${carga}`);
  await c.getByTestId('camiones-dia-mover').first().click();
  await app.ver(c.getByTestId('camiones-dia-elegir'), 'nearest');
  await app.foto('cliente-mover-dia');

  // C-CAMIONES-ROTC: el ROTC lo sube el conductor y lo aprueba el equipo, con la fecha del documento.
  const VENCE = new Date(Date.now() + 300 * 86_400_000).toISOString().slice(0, 10);
  await mandarArchivo(
    `/datos/conductor/camiones/permisos?vehiculo=${uno.camion}&tipo=rotc&subida=ejemplo-rotc-${idioma}&vence=${VENCE}`,
    PDF_DE_EJEMPLO,
    'application/pdf',
    uno.token,
  );
  await pedir(
    'PUT',
    `/datos/admin/vehiculos/${uno.camion}/permisos-camion/ejemplo-rotc-${idioma}`,
    { estado: 'aprobado', vence: VENCE },
    token,
  );

  // ───────── Driver: su aviso y su flete recién contratado.
  await entrar();
  await d.getByTestId('camiones-entrada-inicio').click();
  await d.getByTestId('segmento-aviso').click();
  await driver.ver(d.getByTestId(`camiones-ficha-${uno.camion}`), 'nearest');
  await driver.foto('driver-aviso');
  await driver.ver(d.getByTestId(`camiones-permisos-${uno.camion}`), 'nearest');
  await d.getByTestId('camiones-rotc-verificado').waitFor({ timeout: 30_000 });
  await driver.foto('driver-permisos');
  await d.getByTestId('segmento-fletes').click();
  await driver.ver(d.getByTestId(`camiones-avanzar-${acuerdo}`), 'end');
  await driver.foto('driver-fletes');

  // ───────── La tarjeta viva: en viaje, entregado con el pago móvil, pagado y calificado.
  await paso('recogida');
  await paso('en-viaje');
  const flete = c.getByTestId(`camiones-viva-${acuerdo}`);
  await c.goto(`/app/haul/${carga}`);
  await app.ver(flete, 'nearest');
  await c.getByTestId('camiones-franja-en_viaje-hecho').first().waitFor({ timeout: 30_000 });
  await app.foto('cliente-tarjeta-viva');
  await paso('entregado');
  await c.goto(`/app/haul/${carga}`);
  await app.ver(c.getByTestId('camiones-ya-pague'));
  await app.ver(c.getByTestId('camiones-pago'));
  await app.foto('cliente-pago');
  await c.getByTestId('camiones-ya-pague').click();
  await app.ver(c.getByTestId('camiones-pago-avisado'));
  await app.revisar('pago-avisado');
  await paso('pago-recibido');
  await c.goto(`/app/haul/${carga}`);
  await app.ver(c.getByTestId('camiones-calificar'));
  await c.getByTestId('camiones-estrella-5').click();
  await c.getByTestId('camiones-calificar-comentario').fill(L.comentario);
  await app.ver(c.getByTestId('camiones-calificar'));
  await app.foto('cliente-calificar');
  await c.getByTestId('camiones-calificar-enviar').click();
  await c.getByTestId('camiones-calificar').waitFor({ state: 'hidden', timeout: 30_000 });
  await app.revisar('calificado');
  await conductor('POST', `/datos/conductor/camiones/acuerdos/${acuerdo}/calificar`, {
    estrellas: 5,
    comentario: '',
  });
  const notas = (
    await sql(`SELECT COUNT(*) AS n FROM camiones_calificaciones WHERE acuerdo_id = '${acuerdo}'`)
  ).results?.[0]?.n;
  if (Number(notas) !== 2) fallos.push(`${idioma}: se guardaron ${notas} calificaciones, no dos`);
  await app.ctx.close();
  await driver.ctx.close();

  // ───────── Panel: ese flete ya pagado y otro recién contratado, que todavía se puede cancelar.
  const segunda = (
    await yo('POST', '/datos/camiones/cargas', { ...datosCarga, queLleva: L.carga2 })
  ).id;
  await conductor('PUT', `/datos/conductor/camiones/cargas/${segunda}/respuesta`, {
    precio: PRECIO_SEGUNDO,
  });
  const otro = await conductor('POST', `/datos/conductor/camiones/cargas/${segunda}/acuerdo`, {
    queLleva: L.carga2,
    recoger: D.origen,
    entregar: D.destino,
    dia: DIA,
    precio: PRECIO_SEGUNDO,
  });
  await yo('POST', `/datos/camiones/acuerdos/${otro.acuerdo.id}/aceptar`, {});
  const deEquipo = await pedir('GET', '/datos/admin/camiones', undefined, token);
  const cobrado = deEquipo.acuerdos.find((a) => a.id === acuerdo);
  if (cobrado?.comisionEstado !== 'cobrada' || cobrado.comisionCobrada !== (PRECIO * 15) / 100)
    fallos.push(`${idioma}: la comisión no quedó cobrada: ${JSON.stringify(cobrado)}`);
  await panel.cargarPanel();
  const cancelar = s
    .getByTestId(`camiones-acuerdo-${otro.acuerdo.id}`)
    .getByRole('button', { name: L.cancelar });
  await cancelar.waitFor({ timeout: 30_000 });
  await panel.foto(s.getByTestId('camiones-acuerdos'), `camiones-acuerdos-${idioma}`);
  await panel.ctx.close();

  for (const nombre of [...PASOS, ...(idioma === 'en' ? ['cliente-elegir-ciudad'] : [])])
    if (!tomadas.has(`${nombre}-${idioma}`)) fallos.push(`falta la captura ${nombre}-${idioma}`);
}

const CUENTAS_EMULADOR = join(homedir(), '.config', 'tumbite', 'camiones-emulador.json');
const publicarParaEmulador = (cliente, queLleva) =>
  pedir(
    'POST',
    '/datos/camiones/cargas',
    {
      zonaId: CIUDAD.id,
      queLleva,
      recoger: DIRECCION.es.origen,
      entregar: DIRECCION.es.destino,
      dia: DIA,
      quienCarga: 'conductor',
      pisoRecoger: 0,
      pisoEntregar: 2,
    },
    cliente.token,
  );
/** Deja todo listo para mirar Camiones en un emulador; las capturas las toma quien lo maneja. */
async function prepararEmulador(uno, dos) {
  const L = T.es;
  const cliente = await registrar(
    L.cliente,
    `cliente-emu${vuelta}@ejemplo.com`,
    'cliente',
    L.telCliente,
    CIUDAD,
    L.vive,
  );
  for (const c of [uno, dos])
    await pedir(
      'PUT',
      '/datos/conductor/camiones/ficha',
      { vehiculoId: c.camion, capacidadKg: 6000, volumenM3: 27, nota: L.nota, visible: true },
      c.token,
    );
  for (const z of [CIUDAD, OTRA])
    await pedir('PUT', `/datos/admin/camiones/zonas/${z.id}`, { activo: true }, token);
  await conectar(uno, false);
  await conectar(dos, false);
  const { id } = await publicarParaEmulador(cliente, L.carga);
  const cuentas = {
    url: URL,
    vista: VISTA,
    clave: CLAVE,
    correoCliente: `cliente-emu${vuelta}@ejemplo.com`,
    correoConductor: `camion-0${vuelta}@ejemplo.com`,
    ubicacion: { lat: CIUDAD.lat, lng: CIUDAD.lng },
    equipo: token,
    cliente,
    conductor: uno,
  };
  writeFileSync(CUENTAS_EMULADOR, JSON.stringify(cuentas, null, 2), { mode: 0o600 });
  console.log(`emulador listo contra ${URL}; carga ${id}; cuentas en ${CUENTAS_EMULADOR}`);
}
async function pasoEmulador() {
  const e = JSON.parse(readFileSync(CUENTAS_EMULADOR, 'utf8'));
  if (e.vista !== VISTA) throw new Error(`las cuentas son de ${e.vista}, no de ${VISTA}`);
  token = e.equipo;
  const uno = e.conductor;
  if (MODO === 'carga') await publicarParaEmulador(e.cliente, T.es.carga2);
  if (MODO === 'vencida') {
    await conectar(uno, false);
    const { id } = await publicarParaEmulador(e.cliente, T.es.carga2);
    await sql(`UPDATE camiones_cargas SET dia = date('now', '-2 days') WHERE id = '${id}'`);
  }
  if (MODO === 'viaje') {
    const id = `op-emu-${vuelta}`;
    await sql(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, vehiculo_id, zona_id, estado_general, creado_en, actualizado_en)
       VALUES ('${id}', 'carro', 'viaje_pasajero', '${e.cliente.id}', '${uno.id}', '${uno.camion}', '${CIUDAD.id}', 'en_curso', datetime('now', '-6 minutes'), datetime('now'))`,
    );
    await sql(
      `INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, pin_recogida, origen_lat, origen_lng, origen_direccion, destino_lat, destino_lng, destino_direccion, pasajeros, metodo_pago, asignado_en, llego_en, iniciado_en)
       VALUES ('${id}', 'en_curso', 'conductor', '${id}', '0000', ${CIUDAD.lat}, ${CIUDAD.lng}, 'Punto de recogida', ${CIUDAD.lat + 0.02}, ${CIUDAD.lng + 0.02}, 'Destino del viaje', 1, 'efectivo', datetime('now', '-5 minutes'), datetime('now', '-3 minutes'), datetime('now', '-2 minutes'))`,
    );
  }
  if (MODO === 'fin-viaje' || MODO === 'limpiar') {
    await sql(
      `UPDATE viajes SET estado = 'terminado', ultima_clave = 'fin-' || operacion_id, terminado_en = datetime('now') WHERE estado = 'en_curso' AND operacion_id LIKE 'op-emu-%'`,
    );
    await sql(
      `UPDATE operaciones SET estado_general = 'terminada', version = version + 1 WHERE estado_general = 'en_curso' AND id LIKE 'op-emu-%'`,
    );
  }
  if (MODO === 'limpiar') {
    await limpiar();
    await cerrarComisionDeEjemplo();
  }
  console.log(`emulador: ${MODO} hecho`);
}
if (MODO && MODO !== 'preparar') {
  await pasoEmulador();
  process.exit(0);
}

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
    nombre: 'Soporte Divoox',
    correo: DATOS.correoEquipo,
    clave: DATOS.clave,
    rol: 'cliente',
    idioma: 'es',
  }).catch(() => null);
  if (reg && VISTA) await sql(`UPDATE usuarios SET rol = 'admin' WHERE id = '${reg.usuario.id}'`);
  else if (reg)
    await pedir('POST', '/datos/cuentas/hacer-admin', { semilla: DATOS.semilla }, reg.token);
  const equipo = await pedir('POST', '/datos/cuentas/entrar', {
    correo: DATOS.correoEquipo,
    clave: DATOS.clave,
  });
  token = equipo.token;
  ruta = (await pedir('GET', '/datos/admin/ruta', undefined, token)).ruta;
  const admin = (metodo, r, cuerpo) => pedir(metodo, r, cuerpo, token);

  // Las dos ciudades de Venezuela y Novi (solo como lugar de la persona), si la semilla no las trae.
  for (const [z, pais, tz] of [
    [CIUDAD, 'VE', 'America/Caracas'],
    [OTRA, 'VE', 'America/Caracas'],
    [NOVI, 'US', 'America/Detroit'],
  ])
    await sql(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES ('${z.id}', '${z.nombre}', '${pais}', 'USD', '${tz}', ${z.lat}, ${z.lng}, 15, 1)`,
    );
  await sql(SQL_TASA_EJEMPLO);

  // La comisión de ejemplo de la ciudad, y el saldo y el pago móvil del conductor que hace los fletes.
  await cerrarComisionDeEjemplo();
  await admin('POST', '/datos/admin/finanzas/politicas', {
    nombre: COMISION_DE_EJEMPLO,
    servicio: 'car',
    tipoCuenta: 'conductor',
    pais: 'VE',
    ciudad: CIUDAD.id,
    modalidad: 'prepago',
    moneda: 'USD',
    regla: { tipo: 'porcentaje', pb: 1500 },
    prioridad: 50,
    motivo: 'Capturas en el servidor local',
    revisionLegalAprobada: true,
    revisionLegalNota: 'Servidor local de capturas',
  });
  // Los camiones de otras pruebas de esa base se esconden de Camiones (solo de aquí: su cuenta sigue igual).
  if (VISTA)
    await sql(
      `INSERT INTO camiones_fichas (vehiculo_id, conductor_id, visible)
         SELECT id, conductor_id, 0 FROM vehiculos WHERE carroceria NOT IN ('auto', 'camioneta')
       ON CONFLICT(vehiculo_id) DO UPDATE SET visible = 0`,
    );
  const uno = await camionero(
    0,
    'Ramón Ejemplo',
    'camion_mudanza',
    { marca: 'Isuzu', modelo: 'NPR', placa: 'A000123B' },
    equipo.usuario.id,
  );
  const dos = await camionero(
    1,
    'Luis Ejemplo',
    'camion_350',
    { marca: 'Ford', modelo: 'F-350', placa: 'A000456B' },
    equipo.usuario.id,
  );
  // El primero lleva tres fotos y el segundo ninguna: así se ve también el ícono de siempre.
  for (const [i, foto] of fotosDeEjemplo().entries())
    await mandarArchivo(
      `/datos/conductor/camiones/ficha/fotos?vehiculo=${uno.camion}&subida=ejemplo-camion-${i + 1}`,
      foto,
      'image/jpeg',
      uno.token,
    );
  // El equipo las publica: hasta entonces el cliente no las ve (C-CAMIONES-GALERIA).
  const galeria = await admin('GET', `/datos/admin/vehiculos/${uno.camion}/galeria`);
  for (const f of galeria.fotos)
    await admin('PUT', `/datos/admin/vehiculos/${uno.camion}/permisos-camion/${f.id}`, {
      estado: 'aprobado',
    });
  await admin('PUT', '/datos/admin/paises/VE', { recargasPuntoVentaActivas: true });
  const { punto } = await admin('POST', '/datos/admin/puntos-venta', {
    nombre: 'Punto de ejemplo',
    pais: 'VE',
    moneda: 'USD',
    usuarioId: equipo.usuario.id,
  });
  // Alcanza para los cuatro acuerdos de las dos pasadas y no pide la segunda firma (100 dólares).
  const saldo = 9_500;
  await admin('POST', `/datos/admin/puntos-venta/${punto.id}/fondo`, {
    monto: saldo,
    comprobante: 'capturas-camiones',
  });
  const { codigo } = await admin('POST', '/datos/punto-venta/codigos', { monto: saldo });
  await pedir('POST', '/datos/repartidor/recargar', { codigo }, uno.token);
  const { cuenta } = await pedir(
    'POST',
    '/datos/repartidor/cuentas-cobro',
    {
      clave: CLAVE,
      tipo: 'pago_movil',
      banco: 'Banco de ejemplo',
      titular: 'Ramón Ejemplo',
      identificador: '0412-0000000 · V-00000000',
    },
    uno.token,
  );
  await admin('PATCH', `/datos/admin/cuentas-cobro/${cuenta.id}`, {});

  if (MODO) {
    await prepararEmulador(uno, dos);
    // Sin pasar por el cierre: la comisión de ejemplo hace falta hasta EMULADOR=limpiar.
    process.exit(0);
  }

  navegador = mapaSinRotulos(
    await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {}),
  );
  for (const idioma of ['es', 'en']) {
    if (process.env.SOLO_IDIOMA && process.env.SOLO_IDIOMA !== idioma) continue;
    const L = T[idioma];
    const cliente = await registrar(
      L.cliente,
      `cliente-${idioma}${vuelta}@ejemplo.com`,
      'cliente',
      L.telCliente,
      L.lugar,
      L.vive,
    );
    await pasada(idioma, { cliente, uno, dos });
  }
  await limpiar();
} finally {
  await cerrarComisionDeEjemplo().catch((e) =>
    fallos.push(`la comisión de ejemplo quedó abierta: ${e.message}`),
  );
  await navegador?.close();
  apagar();
}
if (fallos.length) {
  console.error([...new Set(fallos)].join('\n'));
  process.exit(1);
}
console.log(
  'Camiones probado de punta a punta; públicas en docs/capturas/camiones y las internas en la carpeta privada',
);
