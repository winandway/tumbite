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
//   RELOJ_SECRETO=… node scripts/escala/carga-arranque.mjs fondo <url> <conectados> <minutos> [viejos=0.1] > salida.json
//   (C-ESCUDO-BASE, plan V4: conductores conectados durante el tiempo pedido, con lo que pide cada versión
//   de fondo, más las aperturas: todos abren en el primer minuto con la memoria fría y cada uno vuelve a
//   abrir cada 10 a 20 minutos. «viejos» es la parte de teléfonos con la versión sin pregunta corta.)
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
/** C-ESCUDO-BASE: lo secundario del arranque (RUTAS_ARRANQUE_DESPUES en packages/compartido/src/precarga.ts). */
const DESPUES = new Set([
  '/datos/cuentas/yo/regalo',
  '/datos/repartidor/clientes',
  '/datos/repartidor/llamados',
  '/datos/repartidor/accesibilidad',
  '/datos/conductor/mediciones',
  '/datos/v1/flex/conductor/invitaciones',
  '/datos/repartidor/destino',
  '/datos/repartidor/regreso',
  '/datos/cuentas/grupo-zona',
  '/datos/cuentas/lugar',
  '/datos/repartidor/mi-gerente',
  '/datos/conductor/fundador',
  '/datos/repartidor/flota',
  '/datos/anuncios-internos',
]);
/** C-OLA-EN-FRIO: la campana y los cobros en mano (RUTAS_ARRANQUE_PRONTO en precarga.ts). */
const PRONTO = new Set(['/datos/repartidor/avisos', '/datos/repartidor/ganancias']);
/**
 * C-OLA-EN-FRIO: cómo abre la Driver nueva en producción (ESCALONAR_LARGO): lo pronto de 3 a 10 s y lo de
 * después de 20 a 90 s. ESCALON=corto repite la Driver de hoy (0.1.125): la campana con lo esencial y lo
 * de después de 2 a 5 s.
 */
const ESCALON =
  process.env.ESCALON === 'corto'
    ? { corto: true, pronto: [0, 0], despues: [2000, 5000] }
    : { corto: false, pronto: [3000, 10000], despues: [20000, 90000] };
const alAzar = ([a, b]) => a + Math.random() * (b - a);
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
    // C-ESCUDO-BASE: lo que el servidor mandó a esperar sin tocar la base (no es una saturación).
    escudo: 0,
    otros5xx: 0,
    agotadas: 0,
    adentro: { rutas: 0, ocupada: 0, otros5xx: 0 },
    ms: [],
    aperturas: [],
    errores: new Map(),
    pausas: new Map(),
    seguidas: new Map(),
    rutaEspera: new Map(),
    esperoSinPreguntar: 0,
    finales: { bien: 0, mal: 0 },
    // Cada dato que una pantalla necesita al abrir: si al final lo vio o vio un error.
    pantallas: { bien: 0, mal: 0 },
    // C-ESCUDO-BASE: cuánto tarda lo esencial del arranque (la pantalla de inicio con su saldo y su viaje).
    esenciales: [],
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
        // La versión vieja se presenta como la Android de antes de la pregunta corta (0.1.115).
        'x-tumbite-app': m.modo === 'nuevo' ? APP : 'repartidor/0.1.115 android',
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
      if (/"escudo":true/.test(texto)) m.escudo++;
      else if (/overloaded|base_ocupada/i.test(texto)) m.ocupada++;
      else {
        m.otros5xx++;
        const k = `${r.status} ${ruta.split('?')[0]}: ${texto.slice(0, 90)}`;
        m.errores.set(k, (m.errores.get(k) ?? 0) + 1);
      }
    }
    return { estado: r.status, texto, retryAfter: Number(r.headers.get('retry-after')) || 0 };
  } catch (e) {
    m.agotadas++;
    const k = `cliente: ${String(e?.name ?? e)}`;
    m.errores.set(k, (m.errores.get(k) ?? 0) + 1);
    return { estado: 0, texto: '' };
  }
}

const esOcupada = (r) => r.estado === 503 && /overloaded|base_ocupada/i.test(r.texto);
/** Driver de antes del 18 dic: 1 a 4 s al azar. */
const esperaOcupada = () => 1000 + Math.floor(Math.random() * 3000);
/** C-ESCUDO-BASE (api.ts): escalones de 2, 4, 8 y 16 s, al azar entre la mitad y el escalón. */
const ESCALONES = [2000, 4000, 8000, 16000];
const esperaEscalon = (vez) => {
  const e = ESCALONES[Math.min(Math.max(vez, 1), ESCALONES.length) - 1];
  return e / 2 + Math.floor((Math.random() * e) / 2);
};

/**
 * Como la app: una lectura con la base ocupada se repite UNA vez, a los 1–4 s al azar (C-BASE-OCUPADA).
 * El Driver nuevo, además, calla al teléfono entero durante esa pausa (api.ts, C-BASE-CARGA).
 * `m.finales` cuenta lo que la persona termina viendo: bien, o error después del reintento.
 */
async function pedir(m, i, metodo, ruta, cuerpo, esPantalla = true) {
  const nuevo = m.modo === 'nuevo';
  const sola = ruta.split('?')[0];
  /** Como api.ts: escalones de 2, 4, 8 y 16 s; el Retry-After manda (más de 8 s: solo esa ruta). */
  const pausar = (r) => {
    const n = (m.seguidas.get(i) ?? 0) + 1;
    m.seguidas.set(i, n);
    const pide = (r.retryAfter ?? 0) * 1000;
    if (pide > 8000) m.rutaEspera.set(`${i} ${sola}`, Date.now() + pide);
    const espera = Math.min(16_000, Math.max(esperaEscalon(n), Math.min(pide, 8000)));
    m.pausas.set(i, Math.max(m.pausas.get(i) ?? 0, Date.now() + espera));
  };
  const anotar = (r) => {
    if (!nuevo) return;
    if (esOcupada(r)) pausar(r);
    else if (r.estado >= 200 && r.estado < 300) m.seguidas.set(i, 0);
  };
  if (nuevo && metodo === 'GET') {
    const hasta = m.rutaEspera.get(`${i} ${sola}`) ?? 0;
    if (hasta > Date.now()) {
      // La tarjeta se queda con lo que tenía: el teléfono no pregunta hasta que el servidor dijo.
      m.finales.mal++;
      if (esPantalla) m.pantallas.mal++;
      m.esperoSinPreguntar++;
      return { estado: 503, texto: '{"codigo":"base_ocupada","escudo":true}' };
    }
    const pausa = m.pausas.get(i) ?? 0;
    if (pausa > Date.now()) await esperar(pausa - Date.now() + Math.random() * 1000);
  }
  let r = await enviar(m, i, metodo, ruta, cuerpo);
  anotar(r);
  const esArranque = sola.endsWith('/arranque');
  if (esOcupada(r) && metodo === 'GET' && (!nuevo || (!esArranque && (r.retryAfter ?? 0) <= 8))) {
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
async function abrirNuevo(m, i, alEsencial = () => {}) {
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
  // Como api.ts (C-ESCUDO-BASE, C-OLA-EN-FRIO): lo esencial ya; la campana unos segundos después; lo
  // secundario en otro arranque más tarde.
  const camino = (r) => r.split('?')[0];
  const esPronto = (r) => !ESCALON.corto && PRONTO.has(camino(r));
  const ahora = EN_ARRANQUE.filter((r) => !DESPUES.has(camino(r)) && !esPronto(r));
  const pronto = EN_ARRANQUE.filter(esPronto);
  const despues = EN_ARRANQUE.filter((r) => DESPUES.has(camino(r)));
  /** Hasta cuatro intentos del arranque, con los escalones de 2, 4 y 8 s entre uno y otro. */
  const rondas = async (lista, primero) => {
    let { buenas, ocupadas, fallidas } = leer(await primero, lista);
    for (const r of buenas) vistas.add(r);
    for (let ronda = 1; ronda < 4 && ocupadas.length; ronda++) {
      m.pausas.set(i, Math.max(m.pausas.get(i) ?? 0, Date.now() + esperaEscalon(ronda)));
      const leido = leer(await arranque(ocupadas), ocupadas);
      for (const r of leido.buenas) vistas.add(r);
      ocupadas = leido.ocupadas;
      fallidas = [...fallidas, ...leido.fallidas];
    }
    return { ocupadas, fallidas };
  };
  const t0 = performance.now();
  const [esencial] = await Promise.all([
    rondas(ahora, arranque(ahora)),
    ...PUERTA.map((r) => pedir(m, i, 'GET', r)),
  ]);
  m.esenciales.push(performance.now() - t0);
  alEsencial();
  const luego = async (lista, cuando) => {
    if (!lista.length) return { ocupadas: [], fallidas: [] };
    await esperar(alAzar(cuando));
    return rondas(lista, arranque(lista));
  };
  const tarde = await Promise.all([luego(pronto, ESCALON.pronto), luego(despues, ESCALON.despues)]);
  const ocupadas = [esencial, ...tarde].flatMap((x) => x.ocupadas);
  const fallidas = [esencial, ...tarde].flatMap((x) => x.fallidas);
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
    escudoEspera: m.escudo,
    esperoSinPreguntar: m.esperoSinPreguntar,
    otros5xx: m.otros5xx,
    agotadas: m.agotadas,
    rutasDeAdentro: m.adentro,
    loQueVeLaPersona: m.finales,
    datosEnPantalla: m.pantallas,
    latenciaMs: { p50: pct(ms, 50), p95: pct(ms, 95), p99: pct(ms, 99) },
    aperturaMs: { p50: pct(ap, 50), p95: pct(ap, 95), max: pct(ap, 100) },
    esencialMs: (() => {
      const e = m.esenciales.sort((x, y) => x - y);
      return { p50: pct(e, 50), p95: pct(e, 95), max: pct(e, 100) };
    })(),
    errores: Object.fromEntries(m.errores),
  };
}

/**
 * C-ESCUDO-BASE (plan V4): lo que un conductor conectado pide DE FONDO.
 *  - Versión nueva (con pregunta corta, desde el 16 dic): la pregunta cada `cadaMs` (la dice el
 *    servidor); lo vivo (estado, ofertas, viaje, ofertas de operaciones y rutas de Flex) cada
 *    `completoCadaMs`; billetera y servicios cada 5 min; la demanda cada minuto; la ubicación cada 2 min
 *    (el latido) y cada 30 s si se mueve (un tercio de los conductores).
 *  - Versión vieja (sin pregunta corta): todo lo vivo, la billetera y los servicios cada 5 s.
 */
const VIVO = [
  '/datos/repartidor/estado',
  '/datos/repartidor/ofertas',
  '/datos/conductor/operaciones/actual',
  '/datos/conductor/operaciones/ofertas',
  '/datos/v1/flex/conductor/rutas',
];
const CADA5MIN = ['/datos/billetera', '/datos/conductor/panel-servicios'];
async function conductorDeFondo(m, i, hastaMs, viejo) {
  const reloj = { pregunta: 0, vivo: 0, cinco: 0, demanda: 0, ubicacion: 0, abrir: 0 };
  let cadaMs = 5000;
  let completoMs = 60_000;
  const seMueve = i % 3 === 0;
  // Todos abren en el primer minuto (memoria fría); después cada uno vuelve a abrir cada 10 a 20 min.
  reloj.abrir = Date.now() + Math.random() * 60_000;
  let abrio = false;
  while (Date.now() < hastaMs) {
    const t = Date.now();
    const tareas = [];
    if (t >= reloj.abrir) {
      reloj.abrir = t + 600_000 + Math.random() * 600_000;
      const a = performance.now();
      // La Driver nueva sigue con lo de todos los días en cuanto llega lo esencial: lo de después le
      // llega mientras tanto (de 20 a 90 s), como en el teléfono.
      if (viejo) await abrirViejo(m, i);
      else
        await new Promise((listo) => {
          void abrirNuevo(m, i, listo)
            .catch(() => {})
            .finally(listo);
        });
      m.aperturas.push(performance.now() - a);
      abrio = true;
      reloj.vivo = reloj.cinco = Date.now() + (viejo ? 5000 : completoMs);
      continue;
    }
    if (!abrio) {
      await esperar(Math.min(1000, reloj.abrir - t));
      continue;
    }
    if (viejo) {
      if (t >= reloj.vivo) {
        reloj.vivo = t + 5000;
        for (const r of [...VIVO, ...CADA5MIN])
          tareas.push(pedir(m, i, 'GET', r, undefined, false));
      }
    } else {
      if (t >= reloj.pregunta) {
        reloj.pregunta = t + cadaMs;
        tareas.push(
          pedir(m, i, 'GET', '/datos/pregunta-corta?app=driver', undefined, false).then((r) => {
            try {
              const d = JSON.parse(r.texto);
              if (Number(d.cadaMs) > 0) cadaMs = Number(d.cadaMs);
              if (Number(d.completoCadaMs) > 0) completoMs = Number(d.completoCadaMs);
            } catch {
              /* sin respuesta: el reloj de siempre */
            }
          }),
        );
      }
      if (t >= reloj.vivo) {
        reloj.vivo = t + completoMs;
        for (const r of VIVO) tareas.push(pedir(m, i, 'GET', r, undefined, false));
      }
      if (t >= reloj.cinco) {
        reloj.cinco = t + 300_000;
        for (const r of CADA5MIN) tareas.push(pedir(m, i, 'GET', r, undefined, false));
      }
    }
    if (t >= reloj.demanda) {
      reloj.demanda = t + 60_000;
      tareas.push(pedir(m, i, 'GET', '/datos/repartidor/demanda', undefined, false));
    }
    if (t >= reloj.ubicacion) {
      reloj.ubicacion = t + (seMueve ? 30_000 : 120_000);
      tareas.push(
        pedir(
          m,
          i,
          'POST',
          '/datos/repartidor/ubicacion',
          {
            lat: 8.6 + (i % 50) / 1000 + Math.random() / 1000,
            lng: -71.65 - (i % 40) / 1000,
            precision: 10,
          },
          undefined,
          false,
        ),
      );
    }
    await Promise.all(tareas);
    await esperar(250);
  }
}

async function fondo(conectados, minutos, parteVieja) {
  const viejos = Math.round(conectados * parteVieja);
  const hasta = Date.now() + minutos * 60_000;
  const t0 = performance.now();
  const desde = new Date().toISOString();
  const nuevo = contador();
  nuevo.modo = 'nuevo';
  const viejo = contador();
  viejo.modo = 'viejo';
  // Un informe por minuto (en la salida de errores), para ver si en algún momento la base se satura.
  const informe = setInterval(() => {
    const min = ((performance.now() - t0) / 60_000).toFixed(0);
    console.error(
      `min ${min}: nuevo ${nuevo.peticiones} pet · sat ${nuevo.ocupada}+${nuevo.adentro.ocupada} · escudo ${nuevo.escudo} · 5xx ${nuevo.otros5xx} · agot ${nuevo.agotadas} | viejo ${viejo.peticiones} pet · sat ${viejo.ocupada} · 5xx ${viejo.otros5xx}`,
    );
  }, 60_000);
  await Promise.all(
    Array.from({ length: conectados }, (_, k) =>
      conductorDeFondo(k < viejos ? viejo : nuevo, k + 1, hasta, k < viejos),
    ),
  );
  clearInterval(informe);
  const resumen = (m) => {
    const ms = m.ms.sort((x, y) => x - y);
    const ap = m.aperturas.sort((x, y) => x - y);
    const es = m.esenciales.sort((x, y) => x - y);
    const total = m.peticiones || 1;
    return {
      peticiones: m.peticiones,
      porSegundo: +(m.peticiones / ((performance.now() - t0) / 1000)).toFixed(1),
      estados: Object.fromEntries(m.estados),
      saturaciones: m.ocupada + m.adentro.ocupada,
      escudoEspera: m.escudo,
      esperoSinPreguntar: m.esperoSinPreguntar,
      otros5xx: m.otros5xx + m.adentro.otros5xx,
      agotadas: m.agotadas,
      errorPorCiento: +((100 * (m.ocupada + m.otros5xx + m.agotadas)) / total).toFixed(3),
      latenciaMs: { p50: pct(ms, 50), p95: pct(ms, 95), p99: pct(ms, 99) },
      aperturas: m.aperturas.length,
      aperturaMs: { p50: pct(ap, 50), p95: pct(ap, 95), max: pct(ap, 100) },
      esencialMs: { p50: pct(es, 50), p95: pct(es, 95), max: pct(es, 100) },
      datosEnPantalla: m.pantallas,
      errores: Object.fromEntries(m.errores),
    };
  };
  return {
    modo: 'fondo',
    conectados,
    viejos,
    minutos,
    desde,
    nuevo: resumen(nuevo),
    viejo: resumen(viejo),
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
} else if (orden === 'fondo') {
  const r = await fondo(Number(a3 ?? 300), Number(a4 ?? 60), Number(a5 ?? 0.1));
  console.log(JSON.stringify(r, null, 2));
} else {
  console.error(
    'Uso: sembrar <url> <cuantos> | correr <url> <viejo|nuevo> 300,1000 | fondo <url> <conectados> <minutos> [viejos]',
  );
  process.exit(2);
}
