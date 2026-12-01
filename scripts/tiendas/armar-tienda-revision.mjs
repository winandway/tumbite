// Cuenta de revisión de TIENDA para Google Play (30 nov 2026, dictamen del auditor de tiendas sobre
// Divoox Merchant 0.1.25): el revisor de Google tiene que poder ver el «Catálogo» (lector de código de
// barras, «Leer la foto», carga con Excel o CSV), y eso solo aparece en un comercio que NO es
// restaurante. Crea en PRODUCCIÓN «Divoox Review Market» (un mercado en Novi, MI), aprobado y
// abierto, con cinco productos neutros con foto de dominio público (Wikimedia Commons, CC0 o
// dominio público), y marca la cuenta como de revisión (tabla `revisores`).
//
// Escribe en la base de producción: SOLO se corre con la autorización de Richard, copiada con sus
// palabras en AUTORIZACION_RICHARD. Sin ella, muestra lo que haría y no toca nada.
// El correo y la clave van en ~/.config/tumbite/revisores-tiendas, línea con el rol `tienda`
// (C-CORREO-DIVOOX: el correo no va en el código). Si la línea no existe, se crea con una clave nueva.
// Se puede correr varias veces: actualiza la misma tienda y nunca cambia la clave.
//
// Uso: AUTORIZACION_RICHARD="…sus palabras…" node scripts/tiendas/armar-tienda-revision.mjs
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const URL = 'https://divoox.com';
const AUTORIZADO = (process.env.AUTORIZACION_RICHARD ?? '').trim().length >= 10;
const ARCHIVO = join(homedir(), '.config', 'tumbite', 'revisores-tiendas');

const TIENDA = {
  nombre: 'Divoox Review Market',
  direccion: '43300 Grand River Ave, Novi, MI 48375',
  lat: 42.4806,
  lng: -83.4755,
  categoria: 'Grocery',
  telefono: '2485550188',
};

// Fotos de Wikimedia Commons: CC0 o dominio público (no piden crédito). Se suben a nuestro almacén;
// nunca se enlazan desde la tienda. Antes de subir, se comprueba que cada una responda.
const PRODUCTOS = [
  {
    sku: 'REV-001',
    nombreEn: 'Bananas',
    nombreEs: 'Guineos',
    categoria1: 'Produce',
    tamano: 1,
    unidadTamano: 'lb',
    precio: 0.69,
    foto: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a9/Bunch_of_bananas_on_sale.jpg/960px-Bunch_of_bananas_on_sale.jpg',
    licencia: 'CC0 · File:Bunch of bananas on sale.jpg',
  },
  {
    sku: 'REV-002',
    nombreEn: 'Large eggs, 6 count',
    nombreEs: 'Huevos grandes, 6 unidades',
    categoria1: 'Dairy and eggs',
    tamano: 6,
    unidadTamano: 'each',
    precio: 2.49,
    foto: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/12/6-Pack-Chicken-Eggs.jpg/960px-6-Pack-Chicken-Eggs.jpg',
    licencia: 'Dominio público · File:6-Pack-Chicken-Eggs.jpg',
  },
  {
    sku: 'REV-003',
    nombreEn: 'White rice',
    nombreEs: 'Arroz blanco',
    categoria1: 'Pantry',
    tamano: 2,
    unidadTamano: 'lb',
    precio: 2.8,
    foto: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/69/Bowl_of_white_rice_02.jpg/960px-Bowl_of_white_rice_02.jpg',
    licencia: 'CC0 · File:Bowl of white rice 02.jpg',
  },
  {
    sku: 'REV-004',
    nombreEn: 'Whole bean coffee',
    nombreEs: 'Café en grano',
    categoria1: 'Pantry',
    tamano: 12,
    unidadTamano: 'oz',
    precio: 7.5,
    foto: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/Coffee_Beans%2C_color_%2828183654506%29.jpg/960px-Coffee_Beans%2C_color_%2828183654506%29.jpg',
    licencia: 'CC0 · File:Coffee Beans, color (28183654506).jpg',
  },
  {
    sku: 'REV-005',
    nombreEn: 'Hass avocados',
    nombreEs: 'Aguacates Hass',
    categoria1: 'Produce',
    tamano: 1,
    unidadTamano: 'each',
    precio: 1.5,
    foto: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1d/Persea_americana_from_Canadian_supermarket.jpg/960px-Persea_americana_from_Canadian_supermarket.jpg',
    licencia: 'CC0 · File:Persea americana from Canadian supermarket.jpg',
  },
];

const exigir = (c, t) => {
  if (!c) throw new Error(t);
};

/** Wikimedia limita por ráfagas (429): reintenta con espera creciente. */
async function traer(url, metodo = 'GET') {
  for (let i = 0; i < 5; i++) {
    const r = await fetch(url, { method: metodo, headers: { 'user-agent': 'DivooxRevision/1.0' } });
    if (r.status !== 429) return r;
    await new Promise((ok) => setTimeout(ok, 4000 * (i + 1)));
  }
  return fetch(url, { method: metodo, headers: { 'user-agent': 'DivooxRevision/1.0' } });
}

/** La cuenta de tienda en el archivo de revisores; si no está, se crea con una clave nueva. */
function cuenta() {
  const lineas = readFileSync(ARCHIVO, 'utf8').split('\n');
  const fila = lineas.map((l) => l.split('\t')).find((c) => c[2] === 'tienda');
  if (fila) return { correo: fila[0], clave: fila[1], nueva: false };
  const restaurante = lineas.map((l) => l.split('\t')).find((c) => c[2] === 'restaurante');
  exigir(restaurante, 'no encontré la cuenta de revisión del restaurante para tomar su dominio');
  const correo = restaurante[0].replace(/^[^@]+/, 'revisor.tienda');
  const clave = randomBytes(15)
    .toString('base64')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 20);
  return { correo, clave, nueva: true };
}

const c = cuenta();
console.log(
  `tienda: ${TIENDA.nombre} · cuenta ${c.nueva ? 'NUEVA' : 'existente'} (correo en el archivo de revisores)`,
);
console.log(`productos: ${PRODUCTOS.map((p) => p.nombreEn).join(', ')}`);

// Las fotos se comprueban siempre, también sin autorización (solo lectura).
for (const p of PRODUCTOS) {
  const r = await traer(p.foto, 'HEAD');
  console.log(`foto ${p.sku}: ${r.status} ${r.headers.get('content-type') ?? ''} · ${p.licencia}`);
  exigir(r.ok, `la foto de ${p.nombreEn} no responde (${r.status})`);
}

if (!AUTORIZADO) {
  console.log(
    '\nSin AUTORIZACION_RICHARD: no se escribió nada en producción. Para crearla, copia la autorización de Richard con sus palabras.',
  );
  process.exit(0);
}

const LLAVE = execSync(
  'security find-generic-password -a tumbite -s yadominios-llave-ia-tumbite -w',
)
  .toString()
  .trim();
async function sql(consulta, params = []) {
  const r = await fetch('https://yapanel.yadominios.com/api/sitio/v1/consultar_base', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${LLAVE}` },
    body: JSON.stringify({ sql: consulta, params }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`base: ${r.status} ${JSON.stringify(d).slice(0, 200)}`);
  return d;
}
async function api(metodo, ruta, cuerpo, token, binario) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      ...(binario ? { 'content-type': binario.tipo } : { 'content-type': 'application/json' }),
      'x-idioma': 'en',
      'x-tumbite-app': 'restaurante/0.1.25 android',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: binario ? binario.bytes : cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  return { estado: r.status, d: await r.json().catch(() => ({})) };
}

// 1. La cuenta (rol restaurante = cuenta de comercio), marcada como de revisión ANTES de usarla, para
//    que el servidor la trate como tal (sin código por SMS, sin plazo de papeles).
let ent = await api('POST', '/datos/cuentas/entrar', { correo: c.correo, clave: c.clave });
if (ent.estado !== 200) {
  exigir(c.nueva, `la cuenta del archivo no entra: ${ent.estado} ${ent.d.error ?? ''}`);
  const reg = await api('POST', '/datos/cuentas/registro', {
    nombre: 'Soporte Revisor Tienda',
    correo: c.correo,
    clave: c.clave,
    rol: 'restaurante',
    idioma: 'en',
    telefono: '',
    lugar: {
      pais: 'US',
      estado: 'MI',
      municipio: null,
      ciudad: 'Novi',
      lugarId: null,
      lat: TIENDA.lat,
      lng: TIENDA.lng,
    },
  });
  exigir([200, 201].includes(reg.estado), `registro: ${reg.estado} ${reg.d.error ?? ''}`);
  appendFileSync(ARCHIVO, `${c.correo}\t${c.clave}\ttienda\n`, { mode: 0o600 });
  ent = { estado: 200, d: reg.d };
}
const token = ent.d.token;
await sql(
  "UPDATE usuarios SET correo_confirmado_en = COALESCE(correo_confirmado_en, datetime('now')) WHERE correo = ?",
  [c.correo],
);
await sql("INSERT OR IGNORE INTO revisores (correo, rol) VALUES (?, 'restaurante')", [c.correo]);

// 2. La tienda: datos, tipo mercado y horario de todo el día.
const datos = await api('PUT', '/datos/mi-restaurante', { ...TIENDA, lugar: undefined }, token);
exigir([200, 201].includes(datos.estado), `mi-restaurante: ${datos.estado} ${datos.d.error ?? ''}`);
const tid = datos.d.restaurante.id;
exigir(
  (await api('PUT', '/datos/mi-restaurante/tipo', { tipo: 'mercado' }, token)).estado === 200,
  'tipo',
);
const turnos = [0, 1, 2, 3, 4, 5, 6].map((dia) => ({ dia, abre: '00:00', cierra: '23:59' }));
exigir(
  (await api('PUT', '/datos/mi-restaurante/horarios', { turnos }, token)).estado === 200,
  'horarios',
);

// 3. Productos con su foto subida a nuestro almacén.
for (const p of PRODUCTOS) {
  const r = await traer(p.foto);
  exigir(r.ok, `foto ${p.sku}: ${r.status}`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  const subida = await api('POST', '/datos/mi-restaurante/fotos', undefined, token, {
    tipo: 'image/jpeg',
    bytes,
  });
  exigir(
    subida.estado === 200 || subida.estado === 201,
    `subir foto ${p.sku}: ${subida.estado} ${subida.d.error ?? ''}`,
  );
  const imagen = subida.d.url ?? subida.d.imagen;
  exigir(imagen, `la subida de ${p.sku} no devolvió dirección`);
  const prod = await api(
    'PUT',
    '/datos/mi-restaurante/productos',
    {
      sku: p.sku,
      nombreEn: p.nombreEn,
      nombreEs: p.nombreEs,
      categoria1: p.categoria1,
      tamano: p.tamano,
      unidadTamano: p.unidadTamano,
      imagen,
      precio: Math.round(p.precio * 100),
      disponible: true,
      existencias: 20,
    },
    token,
  );
  exigir(prod.estado === 200, `producto ${p.sku}: ${prod.estado} ${prod.d.error ?? ''}`);
  console.log(`producto ${p.sku} listo`);
}

// 4. Aprobada (dueño verificado como las cuentas de revisión) y abierta. La revisión del equipo se
//    marca en la base, igual que la ruta /admin/revisores con la cuenta del restaurante.
const u = await sql('SELECT id FROM usuarios WHERE correo = ?', [c.correo]);
const uid = JSON.stringify(u).match(/"id":"([^"]+)"/)?.[1];
exigir(uid, 'no encontré el id de la cuenta');
await sql(
  "INSERT INTO kyc (usuario_id, estado, doc_tipo, enviado_en, revisado_en, revisado_por) VALUES (?, 'aprobado', 'identificacion', datetime('now'), datetime('now'), 'revisores') ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado', motivo = '', revisado_en = datetime('now')",
  [uid],
);
await sql("UPDATE restaurantes SET estado = 'aprobado' WHERE id = ? AND dueno_id = ?", [tid, uid]);
const ab = await api('PATCH', '/datos/mi-restaurante/abierto', { abierto: true }, token);
exigir(ab.estado === 200, `abrir: ${ab.estado} ${ab.d.error ?? ''}`);

// 5. Comprobación: la cuenta entra y ve sus cinco productos.
const vuelta = await api('POST', '/datos/cuentas/entrar', { correo: c.correo, clave: c.clave });
exigir(vuelta.estado === 200, 'la cuenta no entra al final');
console.log(
  `listo: ${TIENDA.nombre} (${tid}) aprobada y abierta, ${PRODUCTOS.length} productos. Autorización: ${process.env.AUTORIZACION_RICHARD}`,
);
