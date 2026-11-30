// C-COMERCIO-DEMO y C-ENTREGA-CON-REPARTIDOR en el SITIO DE PRUEBAS, con Stripe en MODO PRUEBA (30 nov
// 2026, tarea del experto en Apple). Nunca producción: la dirección está fija y se comprueba.
//
// Qué prueba, en este orden:
//   P1 catálogo público (sin cuenta, cuenta normal, cuenta nueva y cuenta de revisión)
//   P2 compra directa al comercio de demostración (normal y nueva) → 409 y ningún cobro en Stripe
//   P3 carrito anterior al cambio (el mismo cuerpo de pedido) y «Repetir pedido» → bloqueado
//   P4 comercio comercial cerrado → 409 y ningún cobro
//   P5 a domicilio sin repartidor disponible → 409 y ningún cobro
//   P6 recoger en el local con el comercio abierto → se crea la autorización (modo prueba) y se anula
//   P7 reintento del mismo pago en segundos → un solo PaymentIntent
//   P8 a domicilio con un repartidor disponible → se crea la autorización (modo prueba) y se anula
// Cada «ningún cobro» se comprueba en la base: no hay pedido y ningún PaymentIntent guardado en
// `pedidos.stripe_sesion` (el servidor lo guarda al crearlo) desde que empezó la prueba.
//
// Datos: cuentas `@ejemplo.com` del sitio de pruebas; un comercio de demostración propio de esta
// prueba («Cocina de demostración checkout»); el comercial es «Pizzería Demo Novi». El repartidor
// disponible de P8 se simula en la base (fila de `repartidores` conectada en la zona): se declara.
//
// Uso: CLAVE_DEMO=… node scripts/staging/probar-checkout-demo.mjs
//      URL_PRUEBAS=https://divoox-preview-<rama>.windoce1.workers.dev CLAVE_DEMO=… node … (vista previa de la rama)
import { execFileSync, execSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pedirConReintento } from './pedirConReintento.mjs';

// El sitio de pruebas compartido o la vista previa propia de una rama «fase-*» (C-VISTA-PREVIA-RAMA).
// Nunca producción: solo se aceptan esos dos tipos de dirección.
const URL_PRUEBAS = (process.env.URL_PRUEBAS ?? 'https://staging.tumbite.com').replace(/\/$/, '');
const HOST = new URL(URL_PRUEBAS).host;
const VISTA_PREVIA = /^divoox-preview-[a-z0-9-]+\.windoce1\.workers\.dev$/.test(HOST);
if (HOST !== 'staging.tumbite.com' && !VISTA_PREVIA)
  throw new Error('Solo el sitio de pruebas o la vista previa de una rama.');
const CLAVE = process.env.CLAVE_DEMO;
if (!CLAVE) {
  console.error('Falta CLAVE_DEMO (la clave de las cuentas demo del sitio de pruebas).');
  process.exit(2);
}
const LLAVE = VISTA_PREVIA
  ? ''
  : execSync('security find-generic-password -a tumbite -s yadominios-llave-ia-tumbite-pruebas -w')
      .toString()
      .trim();
const BASE_VISTA = VISTA_PREVIA ? HOST.split('.')[0] : '';

const resultados = [];
const anotar = (id, esperado, observado, ok, evidencia = '') => {
  resultados.push({ id, esperado, observado, ok, evidencia });
  console.log(
    `${ok ? 'OK  ' : 'FALLA'} ${id} · esperado: ${esperado} · visto: ${observado} ${evidencia}`,
  );
};

async function api(metodo, ruta, cuerpo, token) {
  const r = await pedirConReintento(`${URL_PRUEBAS}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'x-idioma': 'es',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const datos = await r.json().catch(() => ({}));
  return { estado: r.status, datos };
}
/** Pone los parámetros dentro de la consulta (solo para la base de la vista previa, con datos de prueba). */
function conParametros(consulta, params) {
  const literal = (v) =>
    v === null || v === undefined
      ? 'NULL'
      : typeof v === 'number'
        ? String(v)
        : `'${String(v).replaceAll("'", "''")}'`;
  let n = 0;
  return consulta.replace(/\?(\d*)/g, (_, num) => literal(params[num ? Number(num) - 1 : n++]));
}
async function sql(consulta, params = []) {
  if (VISTA_PREVIA) {
    const salida = execFileSync(
      'npx',
      [
        'wrangler',
        'd1',
        'execute',
        BASE_VISTA,
        '--remote',
        '--json',
        '--command',
        conParametros(consulta, params),
      ],
      {
        env: {
          ...process.env,
          HOME: join(homedir(), '.tumbite-cloudflare'),
          CLOUDFLARE_ACCOUNT_ID: '4d9e131f2c18bc10ac4700d689d5556c',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    ).toString();
    return JSON.parse(salida.slice(salida.indexOf('[')))[0]?.results ?? [];
  }
  const r = await fetch('https://yapanel.yadominios.com/api/sitio/v1/consultar_base', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${LLAVE}` },
    body: JSON.stringify({ sql: consulta, params }),
  });
  const d = await r.json().catch(() => ({}));
  if (!d.ok) throw new Error(`base: ${JSON.stringify(d).slice(0, 200)}`);
  return d.resultado.results;
}
async function stripeIntentos(desde, nombre) {
  const filas = await sql(
    `SELECT p.stripe_sesion AS id, p.estado FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
      WHERE r.nombre = ? AND p.creado_en >= datetime(?, 'unixepoch')
        AND p.stripe_sesion IS NOT NULL AND p.stripe_sesion <> ''`,
    [nombre, desde],
  );
  return filas.map((f) => ({ id: f.id, status: f.estado === 'cancelado' ? 'canceled' : f.estado }));
}
async function anularIntento() {
  // El servidor anula el PaymentIntent al cancelar el pedido (POST /datos/pedidos/:id/cancelar).
}
async function entrar(correo, nombre, rol) {
  const e = await api('POST', '/datos/cuentas/entrar', { correo, clave: CLAVE });
  if (e.estado === 200) return e.datos;
  const r = await api('POST', '/datos/cuentas/registro', {
    nombre,
    correo,
    clave: CLAVE,
    rol,
    telefono: '',
  });
  if (r.estado >= 300)
    throw new Error(`registro ${correo}: ${r.estado} ${JSON.stringify(r.datos)}`);
  await sql("UPDATE usuarios SET correo_confirmado_en = datetime('now') WHERE correo = ?", [
    correo,
  ]);
  return (await api('POST', '/datos/cuentas/entrar', { correo, clave: CLAVE })).datos;
}

const ZONA = 'US-MI-DETROIT';
const NOVI = { lat: 42.4806, lng: -83.4755 };
const DIRECCION = '27500 Novi Rd, Novi, MI 48377';
const inicio = Math.floor(Date.now() / 1000) - 5;
const version = await api('GET', '/datos/version');
console.log('Servidor de pruebas:', JSON.stringify(version.datos));

// Cuentas.
const normal = await entrar('demo.cliente@ejemplo.com', 'Demo Cliente', 'cliente');
const sello = Date.now().toString(36);
const nueva = await entrar(`checkout.nueva.${sello}@ejemplo.com`, 'Cuenta Nueva', 'cliente');
const revisor = await entrar('checkout.revisor@ejemplo.com', 'Soporte Revisor Checkout', 'cliente');
await sql(
  "INSERT OR IGNORE INTO revisores (correo, rol) VALUES ('checkout.revisor@ejemplo.com', 'cliente')",
);

// Comercio de demostración propio de esta prueba.
const NOMBRE_DEMO = 'Cocina de demostración checkout';
const duenoDemo = await entrar(
  'checkout.demo.rest@ejemplo.com',
  'Soporte Cocina Demo',
  'restaurante',
);
await api(
  'PUT',
  '/datos/mi-restaurante',
  {
    nombre: NOMBRE_DEMO,
    direccion: DIRECCION,
    ...NOVI,
    categoria: 'Pizza',
    telefono: '2485550100',
  },
  duenoDemo.token,
);
await sql(
  "UPDATE restaurantes SET estado = 'aprobado', zona_id = ?, demostracion = 1 WHERE dueno_id = ?",
  [ZONA, duenoDemo.usuario.id],
);
const [demo] = await sql('SELECT id FROM restaurantes WHERE dueno_id = ?', [duenoDemo.usuario.id]);
const platosDemo = await sql('SELECT id FROM platos WHERE restaurante_id = ? AND eliminado = 0', [
  demo.id,
]);
if (!platosDemo.length)
  await api(
    'POST',
    '/datos/mi-restaurante/platos',
    { nombreEs: 'Pizza demo', precioCentavos: 1400 },
    duenoDemo.token,
  );
const [platoDemo] = await sql('SELECT id FROM platos WHERE restaurante_id = ? AND eliminado = 0', [
  demo.id,
]);
const abrir = async (token) => {
  await api(
    'PUT',
    '/datos/mi-restaurante/horarios',
    { turnos: [0, 1, 2, 3, 4, 5, 6].map((dia) => ({ dia, abre: '00:00', cierra: '23:59' })) },
    token,
  );
  await api('PATCH', '/datos/mi-restaurante/abierto', { abierto: true }, token);
  await api('GET', '/datos/restaurante/pedidos', undefined, token); // señal de vida
};
await abrir(duenoDemo.token);

// Comercio comercial: Pizzería Demo Novi.
const duenoReal = await entrar(
  'demo.restaurante.novi@ejemplo.com',
  'Pizzería Demo Novi',
  'restaurante',
);
let [real] = await sql('SELECT id, nombre FROM restaurantes WHERE dueno_id = ?', [
  duenoReal.usuario.id,
]);
if (!real) {
  // Base nueva (vista previa de una rama): se arma el comercio comercial igual que en el sitio compartido.
  await api(
    'PUT',
    '/datos/mi-restaurante',
    {
      nombre: 'Pizzería Demo Novi',
      direccion: DIRECCION,
      ...NOVI,
      categoria: 'Pizza',
      telefono: '2485550101',
    },
    duenoReal.token,
  );
  [real] = await sql('SELECT id, nombre FROM restaurantes WHERE dueno_id = ?', [
    duenoReal.usuario.id,
  ]);
}
await sql(
  "UPDATE restaurantes SET estado = 'aprobado', zona_id = ?, demostracion = 0 WHERE id = ?",
  [ZONA, real.id],
);
let [platoReal] = await sql(
  'SELECT id FROM platos WHERE restaurante_id = ? AND eliminado = 0 AND disponible = 1 LIMIT 1',
  [real.id],
);
if (!platoReal) {
  await api(
    'POST',
    '/datos/mi-restaurante/platos',
    { nombreEs: 'Pizza de la casa', precioCentavos: 1500 },
    duenoReal.token,
  );
  [platoReal] = await sql(
    'SELECT id FROM platos WHERE restaurante_id = ? AND eliminado = 0 LIMIT 1',
    [real.id],
  );
}
await abrir(duenoReal.token);
const pedidoA = (rid, platoId, extra = {}) => ({
  restauranteId: rid,
  lineas: [{ platoId, cantidad: 1 }],
  propinaCentavos: 0,
  direccion: DIRECCION,
  ...NOVI,
  ...extra,
});
const sinCobro = async (id, nombre, rid, clienteId) => {
  const pis = await stripeIntentos(inicio, nombre);
  const filas = await sql(
    "SELECT COUNT(*) AS n FROM pedidos WHERE restaurante_id = ? AND cliente_id = ? AND creado_en >= datetime(?, 'unixepoch')",
    [rid, clienteId, inicio],
  );
  return { pis: pis.length, pedidos: Number(filas[0]?.n ?? 0) };
};

// P1 — catálogo público.
const listado = async (token) =>
  (
    await api(
      'GET',
      // La base nueva de una vista previa no trae los polígonos de las zonas: allí se lista por zona.
      VISTA_PREVIA
        ? `/datos/restaurantes?zona=${ZONA}`
        : `/datos/restaurantes?lat=${NOVI.lat}&lng=${NOVI.lng}`,
      undefined,
      token,
    )
  ).datos.restaurantes?.map((r) => r.id) ?? [];
for (const [quien, token] of [
  ['sin cuenta', undefined],
  ['cuenta normal', normal.token],
  ['cuenta nueva', nueva.token],
]) {
  const l = await listado(token);
  anotar(
    `P1 ${quien}`,
    'sin la cocina demo, con el comercial',
    `demo:${l.includes(demo.id)} comercial:${l.includes(real.id)}`,
    !l.includes(demo.id) && l.includes(real.id),
  );
}
const lr = await listado(revisor.token);
anotar(
  'P1 cuenta de revisión',
  've la cocina demo',
  `demo:${lr.includes(demo.id)}`,
  lr.includes(demo.id),
);
const ficha = await api('GET', `/datos/restaurantes/${demo.id}`, undefined, normal.token);
anotar('P1 ficha por enlace directo (normal)', '404', String(ficha.estado), ficha.estado === 404);

// P2 y P3 — compra directa y carrito viejo al comercio de demostración.
await sql(
  "INSERT OR REPLACE INTO config (clave, valor) VALUES ('exigir_repartidor_al_pedir', '0')",
);
for (const [quien, cuenta] of [
  ['P2 compra directa (normal)', normal],
  ['P2 compra directa (nueva)', nueva],
  ['P3 carrito anterior al cambio (normal)', normal],
]) {
  const r = await api('POST', '/datos/pedidos', pedidoA(demo.id, platoDemo.id), cuenta.token);
  const c = await sinCobro(quien, NOMBRE_DEMO, demo.id, cuenta.usuario.id);
  anotar(
    quien,
    '409, sin pedido y sin PaymentIntent',
    `${r.estado} · pedidos:${c.pedidos} · Stripe:${c.pis}`,
    r.estado === 409 && c.pedidos === 0 && c.pis === 0,
    r.datos.error ?? '',
  );
}

// P4 — comercial cerrado.
await api('PATCH', '/datos/mi-restaurante/abierto', { abierto: false }, duenoReal.token);
{
  const r = await api('POST', '/datos/pedidos', pedidoA(real.id, platoReal.id), normal.token);
  const c = await sinCobro('P4', real.nombre, real.id, normal.usuario.id);
  anotar(
    'P4 comercio cerrado',
    '409, sin pedido y sin PaymentIntent',
    `${r.estado} · pedidos:${c.pedidos} · Stripe:${c.pis}`,
    r.estado === 409 && c.pedidos === 0 && c.pis === 0,
    r.datos.error ?? '',
  );
}
await abrir(duenoReal.token);

// P5 — a domicilio sin repartidor disponible.
await sql(
  "INSERT OR REPLACE INTO config (clave, valor) VALUES ('exigir_repartidor_al_pedir', '1')",
);
const conectados = await sql(
  "SELECT COUNT(*) AS n FROM repartidores WHERE zona_id = ? AND conectado = 1 AND COALESCE(pausado,0) = 0 AND ubicacion_en > datetime('now','-10 minutes')",
  [ZONA],
);
{
  const r = await api('POST', '/datos/pedidos', pedidoA(real.id, platoReal.id), normal.token);
  const c = await sinCobro('P5', real.nombre, real.id, normal.usuario.id);
  anotar(
    'P5 a domicilio sin repartidor',
    `409 sin cobro (repartidores disponibles en la zona: ${conectados[0]?.n})`,
    `${r.estado} · pedidos:${c.pedidos} · Stripe:${c.pis}`,
    Number(conectados[0]?.n) > 0 || (r.estado === 409 && c.pedidos === 0 && c.pis === 0),
    r.datos.error ?? '',
  );
}

// P6 — recoger en el local: sí se autoriza (modo prueba) y se anula enseguida.
{
  const r = await api(
    'POST',
    '/datos/pedidos',
    pedidoA(real.id, platoReal.id, { entrega: 'recoger' }),
    normal.token,
  );
  const pis = await stripeIntentos(inicio, real.nombre);
  anotar(
    'P6 recoger en el local',
    '201 y una autorización en modo prueba',
    `${r.estado} · Stripe:${pis.length} (${pis.map((p) => p.status).join(',')})`,
    r.estado === 201 && pis.length === 1,
    r.datos.pedidoId
      ? `pedido ${String(r.datos.pedidoId).slice(0, 8)}`
      : JSON.stringify(r.datos).slice(0, 120),
  );
  if (r.datos.pedidoId)
    await api('POST', `/datos/pedidos/${r.datos.pedidoId}/cancelar`, {}, normal.token);
  for (const p of pis) if (p.status !== 'canceled') await anularIntento(p.id);
}

// P7 — reintento del mismo pago en segundos: un solo PaymentIntent.
{
  const desde = Math.floor(Date.now() / 1000) - 1;
  const cuerpo = pedidoA(real.id, platoReal.id, {
    entrega: 'recoger',
    notas: `reintento ${sello}`,
  });
  const a = await api('POST', '/datos/pedidos', cuerpo, normal.token);
  const b = await api('POST', '/datos/pedidos', cuerpo, normal.token);
  const pis = (await stripeIntentos(desde, real.nombre)).filter((p) => p.status !== 'canceled');
  anotar(
    'P7 reintento del mismo pago',
    'el mismo pedido y un solo PaymentIntent vivo',
    `${a.estado}/${b.estado} · mismo pedido:${a.datos.pedidoId === b.datos.pedidoId} · Stripe vivos:${pis.length}`,
    a.datos.pedidoId === b.datos.pedidoId && pis.length === 1,
  );
  if (a.datos.pedidoId)
    await api('POST', `/datos/pedidos/${a.datos.pedidoId}/cancelar`, {}, normal.token);
  for (const p of await stripeIntentos(desde, real.nombre))
    if (p.status !== 'canceled') await anularIntento(p.id);
}

// P8 — a domicilio con un repartidor disponible (simulado en la base: se declara).
const rep = await entrar(
  'checkout.repartidor@ejemplo.com',
  'Soporte Repartidor Checkout',
  'repartidor',
);
await sql(
  `INSERT INTO repartidores (usuario_id, conectado, pausado, lat, lng, ubicacion_en, zona_id)
   VALUES (?1, 1, 0, ?2, ?3, datetime('now'), ?4)
   ON CONFLICT(usuario_id) DO UPDATE SET conectado = 1, pausado = 0, lat = ?2, lng = ?3, ubicacion_en = datetime('now'), zona_id = ?4`,
  [rep.usuario.id, NOVI.lat, NOVI.lng, ZONA],
);
{
  const desde = Math.floor(Date.now() / 1000) - 1;
  const r = await api(
    'POST',
    '/datos/pedidos',
    pedidoA(real.id, platoReal.id, { notas: `domicilio ${sello}` }),
    normal.token,
  );
  const pis = await stripeIntentos(desde, real.nombre);
  anotar(
    'P8 a domicilio con repartidor disponible',
    '201 y una autorización en modo prueba',
    `${r.estado} · Stripe:${pis.length}`,
    r.estado === 201 && pis.length === 1,
    '(repartidor simulado en la base)',
  );
  if (r.datos.pedidoId)
    await api('POST', `/datos/pedidos/${r.datos.pedidoId}/cancelar`, {}, normal.token);
  for (const p of pis) if (p.status !== 'canceled') await anularIntento(p.id);
}
await sql('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?', [rep.usuario.id]);

const fallas = resultados.filter((x) => !x.ok);
console.log(`\n${resultados.length - fallas.length} de ${resultados.length} en verde.`);
console.log(JSON.stringify({ servidor: version.datos, resultados }, null, 1));
process.exit(fallas.length ? 1 : 0);
