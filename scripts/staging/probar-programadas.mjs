#!/usr/bin/env node
// Carreras programadas con aceptación anticipada (C-PROGRAMADA-ANTICIPADA, 17 dic 2026) — todos los
// países; aquí, Moto en la ciudad de pruebas de Venezuela (El Vigía). Hace por la API, como las apps,
// el camino entero:
//   el pasajero programa una Moto para dentro de tres horas → la tarea del reloj la ofrece → el
//   conductor ve la oferta de 60 s con el día, la hora y el precio fijo → el conductor SIN saldo no
//   puede tomarla → el conductor la toma y su comisión queda apartada → el otro ya no puede → el
//   pasajero ve quién lo busca (nombre, vehículo, placa) → la carrera sale en «Tu agenda» → el
//   pasajero cancela gratis y la comisión vuelve → otra programada: la toma desde «Carreras
//   programadas», la suelta con tiempo (sin falta, comisión devuelta) y ya no puede volver a tomarla.
// Usa las cuentas fijas de Moto en Venezuela: corre DESPUÉS de probar-moto-venezuela.mjs, que deja la
// ciudad abierta y al conductor aprobado y con saldo. Nunca escribe en producción.
// Uso:
//   URL_PRUEBAS=https://divoox-preview-<rama>.windoce1.workers.dev RELOJ_SECRETO=… node scripts/staging/probar-programadas.mjs
//   URL_PRUEBAS=http://localhost:8791 RELOJ_SECRETO=… node scripts/staging/probar-programadas.mjs (local)

import { pedirConReintento } from './pedirConReintento.mjs';

const URL_PRUEBAS = (process.env.URL_PRUEBAS ?? '').replace(/\/$/, '');
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(URL_PRUEBAS);
if (
  !/^https:\/\/(staging\.tumbite\.com|tumbite-pruebas\.sitios\.dev|divoox-preview-[a-z0-9-]+\.windoce1\.workers\.dev)$/.test(
    URL_PRUEBAS,
  ) &&
  !LOCAL
) {
  console.error(
    'PARADA: esto solo corre contra el sitio de pruebas, una vista previa o un servidor local.',
  );
  process.exit(1);
}
const SECRETO = process.env.RELOJ_SECRETO ?? '';
if (!SECRETO) {
  console.error('Falta RELOJ_SECRETO.');
  process.exit(1);
}
const VUELTA = process.env.VUELTA_PRUEBAS ?? `programadas-${Date.now().toString(36)}`;
const CIUDAD = 'VE-MER-ELVIGIA';
const ORIGEN = { lat: 8.6219, lng: -71.6506, direccion: 'Plaza Bolívar de El Vigía' };
const DESTINO = { lat: 8.624, lng: -71.672, direccion: 'Aeropuerto de El Vigía' };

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
  pedir('POST', `/datos/interno/diagnostico/${ruta}`, cuerpo, undefined, {
    'x-reloj-secreto': SECRETO,
  });

const armado = await interno('moto-ve/armar');
exigir(armado.estado === 200, `armar: ${armado.estado} ${armado.d.error ?? ''}`);
const { tokens } = armado.d;
const equipo = (m, r, c) => pedir(m, r, c, tokens.equipo);
const pasajero = (m, r, c) => pedir(m, r, c, tokens.cliente);
const yo = (m, r, c, cab) => pedir(m, r, c, tokens.conductor, cab);
const otro = (m, r, c, cab) => pedir(m, r, c, tokens.sinSaldo, cab);
const saldo = async (quien = yo) =>
  ok(await quien('GET', '/datos/repartidor/saldo-prepago'), 'saldo prepago');
const clave = (que) => ({ 'idempotency-key': `prg-${que}-${++n}-${VUELTA}`.slice(0, 80) });

let programadoId = null;
let segundaId = null;
try {
  // 0. Encendida en Configuración (lo de fábrica), y los dos conductores conectados en la ciudad.
  const ajustes = ok(await equipo('GET', '/datos/admin/programadas-ajustes'), 'leer los ajustes');
  exigir(ajustes.encendido === true, 'las carreras programadas deberían nacer encendidas');
  exigir(ajustes.segundosOferta === 60, `la oferta debería durar 60 s (${ajustes.segundosOferta})`);
  casos.push('Configuración: encendidas, oferta de 60 segundos');
  ok(await interno('moto-ve/sin-saldo', { zonaId: CIUDAD }), 'conectar al conductor sin saldo');
  ok(await interno('programadas/conectar', { zonaId: CIUDAD }), 'conectar al conductor');
  const antes = await saldo();
  exigir(antes.disponible > 0, `el conductor debería tener saldo (${antes.disponible})`);
  exigir((await saldo(otro)).sinSaldo === true, 'el otro conductor debería estar sin saldo');

  // 1. El pasajero programa una Moto para dentro de tres horas.
  const cot = ok(
    await pasajero('POST', '/datos/viajes/cotizar', {
      servicio: 'moto',
      origen: ORIGEN,
      destino: DESTINO,
    }),
    'cotizar',
  ).cotizacion;
  const hora = new Date(Date.now() + 3 * 3600_000);
  const pedido = ok(
    await pasajero('POST', '/datos/viajes', {
      cotizacionId: cot.id,
      metodoPago: 'efectivo',
      programadoPara: hora.toISOString(),
    }),
    'programar el viaje',
  );
  programadoId = pedido.viaje?.id;
  exigir(programadoId, `programar no devolvió el viaje: ${JSON.stringify(pedido)}`);
  casos.push(`programada una Moto para las ${hora.toISOString().slice(11, 16)} (UTC)`);

  // 2. La tarea del reloj la ofrece; el conductor ve la oferta grande de 60 s.
  const ofrecida = ok(await interno('programadas/ofrecer'), 'ofrecer las programadas');
  exigir(ofrecida.ofrecidas >= 1, `no se ofreció a nadie: ${JSON.stringify(ofrecida)}`);
  const idOferta = `prg_${programadoId}`;
  const ofertas = ok(await yo('GET', '/datos/conductor/operaciones/ofertas'), 'ofertas').ofertas;
  const oferta = ofertas.find((o) => o.operacionId === idOferta);
  exigir(oferta, `al conductor no le llegó la oferta: ${JSON.stringify(ofertas)}`);
  exigir(
    oferta.programada?.id === programadoId && oferta.programada?.precio === cot.total,
    `la oferta no trae la programada con su precio fijo: ${JSON.stringify(oferta.programada)}`,
  );
  exigir(
    oferta.segundosRestantes > 45 && oferta.segundosRestantes <= 60,
    `la oferta debería durar 60 s (quedan ${oferta.segundosRestantes})`,
  );
  casos.push(
    `oferta de ${oferta.segundosRestantes} s con día, hora y precio fijo ${cot.total} ${cot.moneda}`,
  );

  // 3. El conductor sin saldo no puede tomarla; el conductor con saldo sí, y su comisión queda apartada.
  const sinSaldo = await otro(
    'POST',
    `/datos/conductor/programadas/${programadoId}/aceptar`,
    {},
    clave('otro'),
  );
  exigir(sinSaldo.estado === 409, `sin saldo debería dar 409 (${sinSaldo.estado})`);
  casos.push(`sin saldo no la toma: «${sinSaldo.d.error}»`);
  ok(
    await yo('POST', `/datos/conductor/operaciones/${idOferta}/aceptar`, {}, clave('aceptar')),
    'aceptar la oferta',
  );
  const tomada = await saldo();
  const comision = antes.disponible - tomada.disponible;
  exigir(comision > 0, `la comisión no se apartó (${antes.disponible} → ${tomada.disponible})`);
  exigir(
    tomada.reservado - antes.reservado === comision,
    `lo apartado no quedó reservado (${antes.reservado} → ${tomada.reservado})`,
  );
  casos.push(`la tomó; comisión apartada: ${comision} (${tomada.moneda})`);
  const tarde = await otro(
    'POST',
    `/datos/conductor/programadas/${programadoId}/aceptar`,
    {},
    clave('tarde'),
  );
  exigir(tarde.estado === 409, `otro conductor no debería poder tomarla (${tarde.estado})`);
  casos.push(`el otro ya no puede: «${tarde.d.error}»`);

  // 4. El pasajero ve quién lo busca; el conductor la ve en «Tu agenda».
  const mios = ok(await pasajero('GET', '/datos/viajes/programados'), 'programados').programados;
  const mio = mios.find((p) => p.id === programadoId);
  exigir(
    mio?.conductor?.nombre && mio.conductor.vehiculo,
    `el pasajero no ve a su conductor: ${JSON.stringify(mio)}`,
  );
  exigir(!JSON.stringify(mio).match(/telefono|celular|\+58/), 'el pasajero NO debe ver el número');
  casos.push(`el pasajero ve «Te busca: ${mio.conductor.nombre}», ${mio.conductor.vehiculo}`);
  const tab = ok(await yo('GET', '/datos/conductor/programadas'), 'carreras programadas');
  const enAgenda = tab.mias.find((p) => p.id === programadoId);
  exigir(enAgenda, 'la carrera no sale en «Tu agenda»');
  exigir(enAgenda.soltarEsFalta === false, 'a tres horas, soltarla no debería ser falta');
  casos.push('sale en «Tu agenda» y soltarla con tiempo no es falta');

  // 5. El pasajero cancela gratis (faltan más de una hora) y la comisión vuelve al conductor.
  const cancela = ok(
    await pasajero('POST', `/datos/viajes/programados/${programadoId}/cancelar`, {}),
    'cancelar',
  );
  exigir(!cancela.cargo, `cancelar con tres horas debería ser gratis (cargo ${cancela.cargo})`);
  programadoId = null;
  const tras = await saldo();
  exigir(
    tras.disponible === antes.disponible && tras.reservado === antes.reservado,
    `al cancelar el pasajero la comisión no volvió (${antes.disponible} → ${tras.disponible})`,
  );
  casos.push('el pasajero canceló gratis y la comisión volvió al conductor');

  // 6. Otra programada: el conductor la toma desde «Carreras programadas» (sin esperar la oferta), la
  //    suelta con tiempo (sin falta, comisión devuelta) y ya no es para él: pasa a otros.
  const cot2 = ok(
    await pasajero('POST', '/datos/viajes/cotizar', {
      servicio: 'moto',
      origen: ORIGEN,
      destino: DESTINO,
    }),
    'cotizar la segunda',
  ).cotizacion;
  const pedido2 = ok(
    await pasajero('POST', '/datos/viajes', {
      cotizacionId: cot2.id,
      metodoPago: 'efectivo',
      programadoPara: new Date(Date.now() + 5 * 3600_000).toISOString(),
    }),
    'programar la segunda',
  );
  segundaId = pedido2.viaje?.id;
  exigir(segundaId, `programar la segunda no devolvió el viaje: ${JSON.stringify(pedido2)}`);
  const lista = ok(await yo('GET', '/datos/conductor/programadas'), 'carreras programadas');
  exigir(
    lista.disponibles.some((p) => p.id === segundaId),
    'la segunda debería salir en «Disponibles en tu ciudad»',
  );
  ok(
    await yo('POST', `/datos/conductor/programadas/${segundaId}/aceptar`, {}, clave('lista')),
    'tomarla desde la lista',
  );
  exigir((await saldo()).disponible < antes.disponible, 'al tomarla de la lista no se apartó');
  casos.push('tomó la segunda desde «Carreras programadas»');
  const suelta = ok(
    await yo('POST', `/datos/conductor/programadas/${segundaId}/soltar`, {}, clave('soltar')),
    'soltar',
  );
  exigir(suelta.falta === false, 'soltarla con cinco horas no debería ser falta');
  exigir((await saldo()).disponible === antes.disponible, 'al soltarla la comisión no volvió');
  const lista2 = ok(await yo('GET', '/datos/conductor/programadas'), 'carreras programadas');
  exigir(lista2.acceso?.faltas === tab.acceso?.faltas, 'soltarla con tiempo sumó una falta');
  exigir(
    !lista2.disponibles.some((p) => p.id === segundaId),
    'la que soltó no debería volver a su lista: es para otro conductor',
  );
  const otraVez = await yo(
    'POST',
    `/datos/conductor/programadas/${segundaId}/aceptar`,
    {},
    clave('otra-vez'),
  );
  exigir(otraVez.estado === 409, `no debería poder tomarla otra vez (${otraVez.estado})`);
  casos.push(
    `la soltó con tiempo: sin falta, comisión devuelta y pasa a otros («${otraVez.d.error}»)`,
  );
} finally {
  for (const id of [programadoId, segundaId].filter(Boolean))
    await pasajero('POST', `/datos/viajes/programados/${id}/cancelar`, {}).catch(() => null);
  const l = await interno('moto-ve/limpiar');
  casos.push(l.d.ok ? 'nadie quedó conectado ni con sesión' : 'LA LIMPIEZA FALLÓ');
}
const cuenta = await pedir('POST', '/datos/interno/diagnostico/vuelta', { id: VUELTA }, undefined, {
  'x-reloj-secreto': SECRETO,
});
console.log(JSON.stringify({ ok: true, vuelta: VUELTA, filas: cuenta.d, casos }, null, 2));
