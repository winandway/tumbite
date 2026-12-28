import { describe, expect, it } from 'vitest';
import type { Env } from '../env';
import { saludLibro } from '../internacional/libro';
import { mundo } from '../pruebas/ayuda';
import { conciliarFinanzas, ultimaConciliacion } from './reloj';

/**
 * C-LIBRO-NEGATIVO-CON-CREDITO (27 dic 2026): la alarma del libro no se pone en rojo porque un conductor
 * use el crédito de comisión que Richard aprobó, y sí por un centavo de más o por cualquier otro negativo.
 * Cada caso se mira por las DOS puertas: la conciliación del reloj y la salud sin reloj.
 */
const VAL = 'VE-CAR-VALENCIA';
const OTRA = 'VE-CAR-EJEMPLO';
const PESOS = 'CO-EJEMPLO';

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const cond = await m.cuenta('repartidor', 'Marina Ejemplo');
  const q = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  for (const [id, pais, moneda] of [
    [VAL, 'VE', 'USD'],
    [OTRA, 'VE', 'USD'],
    [PESOS, 'CO', 'COP'],
  ])
    await q(
      `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES (?, ?, ?, ?, 'America/Caracas', 10.2, -68, 8, 1) ON CONFLICT(id) DO UPDATE SET activa = 1`,
      id,
      `Ciudad ${id}`,
      pais,
      moneda,
    );
  const ciudad = async (zona: string) => {
    await q(
      'INSERT OR IGNORE INTO repartidores (usuario_id, zona_id) VALUES (?, ?)',
      cond.id,
      zona,
    );
    await q(
      'UPDATE repartidores SET zona_id = ?, zona_base_id = NULL WHERE usuario_id = ?',
      zona,
      cond.id,
    );
    await q('UPDATE usuarios SET zona_id = ? WHERE id = ?', zona, cond.id);
  };
  await ciudad(VAL);
  let n = 0;
  const mover = (
    monto: number,
    o: { cuenta?: string; bolsillo?: string; pais?: string; moneda?: string; hace?: string } = {},
  ) =>
    q(
      `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, creado_en)
       VALUES (?, ?, ?, ?, ?, ?, 'prueba', datetime('now', ?))`,
      `mov-${++n}`,
      o.cuenta ?? cond.id,
      o.bolsillo ?? 'prepago',
      o.pais ?? 'VE',
      o.moneda ?? 'USD',
      monto,
      o.hace ?? '-1 hour',
    );
  /** Lo que dice la alarma, por la salud sin reloj y por la conciliación. Tienen que coincidir. */
  const alarma = async () => {
    await q("DELETE FROM config WHERE clave = 'fin_conciliacion'");
    // Otra envoltura de la base: un «ok» se recuerda 60 segundos por base.
    const sinMemoria = { prepare: (s: string) => m.DB.prepare(s) } as unknown as D1Database;
    const sola = await saludLibro(sinMemoria);
    const r = await conciliarFinanzas({} as Env, m.DB);
    expect(await saludLibro(m.DB)).toBe(r.libroNegativos > 0 ? 'error' : 'ok');
    expect(sola).toBe(r.libroNegativos > 0 ? 'error' : 'ok');
    return sola;
  };
  const socio = async (zona = VAL) => {
    await q(
      "INSERT INTO socios_flota (id, nombre, zona_id, codigo) VALUES ('socio-1', 'Flota de ejemplo', ?, 'EJEMPLO1')",
      zona,
    );
    await q("INSERT INTO flota_socio (usuario_id, socio_id) VALUES (?, 'socio-1')", cond.id);
  };
  return { m, cond, q, ciudad, mover, alarma, socio };
}

describe('C-LIBRO-NEGATIVO-CON-CREDITO · la alarma del libro y el crédito del conductor', () => {
  it('10 dólares de crédito usados dan bien; un centavo más da error', async () => {
    const e = await escenario();
    await e.mover(500);
    await e.mover(-1_500);
    expect(await e.alarma()).toBe('ok');
    await e.mover(-1);
    expect(await e.alarma()).toBe('error');
  });

  it('un freno de hoy no vuelve error una deuda bien hecha: retiro pendiente, señal grave, pausa', async () => {
    const e = await escenario();
    await e.mover(500);
    await e.mover(-1_500);
    await e.q(
      `INSERT INTO retiros_pago_movil (id, conductor_id, zona_id, pais, monto, moneda, banco, cedula, telefono, estado)
       VALUES ('ret-1', ?, ?, 'VE', 100, 'USD', '0102', 'V00000000', '04120000000', 'pendiente')`,
      e.cond.id,
      VAL,
    );
    const { limiteCredito } = await import('../creditoConductor');
    expect(await limiteCredito(e.m.DB, e.cond.id)).toBe(0);
    expect(await e.alarma()).toBe('ok');
  });

  it('al cambiar de ciudad, vale la del viaje en que se endeudó', async () => {
    const e = await escenario();
    await e.q(
      "INSERT INTO credito_conductor_ciudad (zona_id, limite, actualizado_en) VALUES (?, 0, datetime('now', '-9 days'))",
      OTRA,
    );
    await e.mover(500);
    await e.mover(-1_500);
    const cliente = await e.m.cuenta('cliente', 'Pasajera Ejemplo');
    await e.q(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, zona_id, cliente_id, conductor_id, estado_general)
       VALUES ('op-1', 'moto', 'viaje_pasajero', ?, ?, ?, 'terminada')`,
      VAL,
      cliente.id,
      e.cond.id,
    );
    await e.ciudad(OTRA);
    expect(await e.alarma()).toBe('ok');
  });

  it('si el equipo apaga el crédito después, la deuda vieja no es error; una nueva sí', async () => {
    const e = await escenario();
    await e.mover(500);
    await e.mover(-1_000);
    await e.q('INSERT INTO credito_conductor_ciudad (zona_id, limite) VALUES (?, 0)', VAL);
    expect(await e.alarma()).toBe('ok');
    await e.mover(-1, { hace: '+1 minute' });
    expect(await e.alarma()).toBe('error');
  });

  it('en una flota vale su tope por carro, aunque nunca tuvo saldo; al salir, la deuda vieja sigue bien', async () => {
    const e = await escenario();
    await e.socio();
    await e.mover(-5_000);
    expect(await e.alarma()).toBe('ok');
    await e.q('DELETE FROM flota_socio WHERE usuario_id = ?', e.cond.id);
    expect(await e.alarma()).toBe('error');
    await e.q(
      "INSERT INTO flota_altas (id, usuario_id, socio_id, accion, via) VALUES ('baja-1', ?, 'socio-1', 'baja', 'admin')",
      e.cond.id,
    );
    expect(await e.alarma()).toBe('ok');
    await e.mover(-1);
    expect(await e.alarma()).toBe('error');
  });

  it('todo lo demás sigue siendo error desde el primer centavo', async () => {
    const casos: [string, (e: Awaited<ReturnType<typeof escenario>>) => Promise<unknown>][] = [
      ['reservado de un conductor', (e) => e.mover(-1, { bolsillo: 'reservado' })],
      ['fondo de punto', (e) => e.mover(-1, { cuenta: 'punto:ejemplo', bolsillo: 'punto' })],
      ['empresa', (e) => e.mover(-1, { cuenta: 'empresa:ejemplo' })],
      ['cuenta que no es conductor', (e) => e.mover(-1, { cuenta: 'comercio-ejemplo' })],
      ['otra moneda', (e) => e.mover(-1, { moneda: 'VES' })],
      ['otro país', (e) => e.mover(-1, { pais: 'US' })],
      [
        'moneda sin crédito',
        (e) => e.ciudad(PESOS).then(() => e.mover(-1, { pais: 'CO', moneda: 'COP' })),
      ],
    ];
    for (const [nombre, romper] of casos) {
      const e = await escenario();
      await e.mover(500);
      expect(await e.alarma(), nombre).toBe('ok');
      await romper(e);
      expect(await e.alarma(), nombre).toBe('error');
    }
    // Quien nunca tuvo saldo no tiene crédito.
    const e = await escenario();
    await e.mover(-1);
    expect(await e.alarma()).toBe('error');
  });

  it('el resultado guardado dice cuál cuenta, y no se escribe de más mientras siga igual', async () => {
    const e = await escenario();
    await e.mover(500);
    await e.mover(-1_501);
    await conciliarFinanzas({} as Env, e.m.DB);
    expect((await ultimaConciliacion(e.m.DB))?.libroCuentas).toEqual([
      {
        cuenta: e.cond.id,
        bolsillo: 'prepago',
        pais: 'VE',
        moneda: 'USD',
        saldo: -1_001,
        tope: 1_000,
      },
    ]);
    const escritas: string[] = [];
    const db = {
      prepare: (s: string) => {
        if (/INSERT INTO config/.test(s)) escritas.push(s);
        return e.m.DB.prepare(s);
      },
      batch: (x: D1PreparedStatement[]) => e.m.DB.batch(x),
    } as unknown as D1Database;
    await conciliarFinanzas({} as Env, db);
    await e.mover(-1);
    await conciliarFinanzas({} as Env, db);
    expect(escritas).toEqual([]);
    // La salud pública solo dice «error»: nunca la cuenta.
    const r = await e.m.llamar('GET', '/datos/salud');
    expect(r.datos.piezas.libro).toBe('error');
    expect(JSON.stringify(r.datos)).not.toContain(e.cond.id);
  });
});
