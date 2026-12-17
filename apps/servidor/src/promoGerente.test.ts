import { describe, expect, it } from 'vitest';
import { saldoAgente } from './agentes';
import { saldoLibro } from './internacional/libro';
import { saldoDeCliente } from './saldoCliente';
import { PROMO_TOPE_PERSONA_DIA_INICIAL } from './promoGerente';
import { mundo } from './pruebas/agentesMundo';

/**
 * C-PROMO-GERENTE (6 dic 2026, orden de Richard vía Gerencia) — todos los países. El saldo
 * promocional del Gerente: libro aparte, nunca se retira en efectivo, nunca pasa a ganancias, no
 * cuenta para su comisión ni su entrega del lunes, y no se lo puede dar a sí mismo.
 */
async function listo(carga = 10_000) {
  const m = await mundo();
  expect((await m.ciudad()).estado).toBe(200);
  const a = await m.agente();
  if (carga) {
    const r = await m.admin('POST', `agentes/${a.id}/promo`, {
      accion: 'cargar',
      monto: carga,
      motivo: 'Presupuesto de publicidad de diciembre',
      idem: `carga-${Math.random().toString(36).slice(2, 10)}`,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  }
  const c = await m.conductor('Carlos Rojas');
  let n = 0;
  const buscar = (cuerpo: Record<string, unknown>) =>
    m.como(a.cookie, 'POST', 'promo/find', cuerpo);
  const dar = (personaId: string, monto: number, extra: Record<string, unknown> = {}) =>
    m.como(a.cookie, 'POST', 'promo/grants', {
      personaId,
      tipo: 'conductor',
      monto,
      motivo: 'Grabó un video para Divoox',
      idem: `promo-prueba-${++n}-${Math.random().toString(36).slice(2, 8)}`,
      ...extra,
    });
  return { m, a, c, buscar, dar };
}

const prepago = (m: Awaited<ReturnType<typeof mundo>>, id: string) =>
  saldoLibro(m.DB, id, 'prepago', 'VE', 'USD');

describe('C-PROMO-GERENTE · saldo promocional del Gerente de Zona', () => {
  it('el conductor lo recibe en su saldo para comisiones, con aviso y motivo; el Gerente lo ve bajar', async () => {
    const { m, a, c, buscar, dar } = await listo();
    expect((await buscar({ tipo: 'conductor', telefono: c.telefono })).estado).toBe(200);
    const r = await dar(c.id, 1_500);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.promo.disponible).toBe(8_500);
    expect(await prepago(m, c.id)).toBe(1_500);
    const aviso = await m.DB.prepare(
      "SELECT cuerpo_es, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'saldo_promocional'",
    )
      .bind(c.id)
      .first<{ cuerpo_es: string; cuerpo_en: string }>();
    expect(aviso?.cuerpo_es).toMatch(
      /^Recibiste \$15\.00 de saldo promocional de Divoox\. Motivo: Grabó un video para Divoox$/,
    );
    expect(aviso?.cuerpo_en).toMatch(/promotional balance\. Reason: Grabó un video/);
    // El historial del Gerente muestra lo que dio.
    const h = await m.como(a.cookie, 'GET', 'promo');
    expect(h.datos.movimientos[0]).toMatchObject({
      concepto: 'entrega',
      monto: 1_500,
      nombre: 'Carlos Rojas',
    });
  });

  it('nunca se retira en efectivo ni pasa a ganancias', async () => {
    const { m, c, buscar, dar } = await listo();
    await buscar({ tipo: 'conductor', telefono: c.telefono });
    expect((await dar(c.id, 2_000)).estado).toBe(201);
    // Sus ganancias siguen en cero: nada entró en «movimientos».
    const mov = await m.DB.prepare(
      'SELECT COALESCE(SUM(monto), 0) AS s FROM movimientos WHERE usuario_id = ?',
    )
      .bind(c.id)
      .first<{ s: number }>();
    expect(Number(mov?.s)).toBe(0);
    // Pedir el cobro en efectivo de ese dinero no se puede.
    const p = await m.pedir(c.token, 2_000);
    expect(p.estado).not.toBe(201);
  });

  it('no cuenta como venta: ni comisión del 10 % ni deuda para la entrega del lunes', async () => {
    const { m, a, c, buscar, dar } = await listo();
    await buscar({ tipo: 'conductor', telefono: c.telefono });
    expect((await dar(c.id, 1_500)).estado).toBe(201);
    const ventas = await m.DB.prepare(
      'SELECT COUNT(*) AS n FROM ventas_saldo_agente WHERE agente_id = ?',
    )
      .bind(a.id)
      .first<{ n: number }>();
    expect(Number(ventas?.n)).toBe(0);
    expect(await saldoAgente(m.DB, a.id, 'deuda')).toBe(0);
    const libroAgente = await m.DB.prepare(
      'SELECT COUNT(*) AS n FROM agente_libro WHERE agente_id = ?',
    )
      .bind(a.id)
      .first<{ n: number }>();
    expect(Number(libroAgente?.n)).toBe(0);
  });

  it('un Gerente no se lo puede dar a sí mismo (ni a otra cuenta con su celular)', async () => {
    const { m, a, buscar, dar } = await listo();
    // Su propia cuenta (la de cliente con la que es Gerente).
    await m.DB.prepare('UPDATE usuarios SET telefono = ? WHERE id = ?')
      .bind(a.telefono, a.usuarioId)
      .run();
    const yo = await buscar({ tipo: 'cliente', telefono: a.telefono });
    expect(yo.estado, JSON.stringify(yo.datos)).toBe(200);
    expect(yo.datos.persona.propio).toBe(true);
    const r = await dar(a.usuarioId, 500, { tipo: 'cliente' });
    expect(r.estado).toBe(403);
    // Una cuenta de conductor con su mismo celular, tampoco.
    const otro = await m.conductor('Cuenta Propia');
    await m.DB.prepare('UPDATE usuarios SET telefono_canonico = ? WHERE id = ?')
      .bind(a.telefono.slice(1), otro.id)
      .run();
    const r2 = await dar(otro.id, 500);
    expect(r2.estado).toBe(403);
    expect(await prepago(m, otro.id)).toBe(0);
  });

  it('no se da más de lo que hay, y la base tampoco deja quedar en negativo', async () => {
    const { m, a, c, buscar, dar } = await listo(1_000);
    await buscar({ tipo: 'conductor', telefono: c.telefono });
    const r = await dar(c.id, 1_500);
    expect(r.estado).toBe(409);
    expect(await prepago(m, c.id)).toBe(0);
    await expect(
      m.DB.prepare(
        "INSERT INTO promo_gerente_libro (id, agente_id, concepto, monto, pais, moneda, motivo, autor_id, referencia) VALUES ('x', ?, 'entrega', -5000, 'VE', 'USD', 'directo en la base', 'x', 'x')",
      )
        .bind(a.id)
        .run(),
    ).rejects.toThrow(/no alcanza/);
    // Lo anotado no se cambia ni se borra.
    await expect(
      m.DB.prepare('UPDATE promo_gerente_libro SET monto = 99999').run(),
    ).rejects.toThrow(/no se cambia/);
    await expect(m.DB.prepare('DELETE FROM promo_gerente_libro').run()).rejects.toThrow(
      /no se borra/,
    );
  });

  it('el motivo es obligatorio (mínimo 10 letras) y hay que buscar a la persona antes', async () => {
    const { c, buscar, dar } = await listo();
    expect((await dar(c.id, 500)).estado).toBe(409);
    await buscar({ tipo: 'conductor', telefono: c.telefono });
    expect((await dar(c.id, 500, { motivo: 'video' })).estado).toBe(422);
    expect((await dar(c.id, 500, { prueba: 'http://sin-candado.com' })).estado).toBe(422);
    expect((await dar(c.id, 500, { prueba: 'https://instagram.com/p/ejemplo' })).estado).toBe(201);
  });

  it('tope por persona y por día, configurable por el equipo', async () => {
    const { m, c, buscar, dar } = await listo(50_000);
    await buscar({ tipo: 'conductor', telefono: c.telefono });
    expect((await dar(c.id, PROMO_TOPE_PERSONA_DIA_INICIAL)).estado).toBe(201);
    const pasa = await dar(c.id, 100);
    expect(pasa.estado).toBe(409);
    expect(pasa.datos.campo).toBe('tope');
    expect((await m.admin('PUT', 'agentes-promo/topes', { topePersonaDia: 5_000 })).estado).toBe(
      200,
    );
    expect((await dar(c.id, 100)).estado).toBe(201);
  });

  it('más de 3 entregas a la misma persona en 7 días avisa al equipo', async () => {
    const { m, c, buscar, dar } = await listo(50_000);
    await m.admin('PUT', 'agentes-promo/topes', { topePersonaDia: 50_000 });
    await buscar({ tipo: 'conductor', telefono: c.telefono });
    for (let i = 0; i < 3; i++) expect((await dar(c.id, 100)).estado).toBe(201);
    const antes = await m.admin('GET', 'agentes-promo');
    expect(antes.datos.alertas).toHaveLength(0);
    expect((await dar(c.id, 100)).estado).toBe(201);
    const despues = await m.admin('GET', 'agentes-promo');
    expect(despues.datos.alertas).toHaveLength(1);
    expect(despues.datos.alertas[0].personaId).toBe(c.id);
    // C-LIMITES-D1: con la alerta ya escrita, la quinta entrega la busca para no repetirla. Antes la
    // buscaba con un patrón LIKE de 75 bytes (D1 acepta 50): respondía 500 con el saldo ya entregado,
    // y cada reintento del Gerente volvía a entregar.
    const quinta = await dar(c.id, 100);
    expect(quinta.estado, JSON.stringify(quinta.datos)).toBe(201);
    expect((await m.admin('GET', 'agentes-promo')).datos.alertas).toHaveLength(1);
  });

  it('al cliente le llega a su Saldo Divoox como regalo', async () => {
    const { m, buscar, dar } = await listo();
    const cl = m.e.cliente;
    await m.DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
      .bind('+584147779901', '584147779901', cl.id)
      .run();
    const b = await buscar({ tipo: 'cliente', telefono: '0414-7779901' });
    expect(b.estado, JSON.stringify(b.datos)).toBe(200);
    const r = await dar(cl.id, 700, { tipo: 'cliente', motivo: 'Publicidad en sus redes' });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(await saldoDeCliente(m.DB, cl.id)).toBe(700);
  });

  it('el equipo retira lo no usado (nunca más de lo que queda) y el reporte cuadra', async () => {
    const { m, a, c, buscar, dar } = await listo(5_000);
    await buscar({ tipo: 'conductor', telefono: c.telefono });
    expect((await dar(c.id, 1_000)).estado).toBe(201);
    const retirar = (monto: number) =>
      m.admin('POST', `agentes/${a.id}/promo`, {
        accion: 'retirar',
        monto,
        motivo: 'Cierre de la campaña de diciembre',
        idem: `retiro-${Math.random().toString(36).slice(2, 10)}`,
      });
    expect((await retirar(4_500)).estado).toBe(409);
    const r = await retirar(4_000);
    expect(r.estado).toBe(200);
    expect(r.datos.disponible).toBe(0);
    const g = r.datos.reporte.gerentes.find((x: { agenteId: string }) => x.agenteId === a.id);
    expect(g).toMatchObject({ cargado: 5_000, dado: 1_000, retirado: 4_000, disponible: 0 });
    expect(r.datos.reporte.movimientos).toHaveLength(3);
  });
});
