import { describe, expect, it } from 'vitest';
import {
  CIUDAD_PRUEBAS_VENEZUELA as CCS,
  type ReglaEsperaPuntos,
  REGLA_ESPERA_PUNTOS,
  centavosPorMinuto,
  contadorEspera,
  ejemploEspera,
  puntosParaElServicio,
  valorPuntosEspera,
  puntosPorEspera,
  segundosParaProximoPunto,
  avanceHaciaProximoPunto,
  relojEspera,
} from '@tumbite/compartido';
import {
  ORIGEN_CCS,
  abrirCaracas,
  conductorListoVe,
  escenarioVe,
  type EscenarioVe,
} from './pruebas/motoVe';
import { conciliarPuntosEspera, saludEsperaPuntos } from './esperaPuntos';

/**
 * C-COBRA-POR-ESPERAR (decisión final de Richard, 14 dic 2026) — Venezuela (viajes de personas en
 * dólares con «Servicio Divoox»). Cuenta desde que el conductor acepta hasta que llega. Los primeros 10
 * minutos no pagan; desde el minuto 11, cada minuto completo vale 2 centavos, hasta 10 minutos (20
 * centavos) por viaje. Se acumula entre viajes. Solo cuenta si el viaje termina y el conductor marcó
 * «Llegué» en el punto. Tope por ciudad y mes: el 50 % del Servicio Divoox. Lo ganado SOLO paga el
 * servicio de Divoox del viaje siguiente: el conductor cobra completo. Nada se acredita dos veces.
 */

describe('C-COBRA-POR-ESPERAR: la regla final (una sola pieza para servidor, app y panel)', () => {
  it('los primeros 10 minutos no pagan; desde el minuto 11, 1 minuto pagado por minuto completo, tope 10', () => {
    expect(puntosPorEspera(0)).toBe(0);
    expect(puntosPorEspera(599)).toBe(0);
    expect(puntosPorEspera(600)).toBe(0);
    expect(puntosPorEspera(659)).toBe(0);
    expect(puntosPorEspera(660)).toBe(1);
    expect(puntosPorEspera(720)).toBe(2);
    expect(puntosPorEspera(780)).toBe(3);
    expect(puntosPorEspera(1200)).toBe(10);
    expect(puntosPorEspera(5000)).toBe(10);
    expect(puntosPorEspera(Number.NaN)).toBe(0);
    // Cada minuto vale 2 centavos; 10 minutos, 20 centavos (el precio tope de Richard).
    expect(centavosPorMinuto()).toBe(2);
    expect(valorPuntosEspera(1)).toBe(2);
    expect(valorPuntosEspera(10)).toBe(20);
    expect(valorPuntosEspera(50)).toBe(100);
  });

  it('el reloj y el próximo minuto pagado se cuentan igual que la regla', () => {
    expect(relojEspera(157)).toBe('2:37');
    expect(relojEspera(5)).toBe('0:05');
    expect(segundosParaProximoPunto(0)).toBe(660);
    expect(segundosParaProximoPunto(657)).toBe(3);
    expect(segundosParaProximoPunto(660)).toBe(60);
    expect(segundosParaProximoPunto(680)).toBe(40);
    expect(segundosParaProximoPunto(1200)).toBeNull();
    expect(avanceHaciaProximoPunto(330)).toBeCloseTo(0.5);
    expect(avanceHaciaProximoPunto(690)).toBeCloseTo(0.5);
    expect(avanceHaciaProximoPunto(1300)).toBe(1);
  });

  it('el contador hacia cada dólar: «Llevas 37 minutos = $0.74. Te faltan 13 minutos para tu primer dólar»', () => {
    expect(contadorEspera(37, 74)).toEqual({
      minutos: 37,
      centavos: 74,
      siguienteDolar: 1,
      faltanMinutos: 13,
      hitos: [1, 2, 3],
      avance: 74 / 300,
    });
    expect(contadorEspera(50, 100).siguienteDolar).toBe(2);
    expect(contadorEspera(50, 100).faltanMinutos).toBe(50);
    expect(contadorEspera(160, 320).hitos).toEqual([4, 5, 6]);
    expect(contadorEspera(0, 0).faltanMinutos).toBe(50);
  });

  it('lo ganado cubre el servicio si alcanza, nunca más que el servicio', () => {
    expect(puntosParaElServicio(10, 100, 30)).toEqual({ puntos: 3, monto: 30 });
    expect(puntosParaElServicio(10, 100, 25)).toEqual({ puntos: 3, monto: 25 });
    expect(puntosParaElServicio(2, 20, 30)).toEqual({ puntos: 2, monto: 20 });
    expect(puntosParaElServicio(0, 0, 30)).toEqual({ puntos: 0, monto: 0 });
    expect(puntosParaElServicio(10, 100, 0)).toEqual({ puntos: 0, monto: 0 });
    // 10 minutos ganados valen 20 centavos: con un servicio de 30, pagan 20 y se usan todos.
    expect(puntosParaElServicio(10, 20, 30)).toEqual({ puntos: 10, monto: 20 });
    expect(puntosParaElServicio(10, 20, 8)).toEqual({ puntos: 4, monto: 8 });
  });

  it('la regla se configura: minutos sin pagar, por minuto, valor y tope', () => {
    const r: ReglaEsperaPuntos = {
      activa: true,
      minutosSinPuntos: 2,
      puntosPorMinuto: 1,
      puntosUnidad: 10,
      centavosUnidad: 50,
      tope: 10,
    };
    expect(ejemploEspera(7, r)).toEqual({ puntos: 5, centavos: 25 });
    expect(ejemploEspera(15, REGLA_ESPERA_PUNTOS)).toEqual({ puntos: 5, centavos: 10 });
    expect(ejemploEspera(7, { ...r, puntosPorMinuto: 2 })).toEqual({ puntos: 10, centavos: 50 });
    expect(ejemploEspera(30, { ...r, tope: 4 })).toEqual({ puntos: 4, centavos: 20 });
    expect(ejemploEspera(1, { ...r, minutosSinPuntos: 0 })).toEqual({ puntos: 1, centavos: 5 });
    expect(ejemploEspera(30, { ...r, activa: false })).toEqual({ puntos: 0, centavos: 0 });
    expect(segundosParaProximoPunto(0, { ...r, minutosSinPuntos: 5 })).toBe(360);
    expect(segundosParaProximoPunto(10, { ...r, activa: false })).toBeNull();
  });
});

const DESTINO = { lat: 10.4806, lng: -66.8406, direccion: 'Destino' };

async function cotizar(e: EscenarioVe, conPuntos = true) {
  const r = await e.m.llamar(
    'POST',
    '/datos/viajes/cotizar',
    {
      servicio: 'moto',
      origen: ORIGEN_CCS,
      destino: DESTINO,
      tarifaServicio: true,
      ...(conPuntos ? { puntosEspera: true } : {}),
    },
    e.cliente.token,
  );
  expect(r.estado).toBe(201);
  return r.datos.cotizacion;
}

async function pedir(e: EscenarioVe, conPuntos = true) {
  const q = await cotizar(e, conPuntos);
  const v = await e.m.llamar(
    'POST',
    '/datos/viajes',
    { cotizacionId: q.id, metodoPago: 'efectivo' },
    e.cliente.token,
  );
  expect(v.estado).toBe(201);
  return { id: v.datos.viaje.id as string, q };
}

/** Simula que la persona lleva `segundos` buscando conductor (la operación nació antes). */
const esperó = (e: EscenarioVe, id: string, segundos: number) =>
  e.m.DB.prepare("UPDATE operaciones SET creado_en = datetime('now', ?) WHERE id = ?")
    .bind(`-${segundos} seconds`, id)
    .run();

/** El pasajero cancela desde su app (con su llave de una sola vez). */
async function cancelar(e: EscenarioVe, id: string) {
  const r = await e.m.crudo(`/datos/viajes/${id}/cancelar`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${e.cliente.token}`,
      'content-type': 'application/json',
      'idempotency-key': `cancelar-${id.slice(0, 12)}`,
    },
    body: '{}',
  });
  return r.status;
}

const misPuntos = async (e: EscenarioVe) =>
  (await e.m.llamar('GET', '/datos/puntos-espera', undefined, e.cliente.token)).datos;

type Conductor = Awaited<ReturnType<typeof conductorListoVe>>;

/**
 * C-COBRA-POR-ESPERAR (14 dic 2026): el conductor acepta y la persona lo espera `enCamino` segundos
 * hasta que llega (se simula moviendo hacia atrás la aceptación). `km`: a cuántos km estaba al
 * ofrecérselo (la llegada estimada sale de ahí); por defecto lejos, para que el tope no se meta.
 */
async function aceptarYEsperar(e: EscenarioVe, c: Conductor, id: string, enCamino = 0, km = 20) {
  expect((await c.paso(id, 'aceptar')).estado).toBe(200);
  await e.m.DB.prepare("UPDATE viajes SET asignado_en = datetime('now', ?) WHERE operacion_id = ?")
    .bind(`-${enCamino} seconds`, id)
    .run();
  await e.m.DB.prepare(
    "UPDATE ofertas_operacion SET km = ? WHERE operacion_id = ? AND estado = 'aceptada'",
  )
    .bind(km, id)
    .run();
}

async function hacerViaje(
  e: EscenarioVe,
  c: Conductor,
  id: string,
  enCamino = 0,
  km = 20,
  llegada: 'gps' | 'lejos' | 'sin-llegue' = 'gps',
) {
  await aceptarYEsperar(e, c, id, enCamino, km);
  if (llegada !== 'sin-llegue') expect((await c.paso(id, 'llegue')).estado).toBe(200);
  if (llegada === 'lejos')
    await e.m.DB.prepare('UPDATE llegadas_viaje SET lejos = 1 WHERE operacion_id = ?')
      .bind(id)
      .run();
  const pin = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token)).datos
    .viaje.pin;
  expect((await c.paso(id, 'iniciar', { pin })).estado).toBe(200);
  expect((await c.paso(id, 'terminar')).estado).toBe(200);
}

/**
 * C-COBRA-PRESUPUESTO: la ciudad dejó `centavos` de «Servicio Divoox» el mes pasado (un viaje hecho y
 * llevado al mes anterior, con ese servicio). Sin esto, la ciudad no tiene de dónde pagar la espera.
 */
async function servicioDelMesPasado(e: EscenarioVe, c: Conductor, centavos = 1_000_000) {
  const { id } = await pedir(e, false);
  await hacerViaje(e, c, id);
  const antes = "datetime('now', 'start of month', '-5 days')";
  await e.m.DB.prepare(
    `UPDATE cotizaciones_viaje SET desglose_json = json_set(desglose_json, '$.tarifaServicio', ?)
      WHERE id = (SELECT cotizacion_id FROM viajes WHERE operacion_id = ?)`,
  )
    .bind(centavos, id)
    .run();
  await e.m.DB.prepare(`UPDATE viajes SET terminado_en = ${antes} WHERE operacion_id = ?`)
    .bind(id)
    .run();
  await e.m.DB.prepare(
    `UPDATE espera_puntos_regla_viaje SET creado_en = ${antes} WHERE operacion_id = ?`,
  )
    .bind(id)
    .run();
}

/** Una ciudad lista para «Cobra por esperar»: abierta, con conductor y con servicio del mes pasado. */
async function ciudadLista(e: EscenarioVe, centavos = 1_000_000) {
  await abrirCaracas(e);
  const c = await conductorListoVe(e, 300);
  await servicioDelMesPasado(e, c, centavos);
  return c;
}

const saldoConductor = async (c: Conductor) =>
  (await c.yo('GET', '/datos/repartidor/saldo-prepago')).datos;

const libroDivoox = async (e: EscenarioVe) =>
  Number(
    (
      await e.m.DB.prepare(
        "SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE bolsillo = 'comisiones'",
      ).first<{ s: number }>()
    )?.s ?? 0,
  );

describe('C-ESPERA-PUNTOS de punta a punta en Venezuela', () => {
  it('C-COBRA-POR-ESPERAR: buscar conductor no cuenta; 12 minutos con el conductor en camino pagan 2 minutos (4 centavos)', async () => {
    const e = await escenarioVe();
    const c = await ciudadLista(e);
    const { id } = await pedir(e);
    // Diez minutos buscando conductor: no cuentan nada.
    await esperó(e, id, 600);
    const buscando = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token))
      .datos.viaje;
    expect(buscando.esperaPuntos.aplica).toBe(true);
    expect(buscando.esperaPuntos.segundos).toBe(0);
    // El conductor acepta y la persona lo espera 12 minutos: la app ve los segundos del servidor.
    await aceptarYEsperar(e, c, id, 720);
    const enCamino = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token))
      .datos.viaje;
    expect(enCamino.estado).toBe('asignado');
    expect(enCamino.esperaPuntos.segundos).toBeGreaterThanOrEqual(719);
    expect(enCamino.esperaPuntos.segundos).toBeLessThan(730);
    expect(enCamino.esperaPuntos.topeS).toBeGreaterThan(1200);
    expect(enCamino.esperaPuntos.presupuesto).toBe('normal');
    expect(enCamino.esperaPuntos.acumulado).toEqual({ minutos: 0, centavos: 0 });
    expect((await misPuntos(e)).saldo).toBe(0);
    expect((await c.paso(id, 'llegue')).estado).toBe(200);
    const pin = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token)).datos
      .viaje.pin;
    expect((await c.paso(id, 'iniciar', { pin })).estado).toBe(200);
    expect((await c.paso(id, 'terminar')).estado).toBe(200);
    const p = await misPuntos(e);
    expect(p.saldo).toBe(2);
    expect(p.valorCentavos).toBe(4);
    // C-COBRA-DOLAR: lo ganado en total, en centavos (la tarjeta de cada dólar entero).
    expect(p.ganadosCentavos).toBe(4);
    expect(p.movimientos).toEqual([
      expect.objectContaining({ tipo: 'ganados', puntos: 2, operacionId: id }),
    ]);
    // El viaje terminado dice cuántos ganó.
    const fin = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token)).datos
      .viaje;
    expect(fin.esperaPuntos.ganados).toBe(2);
    expect(fin.esperaPuntos.ganadosCentavos).toBe(4);
    // Repetir la conciliación no duplica nada.
    await conciliarPuntosEspera(e.m.DB, e.cliente.id);
    await conciliarPuntosEspera(e.m.DB, e.cliente.id);
    expect((await misPuntos(e)).saldo).toBe(2);
  });

  // EL EJEMPLO DE RICHARD (14 dic 2026): «en un viaje espera 12 minutos y suma 2 minutos (4 centavos);
  // en otro espera 13 y suma 3 más. En total lleva 5 minutos, 10 centavos». Si deja de acumularse, o
  // los primeros 10 minutos vuelven a pagar, o el minuto deja de valer 2 centavos, esto se pone rojo.
  it('SE ACUMULA ENTRE VIAJES: 12 minutos y luego 13 minutos = 5 minutos pagados, 10 centavos', async () => {
    const e = await escenarioVe();
    const c = await ciudadLista(e);
    const a = await pedir(e, false);
    await hacerViaje(e, c, a.id, 720);
    let p = await misPuntos(e);
    expect(p.saldo).toBe(2);
    expect(p.valorCentavos).toBe(4);
    const b = await pedir(e, false);
    await aceptarYEsperar(e, c, b.id, 60);
    // Con el conductor en camino, la app ve lo acumulado de antes para el contador hacia el dólar.
    const vb = (await e.m.llamar('GET', `/datos/viajes/${b.id}`, undefined, e.cliente.token)).datos
      .viaje;
    expect(vb.esperaPuntos.acumulado).toEqual({ minutos: 2, centavos: 4 });
    await e.m.DB.prepare(
      "UPDATE viajes SET asignado_en = datetime('now', '-780 seconds') WHERE operacion_id = ?",
    )
      .bind(b.id)
      .run();
    expect((await c.paso(b.id, 'llegue')).estado).toBe(200);
    const pin = (await e.m.llamar('GET', `/datos/viajes/${b.id}`, undefined, e.cliente.token)).datos
      .viaje.pin;
    expect((await c.paso(b.id, 'iniciar', { pin })).estado).toBe(200);
    expect((await c.paso(b.id, 'terminar')).estado).toBe(200);
    p = await misPuntos(e);
    expect(p.saldo).toBe(5);
    expect(p.valorCentavos).toBe(10);
    expect(p.ganadosCentavos).toBe(10);
  });

  it('C-COBRA-POR-ESPERAR: sin «Llegué» con el GPS en el punto, la espera no paga', async () => {
    const e = await escenarioVe();
    const c = await ciudadLista(e);
    // Marcó «Llegué» lejos del punto (o sin señal): no paga.
    const lejos = await pedir(e, false);
    await hacerViaje(e, c, lejos.id, 1800, 20, 'lejos');
    expect((await misPuntos(e)).saldo).toBe(0);
    // Arrancó con el PIN sin marcar «Llegué»: tampoco.
    const sinLlegue = await pedir(e, false);
    await hacerViaje(e, c, sinLlegue.id, 1800, 20, 'sin-llegue');
    expect((await misPuntos(e)).saldo).toBe(0);
    // Llegó de verdad: paga.
    const bien = await pedir(e, false);
    await hacerViaje(e, c, bien.id, 1800);
    expect((await misPuntos(e)).saldo).toBe(10);
  });

  it('C-COBRA-PRESUPUESTO: la ciudad paga hasta el 50 % de su Servicio Divoox del mes pasado; avisa antes y al agotarse', async () => {
    const e = await escenarioVe();
    // El mes pasado la ciudad dejó 40 centavos de servicio: este mes puede pagar 20.
    const c = await ciudadLista(e, 40);
    const a = await pedir(e, false);
    await aceptarYEsperar(e, c, a.id, 60);
    const va = (await e.m.llamar('GET', `/datos/viajes/${a.id}`, undefined, e.cliente.token)).datos
      .viaje;
    expect(va.esperaPuntos.aplica).toBe(true);
    expect(va.esperaPuntos.presupuesto).toBe('normal');
    await e.m.DB.prepare(
      "UPDATE viajes SET asignado_en = datetime('now', '-960 seconds') WHERE operacion_id = ?",
    )
      .bind(a.id)
      .run();
    expect((await c.paso(a.id, 'llegue')).estado).toBe(200);
    const pin = (await e.m.llamar('GET', `/datos/viajes/${a.id}`, undefined, e.cliente.token)).datos
      .viaje.pin;
    expect((await c.paso(a.id, 'iniciar', { pin })).estado).toBe(200);
    expect((await c.paso(a.id, 'terminar')).estado).toBe(200);
    // 16 minutos = 6 pagados = 12 centavos: quedan 8 de 20 (menos del 20 % no: 40 %).
    expect((await misPuntos(e)).valorCentavos).toBe(12);
    // Otro viaje de 20 minutos: 10 pagados serían 20 centavos, pero solo quedan 8 (4 minutos).
    const b = await pedir(e, false);
    await hacerViaje(e, c, b.id, 1200);
    expect((await misPuntos(e)).saldo).toBe(10);
    expect((await misPuntos(e)).valorCentavos).toBe(20);
    // Se agotó: el viaje siguiente lo dice y no suma nada.
    const d = await pedir(e, false);
    await aceptarYEsperar(e, c, d.id, 60);
    const vd = (await e.m.llamar('GET', `/datos/viajes/${d.id}`, undefined, e.cliente.token)).datos
      .viaje;
    expect(vd.esperaPuntos.presupuesto).toBe('agotada');
    await e.m.DB.prepare(
      "UPDATE viajes SET asignado_en = datetime('now', '-1200 seconds') WHERE operacion_id = ?",
    )
      .bind(d.id)
      .run();
    expect((await c.paso(d.id, 'llegue')).estado).toBe(200);
    const pin2 = (await e.m.llamar('GET', `/datos/viajes/${d.id}`, undefined, e.cliente.token))
      .datos.viaje.pin;
    expect((await c.paso(d.id, 'iniciar', { pin: pin2 })).estado).toBe(200);
    expect((await c.paso(d.id, 'terminar')).estado).toBe(200);
    expect((await misPuntos(e)).valorCentavos).toBe(20);
  });

  it('C-COBRA-PRESUPUESTO: cuando queda poco (menos del 20 %), la app lo avisa', async () => {
    const e = await escenarioVe();
    // 180 centavos de servicio el mes pasado: este mes se pueden pagar 90.
    const c = await ciudadLista(e, 180);
    for (let i = 0; i < 4; i++) {
      const v = await pedir(e, false);
      await hacerViaje(e, c, v.id, 1200);
    }
    // Usados 80 de 90: quedan 10 (11 %), «queda poco».
    expect((await misPuntos(e)).valorCentavos).toBe(80);
    const v = await pedir(e, false);
    await aceptarYEsperar(e, c, v.id, 60);
    const vv = (await e.m.llamar('GET', `/datos/viajes/${v.id}`, undefined, e.cliente.token)).datos
      .viaje;
    expect(vv.esperaPuntos.presupuesto).toBe('poco');
    expect(vv.esperaPuntos.aplica).toBe(true);
  });

  it('C-COBRA-POR-ESPERAR: si el conductor se detiene, cuenta como mucho la llegada estimada más el margen', async () => {
    const e = await escenarioVe();
    const c = await ciudadLista(e);
    // Estaba a 3 km: llegada estimada 585 s (factor 1,3 a 24 km/h); tope = máx(878, 585 + 180) = 878 s.
    const { id } = await pedir(e);
    await hacerViaje(e, c, id, 1800, 3);
    // 878 s cuentan: (878 − 600) ÷ 60 = 4 minutos pagados, no los 10 de media hora.
    expect((await misPuntos(e)).saldo).toBe(4);
  });

  it('tope de 10 minutos pagados (20 centavos) por viaje aunque espere media hora', async () => {
    const e = await escenarioVe();
    const c = await ciudadLista(e);
    const { id } = await pedir(e);
    await hacerViaje(e, c, id, 1800);
    expect((await misPuntos(e)).saldo).toBe(10);
    expect((await misPuntos(e)).valorCentavos).toBe(20);
  });

  it('los primeros 10 minutos no pagan; cancelar después de esperar tampoco', async () => {
    const e = await escenarioVe();
    const c = await ciudadLista(e);
    const corto = await pedir(e);
    await hacerViaje(e, c, corto.id, 650);
    expect((await misPuntos(e)).saldo).toBe(0);
    // Cancelar con el conductor en camino, después de esperarlo 20 minutos: tampoco suma.
    const cancelado = await pedir(e);
    await aceptarYEsperar(e, c, cancelado.id, 1200);
    expect(await cancelar(e, cancelado.id)).toBe(200);
    expect((await misPuntos(e)).saldo).toBe(0);
  });

  it('los puntos pagan SOLO el Servicio Divoox: el conductor cobra completo y Divoox recibe menos', async () => {
    const e = await escenarioVe();
    const c = await ciudadLista(e);
    const primero = await pedir(e);
    await hacerViaje(e, c, primero.id, 1800);
    expect((await misPuntos(e)).saldo).toBe(10);
    const divooxAntes = await libroDivoox(e);
    const conductorAntes = await saldoConductor(c);

    const { id, q } = await pedir(e);
    const precio = q.desglose.precioViaje as number;
    const servicio = Math.round(precio / 10);
    // 10 minutos ganados valen 20 centavos: pagan hasta eso del servicio.
    const monto = Math.min(servicio, 20);
    const puntos = monto === 20 ? 10 : Math.ceil((10 * monto) / 20);
    // La cotización: Viaje (lo cobra el conductor), Servicio Divoox, «Tu espera paga el servicio».
    expect(q.puntosEspera.usados).toEqual({ puntos, monto, servicio });
    expect(q.puntosEspera.quedan).toBe(10 - puntos);
    expect(q.puntosEspera.valor).toBe(20);
    expect(q.puntosEspera.quedanMonto).toBe(20 - monto);
    expect(q.tarifaServicio).toBe(servicio - monto);
    expect(q.total).toBe(precio + servicio - monto);
    expect(q.enMano.monto).toBe(precio + servicio - monto);
    // Al pedir, lo ganado queda apartado.
    expect((await misPuntos(e)).saldo).toBe(10 - puntos);
    // El conductor: lo suyo es el precio entero; a Divoox le entrega el servicio menos la rebaja.
    const oferta = (await c.yo('GET', '/datos/conductor/operaciones/ofertas')).datos.ofertas.find(
      (o: { operacionId: string }) => o.operacionId === id,
    );
    expect(oferta.enMano.monto).toBe(precio + servicio - monto);
    expect(oferta.gananciaCentavos).toBe(precio);
    expect(oferta.comisionDivoox).toBe(servicio - monto);
    await hacerViaje(e, c, id);
    const conductorDespues = await saldoConductor(c);
    expect(conductorAntes.disponible - conductorDespues.disponible).toBe(servicio - monto);
    expect(conductorDespues.reservado).toBe(0);
    // Divoox cobró el servicio menos la rebaja (la rebaja salió de su parte).
    expect((await libroDivoox(e)) - divooxAntes).toBe(servicio - monto);
  });

  it('con puntos que no alcanzan, pagan una parte del servicio y el resto lo paga la persona', async () => {
    const e = await escenarioVe();
    const c = await ciudadLista(e);
    const primero = await pedir(e);
    await hacerViaje(e, c, primero.id, 660); // 1 minuto pagado = 2 centavos
    expect((await misPuntos(e)).saldo).toBe(1);
    const conductorAntes = await saldoConductor(c);
    const { id, q } = await pedir(e);
    const precio = q.desglose.precioViaje as number;
    const servicio = Math.round(precio / 10);
    expect(q.puntosEspera.usados).toEqual({ puntos: 1, monto: 2, servicio });
    expect(q.tarifaServicio).toBe(servicio - 2);
    expect(q.total).toBe(precio + servicio - 2);
    const oferta = (await c.yo('GET', '/datos/conductor/operaciones/ofertas')).datos.ofertas.find(
      (o: { operacionId: string }) => o.operacionId === id,
    );
    // Lo suyo sigue siendo el precio entero; a Divoox le entrega el servicio menos lo de los puntos.
    expect(oferta.gananciaCentavos).toBe(precio);
    expect(oferta.comisionDivoox).toBe(servicio - 2);
    await hacerViaje(e, c, id);
    expect((await saldoConductor(c)).disponible).toBe(conductorAntes.disponible - (servicio - 2));
  });

  it('si el viaje que usó puntos se cancela, los puntos vuelven enteros (una vez)', async () => {
    const e = await escenarioVe();
    const c = await ciudadLista(e);
    const primero = await pedir(e);
    await hacerViaje(e, c, primero.id, 1800);
    const { id } = await pedir(e);
    expect((await misPuntos(e)).saldo).toBeLessThan(10);
    expect(await cancelar(e, id)).toBe(200);
    expect((await misPuntos(e)).saldo).toBe(10);
    await conciliarPuntosEspera(e.m.DB, e.cliente.id);
    expect((await misPuntos(e)).saldo).toBe(10);
    const tipos = (await misPuntos(e)).movimientos.map((m: { tipo: string }) => m.tipo);
    expect(tipos.sort()).toEqual(['devueltos', 'ganados', 'usados']);
  });

  it('una app de antes (sin la pieza de los puntos) no los usa: quedan guardados', async () => {
    const e = await escenarioVe();
    const c = await ciudadLista(e);
    const primero = await pedir(e);
    await hacerViaje(e, c, primero.id, 1800);
    const q = await cotizar(e, false);
    expect(q.puntosEspera ?? null).toBeNull();
    expect(q.tarifaServicio).toBeGreaterThan(0);
    expect(q.desglose.puntosEspera).toBeUndefined();
  });

  it('el panel ve los puntos y el historial de un cliente; otra persona no', async () => {
    const e = await escenarioVe();
    const c = await ciudadLista(e);
    const primero = await pedir(e);
    await hacerViaje(e, c, primero.id, 840);
    const r = await e.m.llamar(
      'GET',
      `/datos/admin/clientes/${e.cliente.id}/puntos-espera`,
      undefined,
      e.admin.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos.saldo).toBe(4);
    expect(r.datos.ganados).toBe(4);
    expect(r.datos.usados).toBe(0);
    expect(r.datos.movimientos[0]).toEqual(
      expect.objectContaining({ tipo: 'ganados', puntos: 4, segundos: expect.any(Number) }),
    );
    const ajeno = await e.m.llamar(
      'GET',
      `/datos/admin/clientes/${e.cliente.id}/puntos-espera`,
      undefined,
      e.cliente.token,
    );
    expect(ajeno.estado).toBe(403);
  });

  it('canario: verde normal y rojo si alguien queda con puntos en negativo', async () => {
    const e = await escenarioVe();
    expect(await saludEsperaPuntos(e.m.DB)).toBe('ok');
    const s = await e.m.llamar('GET', '/datos/salud');
    expect(s.datos.piezas.esperaPuntos).toBe('ok');
    await e.m.DB.prepare(
      `INSERT INTO espera_puntos (id, cliente_id, operacion_id, tipo, puntos, monto_centavos, referencia)
       VALUES ('x1', ?, 'op-x', 'usados', -3, 30, 'usados:op-x')`,
    )
      .bind(e.cliente.id)
      .run();
    expect(await saludEsperaPuntos(e.m.DB)).toBe('error');
  });

  it('el libro no se edita ni se borra (inmutable desde la base)', async () => {
    const e = await escenarioVe();
    await e.m.DB.prepare(
      `INSERT INTO espera_puntos (id, cliente_id, operacion_id, tipo, puntos, segundos, referencia)
       VALUES ('g1', ?, 'op-g', 'ganados', 2, 250, 'ganados:op-g')`,
    )
      .bind(e.cliente.id)
      .run();
    await expect(
      e.m.DB.prepare("UPDATE espera_puntos SET puntos = 9 WHERE id = 'g1'").run(),
    ).rejects.toThrow(/espera_puntos/);
    await expect(e.m.DB.prepare("DELETE FROM espera_puntos WHERE id = 'g1'").run()).rejects.toThrow(
      /espera_puntos/,
    );
    // Y un «ganados» de más de 100 puntos (el tope más alto que deja el panel) no entra.
    await expect(
      e.m.DB.prepare(
        `INSERT INTO espera_puntos (id, cliente_id, tipo, puntos, referencia)
         VALUES ('g2', ?, 'ganados', 101, 'ganados:op-h')`,
      )
        .bind(e.cliente.id)
        .run(),
    ).rejects.toThrow();
  });
});

/** El panel cambia la promoción de un país o de una ciudad. */
const promo = (
  e: EscenarioVe,
  cuerpo: { pais: string; ciudad?: string; regla: ReglaEsperaPuntos | null },
  token = e.admin.token,
) => e.m.llamar('PUT', '/datos/admin/espera-puntos/promo', cuerpo, token);

const MEDIO_DOLAR: ReglaEsperaPuntos = { ...REGLA_ESPERA_PUNTOS, centavosUnidad: 50 };

describe('C-ESPERA-PUNTOS-PROMO: la promoción se configura por país y por ciudad', () => {
  it('el panel la cambia y cada cambio queda en el historial (quién, cuándo, antes → después)', async () => {
    const e = await escenarioVe();
    await abrirCaracas(e);
    const r0 = await e.m.llamar(
      'GET',
      '/datos/admin/espera-puntos/promo',
      undefined,
      e.admin.token,
    );
    expect(r0.estado).toBe(200);
    expect(r0.datos.fabrica).toEqual(REGLA_ESPERA_PUNTOS);
    expect(r0.datos.ciudades.some((z: { id: string }) => z.id === CCS.id)).toBe(true);
    expect((await promo(e, { pais: 'VE', regla: MEDIO_DOLAR })).estado).toBe(200);
    const r = await promo(e, {
      pais: 'VE',
      ciudad: CCS.id,
      regla: { ...MEDIO_DOLAR, puntosPorMinuto: 2 },
    });
    expect(r.estado).toBe(200);
    expect(r.datos.reglas).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ pais: 'VE', ciudad: null, regla: MEDIO_DOLAR }),
        expect.objectContaining({ pais: 'VE', ciudad: CCS.id }),
      ]),
    );
    expect(r.datos.historial[0]).toEqual(
      expect.objectContaining({
        pais: 'VE',
        ciudad: CCS.id,
        antes: null,
        despues: { ...MEDIO_DOLAR, puntosPorMinuto: 2 },
        quien: expect.any(String),
        cuando: expect.any(String),
      }),
    );
    // La ciudad vuelve a la regla del país: también queda en el historial.
    const v = await promo(e, { pais: 'VE', ciudad: CCS.id, regla: null });
    expect(v.datos.historial[0]).toEqual(
      expect.objectContaining({ antes: { ...MEDIO_DOLAR, puntosPorMinuto: 2 }, despues: null }),
    );
    expect(v.datos.historial).toHaveLength(3);
    // Fuera de rango o de otro país: no se guarda.
    expect((await promo(e, { pais: 'VE', regla: { ...MEDIO_DOLAR, tope: 500 } })).estado).toBe(400);
    expect((await promo(e, { pais: 'US', ciudad: CCS.id, regla: MEDIO_DOLAR })).estado).toBe(422);
    // Un cliente no la ve ni la cambia; el historial no se borra.
    expect((await promo(e, { pais: 'VE', regla: null }, e.cliente.token)).estado).toBe(403);
    await expect(e.m.DB.prepare('DELETE FROM espera_puntos_promo_historial').run()).rejects.toThrow(
      /espera_puntos_promo_historial/,
    );
  });

  it('un cambio vale solo para esperas nuevas y los puntos ya ganados conservan su valor', async () => {
    const e = await escenarioVe();
    const c = await ciudadLista(e);
    // Un viaje que nació con la regla de fábrica: 15 minutos = 5 pagados = 10 centavos.
    const a = await pedir(e);
    expect(
      (await promo(e, { pais: 'VE', regla: { ...MEDIO_DOLAR, puntosPorMinuto: 2 } })).estado,
    ).toBe(200);
    await hacerViaje(e, c, a.id, 900);
    let p = await misPuntos(e);
    expect(p.saldo).toBe(5);
    expect(p.valorCentavos).toBe(10);
    // Uno nuevo nace con la regla nueva: 15 minutos = 10 puntos (tope) a 1 centavo = 10 centavos.
    const b = await pedir(e, false);
    const vb = await e.m.llamar('GET', `/datos/viajes/${b.id}`, undefined, e.cliente.token);
    expect(vb.datos.viaje.esperaPuntos.regla).toEqual({ ...MEDIO_DOLAR, puntosPorMinuto: 2 });
    await hacerViaje(e, c, b.id, 900);
    p = await misPuntos(e);
    expect(p.saldo).toBe(15);
    // Los 5 de antes siguen valiendo 10 centavos aunque hoy cada punto valga 1.
    expect(p.valorCentavos).toBe(20);
  });

  it('apagada: no hay tarjeta ni puntos nuevos, y los ya ganados se siguen usando', async () => {
    const e = await escenarioVe();
    const c = await ciudadLista(e);
    const a = await pedir(e);
    await hacerViaje(e, c, a.id, 1080);
    expect((await misPuntos(e)).saldo).toBe(8);
    expect(
      (
        await promo(e, {
          pais: 'VE',
          ciudad: CCS.id,
          regla: { ...REGLA_ESPERA_PUNTOS, activa: false },
        })
      ).estado,
    ).toBe(200);
    const b = await pedir(e);
    // Los puntos ganados pagan el servicio aunque la promoción esté apagada.
    expect(b.q.puntosEspera.usados.puntos).toBeGreaterThan(0);
    const vb = await e.m.llamar('GET', `/datos/viajes/${b.id}`, undefined, e.cliente.token);
    expect(vb.datos.viaje.esperaPuntos.aplica).toBe(false);
    await hacerViaje(e, c, b.id, 1500);
    const tipos = (await misPuntos(e)).movimientos.map((m: { tipo: string }) => m.tipo);
    expect(tipos.filter((t: string) => t === 'ganados')).toHaveLength(1);
  });

  // CANDADO DE RICHARD: el descuento lo paga Divoox de su parte. Al conductor NUNCA se le descuenta
  // nada: cobra su viaje completo, con cualquier regla. Si algún día los puntos tocan su pago, esto falla.
  for (const regla of [
    REGLA_ESPERA_PUNTOS,
    MEDIO_DOLAR,
    {
      ...REGLA_ESPERA_PUNTOS,
      puntosUnidad: 3,
      centavosUnidad: 100,
      tope: 100,
      puntosPorMinuto: 10,
    },
  ])
    it(`el descuento NUNCA toca el pago del conductor (${regla.puntosUnidad} puntos = ${regla.centavosUnidad} centavos)`, async () => {
      const e = await escenarioVe();
      await abrirCaracas(e);
      expect((await promo(e, { pais: 'VE', regla })).estado).toBe(200);
      const c = await conductorListoVe(e, 300);
      await servicioDelMesPasado(e, c);
      const a = await pedir(e);
      await hacerViaje(e, c, a.id, 1800);
      expect((await misPuntos(e)).saldo).toBeGreaterThan(0);
      const conductorAntes = await saldoConductor(c);
      const divooxAntes = await libroDivoox(e);
      const { id, q } = await pedir(e);
      const precio = q.desglose.precioViaje as number;
      const servicio = q.puntosEspera.usados.servicio as number;
      const rebaja = q.puntosEspera.usados.monto as number;
      expect(rebaja).toBeGreaterThan(0);
      // Lo que paga la persona baja; el viaje del conductor no.
      expect(q.total).toBe(precio + servicio - rebaja);
      const oferta = (await c.yo('GET', '/datos/conductor/operaciones/ofertas')).datos.ofertas.find(
        (o: { operacionId: string }) => o.operacionId === id,
      );
      expect(oferta.gananciaCentavos).toBe(precio);
      expect(oferta.comisionDivoox).toBe(servicio - rebaja);
      await hacerViaje(e, c, id);
      // Cobró en mano precio + servicio − rebaja y entregó servicio − rebaja: le queda su precio entero.
      const despues = await saldoConductor(c);
      expect(conductorAntes.disponible - despues.disponible).toBe(servicio - rebaja);
      expect(q.total - (conductorAntes.disponible - despues.disponible)).toBe(precio);
      // Divoox recibió el servicio menos la rebaja: el descuento salió de su parte.
      expect((await libroDivoox(e)) - divooxAntes).toBe(servicio - rebaja);
    });
});
