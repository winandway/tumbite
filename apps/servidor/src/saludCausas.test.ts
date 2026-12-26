import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DISPARADORES_BLOQUE_FLEX, saludExclusividad } from './operaciones';
import { mundo } from './pruebas/ayuda';
import { medidorDeLecturas, sembrarVolumen } from './pruebas/lecturas';
import { CLAVE_CORTE_RESERVAS } from './finanzas/conductor';
import { claveMarcaPeriodicas } from './reloj';
import { TAREAS_RELOJ } from './rutas/operacion';
import { SIN_EXPLICACION, causasDeSalud } from './saludCausas';

/**
 * C-SEMAFORO-DICE-LA-CAUSA (26 dic 2026) — todos los países. La salud del sitio de pruebas daba 503 con
 * `viajes: error` y nada decía por qué: hubo que leer la base a mano para dar con un viaje de prueba, y
 * mientras tanto no se publicaba. Cada pieza en rojo dice cuál de sus cuentas falló, cuántas son y hasta
 * tres ejemplos; en verde no se hace ninguna consulta de más, y nunca sale un dato de una persona.
 *
 * C-SALUD-CAUSA-CON-SECRETO (26 dic 2026): la salud es pública y estos detalles son datos internos. Solo
 * se buscan y se dicen con el secreto del reloj; sin él, la respuesta es la de siempre.
 */
const ZONA = 'US-FL-MIAMI';
const SECRETO = 'secreto-del-reloj-de-prueba-123456';
const CON_SECRETO = { 'x-reloj-secreto': SECRETO };
const HORA = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/;

async function escenario() {
  const consultas: string[] = [];
  const m = mundo(
    { RELOJ_SECRETO: SECRETO },
    {
      host: 'staging.tumbite.com',
      envolver: (db) =>
        new Proxy(db, {
          get(base, clave) {
            if (clave === 'prepare')
              return (sql: string) => {
                consultas.push(sql);
                return base.prepare(sql);
              };
            const v = Reflect.get(base, clave) as unknown;
            return typeof v === 'function' ? (v as () => unknown).bind(base) : v;
          },
        }),
    },
  );
  const cliente = await m.cuenta('cliente', 'Zoraida Pasajera');
  const conductor = await m.cuenta('repartidor', 'Wilmer Conductor');
  const salud = async (cabeceras: Record<string, string> = CON_SECRETO) => {
    consultas.length = 0;
    const r = await m.llamar('GET', '/datos/salud', undefined, undefined, cabeceras);
    return { ...r, piezas: r.datos.piezas, detalles: r.datos.detalles };
  };
  const correr = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  const operacion = (id: string, estado = 'cancelada', hace = '-3 hours') =>
    correr(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general, actualizado_en)
       VALUES (?, 'moto', 'viaje_pasajero', ?, ?, ?, datetime('now', ?))`,
      id,
      cliente.id,
      ZONA,
      estado,
      hace,
    );
  const apartar = (op: string, monto = 777) =>
    correr(
      `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, creado_en)
       VALUES (?, ?, 'reservado', 'US', 'USD', ?, 'prueba', ?, datetime('now', '-3 hours'))`,
      `lib-${op}`,
      conductor.id,
      monto,
      `reserva_viaje:${op}:${conductor.id}:1:reservado`,
    );
  return { m, cliente, conductor, salud, correr, operacion, apartar, consultas };
}
type E = Awaited<ReturnType<typeof escenario>>;

let e: E;
beforeEach(async () => {
  e = await escenario();
});

describe('C-SEMAFORO-DICE-LA-CAUSA: la pieza «viajes» dice cuál es el dato', () => {
  it('reservas colgadas: cuántas y tres ejemplos con el viaje y la hora; el 503 no cambia', async () => {
    for (const id of ['op-a', 'op-b', 'op-c', 'op-d']) {
      await e.operacion(id);
      await e.apartar(id);
    }
    const s = await e.salud();
    expect(s.estado).toBe(503);
    expect(s.piezas.viajes).toBe('error');
    expect(Object.keys(s.detalles.viajes)).toEqual(['reservasColgadas']);
    const { cuantas, ejemplos } = s.detalles.viajes.reservasColgadas;
    expect(cuantas).toBe(4);
    expect(ejemplos).toHaveLength(3);
    for (const x of ejemplos) {
      expect(Object.keys(x)).toEqual(['operacion', 'desde']);
      expect(x.operacion).toMatch(/^op-[a-d]$/);
      expect(x.desde).toMatch(HORA);
    }
  });

  it('una deuda cobrada sin fecha: el id de la deuda', async () => {
    await e.operacion('op-deuda');
    await e.correr(
      `INSERT INTO deudas_pasajero (id, cliente_id, operacion_id, motivo, monto, moneda, estado)
       VALUES ('deuda-1', ?, 'op-deuda', 'cancelacion', 777, 'USD', 'cobrada')`,
      e.cliente.id,
    );
    const s = await e.salud();
    expect(s.piezas.viajes).toBe('error');
    expect(s.detalles.viajes).toEqual({
      deudasCobradasSinFecha: { cuantas: 1, ejemplos: [{ deuda: 'deuda-1' }] },
    });
  });

  it('una tarifa en una moneda sin comisión: la zona, el servicio y la moneda', async () => {
    await e.correr(
      "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES ('CO-BOG-PRUEBAS', 'Bogotá (pruebas)', 'CO', 'USD', 'America/Bogota', 4.711, -74.0721, 25, 1)",
    );
    await e.correr(
      `INSERT INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo,
         espera_gratis_s, por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento,
         tope_dinamico_pb, redondeo, motivo)
       VALUES ('t-trampa', 'moto', 'CO-BOG-PRUEBAS', 'USD', 50, 22, 3, 100, 300, 5, 120, 50, 50, 10000, 1, 'a mano')`,
    );
    const s = await e.salud();
    expect(s.piezas.viajes).toBe('error');
    expect(s.detalles.viajes).toEqual({
      tarifasSinComision: {
        cuantas: 1,
        ejemplos: [{ zona: 'CO-BOG-PRUEBAS', servicio: 'moto', moneda: 'USD' }],
      },
    });
  });
});

describe('C-SEMAFORO-DICE-LA-CAUSA: las demás piezas de dinero y operación', () => {
  it('reservasColgadas: el viaje que la reparación no arregló', async () => {
    await e.correr(
      "INSERT OR REPLACE INTO config (clave, valor) VALUES (?, datetime('now', '-5 hours'))",
      CLAVE_CORTE_RESERVAS,
    );
    await e.operacion('op-r');
    await e.apartar('op-r');
    const s = await e.salud();
    expect(s.piezas.reservasColgadas).toBe('error');
    expect(s.detalles.reservasColgadas.sinArreglar).toEqual({
      cuantas: 1,
      ejemplos: [{ operacion: 'op-r', desde: expect.stringMatching(HORA) }],
    });
  });

  it('cobros: el pedido en revisión y el atrasado, sin su monto ni el error de Stripe', async () => {
    await sembrarVolumen(e.m.DB);
    await e.correr(
      "INSERT INTO liquidaciones (pedido_id, estado, pi, monto, error) VALUES ('vol-p-1', 'revision', 'pi_secreto', 777, 'tarjeta de Zoraida')",
    );
    await e.correr(
      "INSERT INTO liquidaciones (pedido_id, estado, monto, creado_en) VALUES ('vol-p-2', 'pendiente', 777, datetime('now', '-3 hours'))",
    );
    const s = await e.salud();
    expect(s.piezas.cobros).toBe('error');
    expect(s.detalles.cobros).toMatchObject({
      enRevision: { cuantas: 1, ejemplos: [{ pedido: 'vol-p-1', estado: 'revision' }] },
      atrasados: { cuantas: 1, ejemplos: [{ pedido: 'vol-p-2', estado: 'pendiente' }] },
    });
    expect(JSON.stringify(s.detalles.cobros)).not.toMatch(/777|pi_secreto|Zoraida/);
  });

  // `saludCobros` cuenta todas; la lista del equipo se corta en 200 y el detalle decía 200.
  it('cobros: cuenta las mismas que la pieza, también con más de 200', async () => {
    await sembrarVolumen(e.m.DB);
    await e.correr(
      `INSERT INTO liquidaciones (pedido_id, estado, monto)
       SELECT id, 'revision', 777 FROM pedidos WHERE id LIKE 'vol-p-%' LIMIT 203`,
    );
    const s = await e.salud();
    expect(s.detalles.cobros.enRevision.cuantas).toBe(203);
    expect(s.detalles.cobros.enRevision.ejemplos).toHaveLength(3);
  });

  // liquidaciones.ts es de la billetera congelada: su condición se copia, y esto avisa si cambia allá.
  it('cobros: la condición copiada es la misma que la de `saludCobros`', () => {
    const plano = (archivo: string) =>
      readFileSync(join(__dirname, archivo), 'utf8').replace(/\s+/g, ' ');
    const pieza = plano('liquidaciones.ts').split('export async function saludCobros')[1] ?? '';
    const causa = plano('saludCausas.ts');
    for (const condicion of [
      "FROM liquidaciones WHERE estado = 'revision'",
      "FROM liquidaciones WHERE estado IN ('pendiente', 'capturando', 'reintentar') AND creado_en < datetime('now', '-2 hours')",
    ]) {
      expect(pieza.slice(0, 700)).toContain(condicion);
      expect(causa).toContain(condicion);
    }
  });

  it('dinero: los días que no cuadran', async () => {
    const dia = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
    await e.correr(
      `INSERT INTO conciliaciones (dia, pedidos, vendido, capturado, devuelto, abonado, retirado, cuadra)
       VALUES (?, 2, 1500, 1400, 0, 1200, 0, 0)`,
      dia,
    );
    const s = await e.salud();
    expect(s.piezas.dinero).toBe('error');
    expect(s.detalles.dinero).toEqual({ diasSinCuadrar: { cuantas: 1, ejemplos: [dia] } });
  });

  it('pagoComida: en qué paso quedó atascado', async () => {
    const pago = (id: string, estado: string, columna: string) =>
      e.correr(
        `INSERT INTO pagos_comida (pedido_id, restaurante_id, cliente_id, estado, moneda, monto, ${columna})
         VALUES (?, 'r', ?, ?, 'USD', 777, datetime('now', '-2 hours'))`,
        id,
        e.cliente.id,
        estado,
      );
    await pago('ped-1', 'por_pagar', 'vence_en');
    await pago('ped-2', 'reportado', 'reportado_en');
    const s = await e.salud();
    expect(s.piezas.pagoComida).toBe('error');
    const desde = expect.stringMatching(HORA);
    expect(s.detalles.pagoComida).toEqual({
      porPagarVencidos: { cuantas: 1, ejemplos: [{ pedido: 'ped-1', desde }] },
      reportadosSinRespuesta: { cuantas: 1, ejemplos: [{ pedido: 'ped-2', desde }] },
    });
  });

  it('regalos: las cuatro cuentas, y del cupón pasado solo cuántos (su código puede llevar un nombre)', async () => {
    await e.correr(
      `INSERT INTO cupones_divoox (codigo, nombre_es, nombre_en, tipo, valor, moneda, presupuesto)
       VALUES ('ZORAIDA5', 'x', 'x', 'monto', 100, 'USD', 300)`,
    );
    const uso = async (id: string, estado: string, monto: number) => {
      await e.operacion(`op-${id}`);
      await e.correr(
        `INSERT INTO usos_cupon_divoox (id, codigo, cliente_id, telefono, aparato, servicio, zona_id, pais, operacion_id, monto, moneda, estado, conductor_id, cerrado_en)
         VALUES (?, 'ZORAIDA5', ?, ?, ?, 'moto', ?, 'US', ?, ?, 'USD', ?, ?, datetime('now', '-1 hour'))`,
        id,
        `${e.cliente.id}-${id}`,
        `+13055550199${id}`,
        `aparato-${id}`,
        ZONA,
        `op-${id}`,
        monto,
        estado,
        e.conductor.id,
      );
    };
    await uso('cobrado', 'cobrado', 250);
    await uso('apartado', 'apartado', 251);
    await e.correr(
      `INSERT INTO regalos_en_revision (uso_id, operacion_id, codigo, cliente_id, telefono, aparato, conductor_id, monto, moneda, creado_en)
       VALUES ('otro', 'op-olvidada', 'ZORAIDA5', ?, '+13055550199', 'a', ?, 777, 'USD', datetime('now', '-9 days'))`,
      e.cliente.id,
      e.conductor.id,
    );
    const s = await e.salud();
    expect(s.piezas.regalos).toBe('error');
    const desde = expect.stringMatching(HORA);
    expect(s.detalles.regalos).toEqual({
      cuponesPasados: { cuantas: 1 },
      cobradosSinCredito: { cuantas: 1, ejemplos: [{ operacion: 'op-cobrado', desde }] },
      apartadosSinCerrar: { cuantas: 1, ejemplos: [{ operacion: 'op-apartado', desde }] },
      revisionesOlvidadas: { cuantas: 1, ejemplos: [{ operacion: 'op-olvidada', desde }] },
    });
    expect(JSON.stringify(s.detalles)).not.toMatch(/ZORAIDA5|3055550199/);
  });

  it('exclusividad: el disparador que falta, el viaje que no cuadra y las ocupaciones sin decir de quién', async () => {
    await e.salud(); // deja el esquema puesto
    const quitado = DISPARADORES_BLOQUE_FLEX[0];
    await e.correr(`DROP TRIGGER ${quitado}`);
    await e.operacion('op-x', 'cancelada');
    await e.correr(
      `INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, origen_lat, origen_lng, origen_direccion,
         destino_lat, destino_lng, destino_direccion, pin_recogida)
       VALUES ('op-x', 'buscando', 'cliente', 'k', 25.7, -80.1, 'Calle Privada 1', 25.8, -80.2, 'Calle Privada 2', '1234')`,
    );
    await e.correr(
      "INSERT INTO conductor_ocupacion (conductor_id, tipo, pedidos) VALUES (?, 'comida', 2)",
      e.conductor.id,
    );
    expect(await saludExclusividad(e.m.DB)).toBe('error');
    const s = await e.salud();
    expect(s.detalles.exclusividad).toEqual({
      disparadoresQueFaltan: [quitado],
      viajesSinCuadrar: {
        cuantas: 1,
        ejemplos: [{ problema: 'estado_general', operacion: 'op-x' }],
      },
      ocupacionesSinCuadrar: {
        cuantas: 1,
        ejemplos: [{ problema: 'conteo_de_comida', conductores: 1 }],
      },
    });
    expect(JSON.stringify(s.detalles)).not.toMatch(/Calle Privada|1234/);
  });

  it('retiros: el disparador que falta', async () => {
    await e.salud();
    await e.correr('DROP TRIGGER retiros_descuenta_saldo');
    const s = await e.salud();
    expect(s.piezas.retiros).toBe('error');
    expect(s.detalles.retiros).toEqual({ disparadoresQueFaltan: ['retiros_descuenta_saldo'] });
  });

  it('retiros: la conciliación que no cuadra, con su hora y sin sus montos', async () => {
    await e.correr(
      "INSERT OR REPLACE INTO config (clave, valor) VALUES ('retiros_conciliacion', ?)",
      JSON.stringify({ cuadra: false, cuando: '2026-12-26T10:00:00.000Z', diferencia: 777 }),
    );
    const s = await e.salud();
    expect(s.piezas.retiros).toBe('error');
    expect(s.detalles.retiros).toEqual({
      conciliacionSinCuadrar: { desde: '2026-12-26T10:00:00.000Z' },
    });
  });

  it('disputas: cuántas vencen y cuándo, sin el pago ni el monto', async () => {
    await e.correr(
      "INSERT INTO disputas (id, stripe_pago, monto, motivo, estado, vence_en) VALUES ('dp_1', 'pi_1', 777, 'fraudulent', 'needs_response', '2026-01-02 00:00:00')",
    );
    const s = await e.salud();
    expect(s.piezas.disputas).toBe('error');
    expect(s.detalles.disputas).toEqual({
      porResponder: { cuantas: 1, ejemplos: [{ vence: '2026-01-02 00:00:00' }] },
    });
  });

  it('tarifas: la ciudad y el servicio encendidos sin tarifa (en rojo solo en producción)', async () => {
    await e.correr(
      "INSERT INTO servicios_piloto (servicio_id, zona_id) VALUES ('envios', ?)",
      ZONA,
    );
    expect(await causasDeSalud(e.m.DB, { tarifas: 'error' })).toEqual({
      tarifas: {
        encendidosSinTarifa: { cuantas: 1, ejemplos: [{ zona: ZONA, servicio: 'envios' }] },
      },
    });
  });

  it('relojHorarias: el nombre de la tarea que no corre', async () => {
    const tarea = TAREAS_RELOJ.find((t) => t.cada === 'hora')!.nombre;
    const m = mundo({ RELOJ_SECRETO: SECRETO });
    await m.DB.prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)')
      .bind(claveMarcaPeriodicas('reloj'), JSON.stringify({ [tarea]: '2026-01-01T00' }))
      .run();
    const { piezas, detalles } = (
      await m.llamar('GET', '/datos/salud', undefined, undefined, CON_SECRETO)
    ).datos;
    expect(piezas.relojHorarias).toBe('error');
    expect(detalles.relojHorarias).toEqual({ tareasSinCorrer: [tarea] });
  });
});

describe('C-SALUD-CAUSA-CON-SECRETO: el detalle interno no se le dice al público', () => {
  const enRojo = async () => {
    await e.operacion('op-privada');
    await e.apartar('op-privada');
    await e.correr(
      "INSERT INTO disputas (id, stripe_pago, monto, motivo, estado, vence_en) VALUES ('dp_1', 'pi_1', 777, 'fraudulent', 'needs_response', '2026-01-02 00:00:00')",
    );
    await e.correr(
      "INSERT OR REPLACE INTO config (clave, valor) VALUES ('retiros_conciliacion', ?)",
      JSON.stringify({ cuadra: false, cuando: '2026-12-26T10:00:00.000Z' }),
    );
  };
  const equivocado = `${SECRETO.slice(0, -1)}X`;

  it.each([
    ['sin la cabecera', {}],
    ['con otro secreto del mismo largo', { 'x-reloj-secreto': equivocado }],
    ['con un secreto de otro largo', { 'x-reloj-secreto': 'corto' }],
    ['con la cabecera vacía', { 'x-reloj-secreto': '' }],
  ])('%s: las mismas piezas en rojo, sin detalle nuevo y sin buscarlo', async (_, cabeceras) => {
    await enRojo();
    const s = await e.salud(cabeceras as Record<string, string>);
    expect(s.estado).toBe(503);
    expect(s.piezas).toMatchObject({ viajes: 'error', disputas: 'error', retiros: 'error' });
    // Los únicos detalles públicos son los que ya existían.
    const deSiempre = [
      'esquema',
      'saldo_clientes',
      'verificacion_ia',
      'avisosGenerales',
      'avisosCelular',
    ];
    expect(Object.keys(s.detalles).filter((k) => !deSiempre.includes(k))).toEqual([]);
    expect(JSON.stringify(s.datos)).not.toContain('op-privada');
    expect(e.consultas.length).toBeGreaterThan(0);
    expect(e.consultas.filter((q) => q.includes('causa de la salud'))).toEqual([]);
  });

  it('con el secreto: el detalle, las mismas piezas que ve el público, y sin guardarse en caché', async () => {
    await enRojo();
    const publica = await e.salud({});
    const interna = await e.salud();
    expect(interna.estado).toBe(503);
    expect(interna.piezas).toEqual(publica.piezas);
    expect(interna.detalles).toMatchObject({
      viajes: { reservasColgadas: { cuantas: 1 } },
      disputas: { porResponder: { cuantas: 1 } },
      retiros: { conciliacionSinCuadrar: { desde: '2026-12-26T10:00:00.000Z' } },
    });
    expect(interna.res.headers.get('cache-control')).toBe('no-store');
  });

  it('un sitio sin secreto configurado no lo dice con ninguna cabecera', async () => {
    const m = mundo();
    await m.DB.prepare(
      "INSERT INTO disputas (id, stripe_pago, monto, motivo, estado, vence_en) VALUES ('dp_1', 'pi_1', 777, 'fraudulent', 'needs_response', '2026-01-02 00:00:00')",
    ).run();
    for (const dado of ['', SECRETO]) {
      const { datos } = await m.llamar('GET', '/datos/salud', undefined, undefined, {
        'x-reloj-secreto': dado,
      });
      expect(datos.piezas.disputas).toBe('error');
      expect(datos.detalles.disputas).toBeUndefined();
    }
  });
});

describe('C-SEMAFORO-DICE-LA-CAUSA: sin costo en verde, sin datos de personas y sin tumbar la salud', () => {
  it('en verde no hace ninguna consulta de más y no trae detalle', async () => {
    const s = await e.salud();
    expect(s.piezas.viajes).toBe('ok');
    expect(s.detalles.viajes).toBeUndefined();
    expect(e.consultas.length).toBeGreaterThan(0);
    expect(e.consultas.filter((q) => q.includes('causa de la salud'))).toEqual([]);
    // Ni una: con todo en verde (o pendiente, o atrasado) la base no se toca.
    const intocable = new Proxy({} as D1Database, {
      get() {
        throw new Error('en verde no se consulta');
      },
    });
    const piezas = Object.fromEntries(
      Object.entries(s.piezas as Record<string, string>).map(([k, v]) => [
        k,
        v === 'error' ? 'atrasado' : v,
      ]),
    );
    expect(await causasDeSalud(intocable, piezas, new Set())).toEqual({});
  });

  it('en rojo solo pregunta por la pieza en rojo y no escribe nada', async () => {
    await e.operacion('op-a');
    await e.apartar('op-a');
    const medidor = medidorDeLecturas(e.m.DB);
    const r = await medidor.medir(() =>
      causasDeSalud(medidor.db, { viajes: 'error', cobros: 'ok' }),
    );
    expect(r.lecturas).toHaveLength(3);
    for (const l of r.lecturas) expect(l.sql).toContain('causa de la salud');
  });

  it('el detalle no dice de quién es: ni nombre, ni id, ni monto', async () => {
    await e.operacion('op-a');
    await e.apartar('op-a', 777);
    const texto = JSON.stringify((await e.salud()).detalles);
    expect(texto).toContain('op-a');
    for (const privado of [e.cliente.id, e.conductor.id, 'Zoraida', 'Wilmer', '777', '@'])
      expect(texto).not.toContain(privado);
  });

  it('si la causa no se puede leer, la salud responde igual y lo dice', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const rota = {
      prepare() {
        throw new Error('D1 overloaded');
      },
    } as unknown as D1Database;
    expect(await causasDeSalud(rota, { viajes: 'error', regalos: 'error' })).toEqual({
      viajes: { nota: SIN_EXPLICACION },
      regalos: { nota: SIN_EXPLICACION },
    });
    vi.restoreAllMocks();
  });
});
