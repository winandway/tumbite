import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';

/**
 * C-HISTORIAL-DINERO (2 dic 2026, Richard por Gerencia: «números reales y métricas para
 * inversionistas») — todos los países. Cada viaje con su precio, cómo pagó, lo que salió del regalo,
 * la comisión de Divoox y lo que recibió el conductor; recargas y regalos; y su CSV. Solo lee lo que
 * guarda el libro: la parte del Gerente sale de su liquidación semanal; sin ella va vacía, nunca un cero.
 */
const ZONA = 'US-FL-MIAMI';

async function escenario() {
  const m = mundo();
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Ana Pasajera');
  const conductor = await m.cuenta('repartidor', 'Luis Conductor');
  const sql = (q: string, ...v: unknown[]) =>
    m.DB.prepare(q)
      .bind(...v)
      .run();
  await sql(
    "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, zona_id, estado_general) VALUES ('op-h1', 'moto', 'viaje_pasajero', ?, ?, ?, 'terminada')",
    cliente.id,
    conductor.id,
    ZONA,
  );
  await sql(
    `INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, origen_lat, origen_lng, origen_direccion,
       destino_lat, destino_lng, destino_direccion, pin_recogida, total_final_centavos, metodo_pago, terminado_en)
     VALUES ('op-h1', 'terminado', 'conductor', 'k1', 25.7, -80.2, 'Calle Uno 100', 25.8, -80.1, 'Avenida Dos 200', '1234', 1000, 'efectivo', datetime('now'))`,
  );
  // 3 USD salieron de su regalo de bienvenida.
  await sql(
    `INSERT INTO saldo_cliente_lotes (id, cliente_id, moneda, tipo, origen, regla_id, zona_id, monto_inicial, restante, movimiento_ref)
     VALUES ('lote-h1', ?, 'USD', 'regalo', 'bienvenida', 'regla-x', ?, 500, 500, 'bienvenida:h1')`,
    cliente.id,
    ZONA,
  );
  await sql(
    "INSERT INTO saldo_cliente_consumos (id, lote_id, cliente_id, referencia, operacion_id, tipo, monto) VALUES ('c-h1', 'lote-h1', ?, 'uso:op-h1', 'op-h1', 'uso', 300)",
    cliente.id,
  );
  await sql(
    "INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, moneda, concepto, referencia, motivo) VALUES ('m-h1', ?, 500, 'USD', 'regalo', 'bienvenida:h1', 'Regalo de bienvenida')",
    cliente.id,
  );
  // La comisión de Divoox de ese viaje, como la deja el libro.
  await sql(
    "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) VALUES ('lb-h1', 'tumbite', 'comisiones', 'US', 'USD', 150, 'comision_viaje', ?)",
    `reserva_viaje:op-h1:${conductor.id}:cobrada:divoox`,
  );
  // La parte del Gerente de Zona de ese viaje, ya liquidada (C-GERENTE-POR-VIAJE).
  await sql(
    "INSERT INTO gerente_partes_viaje (id, liquidacion_id, gerente_id, semana, moneda, libro_id, operacion_id, comision, pct, parte) VALUES ('gp-h1', 'liq-h1', 'ger-h1', '2026-11-30', 'USD', 'lb-h1', 'op-h1', 150, 15, 22)",
  );
  // Una recarga del saldo del conductor.
  await sql(
    "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) VALUES ('lb-h2', ?, 'prepago', 'US', 'USD', 2000, 'carga_manual', 'carga:h2')",
    conductor.id,
  );
  return { m, admin, cliente, conductor };
}

describe('C-HISTORIAL-DINERO', () => {
  it('el viaje con su precio, pago, regalo usado, comisión y lo del conductor; el Gerente vacío', async () => {
    const { m, admin, cliente } = await escenario();
    const r = await m.llamar(
      'GET',
      `/datos/admin/historial-dinero?persona=${cliente.id}`,
      undefined,
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const viaje = r.datos.filas.find((f: { tipo: string }) => f.tipo === 'viaje');
    expect(viaje).toMatchObject({
      id: 'op-h1',
      origen: 'Calle Uno 100',
      destino: 'Avenida Dos 200',
      cliente: 'Ana Pasajera',
      conductor: 'Luis Conductor',
      total: 1000,
      metodo: 'efectivo',
      saldoRegalo: 300,
      saldoPrepago: 0,
      comisionDivoox: 150,
      comisionGerente: 22,
      conductorRecibe: 850,
    });
    expect(viaje.servicio).toContain('moto');
    expect(r.datos.filas.find((f: { tipo: string }) => f.tipo === 'regalo')).toMatchObject({
      total: 500,
    });
    // La recarga del conductor no es de esta persona.
    expect(r.datos.filas.some((f: { id: string }) => f.id === 'lb-h2')).toBe(false);
    expect(r.datos.faltan.comisionGerente).toMatch(/cuando se liquida la semana/);
  });

  it('el total del rango incluye a todos; el CSV trae los montos en unidades y no se puede ver sin permiso', async () => {
    const { m, admin, cliente } = await escenario();
    const total = await m.llamar('GET', '/datos/admin/historial-dinero', undefined, admin.token);
    expect(total.datos.filas.map((f: { id: string }) => f.id)).toEqual(
      expect.arrayContaining(['op-h1', 'm-h1', 'lb-h2']),
    );
    const res = await m.crudo('/datos/admin/historial-dinero?formato=csv', {
      headers: { authorization: `Bearer ${admin.token}` },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/csv');
    const csv = await res.text();
    const [cabeza, ...lineas] = csv.replace(/^\uFEFF/, '').split('\n');
    expect(cabeza).toContain('comision_divoox');
    const viaje = lineas.find((l) => l.includes('op-h1'))!;
    expect(viaje).toContain('10.00');
    expect(viaje).toContain('1.50');
    expect(viaje).toContain('8.50');
    // La carga del conductor sale en palabras, no con su nombre interno.
    const carga = lineas.find((l) => l.includes('lb-h2'))!;
    expect(carga).toContain('Carga del equipo');
    expect(carga).not.toContain('carga_manual');
    const nadie = await m.llamar('GET', '/datos/admin/historial-dinero', undefined, cliente.token);
    expect(nadie.estado).toBe(403);
  });
});
