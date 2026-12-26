#!/usr/bin/env node
// C-REGALO-VIAJE-REAL: el regalo de un viaje solo se acredita si el viaje fue real, de PUNTA A PUNTA
// en el SITIO DE PRUEBAS, por la API, como lo hacen las apps.
//   1. Viaje con regalo terminado sin moverse: se termina, el pasajero paga solo su parte, pero el
//      regalo queda en revisión (nada a ganancias). El equipo lo aprueba una sola vez y recién
//      entonces entra a ganancias.
//   2. Viaje con regalo hecho de verdad (el servidor suma el recorrido con las ubicaciones del
//      conductor y el teléfono del pasajero va con él): se acredita sin revisión.
// Usa el pasajero y el conductor temporales del guion de Moto («zz-mt-…») y dos cupones propios
// («ZZR…»), y al final borra todo. Nunca escribe en producción: se niega a correr si la dirección no
// es la del sitio de pruebas.
// Uso: URL_PRUEBAS=https://staging.tumbite.com RELOJ_SECRETO=… node scripts/staging/probar-regalo-viaje-real.mjs
import { createHash, randomBytes } from 'node:crypto';
import { pedirConReintento } from './pedirConReintento.mjs';
import { ubicarEnElPaso } from './ubicarEnElPaso.mjs';
import { saludDelGuion } from './saludGuion.mjs';

const URL_PRUEBAS = (process.env.URL_PRUEBAS ?? '').replace(/\/$/, '');
if (
  !/^https:\/\/(staging\.|divoox-preview-[a-z0-9-]+\.windoce1\.workers\.dev$)/.test(URL_PRUEBAS)
) {
  console.error('PARADA: esto solo corre contra el sitio de pruebas (staging).');
  process.exit(1);
}
const SECRETO = process.env.RELOJ_SECRETO ?? '';
if (!SECRETO) {
  console.error('Falta RELOJ_SECRETO.');
  process.exit(1);
}

async function pedir(metodo, ruta, cuerpo, cabeceras = {}) {
  const r = await pedirConReintento(`${URL_PRUEBAS}${ruta}`, {
    method: metodo,
    headers: { 'content-type': 'application/json', 'x-idioma': 'es', ...cabeceras },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  return { estado: r.status, d };
}
const exigir = (cond, texto) => {
  if (!cond) throw new Error(texto);
};
const interno = (ruta, cuerpo) => pedir('POST', ruta, cuerpo, { 'x-reloj-secreto': SECRETO });
async function sql(consulta) {
  const r = await interno('/datos/interno/diagnostico/sql', { sql: consulta });
  exigir(r.estado === 200, `sql: ${r.estado} ${r.d.error ?? ''} · ${consulta.slice(0, 80)}`);
  return r.d.results ?? [];
}

const armado = await interno('/datos/interno/diagnostico/moto/armar', {});
exigir(armado.estado === 200, `armar: ${armado.estado} ${armado.d.error ?? ''}`);
const { tokens, punto, sufijo, ids } = armado.d;
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const CUPONES = [`ZZR${sufijo}A`.toUpperCase(), `ZZR${sufijo}B`.toUpperCase()];
const enLista = CUPONES.map((c) => `'${c}'`).join(', ');
const tokenEquipo = randomBytes(24).toString('hex');
const comoCliente = {
  authorization: `Bearer ${tokens.cliente}`,
  'x-aparato': `zz-aparato-${sufijo}`,
};
const comoConductor = { authorization: `Bearer ${tokens.conductor}` };
const comoEquipo = { authorization: `Bearer ${tokenEquipo}` };
const casos = [];
let n = 0;
// C-VIAJE-DESTINO: el conductor queda en la recogida o en el destino antes de su paso.
const paso = async (...a) => {
  await ubicarEnElPaso(interno, a[0], a[1]);
  return pasoSinLugar(...a);
};
const pasoSinLugar = (id, nombre, cuerpo = {}) =>
  pedir('POST', `/datos/conductor/operaciones/${id}/${nombre}`, cuerpo, {
    ...comoConductor,
    'idempotency-key': `rvr-${nombre}-${++n}-${sufijo}`,
  });
const regalosEnGanancias = async () =>
  Number(
    (
      await sql(
        `SELECT COUNT(*) AS n FROM movimientos WHERE usuario_id = '${ids.conductor}' AND concepto = 'regalo'`,
      )
    )[0]?.n ?? 0,
  );

/** Pide un viaje con el cupón dado y lo lleva hasta «en curso». */
async function hastaEnCurso(cupon) {
  const g = await pedir('POST', '/datos/regalos-divoox/guardar', { codigo: cupon }, comoCliente);
  exigir(g.estado === 201, `agregar el código: ${g.estado} ${g.d.error ?? ''}`);
  const cot = await pedir(
    'POST',
    '/datos/viajes/cotizar',
    { servicio: 'moto', origen: { ...punto, direccion: 'Punto de recogida' }, destino: DESTINO },
    comoCliente,
  );
  exigir(cot.estado === 201, `cotizar: ${cot.estado} ${cot.d.error ?? ''}`);
  const c = cot.d.cotizacion;
  exigir(c.regalo?.codigo === cupon, `la cotización no trae el regalo ${cupon}`);
  const v = await pedir(
    'POST',
    '/datos/viajes',
    { cotizacionId: c.id, metodoPago: 'efectivo', regalo: cupon },
    { ...comoCliente, 'idempotency-key': `rvr-pedir-${cupon}` },
  );
  exigir(v.estado === 201, `pedir: ${v.estado} ${v.d.error ?? ''}`);
  const id = v.d.viaje.id;
  // La oferta llega al consultar (el sitio de pruebas no tiene reloj propio): se espera a verla.
  let ofrecida = false;
  for (let i = 0; i < 6 && !ofrecida; i++) {
    const o = await pedir('GET', '/datos/conductor/operaciones/ofertas', undefined, comoConductor);
    ofrecida = Boolean(o.d.ofertas?.some((x) => x.operacionId === id));
    if (!ofrecida) {
      await pedir('GET', '/datos/viajes/actual', undefined, comoCliente);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  exigir(ofrecida, `el conductor no recibió la oferta del viaje con ${cupon}`);
  const acepto = await paso(id, 'aceptar');
  exigir(acepto.estado === 200, `aceptar (${cupon}): ${acepto.estado} ${acepto.d.error ?? ''}`);
  exigir((await paso(id, 'llegue')).estado === 200, 'llegué');
  // C-VIAJE-SIN-PIN (21 dic 2026): el regalo ya no obliga el código; lo cuida el viaje real
  // (C-REGALO-VIAJE-REAL) y el aviso «No estoy en el vehículo». El viaje nace sin código.
  const vista = (await pedir('GET', '/datos/viajes/actual', undefined, comoCliente)).d.viaje;
  exigir(!vista?.pin && vista?.pinRequerido === false, 'el viaje con regalo nació con código');
  const inicio = await paso(id, 'iniciar', { conPasajero: false });
  exigir(inicio.estado === 200, `ya tengo al pasajero: ${inicio.estado} ${inicio.d.error ?? ''}`);
  return { id, total: c.total, regalo: c.regalo.monto, distanciaM: c.distanciaM };
}

try {
  // El pasajero necesita su celular (llave del antifraude), el equipo su sesión y los dos cupones.
  const huella = createHash('sha256').update(tokenEquipo).digest('hex');
  const tel = `+1305555${String(1000 + (Date.now() % 9000))}`;
  await sql(
    `UPDATE usuarios SET telefono = '${tel}', telefono_canonico = '${tel.replace(/\D/g, '')}' WHERE id = '${ids.cliente}'`,
  );
  await sql(
    `INSERT INTO sesiones (id, usuario_id, expira_en) VALUES ('${huella}', '${ids.admin}', datetime('now', '+30 minutes'))`,
  );
  for (const c of CUPONES)
    await sql(
      `INSERT INTO cupones_divoox (codigo, nombre_es, nombre_en, tipo, valor, moneda, servicios, zonas, presupuesto, activo, creado_por)
       VALUES ('${c}', 'Regalo de prueba', 'Test gift', 'monto', 100, 'USD', '["moto"]', '["US-FL-MIAMI"]', 500, 1, 'zz-guion')`,
    );

  // 1. Sin moverse: el viaje se termina, el regalo queda en revisión.
  const a = await hastaEnCurso(CUPONES[0]);
  // De verdad sin moverse: termina donde inició (la recogida). Con `paso` el conductor quedaba en el
  // destino (C-VIAJE-DESTINO) y, sin traza, el servidor mide la línea recta de la recogida al destino
  // (C-VIAJE-REAL-SIN-TRAZA): el motivo salía «muy_corto», no «sin_moverse» (12 dic 2026).
  const finA = await pasoSinLugar(a.id, 'terminar');
  exigir(finA.estado === 200, `terminar: ${finA.estado} ${JSON.stringify(finA.d)}`);
  exigir(
    finA.d.regaloEnRevision === true,
    'HUECO: terminar sin moverse no mandó el regalo a revisión',
  );
  exigir(
    finA.d.cobrarEnMano === finA.d.totalFinal - a.regalo,
    'el pasajero no paga solo su parte con el regalo en revisión',
  );
  exigir((await regalosEnGanancias()) === 0, 'HUECO: el regalo sin recorrido entró a ganancias');
  casos.push(
    'terminar sin moverse: el viaje se cierra y el regalo queda en revisión, nada a ganancias',
  );
  const saldo = await pedir('GET', '/datos/repartidor/saldo-prepago', undefined, comoConductor);
  exigir(
    saldo.d.regalosEnRevision?.monto === a.regalo && saldo.d.regalosPorCobrar === 0,
    `el conductor no lo ve en revisión: ${JSON.stringify(saldo.d.regalosEnRevision)}`,
  );
  casos.push('el conductor lo ve como «en revisión», no como dinero por cobrar');
  const lista = await pedir('GET', '/datos/admin/regalos-divoox', undefined, comoEquipo);
  exigir(lista.estado === 200, `reporte del equipo: ${lista.estado} ${lista.d.error ?? ''}`);
  const rev = lista.d.revisiones?.find((x) => x.codigo === CUPONES[0] && x.estado === 'pendiente');
  exigir(
    rev?.motivos?.includes('sin_moverse'),
    `la revisión no sale con su motivo en el reporte: ${JSON.stringify(rev?.motivos ?? lista.d.revisiones?.map((x) => [x.codigo, x.estado, x.motivos]))}`,
  );
  const resolver = (cuerpo, quien = comoEquipo) =>
    pedir('POST', `/datos/admin/regalos-divoox/revisiones/${rev.id}`, cuerpo, quien);
  exigir(
    (await resolver({ aprobar: true }, comoConductor)).estado === 403,
    'PERMISOS: un conductor pudo aprobar su propio regalo',
  );
  exigir((await resolver({ aprobar: false })).estado === 422, 'rechazar sin motivo debe fallar');
  const ok = await resolver({ aprobar: true, nota: 'Guion: viaje confirmado' });
  exigir(
    ok.estado === 200 && ok.d.pagado === a.regalo,
    `aprobar: ${ok.estado} ${JSON.stringify(ok.d)}`,
  );
  exigir((await resolver({ aprobar: true })).estado === 409, 'DOBLE USO: se aprobó dos veces');
  exigir((await regalosEnGanancias()) === 1, 'aprobado, pero no entró una sola vez a ganancias');
  casos.push('el equipo lo aprueba una sola vez y recién entonces entra a ganancias');

  // 2. Viaje de verdad: el servidor suma el recorrido y el regalo se acredita sin revisión.
  await sql(
    `UPDATE repartidores SET lat = ${punto.lat}, lng = ${punto.lng}, ubicacion_en = datetime('now') WHERE usuario_id = '${ids.conductor}'`,
  );
  const b = await hastaEnCurso(CUPONES[1]);
  // El recorrido de verdad sigue las calles; aquí se arma un camino con un desvío (por un punto
  // intermedio) cuyo largo es el 80 % de la distancia cotizada, en ocho lecturas.
  const M_POR_GRADO = 111_320;
  const dx = (DESTINO.lng - punto.lng) * M_POR_GRADO * Math.cos((punto.lat * Math.PI) / 180);
  const dy = (DESTINO.lat - punto.lat) * M_POR_GRADO;
  const recta = Math.hypot(dx, dy);
  const largo = Math.max(recta, b.distanciaM * 0.8);
  const desvio = Math.sqrt(Math.max(0, (largo / 2) ** 2 - (recta / 2) ** 2));
  const medio = {
    lat: (punto.lat + DESTINO.lat) / 2 + ((dx / recta) * desvio) / M_POR_GRADO,
    lng:
      (punto.lng + DESTINO.lng) / 2 -
      ((dy / recta) * desvio) / (M_POR_GRADO * Math.cos((punto.lat * Math.PI) / 180)),
  };
  const entre = (a, z, t) => ({
    lat: a.lat + (z.lat - a.lat) * t,
    lng: a.lng + (z.lng - a.lng) * t,
  });
  const camino = [
    ...[0.25, 0.5, 0.75, 1].map((t) => entre(punto, medio, t)),
    ...[0.25, 0.5, 0.75, 1].map((t) => entre(medio, DESTINO, t)),
  ];
  for (const lugar of camino) {
    // Cada lectura llega tres minutos después de la anterior (no es un salto imposible).
    await sql(
      `UPDATE ubicaciones_recientes SET creado_en = datetime(creado_en, '-180 seconds') WHERE usuario_id = '${ids.conductor}'`,
    );
    await sql(
      `UPDATE repartidores SET ubicacion_en = datetime(ubicacion_en, '-180 seconds') WHERE usuario_id = '${ids.conductor}'`,
    );
    const u = await pedir(
      'POST',
      '/datos/repartidor/ubicacion',
      { lat: lugar.lat, lng: lugar.lng, precision: 10 },
      comoConductor,
    );
    exigir(u.estado === 200, `ubicación del conductor: ${u.estado} ${u.d.error ?? ''}`);
  }
  const mio = await pedir(
    'POST',
    `/datos/viajes/${b.id}/mi-ubicacion`,
    { lat: DESTINO.lat, lng: DESTINO.lng, precision: 15 },
    comoCliente,
  );
  exigir(mio.estado === 200, `ubicación del pasajero: ${mio.estado}`);
  await sql(
    `UPDATE viajes SET iniciado_en = datetime('now', '-25 minutes') WHERE operacion_id = '${b.id}'`,
  );
  const medido = (
    await sql(
      `SELECT distancia_m_real AS m, pasajero_cerca AS cerca, pasajero_lejos AS lejos FROM viajes WHERE operacion_id = '${b.id}'`,
    )
  )[0];
  exigir(
    Number(medido?.m) > b.distanciaM * 0.7,
    `el servidor no sumó el recorrido (${b.distanciaM} m cotizados): ${JSON.stringify(medido)}`,
  );
  exigir(
    Number(medido?.cerca) === 1 && Number(medido?.lejos) === 0,
    `la lectura del pasajero no quedó «cerca»: ${JSON.stringify(medido)}`,
  );
  casos.push(`el servidor midió ${medido.m} m de recorrido y al pasajero junto al conductor`);
  const finB = await paso(b.id, 'terminar');
  exigir(finB.estado === 200, `terminar el viaje real: ${finB.estado} ${JSON.stringify(finB.d)}`);
  exigir(
    finB.d.regaloEnRevision === false && finB.d.regaloDivoox === b.regalo,
    `el viaje real quedó en revisión: ${JSON.stringify(finB.d)} · ${JSON.stringify((await sql(`SELECT detalle FROM regalos_en_revision WHERE operacion_id = '${b.id}'`))[0] ?? {})}`,
  );
  exigir((await regalosEnGanancias()) === 2, 'el regalo del viaje real no entró a ganancias');
  casos.push('un viaje hecho de verdad acredita el regalo al terminar, sin revisión');
  const salud = { d: saludDelGuion(await pedir('GET', '/datos/salud')) };
  exigir(salud.d.piezas?.regalos === 'ok', `salud de regalos: ${salud.d.piezas?.regalos}`);
  casos.push('la salud de los regalos sigue en verde');
} finally {
  // Todo lo del guion se borra: cupones, usos, revisiones, alertas, lo acreditado y la sesión.
  const usos = `SELECT id FROM usos_cupon_divoox WHERE codigo IN (${enLista})`;
  const limpieza = [
    `DELETE FROM alertas_regalo WHERE codigo IN (${enLista})`,
    `DELETE FROM regalos_en_revision WHERE codigo IN (${enLista})`,
    `DELETE FROM movimientos WHERE usuario_id = '${ids.conductor}'`,
    // El libro no se borra nunca (libro_inmutable): su asiento se queda, como en la vida real.
    `DELETE FROM usos_cupon_divoox WHERE id IN (${usos})`,
    `DELETE FROM cupones_divoox_guardados WHERE codigo IN (${enLista})`,
    `DELETE FROM cupones_divoox WHERE codigo IN (${enLista})`,
    `DELETE FROM auditoria_admin WHERE actor_id = '${ids.admin}'`,
  ];
  let limpio = true;
  for (const q of limpieza)
    await sql(q).catch((e) => {
      limpio = false;
      console.error(`limpieza: ${e.message}`);
    });
  const l = await interno('/datos/interno/diagnostico/moto/limpiar', { sufijo });
  // C-GUIONES-LIMPIEZA-DICE: una limpieza a medias pone el paso en rojo.
  if (l.d.ok && limpio) casos.push('la limpieza no dejó nada temporal');
  else {
    console.error(`LA LIMPIEZA FALLÓ: ${l.estado} ${l.d.error ?? JSON.stringify(l.d)}`);
    process.exitCode = 1;
  }
}
console.log(JSON.stringify({ ok: !process.exitCode, casos }, null, 2));
