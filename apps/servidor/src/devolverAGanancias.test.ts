import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { dineroDeConductor } from './dineroConductor';

/**
 * C-DEVOLVER-A-GANANCIAS (12 dic 2026, Richard vía Gerencia). El caso, con nombres de ejemplo: un
 * conductor pasó a su saldo 4,58 y 1,53 de carreras pagadas con promoción y después quiso cobrarlos.
 * El equipo devuelve cada traspaso de su saldo a sus ganancias: una vez, con motivo y con rastro.
 */
async function caso(saldoInicial = 1055) {
  const m = mundo();
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const c = await m.cuenta('repartidor', 'Conductor Ejemplo');
  const sql = (s: string, ...v: unknown[]) =>
    m.DB.prepare(s)
      .bind(...v)
      .run();
  const mov = (monto: number, concepto: string, referencia: string) =>
    sql(
      'INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES (?, ?, ?, ?, ?)',
      crypto.randomUUID(),
      c.id,
      monto,
      concepto,
      referencia,
    );
  const traspaso = async (id: string, monto: number) => {
    await sql(
      `INSERT INTO cargas_saldo_conductor (id, conductor_id, pais, moneda, monto, tipo, motivo, autor_id)
       VALUES (?, ?, 'VE', 'USD', ?, 'regalo_a_saldo', 'Regalos de pasajeros pasados al saldo', ?)`,
      id,
      c.id,
      monto,
      c.id,
    );
    await mov(-monto, 'ajuste', `regalo-a-saldo:${id}`);
  };
  await mov(611, 'regalo', 'saldo-divoox:op-1');
  await traspaso('t-458', 458);
  await traspaso('t-153', 153);
  await sql(
    `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
     VALUES (?, ?, 'prepago', 'VE', 'USD', ?, 'carga_manual', 'saldo-inicial-prueba')`,
    crypto.randomUUID(),
    c.id,
    saldoInicial,
  );
  const saldo = async () =>
    Number(
      (
        await m.DB.prepare(
          "SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = 'prepago'",
        )
          .bind(c.id)
          .first<{ s: number }>()
      )?.s,
    );
  const devolver = (
    cargaId: string,
    token = admin.token,
    motivo = 'Excepción prometida por Richard',
  ) =>
    m.llamar(
      'POST',
      `/datos/admin/conductores-ciudad/${c.id}/devolver-a-ganancias`,
      { cargaId, motivo },
      token,
    );
  return { m, admin, c, saldo, devolver };
}

describe('C-DEVOLVER-A-GANANCIAS · un traspaso a saldo vuelve a las ganancias, una sola vez', () => {
  it('baja el saldo, sube lo retirable, deja rastro y no se repite', async () => {
    const e = await caso();
    expect((await dineroDeConductor(e.m.DB, e.c.id)).debemosEfectivo).toBe(0);
    const r = await e.devolver('t-458');
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos).toMatchObject({ monto: 458, saldo: 597 });
    expect(await e.saldo()).toBe(597);
    expect(await dineroDeConductor(e.m.DB, e.c.id)).toMatchObject({
      debemosEfectivo: 458,
      pasadoASaldo: 153,
    });
    // Repetir el mismo traspaso no mueve nada.
    const otra = await e.devolver('t-458');
    expect(otra.estado).toBe(409);
    expect(await e.saldo()).toBe(597);
    expect((await dineroDeConductor(e.m.DB, e.c.id)).debemosEfectivo).toBe(458);
    // El segundo traspaso: en total 6,11 retirables y nada pasado al saldo.
    expect((await e.devolver('t-153')).estado).toBe(200);
    expect(await e.saldo()).toBe(444);
    expect(await dineroDeConductor(e.m.DB, e.c.id)).toMatchObject({
      debemosEfectivo: 611,
      pasadoASaldo: 0,
    });
    // Rastro: quién, qué y por qué.
    const { results } = await e.m.DB.prepare(
      "SELECT actor_id, objeto, despues_json FROM auditoria_admin WHERE accion = 'conductor.devolver_a_ganancias'",
    ).all<{ actor_id: string; objeto: string; despues_json: string }>();
    expect(results).toHaveLength(2);
    expect(results[0]?.actor_id).toBe(e.admin.id);
    expect(results.map((x) => x.despues_json).join(' ')).toContain('Excepción prometida');
    // La ficha lo muestra como devuelto, y el conductor lo ve con su nombre (no «ajuste» a secas).
    const ficha = await e.m.llamar(
      'GET',
      `/datos/admin/repartidores/${e.c.id}/dinero`,
      undefined,
      e.admin.token,
    );
    expect(
      (ficha.datos.traspasos as { devueltoEn: string | null }[]).every((t) => t.devueltoEn),
    ).toBe(true);
    const suyos = await e.m.llamar('GET', '/datos/movimientos', undefined, e.c.token);
    if (suyos.estado === 200) expect(JSON.stringify(suyos.datos)).toContain('saldo_a_ganancias');
  });

  it('sin saldo suficiente no mueve nada; tampoco un traspaso ajeno, sin motivo o sin ser del equipo', async () => {
    const e = await caso(300);
    const r = await e.devolver('t-458');
    expect(r.estado).toBe(409);
    expect(await e.saldo()).toBe(300);
    expect((await dineroDeConductor(e.m.DB, e.c.id)).debemosEfectivo).toBe(0);
    // El que sí cabe (1,53) pasa; nunca queda el saldo en negativo.
    expect((await e.devolver('t-153')).estado).toBe(200);
    expect(await e.saldo()).toBe(147);
    expect((await e.devolver('no-existe')).estado).toBe(404);
    expect((await e.devolver('t-458', e.admin.token, 'corto')).estado).toBe(400);
    expect((await e.devolver('t-458', e.c.token)).estado).toBe(403);
    expect((await e.devolver('t-458', '')).estado).toBe(401);
  });
});
