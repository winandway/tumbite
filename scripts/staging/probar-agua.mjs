#!/usr/bin/env node
// Agua en botellón (C-AGUA-RECARGA, 9 dic 2026). Hace por la API, como las apps y el panel, la recarga
// de punta a punta en El Vigía contra el sitio de pruebas (o un servidor local): la recargadora se
// registra, el cliente pide, el repartidor recoge los vacíos (foto), los deja, la recargadora marca
// «Ya están llenos», y los entrega. Dos pedidos: el primero con el envío en efectivo y el segundo con
// parte del envío del Saldo Divoox del cliente. Nunca escribe en producción.
// Uso: URL_PRUEBAS=<sitio de pruebas o http://localhost:8797> RELOJ_SECRETO=… node scripts/staging/probar-agua.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pedirConReintento } from './pedirConReintento.mjs';

const URL_PRUEBAS = (process.env.URL_PRUEBAS ?? '').replace(/\/$/, '');
if (
  !/^https:\/\/(staging\.tumbite\.com|tumbite-pruebas\.sitios\.dev|divoox-preview-[a-z0-9-]+\.windoce1\.workers\.dev)$/.test(
    URL_PRUEBAS,
  ) &&
  !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(URL_PRUEBAS)
) {
  console.error('PARADA: esto solo corre contra el sitio de pruebas o un servidor local.');
  process.exit(1);
}
const SECRETO = process.env.RELOJ_SECRETO ?? '';
if (!SECRETO) {
  console.error('Falta RELOJ_SECRETO.');
  process.exit(1);
}
const VUELTA = process.env.VUELTA_PRUEBAS ?? `agua-${Date.now().toString(36)}`;
const FOTO = readFileSync(
  join(import.meta.dirname, '..', '..', 'e2e', 'recorrido', 'fotos', 'botellones-vacios.jpg'),
);
const LOCAL = { lat: 8.6225, lng: -71.651 };
const CASA = { lat: 8.6229, lng: -71.6512 };
const CLAVE = 'agua-pruebas-2026';
const CIUDAD = {
  id: 'VE-MER-ELVIGIA',
  nombre: 'El Vigía',
  lat: 8.6219,
  lng: -71.6506,
  radioKm: 15,
  zonaHoraria: 'America/Caracas',
  moneda: 'USD',
};

const exigir = (cond, texto) => {
  if (!cond) throw new Error(texto);
};
async function pedir(metodo, ruta, cuerpo, token, cabeceras = {}) {
  const r = await pedirConReintento(`${URL_PRUEBAS}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'x-idioma': 'es',
      'x-vuelta-pruebas': VUELTA,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...cabeceras,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  return { estado: r.status, d };
}
const ok = (r, que) => {
  exigir(r.estado >= 200 && r.estado < 300, `${que}: ${r.estado} ${r.d.error ?? ''}`);
  return r.d;
};
async function foto(ruta, token, donde) {
  const r = await pedirConReintento(`${URL_PRUEBAS}${ruta}?lat=${donde.lat}&lng=${donde.lng}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'image/jpeg',
      'x-vuelta-pruebas': VUELTA,
    },
    body: FOTO,
  });
  return { estado: r.status, d: await r.json().catch(() => ({})) };
}

const casos = [];
const armado = await pedir('POST', '/datos/interno/pruebas/comida-ve/armar', {}, undefined, {
  'x-reloj-secreto': SECRETO,
});
const { tokens, versionTerminos, ids } = ok(armado, 'armar');
const equipo = (m, r, c) => pedir(m, r, c, tokens.equipo);
const cliente = (m, r, c) => pedir(m, r, c, tokens.cliente);
const rep = (m, r, c) => pedir(m, r, c, tokens.sinSaldo);

// Lo abierto de una vuelta anterior se cierra por la API.
for (const p of ((await cliente('GET', '/datos/mis-pedidos')).d.pedidos ?? []).filter(
  (x) => !['entregado', 'cancelado'].includes(x.estado),
))
  await equipo('POST', `/datos/admin/pedidos/${p.id}/cancelar`, { motivo: 'Vuelta anterior' });

ok(
  await equipo('POST', '/datos/admin/comida/ciudades', { zona: CIUDAD, motivo: 'Pruebas de agua' }),
  'abrir Comida en El Vigía',
);

// La recargadora: cuenta propia y fija, aprobada, con horario, agua en modo recarga y su pago móvil.
const CORREO = 'zz-agua-recargadora@ejemplo.com';
let entrada = await pedir('POST', '/datos/cuentas/entrar', { correo: CORREO, clave: CLAVE });
if (entrada.estado !== 200)
  entrada = await pedir('POST', '/datos/cuentas/registro', {
    nombre: 'Recargadora de pruebas',
    correo: CORREO,
    clave: CLAVE,
    rol: 'restaurante',
    telefono: '',
  });
const token = ok(entrada, 'cuenta de la recargadora').token;
const resto = (m, r, c) => pedir(m, r, c, token);
const rest = ok(
  await resto('PUT', '/datos/mi-restaurante', {
    nombre: 'Recargadora de pruebas',
    categoria: 'Agua',
    telefono: '+584140000000',
    direccion: 'Calle Principal 123, El Vigía',
    ...LOCAL,
    tipoComercio: 'agua',
  }),
  'registrar la recargadora',
).restaurante;
ok(
  await equipo('PATCH', `/datos/admin/restaurantes/${rest.id}`, { estado: 'aprobado' }),
  'aprobar la recargadora',
);
ok(
  await resto('PUT', '/datos/mi-restaurante/horarios', {
    turnos: [0, 1, 2, 3, 4, 5, 6].map((dia) => ({ dia, abre: '00:00', cierra: '23:59' })),
  }),
  'horario',
);
ok(
  await resto('PUT', '/datos/mi-restaurante/agua', {
    modo: 'recarga',
    tamanos: [
      { id: '18_9l', precio: 150, disponible: true },
      { id: '20l', precio: 175, disponible: true },
      { id: '12l', precio: 0, disponible: false },
    ],
  }),
  'configurar la recarga',
);
if (!ok(await resto('GET', '/datos/restaurante/cuenta-cobro'), 'cuenta').cuenta)
  ok(
    await resto('POST', '/datos/restaurante/cuenta-cobro', {
      clave: CLAVE,
      banco: 'Banco de ejemplo',
      telefono: '04140000000',
      documento: 'J-000000001',
      titular: 'Recargadora de pruebas',
    }),
    'pago móvil de la recargadora',
  );
// C-COMERCIO-LISTA-UNICA: se abre DESPUÉS de cargar la cuenta (sin ella el local no enciende).
ok(await resto('PATCH', '/datos/mi-restaurante/abierto', { abierto: true }), 'abrir');
casos.push('la recargadora de El Vigía quedó aprobada, en modo recarga y abierta');

// El repartidor (sin saldo) es el que hace la recarga; el otro se desconecta.
await pedir(
  'POST',
  '/datos/repartidor/conectar',
  { conectado: false, ...LOCAL },
  tokens.repartidor,
);
if (versionTerminos)
  ok(await rep('POST', '/datos/repartidor/terminos', { version: versionTerminos }), 'términos');
ok(await rep('POST', '/datos/repartidor/conectar', { conectado: true, ...CASA }), 'conectarse');

const productos = ok(
  await cliente('GET', `/datos/tiendas/${rest.id}/productos`),
  'productos',
).productos;
const ubicar = async (donde) => {
  for (let i = 0; i < 2; i++)
    ok(await rep('POST', '/datos/repartidor/ubicacion', { ...donde, precision: 8 }), 'ubicación');
};

async function recarga(nombre, extra) {
  ok(await resto('GET', '/datos/restaurante/pedidos'), 'la recargadora escucha');
  await ubicar(CASA);
  const { pedidoId: id } = ok(
    await cliente('POST', '/datos/pedidos', {
      restauranteId: rest.id,
      lineas: [{ platoId: productos[0].id, cantidad: 2 }],
      propinaCentavos: 0,
      direccion: 'Avenida Principal 12, casa 4, El Vigía',
      ...CASA,
      entrega: 'puerta',
      metodoPago: 'efectivo',
      ...extra,
    }),
    `${nombre}: pedido`,
  );
  const ver = async () =>
    ok(await cliente('GET', `/datos/pedidos/${id}/seguimiento`), 'seguimiento').pedido;
  const inicial = await ver();
  exigir(inicial.recarga?.etapa === 'ir_cliente', `${nombre}: no arrancó en la parada 1`);
  ok(await resto('POST', `/datos/restaurante/pedidos/${id}/aceptar`, { minutos: 15 }), 'acepta');
  let llego = false;
  for (let i = 0; i < 20 && !llego; i++) {
    llego = ok(await rep('GET', '/datos/repartidor/ofertas'), 'ofertas').ofertas.some(
      (o) => o.id === id,
    );
    if (!llego) await new Promise((r) => setTimeout(r, 3_000));
  }
  exigir(llego, `${nombre}: la oferta no llegó al repartidor`);
  ok(await rep('POST', `/datos/repartidor/ofertas/${id}/aceptar`, {}), 'acepta el repartidor');
  // Venezuela: la recarga se la paga el cliente a la recargadora por pago móvil.
  ok(
    await cliente('POST', `/datos/pedidos/${id}/pago-comida`, {
      referencia: `${Date.now()}`.slice(-8),
    }),
    'referencia del pago móvil',
  );
  ok(await resto('POST', `/datos/restaurante/pedidos/${id}/pago-comida`, { llego: true }), 'llegó');
  // Parada 1: la foto de los vacíos en la puerta.
  ok(
    await foto(`/datos/repartidor/pedidos/${id}/recarga/vacios`, tokens.sinSaldo, CASA),
    'foto de los vacíos',
  );
  exigir((await ver()).recarga.etapa === 'vacios_recogidos', `${nombre}: los vacíos no quedaron`);
  // Parada 2: en la recargadora, y ella los marca llenos.
  await ubicar(LOCAL);
  ok(await rep('POST', `/datos/repartidor/pedidos/${id}/recarga/entregue`, LOCAL), 'dejarlos');
  ok(await resto('POST', `/datos/restaurante/pedidos/${id}/listo`, {}), 'ya están llenos');
  exigir((await ver()).recarga.etapa === 'llenos', `${nombre}: no quedaron llenos`);
  // Parada 3: la entrega de siempre.
  ok(
    await foto(`/datos/repartidor/pedidos/${id}/foto-recogida`, tokens.sinSaldo, LOCAL),
    'foto de recogida',
  );
  ok(await resto('POST', `/datos/restaurante/pedidos/${id}/confirmar-recogida`, {}), 'confirma');
  await ubicar(CASA);
  ok(
    await foto(`/datos/repartidor/pedidos/${id}/foto-entrega`, tokens.sinSaldo, CASA),
    'foto de entrega',
  );
  ok(
    await rep('POST', `/datos/repartidor/pedidos/${id}/entregado`, { ...CASA, modo: 'puerta' }),
    'deslizar',
  );
  const fin = ok(await cliente('GET', `/datos/pedidos/${id}`), 'el pedido').pedido;
  exigir(fin.estado === 'entregado', `${nombre}: quedó en ${fin.estado}`);
  return fin;
}

const mano = await recarga('en efectivo', {});
casos.push(`recarga de punta a punta con el envío en efectivo: total ${mano.total} centavos`);

const saldo = async () =>
  Number(ok(await cliente('GET', '/datos/cliente/saldo-divoox'), 'saldo').disponible ?? 0);
if ((await saldo()) < 100)
  ok(
    await equipo('POST', `/datos/admin/saldo-clientes/${ids.cliente}/cargas`, {
      monto: 100,
      motivo: 'recarga_regalo',
      nota: 'Vuelta de pruebas del agua',
      idempotencia: `agua-${VUELTA}`.slice(0, 80),
    }),
    'cargar Saldo Divoox',
  );
const antes = await saldo();
const conSaldo = await recarga('con Saldo Divoox', { usarSaldoDivoox: true });
const usado = Number(conSaldo.saldoDivoox ?? 0);
exigir(usado > 0, 'el pedido no usó el Saldo Divoox');
exigir((await saldo()) === antes - usado, 'el saldo no bajó exactamente lo usado');
casos.push(`recarga de punta a punta con ${usado} centavos de Saldo Divoox, descontados una vez`);

console.log(casos.map((c) => `✔ ${c}`).join('\n'));
console.log('AGUA OK');
