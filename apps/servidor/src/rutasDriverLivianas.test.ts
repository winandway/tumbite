import { afterEach, describe, expect, it, vi } from 'vitest';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';
import { medidorDeLecturas, sembrarVolumen } from './pruebas/lecturas';
import { forzarMemoriaCorta } from './memoriaCorta';

afterEach(() => {
  vi.unstubAllGlobals();
  forzarMemoriaCorta(null);
});

async function escenario() {
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
  let medidor!: ReturnType<typeof medidorDeLecturas>;
  const m = mundo(
    { STRIPE_SECRET_KEY: 'sk_test_x' },
    { host: 'staging.tumbite.com', envolver: (db) => (medidor = medidorDeLecturas(db)).db },
  );
  await sembrarVolumen(m.DB);
  await m.llamar('GET', '/datos/version');
  const dueno = await m.cuenta('restaurante');
  const admin = await m.cuenta('admin', 'Soporte Livianas');
  const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
  await m.llamar(
    'PATCH',
    `/datos/admin/restaurantes/${r.datos.restaurante.id}`,
    { estado: 'aprobado' },
    admin.token,
  );
  const rep = await m.cuenta('repartidor', 'Repartidor Livianas');
  await m.DB.prepare(
    "INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id) VALUES (?, 1, 25.77, -80.19, datetime('now'), 'US-FL-MIAMI')",
  )
    .bind(rep.id)
    .run();
  return { m, medidor, rep };
}

/**
 * C-DRIVER-LIVIANO (16 dic 2026, emergencia por base saturada) — todos los países. Las dos rutas que
 * el Driver pregunta cada pocos segundos, medidas en la segunda petición de un mismo conductor (la de
 * régimen). Sobre C-MENOS-LLAMADAS (que ya juntó las llamadas en lotes), panel-servicios pasaba de
 * 17 consultas y 862 filas (medida pesimista con el volumen sembrado) a 15 consultas y menos de 250 filas. El
 * estado queda en 11 consultas y sin ninguna escritura. Lo personal (conectado, habilitaciones,
 * pedidos, saldo) se sigue leyendo siempre.
 */
describe('C-DRIVER-LIVIANO', () => {
  it('el estado y el panel de servicios del Driver hacen menos consultas en régimen', async () => {
    const { m, medidor, rep } = await escenario();
    forzarMemoriaCorta(true);
    const medir = async (ruta: string) => {
      await m.llamar('GET', ruta, undefined, rep.token);
      const r = await medidor.medir(async () => {
        const x = await m.llamar('GET', ruta, undefined, rep.token);
        expect(x.estado).toBe(200);
        return x;
      });
      return { consultas: r.lecturas.length, filas: r.total, sql: r.lecturas.map((l) => l.sql) };
    };
    const estado = await medir('/datos/repartidor/estado');
    expect(estado.consultas, estado.sql.join('\n')).toBeLessThanOrEqual(11);
    expect(estado.sql.some((q) => /INSERT|UPDATE/i.test(q))).toBe(false);
    const panel = await medir('/datos/conductor/panel-servicios');
    expect(panel.consultas, panel.sql.join('\n')).toBeLessThanOrEqual(15);
    expect(panel.filas).toBeLessThan(250);
  });

  it('un conductor nuevo sigue naciendo con su ficha en la primera petición', async () => {
    const { m, rep } = await escenario();
    forzarMemoriaCorta(true);
    const nuevo = await m.cuenta('repartidor', 'Repartidor Recien Llegado');
    const r = await m.llamar('GET', '/datos/repartidor/estado', undefined, nuevo.token);
    expect(r.estado).toBe(200);
    const fila = await m.DB.prepare('SELECT 1 AS si FROM repartidores WHERE usuario_id = ?')
      .bind(nuevo.id)
      .first();
    expect(fila).not.toBeNull();
    expect(rep.id).not.toBe(nuevo.id);
  });
});

describe('C-DRIVER-LIVIANO · memoria corta', () => {
  it('un «no» no se guarda: la siguiente pregunta vuelve a leer', async () => {
    const { recordar } = await import('./memoriaCorta');
    forzarMemoriaCorta(true);
    let lecturas = 0;
    const leer = async () => ++lecturas > 1;
    expect(await recordar('prueba:no', leer, undefined, (v) => v)).toBe(false);
    expect(await recordar('prueba:no', leer, undefined, (v) => v)).toBe(true);
    expect(await recordar('prueba:no', leer, undefined, (v) => v)).toBe(true);
    expect(lecturas).toBe(2);
  });
});

describe('C-DRIVER-MEMORIA-POR-CONDUCTOR', () => {
  it('lo pesado del panel de servicios se lee de la base 1 vez cada 30 s por conductor, y se relee en el acto si él escribe', async () => {
    const { m, medidor, rep } = await escenario();
    forzarMemoriaCorta(true);
    const consultas = async () =>
      (
        await medidor.medir(async () => {
          const x = await m.llamar('GET', '/datos/conductor/panel-servicios', undefined, rep.token);
          expect(x.estado).toBe(200);
        })
      ).lecturas.filter((l) => !/FROM sesiones|usuario_papeles/.test(l.sql)).length;
    expect(await consultas()).toBeGreaterThan(5);
    // Los siguientes sondeos (cada 5 s en la app) solo leen lo que cambia desde afuera (conectado, lo
    // que lleva, el bloque de Flex): pocas consultas, nunca las de sus servicios.
    for (let i = 0; i < 5; i++) expect(await consultas()).toBeLessThanOrEqual(5);
    // Su ubicación (cada pocos segundos) no lo olvida: si no, no se ahorraría nada.
    await m.llamar('POST', '/datos/repartidor/ubicacion', { lat: 25.771, lng: -80.191 }, rep.token);
    expect(await consultas()).toBeLessThanOrEqual(5);
    // Cualquier otra escritura suya lo olvida: el siguiente se lee de nuevo.
    await m.llamar(
      'POST',
      '/datos/conductor/zona-por-ubicacion',
      { lat: 25.771, lng: -80.191 },
      rep.token,
    );
    expect(await consultas()).toBeGreaterThan(5);
  });

  it('lo que cambia desde afuera (lo que lleva) se ve en el acto, aunque lo pesado esté en memoria', async () => {
    const { m, rep } = await escenario();
    forzarMemoriaCorta(true);
    const panel = async () =>
      (await m.llamar('GET', '/datos/conductor/panel-servicios', undefined, rep.token)).datos as {
        lleva: unknown;
      };
    expect((await panel()).lleva).toBeNull();
    await m.DB.prepare(
      "INSERT INTO conductor_ocupacion (conductor_id, tipo, pedidos) VALUES (?, 'comida', 1)",
    )
      .bind(rep.id)
      .run();
    expect((await panel()).lleva).not.toBeNull();
  });
});
