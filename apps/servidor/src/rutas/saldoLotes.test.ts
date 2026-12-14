import { describe, expect, it } from 'vitest';
import { CIUDAD_EL_VIGIA as EVG } from '@tumbite/compartido';
import { conductorListoEn, escenarioVe } from '../pruebas/motoVe';
import { sha256 } from '../cripto';
import {
  apartarSaldoViaje,
  cerrarSaldoAlBorrar,
  cerrarSaldoDeViaje,
  liberarSaldoViaje,
  saldoDeCliente,
  resolverRevisionSaldo,
  resumenSaldoClientes,
  saldoLibroCliente,
  saludSaldoClientes,
} from '../saldoCliente';
import {
  PRORROGA_DIAS,
  avisarVencimientos,
  CLAVE_MIGRACION_LOTES,
  migrarSaldosALotes,
  planDeConsumo,
  reintentarMigracionLotes,
  vencerLotes,
} from '../saldoLotes';
import {
  SQL_CANDIDATOS_PRUEBA,
  acreditarBienvenida,
  alConfirmarCelular,
  bienvenidasPendientesConCiudad,
  continuarCargasMasivas,
  contarViajeFidelidad,
  crearCargaMasiva,
  procesarTandaMasiva,
} from '../saldoRegalos';
import { sembrarTabuladorVigia } from '../semillaTabuladorVigia';
import { TABULADOR_EL_VIGIA } from '../tabuladorElVigia';
import { CUENTA_TUMBITE } from '../internacional/libro';
import type { Env } from '../env';

/**
 * C-SALDO-LOTES, C-SALDO-BIENVENIDA, C-SALDO-MASIVO y C-SALDO-FIDELIDAD (26 nov 2026) — todos los
 * países; las pruebas corren en El Vigía (Venezuela), donde el saldo está encendido. El saldo por lotes
 * (origen y vencimiento), el orden de uso, el libro de Divoox con regalo y prepago aparte, el
 * vencimiento con su aviso, y los regalos automáticos sin cargar a mano.
 */
const CENTRO = { lat: EVG.lat, lng: EVG.lng, direccion: 'Plaza Bolívar de El Vigía' };
const destino = (nombre: string) => {
  const d = TABULADOR_EL_VIGIA.find((x) => x.nombre === nombre);
  if (!d) throw new Error(nombre);
  return { lat: d.lat, lng: d.lng, direccion: nombre };
};

async function preparar() {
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
  expect(
    (await e.m.llamar('PUT', '/datos/admin/tasas-referencia/VE', { tasa: 236.4567 }, e.admin.token))
      .estado,
  ).toBe(200);
  // El día entero de día (la prueba no depende de la hora en que corre).
  await e.m.DB.prepare(
    "UPDATE tarifas_viaje SET noche_desde_h = 3, noche_hasta_h = 3 WHERE zona_id = ? AND servicio_id = 'moto'",
  )
    .bind(EVG.id)
    .run();
  const db = e.m.DB;
  const admin = (metodo: string, ruta: string, cuerpo?: unknown) =>
    e.m.llamar(metodo, ruta, cuerpo, e.admin.token);
  const cargar = async (clienteId: string, monto: number, extra: Record<string, unknown> = {}) => {
    const c = await admin('POST', `/datos/admin/saldo-clientes/${clienteId}/cargas`, {
      monto,
      motivo: 'carrera_regalo',
      idempotencia: `carga-${Math.random().toString(36).slice(2, 12)}`,
      ...extra,
    });
    expect(c.estado, JSON.stringify(c.datos)).toBe(201);
    return c.datos as { id: string };
  };
  const lotes = async (clienteId: string) =>
    (
      await db
        .prepare(
          'SELECT id, tipo, origen, regla_id, monto_inicial, restante, vencido, vence_en, prorrogado_en FROM saldo_cliente_lotes WHERE cliente_id = ? AND monto_inicial > 0 ORDER BY creado_en, rowid',
        )
        .bind(clienteId)
        .all<{
          id: string;
          tipo: string;
          origen: string;
          regla_id: string | null;
          monto_inicial: number;
          restante: number;
          vencido: number;
          vence_en: string | null;
          prorrogado_en: string | null;
        }>()
    ).results;
  const cuadra = async (clienteId: string) => {
    const lt = await db
      .prepare(
        'SELECT COALESCE(SUM(restante), 0) AS s FROM saldo_cliente_lotes WHERE cliente_id = ?',
      )
      .bind(clienteId)
      .first<{ s: number }>();
    expect(Number(lt?.s)).toBe(await saldoLibroCliente(db, clienteId));
    expect(await saludSaldoClientes(db)).toBe('ok');
  };
  /** Un cliente nuevo (cuenta real por la API), con su celular escrito y, si se da, su ciudad. */
  let n = 0;
  const cliente = async (p: { zona?: string | null; telefono?: string } = {}) => {
    const c = await e.m.cuenta(
      'cliente',
      `Cliente ${[...String(++n)].map((d) => 'ABCDEFGHIJ'[Number(d)]).join('')}x`,
    );
    const tel = p.telefono ?? `58414${String(1_000_000 + n * 7919).slice(-7)}`;
    await db
      .prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ?, zona_id = ? WHERE id = ?')
      .bind(`+${tel}`, tel, p.zona ?? null, c.id)
      .run();
    return c;
  };
  /** Confirma el celular como lo hace la app: el código del SMS y la huella del aparato. */
  const confirmar = async (c: { id: string; token: string }, aparato: string, esperado = 200) => {
    await db
      .prepare(
        "INSERT OR REPLACE INTO codigos_telefono (usuario_id, telefono, codigo_hash) VALUES (?, 'x', ?)",
      )
      .bind(c.id, await sha256(`${c.id}:123456`))
      .run();
    const r = await e.m.llamar(
      'POST',
      '/datos/cuentas/telefono/verificar',
      { codigo: '123456' },
      c.token,
      { 'x-aparato': aparato },
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(esperado);
  };
  const regla = async (d: Record<string, unknown>) => {
    const r = await admin('PUT', '/datos/admin/saldo-regalos/reglas', {
      motivo: 'Prueba firmada por el dueño',
      zonaId: EVG.id,
      vigenciaDias: 30,
      ...d,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    return r.datos.regla as { id: string; gastado: number; disponible: number };
  };
  const env = { DB: db, ...e.m.extra } as unknown as Env;
  return { e, db, env, admin, cargar, lotes, cuadra, cliente, confirmar, regla };
}
type P = Awaited<ReturnType<typeof preparar>>;

/** Un conductor de El Vigía listo (para cobrar un uso del saldo). */
const conductor = (p: P) =>
  conductorListoEn(p.e, { zonaId: EVG.id, origen: CENTRO, saldo: 1000, nombre: 'Conductor Vigía' });

const libroDe = async (p: P, op: string) =>
  (
    await p.db
      .prepare(
        "SELECT bolsillo, concepto, monto FROM libro WHERE referencia IN ('saldo-divoox:' || ?1 || ':divoox', 'saldo-divoox:' || ?1 || ':prepago') ORDER BY bolsillo",
      )
      .bind(op)
      .all<{ bolsillo: string; concepto: string; monto: number }>()
  ).results;

describe('C-SALDO-LOTES: el orden de uso', () => {
  it('el plan gasta primero el regalo que vence antes, después el regalo sin fecha y al final el prepago', () => {
    const l = (
      id: string,
      tipo: 'regalo' | 'prepago',
      restante: number,
      venceEn: string | null,
    ) => ({
      id,
      tipo,
      origen: 'masiva' as const,
      restante,
      venceEn,
      creadoEn: '2026-11-01 00:00:00',
    });
    const lotes = [
      l('prepago', 'prepago', 300, null),
      l('sin-fecha', 'regalo', 100, null),
      l('vence-tarde', 'regalo', 100, '2026-12-20 00:00:00'),
      l('vence-pronto', 'regalo', 100, '2026-12-01 00:00:00'),
    ];
    expect(planDeConsumo(lotes, 450)).toEqual([
      { loteId: 'vence-pronto', monto: 100 },
      { loteId: 'vence-tarde', monto: 100 },
      { loteId: 'sin-fecha', monto: 100 },
      { loteId: 'prepago', monto: 150 },
    ]);
    expect(planDeConsumo(lotes, 601)).toBeNull();
  });

  it('en la base: aparta por lotes, devuelve a los mismos lotes y el sobrante vuelve primero al prepago', async () => {
    const p = await preparar();
    const c = await p.cliente();
    await p.cargar(c.id, 300, { motivo: 'prepago', comprobante: 'REF-LOTES-1' });
    await p.cargar(c.id, 100); // regalo sin fecha
    await p.cargar(c.id, 100, { vigenciaDias: 20 });
    await p.cargar(c.id, 100, { vigenciaDias: 5 });
    expect(await saldoDeCliente(p.db, c.id)).toBe(600);
    expect(
      await apartarSaldoViaje(p.db, {
        operacionId: 'op-a',
        clienteId: c.id,
        monto: 450,
        pais: 'VE',
      }),
    ).toBe(true);
    // Repetir el mismo apartado no aparta otra vez ni toca otros lotes.
    expect(
      await apartarSaldoViaje(p.db, {
        operacionId: 'op-a',
        clienteId: c.id,
        monto: 450,
        pais: 'VE',
      }),
    ).toBe(false);
    const tras = await p.lotes(c.id);
    const por = (pred: (x: (typeof tras)[number]) => boolean) => tras.find(pred)!.restante;
    expect(por((x) => x.tipo === 'prepago')).toBe(150);
    expect(por((x) => x.tipo === 'regalo' && !x.vence_en)).toBe(0);
    expect(tras.filter((x) => x.vence_en).map((x) => x.restante)).toEqual([0, 0]);
    await p.cuadra(c.id);
    // El viaje no se hizo: TODO vuelve, cada centavo a su lote.
    expect(await liberarSaldoViaje(p.db, 'op-a', 'cancelada')).toBe(true);
    expect((await p.lotes(c.id)).map((x) => x.restante)).toEqual([300, 100, 100, 100]);
    await p.cuadra(c.id);
    // Total final menor: apartado 450, se cobran 300; los 150 que sobran vuelven al PREPAGO.
    const k = await conductor(p);
    expect(
      await apartarSaldoViaje(p.db, {
        operacionId: 'op-b',
        clienteId: c.id,
        monto: 450,
        pais: 'VE',
      }),
    ).toBe(true);
    expect(
      await cerrarSaldoDeViaje(p.db, {
        operacionId: 'op-b',
        conductorId: k.rep.id,
        maximo: 300,
        alTerminar: true,
      }),
    ).toEqual({ monto: 300, enRevision: false });
    expect((await p.lotes(c.id)).map((x) => x.restante)).toEqual([300, 0, 0, 0]);
    // Todo lo cobrado salió de regalos: el libro de Divoox lo paga como regalo, sin tocar el prepago.
    expect(await libroDe(p, 'op-b')).toEqual([
      { bolsillo: 'comisiones', concepto: 'saldo_divoox_pagado', monto: -300 },
    ]);
    await p.cuadra(c.id);
  });
});

describe('C-SALDO-LOTES: el libro de Divoox separa el regalo del prepago', () => {
  it('uso: la parte de regalo es gasto de Divoox y la de prepago sale del dinero recibido del cliente', async () => {
    const p = await preparar();
    const c = await p.cliente();
    const k = await conductor(p);
    await p.cargar(c.id, 300, { motivo: 'prepago', comprobante: 'REF-LOTES-2' });
    await p.cargar(c.id, 200, { vigenciaDias: 10 });
    expect(
      await apartarSaldoViaje(p.db, {
        operacionId: 'op-c',
        clienteId: c.id,
        monto: 450,
        pais: 'VE',
      }),
    ).toBe(true);
    await cerrarSaldoDeViaje(p.db, {
      operacionId: 'op-c',
      conductorId: k.rep.id,
      maximo: 400,
      alTerminar: true,
    });
    // 200 de regalo + 200 de prepago (los 50 que sobraron volvieron al prepago).
    expect(await libroDe(p, 'op-c')).toEqual([
      { bolsillo: 'comisiones', concepto: 'saldo_divoox_pagado', monto: -200 },
      { bolsillo: 'directo', concepto: 'saldo_cliente_prepago_usado', monto: -200 },
    ]);
    // Al conductor se le acredita lo cubierto entero (como siempre).
    const mov = await p.db
      .prepare("SELECT monto FROM movimientos WHERE referencia = 'saldo-divoox:op-c'")
      .first<{ monto: number }>();
    expect(mov?.monto).toBe(400);
    expect(await saldoDeCliente(p.db, c.id)).toBe(100);
    await p.cuadra(c.id);
  });

  it('vencimiento: lo que quedaba del regalo deja su movimiento «vencimiento», sin asiento de Divoox ni tocar el prepago', async () => {
    const p = await preparar();
    const c = await p.cliente();
    await p.cargar(c.id, 300, { motivo: 'prepago', comprobante: 'REF-LOTES-3' });
    await p.cargar(c.id, 200, { vigenciaDias: 3 });
    const regalo = (await p.lotes(c.id)).find((x) => x.tipo === 'regalo')!;
    // Aviso 3 días antes (y uno solo aunque el reloj pase otra vez).
    await p.db
      .prepare("UPDATE saldo_cliente_lotes SET vence_en = datetime('now', '+2 days') WHERE id = ?")
      .bind(regalo.id)
      .run();
    expect(await avisarVencimientos(p.env, p.db)).toBe(1);
    expect(await avisarVencimientos(p.env, p.db)).toBe(0);
    // Y otro el día que vence.
    await p.db
      .prepare("UPDATE saldo_cliente_lotes SET vence_en = datetime('now', '+3 hours') WHERE id = ?")
      .bind(regalo.id)
      .run();
    expect(await avisarVencimientos(p.env, p.db)).toBe(1);
    const avisos = await p.db
      .prepare(
        "SELECT titulo_es, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'saldo_divoox' ORDER BY id",
      )
      .bind(c.id)
      .all<{ titulo_es: string; cuerpo_en: string }>();
    expect(avisos.results.map((a) => a.titulo_es)).toEqual(
      expect.arrayContaining([
        'Tu regalo de Saldo Divoox vence pronto',
        'Tu regalo de Saldo Divoox vence hoy',
      ]),
    );
    // Ya vencido: no cuenta en lo disponible aunque el reloj todavía no lo barrió.
    await p.db
      .prepare(
        "UPDATE saldo_cliente_lotes SET vence_en = datetime('now', '-1 minute') WHERE id = ?",
      )
      .bind(regalo.id)
      .run();
    expect(await saldoDeCliente(p.db, c.id)).toBe(300);
    expect(await vencerLotes(p.db)).toBe(1);
    expect(await vencerLotes(p.db)).toBe(0);
    const v = await p.db
      .prepare(
        "SELECT monto, concepto FROM saldo_cliente_movimientos WHERE cliente_id = ? AND concepto = 'vencimiento'",
      )
      .bind(c.id)
      .first<{ monto: number }>();
    expect(v?.monto).toBe(-200);
    expect((await p.lotes(c.id)).find((x) => x.tipo === 'regalo')).toMatchObject({
      restante: 0,
      vencido: 200,
    });
    expect(
      (
        await p.db
          .prepare(
            "SELECT COUNT(*) AS n FROM libro WHERE referencia LIKE 'vencimiento:%' OR concepto LIKE '%venc%'",
          )
          .first<{ n: number }>()
      )?.n,
    ).toBe(0);
    expect(await saldoLibroCliente(p.db, c.id)).toBe(300);
    await p.cuadra(c.id);
  });

  it('cierre de cuenta: los lotes quedan en cero y solo el prepago que queda se devuelve', async () => {
    const p = await preparar();
    const c = await p.cliente();
    await p.cargar(c.id, 300, { motivo: 'prepago', comprobante: 'REF-LOTES-4' });
    await p.cargar(c.id, 200, { vigenciaDias: 10 });
    // Usa 250: 200 de regalo y 50 del prepago.
    expect(
      await apartarSaldoViaje(p.db, {
        operacionId: 'op-d',
        clienteId: c.id,
        monto: 250,
        pais: 'VE',
      }),
    ).toBe(true);
    await p.db
      .prepare(
        "UPDATE usos_saldo_divoox SET estado = 'cobrado', monto = 250 WHERE operacion_id = 'op-d'",
      )
      .run();
    expect(await cerrarSaldoAlBorrar(p.db, c.id)).toEqual({ cerrado: 250, porDevolver: 250 });
    expect((await p.lotes(c.id)).every((x) => x.restante === 0)).toBe(true);
    expect(await saldoLibroCliente(p.db, c.id)).toBe(0);
    const caso = await p.db
      .prepare(
        "SELECT monto_esperado FROM incidencias_dinero WHERE referencia = 'saldo-cliente-devolver:' || ?",
      )
      .bind(c.id)
      .first<{ monto_esperado: number }>();
    expect(caso?.monto_esperado).toBe(250);
  });

  it('un regalo que venció mientras estaba apartado vuelve con su prórroga si el viaje no se hizo', async () => {
    const p = await preparar();
    const c = await p.cliente();
    await p.cargar(c.id, 300, { vigenciaDias: 2 });
    expect(
      await apartarSaldoViaje(p.db, {
        operacionId: 'op-e',
        clienteId: c.id,
        monto: 200,
        pais: 'VE',
      }),
    ).toBe(true);
    const [l] = await p.lotes(c.id);
    await p.db
      .prepare("UPDATE saldo_cliente_lotes SET vence_en = datetime('now', '-1 hour') WHERE id = ?")
      .bind(l!.id)
      .run();
    // Usar un regalo vencido: la base lo frena aunque alguien se saltara el plan.
    await expect(
      p.db
        .prepare(
          "INSERT INTO saldo_cliente_consumos (id, lote_id, cliente_id, referencia, tipo, monto) VALUES ('x1', ?, ?, 'x1', 'uso', 1)",
        )
        .bind(l!.id, c.id)
        .run(),
    ).rejects.toThrow(/lote_vencido|lote_insuficiente/);
    expect(await vencerLotes(p.db)).toBe(1); // los 100 que no estaban apartados
    expect(await liberarSaldoViaje(p.db, 'op-e', 'cancelada')).toBe(true);
    const [tras] = await p.lotes(c.id);
    expect(tras).toMatchObject({ restante: 200, vencido: 100 });
    expect(tras!.prorrogado_en).not.toBeNull();
    const dias = await p.db
      .prepare(
        "SELECT julianday(vence_en) - julianday('now') AS d FROM saldo_cliente_lotes WHERE id = ?",
      )
      .bind(l!.id)
      .first<{ d: number }>();
    expect(Math.round(Number(dias?.d))).toBe(PRORROGA_DIAS);
    expect(await saldoDeCliente(p.db, c.id)).toBe(200);
    await p.cuadra(c.id);
  });
});

describe('C-SALDO-LOTES: los saldos de antes pasan a lotes sin perder un centavo', () => {
  it('lo prepagado queda prepago hasta donde alcance; el resto, regalo sin fecha; lo apartado de antes vuelve como lote propio', async () => {
    const p = await preparar();
    const a = await p.cliente();
    const b = await p.cliente();
    // El libro de antes, sin lotes (como quedó en el sitio de pruebas).
    await p.db.batch([
      ...(
        [
          [a.id, 500, 'recarga', 'v1'],
          [a.id, 300, 'regalo', 'v2'],
          [a.id, -600, 'uso_viaje', 'v3'],
          [a.id, -100, 'uso_viaje', 'viaje:op-viejo:uso'],
          [b.id, 400, 'regalo', 'v5'],
        ] as const
      ).map(([cli, monto, concepto, ref]) =>
        p.db
          .prepare(
            "INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, concepto, referencia, operacion_id, creado_en) VALUES (?, ?, ?, ?, ?, CASE WHEN ? LIKE 'viaje:%' THEN 'op-viejo' END, datetime('now', '-30 days'))",
          )
          .bind(ref, cli, monto, concepto, ref, ref),
      ),
      p.db
        .prepare(
          "INSERT INTO usos_saldo_divoox (operacion_id, cliente_id, monto, apartado, pais) VALUES ('op-viejo', ?, 100, 100, 'VE')",
        )
        .bind(a.id),
    ]);
    expect(await migrarSaldosALotes(p.db)).toBeGreaterThan(0);
    expect(await migrarSaldosALotes(p.db)).toBe(0); // una sola vez
    expect((await p.lotes(a.id)).map((x) => [x.tipo, x.restante])).toEqual([['prepago', 100]]);
    expect((await p.lotes(b.id)).map((x) => [x.tipo, x.restante])).toEqual([['regalo', 400]]);
    expect(await saldoDeCliente(p.db, a.id)).toBe(100);
    // El apartado de antes (sin lotes) vuelve como su propio lote de regalo sin fecha.
    expect(await liberarSaldoViaje(p.db, 'op-viejo', 'cancelada')).toBe(true);
    expect(await saldoDeCliente(p.db, a.id)).toBe(200);
    await p.cuadra(a.id);
    await p.cuadra(b.id);
  });

  it('red de seguridad: un saldo de antes sin migrar pasa a lotes antes de que nazca un lote nuevo', async () => {
    const p = await preparar();
    const c = await p.cliente();
    await p.db
      .prepare(
        "INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, concepto, referencia) VALUES ('w1', ?, 250, 'regalo', 'w1')",
      )
      .bind(c.id)
      .run();
    await p.cargar(c.id, 100);
    expect(await saldoDeCliente(p.db, c.id)).toBe(350);
    await p.cuadra(c.id);
  });
});

describe('C-SALDO-LOTES: el canario', () => {
  it('rojo si los lotes no cuadran con el libro o si un regalo vencido se queda sin barrer', async () => {
    const p = await preparar();
    const c = await p.cliente();
    await p.cargar(c.id, 300, { vigenciaDias: 5 });
    expect(await saludSaldoClientes(p.db)).toBe('ok');
    await p.db
      .prepare(
        "UPDATE saldo_cliente_lotes SET vence_en = datetime('now', '-3 hours') WHERE cliente_id = ?",
      )
      .bind(c.id)
      .run();
    expect(await saludSaldoClientes(p.db)).toBe('error');
    await vencerLotes(p.db);
    expect(await saludSaldoClientes(p.db)).toBe('ok');
    // Un movimiento que no pasó por los lotes (nadie debería poder): el canario lo ve.
    await p.db
      .prepare(
        "INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, concepto, referencia) VALUES ('z1', ?, 50, 'ajuste', 'z1')",
      )
      .bind(c.id)
      .run();
    expect(await saludSaldoClientes(p.db)).toBe('error');
  });
});

describe('C-SALDO-BIENVENIDA: el regalo de bienvenida por ciudad', () => {
  it('nace apagada: sin encender, confirmar el celular no regala nada', async () => {
    const p = await preparar();
    const r = await p.admin('GET', '/datos/admin/saldo-regalos/reglas');
    expect(r.datos.reglas).toEqual([]);
    await p.regla({
      tipo: 'bienvenida',
      monto: 300,
      encendida: false,
      presupuesto: 3000,
      topeDiario: 3000,
    });
    const c = await p.cliente({ zona: EVG.id });
    await p.confirmar(c, 'aparato-bienvenida-0');
    expect(await p.lotes(c.id)).toEqual([]);
  });

  it('encendida: una sola vez al confirmar el celular, con su vencimiento y su aviso; ni el mismo número ni el mismo aparato la repiten', async () => {
    const p = await preparar();
    const regla = await p.regla({
      tipo: 'bienvenida',
      monto: 300,
      encendida: true,
      presupuesto: 3000,
      topeDiario: 3000,
    });
    const c = await p.cliente({ zona: EVG.id, telefono: '584141110001' });
    // Sin celular confirmado no hay bienvenida.
    expect(
      await acreditarBienvenida(undefined, p.db, {
        clienteId: c.id,
        zonaId: EVG.id,
        aparato: 'a:x',
      }),
    ).toBe('no_aplica');
    await p.confirmar(c, 'aparato-bienvenida-1');
    const [l] = await p.lotes(c.id);
    expect(l).toMatchObject({
      tipo: 'regalo',
      origen: 'bienvenida',
      regla_id: regla.id,
      monto_inicial: 300,
    });
    const dias = await p.db
      .prepare(
        "SELECT julianday(vence_en) - julianday('now') AS d FROM saldo_cliente_lotes WHERE id = ?",
      )
      .bind(l!.id)
      .first<{ d: number }>();
    expect(Math.round(Number(dias?.d))).toBe(30);
    const aviso = await p.db
      .prepare(
        "SELECT titulo_es, cuerpo_es FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'saldo_divoox'",
      )
      .bind(c.id)
      .first<{ titulo_es: string; cuerpo_es: string }>();
    expect(aviso?.titulo_es).toBe('Bienvenido a Divoox: tienes un regalo');
    expect(aviso?.cuerpo_es).toMatch(/^Te regalamos \S*3[.,]00\S* de Saldo Divoox.*Vence el /);
    // Confirmar otra vez no la repite.
    await p.confirmar(c, 'aparato-bienvenida-1');
    expect(await p.lotes(c.id)).toHaveLength(1);
    // Otra cuenta desde el mismo aparato: no, y queda la alerta.
    const otra = await p.cliente({ zona: EVG.id, telefono: '584141110002' });
    await p.confirmar(otra, 'aparato-bienvenida-1');
    expect(await p.lotes(otra.id)).toEqual([]);
    // Otra cuenta con el mismo número (el teléfono único se saltó a mano): desde C-CODIGO-LLEGA
    // («un número, una cuenta») ni siquiera se confirma, así que tampoco hay regalo.
    const tercera = await p.cliente({ zona: EVG.id, telefono: '584141110001' });
    await p.confirmar(tercera, 'aparato-bienvenida-3', 409);
    expect(await p.lotes(tercera.id)).toEqual([]);
    const alertas = await p.db
      .prepare("SELECT COUNT(*) AS n FROM alertas_regalo WHERE tipo = 'saldo_bienvenida_repetida'")
      .first<{ n: number }>();
    expect(alertas?.n).toBe(1);
    // El panel lo ve en el presupuesto de la regla: gastado / disponible.
    const panel = (await p.admin('GET', '/datos/admin/saldo-regalos/reglas')).datos.reglas[0];
    expect(panel).toMatchObject({ gastado: 300, disponible: 2700, personas: 1, encendida: true });
    await p.cuadra(c.id);
  });

  it('sin ciudad al confirmar: queda pendiente y se acredita en su primera cotización, con la ciudad del viaje', async () => {
    const p = await preparar();
    await p.regla({
      tipo: 'bienvenida',
      monto: 300,
      encendida: true,
      presupuesto: 3000,
      topeDiario: 3000,
    });
    const c = await p.cliente();
    await p.confirmar(c, 'aparato-bienvenida-pend');
    expect(await p.lotes(c.id)).toEqual([]);
    const q = await p.e.m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      {
        servicio: 'moto',
        origen: CENTRO,
        destino: destino('Alcabala Vera Agua'),
        tarifaServicio: true,
      },
      c.token,
      { 'x-aparato': 'aparato-bienvenida-pend' },
    );
    expect(q.estado, JSON.stringify(q.datos)).toBe(201);
    expect(q.datos.cotizacion.saldoDivoox).toMatchObject({
      disponible: 300,
      regalo: 300,
      prepago: 0,
      vencePronto: null,
    });
    expect((await p.lotes(c.id))[0]).toMatchObject({ origen: 'bienvenida' });
    const pend = await p.db
      .prepare('SELECT COUNT(*) AS n FROM saldo_bienvenida_pendiente')
      .first<{ n: number }>();
    expect(pend?.n).toBe(0);
  });

  it('presupuesto y tope de 24 horas atómicos: dos confirmaciones a la vez no pasan el presupuesto', async () => {
    const p = await preparar();
    await p.regla({
      tipo: 'bienvenida',
      monto: 300,
      encendida: true,
      presupuesto: 300,
      topeDiario: 3000,
    });
    const a = await p.cliente({ zona: EVG.id });
    const b = await p.cliente({ zona: EVG.id });
    await Promise.all([p.confirmar(a, 'aparato-presu-a'), p.confirmar(b, 'aparato-presu-b')]);
    const n = await p.db
      .prepare(
        "SELECT COUNT(*) AS n, SUM(monto_inicial) AS s FROM saldo_cliente_lotes WHERE origen = 'bienvenida'",
      )
      .first<{ n: number; s: number }>();
    expect(n).toEqual({ n: 1, s: 300 });
    // El tope de 24 horas igual: con presupuesto de sobra, el segundo del día no entra.
    const q = await preparar();
    await q.regla({
      tipo: 'bienvenida',
      monto: 300,
      encendida: true,
      presupuesto: 30_000,
      topeDiario: 300,
    });
    const x = await q.cliente({ zona: EVG.id });
    const y = await q.cliente({ zona: EVG.id });
    await q.confirmar(x, 'aparato-tope-x');
    await q.confirmar(y, 'aparato-tope-y');
    expect(await q.lotes(x.id)).toHaveLength(1);
    expect(await q.lotes(y.id)).toEqual([]);
    const al = await q.db
      .prepare(
        "SELECT COUNT(*) AS n FROM alertas_regalo WHERE tipo = 'saldo_bienvenida_sin_presupuesto'",
      )
      .first<{ n: number }>();
    expect(al?.n).toBe(1);
  });

  it('C-BIENVENIDA-CUPO-EXACTO: el cupo de personas se corta exacto, lo vencido no lo libera y la regla se apaga sola', async () => {
    const p = await preparar();
    // Cupo para 2 personas: 2 × 300.
    await p.regla({
      tipo: 'bienvenida',
      monto: 300,
      encendida: true,
      presupuesto: 600,
      topeDiario: 600,
    });
    const a = await p.cliente({ zona: EVG.id });
    const b = await p.cliente({ zona: EVG.id });
    await p.confirmar(a, 'aparato-cupo-a');
    await p.confirmar(b, 'aparato-cupo-b');
    expect(await p.lotes(a.id)).toHaveLength(1);
    expect(await p.lotes(b.id)).toHaveLength(1);
    // Con el cupo lleno, la regla se apaga sola (lo ve el panel).
    const panel = async () =>
      (await p.admin('GET', '/datos/admin/saldo-regalos/reglas')).datos.reglas[0];
    expect(await panel()).toMatchObject({ encendida: false, gastado: 600, disponible: 0 });
    // El regalo de A vence sin usar: NO libera cupo para nadie más.
    await p.db
      .prepare(
        'UPDATE saldo_cliente_lotes SET vencido = restante, restante = 0 WHERE cliente_id = ?',
      )
      .bind(a.id)
      .run();
    expect(await panel()).toMatchObject({ gastado: 600, disponible: 0 });
    // Aunque alguien la vuelva a encender sin subir el presupuesto, la tercera persona no recibe nada.
    await p.db
      .prepare("UPDATE saldo_reglas_regalo SET encendida = 1 WHERE tipo = 'bienvenida'")
      .run();
    const c = await p.cliente({ zona: EVG.id });
    await p.confirmar(c, 'aparato-cupo-c');
    expect(await p.lotes(c.id)).toEqual([]);
    // Y no queda en la fila de espera: el reloj no se lo da después.
    const fila = await p.db
      .prepare('SELECT COUNT(*) AS n FROM saldo_bienvenida_pendiente WHERE cliente_id = ?')
      .bind(c.id)
      .first<{ n: number }>();
    expect(fila?.n).toBe(0);
    expect(await panel()).toMatchObject({ encendida: false });
    const n = await p.db
      .prepare(
        "SELECT COUNT(*) AS n, SUM(monto_inicial) AS s FROM saldo_cliente_lotes WHERE origen = 'bienvenida'",
      )
      .first<{ n: number; s: number }>();
    expect(n).toEqual({ n: 2, s: 600 });
    const avisos = await p.db
      .prepare("SELECT COUNT(*) AS n FROM alertas_regalo WHERE tipo = 'regalo_cupo_lleno'")
      .first<{ n: number }>();
    expect(avisos?.n).toBe(1);
  });

  it('C-REGALO-EN-ESPERA: con el tope lleno queda en espera (una sola alerta) y le llega cuando vuelve a caber', async () => {
    const q = await preparar();
    await q.regla({
      tipo: 'bienvenida',
      monto: 300,
      encendida: true,
      presupuesto: 30_000,
      topeDiario: 300,
    });
    const x = await q.cliente({ zona: EVG.id });
    const y = await q.cliente({ zona: EVG.id });
    await q.confirmar(x, 'aparato-espera-x');
    await q.confirmar(y, 'aparato-espera-y');
    expect(await q.lotes(y.id)).toEqual([]);
    const enFila = () =>
      q.db
        .prepare('SELECT COUNT(*) AS n FROM saldo_bienvenida_pendiente WHERE cliente_id = ?')
        .bind(y.id)
        .first<{ n: number }>();
    // Nunca se queda sin regalo: queda en la fila de pendientes.
    expect((await enFila())?.n).toBe(1);
    // El reloj lo reintenta mientras el tope siga lleno: sigue en espera y NO repite la alerta.
    expect(await bienvenidasPendientesConCiudad(undefined, q.db)).toEqual({ sin_presupuesto: 1 });
    expect(await bienvenidasPendientesConCiudad(undefined, q.db)).toEqual({ sin_presupuesto: 1 });
    expect((await enFila())?.n).toBe(1);
    const al = await q.db
      .prepare(
        "SELECT COUNT(*) AS n FROM alertas_regalo WHERE tipo = 'saldo_bienvenida_sin_presupuesto'",
      )
      .first<{ n: number }>();
    expect(al?.n).toBe(1);
    // Al día siguiente (el regalo de ayer sale de la ventana de 24 horas), le llega solo.
    await q.db
      .prepare(
        "UPDATE saldo_cliente_lotes SET creado_en = datetime('now', '-25 hours') WHERE cliente_id = ?",
      )
      .bind(x.id)
      .run();
    expect(await bienvenidasPendientesConCiudad(undefined, q.db)).toEqual({ acreditada: 1 });
    expect(await q.lotes(y.id)).toHaveLength(1);
    expect((await enFila())?.n).toBe(0);
  });

  it('la regla se valida: no se enciende sin presupuesto para un regalo, ni pasa el máximo del código', async () => {
    const p = await preparar();
    const mal = await p.admin('PUT', '/datos/admin/saldo-regalos/reglas', {
      motivo: 'Prueba firmada por el dueño',
      tipo: 'bienvenida',
      zonaId: EVG.id,
      monto: 300,
      vigenciaDias: 30,
      encendida: true,
      presupuesto: 100,
      topeDiario: 3000,
    });
    expect(mal.estado).toBe(422);
    const caro = await p.admin('PUT', '/datos/admin/saldo-regalos/reglas', {
      motivo: 'Prueba firmada por el dueño',
      tipo: 'bienvenida',
      zonaId: EVG.id,
      monto: 1_000_000,
      vigenciaDias: 30,
      encendida: false,
      presupuesto: 100,
      topeDiario: 3000,
    });
    expect(caro.estado).toBe(422);
    const c = await p.cliente();
    expect(
      (await p.e.m.llamar('GET', '/datos/admin/saldo-regalos/reglas', undefined, c.token)).estado,
    ).toBe(403);
  });
});

/**
 * C-BIENVENIDA-LLEGA (29 nov 2026, orden de Richard antes de la campaña «crea tu cuenta y recibe 5 $»):
 * en producción no había llegado NINGUNA bienvenida. La web no manda la huella del aparato y el cliente
 * sin ciudad quedaba pendiente hasta cotizar. Ahora llega sin aparato, con la ciudad de la ubicación al
 * confirmar, al elegir la ciudad o, a más tardar, en la vuelta del reloj.
 */
describe('C-BIENVENIDA-LLEGA: los 5 $ llegan a todo registro nuevo', () => {
  const regla5 = (p: P) =>
    p.regla({
      tipo: 'bienvenida',
      monto: 500,
      encendida: true,
      presupuesto: 30000,
      topeDiario: 5000,
    });

  it('desde la web (sin huella del aparato) y con ciudad: llega al confirmar el celular', async () => {
    const p = await preparar();
    await regla5(p);
    const c = await p.cliente({ zona: EVG.id, telefono: '584141220001' });
    await p.db
      .prepare(
        "INSERT OR REPLACE INTO codigos_telefono (usuario_id, telefono, codigo_hash) VALUES (?, 'x', ?)",
      )
      .bind(c.id, await sha256(`${c.id}:123456`))
      .run();
    const r = await p.e.m.llamar(
      'POST',
      '/datos/cuentas/telefono/verificar',
      { codigo: '123456' },
      c.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await p.lotes(c.id)).toMatchObject([{ origen: 'bienvenida', monto_inicial: 500 }]);
    // Dos cuentas web distintas no se frenan entre sí por no tener aparato.
    const otra = await p.cliente({ zona: EVG.id, telefono: '584141220002' });
    expect(
      await acreditarBienvenida(undefined, p.db, {
        clienteId: otra.id,
        zonaId: EVG.id,
        aparato: null,
      }),
    ).toBe('no_aplica');
    await p.db
      .prepare("UPDATE usuarios SET telefono_verificado_en = datetime('now') WHERE id = ?")
      .bind(otra.id)
      .run();
    expect(
      await acreditarBienvenida(undefined, p.db, {
        clienteId: otra.id,
        zonaId: EVG.id,
        aparato: null,
      }),
    ).toBe('acreditada');
    await p.cuadra(c.id);
  });

  it('sin ciudad: la ubicación desde donde confirma (dentro de la zona) le da su ciudad y sus 5 $', async () => {
    const p = await preparar();
    await regla5(p);
    const c = await p.cliente({ telefono: '584141220003' });
    await p.db
      .prepare("UPDATE usuarios SET telefono_verificado_en = datetime('now') WHERE id = ?")
      .bind(c.id)
      .run();
    expect(
      await alConfirmarCelular(undefined, p.db, c.id, null, {
        latitude: String(EVG.lat),
        longitude: String(EVG.lng),
      }),
    ).toBe('acreditada');
    const u = await p.db
      .prepare('SELECT zona_id FROM usuarios WHERE id = ?')
      .bind(c.id)
      .first<{ zona_id: string }>();
    expect(u?.zona_id).toBe(EVG.id);
  });

  it('sin ciudad ni ubicación: queda pendiente y la vuelta del reloj se la da en cuanto tiene ciudad, sin cotizar', async () => {
    const p = await preparar();
    await regla5(p);
    const c = await p.cliente({ telefono: '584141220004' });
    await p.confirmar(c, 'aparato-llega-4');
    expect(await p.lotes(c.id)).toEqual([]);
    // Sin ciudad todavía: el reloj no la toca.
    expect(await bienvenidasPendientesConCiudad(undefined, p.db)).toEqual({});
    await p.db.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(EVG.id, c.id).run();
    expect(await bienvenidasPendientesConCiudad(undefined, p.db)).toEqual({ acreditada: 1 });
    expect(await p.lotes(c.id)).toMatchObject([{ origen: 'bienvenida', monto_inicial: 500 }]);
    const pend = await p.db
      .prepare('SELECT COUNT(*) AS n FROM saldo_bienvenida_pendiente')
      .first<{ n: number }>();
    expect(pend?.n).toBe(0);
    // Una segunda vuelta no la repite.
    expect(await bienvenidasPendientesConCiudad(undefined, p.db)).toEqual({});
    expect(await p.lotes(c.id)).toHaveLength(1);
  });

  it('pendiente desde la web: la cotización sin huella del aparato también la acredita', async () => {
    const p = await preparar();
    await regla5(p);
    const c = await p.cliente({ telefono: '584141220005' });
    await p.confirmar(c, 'aparato-llega-5');
    const q = await p.e.m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      {
        servicio: 'moto',
        origen: CENTRO,
        destino: destino('Alcabala Vera Agua'),
        tarifaServicio: true,
      },
      c.token,
    );
    expect(q.estado, JSON.stringify(q.datos)).toBe(201);
    expect(await p.lotes(c.id)).toMatchObject([{ origen: 'bienvenida', monto_inicial: 500 }]);
  });
});

describe('C-SALDO-MASIVO: la carga masiva desde el panel', () => {
  it('vista previa, total escrito, tandas reanudables, idempotente y con tope', async () => {
    const p = await preparar();
    // 60 clientes de El Vigía con el celular confirmado y uno de otra ciudad (cuentas por la base).
    await p.db.batch([
      p.db
        .prepare(
          `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 60)
         INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, zona_id, telefono_verificado_en, creado_en)
         SELECT 'masivo-' || printf('%03d', i), 'masivo' || i || '@ejemplo.com', 'Cliente ' || i, 'cliente', 'x', ?, datetime('now'),
                datetime('now', '-' || i || ' minutes') FROM n`,
        )
        .bind(EVG.id),
      p.db.prepare(
        "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, zona_id) VALUES ('masivo-fuera', 'fuera@ejemplo.com', 'Otro', 'cliente', 'x', 'US-FL-MIAMI')",
      ),
    ]);
    const filtros = { zonaId: EVG.id, celularVerificado: true };
    const previa = await p.admin('POST', '/datos/admin/saldo-regalos/masiva/vista-previa', {
      filtros,
      monto: 100,
    });
    expect(previa.estado, JSON.stringify(previa.datos)).toBe(200);
    expect(previa.datos).toMatchObject({ clientes: 60, total: 6000 });
    expect(previa.datos.lista).toHaveLength(50);
    expect(previa.datos.siguiente).toBeTruthy();
    const pag2 = await p.admin('POST', '/datos/admin/saldo-regalos/masiva/vista-previa', {
      filtros,
      monto: 100,
      pagina: previa.datos.siguiente,
    });
    expect(pag2.datos.lista).toHaveLength(10);
    const cuerpo = {
      filtros,
      monto: 100,
      vigenciaDias: 15,
      motivo: 'Lanzamiento en El Vigía',
      idempotencia: 'masiva-vigia-001',
    };
    // El total escrito tiene que ser el de la lista; el motivo es obligatorio; el tope por cliente manda.
    expect(
      (
        await p.admin('POST', '/datos/admin/saldo-regalos/masiva', {
          ...cuerpo,
          totalEscrito: 5900,
        })
      ).estado,
    ).toBe(409);
    expect(
      (
        await p.admin('POST', '/datos/admin/saldo-regalos/masiva', {
          ...cuerpo,
          motivo: 'x',
          totalEscrito: 6000,
        })
      ).estado,
    ).toBe(422);
    expect(
      (
        await p.admin('POST', '/datos/admin/saldo-regalos/masiva', {
          ...cuerpo,
          monto: 5000,
          totalEscrito: 300_000,
        })
      ).estado,
    ).toBe(422);
    const ok = await p.admin('POST', '/datos/admin/saldo-regalos/masiva', {
      ...cuerpo,
      totalEscrito: 6000,
    });
    expect(ok.estado, JSON.stringify(ok.datos)).toBe(201);
    expect(ok.datos.carga).toMatchObject({ estado: 'en_curso', acreditados: 50, clientes: 60 });
    // Un cliente que nace después de confirmar no entra (la lista se cerró al confirmar).
    await p.db
      .prepare(
        `INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, zona_id, telefono_verificado_en, creado_en) VALUES ('masivo-tarde', 'tarde@ejemplo.com', 'Tarde', 'cliente', 'x', ?, datetime('now'), datetime('now', '+1 minute'))`,
      )
      .bind(EVG.id)
      .run();
    const id = ok.datos.carga.id as string;
    // Una tanda que se cortó antes de guardar su avance (el cursor quedó atrás): reanudar no le
    // acredita otra vez a los mismos clientes; sigue con los que faltan.
    await p.db.prepare("UPDATE saldo_cargas_masivas SET cursor = '' WHERE id = ?").bind(id).run();
    const t1b = await p.admin('POST', `/datos/admin/saldo-regalos/masiva/${id}/tanda`);
    expect(t1b.datos.carga).toMatchObject({ acreditados: 50, estado: 'en_curso' });
    const t2 = await p.admin('POST', `/datos/admin/saldo-regalos/masiva/${id}/tanda`);
    expect(t2.datos.carga).toMatchObject({ estado: 'terminada', acreditados: 60, entregado: 6000 });
    // Repetir la misma carga, o una tanda más, no acredita dos veces.
    expect(
      (
        await p.admin('POST', '/datos/admin/saldo-regalos/masiva', {
          ...cuerpo,
          totalEscrito: 6000,
        })
      ).estado,
    ).toBe(200);
    await p.admin('POST', `/datos/admin/saldo-regalos/masiva/${id}/tanda`);
    const n = await p.db
      .prepare(
        "SELECT COUNT(*) AS n, SUM(monto_inicial) AS s FROM saldo_cliente_lotes WHERE origen = 'masiva'",
      )
      .first<{ n: number; s: number }>();
    expect(n).toEqual({ n: 60, s: 6000 });
    // Uno por cliente, ni uno más: los 60 de la lista, cada uno con su regalo.
    const distintos = await p.db
      .prepare(
        "SELECT COUNT(DISTINCT cliente_id) AS n, MAX(c) AS max FROM (SELECT cliente_id, COUNT(*) AS c FROM saldo_cliente_lotes WHERE origen = 'masiva' GROUP BY cliente_id)",
      )
      .first<{ n: number; max: number }>();
    expect(distintos).toEqual({ n: 60, max: 1 });
    expect(await saldoDeCliente(p.db, 'masivo-001')).toBe(100);
    expect(await saldoDeCliente(p.db, 'masivo-060')).toBe(100);
    expect(await saldoDeCliente(p.db, 'masivo-fuera')).toBe(0);
    expect(await saldoDeCliente(p.db, 'masivo-tarde')).toBe(0);
    // Auditoría (quién y por qué) y un aviso a cada cliente.
    const aud = await p.db
      .prepare(
        "SELECT actor_id, despues_json FROM auditoria_admin WHERE accion = 'saldo_carga_masiva'",
      )
      .first<{ actor_id: string; despues_json: string }>();
    expect(aud?.actor_id).toBe(p.e.admin.id);
    expect(JSON.parse(aud!.despues_json)).toMatchObject({
      motivo: 'Lanzamiento en El Vigía',
      total: 6000,
    });
    const avisos = await p.db
      .prepare(
        "SELECT COUNT(*) AS n FROM avisos_enviados WHERE usuario_id LIKE 'masivo-%' AND tipo = 'saldo_divoox'",
      )
      .first<{ n: number }>();
    expect(avisos?.n).toBe(60);
    expect(await saludSaldoClientes(p.db)).toBe('ok');
  });

  it('el tope por carga masiva manda (configurable dentro del máximo del código)', async () => {
    const p = await preparar();
    await p.db
      .prepare(
        `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 5)
       INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, zona_id) SELECT 'tope-' || i, 'tope' || i || '@ejemplo.com', 'C', 'cliente', 'x', ? FROM n`,
      )
      .bind(EVG.id)
      .run();
    expect(
      (
        await p.admin('PUT', '/datos/admin/saldo-regalos/masiva-topes', {
          porCliente: 500,
          porCarga: 1000,
          porDiaPersona: 50_000,
          porDiaGlobal: 100_000,
        })
      ).estado,
    ).toBe(200);
    expect(
      (
        await p.admin('PUT', '/datos/admin/saldo-regalos/masiva-topes', {
          porCliente: 999_999,
          porCarga: 1000,
          porDiaPersona: 50_000,
          porDiaGlobal: 100_000,
        })
      ).estado,
    ).toBe(422);
    const r = await p.admin('POST', '/datos/admin/saldo-regalos/masiva', {
      filtros: { zonaId: EVG.id },
      monto: 300,
      vigenciaDias: 15,
      motivo: 'Prueba del tope',
      totalEscrito: 1500,
      idempotencia: 'masiva-tope-01',
    });
    expect(r.estado).toBe(422);
  });
});

/** Un viaje de Moto en El Vigía de punta a punta, real (recorrido completo) o no. */
async function viaje(
  p: P,
  pasajero: { id: string; token: string },
  k: Awaited<ReturnType<typeof conductor>>,
  o: { destino: string; usarSaldo?: boolean; real?: boolean; aparato: string },
) {
  let n = 0;
  const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    p.e.m.llamar(metodo, ruta, cuerpo, pasajero.token, {
      'idempotency-key': `lotes-${Math.random().toString(36).slice(2)}-${++n}`,
      'x-aparato': o.aparato,
    });
  const q = await yo('POST', '/datos/viajes/cotizar', {
    servicio: 'moto',
    origen: CENTRO,
    destino: destino(o.destino),
    tarifaServicio: true,
  });
  expect(q.estado, JSON.stringify(q.datos)).toBe(201);
  const v = await yo('POST', '/datos/viajes', {
    cotizacionId: q.datos.cotizacion.id,
    metodoPago: 'efectivo',
    usarSaldo: o.usarSaldo ?? false,
  });
  expect(v.estado, JSON.stringify(v.datos)).toBe(201);
  const id = v.datos.viaje.id as string;
  expect((await k.paso(id, 'aceptar')).estado).toBe(200);
  expect((await k.paso(id, 'llegue')).estado).toBe(200);
  const pin = (await yo('GET', `/datos/viajes/${id}`)).datos.viaje.pin;
  expect((await k.paso(id, 'iniciar', { pin })).estado).toBe(200);
  const d = destino(o.destino);
  if (o.real !== false)
    await p.db.batch([
      p.db
        .prepare(
          `UPDATE viajes SET iniciado_en = datetime('now', '-25 minutes'),
                distancia_m_real = (SELECT distancia_m FROM cotizaciones_viaje WHERE operacion_id = ?1) WHERE operacion_id = ?1`,
        )
        .bind(id),
      p.db
        .prepare(
          "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
        )
        .bind(d.lat, d.lng, k.rep.id),
    ]);
  const fin = await k.paso(id, 'terminar');
  expect(fin.estado, JSON.stringify(fin.datos)).toBe(200);
  // De vuelta al centro para el próximo viaje.
  await p.db
    .prepare(
      "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
    .bind(CENTRO.lat, CENTRO.lng, k.rep.id)
    .run();
  return {
    id,
    total: Number(q.datos.cotizacion.total),
    fin: fin.datos,
    desglose: q.datos.cotizacion.desglose as unknown,
  };
}

describe('C-SALDO-FIDELIDAD: cada N viajes reales, M de Saldo Divoox (apagada por defecto)', () => {
  it('cuenta solo viajes reales, regala cada N y no pasa el tope por persona al mes', async () => {
    const p = await preparar();
    const k = await conductor(p);
    const c = await p.cliente();
    const ap = 'aparato-fidelidad-1';
    // Apagada: un viaje real no cuenta.
    await p.regla({
      tipo: 'fidelidad',
      monto: 100,
      encendida: false,
      presupuesto: 5000,
      cadaViajes: 2,
      topePersonaMes: 1,
    });
    await viaje(p, c, k, { destino: 'Alcabala Vera Agua', aparato: ap });
    expect(
      (
        await p.db
          .prepare('SELECT COUNT(*) AS n FROM saldo_fidelidad_viajes')
          .first<{ n: number }>()
      )?.n,
    ).toBe(0);
    await p.regla({
      tipo: 'fidelidad',
      monto: 100,
      encendida: true,
      presupuesto: 5000,
      cadaViajes: 2,
      topePersonaMes: 1,
    });
    const v1 = await viaje(p, c, k, { destino: 'Alcabala Vera Agua', aparato: ap });
    // Uno que no parece real no cuenta.
    await viaje(p, c, k, { destino: 'Alcabala Vera Agua', aparato: ap, real: false });
    expect(await p.lotes(c.id)).toEqual([]);
    await viaje(p, c, k, { destino: 'Alcabala Vera Agua', aparato: ap });
    const [premio] = await p.lotes(c.id);
    expect(premio).toMatchObject({ origen: 'fidelidad', monto_inicial: 100 });
    // Contar el mismo viaje otra vez no cuenta dos veces.
    expect(
      await contarViajeFidelidad(undefined, p.db, { operacionId: v1.id, conductorId: k.rep.id }),
    ).toBeNull();
    // El 4.º viaje real llega al siguiente múltiplo, pero el tope por persona al mes (1) lo frena.
    await viaje(p, c, k, { destino: 'Alcabala Vera Agua', aparato: ap });
    await viaje(p, c, k, { destino: 'Alcabala Vera Agua', aparato: ap });
    expect(await p.lotes(c.id)).toHaveLength(1);
    // El regalo que el tope frenó no se pierde en silencio: queda la alerta para el equipo.
    const al = await p.db
      .prepare(
        "SELECT COUNT(*) AS n FROM alertas_regalo WHERE tipo = 'saldo_fidelidad_sin_presupuesto' AND cliente_id = ?",
      )
      .bind(c.id)
      .first<{ n: number }>();
    expect(al?.n).toBe(1);
    await p.cuadra(c.id);
  });
});

describe('C-SALDO-BIENVENIDA: el circuito de punta a punta en El Vigía', () => {
  it('confirma el celular → 3 $ de bienvenida → viaje de 5 $ con saldo + efectivo → conductor 3 $ como regalo, Divoox 3 $ de gasto de regalo → el regalo que queda vence y todo cuadra', async () => {
    const p = await preparar();
    await p.regla({
      tipo: 'bienvenida',
      monto: 300,
      encendida: true,
      presupuesto: 30_000,
      topeDiario: 30_000,
    });
    const k = await conductor(p);
    const c = await p.cliente({ zona: EVG.id });
    const ap = 'aparato-circuito-1';
    await p.confirmar(c, ap);
    expect(await saldoDeCliente(p.db, c.id)).toBe(300);
    const v = await viaje(p, c, k, { destino: 'Alcabala Vera Agua', usarSaldo: true, aparato: ap });
    expect(v.total, JSON.stringify(v.desglose)).toBe(500);
    expect(v.fin).toMatchObject({ cobrarEnMano: 200, saldoDivoox: 300 });
    // Al conductor: 3 $ por el mismo camino del regalo; en el libro de Divoox, 3 $ de gasto de regalo.
    const mov = await p.db
      .prepare(
        "SELECT usuario_id, monto, concepto FROM movimientos WHERE referencia = 'saldo-divoox:' || ?",
      )
      .bind(v.id)
      .first<{ usuario_id: string; monto: number; concepto: string }>();
    expect(mov).toEqual({ usuario_id: k.rep.id, monto: 300, concepto: 'regalo' });
    expect(await libroDe(p, v.id)).toEqual([
      { bolsillo: 'comisiones', concepto: 'saldo_divoox_pagado', monto: -300 },
    ]);
    const asiento = await p.db
      .prepare("SELECT cuenta_id FROM libro WHERE referencia = 'saldo-divoox:' || ? || ':divoox'")
      .bind(v.id)
      .first<{ cuenta_id: string }>();
    expect(asiento?.cuenta_id).toBe(CUENTA_TUMBITE);
    // Después le llega otro regalo (carga del equipo con vigencia) que no usa: vence.
    await p.cargar(c.id, 100, { vigenciaDias: 7 });
    await p.db
      .prepare(
        "UPDATE saldo_cliente_lotes SET vence_en = datetime('now', '-1 minute') WHERE cliente_id = ? AND origen = 'regalo_manual'",
      )
      .bind(c.id)
      .run();
    expect(await vencerLotes(p.db)).toBe(1);
    // Movimientos del cliente: +3 bienvenida, −3 viaje, +1 regalo, −1 vencimiento = 0. Lotes en cero.
    const movs = (
      await p.db
        .prepare(
          'SELECT concepto, monto FROM saldo_cliente_movimientos WHERE cliente_id = ? ORDER BY rowid',
        )
        .bind(c.id)
        .all<{ concepto: string; monto: number }>()
    ).results;
    expect(movs).toEqual([
      { concepto: 'regalo', monto: 300 },
      { concepto: 'uso_viaje', monto: -300 },
      { concepto: 'regalo', monto: 100 },
      { concepto: 'vencimiento', monto: -100 },
    ]);
    expect(await saldoLibroCliente(p.db, c.id)).toBe(0);
    // El presupuesto de la bienvenida: 3 $ entregados, todos usados en viajes.
    const regla = (await p.admin('GET', '/datos/admin/saldo-regalos/reglas')).datos.reglas[0];
    expect(regla).toMatchObject({ gastado: 300, usadoEnViajes: 300, vencido: 0 });
    // Ni un asiento de Divoox por el regalo vencido (nunca se pagó) y ningún prepago mezclado.
    const prepagos = await p.db
      .prepare("SELECT COUNT(*) AS n FROM libro WHERE concepto LIKE 'saldo_cliente_prepago%'")
      .first<{ n: number }>();
    expect(prepagos?.n).toBe(0);
    await p.cuadra(c.id);
  });
});

/**
 * Devolución del revisor (26 nov 2026): cada punto con su prueba vista en rojo.
 */
/** N lotes de regalo en clientes nuevos (con su movimiento: libro y lotes cuadran), con su fecha. */
async function lotesEnMasa(p: P, n: number, venceSql: string, prefijo: string) {
  await p.db.batch([
    p.db.prepare(
      `WITH RECURSIVE k(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM k WHERE i < ${n})
       INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) SELECT '${prefijo}-' || i, '${prefijo}' || i || '@ejemplo.com', 'C', 'cliente', 'x' FROM k`,
    ),
    p.db.prepare(
      `WITH RECURSIVE k(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM k WHERE i < ${n})
       INSERT INTO saldo_cliente_lotes (id, cliente_id, tipo, origen, monto_inicial, restante, vence_en, movimiento_ref)
       SELECT '${prefijo}-l' || i, '${prefijo}-' || i, 'regalo', 'masiva', 100, 100, ${venceSql}, '${prefijo}-r' || i FROM k`,
    ),
    p.db.prepare(
      `WITH RECURSIVE k(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM k WHERE i < ${n})
       INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, concepto, referencia)
       SELECT '${prefijo}-m' || i, '${prefijo}-' || i, 100, 'regalo', '${prefijo}-r' || i FROM k`,
    ),
  ]);
}

describe('C-SALDO-LOTES (revisión): vencer y avisar a escala', () => {
  it('250 regalos vencidos se barren en una sola vuelta; lo vencido no cuenta en el resumen antes del barrido', async () => {
    const p = await preparar();
    await lotesEnMasa(p, 250, "datetime('now', '+1 hour')", 'esc');
    expect((await resumenSaldoClientes(p.db)).disponible).toBe(25_000);
    await p.db
      .prepare(
        "UPDATE saldo_cliente_lotes SET vence_en = datetime('now', '-1 minute') WHERE id LIKE 'esc-l%'",
      )
      .run();
    // Antes del barrido, el panel ya no cuenta lo vencido.
    expect((await resumenSaldoClientes(p.db)).disponible).toBe(0);
    expect(await vencerLotes(p.db)).toBe(250);
    const quedan = await p.db
      .prepare(
        "SELECT COUNT(*) AS n FROM saldo_cliente_lotes WHERE id LIKE 'esc-l%' AND restante > 0",
      )
      .first<{ n: number }>();
    expect(quedan?.n).toBe(0);
    expect(await saludSaldoClientes(p.db)).toBe('ok');
  });

  it('250 avisos de «vence hoy» salen en una sola vuelta', async () => {
    const p = await preparar();
    await lotesEnMasa(p, 250, "datetime('now', '+3 hours')", 'avi');
    expect(await avisarVencimientos(p.env, p.db)).toBe(250);
    const sin = await p.db
      .prepare(
        "SELECT COUNT(*) AS n FROM saldo_cliente_lotes WHERE id LIKE 'avi-l%' AND aviso_hoy_en IS NULL",
      )
      .first<{ n: number }>();
    expect(sin?.n).toBe(0);
  });
});

describe('C-SALDO-MASIVO (revisión): topes de 24 horas, autor, guardas e idempotencia', () => {
  async function sesenta(p: P, zona = EVG.id) {
    await p.db
      .prepare(
        `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 60)
       INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, zona_id, creado_en)
       SELECT 'tope24-' || printf('%03d', i), 'tope24' || i || '@ejemplo.com', 'C', 'cliente', 'x', ?, datetime('now', '-' || i || ' minutes') FROM n`,
      )
      .bind(zona)
      .run();
  }
  const cuerpo = (idem: string) => ({
    filtros: { zonaId: EVG.id },
    monto: 100,
    vigenciaDias: 15,
    motivo: 'Lanzamiento en la ciudad',
    totalEscrito: 6000,
    idempotencia: idem,
  });

  it('tope por persona de 24 h: la carga se frena sin saltarse a nadie y sigue cuando hay cupo; los movimientos van a nombre del autor y no gastan los topes de las cargas a mano', async () => {
    const p = await preparar();
    await sesenta(p);
    const topes = (porDiaPersona: number) =>
      p.admin('PUT', '/datos/admin/saldo-regalos/masiva-topes', {
        porCliente: 500,
        porCarga: 50_000,
        porDiaPersona,
        porDiaGlobal: 100_000,
      });
    // Una carga que pasa el tope de la persona no se confirma.
    expect((await topes(5_000)).estado).toBe(200);
    expect(
      (await p.admin('POST', '/datos/admin/saldo-regalos/masiva', cuerpo('tope24-a1'))).estado,
    ).toBe(422);
    expect((await topes(10_000)).estado).toBe(200);
    const ok = await p.admin('POST', '/datos/admin/saldo-regalos/masiva', cuerpo('tope24-a2'));
    expect(ok.estado, JSON.stringify(ok.datos)).toBe(201);
    const id = ok.datos.carga.id as string;
    // Bajan el tope a mitad de la carga: entran solo 3 más y el resto espera, nadie saltado.
    expect((await topes(5_300)).estado).toBe(200);
    const t = await p.admin('POST', `/datos/admin/saldo-regalos/masiva/${id}/tanda`);
    expect(t.datos.carga).toMatchObject({
      acreditados: 53,
      estado: 'en_curso',
      frenadaPorTope: true,
    });
    const t2 = await p.admin('POST', `/datos/admin/saldo-regalos/masiva/${id}/tanda`);
    expect(t2.datos.carga).toMatchObject({ acreditados: 53, frenadaPorTope: true });
    // Vuelve el cupo: termina con los 60, uno por cliente.
    expect((await topes(10_000)).estado).toBe(200);
    const t3 = await p.admin('POST', `/datos/admin/saldo-regalos/masiva/${id}/tanda`);
    expect(t3.datos.carga).toMatchObject({ acreditados: 60, estado: 'terminada' });
    const uno = await p.db
      .prepare(
        'SELECT COUNT(DISTINCT cliente_id) AS n, COUNT(*) AS t FROM saldo_cliente_lotes WHERE regla_id = ?',
      )
      .bind(id)
      .first<{ n: number; t: number }>();
    expect(uno).toEqual({ n: 60, t: 60 });
    // A nombre de quien hizo la carga.
    const sinAutor = await p.db
      .prepare(
        "SELECT COUNT(*) AS n FROM saldo_cliente_movimientos WHERE referencia LIKE 'masiva:' || ? || ':%' AND (autor_id IS NULL OR autor_id <> ?)",
      )
      .bind(id, p.e.admin.id)
      .first<{ n: number }>();
    expect(sinAutor?.n).toBe(0);
    // Las cargas a mano de esa persona no pagan por la carga masiva: con su tope del día en 20 $, una
    // carga de 10 $ entra aunque ya repartió 60 $ en masiva.
    expect(
      (
        await p.admin('PUT', '/datos/admin/saldo-clientes/topes', {
          porCarga: 2_000,
          porDiaEquipo: 2_000,
          porDiaCliente: 5_000,
        })
      ).estado,
    ).toBe(200);
    const c = await p.cliente();
    await p.cargar(c.id, 1_000);
  });

  it('la guarda del total confirmado: si el total baja a mitad, no se pasa ni por un cliente', async () => {
    const p = await preparar();
    await sesenta(p);
    const ok = await p.admin('POST', '/datos/admin/saldo-regalos/masiva', cuerpo('total-g1'));
    expect(ok.estado).toBe(201);
    const id = ok.datos.carga.id as string;
    await p.db.prepare('UPDATE saldo_cargas_masivas SET total = 5100 WHERE id = ?').bind(id).run();
    await p.admin('POST', `/datos/admin/saldo-regalos/masiva/${id}/tanda`);
    const n = await p.db
      .prepare(
        'SELECT COUNT(*) AS n, SUM(monto_inicial) AS s FROM saldo_cliente_lotes WHERE regla_id = ?',
      )
      .bind(id)
      .first<{ n: number; s: number }>();
    expect(n).toEqual({ n: 51, s: 5100 });
  });

  it('la misma clave dos veces a la vez: una carga, y el segundo intento la devuelve (nunca un 500)', async () => {
    const p = await preparar();
    await sesenta(p);
    const [a, b] = await Promise.all([
      p.admin('POST', '/datos/admin/saldo-regalos/masiva', cuerpo('carrera-01')),
      p.admin('POST', '/datos/admin/saldo-regalos/masiva', cuerpo('carrera-01')),
    ]);
    expect([a.estado, b.estado].sort()).toEqual([200, 201]);
    expect(a.datos.carga.id).toBe(b.datos.carga.id);
    // La carrera forzada: la primera mirada no ve la carga (llegó entre la mirada y la escritura).
    let ciega = true;
    const db = new Proxy(p.db, {
      get(t, k) {
        if (k !== 'prepare') return Reflect.get(t, k, t) as unknown;
        return (sql: string) => {
          if (ciega && sql.startsWith('SELECT id FROM saldo_cargas_masivas WHERE idempotencia')) {
            ciega = false;
            return { bind: () => ({ first: async () => null }) };
          }
          return t.prepare(sql);
        };
      },
    }) as D1Database;
    const r = await crearCargaMasiva(undefined, db, {
      ...cuerpo('carrera-01'),
      filtros: {
        zonaId: EVG.id,
        desde: null,
        hasta: null,
        viajesMin: null,
        viajesMax: null,
        celularVerificado: false,
      },
      autorId: p.e.admin.id,
    });
    expect(r).toMatchObject({ repetida: true, carga: { id: a.datos.carga.id } });
    const n = await p.db
      .prepare("SELECT COUNT(*) AS n FROM saldo_cargas_masivas WHERE idempotencia = 'carrera-01'")
      .first<{ n: number }>();
    expect(n?.n).toBe(1);
  });

  it('la vista previa filtra por viajes con una consulta agregada', async () => {
    const p = await preparar();
    const a = await p.cliente({ zona: EVG.id });
    await p.cliente({ zona: EVG.id });
    await p.db.batch(
      [1, 2].map((k) =>
        p.db
          .prepare(
            "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general) VALUES (?, 'moto', 'viaje_pasajero', ?, ?, 'terminada')",
          )
          .bind(`op-previa-${k}`, a.id, EVG.id),
      ),
    );
    const r = await p.admin('POST', '/datos/admin/saldo-regalos/masiva/vista-previa', {
      filtros: { zonaId: EVG.id, viajesMin: 2 },
      monto: 100,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.clientes).toBe(1);
    expect(r.datos.lista[0]).toMatchObject({ id: a.id, viajes: 2 });
    const sin = await p.admin('POST', '/datos/admin/saldo-regalos/masiva/vista-previa', {
      filtros: { zonaId: EVG.id, viajesMax: 0 },
      monto: 100,
    });
    expect(sin.datos.lista.map((x: { id: string }) => x.id)).not.toContain(a.id);
  });
});

describe('C-SALDO-LOTES (revisión): saldos de antes, cierre y canario', () => {
  it('liberar, sobrante y rechazo pasan a lotes el saldo de antes antes de devolver (nada queda invisible)', async () => {
    const p = await preparar();
    const k = await conductor(p);
    const casos = [] as { c: { id: string }; op: string }[];
    for (const op of ['op-v1', 'op-v2', 'op-v3']) {
      const c = await p.cliente();
      await p.db.batch([
        p.db
          .prepare(
            "INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, concepto, referencia) VALUES (?, ?, 500, 'regalo', ?)",
          )
          .bind(`${op}-r`, c.id, `${op}-r`),
        p.db
          .prepare(
            "INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, concepto, referencia, operacion_id) VALUES (?, ?, -200, 'uso_viaje', ?, ?)",
          )
          .bind(`${op}-u`, c.id, `viaje:${op}:uso`, op),
        p.db
          .prepare(
            "INSERT INTO usos_saldo_divoox (operacion_id, cliente_id, monto, apartado, pais) VALUES (?, ?, 200, 200, 'VE')",
          )
          .bind(op, c.id),
      ]);
      casos.push({ c, op });
    }
    // 1) Liberar.
    expect(await liberarSaldoViaje(p.db, 'op-v1', 'cancelada')).toBe(true);
    // 2) Sobrante (total final menor).
    await cerrarSaldoDeViaje(p.db, {
      operacionId: 'op-v2',
      conductorId: k.rep.id,
      maximo: 50,
      alTerminar: true,
    });
    // 3) Rechazo de una revisión.
    await p.db
      .prepare(
        "UPDATE usos_saldo_divoox SET estado = 'en_revision', conductor_id = ? WHERE operacion_id = 'op-v3'",
      )
      .bind(k.rep.id)
      .run();
    await resolverRevisionSaldo(p.db, {
      operacionId: 'op-v3',
      aprobar: false,
      autorId: p.e.admin.id,
      nota: 'No fue real',
    });
    const esperado = [500, 450, 500];
    for (const [i, x] of casos.entries()) {
      expect(await saldoDeCliente(p.db, x.c.id)).toBe(esperado[i]);
      await p.cuadra(x.c.id);
    }
  });

  it('lo que vuelve de un apartado de antes es prepago hasta donde alcance lo prepagado (mismo criterio de la migración)', async () => {
    const p = await preparar();
    const c = await p.cliente();
    await p.db.batch([
      p.db
        .prepare(
          "INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, concepto, referencia, creado_en) VALUES ('w-p', ?, 300, 'recarga', 'w-p', datetime('now', '-30 days'))",
        )
        .bind(c.id),
      p.db
        .prepare(
          "INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, concepto, referencia, creado_en) VALUES ('w-r', ?, 200, 'regalo', 'w-r', datetime('now', '-30 days'))",
        )
        .bind(c.id),
      p.db
        .prepare(
          "INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, concepto, referencia, creado_en) VALUES ('w-u', ?, -400, 'uso_viaje', 'w-u', datetime('now', '-30 days'))",
        )
        .bind(c.id),
      p.db
        .prepare(
          "INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, concepto, referencia, operacion_id, creado_en) VALUES ('w-a', ?, -100, 'uso_viaje', 'viaje:op-w:uso', 'op-w', datetime('now', '-30 days'))",
        )
        .bind(c.id),
      p.db
        .prepare(
          "INSERT INTO usos_saldo_divoox (operacion_id, cliente_id, monto, apartado, pais) VALUES ('op-w', ?, 100, 100, 'VE')",
        )
        .bind(c.id),
    ]);
    await migrarSaldosALotes(p.db);
    expect(await liberarSaldoViaje(p.db, 'op-w', 'cancelada')).toBe(true);
    const l = (await p.lotes(c.id)).map((x) => [x.tipo, x.origen, x.restante]);
    expect(l).toEqual([['prepago', 'devolucion', 100]]);
    await p.cuadra(c.id);
  });

  it('el cierre de cuenta se frena entero si los lotes no cuadran con el libro', async () => {
    const p = await preparar();
    const c = await p.cliente();
    await p.cargar(c.id, 300, { motivo: 'prepago', comprobante: 'REF-CIERRE-1' });
    await p.db
      .prepare(
        "UPDATE saldo_cliente_lotes SET restante = 350 WHERE cliente_id = ? AND tipo = 'prepago'",
      )
      .bind(c.id)
      .run();
    await expect(cerrarSaldoAlBorrar(p.db, c.id)).rejects.toThrow(/CHECK/);
    expect(await saldoLibroCliente(p.db, c.id)).toBe(300);
  });

  it('el canario ve a quien tiene libro y no tiene lotes, y una pasada a lotes que falló; el reloj la reintenta', async () => {
    const p = await preparar();
    expect(await saludSaldoClientes(p.db)).toBe('ok');
    await p.db
      .prepare(
        'INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor',
      )
      .bind(CLAVE_MIGRACION_LOTES, JSON.stringify({ ok: false, error: 'x' }))
      .run();
    expect(await saludSaldoClientes(p.db)).toBe('error');
    await reintentarMigracionLotes(p.db);
    expect(await saludSaldoClientes(p.db)).toBe('ok');
    const c = await p.cliente();
    await p.db
      .prepare(
        "INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, concepto, referencia) VALUES ('sl-1', ?, 100, 'regalo', 'sl-1')",
      )
      .bind(c.id)
      .run();
    expect(await saludSaldoClientes(p.db)).toBe('error');
  });
});

/**
 * Segunda devolución del revisor (26 nov 2026): cada punto con su prueba vista en rojo.
 */
/** Un proxy de la base que cambia lo que devuelve UNA consulta (para forzar carreras y lecturas viejas). */
function conConsulta(
  db: D1Database,
  coincide: (sql: string) => boolean,
  primera: (real: D1PreparedStatement) => Promise<unknown>,
): D1Database {
  return new Proxy(db, {
    get(t, k) {
      if (k !== 'prepare') return Reflect.get(t, k, t) as unknown;
      return (sql: string) => {
        const real = t.prepare(sql);
        if (!coincide(sql)) return real;
        return {
          bind: (...a: unknown[]) => {
            const b = real.bind(...a);
            return { first: () => primera(b) };
          },
        };
      };
    },
  }) as D1Database;
}

describe('C-SALDO-LOTES (revisión 2): la devolución nunca crea dinero', () => {
  async function heredado(p: P, op: string) {
    const c = await p.cliente();
    await p.db.batch([
      p.db
        .prepare(
          "INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, concepto, referencia, creado_en) VALUES (?, ?, 1000, 'recarga', ?, datetime('now', '-30 days'))",
        )
        .bind(`${op}-p`, c.id, `${op}-p`),
      p.db
        .prepare(
          "INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, concepto, referencia, operacion_id, creado_en) VALUES (?, ?, -400, 'uso_viaje', ?, ?, datetime('now', '-30 days'))",
        )
        .bind(`${op}-u`, c.id, `viaje:${op}:uso`, op),
      p.db
        .prepare(
          "INSERT INTO usos_saldo_divoox (operacion_id, cliente_id, monto, apartado, pais) VALUES (?, ?, 400, 400, 'VE')",
        )
        .bind(op, c.id),
    ]);
    await migrarSaldosALotes(p.db);
    return c;
  }
  const lotesSuman = async (p: P, id: string) =>
    Number(
      (
        await p.db
          .prepare(
            'SELECT COALESCE(SUM(restante), 0) AS s FROM saldo_cliente_lotes WHERE cliente_id = ?',
          )
          .bind(id)
          .first<{ s: number }>()
      )?.s,
    );

  it('liberar dos veces un apartado de antes: el libro y los lotes quedan en 1000', async () => {
    const p = await preparar();
    const c = await heredado(p, 'op-dos');
    expect(await liberarSaldoViaje(p.db, 'op-dos', 'cancelada')).toBe(true);
    // El segundo «liberar» (un reintento): el uso ya no está apartado; aun así, a la fuerza, se
    // vuelve a poner como apartado para que el segundo intento corra entero.
    await p.db
      .prepare(
        "UPDATE usos_saldo_divoox SET estado = 'apartado', monto = 400 WHERE operacion_id = 'op-dos'",
      )
      .run();
    await liberarSaldoViaje(p.db, 'op-dos', 'cancelada');
    expect(await saldoLibroCliente(p.db, c.id)).toBe(1000);
    expect(await lotesSuman(p, c.id)).toBe(1000);
    await p.cuadra(c.id);
  });

  it('sobrante y rechazo de un apartado de antes, repetidos: el libro y los lotes cuadran', async () => {
    const p = await preparar();
    const k = await conductor(p);
    const c = await heredado(p, 'op-sr');
    await cerrarSaldoDeViaje(p.db, {
      operacionId: 'op-sr',
      conductorId: k.rep.id,
      maximo: 100,
      alTerminar: true,
    });
    // El cierre se cortó después del sobrante: se repite entero desde «apartado».
    await p.db
      .prepare(
        "UPDATE usos_saldo_divoox SET estado = 'apartado', monto = 400, conductor_id = NULL WHERE operacion_id = 'op-sr'",
      )
      .run();
    await p.db.prepare("DELETE FROM movimientos WHERE referencia = 'saldo-divoox:op-sr'").run();
    await cerrarSaldoDeViaje(p.db, {
      operacionId: 'op-sr',
      conductorId: k.rep.id,
      maximo: 100,
      alTerminar: true,
    });
    // Rechazo de la revisión, y un segundo intento.
    await p.db
      .prepare(
        "UPDATE usos_saldo_divoox SET estado = 'en_revision', monto = 100, conductor_id = ? WHERE operacion_id = 'op-sr'",
      )
      .bind(k.rep.id)
      .run();
    await resolverRevisionSaldo(p.db, {
      operacionId: 'op-sr',
      aprobar: false,
      autorId: p.e.admin.id,
      nota: 'No fue real',
    });
    await p.db
      .prepare(
        "UPDATE usos_saldo_divoox SET estado = 'en_revision', monto = 100 WHERE operacion_id = 'op-sr'",
      )
      .run();
    await resolverRevisionSaldo(p.db, {
      operacionId: 'op-sr',
      aprobar: false,
      autorId: p.e.admin.id,
      nota: 'Otra vez',
    }).catch(() => null);
    const libro = await saldoLibroCliente(p.db, c.id);
    expect(await lotesSuman(p, c.id)).toBe(libro);
    await p.cuadra(c.id);
  });
});

describe('C-SALDO-MASIVO (revisión 2): lecturas, cargas con cupo y 24 h por movimiento', () => {
  async function sesenta(p: P, prefijo = 'r2') {
    await p.db
      .prepare(
        `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 60)
       INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, zona_id, creado_en)
       SELECT '${prefijo}-' || printf('%03d', i), '${prefijo}' || i || '@ejemplo.com', 'C', 'cliente', 'x', ?, datetime('now', '-' || i || ' minutes') FROM n`,
      )
      .bind(EVG.id)
      .run();
  }
  const cuerpo = (idem: string) => ({
    filtros: { zonaId: EVG.id },
    monto: 100,
    vigenciaDias: 15,
    motivo: 'Lanzamiento en la ciudad',
    totalEscrito: 6000,
    idempotencia: idem,
  });
  const topes = (p: P, porDiaPersona: number) =>
    p.admin('PUT', '/datos/admin/saldo-regalos/masiva-topes', {
      porCliente: 500,
      porCarga: 50_000,
      porDiaPersona,
      porDiaGlobal: 100_000,
    });

  it('los candidatos cuentan los viajes por el índice de cada cliente: nada recorre ni materializa las operaciones (EXPLAIN)', async () => {
    const p = await preparar();
    const plan = (
      await p.db
        .prepare(`EXPLAIN QUERY PLAN ${SQL_CANDIDATOS_PRUEBA(51)}`)
        .bind('2099-01-01', null, null, 0, EVG.id, 1, 5, '', '')
        .all<{ detail: string }>()
    ).results.map((x) => x.detail);
    const texto = plan.join(' | ');
    expect(texto).not.toMatch(/MATERIALIZE/);
    expect(texto).not.toMatch(/SCAN o\b/);
    expect(texto).toMatch(/SEARCH o USING (COVERING )?INDEX operaciones_cliente/);
    expect(texto).toMatch(/usuarios_rol_creado/);
  });

  it('el reloj sigue las cargas que tienen cupo aunque las más viejas estén frenadas por el tope de su persona', async () => {
    const p = await preparar();
    await sesenta(p);
    expect((await topes(p, 20_000)).estado).toBe(200);
    const viejas: string[] = [];
    for (const k of [1, 2, 3]) {
      const r = await p.admin('POST', '/datos/admin/saldo-regalos/masiva', cuerpo(`cupo-x-${k}`));
      expect(r.estado, JSON.stringify(r.datos)).toBe(201);
      viejas.push(r.datos.carga.id as string);
    }
    const otra = await p.e.m.cuenta('admin', 'Soporte Divoox Dos');
    const r = await p.e.m.llamar(
      'POST',
      '/datos/admin/saldo-regalos/masiva',
      cuerpo('cupo-y-1'),
      otra.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const nueva = r.datos.carga.id as string;
    await p.db
      .prepare(
        `UPDATE saldo_cargas_masivas SET creado_en = datetime('now', '-1 hour') WHERE id IN (${viejas.map(() => '?').join(',')})`,
      )
      .bind(...viejas)
      .run();
    // La primera persona se queda sin cupo; la segunda todavía tiene.
    expect((await topes(p, 15_000)).estado).toBe(200);
    await continuarCargasMasivas(undefined, p.db);
    const n = await p.db
      .prepare('SELECT acreditados, estado FROM saldo_cargas_masivas WHERE id = ?')
      .bind(nueva)
      .first<{ acreditados: number; estado: string }>();
    expect(n).toEqual({ acreditados: 60, estado: 'terminada' });
  });

  it('el tope de 24 h cuenta por la fecha de cada movimiento, aunque la carga haya nacido hace días', async () => {
    const p = await preparar();
    await sesenta(p);
    const r = await p.admin('POST', '/datos/admin/saldo-regalos/masiva', cuerpo('vieja-carga-1'));
    const id = r.datos.carga.id as string;
    await p.db
      .prepare(
        "UPDATE saldo_cargas_masivas SET creado_en = datetime('now', '-10 days') WHERE id = ?",
      )
      .bind(id)
      .run();
    expect((await topes(p, 5_000)).estado).toBe(200);
    const t = await p.admin('POST', `/datos/admin/saldo-regalos/masiva/${id}/tanda`);
    expect(t.datos.carga).toMatchObject({ acreditados: 50, frenadaPorTope: true });
  });

  it('el tope por persona también está en la sentencia que escribe (aunque el cupo leído antes diga que alcanza)', async () => {
    const p = await preparar();
    await sesenta(p);
    expect((await topes(p, 10_000)).estado).toBe(200);
    const r = await p.admin('POST', '/datos/admin/saldo-regalos/masiva', cuerpo('carrera-tope'));
    const id = r.datos.carga.id as string;
    expect((await topes(p, 5_300)).estado).toBe(200);
    // Otra tanda de la misma persona se coló entre la lectura del cupo y la escritura: la lectura vieja
    // dice «0 repartido hoy».
    const db = conConsulta(
      p.db,
      (sql) => sql.includes('AS persona'),
      async () => ({ persona: 0, global: 0 }),
    );
    await procesarTandaMasiva(undefined, db, id);
    const n = await p.db
      .prepare('SELECT COUNT(*) AS n FROM saldo_cliente_lotes WHERE regla_id = ?')
      .bind(id)
      .first<{ n: number }>();
    expect(n?.n).toBe(53);
  });

  it('la guarda del cursor: una tanda que leyó la carga vieja no vuelve a contar lo ya revisado', async () => {
    const p = await preparar();
    await sesenta(p);
    const r = await p.admin('POST', '/datos/admin/saldo-regalos/masiva', cuerpo('cursor-1'));
    const id = r.datos.carga.id as string;
    expect(r.datos.carga.revisados).toBe(50);
    const db = conConsulta(
      p.db,
      (sql) => sql.startsWith('SELECT * FROM saldo_cargas_masivas WHERE id = ?'),
      async (b) => ({ ...(await b.first<Record<string, unknown>>()), cursor: '', revisados: 0 }),
    );
    await procesarTandaMasiva(undefined, db, id);
    const c = await p.db
      .prepare('SELECT revisados, acreditados FROM saldo_cargas_masivas WHERE id = ?')
      .bind(id)
      .first<{ revisados: number; acreditados: number }>();
    expect(c).toEqual({ revisados: 50, acreditados: 50 });
  });
});

/**
 * C-PAGO-CLARO (6 dic 2026, emergencia de Richard): el cliente sin celular confirmado no sabía que
 * tenía un regalo esperando. La cotización dice cuánto recibe al confirmarlo, para ofrecérselo en
 * «Método de pago». En ROJO antes: el campo no existía.
 */
describe('C-PAGO-CLARO · el regalo que espera a que confirme su celular', () => {
  const cotizar = (p: Awaited<ReturnType<typeof preparar>>, token: string) =>
    p.e.m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      {
        servicio: 'moto',
        origen: CENTRO,
        destino: destino('Alcabala Vera Agua'),
        tarifaServicio: true,
      },
      token,
      { 'x-aparato': `aparato-${token.slice(-8)}` },
    );

  it('sin celular confirmado y con la bienvenida encendida: la cotización dice cuánto recibe', async () => {
    const p = await preparar();
    await p.regla({
      tipo: 'bienvenida',
      monto: 500,
      encendida: true,
      presupuesto: 30000,
      topeDiario: 5000,
    });
    const c = await p.cliente({ zona: EVG.id, telefono: '584141229001' });
    const q = await cotizar(p, c.token);
    expect(q.estado, JSON.stringify(q.datos)).toBe(201);
    expect(q.datos.cotizacion.saldoDivoox).toMatchObject({
      disponible: 0,
      bienvenidaPorConfirmar: 500,
    });
    // Ya confirmado: no se le vuelve a ofrecer.
    await p.db
      .prepare("UPDATE usuarios SET telefono_verificado_en = datetime('now') WHERE id = ?")
      .bind(c.id)
      .run();
    const q2 = await cotizar(p, c.token);
    expect(q2.datos.cotizacion.saldoDivoox.bienvenidaPorConfirmar).toBeNull();
  });

  it('C-SIN-PROMESA-REGALO: con la regla de la ciudad encendida pero el corte de clientes cerrado, no se ofrece nada', async () => {
    const p = await preparar();
    await p.regla({
      tipo: 'bienvenida',
      monto: 500,
      encendida: true,
      presupuesto: 30000,
      topeDiario: 5000,
    });
    await p.db
      .prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)')
      .bind('bono_bienvenida_fin_clientes', '2026-12-08 20:17:16')
      .run();
    const c = await p.cliente({ zona: EVG.id, telefono: '584141229003' });
    const q = await cotizar(p, c.token);
    expect(q.estado, JSON.stringify(q.datos)).toBe(201);
    expect(q.datos.cotizacion.saldoDivoox.bienvenidaPorConfirmar).toBeNull();
  });

  it('con la bienvenida apagada no se promete nada', async () => {
    const p = await preparar();
    const c = await p.cliente({ zona: EVG.id, telefono: '584141229002' });
    const q = await cotizar(p, c.token);
    expect(q.datos.cotizacion.saldoDivoox.bienvenidaPorConfirmar).toBeNull();
  });
});

/** C-PROMO-CARRERAS (7 dic 2026): N carreras pagadas dan el premio, una vez y con tope de personas. */
describe('C-PROMO-CARRERAS: el premio por carreras pagadas', () => {
  const promo = (db: D1Database, extra: Record<string, unknown> = {}) =>
    db
      .prepare(
        "INSERT INTO config (clave, valor) VALUES ('promo_carreras', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor",
      )
      .bind(
        JSON.stringify({
          activa: true,
          desde: '2000-01-01 00:00:00',
          hasta: '2999-01-01 00:00:00',
          carreras: 2,
          monto: 500,
          tope: 1,
          pais: 'VE',
          vigenciaDias: 30,
          ...extra,
        }),
      )
      .run();

  it('la tarjeta dice cuánto falta, el premio llega con las carreras y el celular, y el tope manda', async () => {
    const p = await preparar();
    await promo(p.db);
    const k = await conductor(p);
    const c = await p.cliente({ zona: EVG.id });
    const tarjeta = async (quien: typeof c) =>
      (
        (
          await p.e.m.llamar('GET', '/datos/cuentas/yo/regalo', undefined, quien.token, {
            'x-idioma': 'es',
          })
        ).datos as { regalo: { estado: string; falta: string[] } | null }
      ).regalo;
    expect(await tarjeta(c)).toMatchObject({
      estado: 'por_recibir',
      falta: ['hacer 2 carreras pagadas', 'confirmar tu celular'],
    });
    await viaje(p, c, k, { destino: 'Alcabala Vera Agua', aparato: 'ap-promo-1' });
    // Una carrera que no parece real no suma.
    await viaje(p, c, k, { destino: 'Alcabala Vera Agua', aparato: 'ap-promo-1', real: false });
    await viaje(p, c, k, { destino: 'Alcabala Vera Agua', aparato: 'ap-promo-1' });
    // Ya hizo las carreras pero no confirmó: todavía no le llega.
    expect(await p.lotes(c.id)).toEqual([]);
    expect(await tarjeta(c)).toMatchObject({ falta: ['confirmar tu celular'] });
    await p.confirmar(c, 'ap-promo-1');
    expect(await tarjeta(c)).toMatchObject({ estado: 'listo', monto: 500 });
    await tarjeta(c);
    expect(await p.lotes(c.id)).toHaveLength(1);
    // Con el tope lleno, a la siguiente persona no se le promete ni se le da.
    const otro = await p.cliente({ zona: EVG.id });
    await p.confirmar(otro, 'ap-promo-2');
    expect(await tarjeta(otro)).toBeNull();
    await viaje(p, otro, k, { destino: 'Alcabala Vera Agua', aparato: 'ap-promo-2' });
    await viaje(p, otro, k, { destino: 'Alcabala Vera Agua', aparato: 'ap-promo-2' });
    expect(await p.lotes(otro.id)).toEqual([]);
    await p.cuadra(c.id);
  });

  it('antes de la fecha no cuenta nada', async () => {
    const p = await preparar();
    await promo(p.db, { desde: '2998-01-01 00:00:00' });
    const k = await conductor(p);
    const c = await p.cliente({ zona: EVG.id });
    await viaje(p, c, k, { destino: 'Alcabala Vera Agua', aparato: 'ap-promo-3' });
    expect(
      await p.db.prepare('SELECT COUNT(*) AS n FROM saldo_fidelidad_viajes').first(),
    ).toMatchObject({ n: 0 });
  });

  it('Camila sabe la promo solo mientras corre, con los números de la configuración', async () => {
    const p = await preparar();
    const { guardarPromo, promoParaCamila } = await import('../promoCarreras');
    expect(await promoParaCamila(p.db)).toBe('');
    const promo = {
      activa: true,
      desde: '2026-12-12 04:00:00',
      hasta: '2027-01-01 03:59:59',
      carreras: 5,
      monto: 500,
      tope: 100,
      pais: 'VE',
      vigenciaDias: 30,
    };
    const jefe = await p.cliente({ zona: EVG.id });
    await guardarPromo(p.db, jefe.id, promo);
    const texto = await promoParaCamila(p.db, new Date('2026-12-15T12:00:00Z'));
    expect(texto).toContain('5 carreras pagadas');
    expect(texto).toContain('31 de diciembre de 2026');
    expect(await promoParaCamila(p.db, new Date('2026-12-11T12:00:00Z'))).toBe('');
    expect(await promoParaCamila(p.db, new Date('2027-01-02T12:00:00Z'))).toBe('');
  });

  it('el regalo de bienvenida sin usar vence como tarde en la fecha puesta', async () => {
    const p = await preparar();
    const { recortarRegaloBienvenida } = await import('../promoCarreras');
    await p.regla({
      tipo: 'bienvenida',
      monto: 300,
      encendida: true,
      presupuesto: 30_000,
      topeDiario: 30_000,
    });
    const c = await p.cliente({ zona: EVG.id });
    await p.confirmar(c, 'ap-promo-4');
    expect(await recortarRegaloBienvenida(p.db)).toBe(0);
    await p.db
      .prepare(
        "INSERT INTO config (clave, valor) VALUES ('bono_bienvenida_saldo_vence', datetime('now', '+2 days'))",
      )
      .run();
    // A quien ya es conductor no se le acorta: ese regalo le pasa a su saldo de conductor.
    await p.db.prepare("UPDATE usuarios SET rol = 'repartidor' WHERE id = ?").bind(c.id).run();
    expect(await recortarRegaloBienvenida(p.db)).toBe(0);
    await p.db.prepare("UPDATE usuarios SET rol = 'cliente' WHERE id = ?").bind(c.id).run();
    expect(await recortarRegaloBienvenida(p.db)).toBe(1);
    expect(await recortarRegaloBienvenida(p.db)).toBe(0);
    expect(await saldoDeCliente(p.db, c.id)).toBe(300);
  });
});

describe('C-BIENVENIDA-SOLO-VALENCIA-500 (14 dic 2026): la bienvenida de clientes se corta en seco al llenarse', () => {
  it('con 5 lugares y 8 personas a la vez, reciben exactamente 5; la 6.ª y la que llega después, nada; la regla se apaga sola', async () => {
    const p = await preparar();
    // Es la cuenta de Valencia a escala: 200 por persona y presupuesto para 5 (en producción, 1.000 US$
    // para 500 personas).
    await p.regla({
      tipo: 'bienvenida',
      monto: 200,
      encendida: true,
      presupuesto: 1000,
      topeDiario: 1000,
    });
    const gente = [];
    for (let i = 0; i < 8; i++) gente.push(await p.cliente({ zona: EVG.id }));
    await Promise.all(gente.map((c, i) => p.confirmar(c, `aparato-v500-${i}`)));
    const con = [];
    for (const c of gente) if ((await p.lotes(c.id)).length) con.push(c);
    expect(con).toHaveLength(5);
    const suma = await p.db
      .prepare(
        "SELECT COALESCE(SUM(monto_inicial), 0) AS s, COUNT(*) AS n FROM saldo_cliente_lotes WHERE origen = 'bienvenida'",
      )
      .first<{ s: number; n: number }>();
    expect(suma).toEqual({ s: 1000, n: 5 });
    const regla = (await p.admin('GET', '/datos/admin/saldo-regalos/reglas')).datos.reglas[0];
    expect(regla).toMatchObject({ encendida: false, gastado: 1000, disponible: 0 });
    // Ninguna de las que quedaron fuera espera en la fila: el reloj no se lo da después.
    const fila = await p.db
      .prepare('SELECT COUNT(*) AS n FROM saldo_bienvenida_pendiente')
      .first<{ n: number }>();
    expect(fila?.n).toBe(0);
    // La persona 501 (la que llega cuando ya se llenó): nada.
    const tarde = await p.cliente({ zona: EVG.id });
    await p.confirmar(tarde, 'aparato-v500-tarde');
    expect(await p.lotes(tarde.id)).toEqual([]);
    // Quien lo recibió ve «Promoción de bienvenida terminada» cuando ya no le queda regalo.
    const gano = con[0]!;
    await p.db
      .prepare('UPDATE saldo_cliente_lotes SET restante = 0 WHERE cliente_id = ?')
      .bind(gano.id)
      .run();
    const r = await p.e.m.llamar('GET', '/datos/cuentas/yo/regalo', undefined, gano.token, {
      'accept-language': 'es',
    });
    expect(r.datos.terminada).toMatchObject({ titulo: 'Promoción de bienvenida terminada' });
    const en = await p.e.m.llamar('GET', '/datos/cuentas/yo/regalo', undefined, gano.token, {
      'accept-language': 'en',
    });
    expect(en.datos.terminada?.titulo).toBe('Welcome promotion ended');
  });

  it('una ciudad con la bienvenida apagada (Maracay) o sin regla: el cliente nuevo no recibe nada ni queda en espera', async () => {
    const p = await preparar();
    await p.regla({
      tipo: 'bienvenida',
      monto: 200,
      encendida: false,
      presupuesto: 100_000,
      topeDiario: 100_000,
    });
    const a = await p.cliente({ zona: EVG.id });
    await p.confirmar(a, 'aparato-apagada-a');
    expect(await p.lotes(a.id)).toEqual([]);
    const otra = await p.cliente({ zona: 'VE-OTRA-CIUDAD' });
    await p.confirmar(otra, 'aparato-sin-regla-a');
    expect(await p.lotes(otra.id)).toEqual([]);
    const fila = await p.db
      .prepare('SELECT COUNT(*) AS n FROM saldo_bienvenida_pendiente')
      .first<{ n: number }>();
    expect(fila?.n).toBe(0);
    // El regalo general y los cupos de campaña de clientes nacen apagados.
    expect((await p.admin('GET', '/datos/admin/regalo-todas')).datos.config.activo).toBe(false);
    const cupos = await p.db
      .prepare("SELECT COUNT(*) AS n FROM campana_cupos WHERE tipo = 'clientes' AND encendido = 1")
      .first<{ n: number }>();
    expect(cupos?.n).toBe(0);
  });
});
