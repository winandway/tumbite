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
