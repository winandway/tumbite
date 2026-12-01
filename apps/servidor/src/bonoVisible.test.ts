import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS, textoBono } from '@tumbite/compartido';
import { abrirCaracas } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';

/**
 * C-BONO-VISIBLE (1 dic 2026, pedido de Richard por Gerencia): aprobando conductores no se veía si
 * les llegaban los 5 USD de bienvenida. La ficha del conductor y cada fila de Verificaciones traen el
 * estado: entregado con la fecha, pendiente con el motivo, o por qué no le toca.
 */
async function escenario(encendido: 'antes' | 'despues') {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  expect((await abrirCaracas({ m, admin, cliente })).estado).toBe(201);
  // «antes»: el bono se encendió antes de crear la cuenta (le toca); «después»: cuenta vieja.
  await m.DB.prepare(
    `INSERT INTO regalo_conductor_nuevo (zona_id, monto, presupuesto, activo, tope_diario, encendido_en)
     VALUES (?, 500, 30000, 1, 5000, datetime('now', ?))`,
  )
    .bind(CCS.id, encendido === 'antes' ? '-1 day' : '+1 hour')
    .run();
  const r = await m.cuenta('repartidor', 'Conductor Nuevo');
  expect(
    (await m.llamar('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id }, r.token)).estado,
  ).toBe(200);
  await m.DB.prepare(
    "INSERT OR REPLACE INTO kyc (usuario_id, estado, enviado_en) VALUES (?, 'pendiente', datetime('now'))",
  )
    .bind(r.id)
    .run();
  const ficha = async () =>
    (await m.llamar('GET', `/datos/admin/repartidores/${r.id}`, undefined, admin.token)).datos
      .repartidor.bono;
  const fila = async () => {
    const x = await m.llamar('GET', '/datos/admin/kyc?estado=pendiente', undefined, admin.token);
    expect(x.estado, JSON.stringify(x.datos)).toBe(200);
    return (x.datos.solicitudes as { id: string; bono: unknown }[]).find((s) => s.id === r.id)
      ?.bono;
  };
  // La ficha única donde se aprueba (Verificaciones y la ficha del conductor).
  const aprobar = async () =>
    (await m.llamar('GET', `/datos/admin/conductores/${r.id}/kyc`, undefined, admin.token)).datos
      .bono;
  return { m, admin, r, ficha, fila, aprobar };
}

describe('C-BONO-VISIBLE: el bono de bienvenida se ve en la ficha y en Verificaciones', () => {
  it('pendiente con su motivo mientras no está listo, y entregado con la fecha después', async () => {
    const e = await escenario('antes');
    const antes = await e.ficha();
    expect(antes).toMatchObject({ estado: 'pendiente', motivo: 'falta_listo', monto: 500 });
    expect(await e.fila()).toEqual(antes);
    expect(await e.aprobar()).toEqual(antes);
    expect(textoBono(antes, 'es')).toMatch(/^Bono de bienvenida: 5 USD pendiente\. Le llega solo/);
    // Se entrega (a mano, desde Verificaciones): queda «entregado» con su fecha.
    const dar = await e.m.llamar(
      'POST',
      '/datos/admin/regalo-arranque/lote',
      { ids: [e.r.id] },
      e.admin.token,
    );
    expect(dar.estado).toBe(200);
    const despues = await e.ficha();
    expect(despues).toMatchObject({ estado: 'entregado', monto: 500, manual: true });
    expect(despues.fecha).toMatch(/^\d{4}-\d{2}-\d{2}/);
    expect(await e.fila()).toEqual(despues);
    expect(await e.aprobar()).toEqual(despues);
    expect(textoBono(despues, 'es')).toMatch(
      /^Bono de bienvenida: 5 USD entregado el \d+ \w+ \d{4}/,
    );
    expect(textoBono(despues, 'en')).toMatch(/^Welcome bonus: 5 USD delivered on \w+ \d+, \d{4}/);
  });

  it('una cuenta de antes del encendido dice que no le toca y cómo darlo a mano', async () => {
    const e = await escenario('despues');
    const b = await e.ficha();
    expect(b).toMatchObject({ estado: 'sin_derecho', motivo: 'cuenta_anterior' });
    expect(textoBono(b, 'es')).toMatch(/Dar regalo de arranque/);
  });

  it('una ciudad sin bono encendido lo dice', async () => {
    const e = await escenario('antes');
    await e.m.DB.prepare('UPDATE regalo_conductor_nuevo SET activo = 0').run();
    expect(await e.ficha()).toMatchObject({ estado: 'sin_derecho', motivo: 'ciudad_sin_bono' });
  });

  it('el tope del día lleno deja el bono pendiente con ese motivo', async () => {
    const e = await escenario('antes');
    await e.m.DB.prepare('UPDATE regalo_conductor_nuevo SET tope_diario = 100').run();
    expect(await e.ficha()).toMatchObject({ estado: 'pendiente', motivo: 'tope_del_dia' });
  });
});
