import { describe, expect, it } from 'vitest';
import { limiteCredito } from './creditoConductor';
import { conciliarFinanzas } from './finanzas/reloj';
import { saludLibro } from './internacional/libro';
import { abrirCaracas, conductorListoVe, escenarioVe } from './pruebas/motoVe';
import type { Env } from './env';

/**
 * C-LIBRO-CREDITO-PERMITIDO (29 dic 2026, Richard: «Autorizo»). La pieza «libro» de la salud marcaba
 * error con un conductor que usó el crédito que Divoox le da para la comisión. Dentro de su límite no
 * es un fallo; un centavo más allá, sí. Se prueban los dos caminos: la suma propia de `saludLibro` y
 * la que deja el reloj en `fin_conciliacion`.
 */
async function escenario() {
  const e = await escenarioVe();
  expect((await abrirCaracas(e)).estado).toBe(201);
  const c = await conductorListoVe(e, 500);
  const id = c.rep.id;
  const env = { DB: e.m.DB } as unknown as Env;
  let n = 0;
  /** Deja un movimiento en el libro (centavos). */
  const mover = (
    monto: number,
    otro: { cuenta?: string; bolsillo?: string; pais?: string; moneda?: string } = {},
  ) =>
    e.m.DB.prepare(
      "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto) VALUES (?, ?, ?, ?, ?, ?, 'prueba')",
    )
      .bind(
        `cred-${++n}`,
        otro.cuenta ?? id,
        otro.bolsillo ?? 'prepago',
        otro.pais ?? 'VE',
        otro.moneda ?? 'USD',
        monto,
      )
      .run();
  /** El resultado por los dos caminos: tienen que decir lo mismo. */
  const libro = async () => {
    await e.m.DB.prepare("DELETE FROM config WHERE clave = 'fin_conciliacion'").run();
    // Otra referencia a la misma base: `saludLibro` recuerda un «ok» 60 segundos por referencia.
    const sinMemoria = { prepare: (q: string) => e.m.DB.prepare(q) } as unknown as D1Database;
    const directo = await saludLibro(sinMemoria);
    await conciliarFinanzas(env, e.m.DB);
    const reloj = await saludLibro(e.m.DB);
    expect(reloj, 'el reloj y la suma directa dicen lo mismo').toBe(directo);
    return directo;
  };
  return { e, id, mover, libro };
}

describe('C-LIBRO-CREDITO-PERMITIDO · el crédito del conductor no es un fallo del libro', () => {
  it('justo en su límite (10 USD) está bien; un centavo más allá es error', async () => {
    const { mover, libro } = await escenario();
    await mover(-1_500); // de 5 USD a -10 USD
    expect(await libro()).toBe('ok');
    await mover(-1);
    expect(await libro()).toBe('error');
  });

  it('el límite es el que fijó su ciudad', async () => {
    const { e, id, mover, libro } = await escenario();
    await e.m.DB.prepare(
      `INSERT INTO credito_conductor_ciudad (zona_id, limite, actualizado_por, actualizado_en)
       SELECT zona_id, 400, 'prueba', datetime('now') FROM repartidores WHERE usuario_id = ?`,
    )
      .bind(id)
      .run();
    expect(await limiteCredito(e.m.DB, id)).toBe(400);
    await mover(-900); // -4 USD
    expect(await libro()).toBe('ok');
    await mover(-1);
    expect(await libro()).toBe('error');
  });

  it('una cuenta que no es de conductor no tiene crédito: cualquier negativo es error', async () => {
    const { mover, libro } = await escenario();
    await mover(-1, { cuenta: 'cuenta-cualquiera' });
    expect(await libro()).toBe('error');
  });

  it('el crédito no tapa el fondo de punto ni lo reservado en negativo', async () => {
    for (const bolsillo of ['punto', 'reservado']) {
      const { mover, libro } = await escenario();
      await mover(-1, { bolsillo });
      expect(await libro(), bolsillo).toBe('error');
    }
  });

  it('vale solo en la moneda y el país de su ciudad', async () => {
    for (const otro of [{ moneda: 'VES' }, { pais: 'US' }]) {
      const { mover, libro } = await escenario();
      await mover(-1, otro);
      expect(await libro(), JSON.stringify(otro)).toBe('error');
    }
  });

  it('una ciudad en otra moneda, sin límite fijado, no presta: cualquier negativo es error', async () => {
    const { e, id, mover, libro } = await escenario();
    await e.m.DB.prepare(
      "UPDATE zonas SET moneda = 'VES' WHERE id = (SELECT zona_id FROM repartidores WHERE usuario_id = ?)",
    )
      .bind(id)
      .run();
    await mover(100, { moneda: 'VES' });
    await mover(-101, { moneda: 'VES' });
    expect(await libro()).toBe('error');
  });

  it('quien nunca tuvo saldo no tiene crédito', async () => {
    const { e, id, mover, libro } = await escenario();
    // Se le vacía el libro: queda como un conductor aprobado al que nunca le entró saldo.
    await e.m.DB.prepare('DROP TRIGGER IF EXISTS libro_inmutable_delete').run();
    await e.m.DB.prepare('DELETE FROM libro WHERE cuenta_id = ?').bind(id).run();
    expect(await limiteCredito(e.m.DB, id)).toBe(0);
    await mover(-1);
    expect(await libro()).toBe('error');
  });

  it('en la flota de un Socio vale el tope de la flota (50 USD)', async () => {
    const { e, id, mover, libro } = await escenario();
    await e.m.DB.prepare('PRAGMA foreign_keys = OFF').run();
    await e.m.DB.prepare(
      "INSERT INTO socios_flota (id, nombre, zona_id, codigo, usuario_id) SELECT 'socio-1', 'Flota de prueba', zona_id, 'SOCIO1', usuario_id FROM repartidores WHERE usuario_id = ?",
    )
      .bind(id)
      .run();
    await e.m.DB.prepare("INSERT INTO flota_socio (usuario_id, socio_id) VALUES (?, 'socio-1')")
      .bind(id)
      .run();
    expect(await limiteCredito(e.m.DB, id)).toBe(5_000);
    await mover(-5_500); // -50 USD
    expect(await libro()).toBe('ok');
    await mover(-1);
    expect(await libro()).toBe('error');
  });

  it('un freno puesto después (regalo en revisión) no vuelve error la deuda que ya tenía permitida', async () => {
    const { e, id, mover, libro } = await escenario();
    await mover(-1_500);
    await e.m.DB.prepare(
      "INSERT INTO regalos_en_revision (uso_id, operacion_id, codigo, cliente_id, telefono, aparato, conductor_id, monto, moneda) VALUES ('u1', 'o1', 'C', 'cl', '0', 'a', ?, 100, 'USD')",
    )
      .bind(id)
      .run();
    expect(await limiteCredito(e.m.DB, id)).toBe(0);
    expect(await libro()).toBe('ok');
  });
});
