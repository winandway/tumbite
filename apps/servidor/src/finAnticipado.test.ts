import { describe, expect, it } from 'vitest';
import { CIUDAD_EL_VIGIA as EVG, esquemaTarifaViaje, horaLocal } from '@tumbite/compartido';
import { CUENTA_TUMBITE, saludLibro } from './internacional/libro';
import { conductorListoEn, escenarioVe } from './pruebas/motoVe';
import { saldoDeCliente, saludSaldoClientes } from './saldoCliente';
import { sembrarTabuladorVigia } from './semillaTabuladorVigia';
import { TABULADOR_EL_VIGIA } from './tabuladorElVigia';
import { type MedidasViaje, evaluarViajeReal } from './viajeReal';
import { distanciaCobrable, precioAlBajarseAntes } from './finAnticipado';

/**
 * C-FIN-ANTICIPADO (9 dic 2026) — todos los países. El pasajero se bajó antes del destino y el
 * conductor lo confirmó en la app: el viaje se paga solo (sin revisión) y se cobra lo recorrido.
 * Los tres casos son los viajes reales de Ciudad Guayana del 8 y 9 de diciembre, con sus medidas de
 * producción; los dos de El Vigía (4 dic, sin moverse) tienen que SEGUIR en revisión.
 */

/** Los tres de Guayana: cotizado, medido por el servidor, duración y metros al destino al terminar. */
const GUAYANA: Record<string, MedidasViaje> = {
  // Modesto Farfan, Carro: recorrió de más y terminó a 533 m del destino.
  e6f7878a: {
    cotizadaM: 2607,
    cotizadaS: 335,
    recorridoM: 4205,
    duracionS: 556,
    alDestinoM: 533,
    pasajeroCerca: 2,
    pasajeroLejos: 0,
  },
  // Kriss Keiner Gutiérrez, Moto: 762 m de 10,9 km, terminó a 8,9 km del destino.
  '0b9cecc3': {
    cotizadaM: 10859,
    cotizadaS: 962,
    recorridoM: 762,
    duracionS: 192,
    alDestinoM: 8919,
    pasajeroCerca: 0,
    pasajeroLejos: 0,
  },
  // Aicardo José Ramírez García, Carro: 316 m en 68 s de 2,2 km cotizados, a 1,6 km del destino.
  '216a7692': {
    cotizadaM: 2215,
    cotizadaS: 315,
    recorridoM: 316,
    duracionS: 68,
    alDestinoM: 1568,
    pasajeroCerca: 0,
    pasajeroLejos: 0,
  },
};

describe('C-FIN-ANTICIPADO · revisión del viaje real', () => {
  it('los tres viajes de Guayana con «se bajó antes» confirmado se pagan solos', () => {
    for (const [op, m] of Object.entries(GUAYANA))
      expect(evaluarViajeReal({ ...m, bajoAntes: true }), op).toEqual([]);
  });

  it('sin la confirmación (app vieja o ubicación vieja) siguen yendo a revisión', () => {
    for (const [op, m] of Object.entries(GUAYANA))
      expect(evaluarViajeReal(m), op).toContain('lejos_destino');
  });

  it('lo raro sigue en revisión aunque confirme: sin moverse (los dos de El Vigía) y pasajero lejos', () => {
    const vigia = { cotizadaM: 698, cotizadaS: 150, duracionS: 60, alDestinoM: 573 };
    expect(
      evaluarViajeReal({
        ...vigia,
        recorridoM: 0,
        pasajeroCerca: 0,
        pasajeroLejos: 0,
        bajoAntes: true,
      }),
    ).toEqual(['sin_moverse']);
    expect(
      evaluarViajeReal({
        ...vigia,
        recorridoM: 55,
        pasajeroCerca: 0,
        pasajeroLejos: 0,
        bajoAntes: true,
      }),
    ).toEqual(['sin_moverse']);
    expect(
      evaluarViajeReal({
        ...GUAYANA.e6f7878a!,
        pasajeroCerca: 1,
        pasajeroLejos: 3,
        bajoAntes: true,
      }),
    ).toEqual(['pasajero_lejos']);
  });
});

/** Las tarifas copiadas en la cotización de cada viaje (producción, Ciudad Guayana). */
const CARRO_MODESTO = esquemaTarifaViaje.parse({ base: 150, porKm: 45, porMinuto: 6, minimo: 250 });
const CARRO_AICARDO = esquemaTarifaViaje.parse({ base: 210, porKm: 13, porMinuto: 6, minimo: 250 });
const MOTO_KRISS = esquemaTarifaViaje.parse({ base: 50, porKm: 22, porMinuto: 3, minimo: 100 });

describe('C-FIN-ANTICIPADO · precio al bajarse antes', () => {
  it('Kriss (Moto, precio calculado 3,71): se cobra lo recorrido con la tarifa mínima → 1,00', () => {
    const dg = precioAlBajarseAntes({
      tarifa: MOTO_KRISS,
      multiplicadorPb: 10_000,
      recargoNochePb: 0,
      recorrido: {
        medidoM: 762,
        duracionS: 192,
        origen: { lat: 8.2823431, lng: -62.7237878 },
        fin: { lat: 8.2850067, lng: -62.723755 },
      },
      precioOriginal: 371,
      sector: null,
    });
    expect(dg.total).toBe(100);
  });

  it('precio fijo de sector: no se prorratea por km; sin sector donde se bajó, la tarifa con su mínimo', () => {
    // Aicardo: sector de 2,50 $; se bajó a 316 m → la tarifa de la ciudad da menos que el mínimo: 2,50.
    const aicardo = precioAlBajarseAntes({
      tarifa: CARRO_AICARDO,
      multiplicadorPb: 10_000,
      recargoNochePb: 0,
      recorrido: {
        medidoM: 316,
        duracionS: 68,
        origen: { lat: 8.285858, lng: -62.7225152 },
        fin: { lat: 8.2866317, lng: -62.7231617 },
      },
      precioOriginal: 250,
      sector: null,
    });
    expect(aicardo.total).toBe(250);
    // Modesto: recorrió más de lo cotizado; bajarse antes nunca sube el precio pedido (2,50).
    const modesto = precioAlBajarseAntes({
      tarifa: CARRO_MODESTO,
      multiplicadorPb: 10_000,
      recargoNochePb: 0,
      recorrido: {
        medidoM: 4205,
        duracionS: 556,
        origen: { lat: 8.2840689, lng: -62.7254029 },
        fin: { lat: 8.2952256, lng: -62.7325441 },
      },
      precioOriginal: 250,
      sector: null,
    });
    expect(modesto.total).toBe(250);
  });

  it('se bajó dentro de otro sector del tabulador: paga el precio de ESE sector', () => {
    const dg = precioAlBajarseAntes({
      tarifa: CARRO_MODESTO,
      multiplicadorPb: 10_000,
      recargoNochePb: 0,
      recorrido: {
        medidoM: 3000,
        duracionS: 400,
        origen: { lat: 8.28, lng: -62.72 },
        fin: { lat: 8.3, lng: -62.73 },
      },
      precioOriginal: 600,
      sector: { id: 'sector-x', precio: 300, exacto: true },
    });
    expect(dg.total).toBe(300);
    expect(dg.precioZona).toBe(300);
  });

  it('GPS cortado: la distancia es la línea recta por el factor de calle si es mayor que la medida', () => {
    const r = {
      medidoM: 0,
      duracionS: 300,
      origen: { lat: 8.28, lng: -62.72 },
      fin: { lat: 8.29, lng: -62.72 },
    };
    expect(distanciaCobrable(MOTO_KRISS, r)).toBeGreaterThan(1400);
  });
});

/* ---------- De punta a punta, por la API, como las apps (El Vigía, Moto, Saldo Divoox) ---------- */

const CENTRO = { lat: EVG.lat, lng: EVG.lng, direccion: 'Plaza Bolívar de El Vigía' };
const APARATO = 'aparato-fin-anticipado-1';
const KM9 = (() => {
  const d = TABULADOR_EL_VIGIA.find((x) => x.nombre === 'KM 9');
  if (!d) throw new Error('KM 9');
  return { lat: d.lat, lng: d.lng, direccion: 'KM 9' };
})();

async function viajeConSaldo() {
  const e = await escenarioVe();
  const r = await e.m.llamar(
    'POST',
    '/datos/admin/viajes/ciudades',
    {
      servicio: 'moto',
      zona: {
        id: EVG.id,
        nombre: EVG.nombre,
        lat: EVG.lat,
        lng: EVG.lng,
        radioKm: EVG.radioKm,
        zonaHoraria: EVG.zonaHoraria,
      },
      motivo: 'El Vigía para Moto',
    },
    e.admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  expect(await sembrarTabuladorVigia(e.m.DB)).not.toBeNull();
  // De día (la prueba no depende de la hora en que corre).
  const h = horaLocal(new Date(), EVG.zonaHoraria);
  await e.m.DB.prepare(
    "UPDATE tarifas_viaje SET noche_desde_h = ?, noche_hasta_h = ? WHERE zona_id = ? AND servicio_id = 'moto' AND activa = 1",
  )
    .bind((h + 2) % 24, (h + 4) % 24, EVG.id)
    .run();
  const carga = await e.m.llamar(
    'POST',
    `/datos/admin/saldo-clientes/${e.cliente.id}/cargas`,
    { monto: 1000, motivo: 'carrera_regalo', idempotencia: 'carga-fin-anticipado-1' },
    e.admin.token,
  );
  expect(carga.estado, JSON.stringify(carga.datos)).toBe(201);
  let n = 0;
  const pasajero = (metodo: string, ruta: string, cuerpo?: unknown) =>
    e.m.llamar(metodo, ruta, cuerpo, e.cliente.token, {
      'idempotency-key': `fin-anticipado-${++n}-abcdef`,
      'x-aparato': APARATO,
    });
  const c = await conductorListoEn(e, {
    zonaId: EVG.id,
    origen: CENTRO,
    saldo: 1000,
    nombre: 'Conductor Vigía',
  });
  const q = await pasajero('POST', '/datos/viajes/cotizar', {
    servicio: 'moto',
    origen: CENTRO,
    destino: KM9,
    tarifaServicio: true,
  });
  expect(q.estado, JSON.stringify(q.datos)).toBe(201);
  const total = q.datos.cotizacion.total as number;
  const p = await pasajero('POST', '/datos/viajes', {
    cotizacionId: q.datos.cotizacion.id,
    metodoPago: 'saldo',
    usarSaldo: true,
  });
  expect(p.estado, JSON.stringify(p.datos)).toBe(201);
  const id = p.datos.viaje.id as string;
  expect((await c.paso(id, 'aceptar')).estado).toBe(200);
  expect((await c.paso(id, 'llegue')).estado).toBe(200);
  const pin = (await pasajero('GET', `/datos/viajes/${id}`)).datos.viaje.pin;
  expect((await c.paso(id, 'iniciar', { pin })).estado).toBe(200);
  // «Terminar» DONDE está el conductor (el ayudante `paso` lo lleva al destino antes de terminar).
  let k = 0;
  const terminarAqui = async (cuerpo: unknown = {}) => {
    const r = await e.m.crudo(`/datos/conductor/operaciones/${id}/terminar`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${c.rep.token}`,
        'content-type': 'application/json',
        'idempotency-key': `fin-anticipado-terminar-${++k}-abcdef`,
      },
      body: JSON.stringify(cuerpo),
    });
    return { estado: r.status, datos: (await r.json()) as Record<string, unknown> };
  };
  return { e, c, id, total, terminarAqui };
}

describe('C-FIN-ANTICIPADO · de punta a punta con Saldo Divoox', () => {
  it('se bajó a mitad de camino: «Sí, se bajó antes» paga al conductor sin revisión y cobra lo recorrido', async () => {
    const { e, c, id, total, terminarAqui } = await viajeConSaldo();
    expect(total).toBe(300);
    // Recorrió un tercio y el pasajero se bajó: el conductor está a mitad de camino, lejos del destino.
    const fin = {
      lat: CENTRO.lat + (KM9.lat - CENTRO.lat) / 3,
      lng: CENTRO.lng + (KM9.lng - CENTRO.lng) / 3,
    };
    await e.m.DB.batch([
      e.m.DB.prepare(
        `UPDATE viajes SET iniciado_en = datetime('now', '-6 minutes'),
                distancia_m_real = (SELECT distancia_m / 3 FROM cotizaciones_viaje WHERE operacion_id = ?1)
          WHERE operacion_id = ?1`,
      ).bind(id),
      e.m.DB.prepare(
        "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
      ).bind(fin.lat, fin.lng, c.rep.id),
    ]);
    expect((await terminarAqui({ fueraDestino: 'preguntar' })).estado).toBe(409);
    const r = await terminarAqui({ fueraDestino: 'confirmado' });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos).toMatchObject({ regaloEnRevision: false, cobrarEnMano: 0 });

    const v = await e.m.DB.prepare(
      'SELECT total_final_centavos AS t, fin_fuera_destino AS f FROM viajes WHERE operacion_id = ?',
    )
      .bind(id)
      .first<{ t: number; f: string }>();
    expect(v?.f).toBe('pasajero_bajo_antes');
    // Se cobra lo recorrido: menos que lo pedido, nunca cero.
    expect(v?.t).toBeGreaterThan(0);
    expect(v?.t).toBeLessThan(total);
    const cobrado = Number(v?.t);

    // Nada en revisión, y Divoox le acredita al conductor lo cobrado.
    const enRevision = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM usos_saldo_divoox WHERE operacion_id = ? AND estado = 'en_revision'",
    )
      .bind(id)
      .first<{ n: number }>();
    expect(enRevision?.n).toBe(0);
    const mov = await e.m.DB.prepare(
      "SELECT usuario_id, monto FROM movimientos WHERE referencia = 'saldo-divoox:' || ?",
    )
      .bind(id)
      .first<{ usuario_id: string; monto: number }>();
    expect(mov).toEqual({ usuario_id: c.rep.id, monto: cobrado });
    const libro = await e.m.DB.prepare(
      "SELECT cuenta_id, monto FROM libro WHERE referencia = 'saldo-divoox:' || ? || ':divoox'",
    )
      .bind(id)
      .first<{ cuenta_id: string; monto: number }>();
    expect(libro).toEqual({ cuenta_id: CUENTA_TUMBITE, monto: -cobrado });
    // Lo que sobra vuelve al saldo del pasajero.
    expect(await saldoDeCliente(e.m.DB, e.cliente.id)).toBe(1000 - cobrado);
    // La comisión (10 % en El Vigía) es la del precio nuevo, una sola vez.
    const { results } = await e.m.DB.prepare(
      `SELECT monto FROM libro WHERE bolsillo = 'comisiones' AND concepto <> 'saldo_divoox_pagado'
          AND (pedido_id = ?1 OR instr(referencia, ?1) > 0)`,
    )
      .bind(id)
      .all<{ monto: number }>();
    expect(results.reduce((a, x) => a + x.monto, 0)).toBe(Math.round(cobrado / 10));
    // Repetir «terminar» no cambia nada.
    expect((await terminarAqui({ fueraDestino: 'confirmado' })).estado).toBe(200);
    expect(await saldoDeCliente(e.m.DB, e.cliente.id)).toBe(1000 - cobrado);
    expect(await saludLibro(e.m.DB)).toBe('ok');
    expect(await saludSaldoClientes(e.m.DB)).toBe('ok');
  });

  it('la app vieja (sin la pregunta) termina igual pero sigue en revisión y con el precio pedido', async () => {
    const { e, c, id, total, terminarAqui } = await viajeConSaldo();
    await e.m.DB.batch([
      e.m.DB.prepare(
        `UPDATE viajes SET iniciado_en = datetime('now', '-6 minutes'),
                distancia_m_real = (SELECT distancia_m / 3 FROM cotizaciones_viaje WHERE operacion_id = ?1)
          WHERE operacion_id = ?1`,
      ).bind(id),
      e.m.DB.prepare(
        "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
      ).bind(CENTRO.lat, CENTRO.lng, c.rep.id),
    ]);
    expect((await terminarAqui()).estado).toBe(200);
    const v = await e.m.DB.prepare(
      'SELECT total_final_centavos AS t, fin_fuera_destino AS f FROM viajes WHERE operacion_id = ?',
    )
      .bind(id)
      .first<{ t: number; f: string }>();
    expect(v).toEqual({ t: total, f: 'app_sin_confirmacion' });
    const enRevision = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM usos_saldo_divoox WHERE operacion_id = ? AND estado = 'en_revision'",
    )
      .bind(id)
      .first<{ n: number }>();
    expect(enRevision?.n).toBe(1);
  });
});
