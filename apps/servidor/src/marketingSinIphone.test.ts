import { describe, expect, it } from 'vitest';
import { alcanceDe, destinatariosDe } from './marketing';
import { mundo } from './pruebas/ayuda';

/** C-CAMPANAS-SIN-IPHONE: Apple (4.5.4). Una campaña para clientes no llega a ningún iPhone. */
describe('C-CAMPANAS-SIN-IPHONE', () => {
  it('clientes: solo Android, y el alcance dice lo mismo; conductores: todos', async () => {
    const m = mundo();
    const cliente = await m.cuenta('cliente');
    const conductor = await m.cuenta('repartidor');
    for (const [token, usuario, plataforma, app] of [
      ['cli-ios', cliente.id, 'ios', 'cliente'],
      ['cli-ios-viejo', cliente.id, 'ios', null],
      ['cli-and', cliente.id, 'android', 'cliente'],
      ['con-ios', conductor.id, 'ios', 'repartidor'],
    ] as const)
      await m.DB.prepare(
        'INSERT INTO dispositivos (token, usuario_id, plataforma, app) VALUES (?, ?, ?, ?)',
      )
        .bind(token, usuario, plataforma, app)
        .run();
    const tokens = async (p: 'clientes' | 'repartidores') =>
      (await destinatariosDe(m.DB, p, '')).map((d) => d.token);
    expect(await tokens('clientes')).toEqual(['cli-and']);
    expect((await alcanceDe(m.DB, 'clientes', '')).telefonos).toBe(1);
    expect(await tokens('repartidores')).toEqual(['con-ios']);
  });
});
