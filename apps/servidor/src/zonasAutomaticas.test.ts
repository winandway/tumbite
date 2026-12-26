import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { abrirZonasDeConductores } from './zonasAutomaticas';

/**
 * C-ZONA-SE-ABRE-SOLA (6 dic 2026, Richard: «donde quiera que haya una moto, ya tiene que encenderse»).
 * Un repartidor en una ciudad sin zona dejaba esa ciudad apagada para siempre: los clientes no podían
 * pedir y la ciudad no aparecía en el panel.
 */
async function repartidorEn(m: ReturnType<typeof mundo>, ciudad: string, lat: number, lng: number) {
  const rep = await m.cuenta('repartidor', 'Conductor ' + ciudad);
  await m.DB.prepare(
    "UPDATE usuarios SET lugar_pais = 'VE', lugar_ciudad = ?, lugar_estado = 'ZUL', lugar_lat = ?, lugar_lng = ?, zona_id = NULL WHERE id = ?",
  )
    .bind(ciudad, lat, lng, rep.id)
    .run();
  return rep;
}

describe('C-ZONA-SE-ABRE-SOLA: la ciudad con repartidor se enciende sola', () => {
  it('crea la zona con su nombre, su país y encendida, y le pone la zona al repartidor', async () => {
    const m = mundo();
    await repartidorEn(m, 'Caja Seca', 9.15, -71.05);
    const { creadas } = await abrirZonasDeConductores(m.DB);
    expect(creadas.map((c) => c.nombre)).toContain('Caja Seca');
    const z = await m.DB.prepare(
      "SELECT id, pais, moneda, activa, radio_km FROM zonas WHERE lower(nombre) = 'caja seca'",
    ).first<{ id: string; pais: string; moneda: string; activa: number; radio_km: number }>();
    expect(z).toBeTruthy();
    expect(z!.pais).toBe('VE');
    expect(z!.moneda).toBe('USD');
    expect(Number(z!.activa)).toBe(1);
    const u = await m.DB.prepare('SELECT zona_id FROM usuarios WHERE nombre = ?')
      .bind('Conductor Caja Seca')
      .first<{ zona_id: string }>();
    expect(u?.zona_id).toBe(z!.id);
  });

  it('no crea dos veces la misma ciudad', async () => {
    const m = mundo();
    await repartidorEn(m, 'Nueva Bolivia', 9.15, -71.05);
    await abrirZonasDeConductores(m.DB);
    const otra = await abrirZonasDeConductores(m.DB);
    expect(otra.creadas).toEqual([]);
    const n = await m.DB.prepare(
      "SELECT count(*) AS n FROM zonas WHERE lower(nombre) = 'nueva bolivia'",
    ).first<{ n: number }>();
    expect(Number(n?.n)).toBe(1);
  });

  it('no mueve al repartidor que ya tiene una zona válida', async () => {
    const m = mundo();
    const z = await m.DB.prepare("SELECT id FROM zonas WHERE id = 'US-FL-MIAMI'").first<{
      id: string;
    }>();
    const rep = await m.cuenta('repartidor', 'Conductor Con Zona');
    await m.DB.prepare(
      "UPDATE usuarios SET lugar_pais = 'US', lugar_ciudad = 'Miami', lugar_lat = 25.76, lugar_lng = -80.19, zona_id = ? WHERE id = ?",
    )
      .bind(z!.id, rep.id)
      .run();
    await abrirZonasDeConductores(m.DB);
    const u = await m.DB.prepare('SELECT zona_id FROM usuarios WHERE id = ?')
      .bind(rep.id)
      .first<{ zona_id: string }>();
    expect(u?.zona_id).toBe(z!.id);
  });
});

/**
 * C-CARRO-EEUU (26 dic 2026): en Estados Unidos llevar pasajeros se regula por estado. Una ciudad que
 * se abre sola no hereda Carro de la ciudad vecina, aunque esa lo tenga encendido y con tarifa.
 */
describe('C-CARRO-EEUU: una ciudad automática de Estados Unidos no hereda pasajeros', () => {
  // La vecina se abre por la ruta real del panel, con su tarifa escrita (sitio de pruebas).
  async function vecinaConCarro(m: ReturnType<typeof mundo>, id: string) {
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const r = await m.llamar(
      'POST',
      '/datos/admin/viajes/ciudades',
      {
        servicio: 'carro',
        zona: {
          id,
          nombre: 'Ciudad vecina de ejemplo',
          lat: 42.4,
          lng: -83.4,
          radioKm: 12,
          zonaHoraria: 'America/New_York',
        },
        tarifa: { base: 300, porKm: 84, porMinuto: 28, minimo: 900 },
        motivo: 'Ciudad vecina con Carro',
      },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  }
  async function conductorEn(m: ReturnType<typeof mundo>, pais: string, ciudad: string) {
    const rep = await m.cuenta('repartidor', 'Conductor ' + ciudad);
    await m.DB.prepare(
      "UPDATE usuarios SET lugar_pais = ?, lugar_ciudad = ?, lugar_estado = 'EJ', lugar_lat = 41.5, lugar_lng = -81.7, zona_id = NULL WHERE id = ?",
    )
      .bind(pais, ciudad, rep.id)
      .run();
  }
  const carroEn = async (m: ReturnType<typeof mundo>, ciudad: string) => {
    const z = await m.DB.prepare('SELECT id FROM zonas WHERE lower(nombre) = ?')
      .bind(ciudad.toLowerCase())
      .first<{ id: string }>();
    expect(z, 'la ciudad se creó').toBeTruthy();
    const estado = await m.DB.prepare(
      "SELECT estado FROM servicios_zona WHERE servicio_id = 'carro' AND zona_id = ?",
    )
      .bind(z!.id)
      .first<{ estado: string }>();
    const tarifas = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM tarifas_viaje WHERE servicio_id = 'carro' AND zona_id = ?",
    )
      .bind(z!.id)
      .first<{ n: number }>();
    return { estado: estado?.estado, tarifas: Number(tarifas?.n) };
  };

  it('en Estados Unidos la ciudad nueva nace sin Carro encendido y sin su tarifa', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    await vecinaConCarro(m, 'US-EJ-VECINA');
    await conductorEn(m, 'US', 'Otra Ciudad de Ejemplo');
    await abrirZonasDeConductores(m.DB);
    const c = await carroEn(m, 'Otra Ciudad de Ejemplo');
    expect(c.estado).not.toBe('disponible');
    expect(c.tarifas).toBe(0);
  });

  it('en Venezuela sigue heredando Carro de la ciudad vecina, como antes', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    await vecinaConCarro(m, 'VE-EJ-VECINA');
    await conductorEn(m, 'VE', 'Pueblo de Ejemplo');
    await abrirZonasDeConductores(m.DB);
    const c = await carroEn(m, 'Pueblo de Ejemplo');
    expect(c.estado).toBe('disponible');
    expect(c.tarifas).toBe(1);
  });
});

describe('C-ZONA-HORA-ESTADO: la ciudad que se abre sola nace con la hora de su estado', () => {
  it('Huntsville, con conductores de Alabama, nace con hora central', async () => {
    const m = mundo();
    await repartidorEn(m, 'Huntsville', 34.73, -86.59);
    await m.DB.prepare(
      "UPDATE usuarios SET lugar_pais = 'US', lugar_estado = 'AL' WHERE nombre = 'Conductor Huntsville'",
    ).run();
    await abrirZonasDeConductores(m.DB);
    expect(
      await m.DB.prepare(
        "SELECT zona_horaria AS hora, region FROM zonas WHERE id = 'US-HUNTSVILLE'",
      ).first(),
    ).toEqual({ hora: 'America/Chicago', region: 'AL' });
  });
});

/** En Estados Unidos el mismo nombre de ciudad se repite entre estados. */
describe('C-ZONA-HORA-ESTADO: dos ciudades del mismo nombre en estados distintos no se juntan', () => {
  type M = ReturnType<typeof mundo>;
  async function conductor(
    m: M,
    d: { pais?: string; estado: string | null; ciudad?: string; lat: number; lng: number },
  ) {
    const rep = await m.cuenta('repartidor', 'Conductor de Ejemplo');
    await m.DB.prepare(
      'UPDATE usuarios SET lugar_pais = ?, lugar_ciudad = ?, lugar_estado = ?, lugar_lat = ?, lugar_lng = ?, zona_id = NULL WHERE id = ?',
    )
      .bind(d.pais ?? 'US', d.ciudad ?? 'Springfield', d.estado, d.lat, d.lng, rep.id)
      .run();
    return async () =>
      (
        await m.DB.prepare('SELECT zona_id AS z FROM usuarios WHERE id = ?')
          .bind(rep.id)
          .first<{ z: string }>()
      )?.z;
  }
  const zona = (m: M, id: string | undefined) =>
    m.DB.prepare('SELECT region, zona_horaria AS hora, lat, lng FROM zonas WHERE id = ?')
      .bind(id ?? '')
      .first();
  const IL = { estado: 'IL', lat: 39.8, lng: -89.65 };
  const MA = { estado: 'MA', lat: 42.1, lng: -72.59 };

  it('Springfield de Illinois y de Massachusetts: dos ciudades, cada una con su punto y su hora', async () => {
    const m = mundo();
    const [deIL, deMA] = [await conductor(m, IL), await conductor(m, MA)];
    expect((await abrirZonasDeConductores(m.DB)).creadas).toHaveLength(2);
    expect(await zona(m, await deIL())).toEqual({
      region: 'IL',
      hora: 'America/Chicago',
      lat: IL.lat,
      lng: IL.lng,
    });
    expect(await zona(m, await deMA())).toEqual({
      region: 'MA',
      hora: 'America/New_York',
      lat: MA.lat,
      lng: MA.lng,
    });
    expect((await abrirZonasDeConductores(m.DB)).creadas).toEqual([]);
  });

  it('una ciudad que ya existe en otro estado no recibe a sus conductores; la de su estado, sí', async () => {
    const m = mundo();
    const primero = await conductor(m, IL);
    await abrirZonasDeConductores(m.DB);
    const otro = await conductor(m, MA);
    const vecino = await conductor(m, { ...IL, lat: 40.2 });
    await abrirZonasDeConductores(m.DB);
    expect(await otro()).not.toBe(await primero());
    expect(await vecino()).toBe(await primero());
  });

  /** Una ciudad de código corto, sin estado guardado, como las que creó el equipo a mano. */
  const sinEstadoGuardado = (m: M, lat: number, lng: number, radioKm: number) =>
    m.DB.prepare(
      `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, region)
       VALUES ('US-SPRINGFIELD', 'Springfield', 'US', 'USD', 'America/Chicago', ?, ?, ?, 1, '')`,
    )
      .bind(lat, lng, radioKm)
      .run();

  it('una ciudad sin estado guardado recibe a quien la eligió, aunque su centro esté a 78 km', async () => {
    const m = mundo();
    const deIL = await conductor(m, IL);
    await sinEstadoGuardado(m, 40.5, -89.65, 20);
    expect((await abrirZonasDeConductores(m.DB)).creadas).toEqual([]);
    expect(await deIL()).toBe('US-SPRINGFIELD');
  });

  it('y no recibe a quien eligió la del mismo nombre en otro estado, ni en el vecino', async () => {
    const m = mundo();
    const deMO = await conductor(m, { estado: 'MO', lat: 37.2, lng: -93.29 });
    const deMA = await conductor(m, MA);
    // Springfield de Illinois cae también dentro del recuadro de Misuri: ahí manda la distancia.
    await sinEstadoGuardado(m, IL.lat, IL.lng, 20);
    expect((await abrirZonasDeConductores(m.DB)).creadas).toHaveLength(2);
    expect(await deMO()).toBe('US-MO-SPRINGFIELD');
    expect(await deMA()).toBe('US-MA-SPRINGFIELD');
  });

  it('sin saber el estado del conductor, vale la cobertura de la ciudad y no una distancia fija', async () => {
    const m = mundo();
    // A unos 45 km: fuera de sus 20 km de cobertura.
    const lejos = await conductor(m, { estado: null, lat: 40.2, lng: -89.65 });
    await sinEstadoGuardado(m, IL.lat, IL.lng, 20);
    await abrirZonasDeConductores(m.DB);
    expect(await lejos()).not.toBe('US-SPRINGFIELD');
  });

  it('sin estado conocido no se mezcla con las que sí lo tienen', async () => {
    const m = mundo();
    const conEstado = await conductor(m, IL);
    const sinEstado = await conductor(m, { estado: null, lat: 37.2, lng: -93.29 });
    await abrirZonasDeConductores(m.DB);
    expect(await zona(m, await conEstado())).toMatchObject({ lat: IL.lat, lng: IL.lng });
    expect(await zona(m, await sinEstado())).toMatchObject({ lat: 37.2, lng: -93.29 });
    expect(await sinEstado()).not.toBe(await conEstado());
  });

  it('en Venezuela y Perú sigue igual: una sola ciudad por nombre', async () => {
    for (const pais of ['VE', 'PE']) {
      const m = mundo();
      const ciudad = 'Pueblo de Ejemplo';
      const a = await conductor(m, { pais, ciudad, estado: 'A', lat: 8, lng: -70 });
      const b = await conductor(m, { pais, ciudad, estado: 'B', lat: 9, lng: -71 });
      expect((await abrirZonasDeConductores(m.DB)).creadas).toHaveLength(1);
      expect(await a()).toBe(await b());
    }
  });
});
