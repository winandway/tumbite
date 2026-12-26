import { describe, expect, it } from 'vitest';
import { TARIFA_CARRO_EEUU, tarifaDeMercado } from '@tumbite/compartido';
import { mundo } from '../pruebas/ayuda';
import { abrible } from '../pasajerosPais';

/**
 * C-CARRO-EEUU (26 dic 2026, orden de Richard por Gerencia para Novi) — Estados Unidos.
 *
 * Carro en Estados Unidos entra por la MISMA compuerta de pasajeros por país y nace CERRADA: abrirla
 * es de una persona del equipo, con la confirmación de que lo legal y el seguro de pasajeros de ese
 * país están listos. La ciudad toma la tarifa de mercado de Estados Unidos, no la de Venezuela.
 * Ficha: docs/investigaciones-rea/2026-12-26-carro-estados-unidos.md.
 */
const ZONA = {
  id: 'US-EJ-EJEMPLO',
  nombre: 'Ciudad de ejemplo',
  lat: 42.4,
  lng: -83.4,
  radioKm: 12,
  zonaHoraria: 'America/New_York',
};

async function escenario(host = 'divoox.com') {
  const m = mundo({}, { host });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const abrirPais = (servicio: string, cuerpo: Record<string, unknown>) =>
    m.llamar('PUT', `/datos/admin/pasajeros-pais/US/${servicio}`, cuerpo, admin.token);
  const abrirCiudad = (servicio = 'carro') =>
    m.llamar(
      'POST',
      '/datos/admin/viajes/ciudades',
      { servicio, zona: ZONA, motivo: 'Abrir Carro en la ciudad de ejemplo' },
      admin.token,
    );
  const abrirPaisVe = () =>
    m.llamar(
      'PUT',
      '/datos/admin/pasajeros-pais/VE/moto',
      { abierto: true, confirmo: true },
      admin.token,
    );
  return { m, admin, abrirPais, abrirPaisVe, abrirCiudad };
}

describe('C-CARRO-EEUU: Carro en Estados Unidos por la compuerta de país', () => {
  it('nace cerrada: en producción la compuerta la lista cerrada y la ciudad no abre', async () => {
    const e = await escenario();
    const lista = await e.m.llamar('GET', '/datos/admin/pasajeros-pais', undefined, e.admin.token);
    expect(lista.datos.paises).toContainEqual({
      servicio: 'carro',
      pais: 'US',
      abierto: false,
      solicitudMarca: null,
      abiertoEn: null,
    });
    expect((await e.abrirCiudad()).estado).toBe(409);
    const hay = await e.m.DB.prepare('SELECT COUNT(*) AS n FROM zonas WHERE id = ?')
      .bind(ZONA.id)
      .first<{ n: number }>();
    expect(hay?.n).toBe(0);
  });

  it('abrirla exige la confirmación de lo legal y el seguro', async () => {
    const e = await escenario();
    expect((await e.abrirPais('carro', { abierto: true })).estado).toBe(422);
    expect((await e.abrirCiudad()).estado).toBe(409);
  });

  it('abierta con su confirmación, la ciudad abre con la tarifa de Estados Unidos y en dólares', async () => {
    const e = await escenario();
    expect((await e.abrirPais('carro', { abierto: true, confirmo: true })).estado).toBe(200);
    const r = await e.abrirCiudad();
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.zona).toEqual({ id: ZONA.id, pais: 'US', moneda: 'USD' });
    expect(r.datos.tarifa).toMatchObject({
      base: TARIFA_CARRO_EEUU.base,
      porKm: TARIFA_CARRO_EEUU.porKm,
      porMinuto: TARIFA_CARRO_EEUU.porMinuto,
      minimo: TARIFA_CARRO_EEUU.minimo,
    });
    expect(r.datos.estado).toBe('disponible');
  });

  it('abrir Carro no abre lo demás: Moto, Envíos y Carga siguen bloqueados por código allá', async () => {
    const e = await escenario();
    expect((await e.abrirPais('carro', { abierto: true, confirmo: true })).estado).toBe(200);
    for (const servicio of ['moto', 'envios', 'carga']) {
      expect(abrible(servicio, 'US'), servicio).toBe(false);
      expect((await e.abrirPais(servicio, { abierto: true, confirmo: true })).estado).toBe(409);
    }
    expect(tarifaDeMercado('US', 'moto')).toBeNull();
  });

  it('cerrar el país suspende Carro en sus ciudades', async () => {
    const e = await escenario();
    await e.abrirPais('carro', { abierto: true, confirmo: true });
    expect((await e.abrirCiudad()).estado).toBe(201);
    expect((await e.abrirPais('carro', { abierto: false })).estado).toBe(200);
    const f = await e.m.DB.prepare(
      "SELECT estado FROM servicios_zona WHERE servicio_id = 'carro' AND zona_id = ?",
    )
      .bind(ZONA.id)
      .first<{ estado: string }>();
    expect(f?.estado).toBe('suspendido');
  });

  it('la tarifa de mercado queda algo por debajo del precio observado de Novi a Detroit', () => {
    // 28 millas (45 km) y 34 minutos: 55 dólares en la referencia pública de la ficha.
    const t = TARIFA_CARRO_EEUU;
    const precio = t.base + Math.round(45.06 * t.porKm) + 34 * t.porMinuto;
    expect(precio).toBeGreaterThan(4500);
    expect(precio).toBeLessThan(5500);
  });

  // La zona real de Novi se abrió sola y su código tiene dos partes (US-NOVI): el formulario y el
  // servidor exigían tres y no había forma de abrirle Carro.
  const DOS_PARTES = { ...ZONA, id: 'US-EJEMPLO' };
  const abrirDosPartes = (e: Awaited<ReturnType<typeof escenario>>, zona = DOS_PARTES) =>
    e.m.llamar(
      'POST',
      '/datos/admin/viajes/ciudades',
      { servicio: 'carro', zona, motivo: 'Abrir Carro en la ciudad que se abrió sola' },
      e.admin.token,
    );

  it('una ciudad que se abrió sola (código de dos partes) abre Carro con la tarifa de Estados Unidos', async () => {
    const e = await escenario();
    expect((await e.abrirPais('carro', { abierto: true, confirmo: true })).estado).toBe(200);
    await e.m.DB.prepare(
      `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, region, idioma)
       VALUES (?, ?, 'US', 'USD', ?, ?, ?, ?, 1, 'EJ', 'es')`,
    )
      .bind(
        DOS_PARTES.id,
        DOS_PARTES.nombre,
        DOS_PARTES.zonaHoraria,
        DOS_PARTES.lat,
        DOS_PARTES.lng,
        12,
      )
      .run();
    const r = await abrirDosPartes(e);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.zona).toEqual({ id: DOS_PARTES.id, pais: 'US', moneda: 'USD' });
    expect(r.datos.tarifa).toMatchObject({
      base: TARIFA_CARRO_EEUU.base,
      porKm: TARIFA_CARRO_EEUU.porKm,
      minimo: TARIFA_CARRO_EEUU.minimo,
    });
    expect(r.datos.estado).toBe('disponible');
    // Abrir un servicio no le cambia el idioma a una ciudad que ya existe.
    const z = await e.m.DB.prepare('SELECT idioma, region FROM zonas WHERE id = ?')
      .bind(DOS_PARTES.id)
      .first();
    expect(z).toEqual({ idioma: 'es', region: 'EJ' });
  });

  it('una ciudad NUEVA sí lleva su estado en el código: con dos partes no se crea', async () => {
    const e = await escenario();
    await e.abrirPais('carro', { abierto: true, confirmo: true });
    const r = await abrirDosPartes(e);
    expect(r.estado).toBe(422);
    expect(r.datos.error).toMatch(/tres partes|three parts/);
    const hay = await e.m.DB.prepare('SELECT COUNT(*) AS n FROM zonas WHERE id = ?')
      .bind(DOS_PARTES.id)
      .first<{ n: number }>();
    expect(hay?.n).toBe(0);
  });

  it('C-ZONA-IDIOMA: la ciudad que nace desde este formulario nace en el idioma de su país', async () => {
    const e = await escenario();
    await e.abrirPais('carro', { abierto: true, confirmo: true });
    expect((await e.abrirCiudad()).estado).toBe(201);
    expect((await e.abrirPaisVe()).estado).toBe(200);
    const ve = await e.m.llamar(
      'POST',
      '/datos/admin/viajes/ciudades',
      {
        servicio: 'moto',
        zona: {
          id: 'VE-EJ-EJEMPLO',
          nombre: 'Ciudad de ejemplo VE',
          lat: 8.6,
          lng: -71.6,
          radioKm: 10,
          zonaHoraria: 'America/Caracas',
        },
        motivo: 'Abrir Moto en la ciudad de ejemplo',
      },
      e.admin.token,
    );
    expect(ve.estado, JSON.stringify(ve.datos)).toBe(201);
    const { results } = await e.m.DB.prepare(
      "SELECT id, idioma FROM zonas WHERE id IN (?, 'VE-EJ-EJEMPLO') ORDER BY id",
    )
      .bind(ZONA.id)
      .all();
    expect(results).toEqual([
      { id: ZONA.id, idioma: 'en' },
      { id: 'VE-EJ-EJEMPLO', idioma: 'es' },
    ]);
  });
});
