// C-CREDITO-SOLO-GRAVES (26 dic 2026, Richard por Gerencia) — todos los países. Contra un servidor
// LOCAL propio (nunca el sitio de pruebas ni producción), PRUEBA en el panel que solo las señales
// graves apagan el crédito del conductor y toma las capturas de la ayuda interna:
//   credito-apagado-tarjeta-<es|en> → «Crédito para comisiones» con «Crédito apagado» debajo
//   credito-apagado-tabla-<es|en>   → la tabla: el motivo, cuándo vuelve y los avisos anotados
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// En español la ciudad es El Vigía (un conductor con señal grave y otro con retiro por pago móvil
// pendiente); en inglés, Novi, Michigan (señal grave y un viaje con regalo en revisión: allá no hay
// pago móvil). Cada idioma con sus ejemplos (C-CAPTURAS-POR-IDIOMA).
// Comprueba: el conductor que solo tiene avisos normales NO sale en la tabla y conserva su crédito,
// los otros salen con su motivo en palabras, la consola sin errores y nada crudo en pantalla.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CREDITO=8823 node scripts/recorrido/capturas-credito-apagado.mjs
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada; claves es/en propias */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = process.env.PUERTO_CREDITO ?? '8823';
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

let servidor = null;
const encender = () => {
  servidor = spawn(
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
};
const apagar = () => {
  try {
    if (servidor) process.kill(-servidor.pid);
  } catch {
    /* ya estaba apagado */
  }
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function esperarServidor() {
  for (let i = 0; ; i++) {
    const ok = await fetch(`${URL}/datos/salud`)
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) return;
    if (i > 90) throw new Error('el servidor local no encendió');
    await espera(2000);
  }
}

let ip = 0;
async function llamar(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.94.0.${++ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  return { estado: r.status, d };
}
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const { estado, d } = await llamar(metodo, ruta, cuerpo, token, extra);
  if (estado >= 400) throw new Error(`${metodo} ${ruta}: ${estado} ${d.error ?? ''}`);
  return d;
}
const sql = (s) =>
  pedir('POST', '/datos/interno/diagnostico/sql', { sql: s }, undefined, {
    'x-reloj-secreto': DATOS.relojSecreto,
  });
function guardar(png, nombre) {
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '82',
    png,
    '-o',
    join(CAPTURAS_PRIVADAS, `${nombre}.webp`),
  ]);
  console.log(`captura: ${nombre}`);
}

const ZONAS = {
  es: { id: 'VE-MER-ELVIGIA', nombre: 'El Vigía', pais: 'VE', lat: 8.6219, lng: -71.6509 },
  en: { id: 'US-MI-NOVI', nombre: 'Novi', pais: 'US', lat: 42.4806, lng: -83.4755 },
};
const L = {
  es: {
    locale: 'es-US',
    titulo: 'Crédito apagado',
    grave: 'Tiene una señal grave en revisión.',
    senal: 'El pasajero avisó que no iba en el vehículo',
    otro: 'retiro por pago móvil pendiente',
    alResolver: 'Al resolverse',
    noApagan: 'no apagan el crédito',
    conGrave: 'Carlos Ejemplo',
    conOtro: 'Ana Ejemplo',
    soloAvisos: 'Luis Ejemplo',
  },
  en: {
    locale: 'en-US',
    titulo: 'Credit turned off',
    grave: 'They have a serious flag under review.',
    senal: 'The rider reported they were not in the vehicle',
    otro: 'gift ride under review',
    alResolver: 'Once resolved',
    noApagan: 'don’t turn credit off',
    conGrave: 'Carlos Sample',
    conOtro: 'Anna Sample',
    soloAvisos: 'Lewis Sample',
  },
};
// Ningún nombre técnico puede verse en la pantalla.
const CRUDO =
  /\b(senal_grave|retiro_pendiente|regalo_en_revision|pausa_flota|pasajero_no_abordo|fin_fuera_destino|llegue_fuera_recogida|paso_sin_senal|cargo_en_revision|cargo_sin_prueba|cargo_reofrecido|undefined|null|NaN)\b/;

let navegador;
const fallos = [];
const comprobar = (ok, msg) => {
  if (!ok) fallos.push(msg);
};
try {
  encender();
  await esperarServidor();
  for (const z of Object.values(ZONAS))
    await sql(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES ('${z.id}', '${z.nombre}', '${z.pais}', 'USD', '${z.pais === 'US' ? 'America/Detroit' : 'America/Caracas'}', ${z.lat}, ${z.lng}, 15, 1)`,
    );

  // El equipo (el correo del equipo está en ADMIN_CORREOS del servidor local).
  const reg = await llamar('POST', '/datos/cuentas/registro', {
    nombre: 'Soporte Divoox',
    correo: DATOS.correoEquipo,
    clave: DATOS.clave,
    rol: 'cliente',
    idioma: 'es',
  });
  if (reg.estado < 400)
    await pedir('POST', '/datos/cuentas/hacer-admin', { semilla: DATOS.semilla }, reg.d.token);
  const entrada = await pedir('POST', '/datos/cuentas/entrar', {
    correo: DATOS.correoEquipo,
    clave: DATOS.clave,
  });
  const equipo = entrada.token;
  const equipoId = entrada.usuario.id;
  const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, equipo)).ruta;

  // Tres conductores por ciudad: uno con señal grave y avisos, otro con otro freno, y otro que solo
  // tiene avisos normales (no debe salir en la tabla).
  const conductores = {};
  for (const [idioma, z] of Object.entries(ZONAS)) {
    const T = L[idioma];
    conductores[idioma] = {};
    for (const [clave, nombre] of [
      ['conGrave', T.conGrave],
      ['conOtro', T.conOtro],
      ['soloAvisos', T.soloAvisos],
    ]) {
      const correo = `credito.${clave.toLowerCase()}.${idioma}@recorrido.test`;
      const r = await llamar('POST', '/datos/cuentas/registro', {
        nombre,
        correo,
        clave: DATOS.clave,
        rol: 'repartidor',
        idioma,
      });
      const id =
        r.d?.usuario?.id ??
        (await sql(`SELECT id FROM usuarios WHERE correo = '${correo}'`)).resultados?.[0]?.id;
      conductores[idioma][clave] = id;
      await sql(`UPDATE usuarios SET es_prueba = 0, zona_id = '${z.id}' WHERE id = '${id}'`);
      await sql(
        `INSERT OR IGNORE INTO repartidores (usuario_id, zona_id) VALUES ('${id}', '${z.id}')`,
      );
      await sql(`UPDATE repartidores SET zona_id = '${z.id}' WHERE usuario_id = '${id}'`);
      // Tuvo saldo alguna vez (sin eso nadie tiene crédito): 3 dólares de una recarga.
      await sql(
        `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
         VALUES ('captura-credito-${clave}-${idioma}', '${id}', 'prepago', '${z.pais}', 'USD', 300, 'recarga', 'captura-credito:${clave}:${idioma}')`,
      );
      await sql(`DELETE FROM alertas_regalo WHERE conductor_id = '${id}'`);
      await sql(`DELETE FROM retiros_pago_movil WHERE conductor_id = '${id}'`);
      await sql(`DELETE FROM regalos_en_revision WHERE conductor_id = '${id}'`);
    }
    const c = conductores[idioma];
    const alerta = (id, tipo, hace) =>
      sql(
        `INSERT INTO alertas_regalo (id, tipo, conductor_id, detalle, creado_en)
         VALUES ('captura-${tipo}-${id.slice(0, 8)}', '${tipo}', '${id}', 'captura', datetime('now', '${hace}'))`,
      );
    await alerta(c.conGrave, 'pasajero_no_abordo', '-10 days');
    await alerta(c.conGrave, 'llegue_fuera_recogida', '-3 days');
    await alerta(c.conGrave, 'fin_fuera_destino', '-1 days');
    for (const tipo of ['fin_fuera_destino', 'llegue_fuera_recogida', 'paso_sin_senal'])
      await alerta(c.soloAvisos, tipo, '-2 days');
    if (idioma === 'es')
      await sql(
        `INSERT INTO retiros_pago_movil (id, conductor_id, zona_id, pais, moneda, monto, banco, cedula, telefono)
         VALUES ('captura-retiro-es', '${c.conOtro}', '${z.id}', 'VE', 'USD', 500, 'Banco de ejemplo', 'V-00000000', '+580000000000')`,
      );
    else
      await sql(
        `INSERT INTO regalos_en_revision (uso_id, operacion_id, codigo, cliente_id, telefono, aparato, conductor_id, monto, moneda)
         VALUES ('captura-regalo-en', 'captura-op-en', 'SAMPLE', '${equipoId}', '+10000000000', 'captura', '${c.conOtro}', 500, 'USD')`,
      );
  }
  // La nota de la devolución, como la deja la reparación al publicar: con números de ejemplo.
  await sql(
    `INSERT OR REPLACE INTO config (clave, valor) VALUES ('reparacion:credito-solo-graves:1',
       '{"hecha":true,"fecha":"2026-12-26T15:00:00.000Z","devueltos":["a","b","c","d","e","f","g","h"],"siguen":[{"id":"i","motivos":["senal_grave"]},{"id":"j","motivos":["retiro_pendiente"]}]}')`,
  );

  // El servidor de verdad: quién sale apagado y quién conserva el crédito.
  const lista = await pedir('GET', '/datos/admin/credito-conductores', undefined, equipo);
  for (const [idioma, c] of Object.entries(conductores)) {
    const de = (id) => lista.apagados.find((a) => a.conductorId === id);
    comprobar(
      de(c.conGrave)?.motivos?.[0] === 'senal_grave' && de(c.conGrave)?.avisos === 2,
      `${idioma}: el conductor con señal grave no sale apagado con sus dos avisos`,
    );
    comprobar(Boolean(de(c.conOtro)), `${idioma}: el conductor con el otro freno no sale apagado`);
    comprobar(!de(c.soloAvisos), `${idioma}: el conductor que solo tiene avisos sale apagado`);
  }

  navegador = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});
  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    const z = ZONAS[idioma];
    const otros = L[idioma === 'es' ? 'en' : 'es'];
    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1500, height: 1100 },
      deviceScaleFactor: 1,
      locale: T.locale,
    });
    await ctx.addInitScript(
      ([i, llave, zona]) => {
        localStorage.setItem('tumbite.idioma', i);
        localStorage.setItem(llave, zona);
      },
      [idioma, `divoox.ciudad.${equipoId}.saldo-conductores`, z.id],
    );
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: equipo, domain: 'localhost', path: '/', httpOnly: true },
    ]);
    const s = await ctx.newPage();
    await s.clock.setFixedTime(new Date());
    s.on('console', (m) => {
      if (m.type() === 'error' && !/Failed to load resource/.test(m.text()))
        fallos.push(`${idioma} consola: ${m.text()}`);
    });
    s.on('pageerror', (e) => fallos.push(`${idioma} página: ${e.message}`));
    await s.goto(`/panel/${ruta}/driver-balance`);
    const tarjeta = s.getByTestId('saldo-credito');
    await tarjeta.getByTestId('credito-apagados').waitFor({ timeout: 90_000 });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await s.mouse.click(2, 2);
    await tarjeta.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await espera(500);
    const texto = await tarjeta.innerText();
    comprobar(texto.includes(T.titulo), `${idioma}: no sale «${T.titulo}»`);
    comprobar(texto.includes(T.grave), `${idioma}: no sale el motivo de la señal grave`);
    comprobar(texto.includes(T.senal), `${idioma}: no dice cuál fue la señal`);
    comprobar(texto.includes(T.otro), `${idioma}: no sale el otro freno en palabras`);
    comprobar(texto.includes(T.alResolver), `${idioma}: no dice «${T.alResolver}»`);
    comprobar(texto.includes(T.noApagan), `${idioma}: no dice que los avisos no apagan el crédito`);
    comprobar(texto.includes(T.conGrave), `${idioma}: no sale ${T.conGrave}`);
    comprobar(!texto.includes(T.soloAvisos), `${idioma}: sale quien solo tiene avisos normales`);
    comprobar(!texto.includes(otros.conGrave), `${idioma}: sale un conductor de la otra ciudad`);
    const crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en la tarjeta: ${crudo[0]}`);
    let png = join(ORIGINALES_PRIVADAS, `credito-apagado-tarjeta-${idioma}.png`);
    await tarjeta.screenshot({ path: png });
    guardar(png, `credito-apagado-tarjeta-${idioma}`);
    const tabla = tarjeta.getByTestId('credito-apagados');
    await tabla.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await espera(300);
    png = join(ORIGINALES_PRIVADAS, `credito-apagado-tabla-${idioma}.png`);
    await tabla.screenshot({ path: png });
    guardar(png, `credito-apagado-tabla-${idioma}`);
    await ctx.close();
  }
} finally {
  await navegador?.close();
  apagar();
}
if (fallos.length) {
  console.error(fallos.join('\n'));
  process.exit(1);
}
console.log('Crédito apagado probado en el panel; capturas en la carpeta privada');
