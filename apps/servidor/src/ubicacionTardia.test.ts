import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { desconectarSinUbicacion } from './conectadosReales';

/**
 * C-UBICACION-TARDIA (30 dic 2026, emergencia de Venezuela; todos los países · servidor): la lectura que
 * Android entrega tarde se guarda con su hora verdadera. Antes se botaba y el conductor desaparecía.
 */
const AQUI = { lat: 10.18, lng: -67.99, precision: 12 };
const MIN = 60_000;

async function conductor(hace = '-15 minutes') {
  const m = mundo();
  const rep = await m.cuenta('repartidor', 'Repartidor Prueba');
  await m.llamar('GET', '/datos/repartidor/estado', undefined, rep.token);
  await m.DB.prepare(
    "UPDATE repartidores SET conectado = 1, lat = ?, lng = ?, ubicacion_en = datetime('now', ?) WHERE usuario_id = ?",
  )
    .bind(AQUI.lat, AQUI.lng, hace, rep.id)
    .run();
  const mandar = (d: object) =>
    m.llamar('POST', '/datos/repartidor/ubicacion', { ...AQUI, ...d }, rep.token);
  const ficha = async () =>
    (await m.DB.prepare(
      `SELECT lat, conectado, ROUND((julianday('now') - julianday(ubicacion_en)) * 1440) AS edad
         FROM repartidores WHERE usuario_id = ?`,
    )
      .bind(rep.id)
      .first<{ lat: number; conectado: number; edad: number }>())!;
  return { m, rep, mandar, ficha };
}

describe('C-UBICACION-TARDIA', () => {
  it('conectado y libre: la lectura de hace 4 minutos se guarda con su hora, no con la de ahora', async () => {
    const { mandar, ficha } = await conductor();
    const r = await mandar({ lat: AQUI.lat + 0.004, edadMs: 4 * MIN });
    expect(r.datos).toMatchObject({ ok: true, lecturaVieja: true, guardado: true });
    expect(await ficha()).toMatchObject({ lat: AQUI.lat + 0.004, edad: 4 });
  });

  it('también llega por el lote que se guardó sin internet', async () => {
    const { m, rep, ficha } = await conductor();
    const r = await m.llamar(
      'POST',
      '/datos/repartidor/ubicaciones',
      {
        puntos: [
          { ...AQUI, edadMs: 6 * MIN },
          { ...AQUI, edadMs: 5 * MIN },
        ],
      },
      rep.token,
    );
    expect(r.datos).toMatchObject({ guardado: true, recibidos: 2 });
    expect((await ficha()).edad).toBe(5);
  });

  it('un teléfono que entrega siempre tarde no se desconecta solo a las dos horas', async () => {
    const { m, mandar, ficha } = await conductor('-119 minutes');
    await mandar({ edadMs: 10 * MIN });
    await m.DB.prepare(
      "UPDATE repartidores SET ubicacion_en = datetime(ubicacion_en, '-2 minutes')",
    ).run();
    await desconectarSinUbicacion({ DB: m.DB } as never, m.DB);
    expect((await ficha()).conectado).toBe(1);
  });

  it('más vieja que lo que acepta el reparto (20 minutos): no se guarda', async () => {
    const { mandar, ficha } = await conductor('-60 minutes');
    expect((await mandar({ edadMs: 21 * MIN })).datos.guardado).toBe(false);
    expect((await ficha()).edad).toBe(60);
  });

  it('nunca retrocede ni escribe por menos de 90 segundos de novedad', async () => {
    const { mandar, ficha } = await conductor('-3 minutes');
    expect((await mandar({ edadMs: 8 * MIN })).datos.guardado).toBe(false);
    expect((await mandar({ edadMs: 2 * MIN })).datos.guardado).toBe(false);
    expect((await ficha()).edad).toBe(3);
  });

  it('desconectado: no se guarda', async () => {
    const { m, mandar, ficha } = await conductor();
    await m.DB.prepare('UPDATE repartidores SET conectado = 0').run();
    expect((await mandar({ edadMs: 4 * MIN })).datos.guardado).toBe(false);
    expect((await ficha()).edad).toBe(15);
  });

  it('con trabajo en curso: igual que siempre, el cliente no recibe un punto atrasado', async () => {
    const { m, rep, mandar, ficha } = await conductor();
    await m.DB.prepare(
      "INSERT INTO conductor_ocupacion (conductor_id, tipo, pedidos) VALUES (?, 'comida', 1)",
    )
      .bind(rep.id)
      .run();
    expect((await mandar({ edadMs: 4 * MIN })).datos.guardado).toBe(false);
    expect((await ficha()).edad).toBe(15);
  });

  it('un salto imposible tampoco entra por esta puerta', async () => {
    const { mandar, ficha } = await conductor('-6 minutes');
    expect((await mandar({ lat: AQUI.lat + 3, edadMs: 4 * MIN })).datos.guardado).toBe(false);
    expect((await ficha()).edad).toBe(6);
  });

  it('si acepta un viaje en ese mismo instante, el punto atrasado no se escribe', async () => {
    const { m, rep, mandar, ficha } = await conductor();
    const preparar = m.DB.prepare.bind(m.DB);
    // El viaje entra justo DESPUÉS de mirar si estaba libre y antes de escribir la posición.
    m.DB.prepare = ((sql: string) => {
      if (!sql.includes('UPDATE repartidores SET lat = ?1')) return preparar(sql);
      const p = preparar(sql);
      return {
        bind: (...v: unknown[]) => ({
          run: async () => {
            await preparar(
              "INSERT INTO conductor_ocupacion (conductor_id, tipo, pedidos) VALUES (?, 'comida', 1)",
            )
              .bind(rep.id)
              .run();
            return p.bind(...v).run();
          },
        }),
      } as never;
    }) as typeof m.DB.prepare;
    expect((await mandar({ edadMs: 4 * MIN })).datos.guardado).toBe(false);
    m.DB.prepare = preparar;
    expect((await ficha()).edad).toBe(15);
  });

  it('quieto en el mismo sitio: solo toca la posición y la hora, no los índices', async () => {
    const { m, mandar } = await conductor();
    await mandar({ edadMs: 8 * MIN });
    const vistas: string[] = [];
    const preparar = m.DB.prepare.bind(m.DB);
    m.DB.prepare = ((sql: string) => {
      vistas.push(sql);
      return preparar(sql);
    }) as typeof m.DB.prepare;
    expect((await mandar({ edadMs: 4 * MIN })).datos.guardado).toBe(true);
    const escrita = vistas.filter((x) => x.includes('UPDATE repartidores SET lat = ?1'));
    expect(escrita).toHaveLength(1);
    expect(escrita[0]).not.toContain('geohash');
  });
});
