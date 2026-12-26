#!/usr/bin/env node
// Divoox Moto · Venezuela (C-MOTO-VE-PUNTA-A-PUNTA, 13 nov 2026). Hermano de probar-moto.mjs: hace por
// la API, como las apps y el panel, todo el camino del mototaxi en la ciudad de pruebas (El Vigía):
//   el equipo abre la ciudad (si no está abierta) → el conductor la elige, registra su moto y
//   sube sus papeles y su identidad → el equipo lo aprueba → recarga en dólares en el punto de venta
//   del equipo → viaje en EFECTIVO (cotiza, pide, oferta, acepta, ubicación en la recogida, llegué,
//   código, termina) con la comisión del 10 % descontada del saldo → un conductor SIN saldo no
//   recibe la oferta → viaje por PAGO MÓVIL con «sí me llegó».
// Cuentas FIJAS que se reutilizan (zz-mtve-…): el saldo y el libro no se borran nunca; el alta del
// conductor vuelve a empezar en cada vuelta. Cuenta sus filas con la vuelta de pruebas
// (x-vuelta-pruebas) y respeta su presupuesto. Nunca escribe en producción.
// Uso:
//   URL_PRUEBAS=https://staging.tumbite.com RELOJ_SECRETO=… node scripts/staging/probar-moto-venezuela.mjs
//   URL_PRUEBAS=http://localhost:8791 RELOJ_SECRETO=… node scripts/staging/probar-moto-venezuela.mjs (local)

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pedirConReintento } from './pedirConReintento.mjs';
import { saludDelGuion } from './saludGuion.mjs';
import { ubicarEnElPaso } from './ubicarEnElPaso.mjs';

const URL_PRUEBAS = (process.env.URL_PRUEBAS ?? '').replace(/\/$/, '');
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(URL_PRUEBAS);
if (
  !/^https:\/\/(staging\.tumbite\.com|tumbite-pruebas\.sitios\.dev|divoox-preview-[a-z0-9-]+\.windoce1\.workers\.dev)$/.test(
    URL_PRUEBAS,
  ) &&
  !LOCAL
) {
  console.error(
    'PARADA: esto solo corre contra el sitio de pruebas (staging) o un servidor local.',
  );
  process.exit(1);
}
const SECRETO = process.env.RELOJ_SECRETO ?? '';
if (!SECRETO) {
  console.error('Falta RELOJ_SECRETO.');
  process.exit(1);
}
const VUELTA = process.env.VUELTA_PRUEBAS ?? `moto-ve-${Date.now().toString(36)}`;
const FOTO = readFileSync(
  join(import.meta.dirname, '..', '..', 'e2e', 'recorrido', 'fotos', 'bolsa-entrega.jpg'),
);
// Desde el 13 nov 2026 las pruebas y las capturas de Venezuela son en El Vigía, estado Mérida, donde
// está el equipo (zona VE-MER-ELVIGIA). Con CIUDAD_VE=caracas se usa la Caracas de pruebas de antes.
const CIUDADES_VE = {
  'el-vigia': {
    ciudad: {
      id: 'VE-MER-ELVIGIA',
      nombre: 'El Vigía',
      lat: 8.6219,
      lng: -71.6506,
      radioKm: 15,
      zonaHoraria: 'America/Caracas',
    },
    origen: { lat: 8.6219, lng: -71.6506, direccion: 'Plaza Bolívar de El Vigía' },
    destino: { lat: 8.624, lng: -71.672, direccion: 'Aeropuerto de El Vigía' },
  },
  // C-MODO-VISITANTE (18 dic 2026): Valencia, para el ensayo de cuentas cruzadas en la vista previa de
  // una rama con Carabobo en su base (el pasajero y el conductor viven en otro estado y viajan aquí).
  valencia: {
    ciudad: {
      id: 'VE-CAR-VALENCIA',
      nombre: 'Valencia',
      lat: 10.162,
      lng: -68.0077,
      radioKm: 20,
      zonaHoraria: 'America/Caracas',
    },
    origen: { lat: 10.162, lng: -68.0077, direccion: 'Plaza Bolívar de Valencia' },
    destino: { lat: 10.19, lng: -68.0, direccion: 'Centro de Valencia' },
  },
  // C-MODO-VISITANTE: Ciudad Guayana (estado Bolívar), el tercer estado del ensayo de cuentas cruzadas.
  guayana: {
    ciudad: {
      id: 'VE-BOL-CIUDADGUAYANA',
      nombre: 'Ciudad Guayana',
      lat: 8.2967,
      lng: -62.7311,
      radioKm: 25,
      zonaHoraria: 'America/Caracas',
    },
    origen: { lat: 8.2967, lng: -62.7311, direccion: 'Centro Comercial Alta Vista' },
    destino: { lat: 8.3052, lng: -62.7176, direccion: 'Parque La Llovizna' },
  },
  caracas: {
    ciudad: {
      id: 'VE-CCS-PRUEBAS',
      nombre: 'Caracas (pruebas)',
      lat: 10.4806,
      lng: -66.9036,
      radioKm: 25,
      zonaHoraria: 'America/Caracas',
    },
    origen: { lat: 10.4806, lng: -66.9036, direccion: 'Plaza Venezuela' },
    destino: { lat: 10.4806, lng: -66.8406, direccion: 'Los Dos Caminos' },
  },
};
const ELEGIDA = CIUDADES_VE[process.env.CIUDAD_VE ?? 'el-vigia'];
if (!ELEGIDA) {
  console.error('CIUDAD_VE debe ser el-vigia, valencia, guayana o caracas.');
  process.exit(1);
}
const CIUDAD = ELEGIDA.ciudad;
const ORIGEN = ELEGIDA.origen;
const DESTINO = ELEGIDA.destino;
const RECARGA = 300; // centavos de dólar

const casos = [];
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
const interno = (ruta, cuerpo = {}) =>
  pedir('POST', `/datos/interno/diagnostico/moto-ve/${ruta}`, cuerpo, undefined, {
    'x-reloj-secreto': SECRETO,
  });

const armado = await interno('armar');
exigir(armado.estado === 200, `armar: ${armado.estado} ${armado.d.error ?? ''}`);
const { tokens, ids, clave, versionTerminos } = armado.d;
const equipo = (m, r, c) => pedir(m, r, c, tokens.equipo);
const pasajero = (m, r, c) => pedir(m, r, c, tokens.cliente);
const yo = (m, r, c) => pedir(m, r, c, tokens.conductor);
const sinSaldo = (m, r, c) => pedir(m, r, c, tokens.sinSaldo);
// C-VIAJE-DESTINO: el conductor queda en la recogida o en el destino antes de su paso.
const paso = async (...a) => {
  await ubicarEnElPaso(interno, a[0], a[1]);
  return pasoSinLugar(...a);
};
const pasoSinLugar = (op, nombre, cuerpo = {}) =>
  pedir('POST', `/datos/conductor/operaciones/${op}/${nombre}`, cuerpo, tokens.conductor, {
    'idempotency-key': `mtve-${nombre}-${++n}-${VUELTA}`.slice(0, 80),
  });
const saldo = async () => ok(await yo('GET', '/datos/repartidor/saldo-prepago'), 'saldo');

/** Lo que haya quedado colgado de una vuelta anterior se cierra por la API (nunca a mano). */
async function cerrarColgados() {
  const actual = await pasajero('GET', '/datos/viajes/actual');
  const v = actual.d.viaje;
  if (!v) return;
  if (v.estado === 'en_curso') await paso(v.id, 'terminar');
  else
    await pedir('POST', `/datos/viajes/${v.id}/cancelar`, {}, tokens.cliente, {
      'idempotency-key': `mtve-cancelar-${VUELTA}`.slice(0, 80),
    });
}

async function cotizarYPedir(metodoPago) {
  const cot = ok(
    await pasajero('POST', '/datos/viajes/cotizar', {
      servicio: 'moto',
      origen: ORIGEN,
      destino: DESTINO,
    }),
    `cotizar en ${CIUDAD.nombre}`,
  ).cotizacion;
  exigir(cot.moneda === 'USD', `la cotización debería ir en dólares (${cot.moneda})`);
  exigir(cot.metodosPago.includes(metodoPago), `${metodoPago} no está entre los métodos de pago`);
  const v = ok(
    await pasajero('POST', '/datos/viajes', { cotizacionId: cot.id, metodoPago }),
    `pedir en ${metodoPago}`,
  ).viaje;
  return { id: v.id, total: cot.total };
}

async function hacerViaje(v, comisionEsperada) {
  const antes = await saldo();
  const ofertas = ok(await yo('GET', '/datos/conductor/operaciones/ofertas'), 'ofertas').ofertas;
  exigir(
    ofertas.some((o) => o.operacionId === v.id),
    'la oferta no le llegó al conductor con saldo',
  );
  ok(await paso(v.id, 'aceptar'), 'aceptar');
  // C-QUIEN-PAGA-VIAJES: con tarifa de servicio, la comisión sale del precio del viaje, no del total.
  const comision = comisionEsperada ?? Math.round(v.total / 10);
  const reservado = (await saldo()).reservado;
  exigir(reservado === comision, `al aceptar se apartan ${reservado} y debían ser ${comision}`);
  // El conductor llega a la recogida: manda su ubicación ahí (la app lo hace sola).
  ok(
    await yo('POST', '/datos/repartidor/ubicacion', { lat: ORIGEN.lat, lng: ORIGEN.lng }),
    'ubicación',
  );
  ok(await paso(v.id, 'llegue'), 'llegué');
  const vista = ok(await pasajero('GET', `/datos/viajes/${v.id}`), 'el pasajero ve su viaje').viaje;
  // C-VIAJE-SIN-PIN: el pasajero no encendió su código: el viaje nace sin él («Llegué» y «Ya tengo
  // al pasajero»). El caso con código lo cubre probar-moto.mjs.
  exigir(!vista.pin && vista.pinRequerido === false, 'el viaje de Moto nació con código');
  ok(await paso(v.id, 'iniciar', { conPasajero: false }), 'ya tengo al pasajero');
  return { antes, comision, vista };
}

async function terminarYComprobar(v, antes, comision) {
  const fin = ok(await paso(v.id, 'terminar'), 'terminar');
  exigir(fin.totalFinal === v.total, `se cobra ${fin.totalFinal} y la cotización era ${v.total}`);
  const despues = await saldo();
  exigir(
    despues.disponible === antes.disponible - comision && despues.reservado === 0,
    `la comisión no salió bien del saldo: antes ${antes.disponible}, después ${despues.disponible}, comisión ${comision}`,
  );
  return despues;
}

const saldoCliente = async () =>
  ok(await pasajero('GET', '/datos/cliente/saldo-divoox'), 'saldo del pasajero');
const disponibleCliente = async () => Number((await saldoCliente()).disponible ?? 0);

/** El equipo carga Saldo Divoox al pasajero por el panel (repetir la misma llave no carga dos veces). */
async function cargarSaldo(monto, nombre) {
  const llave = `mtve-${nombre}-${VUELTA}`.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 80);
  const cuerpo = {
    monto,
    motivo: 'recarga_regalo',
    nota: 'Vuelta de pruebas',
    idempotencia: llave,
  };
  const antes = await disponibleCliente();
  ok(
    await equipo('POST', `/datos/admin/saldo-clientes/${ids.cliente}/cargas`, cuerpo),
    'cargar saldo',
  );
  const rep = await equipo('POST', `/datos/admin/saldo-clientes/${ids.cliente}/cargas`, cuerpo);
  exigir(
    rep.estado === 200 && rep.d.repetida,
    'repetir la carga con la misma llave debió ser «repetida»',
  );
  const despues = await disponibleCliente();
  exigir(
    despues === antes + monto,
    `la carga no llegó entera: ${antes} → ${despues} (carga ${monto})`,
  );
}

/** Pide un viaje con saldo. Devuelve el viaje, lo que salió del saldo y lo que va en mano. */
async function pedirConSaldo(metodoPago) {
  const cot = ok(
    await pasajero('POST', '/datos/viajes/cotizar', {
      servicio: 'moto',
      origen: ORIGEN,
      destino: DESTINO,
      tarifaServicio: true,
    }),
    'cotizar con saldo',
  ).cotizacion;
  exigir(cot.saldoDivoox, 'la cotización no trae el Saldo Divoox del pasajero');
  const antes = await disponibleCliente();
  exigir(
    cot.saldoDivoox.disponible === antes,
    `la cotización dice ${cot.saldoDivoox.disponible} de saldo y el pasajero tiene ${antes}`,
  );
  const v = ok(
    await pasajero('POST', '/datos/viajes', { cotizacionId: cot.id, metodoPago, usarSaldo: true }),
    `pedir con saldo + ${metodoPago}`,
  ).viaje;
  const usado = Math.min(antes, cot.total);
  const despues = await disponibleCliente();
  exigir(
    despues === antes - usado,
    `al pedir se apartaron ${antes - despues} y debían ser ${usado}`,
  );
  return { v: { id: v.id, total: cot.total }, usado, resto: cot.total - usado, antes };
}

/** El conductor acepta; si su tope diario de viajes con saldo ya se llenó, devuelve null. */
async function aceptarConSaldo(p) {
  const oferta = ok(
    await yo('GET', '/datos/conductor/operaciones/ofertas'),
    'ofertas',
  ).ofertas.find((o) => o.operacionId === p.v.id);
  exigir(oferta, 'la oferta pagada con saldo no le llegó al conductor');
  exigir(
    oferta.saldoDivoox === p.usado && (oferta.enMano?.monto ?? 0) === p.resto,
    `la oferta no cuadra: saldo ${oferta.saldoDivoox} (debía ${p.usado}), en mano ${oferta.enMano?.monto ?? 0} (debía ${p.resto})`,
  );
  const a = await paso(p.v.id, 'aceptar');
  if (a.estado === 409 && /Saldo Divoox permitidos por hoy/.test(a.d.error ?? '')) return null;
  ok(a, 'aceptar el viaje con saldo');
  return true;
}

/** Un viaje con saldo de punta a punta. Devuelve null si el antifraude frenó al conductor. */
async function viajeConSaldo(metodoPago) {
  const p = await pedirConSaldo(metodoPago);
  // La comisión sale del precio de ESTE viaje: si la vuelta cruza la hora de la tarifa nocturna, el
  // precio cambia entre la primera cotización y esta (pasó en la nube a las 21:50 de Venezuela).
  const comision = Math.round(p.v.total / 10);
  const pre = await saldo();
  if (!(await aceptarConSaldo(p))) {
    ok(
      await pedir('POST', `/datos/viajes/${p.v.id}/cancelar`, {}, tokens.cliente, {
        'idempotency-key': `mtve-cancelar-tope-${metodoPago}-${VUELTA}`.slice(0, 80),
      }),
      'cancelar el viaje que el antifraude frenó',
    );
    return null;
  }
  exigir(
    (await saldo()).reservado === comision,
    `${metodoPago}: al aceptar se apartaron ${(await saldo()).reservado} y debían ser ${comision}`,
  );
  ok(
    await yo('POST', '/datos/repartidor/ubicacion', { lat: ORIGEN.lat, lng: ORIGEN.lng }),
    'ubicación',
  );
  ok(await paso(p.v.id, 'llegue'), 'llegué');
  const vista = ok(
    await pasajero('GET', `/datos/viajes/${p.v.id}`),
    'el pasajero ve su viaje',
  ).viaje;
  exigir(
    (vista.enMano?.monto ?? 0) === p.resto,
    `${metodoPago}: el pasajero ve ${vista.enMano?.monto ?? 0} en mano (debía ${p.resto})`,
  );
  ok(await paso(p.v.id, 'iniciar', { conPasajero: false }), 'ya tengo al pasajero');
  if (metodoPago === 'pago_movil')
    ok(await paso(p.v.id, 'pago-movil', { recibido: true, referencia: '000000' }), 'sí me llegó');
  const fin = ok(await paso(p.v.id, 'terminar'), `terminar con saldo + ${metodoPago}`);
  exigir(
    fin.cobrarEnMano === p.resto && fin.saldoDivoox === p.usado,
    `${metodoPago}: al terminar en mano ${fin.cobrarEnMano} y saldo ${fin.saldoDivoox} (debían ${p.resto} y ${p.usado})`,
  );
  ok(await paso(p.v.id, 'terminar'), 'repetir «terminar» no cobra dos veces');
  const despues = await saldo();
  exigir(
    despues.disponible === pre.disponible - comision && despues.reservado === 0,
    `${metodoPago}: la comisión no salió una sola vez del prepago (${pre.disponible} → ${despues.disponible}, comisión ${comision})`,
  );
  return p;
}

async function saldoDivooxEnVivo() {
  const cot0 = ok(
    await pasajero('POST', '/datos/viajes/cotizar', {
      servicio: 'moto',
      origen: ORIGEN,
      destino: DESTINO,
      tarifaServicio: true,
    }),
    'cotizar para medir el saldo',
  ).cotizacion;
  const T = cot0.total;
  const comision = Math.round(T / 10);
  exigir(
    cot0.quienPaga === 'conductor',
    `en ${CIUDAD.nombre} Moto debía pagarla el conductor (${cot0.quienPaga})`,
  );
  const frenado = (que) =>
    casos.push(
      `AVISO: el conductor de pruebas llegó al tope diario de viajes con Saldo Divoox (el antifraude frenó); ${que} se probó hasta pedir y se canceló`,
    );

  // (1) Todo con saldo: 0 en mano, Divoox le paga el viaje y la comisión sale una vez del prepago.
  const s0 = await disponibleCliente();
  if (s0 < T) await cargarSaldo(T - s0, 'entero');
  const p1 = await viajeConSaldo('saldo');
  if (!p1) return frenado('el viaje todo con saldo');
  exigir(p1.resto === 0, `con saldo de sobra quedó ${p1.resto} en mano`);
  casos.push(
    `todo con Saldo Divoox: el pasajero pagó ${T} con saldo, el conductor no cobró nada en mano y su prepago entregó ${comision} una sola vez`,
  );

  // (2) Cancelación: el saldo apartado vuelve entero.
  if ((await disponibleCliente()) === 0) await cargarSaldo(100, 'cancelar');
  const p2 = await pedirConSaldo('efectivo');
  ok(
    await pedir('POST', `/datos/viajes/${p2.v.id}/cancelar`, {}, tokens.cliente, {
      'idempotency-key': `mtve-cancelar-saldo-${VUELTA}`.slice(0, 80),
    }),
    'cancelar el viaje con saldo',
  );
  exigir((await disponibleCliente()) === p2.antes, 'la cancelación no devolvió el saldo entero');
  const vc = ok(await pasajero('GET', `/datos/viajes/${p2.v.id}`), 'el viaje cancelado').viaje;
  exigir(
    vc.saldoDevuelto === p2.usado,
    `el viaje cancelado dice ${vc.saldoDevuelto} devuelto (debía ${p2.usado})`,
  );
  casos.push(`cancelado con saldo: volvieron los ${p2.usado} al Saldo Divoox del pasajero`);

  // (3) y (4) Saldo parcial + efectivo y saldo parcial + Pago Móvil: en mano, solo el resto.
  for (const metodo of ['efectivo', 'pago_movil']) {
    const s = await disponibleCliente();
    if (s >= T) {
      casos.push(
        `AVISO: quedaban ${s} de saldo, más que el viaje; el parcial con ${metodo} queda para la próxima vuelta`,
      );
      return;
    }
    if (s === 0) await cargarSaldo(Math.min(100, T - 1), `parcial-${metodo}`);
    const p = await viajeConSaldo(metodo);
    if (!p) return frenado(`el parcial con ${metodo}`);
    exigir(p.resto > 0 && p.usado > 0, `${metodo}: el parcial debía usar saldo y dejar un resto`);
    casos.push(
      `saldo ${p.usado} + ${metodo === 'efectivo' ? 'efectivo' : 'Pago Móvil'} ${p.resto}: el conductor cobró en mano solo el resto y su prepago entregó ${comision}`,
    );
  }
  // (5) C-PAGO-DIVIDIDO (30 nov 2026): saldo + Pago Móvil + efectivo en el mismo viaje, y Pago Móvil +
  // efectivo sin saldo. Dividir pide al menos 1 $ de cada lado del resto (2 $ o más por dividir).
  await viajeDividido(false, frenado);
  await viajeDividido(true, frenado);
}

/**
 * C-PAGO-DIVIDIDO: un viaje con el resto dividido entre Pago Móvil (1 $) y efectivo. Con `conSaldo`,
 * antes se usa 1 $ de Saldo Divoox (si el saldo del pasajero no es exactamente eso, se avisa y no se
 * fuerza). El conductor ve las dos partes, confirma el Pago Móvil (solo su parte) y el efectivo.
 */
const DESTINO_LARGO = {
  lat: ORIGEN.lat - 0.02,
  lng: ORIGEN.lng + 0.07,
  direccion: 'Avenida Principal',
};
async function viajeDividido(conSaldo, frenado) {
  const nombre = conSaldo ? 'saldo + Pago Móvil + efectivo' : 'Pago Móvil + efectivo';
  const s = conSaldo ? await disponibleCliente() : 0;
  if (conSaldo && s === 0) await cargarSaldo(100, 'dividido');
  const cot = ok(
    await pasajero('POST', '/datos/viajes/cotizar', {
      servicio: 'moto',
      origen: ORIGEN,
      // Un viaje más largo (unos 8 km, dentro de la ciudad), para que quede algo que dividir.
      destino: DESTINO_LARGO,
      tarifaServicio: true,
    }),
    `cotizar ${nombre}`,
  ).cotizacion;
  const T = cot.total;
  const usado = conSaldo ? Math.min(await disponibleCliente(), T) : 0;
  const resto = T - usado;
  if (resto < 200) {
    casos.push(
      `AVISO: el viaje (${T}) menos el saldo (${usado}) no alcanza para dividir; ${nombre} queda para la próxima vuelta`,
    );
    return;
  }
  const parte = 100;
  const v = ok(
    await pasajero('POST', '/datos/viajes', {
      cotizacionId: cot.id,
      metodoPago: 'pago_movil',
      pagoMovilParte: parte,
      ...(conSaldo ? { usarSaldo: true } : {}),
    }),
    `pedir ${nombre}`,
  ).viaje;
  const p = { v: { id: v.id, total: cot.total }, usado, resto: cot.total - usado };
  const oferta = ok(
    await yo('GET', '/datos/conductor/operaciones/ofertas'),
    'ofertas',
  ).ofertas.find((o) => o.operacionId === p.v.id);
  exigir(oferta, `la oferta de ${nombre} no le llegó al conductor`);
  exigir(
    oferta.partes?.pagoMovil === parte && oferta.partes?.efectivo === p.resto - parte,
    `${nombre}: la oferta dice ${JSON.stringify(oferta.partes)} (debía ${parte} por Pago Móvil y ${p.resto - parte} en efectivo)`,
  );
  const a = await paso(p.v.id, 'aceptar');
  if (a.estado === 409 && /Saldo Divoox permitidos por hoy/.test(a.d.error ?? '')) {
    ok(
      await pedir('POST', `/datos/viajes/${p.v.id}/cancelar`, {}, tokens.cliente, {
        'idempotency-key': `mtve-cancelar-dividido-${conSaldo ? 's' : 'n'}-${VUELTA}`.slice(0, 80),
      }),
      'cancelar el viaje dividido que el antifraude frenó',
    );
    return frenado(nombre);
  }
  ok(a, `aceptar ${nombre}`);
  ok(
    await yo('POST', '/datos/repartidor/ubicacion', { lat: ORIGEN.lat, lng: ORIGEN.lng }),
    'ubicación',
  );
  ok(await paso(p.v.id, 'llegue'), 'llegué');
  const vista = ok(
    await pasajero('GET', `/datos/viajes/${p.v.id}`),
    'el pasajero ve su viaje',
  ).viaje;
  exigir(
    vista.dividido === true &&
      vista.partes?.pagoMovil?.monto === parte &&
      vista.partes?.efectivo?.monto === p.resto - parte,
    `${nombre}: el pasajero no ve las dos partes (${JSON.stringify(vista.partes)})`,
  );
  ok(await paso(p.v.id, 'iniciar', { conPasajero: false }), 'ya tengo al pasajero');
  ok(
    await paso(p.v.id, 'pago-movil', { recibido: true, referencia: '000000' }),
    'sí me llegó el Pago Móvil',
  );
  ok(await paso(p.v.id, 'efectivo', { recibido: true }), 'sí me pagó el efectivo');
  const fin = ok(await paso(p.v.id, 'terminar'), `terminar ${nombre}`);
  exigir(
    fin.cobrarEnMano === p.resto &&
      fin.saldoDivoox === p.usado &&
      fin.partes?.pagoMovil?.monto === parte &&
      fin.partes?.efectivo?.monto === p.resto - parte,
    `${nombre}: al terminar en mano ${fin.cobrarEnMano}, saldo ${fin.saldoDivoox}, partes ${JSON.stringify(fin.partes)}`,
  );
  casos.push(
    `${nombre}: ${usado ? `saldo ${usado}, ` : ''}Pago Móvil ${parte} y efectivo ${p.resto - parte}; el conductor vio y confirmó cada parte`,
  );
}

/** Lo que tenía Moto en la ciudad antes de la palanca (se devuelve al final). */
let quienPagaMotoAntes = null;
try {
  await cerrarColgados();
  // Con nada colgado, el alta del conductor vuelve a empezar (su saldo y su libro se quedan).
  exigir((await interno('reiniciar')).estado === 200, 'reiniciar el alta del conductor');
  // 1. El equipo abre la ciudad de pruebas (solo si Moto todavía no cotiza ahí).
  const prueba = await pasajero('POST', '/datos/viajes/cotizar', {
    servicio: 'moto',
    origen: ORIGEN,
    destino: DESTINO,
  });
  // Un tropiezo pasajero (demasiados intentos, un error del servidor) no es «la ciudad está cerrada»:
  // la vuelta se para ahí en vez de volver a abrir la ciudad (C-TABULADOR-VIGIA).
  exigir(
    prueba.estado !== 429 && prueba.estado < 500,
    `cotizar en ${CIUDAD.nombre} falló (${prueba.estado}); no se vuelve a abrir la ciudad por eso`,
  );
  if (prueba.estado !== 201) {
    const abrir = () =>
      equipo('POST', '/datos/admin/viajes/ciudades', {
        servicio: 'moto',
        zona: CIUDAD,
        motivo: 'Ciudad de pruebas de Moto en Venezuela (guion de punta a punta)',
      });
    let r = await abrir();
    // En local Moto está cerrado como en producción: se abre la compuerta del país (base local).
    if (r.estado === 409 && LOCAL) {
      ok(
        await equipo('PUT', '/datos/admin/pasajeros-pais/VE/moto', {
          clave,
          abierto: true,
          solicitudMarca: 'LOCAL-0000',
          confirmo: true,
        }),
        'abrir Moto en Venezuela (solo local)',
      );
      r = await abrir();
    }
    ok(r, `abrir ${CIUDAD.nombre}`);
    // C-MODO-VISITANTE: con su estado en su propia base, lo que abre el equipo (en la central) le llega
    // en la siguiente vuelta del reloj (cada minuto en producción). La vista previa no tiene reloj
    // propio: el guion da esa vuelta.
    const vuelta = await pedir('POST', '/datos/reloj', {}, undefined, {
      'x-reloj-secreto': SECRETO,
    });
    exigir(vuelta.estado === 200, `vuelta del reloj tras abrir: ${vuelta.estado}`);
    casos.push(`el equipo abrió ${CIUDAD.nombre} con un paso del panel`);
  } else casos.push(`${CIUDAD.nombre} ya estaba abierta`);
  const pais = ok(await equipo('GET', '/datos/admin/paises/VE'), 'configuración de Venezuela');
  // El guion recarga en cada vuelta con el MISMO conductor: con el tope de la calle (20 por semana)
  // se agotaba y el guion se paraba aquí (19 nov 2026). En el sitio de pruebas el tope es el máximo.
  if (!pais.config?.recargasPuntoVentaActivas || pais.config?.recargasSemanaMax !== 200)
    ok(
      await equipo('PUT', '/datos/admin/paises/VE', {
        recargasPuntoVentaActivas: true,
        recargasSemanaMax: 200,
      }),
      'encender las recargas en puntos de venta',
    );

  // 2. El conductor se registra con la app.
  ok(await yo('PUT', '/datos/conductor/ciudad', { zonaId: CIUDAD.id }), `elegir ${CIUDAD.nombre}`);
  const papeles = ok(await yo('GET', '/datos/conductor/papeles'), 'qué papeles pide');
  exigir(papeles.ciudad.pais === 'VE', 'la ciudad del conductor no es de Venezuela');
  exigir(
    papeles.perfil.documentos.join(',') === 'licencia_moto',
    `Venezuela debería pedir solo la licencia, sin antecedentes (${papeles.perfil.documentos})`,
  );
  const moto = ok(
    await yo('POST', '/datos/conductor/vehiculos', {
      tipo: 'moto',
      marca: 'Motos Divoox',
      modelo: 'M150',
      anio: 2023,
      color: 'Negro',
      placa: `ZZ${Math.floor(Math.random() * 1e6)}`,
    }),
    'registrar la moto',
  ).id;
  for (const t of ['registro', 'seguro', 'foto_frente'])
    ok(
      await subir(`/datos/conductor/vehiculos/${moto}/documentos?tipo=${t}`, tokens.conductor),
      `subir ${t}`,
    );
  ok(await yo('POST', `/datos/conductor/vehiculos/${moto}/enviar`), 'enviar la moto a revisión');
  const docs = [];
  for (const t of ['licencia_moto'])
    docs.push(
      ok(await subir(`/datos/conductor/papeles?tipo=${t}&vence=2030-01-01`, tokens.conductor), t)
        .id,
    );
  for (const p of ['doc_frente', 'doc_reverso', 'selfie'])
    ok(await subir(`/datos/kyc/foto/${p}`, tokens.conductor), `identidad: ${p}`);
  ok(await yo('POST', '/datos/kyc/enviar', { docTipo: 'identificacion' }), 'enviar la identidad');
  casos.push(
    `el conductor eligió ${CIUDAD.nombre}, registró su moto y subió sus papeles y su identidad`,
  );

  // 3. El equipo lo aprueba desde el panel.
  const cola = ok(await equipo('GET', '/datos/admin/papeles-conductor'), 'cola de papeles');
  exigir(
    docs.every((id) => cola.documentos.some((d) => d.id === id && d.pais === 'VE')),
    'los papeles no aparecen en la cola del equipo',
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
  const veh = ok(
    await equipo('GET', '/datos/admin/vehiculos?estado=en_revision'),
    'motos por revisar',
  );
  const fila = veh.vehiculos.find((x) => x.id === moto);
  exigir(fila, 'la moto no aparece por revisar');
  for (const d of fila.documentos)
    ok(
      await equipo('PUT', `/datos/admin/vehiculos/${moto}/documentos/${d.id}`, {
        estado: 'aprobado',
        venceEn: '2030-01-01',
      }),
      'aprobar papel de la moto',
    );
  ok(
    await equipo('PUT', `/datos/admin/vehiculos/${moto}`, { estado: 'aprobado' }),
    'aprobar la moto',
  );
  ok(
    await equipo('PUT', `/datos/admin/habilitaciones/${ids.conductor}/moto`, {
      estado: 'aprobada',
    }),
    'habilitar Moto',
  );
  // El vehículo se cambia desconectado (revisor, 18 nov 2026).
  await yo('POST', '/datos/repartidor/conectar', { conectado: false });
  ok(await yo('PUT', '/datos/conductor/vehiculo-activo', { vehiculoId: moto }), 'usar la moto');
  const servicios = ok(await yo('GET', '/datos/conductor/servicios'), 'servicios del conductor');
  const sMoto = servicios.servicios.find((s) => s.servicioId === 'moto');
  exigir(sMoto?.puedeActivar, `Moto no quedó lista: falta ${sMoto?.requisitosFaltantes}`);
  casos.push('el equipo aprobó papeles, identidad, edad, moto y casco: quedó habilitado');

  // 4. Recarga en dólares en el punto de venta del equipo.
  const puntos = ok(await equipo('GET', '/datos/admin/puntos-venta'), 'puntos de venta').puntos;
  let punto = puntos.find(
    (p) => p.usuarioId === ids.equipo && p.pais === 'VE' && p.moneda === 'USD',
  );
  if (!punto)
    punto = ok(
      await equipo('POST', '/datos/admin/puntos-venta', {
        nombre: 'Equipo Divoox Venezuela (pruebas)',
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
  const codigo = ok(
    await equipo('POST', '/datos/punto-venta/codigos', { monto: RECARGA }),
    'código',
  ).codigo;
  const canje = await yo('POST', '/datos/repartidor/recargar', { codigo });
  // Si aun así llegó al tope de la semana y ya tiene saldo de sobra para los dos viajes, la vuelta
  // sigue (el tope es una regla del producto, no un fallo): se dice en los casos y no se esconde.
  const topeSemana = canje.estado === 409 && /semana/.test(String(canje.d.error ?? ''));
  if (!(topeSemana && previo >= RECARGA)) ok(canje, 'canjear la recarga');
  const recargado = await saldo();
  exigir(recargado.moneda === 'USD', `el saldo debería estar en dólares (${recargado.moneda})`);
  exigir(
    recargado.disponible === previo + (topeSemana ? 0 : RECARGA),
    'la recarga no llegó completa al saldo',
  );
  if (topeSemana)
    casos.push('AVISO: el conductor llegó al tope semanal de recargas; siguió con su saldo');
  exigir(
    recargado.carrerasAlcanzan === Math.floor(recargado.disponible / recargado.comisionTipica),
    '«te alcanza para N carreras» no cuadra',
  );
  casos.push(
    `recargó ${RECARGA} centavos de dólar; le alcanza para unas ${recargado.carrerasAlcanzan} carreras`,
  );

  // 5. Su pago móvil (se carga una vez y queda) y se conecta en la recogida.
  const cuentas = ok(
    await yo('GET', '/datos/repartidor/cuentas-cobro'),
    'cuentas de cobro',
  ).cuentas;
  if (!cuentas.some((x) => x.tipo === 'pago_movil' && x.vigente)) {
    const nueva = ok(
      await yo('POST', '/datos/repartidor/cuentas-cobro', {
        clave,
        tipo: 'pago_movil',
        banco: 'Banco de pruebas',
        titular: 'Conductor de prueba',
        identificador: '0412-0000000 · V-00000000',
      }),
      'cargar el pago móvil',
    ).cuenta;
    ok(await equipo('PATCH', `/datos/admin/cuentas-cobro/${nueva.id}`), 'confirmar el pago móvil');
  }
  ok(await yo('POST', '/datos/repartidor/terminos', { version: versionTerminos }), 'términos');
  ok(
    await yo('PUT', '/datos/conductor/preferencias', { servicioId: 'moto', activa: true }),
    'recibir Moto',
  );
  ok(await yo('POST', '/datos/repartidor/conectar', { conectado: true, ...ORIGEN }), 'conectarse');
  ok(
    await yo('POST', '/datos/repartidor/ubicacion', { lat: ORIGEN.lat, lng: ORIGEN.lng }),
    'ubicación',
  );
  // Y el conductor SIN saldo, aprobado y conectado al lado.
  exigir(
    (await interno('sin-saldo', { zonaId: CIUDAD.id })).estado === 200,
    'preparar el conductor sin saldo',
  );

  // 6. Viaje en efectivo.
  const v1 = await cotizarYPedir('efectivo');
  const s0 = ok(await sinSaldo('GET', '/datos/repartidor/saldo-prepago'), 'saldo del otro');
  exigir(
    s0.sinSaldo === true && s0.carrerasAlcanzan === 0,
    'el conductor sin saldo debería verse sin saldo',
  );
  const delOtro = ok(
    await sinSaldo('GET', '/datos/conductor/operaciones/ofertas'),
    'ofertas del otro',
  );
  exigir(
    !delOtro.ofertas.some((o) => o.operacionId === v1.id),
    'al conductor SIN saldo le llegó la oferta',
  );
  casos.push('el conductor sin saldo no recibió la oferta y su app le dice que recargue');
  const e1 = await hacerViaje(v1);
  await terminarYComprobar(v1, e1.antes, e1.comision);
  casos.push(
    `viaje en efectivo de ${v1.total} centavos de dólar terminado; la comisión de ${e1.comision} salió del saldo`,
  );

  // 7. Viaje por pago móvil: el pasajero ve los datos del conductor y él confirma «sí me llegó».
  const v2 = await cotizarYPedir('pago_movil');
  const e2 = await hacerViaje(v2);
  exigir(
    e2.vista.pagoMovil?.datos?.titular === 'Conductor de prueba',
    'el pasajero no ve el pago móvil del conductor',
  );
  const pm = ok(
    await paso(v2.id, 'pago-movil', { recibido: true, referencia: '000000' }),
    'sí me llegó',
  );
  exigir(pm.estado === 'recibido', 'el pago móvil no quedó confirmado');
  await terminarYComprobar(v2, e2.antes, e2.comision);
  const fin = ok(await pasajero('GET', `/datos/viajes/${v2.id}`), 'el viaje por pago móvil').viaje;
  exigir(fin.pagoMovil?.confirmado === 'recibido', 'el pasajero no ve el pago confirmado');
  casos.push(
    `viaje por pago móvil de ${v2.total} centavos: «sí me llegó» y la comisión salió del saldo`,
  );

  // 7b. C-SALDO-CLIENTE en vivo (26 nov 2026): el pasajero paga con su Saldo Divoox. El equipo le
  // carga saldo por el panel (con su idempotencia), y se prueban: todo con saldo (0 en mano, la
  // comisión sale una vez del prepago), la cancelación (devuelve el saldo entero), saldo parcial +
  // efectivo y saldo parcial + Pago Móvil (en mano solo el resto). El saldo del pasajero es fijo
  // (zz-mtve-c) y no se borra: se mide contra lo que tenía. Si el conductor llegó al tope diario de
  // viajes con saldo (antifraude, 10 en 24 h), eso también es el freno funcionando: se avisa y sigue.
  // C-VISTA-PREVIA-RAMA (26 nov 2026): esta parte mide la comisión del prepago, así que exige que en
  // la ciudad Moto la pague el conductor. Eso lo deja la semilla del tabulador, que en una base nueva
  // corre en el arranque siguiente a crear la ciudad (a veces a mitad de esta vuelta). Se fija aquí y
  // el «finally» lo devuelve a lo que había.
  quienPagaMotoAntes =
    ok(await equipo('GET', '/datos/admin/finanzas/quien-paga'), 'leer quién paga').reglas.find(
      (r) => r.pais === 'VE' && r.ciudad === CIUDAD.id && r.servicio === 'moto',
    )?.valor ?? 'del_pais';
  ok(
    await equipo('PUT', '/datos/admin/finanzas/quien-paga', {
      pais: 'VE',
      ciudad: CIUDAD.id,
      servicio: 'moto',
      valor: 'conductor',
    }),
    'Moto en la ciudad la paga el conductor',
  );
  await saldoDivooxEnVivo();

  // 8. C-QUIEN-PAGA-VIAJES: la palanca, en la ciudad de la vuelta (el resto del país no se toca), con
  // la app de hoy (que muestra la tarifa de servicio aparte). Un viaje por valor, de punta a punta.
  // C-QUIEN-PAGA-SERVICIO: la regla de Moto de la ciudad manda sobre la de todos (en El Vigía la
  // semilla del tabulador la deja en «conductor»): la palanca se mueve en la de Moto y al final vuelve
  // a lo que había (nunca se borra la regla del tabulador).
  for (const valor of ['cliente', 'mitad']) {
    ok(
      await equipo('PUT', '/datos/admin/finanzas/quien-paga', {
        pais: 'VE',
        ciudad: CIUDAD.id,
        servicio: 'moto',
        valor,
      }),
      `palanca en «${valor}»`,
    );
    const cot = ok(
      await pasajero('POST', '/datos/viajes/cotizar', {
        servicio: 'moto',
        origen: ORIGEN,
        destino: DESTINO,
        tarifaServicio: true,
      }),
      `cotizar con la palanca en «${valor}»`,
    ).cotizacion;
    // Vale de día y de noche: el precio del viaje sale del desglose del servidor, que ya trae la
    // tarifa nocturna (C-RECARGO-NOCHE); la comisión y la tarifa de servicio se calculan sobre él.
    const precio = cot.desglose.precioViaje;
    const comision = Math.round(precio / 10);
    const tarifa = valor === 'cliente' ? comision : Math.floor(comision / 2);
    exigir(
      cot.quienPaga === valor && cot.tarifaServicio === tarifa && cot.total === precio + tarifa,
      `«${valor}»: el pasajero debía ver ${precio} + ${tarifa} y ve ${cot.total} (tarifa ${cot.tarifaServicio})`,
    );
    const v = ok(
      await pasajero('POST', '/datos/viajes', { cotizacionId: cot.id, metodoPago: 'efectivo' }),
      `pedir con la palanca en «${valor}»`,
    ).viaje;
    const vv = { id: v.id, total: cot.total };
    const oferta = ok(
      await yo('GET', '/datos/conductor/operaciones/ofertas'),
      'ofertas',
    ).ofertas.find((o) => o.operacionId === v.id);
    exigir(
      oferta &&
        oferta.tarifaServicio === tarifa &&
        oferta.comisionDivoox === comision &&
        oferta.gananciaCentavos === cot.total - comision,
      `«${valor}»: la oferta del conductor no cuadra (${JSON.stringify(oferta ?? null).slice(0, 200)})`,
    );
    const e = await hacerViaje(vv, comision);
    await terminarYComprobar(vv, e.antes, comision);
    casos.push(
      `palanca «${valor}»${cot.recargoNoche ? ` (de noche, +${cot.recargoNoche.pb / 100} %)` : ' (de día)'}: el pasajero pagó ${cot.total} (viaje ${precio} + tarifa ${tarifa}); el conductor se quedó ${cot.total - comision} y su saldo entregó ${comision} a Divoox`,
    );
  }

  const salud = saludDelGuion(await pedir('GET', '/datos/salud'));
  exigir(salud.piezas?.servicios === 'ok', `salud servicios: ${salud.piezas?.servicios}`);
  exigir(salud.piezas?.viajes === 'ok', `salud viajes: ${salud.piezas?.viajes}`);
  casos.push('la salud de servicios y viajes sigue en verde');
} finally {
  // C-QUIEN-PAGA-VIAJES: Moto en la ciudad de la vuelta vuelve a lo que tenía antes de la palanca.
  if (quienPagaMotoAntes) {
    const vuelta = await equipo('PUT', '/datos/admin/finanzas/quien-paga', {
      pais: 'VE',
      ciudad: CIUDAD.id,
      servicio: 'moto',
      valor: quienPagaMotoAntes,
    }).catch((e) => ({ estado: 0, d: { error: e.message } }));
    if (!(vuelta.estado >= 200 && vuelta.estado < 300)) {
      console.error(
        `LA LIMPIEZA FALLÓ: quién paga Moto no volvió a «${quienPagaMotoAntes}»: ${vuelta.estado} ${vuelta.d.error ?? ''}`,
      );
      process.exitCode = 1;
    }
  }
  await cerrarColgados().catch(() => null);
  const l = await interno('limpiar');
  // C-GUIONES-LIMPIEZA-DICE: una limpieza a medias pone el paso en rojo.
  if (l.d.ok) casos.push('nadie quedó conectado ni con sesión');
  else {
    console.error(`LA LIMPIEZA FALLÓ: ${l.estado} ${l.d.error ?? JSON.stringify(l.d)}`);
    process.exitCode = 1;
  }
}
if (!LOCAL) {
  // Producción, solo lectura: Moto no puede aparecer disponible.
  const prod = await (await fetch('https://divoox.com/datos/servicios')).json();
  const motoProd = prod.servicios?.find((s) => s.id === 'moto');
  exigir(
    motoProd && motoProd.estado !== 'disponible',
    'PELIGRO: Moto aparece disponible en producción',
  );
  casos.push(`en producción Moto sigue «${motoProd.estado}»`);
}
const cuenta = await pedir('POST', '/datos/interno/diagnostico/vuelta', { id: VUELTA }, undefined, {
  'x-reloj-secreto': SECRETO,
});
console.log(
  JSON.stringify({ ok: !process.exitCode, vuelta: VUELTA, filas: cuenta.d, casos }, null, 2),
);
