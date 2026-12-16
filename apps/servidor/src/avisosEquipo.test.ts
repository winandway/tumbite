import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { correosEquipo, smsEquipo } from './avisosEquipo';
import { medidorDeLecturas, sembrarVolumen } from './pruebas/lecturas';

// C-AVISOS-EQUIPO: cada quien elige sus avisos, pero el canario nunca se apaga y nunca queda nadie.
describe('C-AVISOS-EQUIPO', () => {
  it('sumarse, salirse, el canario fijo y nunca sin destinatarios', async () => {
    const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' });
    const dueno = await m.cuenta('admin', 'Soporte Dueño');
    const ayuda = await m.cuenta('admin', 'Soporte Ayuda');
    for (const [id, correo] of [
      [dueno.id, 'dueno@ejemplo.com'],
      [ayuda.id, 'ayuda@ejemplo.com'],
    ] as const)
      await m.DB.prepare('UPDATE usuarios SET correo = ? WHERE id = ?').bind(correo, id).run();
    const env = { DB: m.DB, ADMIN_CORREOS: 'dueno@ejemplo.com' } as never;
    expect(await correosEquipo(env, 'pedidos')).toEqual(['dueno@ejemplo.com']);
    // Ayuda se suma a pedidos.
    expect(
      (
        await m.llamar(
          'PUT',
          '/datos/admin/mis-avisos',
          { tipo: 'pedidos', activo: true },
          ayuda.token,
        )
      ).estado,
    ).toBe(200);
    expect((await correosEquipo(env, 'pedidos')).sort()).toEqual([
      'ayuda@ejemplo.com',
      'dueno@ejemplo.com',
    ]);
    // El dueño se sale de pedidos: le llega a Ayuda.
    await m.llamar(
      'PUT',
      '/datos/admin/mis-avisos',
      { tipo: 'pedidos', activo: false },
      dueno.token,
    );
    expect(await correosEquipo(env, 'pedidos')).toEqual(['ayuda@ejemplo.com']);
    // El dueño se sale del canario: igual le llega.
    await m.llamar(
      'PUT',
      '/datos/admin/mis-avisos',
      { tipo: 'sistema', activo: false },
      dueno.token,
    );
    expect(await correosEquipo(env, 'sistema')).toEqual(['dueno@ejemplo.com']);
    // Si todos se salen de dinero, vuelve a la lista fija.
    await m.llamar(
      'PUT',
      '/datos/admin/mis-avisos',
      { tipo: 'dinero', activo: false },
      dueno.token,
    );
    expect(await correosEquipo(env, 'dinero')).toEqual(['dueno@ejemplo.com']);
    const mios = await m.llamar('GET', '/datos/admin/mis-avisos', undefined, dueno.token);
    expect(mios.datos.avisos).toEqual(
      expect.arrayContaining([
        { tipo: 'pedidos', activo: false, fijo: false },
        { tipo: 'sistema', activo: false, fijo: true },
      ]),
    );
  });

  it('C-AVISOS-EQUIPO-LECTURAS: con la base de volumen, saber a quién avisar lee unas pocas filas', async () => {
    // Antes: recorría todos los administradores activos (índice de rol) y buscaba la preferencia de
    // cada uno, 3.734 filas por aviso. Ahora empieza por las preferencias y busca cada cuenta por su clave.
    let medidor!: ReturnType<typeof medidorDeLecturas>;
    const m = mundo(
      { ADMIN_CORREOS: 'dueno@ejemplo.com' },
      { envolver: (db) => (medidor = medidorDeLecturas(db)).db },
    );
    await sembrarVolumen(m.DB);
    // Con estadísticas (como queda la base tras su mantenimiento), SQLite elegía el índice de rol.
    await m.DB.exec('ANALYZE');
    const env = { DB: medidor.db, ADMIN_CORREOS: 'dueno@ejemplo.com' } as never;
    const r = await medidor.medir(() => correosEquipo(env, 'dinero'));
    expect(r.resultado).toEqual(['dueno@ejemplo.com']);
    expect(r.total, JSON.stringify(r.lecturas)).toBeLessThan(200);
  });

  it('C-AVISOS-EQUIPO-LECTURAS: con la base de volumen, buscar el teléfono del equipo para el SMS lee unas pocas filas', async () => {
    // Antes: `LOWER(correo) IN (…)` no usaba el índice del correo y recorría a todos los
    // administradores activos en cada SMS al equipo (el vigilante de la tasa manda uno por turno).
    let medidor!: ReturnType<typeof medidorDeLecturas>;
    const m = mundo(
      { ADMIN_CORREOS: 'dueno@ejemplo.com' },
      { envolver: (db) => (medidor = medidorDeLecturas(db)).db },
    );
    await sembrarVolumen(m.DB);
    const dueno = await m.cuenta('admin', 'Soporte Dueño');
    await m.DB.prepare('UPDATE usuarios SET correo = ?, telefono = ? WHERE id = ?')
      .bind('Dueno@Ejemplo.com', '+584140000000', dueno.id)
      .run();
    await m.DB.exec('ANALYZE');
    const env = { DB: medidor.db, ADMIN_CORREOS: 'dueno@ejemplo.com' } as never;
    const sql: string[] = [];
    const db = new Proxy(medidor.db, {
      get(t, p) {
        if (p === 'prepare')
          return (q: string) => {
            sql.push(q);
            return t.prepare(q);
          };
        const v = Reflect.get(t, p, t) as unknown;
        return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(t) : v;
      },
    });
    // Sin SMS encendido no sale nada, pero la búsqueda de teléfonos sí corre (y encuentra al dueño
    // aunque su correo tenga mayúsculas).
    const r = await medidor.medir(() =>
      smsEquipo({ ...(env as object), DB: db } as never, 'sistema', 'prueba'),
    );
    const telefonos = sql.find((q) => q.includes('json_each'));
    expect(telefonos).toBeTruthy();
    const filas = await m.DB.prepare(telefonos!)
      .bind(JSON.stringify(['dueno@ejemplo.com']))
      .all<{ id: string }>();
    expect(filas.results.map((f) => f.id)).toEqual([dueno.id]);
    expect(r.total, JSON.stringify(r.lecturas)).toBeLessThan(200);
  });
});
