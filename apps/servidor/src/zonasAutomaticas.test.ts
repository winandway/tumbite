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
