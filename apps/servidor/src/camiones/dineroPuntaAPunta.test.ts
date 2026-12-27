import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { CLAVE_COBRO_DESDE, cuentasDeSemana } from '../flotaRegimen';
import { liquidarSemana } from '../gerentesZona';
import { type Camionero, type Escena, contratar, escena, paso } from '../pruebas/camiones';
import { acreditarPuntos } from '../puntos';

/**
 * C-CAMIONES-RESERVA-COMISION (26 dic 2026) — Venezuela. Richard, con botón: «En Camiones, cuando se cobra
 * la comisión de un flete, ¿el Gerente de Zona recibe su parte y el conductor suma puntos, igual que en los
 * viajes?» «Sí, igual». El dinero de un flete de punta a punta: apartar, cobrar, la parte del Gerente, los
 * puntos y la semana de un conductor de flota, con todo cuadrado al centavo.
 */
const sql = (s: Escena, texto: string, ...v: (string | number | null)[]) =>
  s.m.DB.prepare(texto)
    .bind(...v)
    .run();
const uno = (s: Escena, texto: string, ...v: (string | number | null)[]) =>
  s.m.DB.prepare(texto)
    .bind(...v)
    .first<Record<string, unknown>>();

/** El lunes de esta semana en la hora de Venezuela (de noche allá, en UTC ya puede ser otra semana). */
const lunes = () => {
  const d = new Date(Date.now() - 4 * 3_600_000);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};

/** Un Gerente de Zona en la ciudad, con ese conductor en su equipo desde hace un mes. */
async function gerenteDe(s: Escena, c: Camionero) {
  const u = await s.m.cuenta('repartidor', 'Gerente Ejemplo');
  await sql(
    s,
    "UPDATE usuarios SET telefono = '+584120000101', telefono_canonico = '584120000101' WHERE id = ?",
    u.id,
  );
  const r = await s.equipo('POST', '/datos/admin/gerentes-zona', {
    usuarioId: u.id,
    zonaId: CCS.id,
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const g = r.datos.gerente as { id: string; equipo: { id: string } };
  await sql(
    s,
    "UPDATE gerentes_zona SET inicio_en = datetime('now', '-30 days') WHERE id = ?",
    g.id,
  );
  await sql(s, 'DELETE FROM miembros_equipo WHERE usuario_id = ?', c.id);
  await sql(
    s,
    "INSERT INTO miembros_equipo (usuario_id, equipo_id, creado_en) VALUES (?, ?, datetime('now', '-29 days'))",
    c.id,
    g.equipo.id,
  );
  return g.id;
}

const entregar = async (c: Camionero, acuerdo: string) => {
  for (const p of ['recogida', 'en-viaje', 'entregado'])
    expect((await paso(c, acuerdo, p)).estado).toBe(200);
};

/** Todo lo que se movió por ese flete, por bolsillo. La suma es cero: nada se crea ni se pierde. */
async function delFlete(s: Escena, acuerdo: string) {
  const { results } = await s.m.DB.prepare(
    `SELECT bolsillo, SUM(monto) AS monto FROM libro
      WHERE referencia >= 'reserva_camion:' || ?1 || ':' AND referencia < 'reserva_camion:' || ?1 || ';'
      GROUP BY bolsillo`,
  )
    .bind(acuerdo)
    .all<{ bolsillo: string; monto: number }>();
  return Object.fromEntries(results.map((f) => [f.bolsillo, Number(f.monto)]));
}

describe('C-CAMIONES-RESERVA-COMISION: el dinero de punta a punta', () => {
  it('apartar, cobrar, la parte del Gerente y los puntos, y todo cuadra', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1500);
    const ana = await s.camionero('Ana Camionera', 5_000);
    const gerente = await gerenteDe(s, ana);
    const { acuerdo } = await contratar(s, ana, 4_000);
    expect(await delFlete(s, acuerdo)).toEqual({ prepago: -600, reservado: 600 });

    // El historial del equipo dice lo apartado, y el flete todavía no cuenta como hecho.
    const historial = async () => {
      const r = await s.equipo('GET', `/datos/admin/historial-dinero?persona=${ana.id}`);
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      return (r.datos.filas as { tipo: string }[]).filter((f) => f.tipo === 'flete');
    };
    const movido = () => s.m.DB.prepare('SELECT COUNT(*) AS n FROM libro').first<{ n: number }>();
    const renglones = await movido();
    expect(await historial()).toEqual([
      expect.objectContaining({
        id: acuerdo,
        total: 0,
        metodo: 'entre_ellos',
        comisionDivoox: null,
        comisionGerente: null,
        conductorRecibe: null,
        comisionFlete: { estado: 'apartada', monto: 600 },
      }),
    ]);

    // Apartada todavía no es de nadie: ni puntos ni parte del Gerente.
    await acreditarPuntos(s.m.DB, ana.id);
    const puntos = () =>
      uno(
        s,
        `SELECT COUNT(*) AS n, COALESCE(SUM(comision_centavos), 0) AS comision,
                COALESCE(SUM(centipuntos), 0) AS centipuntos, COALESCE(SUM(anulado), 0) AS anulados
           FROM puntos_movimientos WHERE repartidor_id = ?`,
        ana.id,
      );
    expect(await puntos()).toMatchObject({ n: 0 });

    await entregar(ana, acuerdo);
    expect(await delFlete(s, acuerdo)).toEqual({ prepago: -600, reservado: 0, comisiones: 600 });

    // Los puntos: 0,10 US$ de comisión por punto, una sola vez.
    await acreditarPuntos(s.m.DB, ana.id);
    await acreditarPuntos(s.m.DB, ana.id);
    expect(await puntos()).toEqual({ n: 1, comision: 600, centipuntos: 6_000, anulados: 0 });

    // La parte del Gerente: su porcentaje de esos 6 US$, y el rastro cuadra con la liquidación.
    await liquidarSemana(s.m.DB, lunes());
    await liquidarSemana(s.m.DB, lunes());
    const liq = await uno(
      s,
      'SELECT COUNT(*) AS n, SUM(comision_equipo) AS comision, SUM(monto_equipo) AS monto, MAX(pct_equipo) AS pct FROM gerente_liquidaciones WHERE gerente_id = ?',
      gerente,
    );
    expect(liq).toMatchObject({ n: 1, comision: 600 });
    expect(Number(liq?.monto)).toBeGreaterThan(0);
    const parte = await uno(
      s,
      'SELECT COUNT(*) AS n, SUM(comision) AS comision, SUM(parte) AS parte FROM gerente_partes_viaje WHERE gerente_id = ?',
      gerente,
    );
    expect(parte).toEqual({ n: 1, comision: 600, parte: liq?.monto });
    expect(await historial()).toEqual([
      expect.objectContaining({
        id: acuerdo,
        total: 4_000,
        comisionDivoox: 600,
        comisionGerente: liq?.monto,
        conductorRecibe: 3_400,
        comisionFlete: { estado: 'cobrada', monto: 600 },
      }),
    ]);
    // Mirar el historial no mueve nada: solo están los tres renglones del cobro.
    const alFinal = await movido();
    await historial();
    expect(await movido()).toEqual(alFinal);
    expect(Number(alFinal?.n)).toBe(Number(renglones?.n) + 2);
    const csv = await s.m.crudo(`/datos/admin/historial-dinero?persona=${ana.id}&formato=csv`, {
      headers: { authorization: `Bearer ${s.admin.token}` },
    });
    expect(await csv.text()).toMatch(/flete,.*,cobrada,6\.00/);
  });

  it('un flete cancelado no deja puntos ni parte para el Gerente', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1500);
    const ana = await s.camionero('Ana Camionera', 5_000);
    const gerente = await gerenteDe(s, ana);
    const { acuerdo } = await contratar(s, ana, 4_000);
    expect((await paso(ana, acuerdo, 'cancelar')).estado).toBe(200);
    expect(await delFlete(s, acuerdo)).toEqual({ prepago: 0, reservado: 0 });
    const h = await s.equipo('GET', `/datos/admin/historial-dinero?persona=${ana.id}`);
    expect(h.datos.filas.find((f: { id: string }) => f.id === acuerdo)).toMatchObject({
      tipo: 'flete',
      total: 0,
      comisionDivoox: null,
      conductorRecibe: null,
      comisionFlete: { estado: 'devuelta', monto: 600 },
    });
    await acreditarPuntos(s.m.DB, ana.id);
    await liquidarSemana(s.m.DB, lunes());
    expect(
      await uno(s, 'SELECT COUNT(*) AS n FROM puntos_movimientos WHERE repartidor_id = ?', ana.id),
    ).toEqual({ n: 0 });
    expect(
      await uno(
        s,
        'SELECT COALESCE(SUM(monto_equipo), 0) AS n FROM gerente_liquidaciones WHERE gerente_id = ?',
        gerente,
      ),
    ).toEqual({ n: 0 });
  });

  it('un conductor de flota: su 15 %, sin recargar, y el corte de la semana cuenta el flete', async () => {
    const s = await escena();
    await s.encender();
    // La ciudad cobra el 10 %; en una flota rige el 15 %.
    await s.comision(1000);
    const ana = await s.camionero('Ana Camionera', 0);
    const socio = await s.equipo('POST', '/datos/admin/socios-flota', {
      nombre: 'Socio Ejemplo',
      zonaId: CCS.id,
    });
    expect(socio.estado, JSON.stringify(socio.datos)).toBe(201);
    const alta = await s.equipo(
      'POST',
      `/datos/admin/socios-flota/${socio.datos.socio.id}/conductores`,
      { usuarioId: ana.id },
    );
    expect(alta.estado, JSON.stringify(alta.datos)).toBe(201);
    await sql(
      s,
      "UPDATE config SET valor = '2020-01-01 04:00:00' WHERE clave = ?",
      CLAVE_COBRO_DESDE,
    );
    const semana = async () => (await cuentasDeSemana(s.m.DB, [ana.id])).get(ana.id);
    const antes = await semana();
    expect(antes).toMatchObject({ comision: 0, deuda: 0 });

    const { acuerdo } = await contratar(s, ana, 4_000);
    expect(await delFlete(s, acuerdo)).toEqual({ prepago: -600, reservado: 600 });
    expect(await semana()).toMatchObject({
      comision: 600,
      deuda: 600,
      estado: 'al_dia',
      viajes: 0,
      fletes: 0,
    });
    await entregar(ana, acuerdo);
    expect(await delFlete(s, acuerdo)).toEqual({ prepago: -600, reservado: 0, comisiones: 600 });
    // Cobrar no la cuenta dos veces, y el flete se cuenta aparte de los viajes.
    expect(await semana()).toMatchObject({ comision: 600, deuda: 600, viajes: 0, fletes: 1 });

    // Uno que se cancela sale de la semana y de su deuda.
    const otro = await contratar(s, ana, 2_000);
    expect(await semana()).toMatchObject({ comision: 900, deuda: 900 });
    expect((await paso(ana, otro.acuerdo, 'cancelar')).estado).toBe(200);
    expect(await semana()).toMatchObject({ comision: 600, deuda: 600 });
  });
});
