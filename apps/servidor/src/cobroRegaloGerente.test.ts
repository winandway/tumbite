import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/agentesMundo';

/**
 * C-REGALO-SE-COBRA-CON-GERENTE (7 dic 2026, Richard: «pagarle a las motos de los $5 que hemos dado»)
 * — todos los países. Lo que el regalo de Divoox le cubrió al cliente en un viaje REAL llega a las
 * GANANCIAS del conductor (movimiento «regalo», saldoCliente.ts), y esas ganancias se cobran en
 * efectivo con su clave donde el Gerente de Zona: el conductor pide la clave en Driver, el Gerente la
 * busca y paga con su PIN. Lo dudoso que quedó en revisión NO se cobra hasta que el equipo lo apruebe.
 */
describe('C-REGALO-SE-COBRA-CON-GERENTE · el regalo de un viaje real se cobra donde el Gerente', () => {
  it('el conductor pide su clave por lo que le cubrió el regalo y el Gerente se lo paga', async () => {
    const m = await mundo();
    expect((await m.ciudad()).estado).toBe(200);
    const a = await m.agente('Gerente Ejemplo');
    await m.fondo(a.id, 20_000);
    const c = await m.conductor('Moto Ejemplo');
    // Lo que deja pagarSaldoAlConductor al cerrar un viaje real cubierto con el regalo.
    await m.DB.prepare(
      "INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES (?, ?, 500, 'regalo', ?)",
    )
      .bind(`mov-regalo-${c.id}`, c.id, `saldo-divoox:op-${c.id}`)
      .run();
    const estado = await m.mio(c.token);
    expect(estado.datos.disponible).toBe(true);
    expect(estado.datos.ganancias).toBe(500);
    // Driver muestra a qué Gerente ir: su nombre, dirección, horario y WhatsApp.
    expect(estado.datos.agentes[0]).toMatchObject({ nombre: 'Gerente Ejemplo' });
    expect(estado.datos.agentes[0].telefono).toBeTruthy();

    const p = await m.pedir(c.token, 500);
    expect(p.estado, JSON.stringify(p.datos)).toBe(201);
    const codigo = p.datos.cobro.codigo as string;
    const busca = await m.como(a.cookie, 'POST', 'payouts/lookup', { codigo });
    expect(busca.estado, JSON.stringify(busca.datos)).toBe(200);
    const paga = await m.como(a.cookie, 'POST', `payouts/${busca.datos.cobro.id}/pay`, { codigo });
    expect(paga.estado, JSON.stringify(paga.datos)).toBe(200);
    // Ya no le queda nada que cobrar.
    expect((await m.mio(c.token)).datos.ganancias).toBe(0);
  });

  it('lo que quedó en revisión no se cobra (no llegó a sus ganancias)', async () => {
    const m = await mundo();
    expect((await m.ciudad()).estado).toBe(200);
    await m.agente('Gerente Ejemplo');
    const c = await m.conductor('Duda Ejemplo');
    const p = await m.pedir(c.token, 500);
    expect(p.estado).toBe(409);
  });
});
