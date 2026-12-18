#!/usr/bin/env node
// C-BASE-CARGA (18 dic 2026, orden de Richard: «tres días con las bases de datos cayéndose cada rato»)
// — todos los países · prueba de carga. Ficha: docs/investigaciones-rea/2026-12-18-base-raiz-carga.md
//
// Simula N teléfonos de Driver que ABREN la app en el mismo segundo (lo que pasa cuando un aviso o una
// prueba de timbre despierta a muchos a la vez) y cuenta lo que contesta la base:
//   «viejo»: lo que pedía Driver al abrir, ruta por ruta (unas 39 peticiones, en tres tandas);
//   «nuevo»: la llamada de arranque (/datos/conductor/arranque) más lo que no entra en ella.
// Cada resultado dice peticiones, rechazos de la base («overloaded» o «base_ocupada»), otros 5xx, 429,
// tiempos agotados y latencias (por petición y por apertura entera).
//
// SOLO contra una vista previa propia (divoox-preview-*.windoce1.workers.dev) con su base marcada.
// Se niega con cualquier otro host, y con una base que no tenga la marca de ESA vista previa.
//
//   RELOJ_SECRETO=… node scripts/escala/carga-arranque.mjs sembrar <url> <cuantos>
//   RELOJ_SECRETO=… node scripts/escala/carga-arranque.mjs correr  <url> <viejo|nuevo> 300,1000 [ventana=1] > salida.json
//   (ventana: en cuántos segundos abren; 1 = el mismo segundo, 60 = repartidos en un minuto)
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const HOST_PROPIO = /^(divoox-preview-[a-z0-9-]+)\.windoce1\.workers\.dev$/;
const [orden, url, a3, a4, a5] = process.argv.slice(2);
const SECRETO = process.env.RELOJ_SECRETO ?? '';
const ZONA = 'VE-MER-ELVIGIA';
const APP = 'repartidor/99.0.0';

const esperada = HOST_PROPIO.exec(url ? new URL(url).host : '')?.[1];
if (!esperada || SECRETO.length < 24) {
  console.error(
    'Solo contra una vista previa propia (divoox-preview-*.windoce1.workers.dev) y con RELOJ_SECRETO.',
  );
  process.exit(2);
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const huella = (t) => createHash('sha256').update(t).digest('hex');
const token = (i) => `carga-arranque-${String(i).padStart(6, '0')}`;
const pct = (xs, p) =>
  xs.length ? Math.round(xs[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))]) : 0;

async function sql(q) {
  const r = await fetch(`${url}/datos/interno/diagnostico/sql`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-reloj-secreto': SECRETO,
      'x-carga-sondeo': SECRETO,
    },
    body: JSON.stringify({ sql: q }),
  });
  if (!r.ok) throw new Error(`sql ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return (await r.json()).results;
}

/** La segunda llave: la base que contesta lleva la marca de ESTA vista previa (C-VISTA-PREVIA-RAMA). */
async function comprobarBase() {
  const [marca] = await sql("SELECT valor FROM config WHERE clave = 'vista_previa_base'");
  const valor = String(marca?.valor ?? '').replace(/^"|"$/g, '');
  if (valor !== esperada) {
    console.error(`La base no es la de esta vista previa (dice «${valor || 'sin marca'}»).`);
    process.exit(2);
  }
}

async function sembrar(cuantos) {
  const LOTE = 500;
  for (let desde = 0; desde < cuantos; desde += LOTE) {
    const hasta = Math.min(cuantos, desde + LOTE);
    const serie = `WITH RECURSIVE n(i) AS (SELECT ${desde + 1} UNION ALL SELECT i + 1 FROM n WHERE i < ${hasta})`;
    await sql(`${serie} INSERT OR IGNORE INTO usuarios (id, correo, nombre, rol, clave_hash, creado_en)
      SELECT 'carga-arr-' || i, 'carga-arr' || i || '@carga.invalid', 'Carga ' || i, 'repartidor', 'x',
             datetime('now') FROM n`);
    const filas = [];
    for (let i = desde + 1; i <= hasta; i++)
      filas.push(
        `('${huella(token(i))}', 'carga-arr-${i}', datetime('now', '+2 days'), 'repartidor')`,
      );
    for (let k = 0; k < filas.length; k += 25)
      await sql(
        `INSERT OR IGNORE INTO sesiones (id, usuario_id, expira_en, papel) VALUES ${filas.slice(k, k + 25).join(',')}`,
      );
    await sql(`${serie} INSERT OR IGNORE INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id)
      SELECT 'carga-arr-' || i, 1, 8.60 + (i % 50) / 1000.0, -71.65 - (i % 40) / 1000.0, datetime('now'),
             '${ZONA}' FROM n`);
    console.error(`sembrados ${hasta}/${cuantos}`);
  }
}

// Lo que Driver pide al abrir (medido en el código el 18 dic: Inicio.tsx y lo que se monta con él).
const EN_ARRANQUE = [
  '/datos/repartidor/saldo-prepago',
  '/datos/cuentas/yo/regalo',
  '/datos/billetera',
  '/datos/repartidor/avisos',
  '/datos/conductor/que-te-falta',
  '/datos/conductor/panel-servicios',
  '/datos/repartidor/flota',
  '/datos/repartidor/estado',
  '/datos/conductor/fundador',
  '/datos/repartidor/mi-gerente',
  '/datos/repartidor/clientes',
  '/datos/conductor/verificacion?opcionales=1&aviso=1',
  '/datos/repartidor/llamados',
  '/datos/repartidor/accesibilidad',
  '/datos/conductor/mediciones',
  `/datos/repartidor/ganancias?desde=${new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10)}`,
  '/datos/v1/flex/conductor/invitaciones',
  '/datos/v1/flex/conductor/rutas',
  '/datos/cuentas/perfil',
  '/datos/cuentas/lugar',
  '/datos/cuentas/grupo-zona',
  '/datos/repartidor/destino',
  '/datos/repartidor/regreso',
  '/datos/conductor/operaciones/actual',
  '/datos/cuentas/telefono',
  '/datos/anuncios-internos',
];
/** La puerta del teléfono (antes de la pantalla de inicio). */
const PUERTA = ['/datos/cuentas/yo', '/datos/version-app/repartidor'];
/** Lo que se sigue pidiendo aparte (cambia a cada segundo o escribe). */
const APARTE = [
  ['GET', '/datos/pregunta-corta?app=driver'],
  ['GET', '/datos/repartidor/ofertas'],
  ['GET', '/datos/conductor/operaciones/ofertas'],
  ['GET', '/datos/repartidor/demanda'],
  ['GET', '/datos/banners?lugar=promociones&app=conductor'],
  ['GET', '/datos/cuentas/pais-sugerido'],
  ['POST', '/datos/repartidor/ubicacion', { lat: 8.6, lng: -71.65, precision: 10 }],
];
// Lo que Driver pedía dos veces al abrir (el aviso de bienvenida se montaba otra vez; REA del 18 dic).
const REPETIDAS = [
  '/datos/conductor/fundador',
  '/datos/repartidor/flota',
  '/datos/v1/flex/conductor/invitaciones',
  '/datos/cuentas/perfil',
  '/datos/cuentas/yo/regalo',
];

function contador() {
  return {
    peticiones: 0,
    estados: new Map(),
    ocupada: 0,
    otros5xx: 0,
    agotadas: 0,
    adentro: { rutas: 0, ocupada: 0, otros5xx: 0 },
    ms: [],
    aperturas: [],
    errores: new Map(),
    pausas: new Map(),
    seguidas: new Map(),
    finales: { bien: 0, mal: 0 },
    // Cada dato que una pantalla necesita al abrir: si al final lo vio o vio un error.
    pantallas: { bien: 0, mal: 0 },
    modo: 'viejo',
  };
}

async function enviar(m, i, metodo, ruta, cuerpo) {
  const t0 = performance.now();
  m.peticiones++;
  try {
    const r = await fetch(`${url}${ruta}`, {
      method: metodo,
      headers: {
        authorization: `Bearer ${token(i)}`,
        'x-carga-sondeo': SECRETO,
        'x-tumbite-app': APP,
        'x-cuenta-unica': '1',
        ...(cuerpo ? { 'content-type': 'application/json' } : {}),
      },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
    const texto = await r.text();
    m.ms.push(performance.now() - t0);
    m.estados.set(r.status, (m.estados.get(r.status) ?? 0) + 1);
    if (r.status >= 500) {
      if (/overloaded|base_ocupada/i.test(texto)) m.ocupada++;
      else {
        m.otros5xx++;
        const k = `${r.status} ${ruta.split('?')[0]}: ${texto.slice(0, 90)}`;
        m.errores.set(k, (m.errores.get(k) ?? 0) + 1);
      }
    }
    return { estado: r.status, texto };
  } catch (e) {
    m.agotadas++;
    const k = `cliente: ${String(e?.name ?? e)}`;
    m.errores.set(k, (m.errores.get(k) ?? 0) + 1);
    return { estado: 0, texto: '' };
  }
}

const esOcupada = (r) => r.estado === 503 && /overloaded|base_ocupada/i.test(r.texto);
const esperaOcupada = () => 1000 + Math.floor(Math.random() * 3000);

/**
 * Como la app: una lectura con la base ocupada se repite UNA vez, a los 1–4 s al azar (C-BASE-OCUPADA).
 * El Driver nuevo, además, calla al teléfono entero durante esa pausa (api.ts, C-BASE-CARGA).
 * `m.finales` cuenta lo que la persona termina viendo: bien, o error después del reintento.
 */
async function pedir(m, i, metodo, ruta, cuerpo, esPantalla = true) {
  const nuevo = m.modo === 'nuevo';
  /** Como api.ts: cada «ocupada» seguida duplica la pausa del teléfono (hasta 30 s). */
  const pausar = () => {
    const n = (m.seguidas.get(i) ?? 0) + 1;
    m.seguidas.set(i, n);
    const espera = Math.min(30_000, esperaOcupada() * 2 ** (n - 1));
    m.pausas.set(i, Math.max(m.pausas.get(i) ?? 0, Date.now() + espera));
  };
  const anotar = (r) => {
    if (!nuevo) return;
    if (esOcupada(r)) pausar();
    else if (r.estado >= 200 && r.estado < 300) m.seguidas.set(i, 0);
  };
  const pausa = m.pausas.get(i) ?? 0;
  if (nuevo && metodo === 'GET' && pausa > Date.now())
    await esperar(pausa - Date.now() + Math.random() * 1000);
  let r = await enviar(m, i, metodo, ruta, cuerpo);
  anotar(r);
  if (esOcupada(r) && metodo === 'GET') {
    await esperar(nuevo ? Math.max(1000, (m.pausas.get(i) ?? 0) - Date.now()) : esperaOcupada());
    r = await enviar(m, i, metodo, ruta, cuerpo);
    anotar(r);
  }
  const bien = r.estado >= 200 && r.estado < 400;
  m.finales[bien ? 'bien' : 'mal']++;
  if (esPantalla) m.pantallas[bien ? 'bien' : 'mal']++;
  return r;
}

/** Driver de antes: la puerta, y después todo suelto en tres tandas (como se montaba la pantalla). */
async function abrirViejo(m, i) {
  await Promise.all(PUERTA.map((r) => pedir(m, i, 'GET', r)));
  const todas = [
    ...EN_ARRANQUE.map((r) => ['GET', r]),
    ...APARTE,
    ...REPETIDAS.map((r) => ['GET', r]),
  ];
  const tanda = Math.ceil(todas.length / 3);
  for (let k = 0; k < todas.length; k += tanda)
    await Promise.all(todas.slice(k, k + tanda).map(([mt, r, c]) => pedir(m, i, mt, r, c)));
}

/** Driver de ahora: la puerta junto con la llamada de arranque, y después lo que va aparte. */
async function abrirNuevo(m, i) {
  const arranque = (lista) =>
    pedir(
      m,
      i,
      'GET',
      `/datos/conductor/arranque?${lista.map((r) => `r=${encodeURIComponent(r)}`).join('&')}`,
      undefined,
      false,
    );
  /** Lee la respuesta del arranque: qué llegó bien, qué volvió con la base ocupada y qué falló. */
  const leer = (arr, lista) => {
    if (arr.estado !== 200)
      return esOcupada(arr)
        ? { buenas: [], ocupadas: lista, fallidas: [] }
        : { buenas: [], ocupadas: [], fallidas: lista };
    try {
      const buenas = [];
      const ocupadas = [];
      const fallidas = [];
      for (const [ruta, x] of Object.entries(JSON.parse(arr.texto).rutas ?? {})) {
        m.adentro.rutas++;
        const ocupada =
          x.estado === 503 && /base_ocupada|overloaded/i.test(JSON.stringify(x.datos ?? ''));
        if (ocupada) m.adentro.ocupada++;
        else if (x.estado >= 500) m.adentro.otros5xx++;
        if (ocupada) ocupadas.push(ruta);
        else if (x.estado >= 200 && x.estado < 300) buenas.push(ruta);
        else fallidas.push(ruta);
      }
      return { buenas, ocupadas, fallidas };
    } catch {
      m.otros5xx++;
      return { buenas: [], ocupadas: [], fallidas: lista };
    }
  };
  const vistas = new Set();
  const [arr] = await Promise.all([
    arranque(EN_ARRANQUE),
    ...PUERTA.map((r) => pedir(m, i, 'GET', r)),
  ]);
  let { buenas, ocupadas, fallidas } = leer(arr, EN_ARRANQUE);
  for (const r of buenas) vistas.add(r);
  // Como api.ts: lo que la base no alcanzó se repite en UN solo arranque, tras una pausa que se
  // duplica en cada ronda, hasta tres rondas en total.
  for (let ronda = 1; ronda < 3 && ocupadas.length; ronda++) {
    const espera = Math.min(30_000, esperaOcupada() * 2 ** (ronda - 1));
    m.pausas.set(i, Math.max(m.pausas.get(i) ?? 0, Date.now() + espera));
    const leido = leer(await arranque(ocupadas), ocupadas);
    for (const r of leido.buenas) vistas.add(r);
    ocupadas = leido.ocupadas;
    fallidas = [...fallidas, ...leido.fallidas];
  }
  // Como api.ts: si la base sigue ocupada, las pantallas que montan Inicio no salen sueltas: lo que
  // falta va en UN arranque más, al terminar la pausa del teléfono. Las tarjetas que se montan dos
  // veces (REPETIDAS) reciben la misma respuesta. Lo que falló por otra causa se pide suelto.
  const juntas = ocupadas;
  const [, , ultima] = await Promise.all([
    Promise.all(APARTE.map(([mt, r, c]) => pedir(m, i, mt, r, c))),
    Promise.all(fallidas.map((r) => pedir(m, i, 'GET', r))),
    juntas.length
      ? (async () => {
          const pausa = (m.pausas.get(i) ?? 0) - Date.now();
          if (pausa > 0) await esperar(pausa + Math.random() * 1000);
          return leer(await arranque(juntas), juntas);
        })()
      : null,
  ]);
  if (ultima) for (const r of ultima.buenas) vistas.add(r);
  for (const r of EN_ARRANQUE) {
    if (fallidas.includes(r)) continue; // ya contada al pedirla suelta
    m.pantallas[vistas.has(r) ? 'bien' : 'mal']++;
  }
  // La segunda vez de las tarjetas que se montan dos veces.
  for (const r of REPETIDAS) m.pantallas[vistas.has(r) ? 'bien' : 'mal']++;
}

async function escalon(modo, telefonos, ventana = 1) {
  const m = contador();
  m.modo = modo;
  const abrir = modo === 'nuevo' ? abrirNuevo : abrirViejo;
  const desde = new Date().toISOString();
  const t0 = performance.now();
  // Todos dentro de la misma ventana (1 s por omisión: como un aviso que llega a todos a la vez).
  await Promise.all(
    Array.from({ length: telefonos }, async (_, k) => {
      await esperar(Math.random() * ventana * 1000);
      const a = performance.now();
      await abrir(m, k + 1);
      m.aperturas.push(performance.now() - a);
    }),
  );
  const ms = m.ms.sort((x, y) => x - y);
  const ap = m.aperturas.sort((x, y) => x - y);
  return {
    modo,
    telefonos,
    ventanaSegundos: ventana,
    desde,
    segundos: +((performance.now() - t0) / 1000).toFixed(1),
    peticiones: m.peticiones,
    estados: Object.fromEntries(m.estados),
    baseOcupada: m.ocupada,
    otros5xx: m.otros5xx,
    agotadas: m.agotadas,
    rutasDeAdentro: m.adentro,
    loQueVeLaPersona: m.finales,
    datosEnPantalla: m.pantallas,
    latenciaMs: { p50: pct(ms, 50), p95: pct(ms, 95), p99: pct(ms, 99) },
    aperturaMs: { p50: pct(ap, 50), p95: pct(ap, 95), max: pct(ap, 100) },
    errores: Object.fromEntries(m.errores),
  };
}

await comprobarBase();
if (orden === 'sembrar') await sembrar(Number(a3));
else if (orden === 'correr') {
  const modo = a3 === 'nuevo' ? 'nuevo' : 'viejo';
  const salida = [];
  for (const n of String(a4 ?? '300')
    .split(',')
    .map(Number)) {
    const r = await escalon(modo, n, Number(a5 ?? 1));
    console.error(
      `${modo} ${n}: ${r.peticiones} peticiones · base ocupada ${r.baseOcupada}+${r.rutasDeAdentro.ocupada} · otros 5xx ${r.otros5xx}+${r.rutasDeAdentro.otros5xx} · agotadas ${r.agotadas} · pantallas bien ${r.datosEnPantalla.bien} mal ${r.datosEnPantalla.mal} · p95 ${r.latenciaMs.p95} ms · apertura p95 ${r.aperturaMs.p95} ms`,
    );
    salida.push(r);
    await esperar(15_000); // que la ventana de 10 s de la base se vacíe antes del siguiente escalón
  }
  console.log(JSON.stringify(salida, null, 2));
} else {
  console.error('Uso: sembrar <url> <cuantos> | correr <url> <viejo|nuevo> 300,1000');
  process.exit(2);
}
