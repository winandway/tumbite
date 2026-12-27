import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { conciliarPuntosEspera } from './esperaPuntos';
import { CLAVE_COBRO_DESDE, relojFlota } from './flotaRegimen';
import { pagarMetas } from './metasBono';
import { PROGRAMAS_POR_DEFECTO, revisarReferidos } from './programaReferidos';
import { REGLA_PROMO } from './promoCarreras';
import { contarFilas } from './presupuestoFilas';
import { DIAS_REVISION_OLVIDADA, saludRegalos } from './regalosDivoox';
import { abrirCaracas, conductorListoVe, escenarioVe, pedirMotoVe } from './pruebas/motoVe';
import { itemsParaHito } from './rewards/sombra';
import {
  PRESUPUESTO_PREMIOS_APROBADOS,
  contarCobroAprobado,
  repararPremiosAprobados,
} from './viajeParaPremios';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026) — todos los países. Un viaje cuyo cobro espera al equipo
 * (o que el equipo rechazó) no cuenta para bonos, referidos, regalos por viajes, promos, puntos ni para
 * lo que gana quien trajo al cliente. Al aprobarlo cuenta una sola vez; mientras espera, no es una alarma.
 */
type E = Awaited<ReturnType<typeof escenarioVe>>;
type Persona = { id: string; token: string };
type Estado = 'pendiente' | 'aprobado' | 'rechazado';

async function ciudad() {
  const e = await escenarioVe();
  expect((await abrirCaracas(e)).estado).toBe(201);
  const db = e.m.DB;
  const uno = async (sql: string, ...v: unknown[]) =>
    Number(
      (
        await db
          .prepare(sql)
          .bind(...v)
          .first<{ n: number }>()
      )?.n ?? 0,
    );
  /** Una carrera terminada escrita a mano; con `revision`, su cobro pasó por el equipo. */
  const carrera = async (conductorId: string, clienteId: string, revision?: Estado) => {
    const op = crypto.randomUUID();
    await db.prepare('PRAGMA foreign_keys = OFF').run();
    await db.batch([
      db
        .prepare(
          "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, zona_id, estado_general) VALUES (?, 'moto', 'viaje_pasajero', ?, ?, ?, 'terminada')",
        )
        .bind(op, clienteId, conductorId, CCS.id),
      db
        .prepare(
          "INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, origen_lat, origen_lng, origen_direccion, destino_lat, destino_lng, destino_direccion, pasajeros, pin_recogida, metodo_pago, total_final_centavos, distancia_m_real, terminado_en) VALUES (?1, 'terminado', 'sistema', 'prueba:' || ?1, 0, 0, 'a', 0, 0, 'b', 1, '0000', 'efectivo', 300, 4000, datetime('now'))",
        )
        .bind(op),
    ]);
    if (revision) await revisar(op, conductorId, clienteId, revision);
    await db.prepare('PRAGMA foreign_keys = ON').run();
    return op;
  };
  const revisar = (op: string, conductorId: string, clienteId: string, estado: Estado) =>
    db
      .prepare(
        "INSERT INTO cobros_viaje_revision (operacion_id, cliente_id, conductor_id, metodo_pago, monto, moneda, estado) VALUES (?, ?, ?, 'efectivo', 300, 'USD', ?)",
      )
      .bind(op, clienteId, conductorId, estado)
      .run();
  const decidir = (op: string, estado: Estado) =>
    db
      .prepare(
        "UPDATE cobros_viaje_revision SET estado = ?, resuelto_en = datetime('now') WHERE operacion_id = ?",
      )
      .bind(estado, op)
      .run();
  return { e, db, uno, carrera, revisar, decidir };
}

let telefonos = 0;
/** Un cliente con su celular confirmado, de la ciudad. */
async function pasajero(e: E, nombre = 'Pasajera Ejemplo') {
  const c = await e.m.cuenta('cliente', nombre);
  const tel = `58414${String(2_000_000 + ++telefonos * 7919).slice(-7)}`;
  await e.m.DB.prepare(
    "UPDATE usuarios SET telefono = ?, telefono_canonico = ?, telefono_verificado_en = datetime('now'), zona_id = ?, es_prueba = 0 WHERE id = ?",
  )
    .bind(`+${tel}`, tel, CCS.id, c.id)
    .run();
  return c;
}

/** Un viaje entero por la API. El pasajero puede avisar que no iba: durante el viaje o ya terminado. */
async function viajeReal(
  e: E,
  c: Awaited<ReturnType<typeof conductorListoVe>>,
  cliente: Persona,
  avisa?: 'durante' | 'despues',
) {
  const v = await pedirMotoVe({ ...e, cliente }, 'efectivo');
  expect((await c.paso(v.id, 'aceptar')).estado).toBe(200);
  expect((await c.paso(v.id, 'llegue')).estado).toBe(200);
  expect((await c.paso(v.id, 'iniciar', { conPasajero: true })).estado).toBe(200);
  const noEstoy = async () => {
    const r = await e.m.llamar(
      'POST',
      `/datos/viajes/${v.id}/no-estoy-en-el-vehiculo`,
      {},
      cliente.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  };
  if (avisa === 'durante') await noEstoy();
  await e.m.DB.batch([
    e.m.DB.prepare(
      `UPDATE viajes SET distancia_m_real = (SELECT distancia_m FROM cotizaciones_viaje q WHERE q.id = viajes.cotizacion_id),
              iniciado_en = datetime('now', '-25 minutes') WHERE operacion_id = ?`,
    ).bind(v.id),
    e.m.DB.prepare(
      `UPDATE repartidores SET lat = (SELECT destino_lat FROM viajes WHERE operacion_id = ?1),
              lng = (SELECT destino_lng FROM viajes WHERE operacion_id = ?1), ubicacion_en = datetime('now')
        WHERE usuario_id = ?2`,
    ).bind(v.id, c.rep.id),
  ]);
  const fin = await c.paso(v.id, 'terminar');
  expect(fin.estado, JSON.stringify(fin.datos)).toBe(200);
  expect(fin.datos.cobroEnRevision).toBe(avisa === 'durante');
  if (avisa === 'despues') await noEstoy();
  await e.m.DB.prepare(
    "UPDATE repartidores SET lat = 10.4806, lng = -66.9036, ubicacion_en = datetime('now') WHERE usuario_id = ?",
  )
    .bind(c.rep.id)
    .run();
  return v.id;
}

const resolver = async (e: E, id: string, aprobar: boolean, esperado = 200) => {
  const r = await e.m.llamar(
    'POST',
    `/datos/admin/regalos-divoox/cobros-viaje/${id}`,
    { aprobar, nota: 'Hablamos con los dos y se revisó' },
    e.admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(esperado);
};

/** El servidor se cae al contar los premios: esas escrituras fallan hasta que se llama lo que devuelve. */
async function seCae(db: D1Database, sentencias: string[]) {
  for (const [i, s] of sentencias.entries())
    await db
      .prepare(
        `CREATE TRIGGER caida_${i} BEFORE ${s} BEGIN SELECT RAISE(ABORT, 'el servidor se cayó'); END;`,
      )
      .run();
  return async () => {
    for (const i of sentencias.keys()) await db.prepare(`DROP TRIGGER caida_${i}`).run();
    // El reloj solo mira lo aprobado hace más de cinco minutos.
    await db
      .prepare("UPDATE cobros_viaje_revision SET resuelto_en = datetime('now', '-10 minutes')")
      .run();
  };
}

/** Una pasada de la red del reloj, con las filas que escribió. */
async function reparar(db: D1Database) {
  const medir = contarFilas(db);
  const mirados = await repararPremiosAprobados(undefined, medir.db);
  return { mirados, escritas: medir.cuenta.escritas };
}

describe('Un cobro en revisión no es una alarma', { timeout: 60_000 }, () => {
  it('el regalo que espera con el cobro no pone «regalos» en rojo a los 7 días; uno olvidado de verdad sí', async () => {
    const { e, db, carrera, decidir } = await ciudad();
    const con = await e.m.cuenta('repartidor', 'Conductor Ejemplo');
    const regalo = (uso: string, op: string) =>
      db
        .prepare(
          `INSERT INTO regalos_en_revision (uso_id, operacion_id, codigo, cliente_id, telefono, aparato, conductor_id, monto, moneda, motivos, datos, detalle, creado_en)
           VALUES (?, ?, 'VIGIA', ?, 't', 'a', ?, 200, 'USD', '[]', '{}', '', datetime('now', ?))`,
        )
        .bind(uso, op, e.cliente.id, con.id, `-${DIAS_REVISION_OLVIDADA + 1} days`)
        .run();
    const op = await carrera(con.id, e.cliente.id, 'pendiente');
    await db.prepare('PRAGMA foreign_keys = OFF').run();
    await regalo('uso-con-cobro', op);
    expect(await saludRegalos(db)).toBe('ok');
    // Otro regalo olvidado de verdad no queda tapado.
    await regalo('uso-suelto', await carrera(con.id, e.cliente.id));
    expect(await saludRegalos(db)).toBe('error');
    await db.prepare("DELETE FROM regalos_en_revision WHERE uso_id = 'uso-suelto'").run();
    // Y el del cobro ya resuelto que se quedó sin cerrar, tampoco.
    await decidir(op, 'aprobado');
    expect(await saludRegalos(db)).toBe('error');
  });
});

describe('Los bonos por meta', { timeout: 60_000 }, () => {
  it('no cuentan un cobro pendiente ni uno rechazado; al aprobarlo, la vuelta siguiente paga', async () => {
    const { e, db, uno, carrera, decidir } = await ciudad();
    const con = await e.m.cuenta('repartidor', 'Conductor Ejemplo');
    await db
      .prepare(
        `INSERT INTO metas_bono (id, nombre, zona_id, servicios_json, objetivo, bono, moneda, presupuesto, inicio, fin, creado_por)
         VALUES ('meta', 'Dos viajes', ?, '["moto"]', 2, 300, 'USD', 900, datetime('now', '-1 day'), datetime('now', '+1 day'), ?)`,
      )
      .bind(CCS.id, e.admin.id)
      .run();
    await carrera(con.id, e.cliente.id);
    await carrera(con.id, e.cliente.id, 'rechazado');
    const op = await carrera(con.id, e.cliente.id, 'pendiente');
    expect(await pagarMetas(undefined, db)).toBe(0);
    await decidir(op, 'aprobado');
    expect(await pagarMetas(undefined, db)).toBe(1);
    expect(await pagarMetas(undefined, db)).toBe(0);
    expect(
      await uno("SELECT COALESCE(SUM(monto), 0) AS n FROM libro WHERE concepto = 'bono_meta'"),
    ).toBe(300);
  });

  /** Una meta de un viaje que cerró hace tres días, con el viaje adentro y su cobro en revisión. */
  const metaCerrada = async () => {
    const p = await ciudad();
    const con = await conductorListoVe(p.e, 1000);
    const id = await viajeReal(p.e, con, await pasajero(p.e), 'durante');
    await p.db
      .prepare("UPDATE operaciones SET actualizado_en = datetime('now', '-4 days') WHERE id = ?")
      .bind(id)
      .run();
    await p.db
      .prepare(
        `INSERT INTO metas_bono (id, nombre, zona_id, servicios_json, objetivo, bono, moneda, presupuesto, inicio, fin, creado_por)
         VALUES ('cerrada', 'Un viaje', ?, '["moto"]', 1, 300, 'USD', 300, datetime('now', '-5 days'), datetime('now', '-3 days'), ?)`,
      )
      .bind(CCS.id, p.e.admin.id)
      .run();
    const bono = () =>
      p.uno(
        "SELECT COALESCE(SUM(monto), 0) AS n FROM libro WHERE cuenta_id = ? AND concepto = 'bono_meta'",
        con.rep.id,
      );
    const avisos = () =>
      p.uno(
        "SELECT COUNT(*) AS n FROM alertas_regalo WHERE tipo = 'bono_meta_sin_presupuesto' AND conductor_id = ?",
        con.rep.id,
      );
    const otraVez = () =>
      contarCobroAprobado(undefined, p.db, { operacionId: id, conductorId: con.rep.id });
    return { ...p, con, id, bono, avisos, otraVez };
  };

  it('aprobado tres días después del cierre: paga el bono de esa meta, una sola vez', async () => {
    const p = await metaCerrada();
    expect(await pagarMetas(undefined, p.db)).toBe(0);
    expect(await p.bono()).toBe(0);
    await resolver(p.e, p.id, true);
    expect(await p.bono()).toBe(300);
    await resolver(p.e, p.id, true, 409);
    await p.otraVez();
    expect(await p.bono()).toBe(300);
    expect(await p.avisos()).toBe(0);
  });

  it('rechazado: la meta cerrada no paga ni avisa', async () => {
    const p = await metaCerrada();
    await resolver(p.e, p.id, false);
    await p.otraVez();
    expect(await p.bono()).toBe(0);
    expect(await p.avisos()).toBe(0);
  });

  it.each(['presupuesto', 'cupo'])(
    'aprobado tarde y sin %s: no paga de más y el equipo lo ve, una vez',
    async (falta) => {
      const p = await metaCerrada();
      if (falta === 'cupo')
        await p.db.prepare('UPDATE metas_bono SET presupuesto = 9000, tope_ganadores = 1').run();
      const otro = await p.e.m.cuenta('repartidor', 'Otro Conductor');
      await p.db
        .prepare(
          "INSERT INTO metas_bono_premios (meta_id, conductor_id, monto) VALUES ('cerrada', ?, 300)",
        )
        .bind(otro.id)
        .run();
      await resolver(p.e, p.id, true);
      expect(await p.bono()).toBe(0);
      expect(await p.avisos()).toBe(1);
      const r = await p.e.m.llamar(
        'GET',
        '/datos/admin/regalos-divoox',
        undefined,
        p.e.admin.token,
      );
      expect(JSON.stringify(r.datos)).toContain('Cumplió la meta «Un viaje»');
      // La red del reloj lo vuelve a mirar: ni otro aviso ni una escritura.
      await p.db
        .prepare("UPDATE cobros_viaje_revision SET resuelto_en = datetime('now', '-10 minutes')")
        .run();
      expect(await reparar(p.db)).toEqual({ mirados: 1, escritas: 0 });
      expect(await p.avisos()).toBe(1);
    },
  );

  it('el servidor se cae al aprobar: el reloj paga el bono después, una vez', async () => {
    const p = await metaCerrada();
    const vuelve = await seCae(p.db, ['INSERT ON metas_bono_premios']);
    await resolver(p.e, p.id, true);
    expect(await p.bono()).toBe(0);
    await vuelve();
    expect((await reparar(p.db)).mirados).toBe(1);
    expect(await p.bono()).toBe(300);
    expect(await reparar(p.db)).toEqual({ mirados: 0, escritas: 0 });
    expect(await p.bono()).toBe(300);
  });
});

describe('Los premios por referidos', { timeout: 60_000 }, () => {
  const encender = async (e: E, tipo: 'conductor' | 'cliente', reglas: Record<string, unknown>) => {
    const base = new Map(Object.entries(PROGRAMAS_POR_DEFECTO)).get(`${tipo}:VE`)!;
    const r = await e.m.llamar(
      'PUT',
      `/datos/admin/referidos-programas/${tipo}/VE`,
      { activo: true, presupuesto: 10_000, reglas: { ...base.reglas, ...reglas } },
      e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  };

  it('conductor invitado: el viaje en revisión no da el premio, y aprobado sí aunque el plazo ya pasó', async () => {
    const { e, db, uno, carrera, decidir } = await ciudad();
    await encender(e, 'conductor', { premio: 5, carreras: 2, dias: 30 });
    const invitador = await e.m.cuenta('repartidor', 'Quien Invita');
    const invitado = await e.m.cuenta('repartidor', 'Conductor Invitado');
    await db
      .prepare(
        "INSERT INTO referidos_conductor (invitado_id, invitador_id, zona_id, creado_en) VALUES (?, ?, ?, datetime('now', '-31 days'))",
      )
      .bind(invitado.id, invitador.id, CCS.id)
      .run();
    const dentroDelPlazo = (op: string) =>
      db
        .prepare("UPDATE operaciones SET actualizado_en = datetime('now', '-2 days') WHERE id = ?")
        .bind(op)
        .run();
    await dentroDelPlazo(await carrera(invitado.id, e.cliente.id));
    const otro = await pasajero(e);
    const op = await carrera(invitado.id, otro.id, 'pendiente');
    await dentroDelPlazo(op);
    expect(await revisarReferidos(db, invitado.id)).toBe(0);
    const estado = async () =>
      (
        await db
          .prepare('SELECT estado FROM referidos_conductor WHERE invitado_id = ?')
          .bind(invitado.id)
          .first<{ estado: string }>()
      )?.estado;
    // El plazo ya pasó, pero falta la decisión del equipo: no se cierra todavía.
    expect(await estado()).toBe('pendiente');
    await decidir(op, 'aprobado');
    expect(await revisarReferidos(db, invitado.id)).toBe(1);
    expect(await estado()).toBe('premiado');
    expect(await uno('SELECT COUNT(*) AS n FROM premios_referido')).toBe(1);
  });

  it('conductor invitado: con el viaje rechazado y el plazo pasado, se cierra sin premio', async () => {
    const { e, db, uno, carrera } = await ciudad();
    await encender(e, 'conductor', { premio: 5, carreras: 1, dias: 30 });
    const invitador = await e.m.cuenta('repartidor', 'Quien Invita');
    const invitado = await e.m.cuenta('repartidor', 'Conductor Invitado');
    await db
      .prepare(
        "INSERT INTO referidos_conductor (invitado_id, invitador_id, zona_id, creado_en) VALUES (?, ?, ?, datetime('now', '-31 days'))",
      )
      .bind(invitado.id, invitador.id, CCS.id)
      .run();
    const op = await carrera(invitado.id, e.cliente.id, 'rechazado');
    await db
      .prepare("UPDATE operaciones SET actualizado_en = datetime('now', '-2 days') WHERE id = ?")
      .bind(op)
      .run();
    expect(await revisarReferidos(db, invitado.id)).toBe(0);
    expect(
      await uno("SELECT COUNT(*) AS n FROM referidos_conductor WHERE estado = 'vencido'"),
    ).toBe(1);
  });

  it('cliente invitado: ni el viaje ni su gasto cuentan mientras espera; aprobado, sí', async () => {
    const { e, db, carrera, decidir } = await ciudad();
    await encender(e, 'cliente', { operaciones: 2, gastoMinimo: 600 });
    const invitador = await pasajero(e, 'Quien Invita');
    const invitado = await pasajero(e, 'Amiga Invitada');
    const con = await e.m.cuenta('repartidor', 'Conductor Ejemplo');
    await db
      .prepare("INSERT INTO referidos (id, invitado_id, invitador_id) VALUES ('ref', ?, ?)")
      .bind(invitado.id, invitador.id)
      .run();
    await carrera(con.id, invitado.id);
    await carrera(con.id, invitado.id, 'rechazado');
    const op = await carrera(con.id, invitado.id, 'pendiente');
    expect(await revisarReferidos(db, invitado.id)).toBe(0);
    await decidir(op, 'aprobado');
    expect(await revisarReferidos(db, invitado.id)).toBe(1);
  });
});

describe('Lo que se cuenta al terminar el viaje', { timeout: 60_000 }, () => {
  /** El regalo cada 1 viaje, la promo de 1 carrera y el programa de clientes, los tres encendidos. */
  const conProgramas = async () => {
    const p = await ciudad();
    const { e, db } = p;
    const regla = await e.m.llamar(
      'PUT',
      '/datos/admin/saldo-regalos/reglas',
      {
        motivo: 'Prueba firmada por el dueño',
        zonaId: CCS.id,
        vigenciaDias: 30,
        tipo: 'fidelidad',
        monto: 100,
        encendida: true,
        presupuesto: 5000,
        cadaViajes: 1,
        topePersonaMes: 5,
      },
      e.admin.token,
    );
    expect(regla.estado, JSON.stringify(regla.datos)).toBe(200);
    await db
      .prepare("INSERT INTO config (clave, valor) VALUES ('promo_carreras', ?)")
      .bind(
        JSON.stringify({
          activa: true,
          desde: '2020-01-01 00:00:00',
          hasta: '2999-01-01 00:00:00',
          carreras: 1,
          monto: 500,
          tope: 10,
          pais: 'VE',
          vigenciaDias: 30,
        }),
      )
      .run();
    const con = await conductorListoVe(e, 1000);
    const cliente = await pasajero(e);
    const referente = await e.m.cuenta('repartidor', 'Quien Trajo');
    const prog = await e.m.llamar(
      'PUT',
      '/datos/admin/clientes-conductor/VE',
      { activo: true, porcentaje: 50, meses: 6, topeMes: null, minimo: 1, presupuesto: 10_000 },
      e.admin.token,
    );
    expect(prog.estado, JSON.stringify(prog.datos)).toBe(200);
    await db
      .prepare(
        'INSERT INTO clientes_de_conductor (cliente_id, conductor_id, zona_id) VALUES (?, ?, ?)',
      )
      .bind(cliente.id, referente.id, CCS.id)
      .run();
    const cuentas = async () => ({
      fidelidad: await p.uno(
        "SELECT COUNT(*) AS n FROM saldo_fidelidad_viajes WHERE regla_id <> ? AND operacion_id NOT LIKE 'promo:%'",
        REGLA_PROMO,
      ),
      promo: await p.uno(
        'SELECT COUNT(*) AS n FROM saldo_fidelidad_viajes WHERE regla_id = ?',
        REGLA_PROMO,
      ),
      regalos: await p.uno(
        "SELECT COUNT(*) AS n FROM saldo_cliente_lotes WHERE cliente_id = ? AND origen = 'fidelidad'",
        cliente.id,
      ),
      ganancias: await p.uno('SELECT COUNT(*) AS n FROM ganancias_clientes_conductor'),
      falsasAlarmas: await p.uno(
        "SELECT COUNT(*) AS n FROM alertas_regalo WHERE tipo = 'saldo_fidelidad_sin_presupuesto'",
      ),
    });
    const acreditado = () =>
      p.uno(
        "SELECT COALESCE(SUM(monto), 0) AS n FROM libro WHERE cuenta_id = ? AND concepto = 'premio_clientes_conductor'",
        referente.id,
      );
    return { ...p, con, cliente, referente, cuentas, acreditado };
  };
  const NADA = { fidelidad: 0, promo: 0, regalos: 0, ganancias: 0, falsasAlarmas: 0 };
  const TODO = { fidelidad: 1, promo: 1, regalos: 2, ganancias: 1, falsasAlarmas: 0 };

  it('en revisión no cuenta nada; al aprobar cuenta todo, una sola vez', async () => {
    const p = await conProgramas();
    const id = await viajeReal(p.e, p.con, p.cliente, 'durante');
    expect(await p.cuentas()).toEqual(NADA);
    await resolver(p.e, id, true);
    expect(await p.cuentas()).toEqual(TODO);
    const ganado = await p.acreditado();
    expect(ganado).toBeGreaterThan(0);
    await resolver(p.e, id, true, 409);
    expect(await p.cuentas()).toEqual(TODO);
    expect(await p.acreditado()).toBe(ganado);
  });

  it('el servidor se cae justo después de aprobar: el reloj cuenta lo que faltó, una sola vez', async () => {
    const p = await conProgramas();
    const id = await viajeReal(p.e, p.con, p.cliente, 'durante');
    const vuelve = await seCae(p.db, [
      'INSERT ON saldo_fidelidad_viajes',
      'INSERT ON ganancias_clientes_conductor',
    ]);
    await resolver(p.e, id, true);
    expect(await p.cuentas()).toEqual(NADA);
    await vuelve();
    const pasada = await reparar(p.db);
    expect(pasada.mirados).toBe(1);
    expect(pasada.escritas).toBeLessThanOrEqual(PRESUPUESTO_PREMIOS_APROBADOS);
    expect(await p.cuentas()).toEqual(TODO);
    const ganado = await p.acreditado();
    expect(ganado).toBeGreaterThan(0);
    expect(await reparar(p.db)).toEqual({ mirados: 0, escritas: 0 });
    expect(await p.cuentas()).toEqual(TODO);
    expect(await p.acreditado()).toBe(ganado);
  });

  // Con los otros premios ya contados, solo la condición de ese premio puede traer el viaje a la lista.
  it.each([
    [
      'el regalo por viajes',
      "INSERT ON saldo_fidelidad_viajes WHEN NEW.operacion_id NOT LIKE 'promo:%'",
      { fidelidad: 0, regalos: 1 },
    ],
    [
      'la promo de carreras',
      "INSERT ON saldo_fidelidad_viajes WHEN NEW.operacion_id LIKE 'promo:%'",
      { promo: 0, regalos: 1 },
    ],
    [
      'la ganancia de quien trajo al cliente',
      'INSERT ON ganancias_clientes_conductor',
      { ganancias: 0 },
    ],
  ])('si solo faltó %s, el reloj lo encuentra y lo cuenta', async (_cual, sentencia, falta) => {
    const p = await conProgramas();
    const id = await viajeReal(p.e, p.con, p.cliente, 'durante');
    const vuelve = await seCae(p.db, [sentencia]);
    await resolver(p.e, id, true);
    expect(await p.cuentas()).toEqual({ ...TODO, ...falta });
    await vuelve();
    expect((await reparar(p.db)).mirados).toBe(1);
    expect(await p.cuentas()).toEqual(TODO);
    expect(await reparar(p.db)).toEqual({ mirados: 0, escritas: 0 });
  });

  it('la red del reloj repara lo aprobado en el último día; más viejo, no lo toca', async () => {
    const p = await conProgramas();
    const id = await viajeReal(p.e, p.con, p.cliente, 'durante');
    const vuelve = await seCae(p.db, ['INSERT ON ganancias_clientes_conductor']);
    await resolver(p.e, id, true);
    await vuelve();
    const aprobadoHace = (horas: number) =>
      p.db
        .prepare("UPDATE cobros_viaje_revision SET resuelto_en = datetime('now', ?)")
        .bind(`-${horas} hours`)
        .run();
    await aprobadoHace(25);
    expect(await reparar(p.db)).toEqual({ mirados: 0, escritas: 0 });
    expect(await p.cuentas()).toMatchObject({ ganancias: 0 });
    await aprobadoHace(23);
    expect((await reparar(p.db)).mirados).toBe(1);
    expect(await p.cuentas()).toEqual(TODO);
  });

  it('la red del reloj: declarada con su presupuesto; ni toca ni escribe por un pendiente o un rechazado', async () => {
    const { TAREAS_RELOJ } = await import('./rutas/operacion');
    expect(TAREAS_RELOJ.find((t) => t.nombre === 'premios_cobro_aprobado')).toMatchObject({
      cada: 'hora',
      escriturasEsperadas: PRESUPUESTO_PREMIOS_APROBADOS,
    });
    const p = await conProgramas();
    const id = await viajeReal(p.e, p.con, p.cliente, 'durante');
    expect(await reparar(p.db)).toEqual({ mirados: 0, escritas: 0 });
    await resolver(p.e, id, false);
    await p.db
      .prepare("UPDATE cobros_viaje_revision SET resuelto_en = datetime('now', '-10 minutes')")
      .run();
    expect(await reparar(p.db)).toEqual({ mirados: 0, escritas: 0 });
    expect(await p.cuentas()).toEqual(NADA);
  });

  it('rechazado no cuenta nada', async () => {
    const p = await conProgramas();
    const id = await viajeReal(p.e, p.con, p.cliente, 'durante');
    await resolver(p.e, id, false);
    expect(await p.cuentas()).toEqual(NADA);
    expect(await p.acreditado()).toBe(0);
  });

  it('el aviso llega con el viaje ya contado y se rechaza: la ganancia se compensa con la siguiente', async () => {
    const p = await conProgramas();
    const id = await viajeReal(p.e, p.con, p.cliente, 'despues');
    const ganado = await p.acreditado();
    expect(ganado).toBeGreaterThan(0);
    await resolver(p.e, id, false);
    // Lo que ya dio un regalo queda contado (no se le quita al cliente); lo demás sale de la cuenta.
    expect(await p.cuentas()).toMatchObject({ promo: 0, ganancias: 0, falsasAlarmas: 0 });
    // El siguiente viaje bueno le toca al mismo conductor: no se le paga otra vez lo del rechazado.
    await viajeReal(p.e, p.con, p.cliente);
    expect(await p.acreditado()).toBe(ganado);
    expect(await p.cuentas()).toMatchObject({ ganancias: 1, falsasAlarmas: 0 });
  });
});

describe('La carrera invitada del Conductor Fundador', { timeout: 60_000 }, () => {
  const conFundador = async () => {
    const p = await ciudad();
    const r = await p.e.m.llamar(
      'PUT',
      `/datos/admin/fundador/zonas/${CCS.id}`,
      {
        activa: true,
        topeConductores: 100,
        carrerasMax: 20,
        topeDiario: 6,
        montoMax: 200,
        motivo: 'Lanzamiento de la ciudad',
      },
      p.e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const con = await conductorListoVe(p.e, 1000);
    expect(
      (await con.yo('POST', '/datos/conductor/fundador/apuntarme', { acepto: true })).estado,
    ).toBe(200);
    const cliente = await pasajero(p.e);
    const puntos = async () =>
      (await con.yo('GET', '/datos/conductor/fundador')).datos.fundador as {
        puntos: number;
        carreras: number;
      };
    const invitacion = async () =>
      (await p.e.m.llamar('GET', '/datos/cliente/primera-carrera', undefined, cliente.token)).datos
        .primeraCarrera as { estado: string } | null;
    return { ...p, con, cliente, puntos, invitacion };
  };

  it.each(['durante', 'despues'] as const)(
    'rechazado (aviso %s el viaje): la invitación vuelve al cliente y se puede usar otra vez',
    async (cuando) => {
      const p = await conFundador();
      const id = await viajeReal(p.e, p.con, p.cliente, cuando);
      expect(await p.invitacion()).toBeNull();
      await resolver(p.e, id, false);
      expect(await p.puntos()).toMatchObject({ puntos: 0, carreras: 0 });
      expect(await p.invitacion()).toMatchObject({ estado: 'viva' });
      const otra = await pedirMotoVe({ ...p.e, cliente: p.cliente }, 'efectivo');
      expect(otra.cotizacion.regalo?.codigo).toBe('DIVOOX-PRIMERA');
    },
  );

  it('aprobado: queda usada y el conductor recibe sus puntos, una vez', async () => {
    const p = await conFundador();
    const id = await viajeReal(p.e, p.con, p.cliente, 'durante');
    expect(await p.puntos()).toMatchObject({ puntos: 0, carreras: 0 });
    await resolver(p.e, id, true);
    expect(await p.puntos()).toMatchObject({ puntos: 100, carreras: 1 });
    await resolver(p.e, id, true, 409);
    expect(await p.puntos()).toMatchObject({ puntos: 100, carreras: 1 });
    expect(await p.invitacion()).toBeNull();
    expect(
      await p.uno("SELECT COUNT(*) AS n FROM fundador_viajes WHERE estado = 'terminado'"),
    ).toBe(1);
  });

  it('el servidor se cae al aprobar: el reloj le da sus puntos después, una vez', async () => {
    const p = await conFundador();
    const id = await viajeReal(p.e, p.con, p.cliente, 'durante');
    const vuelve = await seCae(p.db, ['UPDATE OF sin_puntos ON fundador_viajes']);
    await resolver(p.e, id, true);
    expect(await p.puntos()).toMatchObject({ puntos: 0, carreras: 0 });
    await vuelve();
    expect((await reparar(p.db)).mirados).toBe(1);
    expect(await p.puntos()).toMatchObject({ puntos: 100, carreras: 1 });
    expect(await reparar(p.db)).toEqual({ mirados: 0, escritas: 0 });
    expect(await p.puntos()).toMatchObject({ puntos: 100, carreras: 1 });
  });
});

describe('Puntos, hitos y corte de la flota', { timeout: 60_000 }, () => {
  it('los puntos por esperar no se ganan con un viaje en revisión; aprobado, sí', async () => {
    const { e, db, uno, decidir, revisar } = await ciudad();
    const con = await conductorListoVe(e, 1000);
    const q = await e.m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      {
        servicio: 'moto',
        origen: { lat: 10.4806, lng: -66.9036, direccion: 'Plaza Venezuela' },
        destino: { lat: 10.4806, lng: -66.8406, direccion: 'Destino' },
        tarifaServicio: true,
        puntosEspera: true,
      },
      e.cliente.token,
    );
    const v = await e.m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: q.datos.cotizacion.id, metodoPago: 'efectivo' },
      e.cliente.token,
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(201);
    const id = v.datos.viaje.id as string;
    await db
      .prepare("UPDATE operaciones SET creado_en = datetime('now', '-6 minutes') WHERE id = ?")
      .bind(id)
      .run();
    expect((await con.paso(id, 'aceptar')).estado).toBe(200);
    expect((await con.paso(id, 'llegue')).estado).toBe(200);
    expect((await con.paso(id, 'iniciar', { conPasajero: true })).estado).toBe(200);
    await revisar(id, con.rep.id, e.cliente.id, 'pendiente');
    expect((await con.paso(id, 'terminar')).estado).toBe(200);
    const ganados = () =>
      uno(
        "SELECT COUNT(*) AS n FROM espera_puntos WHERE tipo = 'ganados' AND operacion_id = ?",
        id,
      );
    await conciliarPuntosEspera(db, e.cliente.id);
    expect(await ganados()).toBe(0);
    await decidir(id, 'aprobado');
    await conciliarPuntosEspera(db, e.cliente.id);
    await conciliarPuntosEspera(db, e.cliente.id);
    expect(await ganados()).toBe(1);
  });

  it('los hitos de Rewards no cuentan un viaje en revisión ni rechazado', async () => {
    const { e, db, carrera } = await ciudad();
    const con = await e.m.cuenta('repartidor', 'Conductor Ejemplo');
    await carrera(con.id, e.cliente.id);
    await carrera(con.id, e.cliente.id, 'aprobado');
    await carrera(con.id, e.cliente.id, 'pendiente');
    await carrera(con.id, e.cliente.id, 'rechazado');
    const pagados = (await itemsParaHito(db, con.id)).filter(
      (i) => i.servicio === 'express' && i.pagado,
    );
    expect(pagados).toHaveLength(2);
  });

  it('el corte del jueves no cobra la comisión de un viaje en revisión; entra en la semana en que se aprueba', async () => {
    const { e, db, carrera } = await ciudad();
    const con = await e.m.cuenta('repartidor', 'Conductor Ejemplo');
    const s = await e.m.llamar(
      'POST',
      '/datos/admin/socios-flota',
      { nombre: 'Socio Ejemplo', zonaId: CCS.id },
      e.admin.token,
    );
    expect(s.estado, JSON.stringify(s.datos)).toBe(201);
    await db.batch([
      db
        .prepare(
          `INSERT INTO repartidores (usuario_id, zona_id) VALUES (?1, ?2)
           ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
        )
        .bind(con.id, CCS.id),
      db
        .prepare("UPDATE config SET valor = '2020-01-01 04:00:00' WHERE clave = ?")
        .bind(CLAVE_COBRO_DESDE),
    ]);
    expect(
      (
        await e.m.llamar(
          'POST',
          `/datos/admin/socios-flota/${s.datos.socio.id}/conductores`,
          { usuarioId: con.id },
          e.admin.token,
        )
      ).estado,
    ).toBe(201);
    await db
      .prepare("UPDATE flota_socio SET creado_en = '2026-12-01 00:00:00' WHERE usuario_id = ?")
      .bind(con.id)
      .run();
    expect(
      (
        await e.m.llamar(
          'PUT',
          '/datos/admin/flota-cobro-semanal',
          { encendido: true },
          e.admin.token,
        )
      ).estado,
    ).toBe(200);
    const comision = async (op: string, monto: number) =>
      db
        .prepare(
          `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, creado_en)
           VALUES (?, ?, 'prepago', 'VE', 'USD', ?, 'reserva_viaje:moto', ?, '2026-12-15 12:00:00')`,
        )
        .bind(crypto.randomUUID(), con.id, -monto, `reserva_viaje:${op}:${con.id}:prepago`)
        .run();
    await comision(await carrera(con.id, e.cliente.id), 100);
    const espera = await carrera(con.id, e.cliente.id, 'pendiente');
    await comision(espera, 40);
    const rechazado = await carrera(con.id, e.cliente.id, 'rechazado');
    await comision(rechazado, 25);
    const cortes = async () =>
      (
        await db
          .prepare(
            "SELECT semana, comision FROM flota_cortes WHERE conductor_id = ? AND tipo = 'corte' ORDER BY semana",
          )
          .bind(con.id)
          .all<{ semana: string; comision: number }>()
      ).results;
    await relojFlota(null, db, new Date('2026-12-18T05:00:00Z'));
    expect(await cortes()).toEqual([{ semana: '2026-12-11', comision: 100 }]);
    await db
      .prepare(
        "UPDATE cobros_viaje_revision SET estado = 'aprobado', resuelto_en = '2026-12-19 12:00:00' WHERE operacion_id = ?",
      )
      .bind(espera)
      .run();
    await relojFlota(null, db, new Date('2026-12-25T05:00:00Z'));
    expect(await cortes()).toEqual([
      { semana: '2026-12-11', comision: 100 },
      { semana: '2026-12-18', comision: 40 },
    ]);
  });
});
