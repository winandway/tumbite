import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EL_VIGIA, abrirComida, escenarioVe } from '../pruebas/comidaVe';
import {
  CLIENTES_CONDUCTOR_POR_DEFECTO,
  CONCEPTO_CLIENTES_CONDUCTOR,
  contarViajeClienteConductor,
} from '../clientesConductor';

/**
 * C-REFERIDOS-CLIENTES-CONDUCTOR (8 dic 2026, orden de Richard) — todos los países, Venezuela primero.
 * El conductor gana el 50 % de la comisión de Divoox en los viajes PAGADOS de los clientes que trajo,
 * los primeros 6 meses, como saldo prepago cada 0,50 USD, SIN tope de fábrica (el panel puede poner
 * uno) y con presupuesto por ciudad como freno interno. Cero SMS: solo WhatsApp y avisos de la app. Un solo
 * nivel y con antifraude. Comprobado en ROJO: sin el tope del mes en la sentencia paga de más; sin la
 * llave de la operación cuenta dos veces el mismo viaje; sin mirar el regalo paga viajes regalados.
 */
let real = true;
vi.mock('../regalosDivoox', async (original) => {
  const m = await original<typeof import('../regalosDivoox')>();
  return {
    ...m,
    medirViajeReal: async () => ({
      motivos: real ? [] : ['sin_moverse'],
      medidas: {} as never,
    }),
  };
});

let n = 0;
async function mundo() {
  real = true;
  const e = await escenarioVe();
  expect((await abrirComida(e)).estado).toBe(201);
  const registrar = async (
    rol: 'repartidor' | 'cliente',
    nombre: string,
    extra: { invitacion?: string; aparato?: string; telefono?: string } = {},
  ) => {
    n++;
    const r = await e.m.llamar(
      'POST',
      '/datos/cuentas/registro',
      {
        nombre,
        correo: `cc${rol}${n}-${Math.random().toString(36).slice(2, 7)}@ejemplo.com`,
        clave: 'clave-segura-1',
        rol,
        telefono: extra.telefono ?? `+58414777${String(1000 + n).slice(-4)}`,
        ...(extra.invitacion ? { invitacion: extra.invitacion } : {}),
      },
      undefined,
      { 'x-aparato': extra.aparato ?? `aparato-cc-${n}-${Math.random().toString(36).slice(2, 8)}` },
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const id = r.datos.usuario.id as string;
    await e.m.DB.prepare(
      "UPDATE usuarios SET zona_id = ?, es_prueba = 0, telefono_verificado_en = datetime('now') WHERE id = ?",
    )
      .bind(EL_VIGIA.id, id)
      .run();
    if (rol === 'repartidor')
      await e.m.DB.prepare(
        `INSERT INTO repartidores (usuario_id, conectado, lat, lng, zona_id) VALUES (?, 0, ?, ?, ?)
         ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
      )
        .bind(id, EL_VIGIA.lat, EL_VIGIA.lng, EL_VIGIA.id)
        .run();
    return { id, token: r.datos.token as string };
  };
  /** Un viaje terminado con su comisión de Divoox en el libro (como lo deja «terminar»). */
  const carrera = async (
    conductorId: string,
    clienteId: string,
    comision = 12,
    metros: number | null = null,
    // C-CLIENTES-CUENTA-SERVICIO: en Guayana lo que gana Divoox es el Servicio Divoox del pasajero.
    concepto: 'comision_viaje' | 'tarifa_servicio_viaje' = 'comision_viaje',
  ) => {
    const op = crypto.randomUUID();
    await e.m.DB.prepare('PRAGMA foreign_keys = OFF').run();
    await e.m.DB.batch([
      e.m.DB.prepare(
        "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, zona_id, estado_general) VALUES (?, 'moto', 'viaje_pasajero', ?, ?, ?, 'terminada')",
      ).bind(op, clienteId, conductorId, EL_VIGIA.id),
      e.m.DB.prepare(
        "INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, origen_lat, origen_lng, origen_direccion, destino_lat, destino_lng, destino_direccion, pasajeros, pin_recogida, metodo_pago, total_final_centavos, distancia_m_real) VALUES (?, 'terminado', 'sistema', 'prueba:' || ?, 0, 0, 'a', 0, 0, 'b', 1, '0000', 'efectivo', 300, ?)",
      ).bind(op, op, metros),
      e.m.DB.prepare(
        "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) VALUES (?, 'tumbite', 'comisiones', 'VE', 'USD', ?, ?, ?)",
      ).bind(
        crypto.randomUUID(),
        comision,
        concepto,
        `reserva_viaje:${op}:${conductorId}:cobrada:${concepto === 'comision_viaje' ? 'divoox' : 'tarifa'}`,
      ),
    ]);
    await e.m.DB.prepare('PRAGMA foreign_keys = ON').run();
    return op;
  };
  const programa = (ambito: string, cuerpo: Record<string, unknown> = {}) =>
    e.m.llamar(
      'PUT',
      `/datos/admin/clientes-conductor/${ambito}`,
      { ...CLIENTES_CONDUCTOR_POR_DEFECTO, activo: true, ...cuerpo },
      e.admin.token,
    );
  const saldoPremio = async (id: string) =>
    Number(
      (
        await e.m.DB.prepare(
          `SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = 'prepago' AND concepto = '${CONCEPTO_CLIENTES_CONDUCTOR}'`,
        )
          .bind(id)
          .first<{ s: number }>()
      )?.s,
    );
  const conductorConCliente = async () => {
    const cond = await registrar('repartidor', 'Beto Conductor');
    const yo = await e.m.llamar('GET', '/datos/repartidor/clientes', undefined, cond.token);
    expect(yo.estado, JSON.stringify(yo.datos)).toBe(200);
    const cliente = await registrar('cliente', 'Ana Clienta', { invitacion: yo.datos.codigo });
    return { cond, cliente, codigo: yo.datos.codigo as string };
  };
  return { e, registrar, carrera, programa, saldoPremio, conductorConCliente };
}

beforeEach(() => {
  real = true;
});

describe('C-REFERIDOS-CLIENTES-CONDUCTOR', () => {
  it('nace apagado: el cliente queda unido, pero no gana nada hasta que se encienda', async () => {
    const { e, carrera, saldoPremio, conductorConCliente } = await mundo();
    const { cond, cliente } = await conductorConCliente();
    const op = await carrera(cond.id, cliente.id);
    expect(await contarViajeClienteConductor(undefined, e.m.DB, op)).toEqual({ motivo: 'apagado' });
    expect(await saldoPremio(cond.id)).toBe(0);
  });

  it('gana el 50 % de la comisión y se acredita al juntar 0,50 USD, una sola vez por viaje', async () => {
    const { e, carrera, programa, saldoPremio, conductorConCliente } = await mundo();
    expect((await programa('VE')).estado).toBe(200);
    const { cond, cliente } = await conductorConCliente();
    // 12 centavos de comisión → 6 centavos por viaje. Ocho viajes = 48: todavía no llega a 50.
    const ops: string[] = [];
    for (let i = 0; i < 8; i++) ops.push(await carrera(cond.id, cliente.id));
    for (const op of ops) await contarViajeClienteConductor(undefined, e.m.DB, op);
    expect(await saldoPremio(cond.id)).toBe(0);
    // El mismo viaje dos veces no cuenta dos veces.
    expect(await contarViajeClienteConductor(undefined, e.m.DB, ops[0]!)).toEqual({
      motivo: 'ya_contado',
    });
    // El viaje nueve: 54 → se acreditan 54 centavos al saldo prepago.
    const op9 = await carrera(cond.id, cliente.id);
    expect(await contarViajeClienteConductor(undefined, e.m.DB, op9)).toEqual({ parte: 600 });
    expect(await saldoPremio(cond.id)).toBe(54);
    // Driver lo ve: un cliente, nueve viajes, lo ganado y lo que falta por acreditar.
    const vista = await e.m.llamar('GET', '/datos/repartidor/clientes', undefined, cond.token);
    expect(vista.datos).toMatchObject({
      activo: true,
      porcentaje: 50,
      clientes: 1,
      viajes: 9,
      ganado: 54,
      porAcreditar: 0,
    });
    // Los meses por cliente (solo en los términos) y el presupuesto (freno interno) no van a Driver.
    expect(vista.datos).not.toHaveProperty('meses');
    expect(vista.datos).not.toHaveProperty('topeMes');
    expect(vista.datos).not.toHaveProperty('presupuesto');
    expect(vista.datos.enlace).toMatch(/\/join\/[A-Z0-9]+\?para=cliente$/);
  });

  /**
   * C-CLIENTES-CUENTA-SERVICIO (14 dic 2026, Richard por Gerencia) — Venezuela (Ciudad Guayana y toda
   * ciudad donde el pasajero paga el «Servicio Divoox»). Allí el conductor no paga comisión: lo que gana
   * Divoox es el Servicio Divoox. El premio es el 50 % de lo que ganó Divoox, así que cuenta también
   * eso. Comprobado en ROJO: contando solo la comisión, el viaje de Guayana daba «sin_comision».
   */
  it('cuenta el Servicio Divoox que paga el pasajero: el 50 % de eso, igual que la comisión', async () => {
    const { e, carrera, programa, conductorConCliente } = await mundo();
    expect((await programa('VE')).estado).toBe(200);
    const { cond, cliente } = await conductorConCliente();
    const op = await carrera(cond.id, cliente.id, 28, null, 'tarifa_servicio_viaje');
    expect(await contarViajeClienteConductor(undefined, e.m.DB, op)).toEqual({ parte: 1400 });
  });

  it('no paga viajes con regalo, viajes no reales ni después de los meses del programa', async () => {
    const { e, carrera, programa, conductorConCliente } = await mundo();
    expect((await programa('VE')).estado).toBe(200);
    const { cond, cliente } = await conductorConCliente();
    const conRegalo = await carrera(cond.id, cliente.id);
    await e.m.DB.prepare(
      "INSERT INTO usos_saldo_divoox (operacion_id, cliente_id, monto, apartado, pais, estado) VALUES (?, ?, 100, 100, 'VE', 'cobrado')",
    )
      .bind(conRegalo, cliente.id)
      .run();
    expect(await contarViajeClienteConductor(undefined, e.m.DB, conRegalo)).toEqual({
      motivo: 'con_regalo',
    });
    real = false;
    const falso = await carrera(cond.id, cliente.id);
    expect(await contarViajeClienteConductor(undefined, e.m.DB, falso)).toEqual({
      motivo: 'no_real',
    });
    real = true;
    await e.m.DB.prepare(
      "UPDATE clientes_de_conductor SET creado_en = datetime('now', '-7 months') WHERE cliente_id = ?",
    )
      .bind(cliente.id)
      .run();
    const tarde = await carrera(cond.id, cliente.id);
    expect(await contarViajeClienteConductor(undefined, e.m.DB, tarde)).toEqual({
      motivo: 'vencido',
    });
  });

  it('el tope del mes y el presupuesto se cumplen en la misma sentencia que anota', async () => {
    const { e, carrera, programa, saldoPremio, conductorConCliente } = await mundo();
    expect((await programa('VE', { topeMes: 100, minimo: 50, presupuesto: 150 })).estado).toBe(200);
    // Comisión de 1 USD: 50 centavos por viaje. Tope de 1 USD al mes (puesto en el panel) → el tercer
    // viaje ya no da nada.
    const uno = await conductorConCliente();
    for (let i = 0; i < 4; i++)
      await contarViajeClienteConductor(
        undefined,
        e.m.DB,
        await carrera(uno.cond.id, uno.cliente.id, 100),
      );
    expect(await saldoPremio(uno.cond.id)).toBe(100);
    // El presupuesto (1,50) solo deja 50 para el segundo conductor, aunque su tope dé para más.
    const dos = await conductorConCliente();
    for (let i = 0; i < 4; i++)
      await contarViajeClienteConductor(
        undefined,
        e.m.DB,
        await carrera(dos.cond.id, dos.cliente.id, 100),
      );
    expect(await saldoPremio(dos.cond.id)).toBe(50);
    const panel = await e.m.llamar(
      'GET',
      '/datos/admin/regalos-divoox/promociones',
      undefined,
      e.admin.token,
    );
    expect(panel.estado).toBe(200);
    const ve = panel.datos.clientesConductor.programas.find(
      (p: { ambito: string }) => p.ambito === 'VE',
    );
    expect(ve).toMatchObject({ gastado: 150, disponible: 0, conductores: 2 });
  });

  it('de fábrica no hay tope por conductor: gana todo lo que le toca mientras haya presupuesto', async () => {
    const { e, carrera, programa, saldoPremio, conductorConCliente } = await mundo();
    expect(CLIENTES_CONDUCTOR_POR_DEFECTO.topeMes).toBeNull();
    expect(CLIENTES_CONDUCTOR_POR_DEFECTO.porcentaje).toBe(50);
    expect((await programa('VE', { presupuesto: 100_000 })).estado).toBe(200);
    const { cond, cliente } = await conductorConCliente();
    // Comisión de 10 USD por viaje: 5 USD cada uno. Cuatro viajes = 20 USD, más que el viejo tope de 15.
    for (let i = 0; i < 4; i++)
      await contarViajeClienteConductor(
        undefined,
        e.m.DB,
        await carrera(cond.id, cliente.id, 1_000, 3_000),
      );
    expect(await saldoPremio(cond.id)).toBe(2_000);
  });

  it('alerta al equipo si casi todo lo ganado sale de viajes cortos que él mismo hace a sus clientes', async () => {
    const { e, carrera, programa, conductorConCliente } = await mundo();
    expect((await programa('VE')).estado).toBe(200);
    const { cond, cliente } = await conductorConCliente();
    const alertas = async () =>
      Number(
        (
          await e.m.DB.prepare(
            "SELECT COUNT(*) AS n FROM alertas_regalo WHERE tipo = 'clientes_conductor_viajes_cortos' AND conductor_id = ?",
          )
            .bind(cond.id)
            .first<{ n: number }>()
        )?.n,
      );
    for (let i = 0; i < 4; i++)
      await contarViajeClienteConductor(
        undefined,
        e.m.DB,
        await carrera(cond.id, cliente.id, 12, 400),
      );
    expect(await alertas()).toBe(0);
    await contarViajeClienteConductor(
      undefined,
      e.m.DB,
      await carrera(cond.id, cliente.id, 12, 400),
    );
    expect(await alertas()).toBe(1);
  });

  it('un solo nivel y sin trampa: el conductor no es su propio cliente; un aparato no trae dos', async () => {
    const { e, registrar, carrera, programa, saldoPremio } = await mundo();
    expect((await programa('VE')).estado).toBe(200);
    const cond = await registrar('repartidor', 'Beto Conductor', { aparato: 'aparato-beto-0001' });
    const codigo = (await e.m.llamar('GET', '/datos/repartidor/clientes', undefined, cond.token))
      .datos.codigo as string;
    // Su otra cuenta, desde su mismo aparato: queda «rechazada» y no da nada.
    const propia = await registrar('cliente', 'Beto Cliente', {
      invitacion: codigo,
      aparato: 'aparato-beto-0001',
    });
    const op = await carrera(cond.id, propia.id, 200);
    expect(await contarViajeClienteConductor(undefined, e.m.DB, op)).toEqual({
      motivo: 'sin_vinculo',
    });
    // Dos clientes desde el mismo aparato: el segundo no cuenta.
    const a = await registrar('cliente', 'Ana Uno', { invitacion: codigo, aparato: 'aparato-x-1' });
    const b = await registrar('cliente', 'Ana Dos', { invitacion: codigo, aparato: 'aparato-x-1' });
    const estados = await e.m.DB.prepare(
      'SELECT cliente_id, estado, motivo FROM clientes_de_conductor WHERE conductor_id = ?',
    )
      .bind(cond.id)
      .all<{ cliente_id: string; estado: string; motivo: string | null }>();
    const de = (id: string) => estados.results.find((r) => r.cliente_id === id);
    expect(de(propia.id)).toMatchObject({ estado: 'rechazado', motivo: 'misma_persona' });
    expect(de(a.id)).toMatchObject({ estado: 'activo' });
    expect(de(b.id)).toMatchObject({ estado: 'rechazado', motivo: 'aparato_repetido' });
    // Un solo nivel: el cliente «a» no tiene código de conductor; un conductor que «a» traiga no
    // tiene nada que ver con Beto (no existe ese camino en el código).
    expect(await saldoPremio(cond.id)).toBe(0);
    const alertas = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM alertas_regalo WHERE tipo = 'clientes_conductor_trampa'",
    ).first<{ n: number }>();
    expect(Number(alertas?.n)).toBeGreaterThan(0);
  });

  it('cliente sin celular confirmado no le da nada al conductor', async () => {
    const { e, carrera, programa, conductorConCliente } = await mundo();
    expect((await programa('VE')).estado).toBe(200);
    const { cond, cliente } = await conductorConCliente();
    await e.m.DB.prepare('UPDATE usuarios SET telefono_verificado_en = NULL WHERE id = ?')
      .bind(cliente.id)
      .run();
    expect(
      await contarViajeClienteConductor(undefined, e.m.DB, await carrera(cond.id, cliente.id)),
    ).toEqual({ motivo: 'sin_celular' });
  });

  it('el panel guarda los números con auditoría y rechaza los que pasan los topes', async () => {
    const { e, programa } = await mundo();
    expect((await programa('VE', { porcentaje: 95 })).estado).toBe(422);
    expect((await programa('VE', { minimo: 2_000, topeMes: 1_500 })).estado).toBe(422);
    expect((await programa('VE', { porcentaje: 30 })).estado).toBe(200);
    // Vacío = sin tope por conductor.
    expect((await programa('VE', { topeMes: null })).estado).toBe(200);
    const audit = await e.m.DB.prepare(
      "SELECT actor_id FROM auditoria_admin WHERE accion = 'programa_clientes_conductor'",
    ).first<{ actor_id: string }>();
    expect(audit?.actor_id).toBe(e.admin.id);
  });
});
