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
  return { m, admin, abrirPais, abrirCiudad };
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
});
