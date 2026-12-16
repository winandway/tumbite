import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { medidorDeLecturas } from './pruebas/lecturas';

/**
 * C-ATENDER-SIN-HISTORIAL (F0-3, 16 dic 2026) — todos los países. Atender a una persona no lee los
 * viajes de las demás: con miles de viajes guardados de otra gente, un viaje entero (pedir, aceptar,
 * una vuelta de cada app, llegar, iniciar y terminar) no recorre el historial de `operaciones` ni de
 * `viajes`. Lo cuidan los índices de los viajes de una persona y de los viajes vivos (`esquema.ts`).
 * Una consulta nueva que recorra el historial pone esta prueba en rojo.
 */
afterEach(() => vi.unstubAllGlobals());

const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
/** Los viajes de otras personas que se guardan antes de medir. */
const VIAJES_GUARDADOS = 3000;

/** Lo que pide el Driver conectado en cada vuelta (el orden de su pantalla de inicio). */
const RUTAS_CONDUCTOR = [
  '/datos/conductor/panel-servicios',
  '/datos/v1/flex/conductor/rutas',
  '/datos/repartidor/estado',
  '/datos/repartidor/ofertas',
  '/datos/conductor/operaciones/actual',
  '/datos/conductor/operaciones/ofertas',
  '/datos/billetera',
];

/** Enciende Carro en la ciudad de prueba con su tarifa y deja un conductor libre al lado. */
async function mundoConCarro(m: ReturnType<typeof mundo>) {
  const admin = await m.cuenta('admin', 'Soporte Escala');
  const cliente = await m.cuenta('cliente', 'Pasajera Escala');
  for (const ruta of [
    '/datos/admin/servicios/carro',
    '/datos/admin/servicios/carro/zonas/US-FL-MIAMI',
  ])
    await m.llamar('PUT', ruta, { estado: 'disponible' }, admin.token);
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'carro',
      zona: 'US-FL-MIAMI',
      tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  const cond = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
  return { cliente, cond };
}

async function pedirViaje(m: ReturnType<typeof mundo>, token: string) {
  const cot = (
    await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
      token,
    )
  ).datos.cotizacion;
  const r = await m.llamar(
    'POST',
    '/datos/viajes',
    { cotizacionId: cot.id, metodoPago: 'efectivo' },
    token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBeLessThan(300);
  return r.datos.viaje.id as string;
}

/** Copia un viaje terminado `VIAJES_GUARDADOS` veces, repartido entre otras mil personas. */
async function guardarViajesDeOtros(db: D1Database, modelo: string) {
  const serie = (n: number) =>
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${n})`;
  await db
    .prepare(
      `${serie(1000)} INSERT INTO usuarios (id, correo, nombre, rol, clave_hash)
         SELECT 'otra-' || i, 'otra' || i || '@ejemplo.com', 'Persona ' || i, 'cliente', 'x' FROM n`,
    )
    .run();
  const copiar = async (tabla: string, cambios: Record<string, string>) => {
    const { results } = await db
      .prepare('SELECT name FROM pragma_table_info(?)')
      .bind(tabla)
      .all<{ name: string }>();
    const columnas = results.map((c) => c.name);
    const llave = tabla === 'viajes' ? 'operacion_id' : 'id';
    await db
      .prepare(
        `${serie(VIAJES_GUARDADOS)} INSERT INTO ${tabla} (${columnas.join(', ')})
           SELECT ${columnas.map((c) => cambios[c] ?? `t.${c}`).join(', ')} FROM n, ${tabla} t WHERE t.${llave} = ?`,
      )
      .bind(modelo)
      .run();
  };
  await copiar('operaciones', {
    id: "'vieja-' || n.i",
    cliente_id: "'otra-' || (1 + n.i % 1000)",
    conductor_id: "'otra-' || (1 + (n.i + 500) % 1000)",
    vehiculo_id: 'NULL',
    creado_en: "datetime('now', '-' || (n.i % 40) || ' days', '-1 hour')",
  });
  await copiar('viajes', { operacion_id: "'vieja-' || n.i" });
}

describe('C-ATENDER-SIN-HISTORIAL · atender a una persona no lee los viajes de las demás', () => {
  it('con miles de viajes guardados, un viaje entero no recorre el historial de nadie', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    let medidor!: ReturnType<typeof medidorDeLecturas>;
    const m = mundo(
      {},
      { host: 'staging.tumbite.com', envolver: (db) => (medidor = medidorDeLecturas(db)).db },
    );
    await m.llamar('GET', '/datos/version');
    const { cliente, cond } = await mundoConCarro(m);
    /** Un viaje entero, con una vuelta de cada app en medio. */
    const viajeEntero = async () => {
      const id = await pedirViaje(m, cliente.token);
      expect(await cond.paso(id, 'aceptar')).toBe(200);
      for (const r of RUTAS_CONDUCTOR) await m.llamar('GET', r, undefined, cond.token);
      const { viaje: v } = (await m.llamar('GET', `/datos/viajes/${id}`, undefined, cliente.token))
        .datos;
      expect(await cond.paso(id, 'llegue')).toBe(200);
      expect(await cond.paso(id, 'iniciar', { pin: v.pin })).toBe(200);
      expect(await cond.paso(id, 'terminar')).toBe(200);
      return id;
    };
    await guardarViajesDeOtros(m.DB, await viajeEntero());
    /** Las consultas que leen al menos la cuarta parte de los viajes guardados. */
    const leenElHistorial = async (hacer: () => Promise<unknown>) => {
      const { lecturas } = await medidor.medir(hacer);
      return [
        ...new Set(
          lecturas
            .filter((l) =>
              l.escaneos.some((e) => {
                const [, tabla, filas] = /^(\w+).*\((\d+)\)$/.exec(e) ?? [];
                return (
                  ['operaciones', 'viajes'].includes(tabla ?? '') &&
                  Number(filas) >= VIAJES_GUARDADOS / 4
                );
              }),
            )
            .map((l) => l.sql.replace(/\s+/g, ' ').slice(0, 200)),
        ),
      ];
    };

    // La vara sirve: una consulta que sí recorre todos los viajes se ve.
    const mala = () => medidor.db.prepare('SELECT COUNT(*) FROM viajes WHERE pasajeros = 9').all();
    expect(await leenElHistorial(mala)).toHaveLength(1);

    expect(await leenElHistorial(viajeEntero)).toEqual([]);
  }, 120_000);
});
