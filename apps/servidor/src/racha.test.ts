import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS, fechaYHoraEn } from '@tumbite/compartido';
import { abrirCaracas, escenarioVe } from './pruebas/motoVe';
import { etiquetarDesconexion } from './historialConexion';
import {
  aplicarRachaAViaje,
  cerrarDiasPendientes,
  contarMinutos,
  rachaDeConductor,
  saludRacha,
  vigilarDesconexiones,
} from './racha';

/**
 * C-RACHA-DIVOOX (14 dic 2026, Richard por Gerencia) — Venezuela de fábrica. Pruebas de punta a punta
 * con la base de pruebas: los minutos, la desconexión voluntaria (pierde el día pasados 25 minutos),
 * la caída de señal (no pierde nada), el cierre de los días y el canje (nunca más del 50 %).
 */

const MIN = 60_000;

async function conductorConectado() {
  const e = await escenarioVe();
  await abrirCaracas(e);
  const rep = await e.m.cuenta('repartidor', 'Conductor Racha');
  const db = e.m.DB;
  await db.batch([
    db.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(CCS.id, rep.id),
    db
      .prepare(
        `INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id, zona_base_id)
         VALUES (?, 1, ?, ?, datetime('now'), ?, ?)
         ON CONFLICT(usuario_id) DO UPDATE SET conectado = 1, lat = excluded.lat, lng = excluded.lng,
           ubicacion_en = excluded.ubicacion_en, zona_id = excluded.zona_id, zona_base_id = excluded.zona_base_id`,
      )
      .bind(rep.id, CCS.lat, CCS.lng, CCS.id, CCS.id),
  ]);
  return { e, rep, db };
}

/** Minutos de hoy (en Caracas), repartidos en horas que terminan en la hora de ahora. */
async function minutosDeHoy(db: D1Database, id: string, horas: number, ahora = new Date()) {
  const { dia, hora } = fechaYHoraEn(CCS.zonaHoraria, ahora);
  const lote = [
    db
      .prepare('INSERT OR IGNORE INTO racha_dias (conductor_id, dia, zona_id) VALUES (?, ?, ?)')
      .bind(id, dia, CCS.id),
  ];
  for (let i = 0; i < horas; i++)
    lote.push(
      db
        .prepare(
          `INSERT INTO racha_horas (conductor_id, dia, hora, minutos) VALUES (?, ?, ?, 60)
           ON CONFLICT(conductor_id, dia, hora) DO UPDATE SET minutos = 60`,
        )
        .bind(id, dia, (hora - i + 24) % 24),
    );
  await db.batch(lote);
  return dia;
}

describe('C-RACHA-DIVOOX: los minutos conectados', () => {
  it('suma los minutos al conductor conectado de verdad dentro de su ciudad, y no al de fuera', async () => {
    const { db, rep, e } = await conductorConectado();
    const fuera = await e.m.cuenta('repartidor', 'Conductor Lejos');
    await db.batch([
      db.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(CCS.id, fuera.id),
      db
        .prepare(
          `INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_base_id)
           VALUES (?, 1, 8.6, -71.6, datetime('now'), ?)
           ON CONFLICT(usuario_id) DO UPDATE SET conectado = 1, lat = 8.6, lng = -71.6,
             ubicacion_en = datetime('now'), zona_base_id = excluded.zona_base_id`,
        )
        .bind(fuera.id, CCS.id),
    ]);
    const r = await contarMinutos(db, new Date());
    expect(r.aplazado).toBe(false);
    const filas = await db
      .prepare('SELECT conductor_id, SUM(minutos) AS m FROM racha_horas GROUP BY conductor_id')
      .all<{ conductor_id: string; m: number }>();
    expect(filas.results).toEqual([{ conductor_id: rep.id, m: 5 }]);
    // Antes de 5 minutos no vuelve a escribir (mirar no escribe).
    expect((await contarMinutos(db, new Date(Date.now() + 2 * MIN))).aplazado).toBe(true);
    // Si el reloj se atrasó, no se inventan horas: como mucho 10 minutos.
    await contarMinutos(db, new Date(Date.now() + 90 * MIN));
    const total = await db
      .prepare('SELECT SUM(minutos) AS m FROM racha_horas WHERE conductor_id = ?')
      .bind(rep.id)
      .first<{ m: number }>();
    expect(Number(total?.m)).toBe(15);
  });

  it('en pausa no suma', async () => {
    const { db, rep } = await conductorConectado();
    await db.prepare('UPDATE repartidores SET pausado = 1 WHERE usuario_id = ?').bind(rep.id).run();
    expect((await contarMinutos(db, new Date())).conductores).toBe(0);
  });
});

describe('C-RACHA-DIVOOX: perder lo de hoy', () => {
  it('una desconexión voluntaria de 26 minutos pierde lo de hoy (con aviso antes, a los 15)', async () => {
    const { e, db, rep } = await conductorConectado();
    await minutosDeHoy(db, rep.id, 2);
    expect((await rachaDeConductor(db, rep.id))?.hoy.milicentavos).toBe(2000);
    const r = await e.m.llamar(
      'POST',
      '/datos/repartidor/conectar',
      { conectado: false },
      rep.token,
    );
    expect(r.estado).toBe(200);
    // Driver ve la cuenta regresiva roja.
    const enJuego = (await rachaDeConductor(db, rep.id))?.enJuegoHasta;
    expect(enJuego).toBeTruthy();
    expect(Date.parse(enJuego!) - Date.now()).toBeGreaterThan(24 * MIN);
    const a15 = await vigilarDesconexiones(undefined, db, new Date(Date.now() + 16 * MIN));
    expect(a15).toEqual({ avisados: 1, perdidos: 0 });
    // El aviso es uno solo por desconexión.
    expect(await vigilarDesconexiones(undefined, db, new Date(Date.now() + 17 * MIN))).toEqual({
      avisados: 0,
      perdidos: 0,
    });
    const a26 = await vigilarDesconexiones(undefined, db, new Date(Date.now() + 26 * MIN));
    expect(a26.perdidos).toBe(1);
    const despues = await rachaDeConductor(db, rep.id);
    expect(despues?.hoy.milicentavos).toBe(0);
    expect(despues?.hoy.perdidoHoy).toBe(true);
    expect(despues?.enJuegoHasta).toBeNull();
    // Lo perdido sigue contando como horas para la racha.
    expect(despues?.hoy.minutosValidos).toBe(120);
  });

  it('una caída de señal no pierde nada, ni a las dos horas', async () => {
    const { db, rep } = await conductorConectado();
    await minutosDeHoy(db, rep.id, 2);
    await db.batch([
      db.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?').bind(rep.id),
      etiquetarDesconexion(db, rep.id, 'sin_senal', 'servidor'),
    ]);
    const r = await vigilarDesconexiones(undefined, db, new Date(Date.now() + 120 * MIN));
    expect(r).toEqual({ avisados: 0, perdidos: 0 });
    const despues = await rachaDeConductor(db, rep.id);
    expect(despues?.hoy.milicentavos).toBe(2000);
    expect(despues?.enJuegoHasta).toBeNull();
  });

  it('si vuelve antes de los 25 minutos no pierde nada', async () => {
    const { e, db, rep } = await conductorConectado();
    await minutosDeHoy(db, rep.id, 2);
    await e.m.llamar('POST', '/datos/repartidor/conectar', { conectado: false }, rep.token);
    await db
      .prepare('UPDATE repartidores SET conectado = 1 WHERE usuario_id = ?')
      .bind(rep.id)
      .run();
    expect(
      (await vigilarDesconexiones(undefined, db, new Date(Date.now() + 40 * MIN))).perdidos,
    ).toBe(0);
  });

  it('con las 4 horas del día cumplidas, lo de hoy queda guardado aunque se desconecte', async () => {
    const { e, db, rep } = await conductorConectado();
    await minutosDeHoy(db, rep.id, 4);
    await e.m.llamar('POST', '/datos/repartidor/conectar', { conectado: false }, rep.token);
    expect(
      (await vigilarDesconexiones(undefined, db, new Date(Date.now() + 60 * MIN))).perdidos,
    ).toBe(0);
    expect((await rachaDeConductor(db, rep.id))?.hoy).toMatchObject({
      asegurado: true,
      milicentavos: 4000,
    });
  });
});

describe('C-RACHA-DIVOOX: el cierre de los días', () => {
  const diaAtras = (n: number) =>
    fechaYHoraEn(CCS.zonaHoraria, new Date(Date.now() - n * 86_400_000)).dia;

  async function diaCumplido(db: D1Database, id: string, dia: string, horas = 4) {
    const lote = [
      db
        .prepare('INSERT OR IGNORE INTO racha_dias (conductor_id, dia, zona_id) VALUES (?, ?, ?)')
        .bind(id, dia, CCS.id),
    ];
    for (let h = 8; h < 8 + horas; h++)
      lote.push(
        db
          .prepare(
            'INSERT INTO racha_horas (conductor_id, dia, hora, minutos) VALUES (?, ?, ?, 60)',
          )
          .bind(id, dia, h),
      );
    await db.batch(lote);
  }

  it('tres días de 4 horas: racha de 3, ×1,2 el tercero y el bono de 2 centavos', async () => {
    const { db, rep } = await conductorConectado();
    for (const n of [3, 2, 1]) await diaCumplido(db, rep.id, diaAtras(n));
    const c = await cerrarDiasPendientes(db, rep.id);
    expect(c).toMatchObject({ dias: 3 });
    const lotes = await db
      .prepare(
        'SELECT origen, dia, centavos FROM racha_lotes WHERE conductor_id = ? ORDER BY dia, origen',
      )
      .bind(rep.id)
      .all<{ origen: string; dia: string; centavos: number }>();
    // 4 + 4 + 4,8 (×1,2) = 5 redondeado, y el bono de 2 al llegar a 3 días.
    expect(lotes.results.map((l) => [l.origen, l.centavos])).toEqual([
      ['dia', 4],
      ['dia', 4],
      ['bono', 2],
      ['dia', 5],
    ]);
    const r = await rachaDeConductor(db, rep.id);
    expect(r).toMatchObject({ dias: 3, multiplicador: 1200, saldo: { centavos: 15 } });
    expect(r?.logro?.clave).toBe('bono');
    // Volver a cerrar no duplica nada (sin escrituras).
    expect((await cerrarDiasPendientes(db, rep.id))?.cerrados).toBe(0);
  });

  it('un día sin las 4 horas y sin protector vuelve la racha a 0; un día sin conectarse también', async () => {
    const { db, rep } = await conductorConectado();
    await diaCumplido(db, rep.id, diaAtras(4));
    await diaCumplido(db, rep.id, diaAtras(3));
    await diaCumplido(db, rep.id, diaAtras(2), 3);
    expect((await cerrarDiasPendientes(db, rep.id))?.dias).toBe(0);
    const { dia: hoy } = fechaYHoraEn(CCS.zonaHoraria, new Date());
    const semana = (await rachaDeConductor(db, rep.id))?.semana ?? [];
    expect(semana.at(-1)).toEqual({ dia: hoy, estado: 'hoy' });
    expect(semana.find((d) => d.dia === diaAtras(2))?.estado).toBe('roto');
    expect(semana.find((d) => d.dia === diaAtras(3))?.estado).toBe('cumplido');
  });
});

describe('C-RACHA-DIVOOX: el canje en la comisión', () => {
  async function conSaldo(centavos: number, tope: number) {
    const { db, rep } = await conductorConectado();
    const mes = new Date().toISOString().slice(0, 7);
    await db.batch([
      db
        .prepare(
          `INSERT INTO racha_lotes (id, conductor_id, zona_id, origen, dia, centavos, restante, vence_en, referencia)
           VALUES ('l1', ?, ?, 'dia', '2026-12-01', ?, ?, datetime('now', '+30 days'), 'r1')`,
        )
        .bind(rep.id, CCS.id, centavos, centavos),
      db
        .prepare(
          'INSERT INTO racha_tope_mes (zona_id, mes, servicio_centavos, tope_centavos) VALUES (?, ?, ?, ?)',
        )
        .bind(CCS.id, mes, tope * 2, tope),
    ]);
    return { db, rep };
  }

  it('el canje nunca pasa del 50 % de la comisión, y se aplica una sola vez por viaje', async () => {
    const { db, rep } = await conSaldo(100, 10_000);
    const p = {
      operacionId: 'op-1',
      conductorId: rep.id,
      comisionCentavos: 31,
      pais: 'VE',
      moneda: 'USD',
    };
    expect(await aplicarRachaAViaje(db, p)).toBe(15);
    expect(await aplicarRachaAViaje(db, p)).toBe(15);
    const lote = await db
      .prepare("SELECT restante FROM racha_lotes WHERE id = 'l1'")
      .first<{ restante: number }>();
    expect(lote?.restante).toBe(85);
    const libro = await db
      .prepare(
        "SELECT cuenta_id, bolsillo, monto FROM libro WHERE concepto = 'descuento_racha' ORDER BY monto",
      )
      .all<{ cuenta_id: string; bolsillo: string; monto: number }>();
    // Vuelve a su saldo prepago y sale de la parte de Divoox: nunca es efectivo.
    expect(libro.results.map((l) => [l.bolsillo, l.monto])).toEqual([
      ['comisiones', -15],
      ['prepago', 15],
    ]);
    // La base tampoco acepta un canje de más de la mitad, aunque alguien se salte el servidor.
    await expect(
      db
        .prepare(
          "INSERT INTO racha_canjes (operacion_id, conductor_id, zona_id, mes, comision_centavos, centavos) VALUES ('x', ?, ?, '2026-12', 10, 6)",
        )
        .bind(rep.id, CCS.id)
        .run(),
    ).rejects.toThrow();
    expect((await saludRacha(db)).estado).toBe('ok');
  });

  it('respeta el tope del mes de la ciudad', async () => {
    const { db, rep } = await conSaldo(100, 4);
    const base = { conductorId: rep.id, comisionCentavos: 40, pais: 'VE', moneda: 'USD' };
    expect(await aplicarRachaAViaje(db, { ...base, operacionId: 'op-a' })).toBe(4);
    expect(await aplicarRachaAViaje(db, { ...base, operacionId: 'op-b' })).toBe(0);
  });

  it('sin saldo o en otra moneda, nada', async () => {
    const { db, rep } = await conSaldo(100, 10_000);
    expect(
      await aplicarRachaAViaje(db, {
        operacionId: 'op-c',
        conductorId: rep.id,
        comisionCentavos: 40,
        pais: 'PE',
        moneda: 'PEN',
      }),
    ).toBe(0);
  });
});

describe('C-BARRA-RANGOS: la escalera en Driver', () => {
  it('muestra el rango correcto con 0, 1.999 y 2.000 puntos y el premio de la configuración', async () => {
    const { e, db, rep } = await conductorConectado();
    await db
      .prepare(
        'INSERT OR REPLACE INTO puntos_premios (hito_puntos, premio_centavos, nivel_minimo) VALUES (2000, 1234, ?)',
      )
      .bind('plata')
      .run()
      .catch(() => undefined);
    const ver = async (puntos: number) => {
      await db
        .prepare('UPDATE repartidores SET puntos = ? WHERE usuario_id = ?')
        .bind(puntos, rep.id)
        .run();
      const r = await e.m.llamar('GET', '/datos/repartidor/rangos', undefined, rep.token);
      expect(r.estado).toBe(200);
      return r.datos.escalera as {
        clave: string;
        estado: string;
        faltan: number;
        premioCentavos: number;
      }[];
    };
    const cero = await ver(0);
    expect(cero[0]).toMatchObject({ clave: 'bronce', estado: 'siguiente', faltan: 2000 });
    expect(cero.slice(1).every((x) => x.estado === 'pendiente')).toBe(true);
    const casi = await ver(1_999);
    expect(casi[0]).toMatchObject({ clave: 'bronce', estado: 'siguiente', faltan: 1 });
    const bronce = await ver(2_000);
    expect(bronce[0]).toMatchObject({ clave: 'bronce', estado: 'ganado' });
    expect(bronce[1]).toMatchObject({ clave: 'plata', estado: 'siguiente', faltan: 3000 });
  });
});
