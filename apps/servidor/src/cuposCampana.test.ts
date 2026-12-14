import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';
import { entregarCampana, regalosCampanaAtrasados } from './cuposCampana';
import { darRegaloConductorNuevo } from './saldoConductores';

/**
 * C-CUPOS-REGALO-ZONA (6 dic 2026, apertura de Valencia, Richard por Gerencia). Los cupos de regalo de
 * campaña por zona: los primeros N clientes, motos y autos reciben 5 USD; el N+1 no recibe y el cupo se
 * cierra solo; dos a la vez por el último lugar nunca pasan el cupo; quien recibió el regalo general no
 * recibe el de campaña.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.hacerDueno(admin.id);
  const cliente0 = await m.cuenta('cliente', 'Pasajero de ejemplo');
  expect((await abrirCaracas({ m, admin, cliente: cliente0 })).estado).toBe(201);
  let n = 0;
  const conductor = async (nombre: string, vehiculo: 'moto' | 'carro' | null) => {
    const r = await m.cuenta('repartidor', nombre);
    await m.DB.prepare('UPDATE repartidores SET zona_id = ? WHERE usuario_id = ?')
      .bind(CCS.id, r.id)
      .run();
    await m.DB.prepare('UPDATE usuarios SET zona_id = ?, es_prueba = 0 WHERE id = ?')
      .bind(CCS.id, r.id)
      .run();
    if (vehiculo)
      await m.DB.prepare(
        "INSERT INTO vehiculos (id, conductor_id, tipo, placa, estado) VALUES (?, ?, ?, ?, 'aprobado')",
      )
        .bind(crypto.randomUUID(), r.id, vehiculo, `AB${String(++n).padStart(3, '0')}CD`)
        .run();
    return r;
  };
  const cliente = async (nombre: string, telefono: string) => {
    const r = await m.cuenta('cliente', nombre);
    await m.DB.prepare(
      "UPDATE usuarios SET es_prueba = 0, zona_id = ?, telefono = ?, telefono_canonico = ?, telefono_verificado_en = '2026-12-01 10:00:00' WHERE id = ?",
    )
      .bind(CCS.id, telefono, telefono.replace('+', ''), r.id)
      .run();
    return r;
  };
  const cupo = (tipo: string, cupo: number, encendido = true) =>
    m.llamar(
      'PUT',
      `/datos/admin/campana-cupos/${CCS.id}/${tipo}`,
      { motivo: 'Prueba firmada por el dueño', monto: 500, cupo, vigenciaDias: 30, encendido },
      admin.token,
    );
  const contador = async () => {
    const r = await m.llamar(
      'GET',
      `/datos/admin/campana-cupos?zona=${CCS.id}`,
      undefined,
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    type Cupo = { tipo: string; dados: number; restante: number; lleno: boolean; cupo: number };
    return Object.fromEntries((r.datos.cupos as Cupo[]).map((c) => [c.tipo, c])) as Record<
      string,
      Cupo | undefined
    >;
  };
  const saldoConductor = async (id: string) =>
    Number(
      (
        await m.DB.prepare(
          "SELECT COALESCE(SUM(monto), 0) AS s FROM cargas_saldo_conductor WHERE conductor_id = ? AND tipo = 'regalo_nuevo'",
        )
          .bind(id)
          .first<{ s: number }>()
      )?.s ?? 0,
    );
  const loteCliente = async (id: string) =>
    Number(
      (
        await m.DB.prepare(
          "SELECT COALESCE(SUM(monto_inicial), 0) AS s FROM saldo_cliente_lotes WHERE cliente_id = ? AND origen = 'bienvenida'",
        )
          .bind(id)
          .first<{ s: number }>()
      )?.s ?? 0,
    );
  /** Llena el cupo hasta `cuantos` con entregas ya hechas (como si hubieran llegado antes). */
  const yaDados = async (tipo: string, cuantos: number) => {
    for (let i = 0; i < cuantos; i++)
      await m.DB.prepare(
        'INSERT INTO campana_regalos_dados (id, zona_id, tipo, usuario_id, monto) VALUES (?, ?, ?, ?, 500)',
      )
        .bind(crypto.randomUUID(), CCS.id, tipo, `antes-${tipo}-${i}`)
        .run();
  };
  return { m, admin, conductor, cliente, cupo, contador, saldoConductor, loteCliente, yaDados };
}

describe('C-CUPOS-REGALO-ZONA', () => {
  it('apagado (de fábrica): nadie recibe nada', async () => {
    const e = await escenario();
    const c = await e.conductor('Conductor Moto', 'moto');
    expect((await e.cupo('motos', 500, false)).estado).toBe(200);
    expect(await entregarCampana(undefined, e.m.DB, c.id)).toBe(0);
    expect(await e.saldoConductor(c.id)).toBe(0);
  });

  it('C-REVISOR-SIN-TRATO-ESPECIAL: la cuenta de revisión de las tiendas recibe el cupo igual que cualquiera', async () => {
    const e = await escenario();
    expect((await e.cupo('motos', 500)).estado).toBe(200);
    expect((await e.cupo('clientes', 200)).estado).toBe(200);
    const normal = await e.conductor('Conductor Normal', 'moto');
    const revisor = await e.conductor('Conductor Revisor', 'moto');
    const clienteRevisor = await e.cliente('Cliente Revisor', '+584141110777');
    for (const [id, rol] of [
      [revisor.id, 'repartidor'],
      [clienteRevisor.id, 'cliente'],
    ])
      await e.m.DB.prepare(
        'INSERT INTO revisores (correo, rol) SELECT correo, ? FROM usuarios WHERE id = ?',
      )
        .bind(rol, id)
        .run();
    expect(await entregarCampana(undefined, e.m.DB, normal.id)).toBe(500);
    expect(await entregarCampana(undefined, e.m.DB, revisor.id)).toBe(500);
    expect(await e.saldoConductor(revisor.id)).toBe(await e.saldoConductor(normal.id));
    expect(await entregarCampana(undefined, e.m.DB, clienteRevisor.id)).toBe(500);
    expect(await e.loteCliente(clienteRevisor.id)).toBe(500);
  });

  it('la moto 501 no recibe: con 500 dadas, el cupo está lleno y se cerró solo', async () => {
    const e = await escenario();
    expect((await e.cupo('motos', 500)).estado).toBe(200);
    await e.yaDados('motos', 499);
    const ultima = await e.conductor('Moto Quinientos', 'moto');
    expect(await entregarCampana(undefined, e.m.DB, ultima.id)).toBe(500);
    expect(await e.saldoConductor(ultima.id)).toBe(500);
    const k = await e.contador();
    expect(k.motos).toMatchObject({ dados: 500, restante: 0, lleno: true });
    const otra = await e.conductor('Moto Quinientos Uno', 'moto');
    expect(await entregarCampana(undefined, e.m.DB, otra.id)).toBe(0);
    expect(await e.saldoConductor(otra.id)).toBe(0);
    expect((await e.contador()).motos?.dados).toBe(500);
    // El libro lleva el asiento del regalo como carga (nunca cuenta como gastado).
    const libro = await e.m.DB.prepare(
      "SELECT SUM(monto) AS s FROM libro WHERE cuenta_id = ? AND concepto = 'carga_regalo_nuevo'",
    )
      .bind(ultima.id)
      .first<{ s: number }>();
    expect(libro?.s).toBe(500);
  });

  it('el cliente 201 no recibe: con 200 dados, su cupo está lleno', async () => {
    const e = await escenario();
    expect((await e.cupo('clientes', 200)).estado).toBe(200);
    await e.yaDados('clientes', 199);
    const c200 = await e.cliente('Cliente Doscientos', '+584141110200');
    expect(await entregarCampana(undefined, e.m.DB, c200.id)).toBe(500);
    expect(await e.loteCliente(c200.id)).toBe(500);
    const c201 = await e.cliente('Cliente Doscientos Uno', '+584141110201');
    expect(await entregarCampana(undefined, e.m.DB, c201.id)).toBe(0);
    expect(await e.loteCliente(c201.id)).toBe(0);
    expect((await e.contador()).clientes).toMatchObject({ dados: 200, restante: 0, lleno: true });
  });

  it('C-BONO-CUPO-CIUDAD: con el regalo general apagado y el corte de clientes cerrado (producción, 8 dic), el cupo de la ciudad igual da a sus primeros clientes y el 201 no recibe', async () => {
    const e = await escenario();
    await e.m.DB.batch([
      e.m.DB.prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)').bind(
        'bono_bienvenida_fin_clientes',
        '2026-12-08 20:17:16',
      ),
      e.m.DB.prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)').bind(
        'bono_bienvenida_gracia_hasta',
        '2026-12-08 20:17:16',
      ),
      e.m.DB.prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)').bind(
        'regalo_todas_las_cuentas',
        JSON.stringify({ activo: false, monto: 500, presupuesto: 1_000_000 }),
      ),
    ]);
    expect((await e.cupo('clientes', 200)).estado).toBe(200);
    await e.yaDados('clientes', 198);
    const c199 = await e.cliente('Cliente Ciento Noventa', '+584141110199');
    expect(await entregarCampana(undefined, e.m.DB, c199.id)).toBe(500);
    const c200 = await e.cliente('Cliente Doscientos', '+584141110200');
    expect(await entregarCampana(undefined, e.m.DB, c200.id)).toBe(500);
    const c201 = await e.cliente('Cliente Doscientos Uno', '+584141110201');
    expect(await entregarCampana(undefined, e.m.DB, c201.id)).toBe(0);
    expect(await e.loteCliente(c201.id)).toBe(0);
    // El reloj tampoco se lo da después: el cupo está lleno y cerrado.
    await regalosCampanaAtrasados(undefined, e.m.DB);
    expect(await e.loteCliente(c201.id)).toBe(0);
    expect((await e.contador()).clientes).toMatchObject({ dados: 200, restante: 0, lleno: true });
  });

  it('C-CUPOS-PRIMERO: con cupo de motos y regalo de arranque encendidos, paga el cupo del Gerente; al llenarse, paga Divoox, una sola vez', async () => {
    const e = await escenario();
    expect((await e.cupo('motos', 1)).estado).toBe(200);
    await e.m.DB.prepare(
      `INSERT OR REPLACE INTO regalo_conductor_nuevo (zona_id, monto, presupuesto, activo, tope_diario, vigencia_dias, encendido_en)
       VALUES (?, 500, 30000, 1, 30000, 30, '2026-01-01 00:00:00')`,
    )
      .bind(CCS.id)
      .run();
    const deDivoox = async (id: string) =>
      Number(
        (
          await e.m.DB.prepare(
            "SELECT COUNT(*) AS n FROM cargas_saldo_conductor WHERE conductor_id = ? AND tipo = 'regalo_nuevo' AND motivo <> 'Regalo de campaña de Divoox'",
          )
            .bind(id)
            .first<{ n: number }>()
        )?.n ?? 0,
      );
    const primera = await e.conductor('Moto Primera', 'moto');
    expect(await darRegaloConductorNuevo(e.m.DB, primera.id)).toBe(500);
    expect((await e.contador()).motos).toMatchObject({ dados: 1, lleno: true });
    expect(await deDivoox(primera.id)).toBe(0);
    // Una vez en la vida: pedirlo otra vez no da nada.
    expect(await darRegaloConductorNuevo(e.m.DB, primera.id)).toBe(0);
    expect(await e.saldoConductor(primera.id)).toBe(500);
    const segunda = await e.conductor('Moto Segunda', 'moto');
    expect(await darRegaloConductorNuevo(e.m.DB, segunda.id)).toBe(500);
    expect(await deDivoox(segunda.id)).toBe(1);
  });

  it('los autos van en su propio cupo (los carros aprobados); sin vehículo aprobado no hay regalo', async () => {
    const e = await escenario();
    expect((await e.cupo('autos', 500)).estado).toBe(200);
    const auto = await e.conductor('Conductor Carro', 'carro');
    const sinVehiculo = await e.conductor('Conductor Sin Vehiculo', null);
    expect(await entregarCampana(undefined, e.m.DB, auto.id)).toBe(500);
    expect(await entregarCampana(undefined, e.m.DB, sinVehiculo.id)).toBe(0);
    expect((await e.contador()).autos).toMatchObject({ dados: 1, restante: 499 });
  });

  it('dos a la vez por el último lugar: solo uno lo recibe y el cupo nunca se pasa', async () => {
    const e = await escenario();
    expect((await e.cupo('motos', 3)).estado).toBe(200);
    await e.yaDados('motos', 2);
    const a = await e.conductor('Mario Moto', 'moto');
    const b = await e.conductor('Bruno Moto', 'moto');
    const r = await Promise.all([
      entregarCampana(undefined, e.m.DB, a.id),
      entregarCampana(undefined, e.m.DB, b.id),
    ]);
    expect(r.filter((x) => x > 0)).toHaveLength(1);
    expect((await e.saldoConductor(a.id)) + (await e.saldoConductor(b.id))).toBe(500);
    expect((await e.contador()).motos).toMatchObject({ dados: 3, restante: 0, lleno: true });
  });

  it('no se duplica con el regalo general: quien recibió el general no recibe el de campaña', async () => {
    const e = await escenario();
    expect((await e.cupo('clientes', 200)).estado).toBe(200);
    expect((await e.cupo('motos', 500)).estado).toBe(200);
    expect(
      (
        await e.m.llamar(
          'PUT',
          '/datos/admin/regalo-todas',
          { activo: true, presupuesto: 100000 },
          e.admin.token,
        )
      ).estado,
    ).toBe(200);
    const cli = await e.cliente('Cliente General', '+584141110300');
    const moto = await e.conductor('Moto General', 'moto');
    // La tarjeta de la app (la entrada de siempre) entrega el general primero.
    expect((await e.m.llamar('GET', '/datos/cuentas/yo/regalo', undefined, cli.token)).estado).toBe(
      200,
    );
    expect(
      (await e.m.llamar('GET', '/datos/cuentas/yo/regalo', undefined, moto.token)).estado,
    ).toBe(200);
    expect(await e.loteCliente(cli.id)).toBe(500);
    expect(await e.saldoConductor(moto.id)).toBe(500);
    await regalosCampanaAtrasados(undefined, e.m.DB);
    expect(await e.loteCliente(cli.id)).toBe(500);
    expect(await e.saldoConductor(moto.id)).toBe(500);
    const k = await e.contador();
    expect(k.clientes?.dados).toBe(0);
    expect(k.motos?.dados).toBe(0);
  });

  it('el reloj entrega a quienes ya califican, una vez, y un número de celular recibe una sola vez', async () => {
    const e = await escenario();
    expect((await e.cupo('clientes', 200)).estado).toBe(200);
    expect((await e.cupo('motos', 500)).estado).toBe(200);
    const cli = await e.cliente('Cliente Reloj', '+584141110400');
    const moto = await e.conductor('Moto Reloj', 'moto');
    const r = await regalosCampanaAtrasados(undefined, e.m.DB);
    expect(r).toMatchObject({ cuentas: 2, total: 1000 });
    expect(await regalosCampanaAtrasados(undefined, e.m.DB)).toMatchObject({ cuentas: 0 });
    expect(await e.loteCliente(cli.id)).toBe(500);
    expect(await e.saldoConductor(moto.id)).toBe(500);
    // Otra cuenta con el mismo celular no recibe.
    const otra = await e.cliente('Cliente Mismo Numero', '+584141110400');
    expect(await entregarCampana(undefined, e.m.DB, otra.id)).toBe(0);
  });

  it('cambiar un cupo deja su fila en la auditoría y nunca baja de lo ya dado', async () => {
    const e = await escenario();
    expect((await e.cupo('motos', 10)).estado).toBe(200);
    await e.yaDados('motos', 4);
    const r = await e.cupo('motos', 2);
    expect(r.estado).toBe(200);
    expect(r.datos.cupo).toMatchObject({ cupo: 4, dados: 4, lleno: true });
    const a = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'campana_cupo' AND objeto = ?",
    )
      .bind(`campana:${CCS.id}:motos`)
      .first<{ n: number }>();
    expect(a?.n).toBe(2);
    expect(
      (
        await e.m.llamar(
          'PUT',
          `/datos/admin/campana-cupos/${CCS.id}/barcos`,
          { motivo: 'Prueba firmada por el dueño', monto: 500, cupo: 1, encendido: true },
          e.admin.token,
        )
      ).estado,
    ).toBe(404);
    expect((await e.cupo('motos', 10)).estado).toBe(200);
    const caro = await e.m.llamar(
      'PUT',
      `/datos/admin/campana-cupos/${CCS.id}/motos`,
      { motivo: 'Prueba firmada por el dueño', monto: 5000, cupo: 10, encendido: true },
      e.admin.token,
    );
    expect(caro.estado).toBe(400);
  });
});
