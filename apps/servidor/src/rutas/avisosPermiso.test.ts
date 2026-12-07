import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { borrarCuenta } from '../borrarCuenta';

/**
 * C-AVISOS-PARA-TODOS (6 dic 2026, orden de Richard vía Gerencia) — todos los países. El permiso de
 * avisos negado no se guardaba en ningún lado: no se sabía si una cuenta sin token era por permiso
 * negado o por un registro que falló. Ahora la app lo dice cuando cambia y el servidor lo guarda por
 * cuenta y app, sin reescribir si llega igual. Vista en ROJO antes del arreglo (la ruta daba 404).
 */
describe('C-AVISOS-PARA-TODOS: el estado del permiso de avisos se guarda', () => {
  const leer = (m: ReturnType<typeof mundo>, id: string) =>
    m.DB.prepare(
      'SELECT app, plataforma, estado, puede_preguntar, actualizado_en FROM avisos_permiso WHERE usuario_id = ?',
    )
      .bind(id)
      .all<{
        app: string;
        plataforma: string;
        estado: string;
        puede_preguntar: number;
        actualizado_en: string;
      }>();

  it('guarda negado por app, no reescribe si llega igual y cambia cuando lo activa', async () => {
    const m = mundo();
    const rep = await m.cuenta('repartidor');
    const app = { 'x-tumbite-app': 'repartidor/1.5.0' };
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/avisos-permiso',
      { estado: 'negado', puedePreguntar: false, plataforma: 'android' },
      rep.token,
      app,
    );
    expect(r.estado).toBe(200);
    let filas = (await leer(m, rep.id)).results;
    expect(filas).toEqual([
      expect.objectContaining({
        app: 'repartidor',
        plataforma: 'android',
        estado: 'negado',
        puede_preguntar: 0,
      }),
    ]);
    // Llega igual: la fila no se toca (la hora queda la que estaba).
    await m.DB.prepare(
      "UPDATE avisos_permiso SET actualizado_en = '2026-01-01 00:00:00' WHERE usuario_id = ?",
    )
      .bind(rep.id)
      .run();
    await m.llamar(
      'POST',
      '/datos/cuentas/avisos-permiso',
      { estado: 'negado', puedePreguntar: false, plataforma: 'android' },
      rep.token,
      app,
    );
    filas = (await leer(m, rep.id)).results;
    expect(filas[0]?.actualizado_en).toBe('2026-01-01 00:00:00');
    // Lo activó en los ajustes: cambia.
    await m.llamar(
      'POST',
      '/datos/cuentas/avisos-permiso',
      { estado: 'concedido', puedePreguntar: false, plataforma: 'android' },
      rep.token,
      app,
    );
    filas = (await leer(m, rep.id)).results;
    expect(filas).toHaveLength(1);
    expect(filas[0]?.estado).toBe('concedido');
    expect(filas[0]?.actualizado_en).not.toBe('2026-01-01 00:00:00');
  });

  it('exige sesión y un estado conocido', async () => {
    const m = mundo();
    const sin = await m.llamar('POST', '/datos/cuentas/avisos-permiso', {
      estado: 'negado',
      puedePreguntar: true,
    });
    expect(sin.estado).toBe(401);
    const c = await m.cuenta('cliente');
    const malo = await m.llamar(
      'POST',
      '/datos/cuentas/avisos-permiso',
      { estado: 'quizas', puedePreguntar: true },
      c.token,
    );
    expect(malo.estado).toBe(400);
  });

  it('se borra con la cuenta', async () => {
    const m = mundo();
    const c = await m.cuenta('cliente');
    await m.llamar(
      'POST',
      '/datos/cuentas/avisos-permiso',
      { estado: 'sin_preguntar', puedePreguntar: true, plataforma: 'ios' },
      c.token,
      { 'x-tumbite-app': 'cliente/1.5.0' },
    );
    expect((await leer(m, c.id)).results).toHaveLength(1);
    await borrarCuenta({} as never, m.DB, { id: c.id, correo: 'x@ejemplo.com' } as never);
    expect((await leer(m, c.id)).results).toHaveLength(0);
  });
});
