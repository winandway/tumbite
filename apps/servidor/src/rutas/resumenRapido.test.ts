import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { medidorDeLecturas } from '../pruebas/lecturas';

/**
 * Candado C-RESUMEN-RAPIDO (30 nov 2026, Richard: «el Resumen queda en blanco 5 o 6 segundos»).
 * Todos los países. El resumen del superadmin hacía siete consultas SEGUIDAS por cada ciudad y por
 * cada franquicia (pedidos, ventas, moneda, restaurantes, repartidores, tickets): con seis ciudades
 * tardaba 2,5 s en el sitio de pruebas y crecía con cada ciudad nueva. Ahora las cuentas salen
 * agrupadas en un número FIJO de consultas, tenga Divoox tres ciudades o trescientas.
 */
let n = 0;
const zona = (i: number) =>
  `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
   VALUES ('ZZ-R${i}', 'Ciudad ${i}', 'VE', 'USD', 'America/Caracas', 8.6, -71.6, 10, 1)`;

describe('C-RESUMEN-RAPIDO', () => {
  it('el número de consultas del resumen no crece con las ciudades ni con las franquicias', async () => {
    let medidor!: ReturnType<typeof medidorDeLecturas>;
    const m = mundo({}, { envolver: (db) => (medidor = medidorDeLecturas(db)).db });
    const admin = await m.cuenta('admin');
    const leer = async () => {
      const r = await medidor.medir(() =>
        m.llamar('GET', '/datos/admin/resumen', undefined, admin.token),
      );
      expect(r.resultado.estado).toBe(200);
      // La sesión y el permiso cuestan lo mismo siempre: se cuentan solo las del resumen.
      return r.lecturas.filter((l) =>
        /pedidos|restaurantes|repartidores|tickets|franquicia|areas|zonas/i.test(l.sql),
      ).length;
    };
    const franquicia = (i: number) =>
      m.DB.prepare(
        `INSERT INTO franquicias (id, zona_id, codigo, estado, motos, nombre)
         VALUES ('fr-r${i}', 'ZZ-R${i}', 'R${i}', 'activa', 0, 'Soporte ${i}')`,
      ).run();
    await m.DB.prepare(zona(++n)).run();
    await franquicia(n);
    await leer();
    const antes = await leer();
    for (let i = 0; i < 12; i++) await m.DB.prepare(zona(++n)).run();
    for (let i = 2; i <= 5; i++) await franquicia(i);
    const despues = await leer();
    expect(despues, 'consultas con 12 ciudades y 4 franquicias más').toBe(antes);
    expect(antes).toBeLessThanOrEqual(10);
  });
});
