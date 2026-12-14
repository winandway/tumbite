import { describe, expect, it } from 'vitest';
import {
  CIUDAD_PRUEBAS_VENEZUELA as CCS,
  type ReglaEsperaPuntos,
  REGLA_ESPERA_PUNTOS,
  ejemploEspera,
  puntosParaElServicio,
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
 * C-ESPERA-PUNTOS (13 dic 2026, Richard; candados de Gerencia) — Venezuela (viajes de personas en
 * dólares con «Servicio Divoox»). Los primeros 2 minutos buscando no dan puntos; luego 1 por minuto
 * completo, tope 10. Solo cuentan si el viaje termina. 10 puntos = 1 USD y SOLO pagan el servicio de
 * Divoox del viaje siguiente: el conductor cobra completo. Nada se acredita ni se descuenta dos veces.
 */

describe('C-ESPERA-PUNTOS: la regla (una sola pieza para servidor, app y panel)', () => {
  it('0 puntos los primeros 2 minutos, luego 1 por minuto completo, tope 10', () => {
    expect(puntosPorEspera(0)).toBe(0);
    expect(puntosPorEspera(6)).toBe(0);
    expect(puntosPorEspera(119)).toBe(0);
    expect(puntosPorEspera(120)).toBe(0);
    expect(puntosPorEspera(179)).toBe(0);
    expect(puntosPorEspera(180)).toBe(1);
    expect(puntosPorEspera(239)).toBe(1);
    expect(puntosPorEspera(240)).toBe(2);
    expect(puntosPorEspera(720)).toBe(10);
    expect(puntosPorEspera(5000)).toBe(10);
    expect(puntosPorEspera(Number.NaN)).toBe(0);
  });

  it('el reloj y el próximo punto se cuentan igual que la regla', () => {
    expect(relojEspera(157)).toBe('2:37');
    expect(relojEspera(5)).toBe('0:05');
    expect(segundosParaProximoPunto(0)).toBe(180);
    expect(segundosParaProximoPunto(157)).toBe(23);
    expect(segundosParaProximoPunto(180)).toBe(60);
    expect(segundosParaProximoPunto(200)).toBe(40);
    expect(segundosParaProximoPunto(720)).toBeNull();
    expect(avanceHaciaProximoPunto(90)).toBeCloseTo(0.5);
    expect(avanceHaciaProximoPunto(210)).toBeCloseTo(0.5);
    expect(avanceHaciaProximoPunto(900)).toBe(1);
  });

  it('los puntos cubren el servicio entero si alcanzan, nunca más que el servicio', () => {
    // 10 puntos que valen 100 centavos (la regla de fábrica).
    expect(puntosParaElServicio(10, 100, 30)).toEqual({ puntos: 3, monto: 30 });
    expect(puntosParaElServicio(10, 100, 25)).toEqual({ puntos: 3, monto: 25 });
    expect(puntosParaElServicio(2, 20, 30)).toEqual({ puntos: 2, monto: 20 });
    expect(puntosParaElServicio(0, 0, 30)).toEqual({ puntos: 0, monto: 0 });
    expect(puntosParaElServicio(10, 100, 0)).toEqual({ puntos: 0, monto: 0 });
    // 10 puntos que valen 50 centavos (10 puntos = 0,50 USD): pagan con lo que valen, no más.
    expect(puntosParaElServicio(10, 50, 30)).toEqual({ puntos: 6, monto: 30 });
    expect(puntosParaElServicio(10, 50, 80)).toEqual({ puntos: 10, monto: 50 });
  });

  it('la regla se configura: minutos sin puntos, puntos por minuto, valor y tope', () => {
    const r: ReglaEsperaPuntos = {
      activa: true,
      minutosSinPuntos: 2,
      puntosPorMinuto: 1,
      puntosUnidad: 10,
      centavosUnidad: 50,
      tope: 10,
    };
    // El ejemplo del panel: «un cliente que espera 7 minutos gana 5 puntos = 0,25 USD».
    expect(ejemploEspera(7, r)).toEqual({ puntos: 5, centavos: 25 });
    expect(ejemploEspera(7, REGLA_ESPERA_PUNTOS)).toEqual({ puntos: 5, centavos: 50 });
    expect(ejemploEspera(7, { ...r, puntosPorMinuto: 2 })).toEqual({ puntos: 10, centavos: 50 });
    expect(ejemploEspera(30, { ...r, tope: 4 })).toEqual({ puntos: 4, centavos: 20 });
    expect(ejemploEspera(1, { ...r, minutosSinPuntos: 0 })).toEqual({ puntos: 1, centavos: 5 });
    // Apagada: nada.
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

async function hacerViaje(e: EscenarioVe, c: Conductor, id: string, enCamino = 0, km = 20) {
  await aceptarYEsperar(e, c, id, enCamino, km);
  expect((await c.paso(id, 'llegue')).estado).toBe(200);
  const pin = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token)).datos
    .viaje.pin;
  expect((await c.paso(id, 'iniciar', { pin })).estado).toBe(200);
  expect((await c.paso(id, 'terminar')).estado).toBe(200);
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
  it('C-COBRA-POR-ESPERAR: buscar conductor no cuenta; 5 minutos con el conductor en camino dan 3 puntos al terminar', async () => {
    const e = await escenarioVe();
    await abrirCaracas(e);
    const c = await conductorListoVe(e, 300);
    const { id } = await pedir(e);
    // Diez minutos buscando conductor: no cuentan nada.
    await esperó(e, id, 600);
    const buscando = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token))
      .datos.viaje;
    expect(buscando.esperaPuntos.aplica).toBe(true);
    expect(buscando.esperaPuntos.segundos).toBe(0);
    // El conductor acepta y la persona lo espera 5 minutos: la app ve los segundos del servidor.
    await aceptarYEsperar(e, c, id, 300);
    const enCamino = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token))
      .datos.viaje;
    expect(enCamino.estado).toBe('asignado');
    expect(enCamino.esperaPuntos.segundos).toBeGreaterThanOrEqual(299);
    expect(enCamino.esperaPuntos.segundos).toBeLessThan(310);
    expect(enCamino.esperaPuntos.topeS).toBeGreaterThan(600);
    expect((await misPuntos(e)).saldo).toBe(0);
    expect((await c.paso(id, 'llegue')).estado).toBe(200);
    const pin = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token)).datos
      .viaje.pin;
    expect((await c.paso(id, 'iniciar', { pin })).estado).toBe(200);
    expect((await c.paso(id, 'terminar')).estado).toBe(200);
    const p = await misPuntos(e);
    expect(p.saldo).toBe(3);
    expect(p.valorCentavos).toBe(30);
    // C-COBRA-DOLAR: lo ganado en total, en centavos (la tarjeta de cada dólar entero).
    expect(p.ganadosCentavos).toBe(30);
    expect(p.movimientos).toEqual([
      expect.objectContaining({ tipo: 'ganados', puntos: 3, operacionId: id }),
    ]);
    // El viaje terminado dice cuántos ganó.
    const fin = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token)).datos
      .viaje;
    expect(fin.esperaPuntos.ganados).toBe(3);
    // Repetir la conciliación no duplica nada.
    await conciliarPuntosEspera(e.m.DB, e.cliente.id);
    await conciliarPuntosEspera(e.m.DB, e.cliente.id);
    expect((await misPuntos(e)).saldo).toBe(3);
  });

  it('C-COBRA-POR-ESPERAR: si el conductor se detiene, cuenta como mucho la llegada estimada más el margen', async () => {
    const e = await escenarioVe();
    await abrirCaracas(e);
    const c = await conductorListoVe(e, 300);
    // Estaba a 1 km: llegada estimada 195 s (factor 1,3 a 24 km/h); tope = máx(293, 195 + 180) = 375 s.
    const { id } = await pedir(e);
    await hacerViaje(e, c, id, 1800, 1);
    // 375 s cuentan: (375 − 120) ÷ 60 = 4 puntos, no los 10 de media hora.
    expect((await misPuntos(e)).saldo).toBe(4);
  });

  it('tope de 10 puntos por viaje aunque espere media hora', async () => {
    const e = await escenarioVe();
    await abrirCaracas(e);
    const c = await conductorListoVe(e, 300);
    const { id } = await pedir(e);
    await hacerViaje(e, c, id, 1800);
    expect((await misPuntos(e)).saldo).toBe(10);
  });

  it('menos de 3 minutos no da puntos; cancelar después de esperar tampoco', async () => {
    const e = await escenarioVe();
    await abrirCaracas(e);
    const c = await conductorListoVe(e, 300);
    const corto = await pedir(e);
    await hacerViaje(e, c, corto.id, 170);
    expect((await misPuntos(e)).saldo).toBe(0);
    // Cancelar con el conductor en camino, después de esperarlo 10 minutos: tampoco suma.
    const cancelado = await pedir(e);
    await aceptarYEsperar(e, c, cancelado.id, 600);
    expect(await cancelar(e, cancelado.id)).toBe(200);
    expect((await misPuntos(e)).saldo).toBe(0);
  });

  it('los puntos pagan SOLO el Servicio Divoox: el conductor cobra completo y Divoox recibe menos', async () => {
    const e = await escenarioVe();
    await abrirCaracas(e);
    const c = await conductorListoVe(e, 300);
    const primero = await pedir(e);
    await hacerViaje(e, c, primero.id, 1800);
    expect((await misPuntos(e)).saldo).toBe(10);
    const divooxAntes = await libroDivoox(e);
    const conductorAntes = await saldoConductor(c);

    const { id, q } = await pedir(e);
    const precio = q.desglose.precioViaje as number;
    const servicio = Math.round(precio / 10);
    const puntos = Math.ceil(servicio / 10);
    // La cotización: Viaje (lo cobra el conductor), Servicio Divoox, «Tus puntos pagan el servicio».
    expect(q.puntosEspera.usados).toEqual({ puntos, monto: servicio, servicio });
    expect(q.puntosEspera.quedan).toBe(10 - puntos);
    // Lo que queda vale lo que valían los 10 puntos (1 USD) menos lo que pagó el servicio.
    expect(q.puntosEspera.valor).toBe(100);
    expect(q.puntosEspera.quedanMonto).toBe(100 - servicio);
    expect(q.tarifaServicio).toBe(0);
    expect(q.total).toBe(precio);
    expect(q.enMano.monto).toBe(precio);
    // Al pedir, los puntos quedan apartados.
    expect((await misPuntos(e)).saldo).toBe(10 - puntos);
    // El conductor: cobra el precio entero en mano y no le toca entregar nada a Divoox.
    const oferta = (await c.yo('GET', '/datos/conductor/operaciones/ofertas')).datos.ofertas.find(
      (o: { operacionId: string }) => o.operacionId === id,
    );
    expect(oferta.enMano.monto).toBe(precio);
    expect(oferta.gananciaCentavos).toBe(precio);
    expect(oferta.comisionDivoox).toBe(0);
    await hacerViaje(e, c, id);
    const conductorDespues = await saldoConductor(c);
    expect(conductorDespues.disponible).toBe(conductorAntes.disponible);
    expect(conductorDespues.reservado).toBe(0);
    // Divoox no cobró el servicio de este viaje (lo pagaron los puntos de su parte).
    expect(await libroDivoox(e)).toBe(divooxAntes);
  });

  it('con puntos que no alcanzan, pagan una parte del servicio y el resto lo paga la persona', async () => {
    const e = await escenarioVe();
    await abrirCaracas(e);
    const c = await conductorListoVe(e, 300);
    const primero = await pedir(e);
    await hacerViaje(e, c, primero.id, 180); // 1 punto
    expect((await misPuntos(e)).saldo).toBe(1);
    const conductorAntes = await saldoConductor(c);
    const { id, q } = await pedir(e);
    const precio = q.desglose.precioViaje as number;
    const servicio = Math.round(precio / 10);
    expect(q.puntosEspera.usados).toEqual({ puntos: 1, monto: 10, servicio });
    expect(q.tarifaServicio).toBe(servicio - 10);
    expect(q.total).toBe(precio + servicio - 10);
    const oferta = (await c.yo('GET', '/datos/conductor/operaciones/ofertas')).datos.ofertas.find(
      (o: { operacionId: string }) => o.operacionId === id,
    );
    // Lo suyo sigue siendo el precio entero; a Divoox le entrega el servicio menos lo de los puntos.
    expect(oferta.gananciaCentavos).toBe(precio);
    expect(oferta.comisionDivoox).toBe(servicio - 10);
    await hacerViaje(e, c, id);
    expect((await saldoConductor(c)).disponible).toBe(conductorAntes.disponible - (servicio - 10));
  });

  it('si el viaje que usó puntos se cancela, los puntos vuelven enteros (una vez)', async () => {
    const e = await escenarioVe();
    await abrirCaracas(e);
    const c = await conductorListoVe(e, 300);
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
    await abrirCaracas(e);
    const c = await conductorListoVe(e, 300);
    const primero = await pedir(e);
    await hacerViaje(e, c, primero.id, 1800);
    const q = await cotizar(e, false);
    expect(q.puntosEspera ?? null).toBeNull();
    expect(q.tarifaServicio).toBeGreaterThan(0);
    expect(q.desglose.puntosEspera).toBeUndefined();
  });

  it('el panel ve los puntos y el historial de un cliente; otra persona no', async () => {
    const e = await escenarioVe();
    await abrirCaracas(e);
    const c = await conductorListoVe(e, 300);
    const primero = await pedir(e);
    await hacerViaje(e, c, primero.id, 400);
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
    await abrirCaracas(e);
    const c = await conductorListoVe(e, 300);
    // Un viaje que nació con la regla de fábrica: 5 minutos = 3 puntos = 0,30 USD.
    const a = await pedir(e);
    expect(
      (await promo(e, { pais: 'VE', regla: { ...MEDIO_DOLAR, puntosPorMinuto: 2 } })).estado,
    ).toBe(200);
    await hacerViaje(e, c, a.id, 300);
    let p = await misPuntos(e);
    expect(p.saldo).toBe(3);
    expect(p.valorCentavos).toBe(30);
    // Uno nuevo nace con la regla nueva: 5 minutos = 6 puntos a 0,05 USD = 0,30 USD.
    const b = await pedir(e, false);
    const vb = await e.m.llamar('GET', `/datos/viajes/${b.id}`, undefined, e.cliente.token);
    expect(vb.datos.viaje.esperaPuntos.regla).toEqual({ ...MEDIO_DOLAR, puntosPorMinuto: 2 });
    await hacerViaje(e, c, b.id, 300);
    p = await misPuntos(e);
    expect(p.saldo).toBe(9);
    // Los 3 de antes siguen valiendo 0,30 aunque hoy 10 puntos valgan 0,50.
    expect(p.valorCentavos).toBe(60);
  });

  it('apagada: no hay tarjeta ni puntos nuevos, y los ya ganados se siguen usando', async () => {
    const e = await escenarioVe();
    await abrirCaracas(e);
    const c = await conductorListoVe(e, 300);
    const a = await pedir(e);
    await hacerViaje(e, c, a.id, 600);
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
    await hacerViaje(e, c, b.id, 900);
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
