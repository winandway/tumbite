#!/usr/bin/env node
// Divoox Carga · Venezuela de punta a punta (C-CARGA-PUNTA-A-PUNTA, 9 dic 2026, pedido de Richard por
// Gerencia: «¿ya se pueden promocionar los camiones y las pick-up?»). Hermano de
// probar-moto-venezuela.mjs: hace por la API, como las apps y el panel, todo el camino de un flete en
// la ciudad de pruebas (El Vigía):
//   el equipo abre Carga en la ciudad (con su tarifa) → el conductor elige la ciudad, registra una
//   PICK-UP y un CAMIÓN DE MUDANZA, sube sus papeles y su identidad → el equipo lo aprueba todo en
//   Verificaciones → recarga su saldo en el punto de venta del equipo → el cliente cotiza pick-up y
//   mudanza (precio en dólares y en bolívares) → la oferta respeta la carrocería (con la pick-up activa
//   NO le llega una mudanza; con el camión SÍ le llega una pick-up) → flete en EFECTIVO de punta a punta
//   (acepta, llega, foto de la carga, sale, entrega con el PIN de quien recibe) con la comisión
//   descontada del saldo → flete con SALDO DIVOOX → cancelación tardía cobrada al cliente y acreditada
//   al conductor.
// Cuentas FIJAS que se reutilizan (zz-cgve-…): el saldo y el libro no se borran nunca. Nunca toca
// producción.
// Uso:
//   URL_PRUEBAS=https://divoox-preview-<rama>.windoce1.workers.dev RELOJ_SECRETO=… node scripts/staging/probar-carga-venezuela.mjs
//   URL_PRUEBAS=http://localhost:8791 RELOJ_SECRETO=… node scripts/staging/probar-carga-venezuela.mjs (local)

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pedirConReintento } from './pedirConReintento.mjs';
import { ubicarEnElPaso } from './ubicarEnElPaso.mjs';
import { cerrarAlFinal, cerrarColgados } from './cerrarColgados.mjs';

const URL_PRUEBAS = (process.env.URL_PRUEBAS ?? '').replace(/\/$/, '');
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(URL_PRUEBAS);
if (
  !/^https:\/\/(staging\.tumbite\.com|tumbite-pruebas\.sitios\.dev|divoox-preview-[a-z0-9-]+\.windoce1\.workers\.dev)$/.test(
    URL_PRUEBAS,
  ) &&
  !LOCAL
) {
  console.error('PARADA: esto solo corre contra el sitio de pruebas o un servidor local.');
  process.exit(1);
}
const SECRETO = process.env.RELOJ_SECRETO ?? '';
if (!SECRETO) {
  console.error('Falta RELOJ_SECRETO.');
  process.exit(1);
}
const VUELTA = process.env.VUELTA_PRUEBAS ?? `carga-ve-${Date.now().toString(36)}`;
const FOTO = readFileSync(
  join(import.meta.dirname, '..', '..', 'e2e', 'recorrido', 'fotos', 'bolsa-entrega.jpg'),
);
const CIUDAD = {
  id: 'VE-MER-ELVIGIA',
  nombre: 'El Vigía',
  lat: 8.6219,
  lng: -71.6506,
  radioKm: 15,
  zonaHoraria: 'America/Caracas',
};
const ORIGEN = { lat: 8.6219, lng: -71.6506, direccion: 'Plaza Bolívar de El Vigía' };
const DESTINO = { lat: 8.624, lng: -71.672, direccion: 'Aeropuerto de El Vigía' };
// La tarifa NO se manda: el panel pone sola la de mercado del país, igual que en producción.
const RECARGA = 2_000; // centavos de dólar: alcanza para varias comisiones de flete
const CARGA = {
  descripcion: 'Un sofá y seis cajas',
  tamano: 'grande',
  valorDeclarado: 20_000,
  destinatario: { nombre: 'Lucía Torres', telefono: '04140000000' },
  sinProhibidos: true,
};

const casos = [];
const fallos = [];
let n = 0;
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
  if (r.status === 429 && String(d.error ?? '').startsWith('presupuesto'))
    throw new Error(`PRESUPUESTO: ${d.error}`);
  return { estado: r.status, d };
}
async function subir(ruta, token) {
  const r = await pedirConReintento(`${URL_PRUEBAS}${ruta}`, {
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
const exigir = (cond, texto) => {
  if (!cond) throw new Error(texto);
};
const ok = (r, que) => {
  exigir(r.estado >= 200 && r.estado < 300, `${que}: ${r.estado} ${r.d.error ?? ''}`);
  return r.d;
};
/** Un tramo que puede fallar sin tumbar los demás: el fallo queda en la lista con su porqué. */
async function tramo(nombre, fn) {
  try {
    await fn();
  } catch (e) {
    fallos.push(`${nombre}: ${e instanceof Error ? e.message : String(e)}`);
  }
}
const interno = (ruta, cuerpo = {}) =>
  pedir('POST', `/datos/interno/diagnostico/carga-ve/${ruta}`, cuerpo, undefined, {
    'x-reloj-secreto': SECRETO,
  });

const armado = await interno('armar');
exigir(armado.estado === 200, `armar: ${armado.estado} ${armado.d.error ?? ''}`);
const { tokens, ids, versionTerminos } = armado.d;
const equipo = (m, r, c) => pedir(m, r, c, tokens.equipo);
const cliente = (m, r, c) => pedir(m, r, c, tokens.cliente);
const yo = (m, r, c) => pedir(m, r, c, tokens.conductor);
const internoCrudo = (ruta, cuerpo = {}) =>
  pedir('POST', ruta, cuerpo, undefined, { 'x-reloj-secreto': SECRETO });
const paso = async (op, nombre, cuerpo = {}) => {
  await ubicarEnElPaso(internoCrudo, op, nombre);
  return pedir('POST', `/datos/conductor/operaciones/${op}/${nombre}`, cuerpo, tokens.conductor, {
    'idempotency-key': `cgve-${nombre}-${++n}-${VUELTA}`.slice(0, 80),
  });
};
const saldo = async () => ok(await yo('GET', '/datos/repartidor/saldo-prepago'), 'saldo');
const cancelar = (id, que) =>
  pedir('POST', `/datos/viajes/${id}/cancelar`, {}, tokens.cliente, {
    'idempotency-key': `cgve-cancelar-${que}-${VUELTA}`.slice(0, 80),
  });

/** C-GUIONES-CIERRAN-COLGADOS: lo que dejó abierto una vuelta cortada se cierra por la API. */
const cerrarLoAbierto = () =>
  cerrarColgados({
    pedir,
    vuelta: VUELTA,
    pasajeros: [{ token: tokens.cliente, servicios: ['carga'] }],
    conductores: [{ nombre: 'el conductor', token: tokens.conductor }],
  });

async function cotizar(vehiculo, extra = {}) {
  return ok(
    await cliente('POST', '/datos/viajes/cotizar', {
      servicio: 'carga',
      origen: ORIGEN,
      destino: DESTINO,
      tarifaServicio: true,
      vehiculo,
      ...extra,
    }),
    `cotizar ${vehiculo}`,
  ).cotizacion;
}

async function pedirCarga(vehiculo, metodoPago, extra = {}) {
  const cot = await cotizar(vehiculo);
  const v = ok(
    await cliente('POST', '/datos/viajes', {
      cotizacionId: cot.id,
      metodoPago,
      paquete: CARGA,
      aceptaDeuda: true,
      ...extra,
    }),
    `pedir ${vehiculo} en ${metodoPago}`,
  ).viaje;
  return { id: v.id, cot };
}

const ofertas = async () =>
  ok(await yo('GET', '/datos/conductor/operaciones/ofertas'), 'ofertas').ofertas;

/** Activa un vehículo (se cambia desconectado) y se vuelve a conectar en la recogida. */
async function usar(vehiculoId) {
  await yo('POST', '/datos/repartidor/conectar', { conectado: false });
  ok(await yo('PUT', '/datos/conductor/vehiculo-activo', { vehiculoId }), 'cambiar de vehículo');
  ok(await yo('POST', '/datos/repartidor/conectar', { conectado: true, ...ORIGEN }), 'conectarse');
  ok(
    await yo('POST', '/datos/repartidor/ubicacion', { lat: ORIGEN.lat, lng: ORIGEN.lng }),
    'ubicación',
  );
}

/** Un flete aceptado de punta a punta. Devuelve lo que cerró el servidor. */
// Capturas de las apps reales (solo en local y si se pide con FOTOS=<carpeta>). La primera vez de cada una.
const fotos = new Set();
async function foto(nombre, app, token) {
  if (!LOCAL || !process.env.FOTOS || fotos.has(nombre)) return;
  fotos.add(nombre);
  const { chromium } = await import('@playwright/test');
  const navegador = await chromium.launch();
  const p = await navegador.newPage({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    geolocation: { latitude: ORIGEN.lat, longitude: ORIGEN.lng },
    permissions: ['geolocation'],
  });
  await p.addInitScript((t) => {
    localStorage.setItem('tumbite.sesion', t);
    localStorage.setItem('tumbite.idioma', 'es');
  }, token);
  await p.goto(`${URL_PRUEBAS}/${app}/`);
  await p.waitForTimeout(6000);
  // Las preguntas de la primera entrada (permisos, ciudad) se pasan para ver el flete.
  for (const texto of ['Ahora no', 'Estoy listo', 'Ahora no', 'Entendido', 'Usar mi ubicación']) {
    const boton = p.getByText(texto, { exact: true });
    if (await boton.isVisible().catch(() => false)) {
      // Una foto nunca frena la prueba.
      await boton.click({ timeout: 5000 }).catch(() => null);
      await p.waitForTimeout(3000);
    }
  }
  await p.screenshot({ path: join(process.env.FOTOS, `${nombre}.png`) });
  await navegador.close();
}

async function hacerFlete(id) {
  await foto('conductor-1-oferta', 'driver', tokens.conductor);
  ok(await paso(id, 'aceptar'), 'aceptar');
  const actual = ok(
    await yo('GET', '/datos/conductor/operaciones/actual'),
    'el conductor ve el flete',
  ).operacion;
  exigir(actual?.servicio_id === 'carga', `el flete no es de Carga (${actual?.servicio_id})`);
  await foto('conductor-2-en-camino', 'driver', tokens.conductor);
  ok(await paso(id, 'llegue'), 'llegué');
  await foto('conductor-3-recogida', 'driver', tokens.conductor);
  exigir(
    (await paso(id, 'iniciar', {})).estado === 409,
    'sin la foto de la carga no debía poder salir',
  );
  ok(
    await subir(`/datos/conductor/operaciones/${id}/foto-paquete`, tokens.conductor),
    'foto de la carga',
  );
  ok(await paso(id, 'iniciar', {}), 'salir con la carga');
  await foto('conductor-4-entrega', 'driver', tokens.conductor);
  await foto('cliente-5-en-camino', 'app', tokens.cliente);
  const vistaCliente = ok(
    await cliente('GET', '/datos/viajes/actual?servicio=carga'),
    'el cliente ve su flete',
  );
  const pin = vistaCliente.paquete?.pinEntrega;
  exigir(/^\d{4}$/.test(pin ?? ''), 'el cliente no ve el PIN de entrega');
  exigir(
    (await paso(id, 'terminar', { pinEntrega: pin === '0000' ? '1111' : '0000' })).estado >= 400,
    'un PIN equivocado no debía entregar',
  );
  const fin = ok(await paso(id, 'terminar', { pinEntrega: pin }), 'entregar con el PIN');
  await foto('conductor-6-terminado', 'driver', tokens.conductor);
  return fin;
}

const comisionDe = (o) => Number(o?.comisionDivoox ?? NaN);

try {
  await cerrarLoAbierto();
  exigir((await interno('reiniciar')).estado === 200, 'reiniciar el alta del conductor');

  // 1. El equipo abre Carga en la ciudad (un paso del panel). Si ya cotiza, no se toca su tarifa.
  await tramo('abrir Carga en la ciudad', async () => {
    const prueba = await cliente('POST', '/datos/viajes/cotizar', {
      servicio: 'carga',
      origen: ORIGEN,
      destino: DESTINO,
      vehiculo: 'pickup',
    });
    exigir(
      prueba.estado !== 429 && prueba.estado < 500,
      `cotizar Carga falló (${prueba.estado}); no se abre la ciudad por eso`,
    );
    if (prueba.estado === 201) return void casos.push('Carga ya cotizaba en El Vigía');
    ok(
      await equipo('POST', '/datos/admin/viajes/ciudades', {
        servicio: 'carga',
        zona: CIUDAD,
        motivo: 'Carga en El Vigía (prueba de punta a punta)',
      }),
      'abrir Carga en El Vigía',
    );
    casos.push('el equipo abrió Carga en El Vigía con la tarifa de mercado, con un paso del panel');
  });
  const pais = ok(await equipo('GET', '/datos/admin/paises/VE'), 'configuración de Venezuela');
  if (!pais.config?.recargasPuntoVentaActivas || pais.config?.recargasSemanaMax !== 200)
    ok(
      await equipo('PUT', '/datos/admin/paises/VE', {
        recargasPuntoVentaActivas: true,
        recargasSemanaMax: 200,
      }),
      'encender las recargas en puntos de venta',
    );

  // 2. El conductor se registra: ciudad, pick-up y camión de mudanza, papeles e identidad.
  ok(await yo('PUT', '/datos/conductor/ciudad', { zonaId: CIUDAD.id }), 'elegir El Vigía');
  const papeles = ok(await yo('GET', '/datos/conductor/papeles'), 'qué papeles pide');
  exigir(papeles.ciudad?.pais === 'VE', 'la ciudad del conductor no es de Venezuela');
  const vehiculos = {};
  for (const [carroceria, marca, modelo] of [
    ['pickup', 'Toyota', 'Hilux'],
    ['camion_mudanza', 'Ford', 'Cargo 815'],
  ]) {
    // eslint-disable-next-line security/detect-object-injection -- clave de la lista fija de arriba
    vehiculos[carroceria] = ok(
      await yo('POST', '/datos/conductor/vehiculos', {
        tipo: 'carro',
        carroceria,
        marca,
        modelo,
        anio: 2018,
        color: 'Blanco',
        placa: `ZZ${String(Math.floor(Math.random() * 1e5)).padStart(5, '0')}`,
      }),
      `registrar ${carroceria}`,
    ).id;
  }
  // Los papeles de cada vehículo: los que pide el servidor para él.
  for (const [carroceria, id] of Object.entries(vehiculos)) {
    const lista = ok(await yo('GET', '/datos/conductor/vehiculos'), 'mis vehículos').vehiculos;
    const v = lista.find((x) => x.id === id);
    exigir(v, `no aparece el vehículo ${carroceria}`);
    const pide = (v.documentosPedidos ?? v.requisitos ?? []).map((d) => d.tipo ?? d);
    const tipos = pide.length ? pide : ['registro', 'seguro', 'foto_frente'];
    for (const t of tipos)
      ok(
        await subir(`/datos/conductor/vehiculos/${id}/documentos?tipo=${t}`, tokens.conductor),
        `subir ${t} de ${carroceria}`,
      );
    ok(await yo('POST', `/datos/conductor/vehiculos/${id}/enviar`), `enviar ${carroceria}`);
  }
  const docs = [];
  for (const t of papeles.perfil?.documentos ?? [])
    docs.push(
      ok(await subir(`/datos/conductor/papeles?tipo=${t}&vence=2030-01-01`, tokens.conductor), t)
        .id,
    );
  for (const p of ['doc_frente', 'doc_reverso', 'selfie'])
    ok(await subir(`/datos/kyc/foto/${p}`, tokens.conductor), `identidad: ${p}`);
  ok(await yo('POST', '/datos/kyc/enviar', { docTipo: 'identificacion' }), 'enviar la identidad');
  casos.push(
    `el conductor eligió El Vigía, registró una pick-up y un camión de mudanza y subió sus papeles (${(papeles.perfil?.documentos ?? []).join(', ') || 'ninguno personal'}) y su identidad`,
  );

  // 3. El equipo lo aprueba en Verificaciones.
  const cola = ok(await equipo('GET', '/datos/admin/papeles-conductor'), 'cola de papeles');
  exigir(
    docs.every((id) => cola.documentos.some((d) => d.id === id)),
    'los papeles del conductor no aparecen en la cola del equipo',
  );
  for (const id of docs)
    ok(
      await equipo('PUT', `/datos/admin/papeles-conductor/${id}`, { estado: 'aprobado' }),
      'aprobar papel',
    );
  ok(
    await equipo('PATCH', `/datos/admin/kyc/${ids.conductor}`, { estado: 'aprobado' }),
    'aprobar identidad',
  );
  ok(
    await equipo('PUT', `/datos/admin/cumplimientos/${ids.conductor}/edad_minima_21`, {
      estado: 'aprobado',
    }),
    'aprobar edad',
  );
  const revisar = ok(
    await equipo('GET', '/datos/admin/vehiculos?estado=en_revision'),
    'vehículos por revisar',
  ).vehiculos;
  for (const [carroceria, id] of Object.entries(vehiculos)) {
    const fila = revisar.find((x) => x.id === id);
    exigir(fila, `${carroceria} no aparece por revisar en Verificaciones`);
    exigir(
      fila.carroceria === carroceria,
      `Verificaciones muestra ${fila.carroceria} y el conductor registró ${carroceria}`,
    );
    for (const d of fila.documentos)
      ok(
        await equipo('PUT', `/datos/admin/vehiculos/${id}/documentos/${d.id}`, {
          estado: 'aprobado',
          venceEn: '2030-01-01',
        }),
        `aprobar papel de ${carroceria}`,
      );
    ok(
      await equipo('PUT', `/datos/admin/vehiculos/${id}`, { estado: 'aprobado' }),
      `aprobar ${carroceria}`,
    );
  }
  ok(
    await equipo('PUT', `/datos/admin/habilitaciones/${ids.conductor}/carga`, {
      estado: 'aprobada',
    }),
    'habilitar Carga',
  );
  await yo('POST', '/datos/repartidor/conectar', { conectado: false });
  ok(
    await yo('PUT', '/datos/conductor/vehiculo-activo', { vehiculoId: vehiculos.pickup }),
    'usar la pick-up',
  );
  const servicios = ok(await yo('GET', '/datos/conductor/servicios'), 'servicios del conductor');
  const sCarga = servicios.servicios.find((s) => s.servicioId === 'carga');
  exigir(
    sCarga?.puedeActivar,
    `Carga no quedó lista con la pick-up: ${sCarga?.motivo ?? ''} ${JSON.stringify(sCarga?.requisitosFaltantes ?? [])}`,
  );
  casos.push(
    'el equipo aprobó en Verificaciones los papeles, la identidad, la edad, la pick-up y el camión: Carga quedó habilitada',
  );

  // 4. Recarga en dólares en el punto de venta del equipo.
  const puntos = ok(await equipo('GET', '/datos/admin/puntos-venta'), 'puntos de venta').puntos;
  let punto = puntos.find(
    (p) => p.usuarioId === ids.equipo && p.pais === 'VE' && p.moneda === 'USD',
  );
  if (!punto)
    punto = ok(
      await equipo('POST', '/datos/admin/puntos-venta', {
        nombre: 'Equipo Divoox Venezuela (pruebas de Carga)',
        pais: 'VE',
        moneda: 'USD',
        usuarioId: ids.equipo,
      }),
      'crear el punto del equipo',
    ).punto;
  if (!(Number(punto.fondo ?? 0) >= RECARGA))
    ok(
      await equipo('POST', `/datos/admin/puntos-venta/${punto.id}/fondo`, {
        monto: RECARGA * 5,
        comprobante: `pruebas-${VUELTA}`.slice(0, 60),
      }),
      'fondo del punto',
    );
  const previo = (await saldo()).disponible;
  if (previo < RECARGA) {
    const codigo = ok(
      await equipo('POST', '/datos/punto-venta/codigos', { monto: RECARGA }),
      'código de recarga',
    ).codigo;
    ok(await yo('POST', '/datos/repartidor/recargar', { codigo }), 'canjear la recarga');
    exigir(
      (await saldo()).disponible === previo + RECARGA,
      'la recarga no llegó completa al saldo',
    );
    casos.push(`recargó ${RECARGA / 100} $ en el punto de venta del equipo`);
  } else casos.push(`ya tenía ${previo / 100} $ de saldo para trabajar`);

  ok(await yo('POST', '/datos/repartidor/terminos', { version: versionTerminos }), 'términos');
  ok(
    await yo('PUT', '/datos/conductor/preferencias', { servicioId: 'carga', activa: true }),
    'recibir Carga',
  );
  await usar(vehiculos.pickup);

  // 5. El cliente cotiza: pick-up y mudanza, en dólares y en bolívares.
  await tramo('cotizar pick-up y mudanza', async () => {
    // Al abrir la pantalla de la tasa, el servidor trae la oficial del día (nunca una inventada).
    ok(await equipo('GET', '/datos/admin/tasas-referencia'), 'tasa del bolívar');
    const pick = await cotizar('pickup');
    const mud = await cotizar('camion_mudanza', { ayudantes: 2 });
    exigir(pick.moneda === 'USD', `la pick-up cotiza en ${pick.moneda}, no en dólares`);
    exigir(
      mud.total > pick.total,
      `la mudanza (${mud.total}) debía costar más que la pick-up (${pick.total})`,
    );
    const bs = pick.referencia ?? null;
    exigir(bs, `la cotización no trae el precio en bolívares (${Object.keys(pick).join(', ')})`);
    casos.push(
      `pick-up ${pick.total / 100} $ y mudanza con 2 ayudantes ${mud.total / 100} $, con su precio en bolívares (${JSON.stringify(bs)})`,
    );
  });

  // 6. La oferta respeta la carrocería.
  await tramo('la mudanza no le llega a la pick-up', async () => {
    const m = await pedirCarga('camion_mudanza', 'efectivo');
    exigir(
      !(await ofertas()).some((o) => o.operacionId === m.id),
      'con la pick-up activa le llegó una mudanza (vehículo más chico)',
    );
    ok(await cancelar(m.id, 'mudanza-pickup'), 'cancelar la mudanza');
    casos.push('con la pick-up activa NO le llegó el pedido de mudanza');
  });
  await tramo('el camión recibe una pick-up', async () => {
    await usar(vehiculos.camion_mudanza);
    const p = await pedirCarga('pickup', 'efectivo');
    const o = (await ofertas()).find((x) => x.operacionId === p.id);
    exigir(o, 'con el camión activo NO le llegó un pedido de pick-up');
    ok(await cancelar(p.id, 'pickup-camion'), 'cancelar la pick-up');
    casos.push('con el camión de mudanza activo SÍ le llegó un pedido de pick-up (rango mayor)');
    await usar(vehiculos.pickup);
  });

  // 7. Flete en efectivo de punta a punta, con la comisión descontada del saldo.
  await tramo('flete en efectivo', async () => {
    const p = await pedirCarga('pickup', 'efectivo');
    const o = (await ofertas()).find((x) => x.operacionId === p.id);
    exigir(o, 'el flete en efectivo no le llegó al conductor');
    exigir(
      o.categoria === 'pickup' || o.vehiculo === 'pickup',
      `la oferta no dice la pick-up (${o.categoria ?? o.vehiculo})`,
    );
    const comision = comisionDe(o);
    const precio = p.cot.desglose?.precioViaje ?? p.cot.total;
    const pb = Math.round((comision / precio) * 10_000);
    const antes = await saldo();
    const fin = await hacerFlete(p.id);
    // Una cancelación anterior sin pagar nunca se le suma a este viaje (C-DEUDA-NUNCA-AL-CONDUCTOR).
    exigir(fin.totalFinal === p.cot.total, `se cobró ${fin.totalFinal} y se cotizó ${p.cot.total}`);
    const despues = await saldo();
    exigir(
      despues.disponible === antes.disponible - comision && despues.reservado === 0,
      `la comisión no salió bien del saldo: ${antes.disponible} → ${despues.disponible}, comisión ${comision}`,
    );
    casos.push(
      `flete en efectivo de ${p.cot.total / 100} $ entregado con foto y PIN; la comisión de ${comision / 100} $ (${pb / 100} % del viaje) salió del saldo del conductor`,
    );
    // La aprobada para envíos y cargas en Venezuela es 10 % (política «prepago-ve-express»).
    if (Math.abs(pb - 1000) > 10)
      fallos.push(`la comisión de Carga es ${pb / 100} % y la aprobada es 10 %`);
  });

  // 8. Flete con Saldo Divoox del cliente.
  await tramo('flete con Saldo Divoox', async () => {
    const cot = await cotizar('pickup');
    const disp = async () =>
      Number(
        ok(await cliente('GET', '/datos/cliente/saldo-divoox'), 'saldo del cliente').disponible ??
          0,
      );
    // C-DEUDA-NUNCA-AL-CONDUCTOR: la cancelación que dejó sin pagar una vuelta anterior se cobra al cargarle
    // saldo, no en este viaje. Lo que falte después de cobrarla se carga una segunda vez.
    for (const vez of [1, 2]) {
      const hay = await disp();
      if (hay >= cot.total) break;
      if (vez === 2) {
        exigir(cot.total - hay <= 500, `la carga dejó ${hay} y el flete cuesta ${cot.total}`);
        casos.push(
          `al cargarle saldo se cobró primero su cancelación anterior (${(cot.total - hay) / 100} $)`,
        );
      }
      const carga = await equipo('POST', `/datos/admin/saldo-clientes/${ids.cliente}/cargas`, {
        monto: cot.total - hay,
        motivo: 'recarga_regalo',
        nota: 'Vuelta de pruebas de Carga',
        idempotencia: `cgve-saldo${vez}-${VUELTA}`.slice(0, 80),
      });
      // El tope diario de cargas es una regla: repetir la vuelta muchas veces el mismo día lo llena.
      if (carga.estado === 422 && /tope del día/.test(JSON.stringify(carga.d)))
        return void casos.push(
          'Saldo Divoox no se repitió: el tope diario de cargas ya está lleno',
        );
      ok(carga, 'cargar Saldo Divoox al cliente');
    }
    const antesCli = await disp();
    exigir(
      antesCli >= cot.total,
      `con la carga quedaron ${antesCli} y el flete cuesta ${cot.total}`,
    );
    const p = await pedirCarga('pickup', 'efectivo', { usarSaldo: true });
    exigir(
      (await disp()) === antesCli - Math.min(antesCli, p.cot.total),
      'al pedir no se apartó el Saldo Divoox',
    );
    const o = (await ofertas()).find((x) => x.operacionId === p.id);
    exigir(o, 'el flete con saldo no le llegó al conductor');
    const comision = comisionDe(o);
    const antes = await saldo();
    const fin = await hacerFlete(p.id);
    exigir(
      fin.saldoDivoox === Math.min(antesCli, p.cot.total) && (fin.cobrarEnMano ?? 0) === 0,
      `al entregar: saldo ${fin.saldoDivoox}, en mano ${fin.cobrarEnMano}`,
    );
    const despues = await saldo();
    exigir(
      despues.disponible === antes.disponible - comision,
      `con saldo, la comisión no salió una sola vez: ${antes.disponible} → ${despues.disponible}`,
    );
    casos.push(
      `flete pagado con Saldo Divoox (${p.cot.total / 100} $): el conductor no cobró nada en mano y su saldo entregó ${comision / 100} $ de comisión`,
    );
  });

  // 9. Cancelación tardía: el cliente cancela con el conductor ya en la recogida.
  await tramo('cancelación cobrada', async () => {
    // El conductor acepta lejos (más de 300 m) y llega: recorrió el camino.
    ok(
      await yo('POST', '/datos/repartidor/ubicacion', {
        lat: ORIGEN.lat + 0.01,
        lng: ORIGEN.lng,
      }),
      'ubicación lejos',
    );
    const p = await pedirCarga('pickup', 'efectivo');
    ok(
      await pedir('POST', `/datos/conductor/operaciones/${p.id}/aceptar`, {}, tokens.conductor, {
        'idempotency-key': `cgve-aceptar-cancel-${VUELTA}`.slice(0, 80),
      }),
      'aceptar',
    );
    const { cobradasHoy } = ok(
      await interno('pasar-tiempo', { operacionId: p.id, segundos: 600 }),
      'pasar diez minutos',
    );
    ok(
      await yo('POST', '/datos/repartidor/ubicacion', { lat: ORIGEN.lat, lng: ORIGEN.lng }),
      'llegar',
    );
    ok(await paso(p.id, 'llegue'), 'llegué');
    const antes = await saldo();
    const r = ok(await cancelar(p.id, 'tardia'), 'el cliente cancela');
    const cargo = Number(r.cargo ?? r.cancelacion?.cargo ?? 0);
    // C-CANCELACION-JUSTA: como mucho 3 cancelaciones cobradas al día a favor del mismo conductor.
    if (cargo === 0 && cobradasHoy >= 3)
      return void casos.push(
        `cancelación sin cargo: este conductor ya cobró hoy el tope de 3 cancelaciones (${cobradasHoy})`,
      );
    exigir(
      cargo > 0,
      `cancelar con el conductor en la puerta no cobró nada (${JSON.stringify(r)})`,
    );
    const despues = await saldo();
    exigir(
      despues.disponible >= antes.disponible + cargo - 1,
      `el cargo de ${cargo} no llegó al saldo del conductor (${antes.disponible} → ${despues.disponible})`,
    );
    casos.push(
      `cancelación con el conductor en la recogida: al cliente se le cobraron ${cargo / 100} $ y llegaron al saldo del conductor`,
    );
  });
} catch (e) {
  fallos.push(`se paró la vuelta: ${e instanceof Error ? e.message : String(e)}`);
} finally {
  await cerrarAlFinal(cerrarLoAbierto);
  const l = await interno('limpiar');
  casos.push(l.d.ok ? 'nadie quedó conectado ni con sesión' : 'LA LIMPIEZA FALLÓ');
}
const cuenta = await pedir('POST', '/datos/interno/diagnostico/vuelta', { id: VUELTA }, undefined, {
  'x-reloj-secreto': SECRETO,
});
console.log(
  JSON.stringify(
    { ok: fallos.length === 0, vuelta: VUELTA, filas: cuenta.d, casos, fallos },
    null,
    2,
  ),
);
if (fallos.length) process.exit(1);
