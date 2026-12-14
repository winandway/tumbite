import { describe, expect, it } from 'vitest';
import { dolaresEnPalabras } from './agentes';
import { enIdiomaDePeticion } from './mensajesEn';
import { mundo } from './pruebas/agentesMundo';

/** Las pruebas piden en inglés: el motivo llega traducido, con sus mismos montos. */
const dice = (r: { datos: { error?: string } }, es: string) =>
  expect(r.datos.error).toBe(enIdiomaDePeticion(es, 'en'));

/**
 * C-VENTA-MOTIVO (13 dic 2026, Gerencia) — todos los países. El Gerente de Zona de Ciudad Guayana
 * quiso vender 5 dólares de saldo y el servidor lo rechazó: su saldo para vender (prepago, porque la
 * ciudad paga en bolívares) estaba en cero, y la pantalla no se lo decía. Cada rechazo dice ahora el
 * motivo y qué hacer, con los montos; y el panel recibe el saldo para vender para no dejar pasar un
 * monto fuera de rango.
 */
async function listo(o: { pagaEn?: 'USD' | 'VES'; fondo?: number } = {}) {
  const m = await mundo();
  await m.DB.prepare(
    "INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', 1000)",
  ).run();
  expect((await m.ciudad({ pagaEn: o.pagaEn ?? 'USD' })).estado).toBe(200);
  const a = await m.agente('Gerente De Ejemplo');
  if (o.fondo) expect((await m.fondo(a.id, o.fondo, 'ZELLE-0002')).estado).toBe(200);
  const c = await m.conductor('Conductor De Ejemplo');
  const buscar = () => m.como(a.cookie, 'POST', 'drivers/find', { telefono: c.telefono });
  expect((await buscar()).estado).toBe(200);
  let n = 0;
  const vender = (monto: number) =>
    m.como(a.cookie, 'POST', 'sales', {
      conductorId: c.id,
      monto,
      idem: `motivo-${++n}-${Math.random().toString(36).slice(2, 8)}`,
    });
  return { m, a, c, vender, buscar };
}

describe('C-VENTA-MOTIVO: cada rechazo dice por qué y qué hacer', () => {
  it('el caso de Guayana: sin saldo para vender lo dice con los montos, y el panel ya sabe su saldo', async () => {
    const p = await listo({ pagaEn: 'VES' });
    const r = await p.vender(500);
    expect(r.estado).toBe(409);
    dice(
      r,
      'Tu saldo para vender es de 0 dólares y esta venta es de 5 dólares. Pídele a Divoox que te lo recargue.',
    );
    const yo = (await p.m.como(p.a.cookie, 'GET', 'me')).datos.agente;
    expect(yo.saldoParaVender).toBe(0);
    expect(typeof yo.ventaMinima).toBe('number');
  });

  it('donde no es prepago, el panel no recibe tope de saldo', async () => {
    const p = await listo({ fondo: 10_000 });
    expect((await p.m.como(p.a.cookie, 'GET', 'me')).datos.agente.saldoParaVender).toBeNull();
  });

  it('el mínimo de la ciudad y el máximo por venta, en palabras', async () => {
    const p = await listo({ fondo: 10_000 });
    const bajo = await p.vender(50);
    expect(bajo.estado).toBe(409);
    expect(bajo.datos.error).toMatch(/^The minimum top-up in your city is \d+ dollars?\.$/);
    await p.m.DB.prepare('UPDATE agentes SET tope_venta = 2000 WHERE id = ?').bind(p.a.id).run();
    const alto = await p.vender(3_000);
    expect(alto.estado).toBe(409);
    dice(alto, 'El máximo por venta es de 20 dólares.');
  });

  it('el tope de lo vendido sin entregar dice cuánto debe y cuál es su tope', async () => {
    const p = await listo({ fondo: 10_000 });
    await p.m.DB.prepare('UPDATE agentes SET tope_deuda = 1000 WHERE id = ?').bind(p.a.id).run();
    expect((await p.vender(600)).estado).toBe(201);
    expect((await p.buscar()).estado).toBe(200);
    const r = await p.vender(600);
    expect(r.estado).toBe(409);
    dice(
      r,
      'Tienes 6 dólares vendidos sin entregar a Divoox y tu tope es de 10 dólares. Entrega lo vendido para seguir.',
    );
  });

  it('el tope del día dice cuánto puede vender todavía', async () => {
    const p = await listo({ fondo: 10_000 });
    expect((await p.m.admin('PATCH', `agentes/${p.a.id}`, { topeVentaDia: 2_500 })).estado).toBe(
      200,
    );
    expect((await p.vender(2_000)).estado).toBe(201);
    expect((await p.buscar()).estado).toBe(200);
    const r = await p.vender(1_000);
    dice(
      r,
      'Hoy ya vendiste 20 dólares y tu tope del día es de 25 dólares. Hoy puedes vender hasta 5 dólares más.',
    );
  });

  it('el conductor con la cuenta en pausa o que se pasó a otra ciudad', async () => {
    const p = await listo({ fondo: 10_000 });
    await p.m.DB.prepare('UPDATE usuarios SET activo = 0 WHERE id = ?').bind(p.c.id).run();
    dice(
      await p.vender(1_000),
      'Ese conductor tiene su cuenta en pausa. Que escriba a soporte desde su app.',
    );
    await p.m.DB.prepare('UPDATE usuarios SET activo = 1 WHERE id = ?').bind(p.c.id).run();
    await p.m.DB.prepare(
      "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, activa) VALUES ('VE-CAR-VALENCIA', 'Valencia', 'VE', 'USD', 'America/Caracas', 10.16, -68.0, 1)",
    ).run();
    await p.m.DB.prepare("UPDATE repartidores SET zona_id = 'VE-CAR-VALENCIA' WHERE usuario_id = ?")
      .bind(p.c.id)
      .run();
    dice(
      await p.vender(1_000),
      'Ese conductor es de otra ciudad: le vende saldo el Gerente de Zona de su ciudad.',
    );
  });
});

describe('C-VENTA-MOTIVO: las palabras y el inglés', () => {
  it('dice los dólares como se leen', () => {
    expect(dolaresEnPalabras(100)).toBe('1 dólar');
    expect(dolaresEnPalabras(1_000)).toBe('10 dólares');
    expect(dolaresEnPalabras(1_050)).toBe('10,50 dólares');
  });

  it('cada motivo con montos tiene su versión en inglés', () => {
    expect(enIdiomaDePeticion('La recarga mínima en tu ciudad es de 10 dólares.', 'en')).toBe(
      'The minimum top-up in your city is 10 dollars.',
    );
    expect(
      enIdiomaDePeticion(
        'Tu saldo para vender es de 0 dólares y esta venta es de 10,50 dólares. Pídele a Divoox que te lo recargue.',
        'en',
      ),
    ).toBe(
      'Your balance to sell is 0 dollars and this sale is 10.50 dollars. Ask Divoox to top it up.',
    );
    for (const s of [
      'El máximo por venta es de 20 dólares.',
      'Hoy ya vendiste 20 dólares y tu tope del día es de 25 dólares. Hoy puedes vender hasta 5 dólares más.',
      'Ya llegaste a tu tope de ventas del día, de 25 dólares. Mañana puedes seguir vendiendo.',
      'El saldo para vender de tu Gerente de Zona es de 0 dólares y esta venta es de 5 dólares. Avísale para que Divoox se lo recargue.',
      'Tienes 6 dólares vendidos sin entregar a Divoox y tu tope es de 10 dólares. Entrega lo vendido para seguir.',
    ])
      expect(enIdiomaDePeticion(s, 'en'), s).not.toMatch(/dólar|vender|tope/);
  });
});
