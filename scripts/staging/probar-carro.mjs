#!/usr/bin/env node
import { pedirConReintento } from './pedirConReintento.mjs';
import { cerrarAlFinal, cerrarColgados } from './cerrarColgados.mjs';
import { saludDelGuion } from './saludGuion.mjs';
import { ubicarEnElPaso } from './ubicarEnElPaso.mjs';
// Divoox Carro de punta a punta (C-CARRO-GUION, 14 nov 2026) — Venezuela y EE. UU. Hermano de
// probar-moto-venezuela.mjs: pide por la API, como las apps y el panel,
//   El Vigía (VE-MER-ELVIGIA): el equipo abre Carro si hace falta → el taxista con saldo recarga en
//   el punto de venta del equipo → Carro en EFECTIVO y Carro por PAGO MÓVIL («sí me llegó»), con la
//   comisión del 10 % apartada al aceptar y descontada del saldo al terminar → una reserva para dentro
//   de dos horas (C-VIAJE-PROGRAMADO) que se cancela gratis;
//   Detroit (US-MI-DETROIT): Carro con TARJETA DE PRUEBA de Stripe (pm_card_visa, clave pública de
//   PRUEBA), el aviso firmado de Stripe lo pasa a buscar conductor, se cobra al terminar y propina.
// Cuentas FIJAS que se reutilizan (zz-car-…): el saldo y el libro no se borran nunca. Cuenta sus
// filas con la vuelta de pruebas (x-vuelta-pruebas) y respeta su presupuesto. Nunca escribe en
// producción. Sin clave pública de PRUEBA (local sin Stripe), la parte de Detroit se salta y se dice.
// Uso:
//   URL_PRUEBAS=https://staging.tumbite.com RELOJ_SECRETO=… node scripts/staging/probar-carro.mjs
//   URL_PRUEBAS=http://localhost:8791 RELOJ_SECRETO=… node scripts/staging/probar-carro.mjs (local)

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
const VUELTA = process.env.VUELTA_PRUEBAS ?? `carro-${Date.now().toString(36)}`;
const RECARGA = 500; // centavos de dólar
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
const exigir = (cond, texto) => {
  if (!cond) throw new Error(texto);
};
const ok = (r, que) => {
  exigir(r.estado >= 200 && r.estado < 300, `${que}: ${r.estado} ${r.d.error ?? ''}`);
  return r.d;
};
const interno = (ruta, cuerpo = {}) =>
  pedir('POST', `/datos/interno/diagnostico/carro/${ruta}`, cuerpo, undefined, {
    'x-reloj-secreto': SECRETO,
  });
const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms));

const armado = await interno('armar');
exigir(armado.estado === 200, `armar: ${armado.estado} ${armado.d.error ?? ''}`);
const { tokens, ids, clave, versionTerminos, elVigia, detroit } = armado.d;
const equipo = (m, r, c) => pedir(m, r, c, tokens.equipo);
const pasajero = (m, r, c, cab) => pedir(m, r, c, tokens.cliente, cab);
const taxistaVe = (m, r, c) => pedir(m, r, c, tokens.conductorVe);
const taxistaUs = (m, r, c) => pedir(m, r, c, tokens.conductorUs);
// C-VIAJE-DESTINO: el conductor queda en la recogida o en el destino antes de su paso.
const paso = async (...a) => {
  await ubicarEnElPaso(interno, a[1], a[2]);
  return pasoSinLugar(...a);
};
const pasoSinLugar = (token, op, nombre, cuerpo = {}) =>
  pedir('POST', `/datos/conductor/operaciones/${op}/${nombre}`, cuerpo, token, {
    'idempotency-key': `car-${nombre}-${++n}-${VUELTA}`.slice(0, 80),
  });
const ORIGEN_VE = { lat: elVigia.lat, lng: elVigia.lng, direccion: 'Plaza Bolívar de El Vigía' };
const DESTINO_VE = { lat: 8.624, lng: -71.672, direccion: 'Aeropuerto de El Vigía' };
const ORIGEN_US = { lat: detroit.lat, lng: detroit.lng, direccion: 'Campus Martius' };
const DESTINO_US = { lat: 42.36, lng: -83.07, direccion: 'Midtown Detroit' };
const saldo = async () => ok(await taxistaVe('GET', '/datos/repartidor/saldo-prepago'), 'saldo');

/** C-GUIONES-CIERRAN-COLGADOS: lo que dejó abierto una vuelta cortada se cierra por la API. */
const cerrarLoAbierto = () =>
  cerrarColgados({
    pedir,
    vuelta: VUELTA,
    pasajeros: [{ token: tokens.cliente }],
    conductores: [
      { nombre: 'el Autodriver de El Vigía', token: tokens.conductorVe },
      { nombre: 'el Autodriver de Detroit', token: tokens.conductorUs },
    ],
  });

/**
 * C-GUIONES-CIERRAN-COLGADOS: con CORTAR_EN=parada la vuelta muere detenida en una parada, sin limpiar
 * nada, como cuando un empuje nuevo cancela la corrida. La vuelta siguiente tiene que levantarse sola.
 */
function cortarSiToca(punto) {
  if (process.env.CORTAR_EN !== punto) return;
  console.log(`CORTE A PROPÓSITO en «${punto}»: el viaje queda abierto, sin limpiar`);
  process.exit(0);
}

async function cotizar(origen, destino) {
  return ok(
    await pasajero('POST', '/datos/viajes/cotizar', { servicio: 'carro', origen, destino }),
    'cotizar Carro',
  ).cotizacion;
}

/** Acepta, llega, el pasajero da su código, empieza y termina; devuelve lo que cobró. */
/**
 * Espera la oferta del taxista. El reloj del sitio de pruebas está en pausa (C-RELOJ-PRUEBAS-PAUSA):
 * la oferta sale al pedir y cada vez que el pasajero consulta su viaje. Si no llega a la primera, se
 * consulta como pasajero (redespacha) hasta un tope, y si nunca llega se dice qué se vio.
 */
async function esperarOferta(token, id) {
  let ultimo = null;
  for (let i = 0; i < 12; i++) {
    ultimo = ok(
      await pedir('GET', '/datos/conductor/operaciones/ofertas', undefined, token),
      'ofertas',
    ).ofertas;
    if (ultimo.some((o) => o.operacionId === id)) {
      if (i > 0) console.error(`traza: la oferta llegó en el intento ${i + 1}`);
      return;
    }
    await pasajero('GET', `/datos/viajes/${id}`);
    await esperar(2500);
  }
  const viaje = (await pasajero('GET', `/datos/viajes/${id}`)).d.viaje;
  // Lo que ve el taxista de sí mismo, para saber por qué el despacho no lo eligió.
  const [estado, servicios, comida] = await Promise.all([
    pedir('GET', '/datos/repartidor/estado', undefined, token),
    pedir('GET', '/datos/conductor/servicios', undefined, token),
    pedir('GET', '/datos/repartidor/ofertas', undefined, token),
  ]);
  console.error(
    `traza: estado ${JSON.stringify(estado.d).slice(0, 600)}\ntraza: servicios ${JSON.stringify(
      (servicios.d.servicios ?? []).find((x) => x.servicioId === 'carro'),
    )}\ntraza: ofertas de comida ${JSON.stringify(comida.d).slice(0, 300)}`,
  );
  throw new Error(
    `la oferta no le llegó al taxista: viaje ${viaje?.estado ?? '?'}; ofertas del taxista: ${JSON.stringify((ultimo ?? []).map((o) => o.operacionId))}`,
  );
}

async function hacerViaje(token, id, total, origen) {
  await esperarOferta(token, id);
  ok(await paso(token, id, 'aceptar'), 'aceptar');
  ok(
    await pedir('POST', '/datos/repartidor/ubicacion', { lat: origen.lat, lng: origen.lng }, token),
    'ubicación en la recogida',
  );
  ok(await paso(token, id, 'llegue'), 'llegué');
  const vista = ok(await pasajero('GET', `/datos/viajes/${id}`), 'el pasajero ve su viaje').viaje;
  if (vista.pin) ok(await paso(token, id, 'iniciar', { pin: vista.pin }), 'iniciar con el código');
  else ok(await paso(token, id, 'iniciar'), 'iniciar');
  const fin = ok(await paso(token, id, 'terminar'), 'terminar');
  exigir(fin.totalFinal === total, `se cobra ${fin.totalFinal} y la cotización era ${total}`);
  return vista;
}

try {
  await cerrarLoAbierto();

  // ---------------------------------------------------------------- 1. El Vigía (Venezuela)
  const prueba = await pasajero('POST', '/datos/viajes/cotizar', {
    servicio: 'carro',
    origen: ORIGEN_VE,
    destino: DESTINO_VE,
  });
  if (prueba.estado !== 201) {
    const abrir = () =>
      equipo('POST', '/datos/admin/viajes/ciudades', {
        servicio: 'carro',
        zona: {
          id: elVigia.id,
          nombre: elVigia.nombre,
          lat: elVigia.lat,
          lng: elVigia.lng,
          radioKm: elVigia.radioKm,
          zonaHoraria: elVigia.zonaHoraria,
        },
        motivo: 'Carro de pruebas en El Vigía (guion de punta a punta)',
      });
    let r = await abrir();
    if (r.estado === 409 && LOCAL) {
      ok(
        await equipo('PUT', '/datos/admin/pasajeros-pais/VE/carro', {
          clave,
          abierto: true,
          solicitudMarca: 'LOCAL-0000',
          confirmo: true,
        }),
        'abrir Carro en Venezuela (solo local)',
      );
      r = await abrir();
    }
    ok(r, 'abrir Carro en El Vigía');
    casos.push('el equipo abrió Carro en El Vigía con un paso del panel');
  } else casos.push('Carro ya estaba abierto en El Vigía');
  ok(await interno('conductor', { quien: 've', ...ORIGEN_VE }), 'taxista de El Vigía listo');
  ok(
    await taxistaVe('POST', '/datos/repartidor/terminos', { version: versionTerminos }),
    'términos',
  );

  // Recarga en el punto de venta del equipo (en dólares).
  const pais = ok(await equipo('GET', '/datos/admin/paises/VE'), 'configuración de Venezuela');
  if (!pais.config?.recargasPuntoVentaActivas)
    ok(
      await equipo('PUT', '/datos/admin/paises/VE', { recargasPuntoVentaActivas: true }),
      'encender las recargas en puntos de venta',
    );
  const puntos = ok(await equipo('GET', '/datos/admin/puntos-venta'), 'puntos de venta').puntos;
  let punto = puntos.find(
    (p) => p.usuarioId === ids.equipo && p.pais === 'VE' && p.moneda === 'USD',
  );
  if (!punto)
    punto = ok(
      await equipo('POST', '/datos/admin/puntos-venta', {
        nombre: 'Equipo Divoox Venezuela (guion de Carro)',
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
        comprobante: `carro-${VUELTA}`.slice(0, 60),
      }),
      'fondo del punto',
    );
  const previo = (await saldo()).disponible;
  const codigo = ok(
    await equipo('POST', '/datos/punto-venta/codigos', { monto: RECARGA }),
    'código de recarga',
  ).codigo;
  ok(await taxistaVe('POST', '/datos/repartidor/recargar', { codigo }), 'canjear la recarga');
  exigir((await saldo()).disponible === previo + RECARGA, 'la recarga no llegó completa');
  casos.push(`el taxista de El Vigía recargó ${RECARGA} centavos de dólar`);

  // Su pago móvil (se carga una vez y queda).
  const cuentas = ok(await taxistaVe('GET', '/datos/repartidor/cuentas-cobro'), 'cuentas').cuentas;
  // El titular que ve el pasajero es el de la cuenta vigente (la cuenta fija puede venir de otro guion).
  let titularPm = cuentas.find((x) => x.tipo === 'pago_movil' && x.vigente)?.titular;
  if (!cuentas.some((x) => x.tipo === 'pago_movil' && x.vigente)) {
    const nueva = ok(
      await taxistaVe('POST', '/datos/repartidor/cuentas-cobro', {
        clave,
        tipo: 'pago_movil',
        banco: 'Banco de pruebas',
        titular: 'Autodriver de prueba',
        identificador: '0412-0000000 · V-00000000',
      }),
      'cargar el pago móvil',
    ).cuenta;
    ok(await equipo('PATCH', `/datos/admin/cuentas-cobro/${nueva.id}`), 'confirmar el pago móvil');
    titularPm = 'Autodriver de prueba';
  }

  for (const metodoPago of ['efectivo', 'pago_movil']) {
    const cot = await cotizar(ORIGEN_VE, DESTINO_VE);
    exigir(cot.moneda === 'USD', `El Vigía cotiza en dólares (${cot.moneda})`);
    exigir(cot.metodosPago.includes(metodoPago), `${metodoPago} no está entre los métodos`);
    const v = ok(
      await pasajero('POST', '/datos/viajes', { cotizacionId: cot.id, metodoPago }),
      `pedir Carro en ${metodoPago}`,
    ).viaje;
    const antes = await saldo();
    const comision = Math.round(cot.total / 10);
    await esperarOferta(tokens.conductorVe, v.id);
    ok(await paso(tokens.conductorVe, v.id, 'aceptar'), 'aceptar');
    exigir(
      (await saldo()).reservado === comision,
      `al aceptar se debían apartar ${comision} de comisión`,
    );
    ok(
      await taxistaVe('POST', '/datos/repartidor/ubicacion', {
        lat: ORIGEN_VE.lat,
        lng: ORIGEN_VE.lng,
      }),
      'ubicación',
    );
    ok(await paso(tokens.conductorVe, v.id, 'llegue'), 'llegué');
    const vista = ok(
      await pasajero('GET', `/datos/viajes/${v.id}`),
      'el pasajero ve su viaje',
    ).viaje;
    // C-VIAJE-SIN-PIN: el pasajero no encendió su código: el viaje nace sin él.
    exigir(!vista.pin && vista.pinRequerido === false, 'el viaje de Carro nació con código');
    ok(
      await paso(tokens.conductorVe, v.id, 'iniciar', vista.pin ? { pin: vista.pin } : {}),
      'iniciar',
    );
    if (metodoPago === 'pago_movil') {
      exigir(
        Boolean(titularPm) && vista.pagoMovil?.datos?.titular === titularPm,
        'no se ve el pago móvil',
      );
      const pm = ok(
        await paso(tokens.conductorVe, v.id, 'pago-movil', {
          recibido: true,
          referencia: '000000',
        }),
        'sí me llegó',
      );
      exigir(pm.estado === 'recibido', 'el pago móvil no quedó confirmado');
    }
    const fin = ok(await paso(tokens.conductorVe, v.id, 'terminar'), 'terminar');
    exigir(
      fin.totalFinal === cot.total,
      `se cobró ${fin.totalFinal} y la cotización era ${cot.total}`,
    );
    const despues = await saldo();
    exigir(
      despues.disponible === antes.disponible - comision && despues.reservado === 0,
      `la comisión no salió bien del saldo (${antes.disponible} → ${despues.disponible}, comisión ${comision})`,
    );
    casos.push(
      `Carro en ${metodoPago} de ${cot.total} centavos de dólar; la comisión de ${comision} salió del saldo`,
    );
  }

  // Una reserva para dentro de dos horas y su cancelación gratis (C-VIAJE-PROGRAMADO).
  const cotR = await cotizar(ORIGEN_VE, DESTINO_VE);
  const reserva = ok(
    await pasajero('POST', '/datos/viajes', {
      cotizacionId: cotR.id,
      metodoPago: 'efectivo',
      programadoPara: new Date(Date.now() + 2 * 3_600_000).toISOString(),
    }),
    'reservar Carro para dentro de dos horas',
  );
  exigir(reserva.programado === true, 'la reserva no quedó programada');
  const lista = ok(await pasajero('GET', '/datos/viajes/programados'), 'mis viajes programados');
  exigir(
    lista.programados.some((p) => p.id === reserva.viaje.id && p.total === cotR.total),
    'la reserva no aparece con su precio fijo',
  );
  const cancelada = ok(
    await pasajero('POST', `/datos/viajes/programados/${reserva.viaje.id}/cancelar`, {}),
    'cancelar la reserva',
  );
  exigir(cancelada.cargo === 0, 'cancelar con dos horas de anticipo debía ser gratis');
  casos.push('reserva de Carro para dentro de dos horas con precio fijo, cancelada gratis');

  // ---------------------------------------------------------------- 1b. Fase 2 de Carro (14 nov 2026)
  // C-CARRO-CATEGORIAS, C-CARRO-DINAMICA y C-VIAJE-PARADAS, por la API como las apps y el panel: la
  // ciudad ofrece Comfort y admite tarifa dinámica; el carro del taxista queda Comfort; un viaje
  // Comfort con una parada y la tarifa dinámica fijada a mano; el pasajero agrega otra parada en el
  // camino (ve el precio y lo confirma); el taxista hace una y salta la otra; la comisión sigue al precio.
  const PARADA_1 = { lat: 8.6195, lng: -71.6585, direccion: 'Terminal de pasajeros de El Vigía' };
  const PARADA_2 = { lat: 8.6262, lng: -71.6612, direccion: 'Farmacia del centro de El Vigía' };
  const dinamica = (cuerpo) =>
    equipo('PUT', `/datos/admin/viajes/dinamica/carro/${elVigia.id}`, cuerpo);
  const tarifas = ok(await equipo('GET', '/datos/admin/viajes'), 'tarifas').tarifas;
  const actual = tarifas.find((t) => t.servicio === 'carro' && t.zona === elVigia.id);
  exigir(actual, 'El Vigía no tiene tarifa de Carro');
  if (!actual.comfortPb || !actual.premiumPb || (actual.topeDinamicoPb ?? 10_000) < 15_000) {
    const {
      base,
      porKm,
      porMinuto,
      minimo,
      esperaGratisS,
      porMinutoEspera,
      cancelacionGratisS,
      cargoCancelacion,
      cargoNoSePresento,
      redondeo,
      cargoFijo,
      factorCallePb,
      velocidadKmh,
      xlPb,
    } = actual;
    ok(
      await equipo('POST', '/datos/admin/viajes/tarifas', {
        servicio: 'carro',
        zona: elVigia.id,
        tarifa: {
          base,
          porKm,
          porMinuto,
          minimo,
          esperaGratisS,
          porMinutoEspera,
          cancelacionGratisS,
          cargoCancelacion,
          cargoNoSePresento,
          redondeo,
          cargoFijo,
          factorCallePb,
          velocidadKmh,
          ...(xlPb ? { xlPb } : {}),
          comfortPb: 13_000,
          premiumPb: 18_000,
          topeDinamicoPb: 15_000,
          esperaParadaGratisS: 120,
        },
        dePrueba: true,
        motivo: 'Fase 2 de Carro: Comfort, Premium y tarifa dinámica hasta 1,5 (sitio de pruebas)',
      }),
      'tarifa de Carro con categorías y tope dinámico',
    );
    casos.push('El Vigía ofrece Carro Comfort y Premium y admite tarifa dinámica hasta 1,5');
  }
  const carro = ok(
    await taxistaVe('GET', '/datos/conductor/vehiculos'),
    'vehículos del taxista',
  ).vehiculos.find((v) => v.tipo === 'carro' && v.estado === 'aprobado');
  exigir(carro, 'el taxista de El Vigía no tiene un carro aprobado');
  if (carro.categoria !== 'comfort')
    ok(
      await equipo('PUT', `/datos/admin/vehiculos/${carro.id}/categoria`, {
        categoria: 'comfort',
        motivo: 'Fase 2 de Carro: el carro de prueba cumple Comfort',
      }),
      'poner el carro en Comfort',
    );
  // Un Premium no se le ofrece a un carro Comfort: la cotización existe, pero nadie lo toma.
  ok(
    await dinamica({
      modo: 'manual',
      multiplicadorPb: 12_000,
      minutos: 10,
      motivo: 'Guion de Carro',
    }),
    'fijar la tarifa dinámica en 1,2',
  );
  exigir(
    (await dinamica({ modo: 'manual', multiplicadorPb: 20_000, minutos: 10, motivo: 'De más' }))
      .estado === 422,
    'un multiplicador por encima del tope debía rechazarse',
  );
  const normal = await cotizar(ORIGEN_VE, DESTINO_VE);
  const cotF = ok(
    await pasajero('POST', '/datos/viajes/cotizar', {
      servicio: 'carro',
      categoria: 'comfort',
      origen: ORIGEN_VE,
      paradas: [PARADA_1],
      destino: DESTINO_VE,
    }),
    'cotizar Comfort con una parada',
  ).cotizacion;
  exigir(
    cotF.multiplicadorPb === 12_000,
    `la tarifa dinámica debía ser 1,2 (${cotF.multiplicadorPb})`,
  );
  exigir(cotF.desglose.dinamico > 0, 'el desglose no trae el recargo dinámico');
  exigir(cotF.total > normal.total, 'Comfort con parada debía costar más que Carro directo');
  exigir(
    (cotF.opciones ?? []).some((o) => o.categoria === 'comfort' && o.total === cotF.total),
    'la cotización no trae el precio de cada categoría',
  );
  exigir(
    (
      await pasajero('POST', '/datos/viajes/cotizar', {
        servicio: 'carro',
        origen: ORIGEN_VE,
        paradas: [PARADA_1, PARADA_2, PARADA_1],
        destino: DESTINO_VE,
      })
    ).estado === 422,
    'tres paradas en Venezuela debían rechazarse (máximo 2)',
  );
  const vF = ok(
    await pasajero('POST', '/datos/viajes', { cotizacionId: cotF.id, metodoPago: 'efectivo' }),
    'pedir Comfort con parada',
  ).viaje;
  const antesF = await saldo();
  await esperarOferta(tokens.conductorVe, vF.id);
  const oferta = ok(
    await taxistaVe('GET', '/datos/conductor/operaciones/ofertas'),
    'ofertas',
  ).ofertas.find((o) => o.operacionId === vF.id);
  exigir(
    oferta?.categoria === 'comfort' &&
      oferta.multiplicadorPb === 12_000 &&
      oferta.paradas?.length === 1,
    `la oferta no dice categoría, tarifa dinámica y paradas: ${JSON.stringify(oferta)}`,
  );
  ok(await paso(tokens.conductorVe, vF.id, 'aceptar'), 'aceptar');
  exigir(
    (await saldo()).reservado === Math.round(cotF.total / 10),
    'al aceptar se debía apartar la comisión del precio con parada',
  );
  ok(await taxistaVe('POST', '/datos/repartidor/ubicacion', ORIGEN_VE), 'ubicación');
  ok(await paso(tokens.conductorVe, vF.id, 'llegue'), 'llegué');
  const vistaF = ok(
    await pasajero('GET', `/datos/viajes/${vF.id}`),
    'el pasajero ve su viaje',
  ).viaje;
  exigir(
    vistaF.paradas?.length === 1 && vistaF.categoria === 'comfort',
    'el viaje no trae su parada',
  );
  ok(
    await paso(tokens.conductorVe, vF.id, 'iniciar', vistaF.pin ? { pin: vistaF.pin } : {}),
    'iniciar',
  );
  // El pasajero agrega otra parada en el camino: primero ve el precio, después confirma.
  const cambiar = (cuerpo) => pasajero('POST', `/datos/viajes/${vF.id}/paradas`, cuerpo);
  const vistaCambio = ok(
    await cambiar({ paradas: [PARADA_1, PARADA_2] }),
    'ver el precio nuevo',
  ).cambio;
  exigir(
    vistaCambio.aplicado === false && vistaCambio.totalNuevo > cotF.total,
    'la vista del cambio debía subir el precio sin aplicarlo',
  );
  exigir(
    (await cambiar({ paradas: [PARADA_1, PARADA_2], confirmar: true, totalVisto: 1 })).estado ===
      409,
    'confirmar con un precio que no es el del servidor debía rechazarse',
  );
  ok(
    await cambiar({
      paradas: [PARADA_1, PARADA_2],
      confirmar: true,
      totalVisto: vistaCambio.totalNuevo,
    }),
    'confirmar la parada nueva',
  );
  exigir(
    (await saldo()).reservado === Math.round(vistaCambio.totalNuevo / 10),
    'la comisión apartada no siguió al precio nuevo',
  );
  exigir(
    (await paso(tokens.conductorVe, vF.id, 'terminar')).estado === 409,
    'con paradas por hacer no se debía poder terminar',
  );
  const paradasAhora = ok(
    await taxistaVe('GET', '/datos/conductor/operaciones/actual'),
    'el viaje del taxista',
  ).operacion.paradas;
  const [primera, segunda] = paradasAhora;
  exigir(primera && segunda, 'el taxista no ve las dos paradas');
  exigir(
    (await paso(tokens.conductorVe, vF.id, `paradas/${primera.orden}/llegue`)).estado === 409,
    'lejos de la parada no debía poder marcar que llegó',
  );
  // El taxista «maneja» hasta la parada (por la app no se puede saltar: se descarta como GPS falso).
  ok(await interno('mover', { quien: 've', ...PARADA_1 }), 'el taxista llega a la parada');
  ok(
    await paso(tokens.conductorVe, vF.id, `paradas/${primera.orden}/llegue`),
    'llegué a la parada',
  );
  cortarSiToca('parada');
  ok(await paso(tokens.conductorVe, vF.id, `paradas/${primera.orden}/seguir`), 'seguir el viaje');
  const salto = ok(
    await paso(tokens.conductorVe, vF.id, `paradas/${segunda.orden}/saltar`),
    'saltar la segunda parada',
  );
  exigir(
    salto.cambio.totalNuevo <= vistaCambio.totalNuevo,
    'saltar una parada no debía subir el precio',
  );
  const finF = ok(await paso(tokens.conductorVe, vF.id, 'terminar'), 'terminar');
  exigir(
    finF.totalFinal === salto.cambio.totalNuevo,
    `se cobró ${finF.totalFinal} y el precio con una parada era ${salto.cambio.totalNuevo}`,
  );
  const despuesF = await saldo();
  const comisionF = Math.round(salto.cambio.totalNuevo / 10);
  exigir(
    despuesF.disponible === antesF.disponible - comisionF && despuesF.reservado === 0,
    `la comisión del viaje con paradas no salió bien (${antesF.disponible} → ${despuesF.disponible}, comisión ${comisionF})`,
  );
  ok(
    await dinamica({ modo: 'auto', motivo: 'Guion de Carro: fin' }),
    'tarifa dinámica en automática',
  );
  exigir(
    (await cotizar(ORIGEN_VE, DESTINO_VE)).multiplicadorPb === 10_000,
    'en automática y sin demanda el precio debía volver a normal',
  );
  casos.push(
    `Carro Comfort con tarifa dinámica 1,2 y paradas: una hecha, una agregada en el camino y saltada; se cobraron ${finF.totalFinal} y la comisión de ${comisionF} salió del saldo`,
  );

  // ---------------------------------------------------------------- 2. Detroit (EE. UU.)
  // C-CARRO-GUION-ZONA: el taxista queda en la zona que de verdad cotiza el viaje y EN el punto de
  // recogida, y además manda su ubicación como la app. En el sitio de pruebas US-MI-DETROIT ya
  // existía con su centro a unos 21 km de Campus Martius: ponerlo en el centro de la zona lo dejaba
  // fuera de los 15 km del despacho y la oferta nunca le llegaba (14 nov 2026).
  const cotZona = await cotizar(ORIGEN_US, DESTINO_US);
  const listoUs = ok(
    await interno('conductor', { quien: 'us', zonaId: cotZona.zona?.id, ...ORIGEN_US }),
    'taxista de Detroit listo',
  );
  casos.push(`Detroit cotiza en la zona ${listoUs.zonaId}; el taxista quedó ahí`);
  ok(
    await taxistaUs('POST', '/datos/repartidor/ubicacion', {
      lat: ORIGEN_US.lat,
      lng: ORIGEN_US.lng,
    }),
    'ubicación del taxista de Detroit',
  );

  ok(
    await taxistaUs('POST', '/datos/repartidor/terminos', { version: versionTerminos }),
    'términos',
  );
  const cotUs = await cotizar(ORIGEN_US, DESTINO_US);
  exigir(cotUs.moneda === 'USD', 'Detroit cotiza en dólares');
  if (!cotUs.metodosPago.includes('tarjeta')) {
    casos.push('Detroit sin tarjeta en este sitio: se salta la parte con tarjeta');
  } else {
    const pedido = ok(
      await pasajero('POST', '/datos/viajes', { cotizacionId: cotUs.id, metodoPago: 'tarjeta' }),
      'pedir Carro con tarjeta',
    );
    const id = pedido.viaje.id;
    const pago = pedido.pago ?? {};
    if (LOCAL || !String(pago.clavePublica ?? '').startsWith('pk_test_')) {
      await pasajero(
        'POST',
        `/datos/viajes/${id}/cancelar`,
        {},
        {
          'idempotency-key': `car-cancelar-us-${VUELTA}`.slice(0, 80),
        },
      );
      exigir(LOCAL, 'PARADA: la clave pública no es de PRUEBA.');
      casos.push('local sin Stripe de prueba: la parte con tarjeta se salta');
    } else {
      const pi = String(pago.clientSecret).split('_secret_')[0];
      const conf = await fetch(`https://api.stripe.com/v1/payment_intents/${pi}/confirm`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          key: pago.clavePublica,
          client_secret: pago.clientSecret,
          payment_method: 'pm_card_visa',
          return_url: `${URL_PRUEBAS}/ride`,
        }),
      });
      const cj = await conf.json();
      exigir(
        conf.ok && cj.status === 'requires_capture',
        `Stripe (prueba) no autorizó: ${conf.status} ${cj.error?.message ?? cj.status}`,
      );
      let estado = '';
      for (let i = 0; i < 20 && estado !== 'buscando'; i++) {
        await esperar(3000);
        estado = (await pasajero('GET', `/datos/viajes/${id}`)).d.viaje?.estado ?? '';
      }
      exigir(estado === 'buscando', `el aviso de Stripe no pasó el viaje a buscar (${estado})`);
      casos.push('la tarjeta de prueba quedó autorizada y el aviso firmado lo pasó a buscar');
      await hacerViaje(tokens.conductorUs, id, cotUs.total, ORIGEN_US);
      casos.push(`Carro en Detroit con tarjeta: se cobró ${cotUs.total} centavos al terminar`);
      const propina = await pasajero('POST', `/datos/viajes/${id}/propina`, { centavos: 200 });
      exigir(propina.estado === 200 || propina.estado === 201, `propina: ${propina.estado}`);
      casos.push('propina de 2 dólares cobrada con la tarjeta guardada');
    }
  }

  const salud = saludDelGuion(await pedir('GET', '/datos/salud'));
  exigir(salud.piezas?.viajes === 'ok', `salud viajes: ${salud.piezas?.viajes}`);
  casos.push('la salud de viajes sigue en verde');
} finally {
  await cerrarAlFinal(cerrarLoAbierto);
  const l = await interno('limpiar');
  // C-GUIONES-LIMPIEZA-DICE: una limpieza a medias pone el paso en rojo.
  if (l.d.ok) casos.push('nadie quedó conectado ni con sesión');
  else {
    console.error(`LA LIMPIEZA FALLÓ: ${l.estado} ${l.d.error ?? JSON.stringify(l.d)}`);
    process.exitCode = 1;
  }
}
const cuenta = await pedir('POST', '/datos/interno/diagnostico/vuelta', { id: VUELTA }, undefined, {
  'x-reloj-secreto': SECRETO,
});
console.log(
  JSON.stringify({ ok: !process.exitCode, vuelta: VUELTA, filas: cuenta.d, casos }, null, 2),
);
