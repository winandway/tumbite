#!/usr/bin/env node
// C-VISTA-PREVIA-RAMA (26 nov 2026) — un sitio de pruebas por cada rama «fase-*».
//
// Cada rama tiene su propio worker de Cloudflare (divoox-preview-<rama>.windoce1.workers.dev) con su
// PROPIA base D1 (divoox-preview-<rama>). Nunca la de producción ni la del sitio compartido: lo
// impiden reglas.mjs (aquí) y el candado del servidor (apps/servidor/src/vistaPrevia.ts).
//
// Uso (desde la raíz del repo, con el paquete de pruebas ya armado: bash scripts/empaquetar.sh pruebas):
//   node scripts/vista-previa/vista-previa.mjs abrir  <rama> [--paquete out-pruebas] [--reiniciar]
//   node scripts/vista-previa/vista-previa.mjs cerrar <rama>
//   node scripts/vista-previa/vista-previa.mjs listar
//   node scripts/vista-previa/vista-previa.mjs podar [--ensayo]   (avisos de Stripe de prueba, Workers y bases de ramas cerradas; con --ensayo solo lista)
//
// Credenciales: en GitHub, CLOUDFLARE_API_TOKEN (secreto CLOUDFLARE_TOKEN_VISTAS_PREVIAS). En esta Mac,
// la sesión aparte HOME=~/.tumbite-cloudflare (se pone sola si no hay token).
// Secreto del reloj de la vista previa: RELOJ_SECRETO_VISTA (si no viene, se crea uno al azar y se
// imprime en GITHUB_OUTPUT / en pantalla para los guiones).
/* eslint-disable security/detect-non-literal-fs-filename -- rutas del paquete y de una carpeta temporal propia */
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  ALMACEN,
  CUENTA,
  EVENTOS_STRIPE,
  PREFIJO,
  WORKER_CONOCIDO,
  CELDAS_VISTA_PREVIA,
  celdasEncendidas,
  configWorker,
  nombreBaseCelda,
  nombreVistaPrevia,
  planPodaAvisos,
  planCierreVistas,
  TOPE_WORKERS,
  ramaEnteraEnMain,
  QUIETA_S,
  avisoYaBorrado,
  sqlSemillaConfig,
  urlAvisoStripe,
  urlVistaPrevia,
  validarBaseVistaPrevia,
} from './reglas.mjs';

const [orden, rama, ...resto] = process.argv.slice(2);
const opcion = (n, d) => {
  const i = resto.indexOf(n);
  return i >= 0 ? (resto[i + 1] ?? d) : d;
};
const paquete = resolve(opcion('--paquete', 'out-pruebas'));
const reiniciar = resto.includes('--reiniciar');
const commit = (process.env.VERSION || process.env.GITHUB_SHA || 'local').slice(0, 7);

const entorno = { ...process.env, CLOUDFLARE_ACCOUNT_ID: CUENTA, WRANGLER_SEND_METRICS: 'false' };
if (!entorno.CLOUDFLARE_API_TOKEN) entorno.HOME = join(homedir(), '.tumbite-cloudflare');

function wrangler(args, { json = false, silencio = false } = {}) {
  const salida = execFileSync('npx', ['--yes', 'wrangler', ...args], {
    env: entorno,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', silencio ? 'pipe' : 'inherit'],
    maxBuffer: 64 * 1024 * 1024,
  });
  return json ? JSON.parse(salida.slice(salida.search(/[[{]/))) : salida;
}

function salida(clave, valor) {
  console.log(`${clave}=${valor}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${clave}=${valor}\n`);
}

/** La cuenta es parte del proyecto: un recurso conocido de Divoox tiene que existir ahí. */
function comprobarCuenta() {
  try {
    wrangler(['deployments', 'list', '--name', WORKER_CONOCIDO], { silencio: true });
  } catch {
    throw new Error(
      `PARADA: el worker ${WORKER_CONOCIDO} no aparece; la sesión no está en la cuenta de Divoox (${CUENTA}). No se crea nada.`,
    );
  }
}

function bases() {
  return wrangler(['d1', 'list', '--json'], { json: true, silencio: true });
}

function sql(nombre, comando) {
  return wrangler(['d1', 'execute', nombre, '--remote', '--yes', '--json', '--command', comando], {
    json: true,
    silencio: true,
  });
}

/**
 * Las llaves de Stripe de la vista previa: SOLO de modo prueba (sk_test_/pk_test_). Una llave real
 * frena todo (además, el servidor la ignoraría en un sitio de pruebas: C-ENTORNOS-SEPARADOS).
 */
function llavesStripePrueba() {
  const sk = process.env.STRIPE_SECRET_KEY_PRUEBA ?? '';
  const pk = process.env.STRIPE_PUBLISHABLE_KEY_PRUEBA ?? '';
  if (!sk && !pk) return {};
  if (!/^(sk|rk)_test_/.test(sk) || !pk.startsWith('pk_test_'))
    throw new Error(
      'PROHIBIDO: las llaves de Stripe de una vista previa tienen que ser de modo prueba',
    );
  return { STRIPE_SECRET_KEY: sk, STRIPE_PUBLISHABLE_KEY: pk };
}

/** Stripe en MODO PRUEBA (la llave ya se revisó en llavesStripePrueba). */
async function stripe(sk, metodo, ruta, cuerpo) {
  const r = await fetch(`https://api.stripe.com/v1${ruta}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${sk}`, 'content-type': 'application/x-www-form-urlencoded' },
    body: cuerpo ? new URLSearchParams(cuerpo) : undefined,
  });
  const d = await r.json();
  if (!r.ok)
    throw Object.assign(
      new Error(`Stripe (prueba) ${metodo} ${ruta}: ${d.error?.message ?? r.status}`),
      { estado: r.status, codigo: d.error?.code },
    );
  return d;
}

/** C-STRIPE-AVISO-YA-BORRADO: borra un aviso; si otra vista previa ya lo borró, cuenta como hecho. */
async function borrarAviso(sk, id) {
  try {
    await stripe(sk, 'DELETE', `/webhook_endpoints/${id}`);
  } catch (e) {
    if (!avisoYaBorrado(e.estado, e.codigo)) throw e;
    console.log(`ya estaba borrado (otra vista previa se adelantó): ${id}`);
  }
}

/** Borra los avisos de Stripe de prueba que apuntan a esta vista previa (solo los suyos). */
async function borrarAvisosStripe(sk, nombre) {
  const { data } = await stripe(sk, 'GET', '/webhook_endpoints?limit=100');
  for (const a of data.filter((x) => x.url === urlAvisoStripe(nombre))) await borrarAviso(sk, a.id);
}

/**
 * Las vistas previas de las ramas que existen en GitHub (`existentes`), las que tienen algo que main
 * no tiene (`vivas`) y las que llevan más de QUIETA_S sin subir nada (`quietas`). Si git no puede
 * comparar una rama, cuenta como abierta: nunca se cierra nada de una rama viva por una duda.
 *
 * C-VISTAS-PREVIAS-CERRADAS (22 dic 2026): TODAS las ramas de origin, no solo «fase-*»: también se
 * abren vistas previas de ramas «claude/fase-…», y con la lista corta su vista previa parecía de una
 * rama borrada. La fecha de la última subida sale de git (antes, una llamada a GitHub por rama:
 * cientos por vuelta, contra el tope de la API).
 */
function vistasDeRamas() {
  const ramas = execFileSync('git', ['ls-remote', '--heads', 'origin'], { encoding: 'utf8' })
    .split('\n')
    .map((l) => l.split('refs/heads/')[1])
    .filter(Boolean);
  // C-VISTAS-PREVIAS-PODADAS: main y las ramas al día (con historia completa) para «git cherry».
  try {
    const corta =
      execFileSync('git', ['rev-parse', '--is-shallow-repository'], { encoding: 'utf8' }).trim() ===
      'true';
    execFileSync(
      'git',
      [
        'fetch',
        '--quiet',
        ...(corta ? ['--unshallow'] : []),
        'origin',
        '+refs/heads/*:refs/remotes/origin/*',
      ],
      { stdio: 'inherit' },
    );
  } catch {
    console.log(
      'no se pudieron traer las ramas: las que no se puedan comparar cuentan como abiertas',
    );
  }
  const vivas = [];
  const existentes = [];
  const quietas = [];
  for (const r of ramas) {
    if (r === 'main') continue;
    let nombre;
    try {
      nombre = nombreVistaPrevia(r);
    } catch {
      continue; // un nombre que no da vista previa no tiene ninguna
    }
    existentes.push(nombre);
    // C-VISTAS-PREVIAS-PODADAS: entera en main = cada cambio suyo ya está en main, aunque haya
    // entrado rebasado con otro código («git cherry»). Si git no puede decirlo, cuenta como abierta.
    let enMain;
    try {
      enMain = ramaEnteraEnMain(
        execFileSync('git', ['cherry', 'origin/main', `origin/${r}`], { encoding: 'utf8' }),
      );
    } catch {
      enMain = false;
    }
    if (!enMain) vivas.push(nombre);
    // C-STRIPE-AVISOS-PODA: la última subida de la rama. Si git no la sabe, no cuenta como quieta.
    try {
      const fecha = execFileSync('git', ['log', '-1', '--format=%cI', `origin/${r}`], {
        encoding: 'utf8',
      }).trim();
      if (Date.now() - Date.parse(fecha) > QUIETA_S * 1000) quietas.push(nombre);
    } catch {
      // Sin fecha: la rama se trata como activa.
    }
  }
  console.log(`ramas en origin: ${ramas.length}; abiertas: ${new Set(vivas).size}`);
  return { vivas, existentes, quietas };
}

/**
 * C-STRIPE-AVISOS-PODA (1 dic 2026): borra los avisos de vistas previas cerradas o ya fusionadas y
 * avisa (en el registro de GitHub y en su resumen) si quedan menos de 3 lugares de los 16 de Stripe.
 */
async function podarAvisos(sk, propio = null, { ensayo = false, ramas = null } = {}) {
  const { data } = await stripe(sk, 'GET', '/webhook_endpoints?limit=100');
  const { vivas, existentes, quietas } = ramas ?? vistasDeRamas();
  const plan = planPodaAvisos(data, { vivas, existentes, quietas, propio });
  // Antes de borrar, la lista de lo que se borra (y nada que no sea de una vista previa).
  for (const id of plan.borrar)
    console.log(
      `${ensayo ? 'se borraría' : 'se borra'}: ${id} ${data.find((a) => a.id === id)?.url ?? ''}`,
    );
  if (ensayo) {
    console.log(
      `ensayo: ${plan.borrar.length} por borrar; quedarían ${plan.libres} lugares libres`,
    );
    return plan;
  }
  for (const id of plan.borrar) await borrarAviso(sk, id);
  console.log(
    `avisos de Stripe de prueba: ${plan.borrar.length} borrados de vistas previas cerradas; quedan ${plan.libres} lugares libres`,
  );
  if (plan.alarma) {
    const texto = `Stripe de prueba: quedan ${plan.libres} lugares de avisos (tope 16). Cierra vistas previas viejas (vista-previa-cerrar) antes de que frene.`;
    console.log(`::warning title=Avisos de Stripe de prueba::${texto}`);
    if (process.env.GITHUB_STEP_SUMMARY)
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `> ⚠️ ${texto}\n`);
  }
  return plan;
}

/**
 * El aviso (webhook) de Stripe de prueba de la vista previa: el que acredita recargas y cobros.
 * Stripe entrega su secreto solo al crearlo, así que en cada publicación se rehace (uno por rama).
 */
async function avisoStripe(sk, nombre) {
  await borrarAvisosStripe(sk, nombre);
  const cuerpo = [
    ['url', urlAvisoStripe(nombre)],
    ['description', `Divoox vista previa ${nombre}`],
    ['metadata[tumbite]', 'vista-previa'],
    ...EVENTOS_STRIPE.map((e) => ['enabled_events[]', e]),
  ];
  const a = await stripe(sk, 'POST', '/webhook_endpoints', cuerpo);
  if (!String(a.secret ?? '').startsWith('whsec_'))
    throw new Error('Stripe no devolvió el secreto del aviso');
  if (a.livemode) throw new Error('PROHIBIDO: el aviso de la vista previa quedó en modo real');
  return a.secret;
}

async function esperarVersion(url) {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${url}/datos/version?v=${Date.now()}`);
      const t = await r.text();
      if (r.ok && (commit === 'local' || t.includes(commit))) return t;
      if (r.status === 503) throw new Error(`la vista previa se bloqueó a sí misma: ${t}`);
    } catch (e) {
      if (String(e.message).includes('bloqueó')) throw e;
    }
    await new Promise((s) => setTimeout(s, 3000));
  }
  throw new Error(`${url} no sirvió la versión ${commit} en dos minutos`);
}

/**
 * Crea (si falta) una base de vista previa, le aplica el esquema (como la plataforma: solo crea lo que
 * falta), le escribe la marca que exige el candado del servidor y los ajustes de pruebas que falten.
 */
function prepararBase(nombre) {
  validarBaseVistaPrevia({ nombre });
  let base = bases().find((b) => b.name === nombre);
  if (base && reiniciar) {
    validarBaseVistaPrevia({ nombre, id: base.uuid });
    wrangler(['d1', 'delete', nombre, '--skip-confirmation'], { silencio: true });
    base = undefined;
  }
  const nueva = !base;
  if (nueva) {
    wrangler(['d1', 'create', nombre], { silencio: true });
    base = bases().find((b) => b.name === nombre);
    if (!base) throw new Error(`No apareció la base ${nombre} después de crearla`);
  }
  validarBaseVistaPrevia({ nombre, id: base.uuid });
  wrangler(['d1', 'execute', nombre, '--remote', '--yes', '--file', join(paquete, 'schema.sql')], {
    silencio: true,
  });
  sql(
    nombre,
    `INSERT INTO config (clave, valor) VALUES ('vista_previa_base', '${nombre}') ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
  );
  const semilla = JSON.parse(
    readFileSync(new URL('./semilla-config.json', import.meta.url), 'utf8'),
  );
  sql(nombre, sqlSemillaConfig(semilla));
  return { base, nueva };
}

async function abrir() {
  if (!existsSync(join(paquete, '_worker.js')))
    throw new Error(
      `Falta el paquete ${paquete} (arma primero: bash scripts/empaquetar.sh pruebas)`,
    );
  const nombre = nombreVistaPrevia(rama);
  const url = urlVistaPrevia(nombre);
  const t0 = Date.now();
  comprobarCuenta();
  validarBaseVistaPrevia({ nombre });

  // 1) y 2) La base aparte (una sola vez por rama; --reiniciar la rehace vacía), su esquema y su marca.
  const { base, nueva } = prepararBase(nombre);
  // C-BASE-POR-PAIS: con VISTA_PREVIA_CELDAS=si (las 26) o una lista («VE-MER,VE-CAR»), también la base de cada celda.
  const celdas = Object.fromEntries(
    celdasEncendidas(process.env.VISTA_PREVIA_CELDAS).map((pais) => [
      pais,
      prepararBase(nombreBaseCelda(nombre, pais)).base.uuid,
    ]),
  );

  // 3) El almacén de archivos compartido de las vistas previas (se vacía solo a los 14 días).
  const almacenes = wrangler(['r2', 'bucket', 'list'], { silencio: true });
  // eslint-disable-next-line security/detect-non-literal-regexp -- ALMACEN es una constante fija
  if (!new RegExp(`name:\\s+${ALMACEN}\\b`).test(almacenes)) {
    wrangler(['r2', 'bucket', 'create', ALMACEN], { silencio: true });
    wrangler(
      [
        'r2',
        'bucket',
        'lifecycle',
        'add',
        ALMACEN,
        'vaciar-14-dias',
        '--expire-days',
        '14',
        '--force',
      ],
      { silencio: true },
    );
  }

  // 4) El worker con SU base y sin ninguna llave de producción.
  const dir = mkdtempSync(join(tmpdir(), 'vista-previa-'));
  try {
    writeFileSync(
      join(paquete, '.assetsignore'),
      ['_worker.js', 'schema.sql', 'yadominios.json', '.entorno', '.assetsignore'].join('\n'),
    );
    const config = configWorker({
      nombre,
      idBase: base.uuid,
      paquete,
      commit,
      celdas,
      encendidas: process.env.VISTA_PREVIA_ENCENDIDAS,
    });
    writeFileSync(join(dir, 'wrangler.json'), JSON.stringify(config, null, 2));
    const reloj = process.env.RELOJ_SECRETO_VISTA || randomBytes(24).toString('hex');
    const secretos = {
      RELOJ_SECRETO: reloj,
      // C-CASOS-SOPORTE: el token de la puerta de casos y la llave del correo entrante de ESTA vista
      // previa, derivados de su secreto del reloj (el guion probar-casos-soporte.mjs los deriva igual).
      // Ninguna llave de producción: no abren nada fuera de esta vista previa.
      CASOS_SOPORTE_TOKEN: createHash('sha256').update(`casos-soporte:${reloj}`).digest('hex'),
      GERENCIA_CAMILA_SECRETO: createHash('sha256').update(`camila-correo:${reloj}`).digest('hex'),
      // La dirección privada del superadmin sale de esta semilla (C-SUPERADMIN): una propia, al azar.
      ADMIN_SEMILLA: randomBytes(24).toString('hex'),
      // C-BASE-POR-PAIS fase 3: la ruta de la mudanza, solo si quien abre la vista previa la pide.
      ...(process.env.MUDANZA_SECRETO_VISTA
        ? { MUDANZA_SECRETO: process.env.MUDANZA_SECRETO_VISTA }
        : {}),
      ...llavesStripePrueba(),
      // C-META-MEDICION: el píxel y la API de Conversiones de Meta, solo si quien abre la vista previa
      // los pasa (META_PIXEL_ID, META_CAPI_TOKEN, META_TEST_EVENT_CODE). Sin ellos, nada de Meta.
      // C-META-SOLO-PRODUCCION (1 dic 2026): SIEMPRE con código de prueba; sin él, nada de Meta (una
      // vista previa con el píxel suelto mandó cientos de eventos reales de las pruebas automáticas).
      ...(process.env.META_PIXEL_ID && process.env.META_TEST_EVENT_CODE
        ? {
            META_PIXEL_ID: process.env.META_PIXEL_ID,
            META_TEST_EVENT_CODE: process.env.META_TEST_EVENT_CODE,
            ...(process.env.META_CAPI_TOKEN
              ? { META_CAPI_TOKEN: process.env.META_CAPI_TOKEN }
              : {}),
          }
        : {}),
    };
    if (secretos.STRIPE_SECRET_KEY)
      // C-STRIPE-AVISOS-PODA: antes de crear el suyo, se borran los de vistas previas ya cerradas.
      await podarAvisos(secretos.STRIPE_SECRET_KEY, nombre);
    secretos.STRIPE_WEBHOOK_SECRET = await avisoStripe(secretos.STRIPE_SECRET_KEY, nombre);
    writeFileSync(join(dir, 'secretos.json'), JSON.stringify(secretos));
    wrangler(
      [
        'deploy',
        '--config',
        join(dir, 'wrangler.json'),
        '--secrets-file',
        join(dir, 'secretos.json'),
      ],
      {
        silencio: true,
      },
    );
    if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${reloj}`);
    salida('reloj', reloj);
    salida('stripe', secretos.STRIPE_SECRET_KEY ? 'si' : 'no');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  await esperarVersion(url);
  salida('url', url);
  salida('base', nombre);
  salida('base_nueva', nueva ? 'si' : 'no');
  salida('segundos', Math.round((Date.now() - t0) / 1000));
}

/**
 * C-VISTAS-PREVIAS-CERRADAS: los Workers de la cuenta de Divoox (id y última publicación). wrangler no
 * los lista, así que va a la API de Cloudflare: en GitHub con CLOUDFLARE_API_TOKEN; en esta Mac, con
 * la sesión aparte de ~/.tumbite-cloudflare. Si tumbite-reloj no aparece, la sesión está en otra
 * cuenta y no se cierra nada.
 */
async function workersDeLaCuenta() {
  let token = entorno.CLOUDFLARE_API_TOKEN;
  if (!token) {
    const config = [
      join(entorno.HOME, 'Library/Preferences/.wrangler/config/default.toml'),
      join(entorno.HOME, '.wrangler/config/default.toml'),
    ].find((f) => existsSync(f));
    token = config && /^oauth_token\s*=\s*"([^"]+)"/m.exec(readFileSync(config, 'utf8'))?.[1];
  }
  if (!token) throw new Error('Falta CLOUDFLARE_API_TOKEN para listar los Workers de la cuenta');
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${CUENTA}/workers/scripts`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const d = await r.json();
  if (!r.ok || !d.success)
    throw new Error(`Cloudflare: no se pudieron listar los Workers (${r.status})`);
  if (!d.result.some((w) => w.id === WORKER_CONOCIDO))
    throw new Error(
      `PARADA: el worker ${WORKER_CONOCIDO} no aparece; la sesión no está en la cuenta de Divoox (${CUENTA}). No se cierra nada.`,
    );
  return d.result.map((w) => ({ id: w.id, modified_on: w.modified_on }));
}

/**
 * Cierra UNA vista previa: su aviso de Stripe de prueba, su Worker y sus bases (la suya y la de cada
 * celda). `listaBases` evita volver a pedir la lista de bases por cada una cuando se cierran muchas.
 */
async function cerrarVista(nombre, { sk = null, listaBases = null } = {}) {
  if (!nombre.startsWith(PREFIJO)) throw new Error(`«${nombre}» no es una vista previa`);
  if (sk) {
    await borrarAvisosStripe(sk, nombre);
    console.log(`aviso de Stripe de prueba de ${nombre} borrado`);
  }
  validarBaseVistaPrevia({ nombre });
  try {
    wrangler(['delete', '--name', nombre, '--force'], { silencio: true });
    console.log(`worker ${nombre} borrado`);
  } catch (e) {
    // C-VISTAS-PREVIAS-CERRADAS: wrangler puede salir con error aunque haya borrado (o porque ya no
    // existía). No se da por bueno a ciegas: la poda vuelve a listar los Workers y avisa del que siga.
    const motivo =
      String(e.stderr ?? e.message ?? '')
        .split('\n')
        .find((l) => l.trim()) ?? '';
    console.log(`worker ${nombre}: wrangler respondió con error (${motivo.trim()})`);
  }
  // C-BASE-POR-PAIS: también la base de cada celda de la rama («<nombre>-us», «<nombre>-vemer»…).
  const todas = listaBases ?? bases();
  for (const n of [
    nombre,
    ...[...CELDAS_VISTA_PREVIA.keys()].map((c) => nombreBaseCelda(nombre, c)),
  ]) {
    const base = todas.find((b) => b.name === n);
    if (base) {
      validarBaseVistaPrevia({ nombre: n, id: base.uuid });
      wrangler(['d1', 'delete', n, '--skip-confirmation'], { silencio: true });
      console.log(`base ${n} borrada`);
    } else console.log(`base ${n}: no existía`);
  }
}

async function cerrar() {
  const { STRIPE_SECRET_KEY: sk } = llavesStripePrueba();
  comprobarCuenta();
  await cerrarVista(nombreVistaPrevia(rama), { sk });
}

/**
 * C-VISTAS-PREVIAS-CERRADAS (22 dic 2026): cierra los Workers y las bases de las vistas previas cuya
 * rama ya no existe o ya está entera en main (los trenes fusionan sin borrar la rama, así que el cierre
 * por rama borrada nunca llegaba). Con menos de MARGEN_WORKERS lugares libres, el trabajo queda en rojo.
 */
async function podarVistas(sk, { ensayo = false, ramas = null } = {}) {
  const workers = await workersDeLaCuenta();
  const { vivas, existentes } = ramas ?? vistasDeRamas();
  const plan = planCierreVistas(workers, { vivas, existentes });
  for (const n of plan.cerrar) console.log(`${ensayo ? 'se cerraría' : 'se cierra'}: ${n}`);
  if (ensayo) {
    console.log(
      `ensayo: ${plan.cerrar.length} por cerrar (${plan.pendientes} para la vuelta siguiente); quedarían ${plan.libres} Workers libres de ${TOPE_WORKERS}`,
    );
    return plan;
  }
  comprobarCuenta();
  const listaBases = plan.cerrar.length ? bases() : [];
  let fallos = 0;
  for (const n of plan.cerrar) {
    try {
      await cerrarVista(n, { sk, listaBases });
    } catch (e) {
      fallos++;
      console.log(`::error::no se pudo cerrar ${n}: ${e.message}`);
    }
  }
  // C-VISTAS-PREVIAS-CERRADAS: se comprueba en la cuenta, no en lo que dijo wrangler.
  const quedan = new Set((await workersDeLaCuenta()).map((w) => w.id));
  for (const n of plan.cerrar.filter((x) => quedan.has(x))) {
    fallos++;
    console.log(`::error::${n} sigue en la cuenta después de cerrarla`);
  }
  console.log(
    `vistas previas: ${plan.cerrar.length - fallos} cerradas, ${fallos} con error, ${plan.pendientes} para la vuelta siguiente; quedan ${TOPE_WORKERS - quedan.size} Workers libres de ${TOPE_WORKERS}`,
  );
  if (plan.alarma) {
    const texto = `Cloudflare: quedan ${plan.libres} lugares de Workers (tope ${TOPE_WORKERS}). Las vistas previas nuevas pueden dejar de abrir.`;
    console.log(`::warning title=Workers de Cloudflare::${texto}`);
    if (process.env.GITHUB_STEP_SUMMARY)
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `> ⚠️ ${texto}\n`);
  }
  return { ...plan, fallos };
}

function listar() {
  for (const b of bases().filter((x) => x.name.startsWith(PREFIJO)))
    console.log(`${b.name}  ${urlVistaPrevia(b.name)}  creada ${b.created_at}`);
}

try {
  if (orden === 'abrir' && rama) await abrir();
  else if (orden === 'cerrar' && rama) await cerrar();
  else if (orden === 'listar') listar();
  else if (orden === 'podar') {
    // C-STRIPE-AVISOS-PODA: la poda diaria; con menos de 3 lugares libres, el trabajo queda en rojo.
    const { STRIPE_SECRET_KEY: sk } = llavesStripePrueba();
    if (!sk) throw new Error('Faltan las llaves de Stripe de prueba (STRIPE_SECRET_KEY_PRUEBA)');
    const ensayo = process.argv.includes('--ensayo');
    const ramas = vistasDeRamas();
    const avisos = await podarAvisos(sk, null, { ensayo, ramas });
    // C-VISTAS-PREVIAS-CERRADAS: en la misma vuelta, los Workers y las bases de las ramas cerradas.
    const vistas = await podarVistas(sk, { ensayo, ramas });
    if (!ensayo && (avisos.alarma || vistas.alarma || vistas.fallos)) process.exitCode = 1;
  } else {
    console.error('Uso: vista-previa.mjs abrir|cerrar <rama> | listar | podar');
    process.exit(2);
  }
} catch (e) {
  console.error(`::error::${e.message}`);
  process.exit(1);
}
