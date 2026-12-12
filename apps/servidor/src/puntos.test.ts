import { describe, expect, it } from 'vitest';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';
import {
  ORIGEN_CCS,
  abrirCaracas,
  conductorListoVe,
  escenarioVe,
  pedirMotoVe,
} from './pruebas/motoVe';
import { PROGRAMA_PUNTOS, acreditarPuntos, ponerAlDiaPuntos } from './puntos';
import { pagarPremios } from './rewards/sombra';

/**
 * C-PUNTOS-POR-COMISION (6 dic 2026, orden de Richard vía Gerencia). Los conductores reclamaban que
 * hacían carreras y sus puntos salían en 0: el sistema viejo sumaba 10 puntos SOLO por entregar un
 * pedido de comida, y en el piloto todo es Moto. Ahora: un punto = 0,10 USD de comisión de Divoox
 * pagada con el saldo, en TODOS los servicios. Todos los países.
 */

/** Una comisión pagada con el saldo, como la deja el cobro de un viaje. */
async function comisionDeViaje(
  m: ReturnType<typeof mundo>,
  rid: string,
  centavos: number,
  cliente: string | null = null,
) {
  const op = crypto.randomUUID();
  // El viaje solo hace falta para saber quién lo pidió (el antifraude del pedido propio). La base ya
  // impide que alguien lleve su propio viaje (cuenta_unica); el viaje propio se arma sin conductor
  // para probar la segunda defensa de los puntos.
  if (cliente)
    await m.DB.prepare(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, zona_id, estado_general)
       VALUES (?, 'moto', 'viaje_pasajero', ?, ?, 'US-FL-MIAMI', 'terminada')`,
    )
      .bind(op, cliente, cliente === rid ? null : rid)
      .run();
  await m.DB.prepare(
    `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
     VALUES (?, ?, 'reservado', 'VE', 'USD', ?, 'comision_viaje', ?)`,
  )
    .bind(crypto.randomUUID(), rid, -centavos, `reserva_viaje:${op}:${rid}:cobrada:reservado`)
    .run();
  return op;
}

const puntosDe = async (m: ReturnType<typeof mundo>, rid: string) =>
  Number(
    (
      await m.DB.prepare('SELECT puntos FROM repartidores WHERE usuario_id = ?')
        .bind(rid)
        .first<{ puntos: number }>()
    )?.puntos ?? -1,
  );

async function conductor(m: ReturnType<typeof mundo>, nombre = 'Conductor Puntos') {
  const rep = await m.cuenta('repartidor', nombre);
  await m.llamar(
    'POST',
    '/datos/repartidor/conectar',
    { conectado: true, lat: 8.6, lng: -71.65 },
    rep.token,
  );
  return rep;
}

describe('C-PUNTOS-POR-COMISION · una carrera de Moto de punta a punta suma puntos', () => {
  it('termina la carrera y su comisión pagada con el saldo se vuelve puntos (antes: 0)', async () => {
    const e = await escenarioVe();
    await abrirCaracas(e);
    const c = await conductorListoVe(e, 300);
    const { id } = await pedirMotoVe(e, 'efectivo');
    expect((await c.paso(id, 'aceptar')).estado).toBe(200);
    const viaje = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token)).datos
      .viaje;
    expect((await c.paso(id, 'llegue')).estado).toBe(200);
    expect((await c.paso(id, 'iniciar', { pin: viaje.pin })).estado).toBe(200);
    expect((await c.paso(id, 'terminar')).estado).toBe(200);
    const comision = Number(
      (
        await e.m.DB.prepare(
          "SELECT -SUM(monto) AS c FROM libro WHERE cuenta_id = ? AND bolsillo = 'reservado' AND concepto = 'comision_viaje'",
        )
          .bind(c.rep.id)
          .first<{ c: number }>()
      )?.c ?? 0,
    );
    expect(comision).toBeGreaterThan(0);
    const estado = await e.m.llamar('GET', '/datos/repartidor/estado', undefined, c.rep.token);
    expect(estado.datos.puntos).toBe(Math.floor(comision / 10));
    expect(estado.datos.puntos).toBeGreaterThan(0);
    // Lo que ve en Driver: nivel, cuánto falta y el premio del siguiente hito.
    expect(estado.datos.nivel).toMatchObject({
      clave: 'inicial',
      siguiente: { clave: 'bronce', faltan: 2_000 - estado.datos.puntos, premioCentavos: 2_000 },
    });
  });
});

describe('C-PUNTOS-QUIEN-PAGA · los puntos salen de lo que Divoox gana en la carrera, lo pague quien lo pague', () => {
  // 11 dic 2026 (Guayana y El Vigía): con la zona en «cliente» la parte de Divoox se anota como tarifa
  // de servicio del pasajero (C-QUIEN-PAGA-VIAJES) y los puntos solo leían «comision_*»: carreras
  // terminadas y calificadas, puntos en cero.
  for (const valor of ['cliente', 'mitad'] as const)
    it(`zona en «${valor}»: la carrera terminada le suma al conductor que la hizo`, async () => {
      const e = await escenarioVe();
      await abrirCaracas(e);
      expect(
        (
          await e.m.llamar(
            'PUT',
            '/datos/admin/finanzas/quien-paga',
            { pais: 'VE', valor },
            e.admin.token,
          )
        ).estado,
      ).toBe(200);
      const c = await conductorListoVe(e, 300);
      // Como lo pide la app del pasajero: con la tarifa de servicio aparte.
      const cot = await e.m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        {
          servicio: 'moto',
          origen: ORIGEN_CCS,
          destino: { lat: 10.4806, lng: -66.8406, direccion: 'Destino' },
          tarifaServicio: true,
        },
        e.cliente.token,
      );
      expect(cot.datos.cotizacion.tarifaServicio).toBeGreaterThan(0);
      const pedido = await e.m.llamar(
        'POST',
        '/datos/viajes',
        { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
        e.cliente.token,
      );
      const id = pedido.datos.viaje.id as string;
      expect((await c.paso(id, 'aceptar')).estado).toBe(200);
      const viaje = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token))
        .datos.viaje;
      expect((await c.paso(id, 'llegue')).estado).toBe(200);
      expect((await c.paso(id, 'iniciar', { pin: viaje.pin })).estado).toBe(200);
      expect((await c.paso(id, 'terminar')).estado).toBe(200);
      const divoox = Number(
        (
          await e.m.DB.prepare(
            "SELECT -SUM(monto) AS c FROM libro WHERE cuenta_id = ? AND bolsillo = 'reservado' AND monto < 0",
          )
            .bind(c.rep.id)
            .first<{ c: number }>()
        )?.c ?? 0,
      );
      expect(divoox).toBeGreaterThan(0);
      expect(
        await e.m.DB.prepare(
          "SELECT COUNT(*) AS n FROM libro WHERE cuenta_id = ? AND concepto = 'tarifa_servicio_viaje'",
        )
          .bind(c.rep.id)
          .first(),
      ).toEqual({ n: valor === 'cliente' ? 1 : 0 });
      const estado = await e.m.llamar('GET', '/datos/repartidor/estado', undefined, c.rep.token);
      expect(estado.datos.puntos).toBe(Math.floor(divoox / 10));
      expect(estado.datos.puntos).toBeGreaterThan(0);
    });

  it('las carreras ya hechas con tarifa de servicio se ponen al día solas, con auditoría, una vez', async () => {
    const m = mundo();
    const rep = await conductor(m, 'Guayana Puntos');
    const op = crypto.randomUUID();
    await m.DB.prepare(
      `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
       VALUES (?, ?, 'reservado', 'VE', 'USD', -35, 'tarifa_servicio_viaje', ?)`,
    )
      .bind(crypto.randomUUID(), rep.id, `reserva_viaje:${op}:${rep.id}:cobrada:reservado`)
      .run();
    // El cursor del libro ya pasó esas filas (así está producción desde el 8 dic).
    await m.DB.prepare(
      "INSERT INTO config (clave, valor) VALUES ('puntos_cursor_libro', '999999999'), ('puntos_migrados', '1')",
    ).run();
    expect((await ponerAlDiaPuntos(m.DB)).conductores).toBe(1);
    expect(await puntosDe(m, rep.id)).toBe(3);
    const aud = await m.DB.prepare(
      'SELECT antes, despues FROM puntos_auditoria WHERE repartidor_id = ?',
    )
      .bind(rep.id)
      .all();
    expect(aud.results).toEqual([{ antes: 0, despues: 3 }]);
    // La segunda vuelta no repite nada.
    expect((await ponerAlDiaPuntos(m.DB)).conductores).toBe(0);
    expect(await puntosDe(m, rep.id)).toBe(3);
  });
});

describe('C-PUNTOS-POR-COMISION · el libro decide los puntos', () => {
  it('suma la comisión de viajes y comida en centésimos, una sola vez aunque se cuente dos veces', async () => {
    const m = mundo();
    const rep = await conductor(m);
    await comisionDeViaje(m, rep.id, 11);
    await comisionDeViaje(m, rep.id, 12);
    await m.DB.prepare(
      `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
       VALUES (?, ?, 'reservado', 'US', 'USD', -1200, 'comision_cobrada', ?)`,
    )
      .bind(crypto.randomUUID(), rep.id, `comision:x:${rep.id}:reservado`)
      .run();
    // La reserva que todavía no se cobró NO suma. La tarifa de servicio que pagó el pasajero SÍ
    // (C-PUNTOS-QUIEN-PAGA, 11 dic: es lo que Divoox gana en esa carrera, la pague quien la pague).
    await m.DB.prepare(
      `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto) VALUES
         (?, ?, 'prepago', 'VE', 'USD', -500, 'reserva_viaje:ride'),
         (?, ?, 'reservado', 'VE', 'USD', -70, 'tarifa_servicio_viaje')`,
    )
      .bind(crypto.randomUUID(), rep.id, crypto.randomUUID(), rep.id)
      .run();
    await acreditarPuntos(m.DB, rep.id);
    await acreditarPuntos(m.DB, rep.id);
    // 0,11 + 0,12 + 12,00 + 0,70 = 12,93 USD de Divoox = 129,3 puntos → 129.
    expect(await puntosDe(m, rep.id)).toBe(129);
    const n = await m.DB.prepare(
      'SELECT COUNT(*) AS n FROM puntos_movimientos WHERE repartidor_id = ?',
    )
      .bind(rep.id)
      .first<{ n: number }>();
    expect(n?.n).toBe(4);
  });

  it('lo que pidió el mismo conductor no suma; un reclamo con devolución aprobada se anula', async () => {
    const m = mundo();
    const rep = await conductor(m);
    await comisionDeViaje(m, rep.id, 1000, rep.id);
    expect((await acreditarPuntos(m.DB, rep.id))?.puntos).toBe(0);
    const dueno = await m.cuenta('restaurante');
    const cliente = await m.cuenta('cliente', 'Ana Cliente');
    const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
    const pedido = crypto.randomUUID();
    await m.DB.prepare(
      `INSERT INTO pedidos (id, cliente_id, restaurante_id, repartidor_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion, lat, lng)
       VALUES (?, ?, ?, ?, 'entregado', '[]', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'basico', 'Calle', 25.78, -80.2)`,
    )
      .bind(pedido, cliente.id, String(r.datos.restaurante.id), rep.id)
      .run();
    await m.DB.prepare(
      `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, pedido_id, referencia)
       VALUES (?, ?, 'reservado', 'US', 'USD', -500, 'comision_cobrada', ?, ?)`,
    )
      .bind(crypto.randomUUID(), rep.id, pedido, `comision:${pedido}:${rep.id}:reservado`)
      .run();
    expect((await acreditarPuntos(m.DB, rep.id))?.puntos).toBe(50);
    await m.DB.prepare(
      `INSERT INTO tickets (id, codigo, nombre, correo, usuario_id, pedido_id, tipo, estado, asunto, datos_json)
       VALUES (?, ?, 'Ana Cliente', 'ana@ejemplo.com', ?, ?, 'queja', 'cerrado', 'No llegó', '{"reembolso_aprobado":1}')`,
    )
      .bind(crypto.randomUUID(), 'TK-PUNTOS-1', cliente.id, pedido)
      .run();
    expect((await acreditarPuntos(m.DB, rep.id))?.puntos).toBe(0);
  });

  it('el valor del punto se configura por ciudad y moneda', async () => {
    const m = mundo();
    const rep = await conductor(m);
    await m.DB.prepare("UPDATE usuarios SET zona_id = 'VE-MER-ELVIGIA' WHERE id = ?")
      .bind(rep.id)
      .run();
    await m.DB.prepare(
      "INSERT INTO puntos_valor (zona_id, moneda, centavos_por_punto) VALUES ('VE-MER-ELVIGIA', 'USD', 5)",
    ).run();
    await comisionDeViaje(m, rep.id, 100);
    expect((await acreditarPuntos(m.DB, rep.id))?.puntos).toBe(20);
  });
});

describe('C-PUNTOS-POR-COMISION · los conductores de antes pasan al sistema nuevo, con auditoría', () => {
  it('la vuelta del reloj da los puntos de las carreras ya hechas y deja de cuánto a cuánto', async () => {
    const m = mundo();
    const conCarreras = await conductor(m, 'Heriberto Prueba');
    const viejo = await conductor(m, 'Puntos Viejos');
    await comisionDeViaje(m, conCarreras.id, 83);
    await m.DB.prepare('UPDATE repartidores SET puntos = 685 WHERE usuario_id = ?')
      .bind(viejo.id)
      .run();
    // El reloj la corre cada media hora (`cada: 'media_hora'`): aquí se llama directo.
    expect((await ponerAlDiaPuntos(m.DB)).conductores).toBe(2);
    expect(await puntosDe(m, conCarreras.id)).toBe(8);
    expect(await puntosDe(m, viejo.id)).toBe(0);
    const aud = await m.DB.prepare(
      'SELECT repartidor_id, antes, despues FROM puntos_auditoria ORDER BY antes',
    ).all<{ repartidor_id: string; antes: number; despues: number }>();
    expect(aud.results).toEqual([
      { repartidor_id: conCarreras.id, antes: 0, despues: 8 },
      { repartidor_id: viejo.id, antes: 685, despues: 0 },
    ]);
    // La segunda vuelta no hay nada que hacer: el libro se lee desde donde quedó y la pasada de los
    // de antes ya se apagó (no vuelve a recorrer a todos los conductores).
    const marcas = async () =>
      new Map(
        (
          await m.DB.prepare(
            "SELECT clave, valor FROM config WHERE clave IN ('puntos_cursor_libro', 'puntos_migrados')",
          ).all<{ clave: string; valor: string }>()
        ).results.map((x) => [x.clave, x.valor]),
      );
    expect((await ponerAlDiaPuntos(m.DB)).conductores).toBe(0);
    const despues = await marcas();
    expect(despues.get('puntos_migrados')).toBe('1');
    expect(Number(despues.get('puntos_cursor_libro'))).toBeGreaterThan(0);
    // Una carrera nueva que no sumó al terminar (se escapó) suma en la vuelta siguiente.
    await comisionDeViaje(m, conCarreras.id, 50);
    expect((await ponerAlDiaPuntos(m.DB)).conductores).toBe(1);
    expect(await puntosDe(m, conCarreras.id)).toBe(13);
    expect(Number((await marcas()).get('puntos_cursor_libro'))).toBeGreaterThan(
      Number(despues.get('puntos_cursor_libro')),
    );
  });
});

describe('C-PUNTOS-POR-COMISION · los hitos y su premio (sin pagar hasta que Gerencia confirme)', () => {
  async function conHito() {
    const m = mundo();
    const rep = await conductor(m);
    await m.DB.prepare("UPDATE usuarios SET zona_id = 'US-MI-NOVI' WHERE id = ?")
      .bind(rep.id)
      .run();
    // 200 USD de comisión = 2.000 puntos: el hito Bronce. De muchos pasajeros distintos (antifraude).
    for (let i = 0; i < 10; i++) await comisionDeViaje(m, rep.id, 2_000);
    return { m, rep };
  }
  const hito = (m: ReturnType<typeof mundo>, rid: string) =>
    m.DB.prepare(
      'SELECT estado, monto_centavos FROM rewards_hitos WHERE repartidor_id = ? AND programa = ? AND hito_unidades = 2000',
    )
      .bind(rid, PROGRAMA_PUNTOS)
      .first<{ estado: string; monto_centavos: number }>();

  it('sin presupuesto de la ciudad el hito queda registrado, pero no es una obligación', async () => {
    const { m, rep } = await conHito();
    await acreditarPuntos(m.DB, rep.id);
    expect(await puntosDe(m, rep.id)).toBe(2_000);
    expect(await hito(m, rep.id)).toEqual({ estado: 'sin_presupuesto', monto_centavos: 2_000 });
  });

  it('con presupuesto y la calidad pedida queda ganado; el pago sigue APAGADO hasta que se encienda', async () => {
    const { m, rep } = await conHito();
    const mes = new Date().toISOString().slice(0, 7);
    await m.DB.prepare(
      "INSERT INTO rewards_presupuesto (zona_id, mes, programa, tope_centavos) VALUES ('US-MI-NOVI', ?, ?, 100000)",
    )
      .bind(mes, PROGRAMA_PUNTOS)
      .run();
    // El monto sale de la tabla de configuración (Richard decide los montos).
    await m.DB.prepare(
      "INSERT INTO puntos_premios (hito_puntos, premio_centavos, nivel_minimo) VALUES (2000, 2500, 'plata')",
    ).run();
    await m.DB.prepare(
      `INSERT INTO reputacion_diaria (repartidor_id, fecha, version, puntaje, provisional, peso_ventana, componentes_json,
         por_servicio_json, experiencia_json, nivel_calculado, nivel_con_gracia, debajo_desde, elegibilidad)
       VALUES (?, '2026-12-01', 1, 70, 0, 1, '{}', '{}', '{}', 'plata', 'plata', NULL, 'ok')`,
    )
      .bind(rep.id)
      .run();
    await acreditarPuntos(m.DB, rep.id);
    expect(await hito(m, rep.id)).toEqual({ estado: 'ganado', monto_centavos: 2_500 });
    // Pasada la ventana de reclamos, con los pagos APAGADOS no se paga nada.
    await m.DB.prepare(
      "UPDATE rewards_hitos SET actualizado_en = datetime('now', '-30 days') WHERE repartidor_id = ?",
    )
      .bind(rep.id)
      .run();
    await pagarPremios(m.DB);
    expect((await hito(m, rep.id))?.estado).toBe('ganado');
    const sinPago = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM movimientos WHERE usuario_id = ? AND referencia LIKE 'premio:%'",
    )
      .bind(rep.id)
      .first<{ n: number }>();
    expect(sinPago?.n).toBe(0);
    // Encendido por el equipo: se paga una sola vez, aunque corra dos veces.
    await m.DB.prepare(
      "INSERT INTO config (clave, valor) VALUES ('puntos_pagos', 'activos')",
    ).run();
    await pagarPremios(m.DB);
    await pagarPremios(m.DB);
    expect((await hito(m, rep.id))?.estado).toBe('pagado');
    const pagos = await m.DB.prepare(
      "SELECT COUNT(*) AS n, SUM(monto) AS s FROM movimientos WHERE usuario_id = ? AND referencia LIKE 'premio:%'",
    )
      .bind(rep.id)
      .first<{ n: number; s: number }>();
    expect(pagos).toEqual({ n: 1, s: 2_500 });
  });

  it('sin la calidad pedida queda condicionado (no se pierde: se cobra al subir el puntaje)', async () => {
    const { m, rep } = await conHito();
    const mes = new Date().toISOString().slice(0, 7);
    await m.DB.prepare(
      "INSERT INTO rewards_presupuesto (zona_id, mes, programa, tope_centavos) VALUES ('US-MI-NOVI', ?, ?, 100000)",
    )
      .bind(mes, PROGRAMA_PUNTOS)
      .run();
    await acreditarPuntos(m.DB, rep.id);
    expect((await hito(m, rep.id))?.estado).toBe('condicionado');
  });
});
