import { describe, expect, it } from 'vitest';
// La ayuda (que arma el servidor entero) va primero: así las rutas cargan en su orden de siempre.
import { mundo } from '../pruebas/ayuda';
import { periodosClientes } from '../clientesNuevos';
import { huellaTelefono } from '../regalosDivoox';

/**
 * C-CLIENTES-PANEL (1 dic 2026, Richard por Gerencia, con la campaña de Meta corriendo) — todos los
 * países. Arriba de «Clientes»: hoy, ayer, esta semana, este mes y el mes pasado, por ciudad, y la lista
 * de los nuevos con su origen, celular confirmado, sus 5 USD (fecha o motivo), activo y primer pedido.
 */
const ZONA = 'US-FL-MIAMI';

describe('C-CLIENTES-PANEL · los días son los de quien mira', () => {
  it('a las 9 de la noche del 1 dic en Venezuela (UTC-4) «hoy» es el 1 dic, no el 2', () => {
    expect(periodosClientes(new Date('2026-12-02T01:00:00Z'), 240)).toEqual({
      hoy: '2026-12-01',
      ayer: '2026-11-30',
      // El 1 dic 2026 es martes: la semana empezó el lunes 30 nov.
      semana: '2026-11-30',
      mes: '2026-12-01',
      mesPasado: '2026-11-01',
    });
  });
  it('en enero, el mes pasado es diciembre del año anterior', () => {
    expect(periodosClientes(new Date('2027-01-10T12:00:00Z'), 0).mesPasado).toBe('2026-12-01');
  });
});

describe('C-CLIENTES-PANEL · clientes nuevos', () => {
  it('cuenta por período y ciudad, y lista origen, celular, regalo con su motivo y primer pedido', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const sql = (q: string, ...v: unknown[]) =>
      m.DB.prepare(q)
        .bind(...v)
        .run();
    await sql(
      "INSERT OR REPLACE INTO config (clave, valor) VALUES ('regalo_todas_las_cuentas', ?)",
      JSON.stringify({ activo: true, monto: 500, presupuesto: 100000 }),
    );
    const cliente = async (nombre: string) => {
      const c = await m.cuenta('cliente', nombre);
      await sql('UPDATE usuarios SET zona_id = ? WHERE id = ?', ZONA, c.id);
      return c;
    };
    // De Meta, con su celular confirmado y sus 5 USD entregados, y un pedido entregado.
    const meta = await cliente('Ana de Meta');
    await sql(
      "UPDATE usuarios SET fbclid = 'XYZ', telefono = '+15555550101', telefono_verificado_en = datetime('now') WHERE id = ?",
      meta.id,
    );
    await sql(
      `INSERT INTO saldo_cliente_lotes (id, cliente_id, moneda, tipo, origen, regla_id, zona_id, monto_inicial, restante, movimiento_ref)
       VALUES ('lote-meta', ?, 'USD', 'regalo', 'bienvenida', 'regalo-todas', ?, 500, 500, 'bienvenida:prueba')`,
      meta.id,
      ZONA,
    );
    await sql(
      "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general) VALUES ('op-cli', 'moto', 'viaje_pasajero', ?, ?, 'terminada')",
      meta.id,
      ZONA,
    );
    // Sin confirmar el celular: pendiente, «falta confirmar».
    await cliente('Luis sin Celular');
    // Confirmado, pero su número ya recibió el regalo en otra cuenta.
    const repetido = await cliente('Sara Repetida');
    await sql(
      "UPDATE usuarios SET telefono = '+15555550202', telefono_verificado_en = datetime('now') WHERE id = ?",
      repetido.id,
    );
    await sql(
      "INSERT INTO saldo_bienvenidas (cliente_id, telefono, aparato, regla_id, lote_id, monto) VALUES ('otra-cuenta', ?, 'ap-1', 'regalo-todas', 'lote-x', 500)",
      await huellaTelefono('+15555550202'),
    );
    // Ayer (cuenta para «ayer» y no para «hoy»), y una de prueba que nunca cuenta.
    const deAyer = await cliente('Pedro de Ayer');
    await sql(
      "UPDATE usuarios SET creado_en = datetime('now', '-1 day'), activo = 0 WHERE id = ?",
      deAyer.id,
    );
    const prueba = await cliente('Cuenta de prueba');
    await sql('UPDATE usuarios SET es_prueba = 1 WHERE id = ?', prueba.id);

    const r = await m.llamar('GET', '/datos/admin/clientes-nuevos?tz=0', undefined, admin.token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    // El admin nació como cliente y cambió de papel: no cuenta. Hoy: Ana, Luis, Sara.
    expect(r.datos.total.hoy).toBe(3);
    expect(r.datos.total.ayer).toBe(1);
    expect(r.datos.total.mes + r.datos.total.mesPasado).toBe(4);
    const miami = r.datos.porCiudad.find((c: { zonaId: string }) => c.zonaId === ZONA);
    expect(miami).toMatchObject({ hoy: 3, ayer: 1 });

    const por = (n: string) =>
      r.datos.lista.find((c: { nombre: string }) => c.nombre === n) as Record<string, unknown>;
    expect(r.datos.lista.map((c: { nombre: string }) => c.nombre)).not.toContain(
      'Cuenta de prueba',
    );
    expect(por('Ana de Meta')).toMatchObject({
      origen: 'meta',
      celularVerificado: true,
      activo: true,
      bono: { estado: 'entregado', monto: 500, moneda: 'USD' },
    });
    expect(por('Ana de Meta').primerPedido).toMatch(/^\d{4}-\d{2}-\d{2}/);
    expect(por('Luis sin Celular')).toMatchObject({
      origen: 'directo',
      celularVerificado: false,
      primerPedido: null,
      bono: { estado: 'pendiente', motivo: 'falta_celular' },
    });
    expect(por('Sara Repetida').bono).toMatchObject({
      estado: 'sin_derecho',
      motivo: 'celular_ya_usado',
    });
    expect(por('Pedro de Ayer')).toMatchObject({ activo: false });
    // C-FICHA-CLIENTE-SALDO: la ficha del cliente dice el mismo regalo que la lista.
    const ficha = await m.llamar('GET', `/datos/admin/clientes/${meta.id}`, undefined, admin.token);
    expect(ficha.datos.cliente.bono).toMatchObject({ estado: 'entregado', monto: 500 });
    // Los más nuevos primero.
    expect(r.datos.lista.at(-1).nombre).toBe('Pedro de Ayer');
  });

  it('con el regalo apagado lo dice, y sin permiso de clientes no se ve', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await m.cuenta('cliente', 'Cliente Nuevo');
    const r = await m.llamar('GET', '/datos/admin/clientes-nuevos', undefined, admin.token);
    expect(r.estado).toBe(200);
    expect(r.datos.lista.find((x: { id: string }) => x.id === c.id).bono).toMatchObject({
      estado: 'sin_derecho',
      motivo: 'regalo_apagado',
    });
    const nadie = await m.llamar('GET', '/datos/admin/clientes-nuevos', undefined, c.token);
    expect(nadie.estado).toBe(403);
  });

  it('confirmado sin regalo y sin presupuesto: dice que no le llega solo, nunca «en camino»', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    // El regalo para todas encendido pero sin presupuesto que alcance para uno más.
    await m.DB.prepare(
      "INSERT OR REPLACE INTO config (clave, valor) VALUES ('regalo_todas_las_cuentas', ?)",
    )
      .bind(JSON.stringify({ activo: true, monto: 500, presupuesto: 0 }))
      .run();
    const c = await m.cuenta('cliente', 'Vanessa Tarde');
    await m.DB.prepare(
      "UPDATE usuarios SET zona_id = ?, telefono = '+15555550303', telefono_verificado_en = datetime('now') WHERE id = ?",
    )
      .bind(ZONA, c.id)
      .run();
    // C-REGALO-EN-ESPERA: otra, confirmada con el tope lleno, quedó en la fila de espera.
    const e = await m.cuenta('cliente', 'Astrea Espera');
    await m.DB.prepare(
      "UPDATE usuarios SET zona_id = ?, telefono = '+15555550404', telefono_verificado_en = datetime('now') WHERE id = ?",
    )
      .bind(ZONA, e.id)
      .run();
    await m.DB.prepare('INSERT INTO saldo_bienvenida_pendiente (cliente_id) VALUES (?)')
      .bind(e.id)
      .run();
    const r = await m.llamar('GET', '/datos/admin/clientes-nuevos?tz=0', undefined, admin.token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.lista.find((x: { id: string }) => x.id === c.id).bono).toMatchObject({
      estado: 'pendiente',
      motivo: 'tope_ciudad',
    });
    expect(r.datos.lista.find((x: { id: string }) => x.id === e.id).bono).toMatchObject({
      estado: 'pendiente',
      motivo: 'en_espera',
    });
  });
});

describe('C-CLIENTES-CIUDAD-REAL · nadie sale «sin ciudad» si dio su ciudad', () => {
  it('la ciudad sin servicio sale con su nombre; las borradas no cuentan; sin ningún dato, alarma', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin', 'Equipo Divoox');
    const sql = (q: string, ...v: unknown[]) =>
      m.DB.prepare(q)
        .bind(...v)
        .run();
    // Dio su ciudad (Caja Seca), que todavía no tiene servicio: queda en la lista de espera.
    const caja = await m.cuenta('cliente', 'Ana Espera');
    await sql(
      "UPDATE usuarios SET zona_id = NULL, lugar_pais = 'VE', lugar_ciudad = 'Caja Seca', lugar_id = 'gn:3647462', lugar_espera = 1 WHERE id = ?",
      caja.id,
    );
    // Una cuenta borrada no es un cliente nuevo.
    const borrada = await m.cuenta('cliente', 'Persona Borrada');
    await sql(
      "UPDATE usuarios SET nombre = 'Cuenta borrada', zona_id = NULL WHERE id = ?",
      borrada.id,
    );
    // Sin ningún dato de ciudad: cuenta en la alarma.
    const nada = await m.cuenta('cliente', 'Luis Nada');
    await sql('UPDATE usuarios SET zona_id = NULL, lugar_ciudad = NULL WHERE id = ?', nada.id);
    const r = await m.llamar('GET', '/datos/admin/clientes-nuevos?tz=0', undefined, admin.token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const caja1 = r.datos.porCiudad.find((c: { ciudad: string }) => c.ciudad === 'Caja Seca');
    expect(caja1).toMatchObject({ sinServicio: true, hoy: 1 });
    expect(r.datos.lista.find((c: { id: string }) => c.id === caja.id)).toMatchObject({
      ciudad: 'Caja Seca',
      sinServicio: true,
    });
    expect(r.datos.lista.some((c: { id: string }) => c.id === borrada.id)).toBe(false);
    const sinCiudad = r.datos.porCiudad.find((c: { ciudad: string | null }) => c.ciudad === null);
    expect(sinCiudad).toMatchObject({ hoy: 1 });
    expect(r.datos.sinCiudad7d).toBe(1);
  });
});

describe('C-FICHA-CIUDAD-REAL · la ficha del cliente dice su ciudad real, como el tablero', () => {
  it('sin servicio: «Caja Seca» con su marca; con servicio: su zona; sin ningún dato: nada', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin', 'Equipo Divoox');
    const sql = (q: string, ...v: unknown[]) =>
      m.DB.prepare(q)
        .bind(...v)
        .run();
    const caja = await m.cuenta('cliente', 'Ana Espera');
    await sql(
      "UPDATE usuarios SET zona_id = NULL, lugar_pais = 'VE', lugar_ciudad = 'Caja Seca', lugar_id = 'gn:3647462', lugar_espera = 1 WHERE id = ?",
      caja.id,
    );
    const miami = await m.cuenta('cliente', 'Luis Miami');
    await sql('UPDATE usuarios SET zona_id = ? WHERE id = ?', ZONA, miami.id);
    const nada = await m.cuenta('cliente', 'Sin Dato');
    await sql('UPDATE usuarios SET zona_id = NULL, lugar_ciudad = NULL WHERE id = ?', nada.id);
    const ficha = async (id: string) =>
      (await m.llamar('GET', `/datos/admin/clientes/${id}`, undefined, admin.token)).datos.cliente;
    expect(await ficha(caja.id)).toMatchObject({ ciudad: 'Caja Seca', sinServicio: true });
    expect((await ficha(miami.id)).sinServicio).toBe(false);
    expect((await ficha(miami.id)).ciudad).toBeTruthy();
    expect(await ficha(nada.id)).toMatchObject({ ciudad: null, sinServicio: false });
  });
});
