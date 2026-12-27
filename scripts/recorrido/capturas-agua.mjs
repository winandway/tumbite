// Capturas REALES de Agua en botellón para Docs (C-AGUA-RECARGA, 9 dic 2026). Contra el servidor local
// del recorrido (.recorrido, armado con scripts/recorrido/preparar.mjs), con las apps web reales del
// cliente, de Merchant y del Driver.
// C-CAPTURAS-POR-IDIOMA: el español se toma en El Vigía (Venezuela), donde la recargadora trabaja en
// modo «Recarga» (ida y vuelta, tres paradas). El inglés se toma en Novi, Michigan, donde el agua se
// vende como «Venta directa» (botellones de 5 galones), que es como funciona en Estados Unidos.
// Datos neutros («Recargadora de ejemplo», «Cliente de prueba»). Originales en
// docs/capturas/recorrido/agua-<nombre>-<es|en>.png. `SOLO_IDIOMA=en` o `es` corre una sola pasada.
// Uso: node scripts/recorrido/capturas-agua.mjs
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from '@playwright/test';
import { ciudadNeutra, mapaSinRotulos } from './neutro.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const SECRETO = DATOS.relojSecreto;
const SALIDA = join(RAIZ, 'docs', 'capturas', 'recorrido');
const RECARGADORA = { lat: 8.6225, lng: -71.651 };
const CASA = { lat: 8.6229, lng: -71.6512 };
const FOTO = readFileSync(join(RAIZ, 'e2e', 'recorrido', 'fotos', 'bolsa-entrega.jpg'));
// La foto de ejemplo de dos botellones vacíos en una puerta (hecha con Seedream 4, sin personas).
const VACIOS = readFileSync(join(RAIZ, 'e2e', 'recorrido', 'fotos', 'botellones-vacios.jpg'));
const vuelta = Date.now().toString(36);

let ip = 0;
// Una conexión que el servidor local cerró mientras esperaba (fetch failed) se reintenta.
async function conReintento(hacer) {
  for (let i = 0; ; i++)
    try {
      return await hacer();
    } catch (e) {
      if (i >= 2 || !(e instanceof TypeError)) throw e;
      await new Promise((r) => setTimeout(r, 500));
    }
}
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await conReintento(() =>
    fetch(`${URL}${ruta}`, {
      method: metodo,
      headers: {
        'content-type': 'application/json',
        'cf-connecting-ip': `10.81.${Math.floor(++ip / 250) % 250}.${ip % 250}`,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...extra,
      },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    }),
  );
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
const sql = (q) =>
  pedir('POST', '/datos/interno/diagnostico/sql', { sql: q }, undefined, {
    'x-reloj-secreto': SECRETO,
  });
const foto = async (ruta, token, donde, cuerpo = FOTO) => {
  const r = await fetch(`${URL}${ruta}?lat=${donde.lat}&lng=${donde.lng}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'image/jpeg' },
    body: cuerpo,
  });
  if (!r.ok) throw new Error(`foto ${ruta}: ${r.status} ${await r.text()}`);
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const cuenta = async (rol, nombre, pais) => {
  const r = await pedir('POST', '/datos/cuentas/registro', {
    nombre,
    correo: `agua.${pais}.${rol}.${vuelta}@recorrido.test`,
    clave: DATOS.clave,
    rol,
  });
  await sql(
    `UPDATE usuarios SET correo_confirmado_en = datetime('now') WHERE id = '${r.usuario.id}'`,
  );
  return { token: r.token, id: r.usuario.id };
};

const navegador = mapaSinRotulos(await chromium.launch());
let restaurarCiudad = async () => {};

const telefono = async (token, id, idioma, donde, zona) => {
  const ctx = await navegador.newContext({
    ...devices['Pixel 7'],
    baseURL: URL,
    locale: idioma === 'en' ? 'en-US' : 'es-VE',
    timezoneId: zona,
    geolocation: { latitude: donde.lat, longitude: donde.lng },
    permissions: ['geolocation'],
  });
  await ctx.addInitScript(
    ([pase, u, i]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', pase);
      localStorage.setItem(`divoox.permisos.${u}`, '1');
    },
    [token, id, idioma],
  );
  return ctx;
};
const captura = (p, nombre, idioma) =>
  p.screenshot({ path: join(SALIDA, `agua-${nombre}-${idioma}.png`) });
const arriba = async (l, extra = 80) => {
  await l.evaluate((x, e) => {
    x.scrollIntoView({ block: 'start' });
    globalThis.scrollBy(0, -e);
  }, extra);
  await espera(800);
};
const sinAvisos = async (p, en) => {
  const ahoraNo = p.getByText(en ? 'Not now' : 'Ahora no', { exact: true });
  if (await ahoraNo.count()) await ahoraNo.first().click();
};

/** La recargadora: su cuenta, su negocio de agua aprobado y abierto, y sus precios. */
async function recargadora({ pais, nombre, telefono: tel, donde, direccion, modo, precios }) {
  const dueno = await cuenta('restaurante', nombre, pais);
  const rest = (
    await pedir(
      'PUT',
      '/datos/mi-restaurante',
      {
        nombre,
        categoria: 'Agua',
        telefono: tel,
        direccion,
        ...donde,
        tipoComercio: 'agua',
      },
      dueno.token,
    )
  ).restaurante;
  await sql(`UPDATE restaurantes SET estado = 'aprobado' WHERE id = '${rest.id}'`);
  await pedir(
    'PUT',
    '/datos/mi-restaurante/horarios',
    { turnos: [0, 1, 2, 3, 4, 5, 6].map((dia) => ({ dia, abre: '00:00', cierra: '23:59' })) },
    dueno.token,
  );
  await pedir('PUT', '/datos/mi-restaurante/agua', { modo, tamanos: precios }, dueno.token);
  // En Venezuela el cliente le paga la recarga directo al comercio: su pago móvil va registrado.
  if (pais === 've')
    await pedir(
      'POST',
      '/datos/restaurante/cuenta-cobro',
      {
        clave: DATOS.clave,
        banco: 'Banco de ejemplo',
        telefono: '04140000000',
        documento: 'J-000000001',
        titular: 'Recargadora de ejemplo',
      },
      dueno.token,
    );
  // C-COMERCIO-LISTA-UNICA: se abre DESPUÉS de cargar la cuenta (sin ella el local no enciende).
  await pedir('PATCH', '/datos/mi-restaurante/abierto', { abierto: true }, dueno.token);
  return { dueno, rest };
}

/** Merchant: Más → Configuración, con la tarjeta del agua. */
async function configMerchant(dueno, idioma, donde, zona) {
  const ctx = await telefono(dueno.token, dueno.id, idioma, donde, zona);
  const r = await ctx.newPage();
  await r.goto('/restaurant/');
  await r.getByTestId('pestana-mas').first().click({ timeout: 60_000 });
  await sinAvisos(r, idioma === 'en');
  await r.getByTestId('mas-configuracion').first().click({ timeout: 60_000 });
  await r.getByTestId('config-agua').first().waitFor({ timeout: 60_000 });
  await arriba(r.getByTestId('config-agua').first(), 140);
  await captura(r, 'merchant-config', idioma);
  await ctx.close();
}

/** La tienda de agua vista por el cliente, con su aviso de recarga si es recarga. */
async function tiendaCliente(cliente, rest, idioma, donde, zona) {
  const ctx = await telefono(cliente.token, cliente.id, idioma, donde, zona);
  const c = await ctx.newPage();
  await c.goto(`/app/store/${rest.id}`);
  const mas = c.getByRole('button', { name: idioma === 'en' ? /^Add / : /^Agregar / }).first();
  await mas.waitFor({ timeout: 60_000 });
  await espera(1_200);
  await sinAvisos(c, idioma === 'en');
  await captura(c, 'tienda', idioma);
  await mas.click();
  await espera(400);
  await mas.click();
  await espera(600);
  await c.goto('/app/cart');
  await c
    .getByText(idioma === 'en' ? /Total/ : /Total/)
    .first()
    .waitFor({ timeout: 60_000 });
  await espera(2_500);
  // El total con el envío (de ida y vuelta si es recarga) y la nota de tener los vacíos listos.
  const envio = c.getByText(idioma === 'en' ? /^Delivery/ : /^Envío/).last();
  await envio.evaluate((x) => x.scrollIntoView({ block: 'center' }));
  await espera(800);
  await captura(c, 'carrito', idioma);
  return { ctx, c };
}

/** Venezuela (El Vigía): la recarga de ida y vuelta de punta a punta. */
async function correrVe() {
  const idioma = 'es';
  const zona = 'America/Caracas';
  // Como el guion de Comida: cuentas fijas, Comida abierta en El Vigía y el repartidor con saldo.
  const previo = await pedir('POST', '/datos/interno/pruebas/comida-ve/armar', {}, undefined, {
    'x-reloj-secreto': SECRETO,
  });
  for (const quien of [previo.ids.repartidor, previo.ids.sinSaldo])
    await sql(
      `INSERT INTO kyc (usuario_id, estado, doc_tipo, doc_frente, selfie, enviado_en, revisado_en, revisado_por)
       VALUES ('${quien}', 'aprobado', 'identificacion', 'zz', 'zz', datetime('now'), datetime('now'), '${previo.ids.equipo}')
       ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado', selfie = 'zz', revisado_en = datetime('now')`,
    );
  // Aquí solo hace falta lo que deja armado al empezar (Comida abierta en El Vigía y el repartidor
  // con saldo); si un paso final suyo falla, las capturas del agua no dependen de él.
  try {
    execFileSync('node', ['scripts/staging/probar-comida-venezuela.mjs'], {
      cwd: RAIZ,
      env: { ...process.env, URL_PRUEBAS: URL, RELOJ_SECRETO: SECRETO },
      stdio: ['ignore', 'ignore', 'ignore'],
    });
  } catch {
    console.warn('agua: el guion de Comida no terminó; se sigue con lo que dejó armado');
  }
  const armado = await pedir('POST', '/datos/interno/pruebas/comida-ve/armar', {}, undefined, {
    'x-reloj-secreto': SECRETO,
  });
  const { tokens, ids } = armado;
  for (const t of Object.values(tokens))
    await sql(
      `UPDATE sesiones SET expira_en = datetime('now', '+90 minutes') WHERE id = '${createHash('sha256').update(t).digest('hex')}'`,
    );
  if (armado.versionTerminos)
    await pedir(
      'POST',
      '/datos/repartidor/terminos',
      { version: armado.versionTerminos },
      tokens.repartidor,
    );
  if (tokens.sinSaldo)
    await pedir(
      'POST',
      '/datos/repartidor/conectar',
      { conectado: false, ...RECARGADORA },
      tokens.sinSaldo,
    ).catch(() => null);
  await pedir(
    'POST',
    '/datos/conductor/aviso-ia',
    { acepto: true, plataforma: 'web', desde: 'aviso' },
    tokens.repartidor,
  );
  await sql(`UPDATE usuarios SET nombre = 'Conductor de prueba' WHERE id = '${ids.repartidor}'`);
  const yo = (m, r, c) => pedir(m, r, c, tokens.repartidor);
  const equipo = (m, r, c) => pedir(m, r, c, tokens.equipo);
  const cliente = { token: tokens.cliente, id: ids.cliente };
  // Lo abierto de una vuelta anterior se cierra por la API.
  for (const v of (
    (await pedir('GET', '/datos/mis-pedidos', undefined, cliente.token)).pedidos ?? []
  ).filter((x) => !['entregado', 'cancelado'].includes(x.estado)))
    await equipo('POST', `/datos/admin/pedidos/${v.id}/cancelar`, {
      motivo: 'Cierre de una vuelta de capturas anterior',
    });
  if ((await yo('GET', '/datos/repartidor/saldo-prepago')).disponible < 1_000) {
    const puntos = (await equipo('GET', '/datos/admin/puntos-venta')).puntos ?? [];
    let punto = puntos.find((x) => x.usuarioId === ids.equipo && x.pais === 'VE');
    if (!punto)
      punto = (
        await equipo('POST', '/datos/admin/puntos-venta', {
          nombre: 'Equipo Divoox Venezuela (pruebas)',
          pais: 'VE',
          moneda: 'USD',
          usuarioId: ids.equipo,
        })
      ).punto;
    await equipo('POST', `/datos/admin/puntos-venta/${punto.id}/fondo`, {
      monto: 5_000,
      comprobante: `capturas-agua-${vuelta}`,
    });
    const { codigo } = await equipo('POST', '/datos/punto-venta/codigos', { monto: 1_000 });
    await yo('POST', '/datos/repartidor/recargar', { codigo });
  }

  const { dueno, rest } = await recargadora({
    pais: 've',
    nombre: 'Recargadora de ejemplo',
    telefono: '+584140000000',
    donde: RECARGADORA,
    direccion: 'Calle Principal 123',
    modo: 'recarga',
    precios: [
      { id: '18_9l', precio: 150, disponible: true },
      { id: '20l', precio: 175, disponible: true },
      { id: '12l', precio: 0, disponible: false },
    ],
  });
  restaurarCiudad = await ciudadNeutra(sql, 'VE-MER-ELVIGIA', idioma);
  const resto = (m, r, c) => pedir(m, r, c, dueno.token);
  const ubicar = async (donde) => {
    for (let i = 0; i < 2; i++)
      await yo('POST', '/datos/repartidor/ubicacion', { ...donde, precision: 8 });
  };

  // ───────── Merchant: el modo «Recarga» y los precios de cada botellón
  await configMerchant(dueno, idioma, RECARGADORA, zona);

  // ───────── Cliente: la tienda con el aviso de la recarga y el carrito con el envío de ida y vuelta
  const { ctx: ctxC, c } = await tiendaCliente(cliente, rest, idioma, CASA, zona);

  // ───────── El pedido (pago en mano) y el repartidor que lo acepta
  await yo('POST', '/datos/repartidor/conectar', { conectado: true, ...CASA });
  await ubicar(CASA);
  const productos = (
    await pedir('GET', `/datos/tiendas/${rest.id}/productos`, undefined, cliente.token)
  ).productos;
  const p = await pedir(
    'POST',
    '/datos/pedidos',
    {
      restauranteId: rest.id,
      lineas: [{ platoId: productos[0].id, cantidad: 2 }],
      propinaCentavos: 0,
      direccion: 'Avenida Principal 12, casa 4',
      ...CASA,
      entrega: 'puerta',
      metodoPago: 'efectivo',
    },
    cliente.token,
  );
  const id = p.pedidoId;
  await resto('POST', `/datos/restaurante/pedidos/${id}/aceptar`, { minutos: 15 });
  await ubicar(CASA);
  for (let i = 0; ; i++) {
    const ofertas = (await yo('GET', '/datos/repartidor/ofertas')).ofertas ?? [];
    if (ofertas.some((o) => o.id === id)) break;
    if (i > 20) throw new Error(`la oferta ${id} no le llegó al conductor`);
    await espera(3_000);
  }
  await yo('POST', `/datos/repartidor/ofertas/${id}/aceptar`, {});

  // Venezuela: el cliente le paga la recarga a la recargadora por pago móvil y ella confirma «Me llegó».
  await pedir(
    'POST',
    `/datos/pedidos/${id}/pago-comida`,
    { referencia: `0021${String(Date.now()).slice(-4)}` },
    cliente.token,
  );
  await resto('POST', `/datos/restaurante/pedidos/${id}/pago-comida`, { llego: true });

  // Cliente: las tres paradas y su código de botellones.
  await c.goto(`/app/order/${id}`);
  await c.getByTestId('codigo-recarga').first().waitFor({ timeout: 60_000 });
  await espera(1_500);
  await sinAvisos(c, false);
  await arriba(c.getByText('Recarga de botellones').first(), 40);
  await captura(c, 'seguimiento', idioma);

  // Driver: parada 1, recoger los vacíos (foto o código).
  const ctxD = await telefono(tokens.repartidor, ids.repartidor, idioma, CASA, zona);
  const d = await ctxD.newPage();
  await d.goto('/driver/');
  await d.getByTestId('panel-recarga').first().waitFor({ timeout: 60_000 });
  await sinAvisos(d, false);
  await arriba(d.getByTestId('panel-recarga').first(), 20);
  await captura(d, 'driver-recoger', idioma);

  // El repartidor llega, recoge con la foto de los vacíos y sale a la recargadora.
  await yo('POST', `/datos/repartidor/pedidos/${id}/recarga/llegue`, CASA);
  await foto(`/datos/repartidor/pedidos/${id}/recarga/vacios`, tokens.repartidor, CASA, VACIOS);

  // Merchant: el aviso «los vacíos van en camino».
  const ctxR = await telefono(dueno.token, dueno.id, idioma, RECARGADORA, zona);
  const r = await ctxR.newPage();
  const abrirPedido = async () => {
    await r.goto('/restaurant/');
    await r.getByTestId('pestana-pedidos').first().click({ timeout: 60_000 });
    await sinAvisos(r, false);
    await r
      .getByRole('button', { name: /^Pedido / })
      .first()
      .click({ timeout: 60_000 });
    await r
      .getByText('Recarga de botellones', { exact: false })
      .first()
      .waitFor({ timeout: 60_000 });
    await arriba(r.getByText('Recarga de botellones', { exact: false }).first(), 20);
  };
  await abrirPedido();
  await captura(r, 'merchant-camino', idioma);

  // Driver: parada 2, dejarlos en la recargadora.
  await ubicar(RECARGADORA);
  await d.goto('/driver/');
  await d.getByTestId('recarga-entregue').first().waitFor({ timeout: 60_000 });
  await arriba(d.getByTestId('panel-recarga').first(), 20);
  await captura(d, 'driver-recargadora', idioma);
  await yo('POST', `/datos/repartidor/pedidos/${id}/recarga/entregue`, RECARGADORA);

  // Merchant: «Ya están llenos» o «No pude recargar».
  await abrirPedido();
  await r.getByText('Ya están llenos').first().waitFor({ timeout: 60_000 });
  // El botón abajo y, arriba de él, la foto de los vacíos que llegaron.
  await arriba(r.getByText('Ya están llenos').first(), 520);
  await captura(r, 'merchant-llenos', idioma);
  await resto('POST', `/datos/restaurante/pedidos/${id}/listo`, {});
  await ctxR.close();

  // Driver: parada 3, la entrega de siempre (pago en mano, foto y deslizador).
  await pedir('GET', `/datos/repartidor/pedidos/${id}/pago-local`, undefined, tokens.repartidor)
    .then((x) =>
      yo('POST', `/datos/repartidor/pedidos/${id}/pago-local`, {
        montoEsperado: x.montoEsperado,
      }),
    )
    .catch(() => null);
  await foto(`/datos/repartidor/pedidos/${id}/foto-recogida`, tokens.repartidor, RECARGADORA);
  await ubicar(CASA);
  await c.goto(`/app/order/${id}`);
  await c
    .getByTestId('codigo-recarga')
    .first()
    .waitFor({ timeout: 60_000 })
    .catch(() => null);
  await espera(3_000);
  await arriba(c.getByText('Recarga de botellones').first(), 40);
  await captura(c, 'seguimiento-llenos', idioma);
  await ctxC.close();
  await ctxD.close();
}

/** Estados Unidos (Novi): venta directa de botellones de 5 galones. */
async function correrUs() {
  const idioma = 'en';
  const zona = 'America/Detroit';
  const NOVI = { id: 'US-MI-NOVI', nombre: 'Novi', lat: 42.4806, lng: -83.4755, radioKm: 15 };
  const LOCAL = { lat: 42.481, lng: -83.4735 };
  const CASA_US = { lat: 42.4722, lng: -83.478 };
  await sql(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES ('${NOVI.id}', '${NOVI.nombre}', 'US', 'USD', 'America/Detroit', ${NOVI.lat}, ${NOVI.lng}, ${NOVI.radioKm}, 1)`,
  );
  const { dueno, rest } = await recargadora({
    pais: 'us',
    nombre: 'Clearwater Jugs',
    telefono: '2485550188',
    donde: LOCAL,
    direccion: '123 Main Street',
    modo: 'venta',
    precios: [
      { id: '5gal', precio: 799, disponible: true },
      { id: '3gal', precio: 599, disponible: true },
    ],
  });
  restaurarCiudad = await ciudadNeutra(sql, NOVI.id, idioma);
  await configMerchant(dueno, idioma, LOCAL, zona);
  const cliente = await cuenta('cliente', 'Alex Morgan', 'us');
  const { ctx } = await tiendaCliente(cliente, rest, idioma, CASA_US, zona);
  await ctx.close();

  // ───────── Driver: la entrega de dos botellones de 5 galones (pagados con tarjeta en la app)
  const interno = (ruta, cuerpo = {}) =>
    pedir('POST', `/datos/interno/diagnostico/${ruta}`, cuerpo, undefined, {
      'x-reloj-secreto': SECRETO,
    });
  const a = await interno('carro/armar');
  const repId = a.ids.conductorUs;
  const token = createHash('sha256').update(`agua-${vuelta}-${repId}`).digest('hex');
  await sql(
    `INSERT INTO sesiones (id, usuario_id, expira_en) VALUES ('${createHash('sha256').update(token).digest('hex')}', '${repId}', datetime('now', '+90 minutes'))`,
  );
  await sql(`UPDATE usuarios SET nombre = 'Sam C.' WHERE id = '${repId}'`);
  const yo = (m, r, c) => pedir(m, r, c, token);
  await interno('carro/conductor', { quien: 'us', zonaId: NOVI.id, ...LOCAL }).catch(() => null);
  await yo('POST', '/datos/repartidor/terminos', { version: a.versionTerminos });
  await sql(`DELETE FROM selfies_control WHERE usuario_id = '${repId}' AND tomada_en IS NULL`);
  await sql(
    `INSERT OR REPLACE INTO selfies_control (id, usuario_id, tomada_en, resultado)
     VALUES ('capturas-agua-US', '${repId}', datetime('now'), 'ok')`,
  );
  await sql(
    `UPDATE pedidos SET estado = 'cancelado' WHERE repartidor_id = '${repId}' AND estado NOT IN ('entregado', 'cancelado')`,
  );
  const ubicar = async (donde) => {
    await yo('POST', '/datos/repartidor/ubicacion', { ...donde, precision: 8 }).catch(() => null);
    // El servidor descarta saltos de GPS: en este servidor local la posición se escribe directo.
    await sql(
      `UPDATE repartidores SET conectado = 1, lat = ${donde.lat}, lng = ${donde.lng}, ubicacion_en = datetime('now') WHERE usuario_id = '${repId}'`,
    );
  };
  await yo('POST', '/datos/repartidor/conectar', { conectado: true, ...LOCAL });
  await ubicar(LOCAL);
  const productos = (
    await pedir('GET', `/datos/tiendas/${rest.id}/productos`, undefined, cliente.token)
  ).productos;
  const p = await pedir(
    'POST',
    '/datos/pedidos',
    {
      restauranteId: rest.id,
      lineas: [{ platoId: productos[0].id, cantidad: 2 }],
      propinaCentavos: 300,
      direccion: '12 Main Avenue, Apt 4',
      ...CASA_US,
    },
    cliente.token,
  );
  const id = p.pedidoId;
  // En este servidor local el pago con tarjeta queda anotado directo, sin pasar por el procesador.
  await sql(`UPDATE pedidos SET estado = 'pagado', pagado_en = datetime('now') WHERE id = '${id}'`);
  await pedir('POST', `/datos/restaurante/pedidos/${id}/aceptar`, { minutos: 5 }, dueno.token);
  await ubicar(LOCAL);
  for (let i = 0; ; i++) {
    const ofertas = (await yo('GET', '/datos/repartidor/ofertas')).ofertas ?? [];
    if (ofertas.some((o) => o.id === id)) break;
    if (i > 20) throw new Error(`la oferta ${id} no le llegó al repartidor`);
    await espera(3_000);
  }
  await yo('POST', `/datos/repartidor/ofertas/${id}/aceptar`, {});
  await pedir('POST', `/datos/restaurante/pedidos/${id}/listo`, {}, dueno.token);
  const ctxD = await telefono(token, repId, idioma, LOCAL, zona);
  const d = await ctxD.newPage();
  await d.goto('/driver/');
  await d.getByText('Clearwater Jugs').first().waitFor({ timeout: 60_000 });
  await sinAvisos(d, true);
  await espera(1_500);
  await captura(d, 'driver-entrega', idioma);
  await ctxD.close();
}

const SOLO = process.env.SOLO_IDIOMA;
try {
  if (SOLO !== 'en') await correrVe().finally(() => restaurarCiudad());
  if (SOLO !== 'es') await correrUs().finally(() => restaurarCiudad());
} finally {
  await navegador.close();
}
console.log('capturas del agua listas en docs/capturas/recorrido/agua-*-{es,en}.png');
