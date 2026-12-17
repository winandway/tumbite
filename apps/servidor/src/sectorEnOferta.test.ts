import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { MARCA_SEMILLA_SECTORES, sembrarTabuladorSectores } from './tabuladorSectores';
import {
  TABULADOR_GUAYANA_8DIC,
  ZONA_GUAYANA_SECTORES as GUAYANA,
} from './tabuladorSectoresGuayana';
import {
  TOPE_GOOGLE_SECTOR_DIA,
  barrioDeLugares,
  celdaDe,
  ciudadDelPunto,
  guardarSectoresDelViaje,
  olvidarSectores,
} from './sectorPunto';

/**
 * C-SECTOR-EN-OFERTA (16 dic 2026, Richard por Gerencia) — todos los países; Ciudad Guayana con detalle.
 * En San Félix hay barrios donde los conductores no entran en diciembre y la oferta solo decía lo que
 * escribió el cliente («C. Guanipa, Ciudad Guayana 8050»). Ahora cada punto lleva su ciudad y su sector
 * sacados del punto del mapa: lugar propio cercano, sector del tabulador, barrio de Google (guardado y
 * con tope) o la ciudad sola. Se guarda con el viaje y viaja en la oferta y en el viaje activo con
 * campos nuevos (las apps viejas no los leen). En ROJO antes del cambio: no existían ni la pieza ni los
 * campos.
 */
const LLAVE = 'llave-de-google-de-prueba-123456';
const sector = (nombre: string) => {
  const s = TABULADOR_GUAYANA_8DIC.find((x) => x.nombre === nombre);
  if (!s) throw new Error(`no está ${nombre}`);
  return { lat: s.lat + 0.0008, lng: s.lng - 0.0006, direccion: 'C. Guanipa, Ciudad Guayana 8050' };
};
/** Un punto de San Félix lejos de todo sector del tabulador (al este, por Chirica arriba). */
const SIN_SECTOR = { lat: 8.392, lng: -62.585, direccion: 'Guayana City 8050' };

let llamadasGoogle = 0;
function googleDa(barrio: string | null) {
  llamadasGoogle = 0;
  vi.stubGlobal('fetch', async (url: string) => {
    const u = String(url);
    if (u.includes('places:searchNearby')) {
      llamadasGoogle++;
      return Response.json({
        places: [
          { addressComponents: [{ longText: 'Ciudad Guayana', types: ['locality', 'political'] }] },
          {
            addressComponents: [
              { longText: 'Calle Principal de Barrio "El Tubo"', types: ['route'] },
              ...(barrio
                ? [{ longText: barrio, types: ['sublocality_level_1', 'sublocality'] }]
                : []),
              { longText: 'Ciudad Guayana', types: ['locality', 'political'] },
            ],
          },
        ],
      });
    }
    return new Response('{}', { status: 200 });
  });
}

beforeEach(() => olvidarSectores());
afterEach(() => vi.unstubAllGlobals());

async function escenario(conLlave = true) {
  const m = mundo(conLlave ? { GOOGLE_PLACES_KEY: LLAVE } : {}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajera Guayana');
  await m.DB.prepare(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES (?, 'Puerto Ordaz y San Félix (Ciudad Guayana)', 'VE', 'USD', 'America/Caracas', 8.296, -62.711, 30, 1)`,
  )
    .bind(GUAYANA)
    .run();
  await m.llamar('PUT', '/datos/admin/servicios/moto', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    `/datos/admin/servicios/moto/zonas/${GUAYANA}`,
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'moto',
      zona: GUAYANA,
      tarifa: { base: 50, porKm: 22, porMinuto: 3, minimo: 100 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  await m.DB.prepare('DELETE FROM config WHERE clave = ?').bind(MARCA_SEMILLA_SECTORES).run();
  await m.DB.prepare('DELETE FROM lugares_propios').run();
  await m.DB.prepare('DELETE FROM rutas_precio_zona WHERE zona_id = ?').bind(GUAYANA).run();
  await sembrarTabuladorSectores(m.DB);
  const env = { DB: m.DB, ...m.extra } as unknown as Env;
  const pedir = async (
    origen: { lat: number; lng: number; direccion: string },
    destino: { lat: number; lng: number; direccion: string },
    quien = cliente,
  ) => {
    const q = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen, destino },
      quien.token,
    );
    expect(q.estado, JSON.stringify(q.datos)).toBe(201);
    const r = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: q.datos.cotizacion.id, metodoPago: 'efectivo' },
      quien.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    return r.datos.viaje.id as string;
  };
  const guardado = async (id: string) =>
    JSON.parse(
      (
        await m.DB.prepare('SELECT sectores_json FROM viajes WHERE operacion_id = ?')
          .bind(id)
          .first<{ sectores_json: string | null }>()
      )?.sectores_json ?? 'null',
    ) as {
      origen: { ciudad: string | null; sector: string | null; fuente: string };
      destino: { ciudad: string | null; sector: string | null; fuente: string };
      paradas: unknown[];
    } | null;
  return { m, env, admin, cliente, pedir, guardado };
}

describe('C-SECTOR-EN-OFERTA · la ciudad del punto (Puerto Ordaz o San Félix, por el río Caroní)', () => {
  it('cada sector del tabulador cae del lado del río que le corresponde', () => {
    const lado = (n: string) => ciudadDelPunto(GUAYANA, null, sector(n)).ciudad;
    for (const n of [
      'Alta Vista',
      'Castillito',
      'Cachamay',
      'Unare II',
      'Core 8',
      '338',
      'Villa Bahía',
    ])
      expect(lado(n), n).toBe('Puerto Ordaz');
    for (const n of ['San Félix centro', 'El Roble', 'Dalla Costa', 'Moscú', 'Chirica', 'Guaiparo'])
      expect(lado(n), n).toBe('San Félix');
    // Upata no es ni lo uno ni lo otro: sale con su propio nombre.
    expect(lado('Upata')).toBeNull();
    // Una zona sin partes cargadas usa su nombre, sin lo que va entre paréntesis.
    expect(ciudadDelPunto('US-MI-NOVI', 'Novi (pruebas)', { lat: 42.48, lng: -83.47 }).ciudad).toBe(
      'Novi',
    );
  });

  it('de Google toma el barrio más fino del lugar más cercano que lo trae', () => {
    expect(
      barrioDeLugares([
        { addressComponents: [{ longText: 'Ciudad Guayana', types: ['locality'] }] },
        {
          addressComponents: [
            { longText: 'Jose Tadeo Monagas', types: ['sublocality_level_1'] },
            { longText: 'El Tubo', types: ['neighborhood'] },
          ],
        },
      ]),
    ).toEqual({ barrio: 'El Tubo', localidad: 'Ciudad Guayana' });
    expect(barrioDeLugares([])).toEqual({ barrio: null, localidad: null });
  });
});

describe('C-SECTOR-EN-OFERTA · el sector sale del punto del mapa y se guarda con el viaje', () => {
  it('de Alta Vista a El Roble: «Puerto Ordaz · Alta Vista» y «San Félix · El Roble», sin llamar a Google', async () => {
    googleDa('No debería usarse');
    const { pedir, guardado } = await escenario();
    const id = await pedir(sector('Alta Vista'), sector('El Roble'));
    const s = await guardado(id);
    expect(s?.origen).toMatchObject({
      ciudad: 'Puerto Ordaz',
      sector: 'Alta Vista',
      fuente: 'tabulador',
    });
    expect(s?.destino).toMatchObject({
      ciudad: 'San Félix',
      sector: 'El Roble',
      fuente: 'tabulador',
    });
    expect(llamadasGoogle).toBe(0);
  });

  it('un lugar propio a menos de 400 m manda sobre el sector grande del tabulador', async () => {
    googleDa(null);
    const { m, pedir, guardado } = await escenario();
    const roble = sector('El Roble');
    await m.DB.prepare(
      "INSERT INTO lugares_propios (id, zona_id, nombre, lat, lng) VALUES ('lp-tubo', ?, 'El Tubo', ?, ?)",
    )
      .bind(GUAYANA, roble.lat + 0.002, roble.lng)
      .run();
    const id = await pedir(sector('Alta Vista'), roble);
    expect((await guardado(id))?.destino).toMatchObject({
      ciudad: 'San Félix',
      sector: 'El Tubo',
      fuente: 'lugar',
    });
  });

  it('fuera de todo sector usa el barrio de Google, lo guarda por celda y no lo paga dos veces', async () => {
    googleDa('Jose Tadeo Monagas');
    const { m, pedir, guardado } = await escenario();
    const id = await pedir(sector('Alta Vista'), SIN_SECTOR);
    expect((await guardado(id))?.destino).toMatchObject({
      ciudad: 'San Félix',
      sector: 'Jose Tadeo Monagas',
      fuente: 'google',
    });
    expect(llamadasGoogle).toBe(1);
    const fila = await m.DB.prepare('SELECT sector FROM sectores_google WHERE celda = ?')
      .bind(celdaDe(SIN_SECTOR))
      .first<{ sector: string }>();
    expect(fila?.sector).toBe('Jose Tadeo Monagas');
    // Otro viaje al mismo punto (otra pasajera): lo guardado, sin llamar otra vez.
    const otra = await m.cuenta('cliente', 'Otra Pasajera');
    const otro = await pedir(
      sector('Alta Vista'),
      { ...SIN_SECTOR, lat: SIN_SECTOR.lat + 0.0001 },
      otra,
    );
    expect((await guardado(otro))?.destino.sector).toBe('Jose Tadeo Monagas');
    expect(llamadasGoogle).toBe(1);
  });

  it('con el tope del día alcanzado, o sin llave, no llama a Google: sale la ciudad sola', async () => {
    googleDa('No debería usarse');
    const { m, env, pedir, guardado } = await escenario();
    for (let i = 0; i < TOPE_GOOGLE_SECTOR_DIA; i++)
      await m.DB.prepare("INSERT INTO sectores_google (celda, zona_id) VALUES (?, 'X')")
        .bind(`tope-${i}`)
        .run();
    const id = await pedir(sector('Alta Vista'), SIN_SECTOR);
    expect((await guardado(id))?.destino).toMatchObject({
      ciudad: 'San Félix',
      sector: null,
      fuente: 'ciudad',
    });
    await m.DB.prepare('DELETE FROM sectores_google').run();
    await guardarSectoresDelViaje({ ...env, GOOGLE_PLACES_KEY: undefined }, m.DB, id);
    expect((await guardado(id))?.destino.fuente).toBe('ciudad');
    expect(llamadasGoogle).toBe(0);
  });
});

describe('C-SECTOR-EN-OFERTA · la oferta y el viaje activo lo dicen (campos nuevos)', () => {
  it('la oferta trae origenSector y destinoSector, aunque el viaje sea de antes (sin guardar)', async () => {
    googleDa(null);
    const { m, env, pedir } = await escenario();
    const c = await conductorDeMoto(m, sector('Alta Vista'), GUAYANA);
    const id = await pedir(sector('Alta Vista'), sector('El Roble'));
    // Puede que el reparto le haya dado la oferta a otro: se le da a este a mano.
    await m.DB.prepare('DELETE FROM ofertas_operacion WHERE operacion_id = ?').bind(id).run();
    await m.DB.prepare(
      `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, ganancia_centavos, estado, expira_en)
       VALUES (?, ?, ?, 500, 'ofrecida', datetime('now', '+30 seconds'))`,
    )
      .bind(id, c.id, c.vehiculo)
      .run();
    const leer = async () =>
      (
        (await m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, c.token)).datos
          .ofertas as {
          operacionId: string;
          origenSector: unknown;
          destinoSector: unknown;
          origen: string;
        }[]
      ).find((o) => o.operacionId === id);
    const o = await leer();
    expect(o?.origenSector).toEqual({ ciudad: 'Puerto Ordaz', sector: 'Alta Vista' });
    expect(o?.destinoSector).toEqual({ ciudad: 'San Félix', sector: 'El Roble' });
    // La dirección escrita sigue igual (las apps viejas la siguen mostrando).
    expect(o?.origen).toBe('C. Guanipa, Ciudad Guayana 8050');
    // Un viaje de antes del cambio (sin lo guardado) también lo trae, sin Google.
    await m.DB.prepare('UPDATE viajes SET sectores_json = NULL WHERE operacion_id = ?')
      .bind(id)
      .run();
    olvidarSectores();
    expect((await leer())?.destinoSector).toEqual({ ciudad: 'San Félix', sector: 'El Roble' });
    expect(llamadasGoogle).toBe(0);
    // Si el destino se movió (lo cambió el pasajero), lo guardado ya no vale: el sector del punto nuevo.
    await guardarSectoresDelViaje(env, m.DB, id);
    const moscu = sector('Moscú');
    await m.DB.prepare('UPDATE viajes SET destino_lat = ?, destino_lng = ? WHERE operacion_id = ?')
      .bind(moscu.lat, moscu.lng, id)
      .run();
    expect((await leer())?.destinoSector).toEqual({ ciudad: 'San Félix', sector: 'Moscú' });
  });

  it('el viaje activo del conductor trae lo mismo (Miami: la ciudad de la zona y el lugar propio)', async () => {
    googleDa(null);
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const cliente = await m.cuenta('cliente', 'Paula Pasajera');
    const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: '100 SE 2nd St' };
    const DESTINO = { lat: 25.79, lng: -80.13, direccion: '500 Collins Ave' };
    await m.llamar('PUT', '/datos/admin/servicios/moto', { estado: 'disponible' }, admin.token);
    await m.llamar(
      'PUT',
      '/datos/admin/servicios/moto/zonas/US-FL-MIAMI',
      { estado: 'disponible' },
      admin.token,
    );
    await m.llamar(
      'POST',
      '/datos/admin/viajes/tarifas',
      {
        servicio: 'moto',
        zona: 'US-FL-MIAMI',
        tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800 },
        motivo: 'Tarifa de prueba',
      },
      admin.token,
    );
    await m.DB.prepare(
      "INSERT INTO lugares_propios (id, zona_id, nombre, lat, lng) VALUES ('lp-brickell', 'US-FL-MIAMI', 'Brickell', ?, ?)",
    )
      .bind(ORIGEN.lat + 0.001, ORIGEN.lng)
      .run();
    const c = await conductorDeMoto(m, ORIGEN);
    const q = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
      cliente.token,
    );
    const id = (
      await m.llamar(
        'POST',
        '/datos/viajes',
        { cotizacionId: q.datos.cotizacion.id, metodoPago: 'efectivo' },
        cliente.token,
      )
    ).datos.viaje.id as string;
    await m.DB.prepare('DELETE FROM ofertas_operacion WHERE operacion_id = ?').bind(id).run();
    await m.DB.prepare(
      `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, ganancia_centavos, estado, expira_en)
       VALUES (?, ?, ?, 500, 'ofrecida', datetime('now', '+30 seconds'))`,
    )
      .bind(id, c.id, c.vehiculo)
      .run();
    expect(await c.paso(id, 'aceptar')).toBe(200);
    const r = await m.llamar('GET', '/datos/conductor/operaciones/actual', undefined, c.token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const v = r.datos.operacion;
    const ciudad = (
      await m.DB.prepare("SELECT nombre FROM zonas WHERE id = 'US-FL-MIAMI'").first<{
        nombre: string;
      }>()
    )?.nombre.replace(/\s*\([^)]*\)\s*$/, '');
    expect(v.origen_sector).toEqual({ ciudad, sector: 'Brickell' });
    expect(v.destino_sector).toEqual({ ciudad, sector: null });
    expect(v.sectores_json).toBeUndefined();
  });
});
