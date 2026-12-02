import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import {
  MARCA_SEMILLA_GUAYANA,
  ROBOT_TABULADOR,
  ZONA_GUAYANA,
  sembrarTabuladorGuayana,
} from './semillaTabuladorGuayana';
import { SECTORES_GUAYANA } from './tabuladorGuayana';

/**
 * C-TABULADOR-SERVIDOR (2 dic 2026, Richard: «tomar esos precios y agregárselos al sistema») — Venezuela.
 * Los sectores de Ciudad Guayana entran UNA vez por la misma regla del Gerente: con punto y en rango se
 * aplican; sin punto quedan en «revisar» y no se cobran fijo; todo a nombre de la cuenta de sistema.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.DB.prepare(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES (?, 'Puerto Ordaz y San Félix', 'VE', 'USD', 'America/Caracas', 8.296, -62.711, 30, 1)`,
  )
    .bind(ZONA_GUAYANA)
    .run();
  for (const servicio of ['moto', 'carro']) {
    await m.llamar(
      'PUT',
      `/datos/admin/servicios/${servicio}`,
      { estado: 'disponible' },
      admin.token,
    );
    await m.llamar(
      'PUT',
      `/datos/admin/servicios/${servicio}/zonas/${ZONA_GUAYANA}`,
      { estado: 'disponible' },
      admin.token,
    );
    const tarifa =
      servicio === 'moto'
        ? { base: 50, porKm: 22, porMinuto: 3, minimo: 100 }
        : { base: 150, porKm: 45, porMinuto: 6, minimo: 350 };
    const r = await m.llamar(
      'POST',
      '/datos/admin/viajes/tarifas',
      { servicio, zona: ZONA_GUAYANA, tarifa, motivo: 'Tarifa de prueba' },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  }
  // La migración de arranque de las pruebas pudo correrla antes de que la zona tuviera tarifa.
  await m.DB.prepare('DELETE FROM config WHERE clave = ?').bind(MARCA_SEMILLA_GUAYANA).run();
  await m.DB.prepare('DELETE FROM tabulador_propuestas').run();
  await m.DB.prepare('DELETE FROM rutas_precio_zona WHERE zona_id = ?').bind(ZONA_GUAYANA).run();
  return m;
}

describe('C-TABULADOR-SERVIDOR · semilla de Guayana', () => {
  it('pasa cada sector por la regla: los ubicados en rango se aplican y los sin punto quedan en revisar', async () => {
    const m = await escenario();
    const r = await sembrarTabuladorGuayana(m.DB);
    const conPrecio = SECTORES_GUAYANA.reduce(
      (n, s) => n + (s.moto ? 1 : 0) + (s.carro ? 1 : 0),
      0,
    );
    expect(r).not.toBeNull();
    expect(r!.aplicadas + r!.pendientes + r!.revisar).toBe(conPrecio);
    expect(r!.aplicadas).toBeGreaterThan(0);
    const sinPunto = SECTORES_GUAYANA.filter((s) => s.lat == null);
    expect(r!.revisar).toBe(sinPunto.reduce((n, s) => n + (s.moto ? 1 : 0) + (s.carro ? 1 : 0), 0));
    const rutas = await m.DB.prepare(
      'SELECT hasta_nombre FROM rutas_precio_zona WHERE zona_id = ? AND activa = 1',
    )
      .bind(ZONA_GUAYANA)
      .all<{ hasta_nombre: string }>();
    expect(rutas.results).toHaveLength(r!.aplicadas);
    // Un sector sin punto nunca se cobra fijo.
    for (const s of sinPunto)
      expect(rutas.results.map((x) => x.hasta_nombre)).not.toContain(s.lugar);
    const robot = await m.DB.prepare('SELECT activo, rol FROM usuarios WHERE id = ?')
      .bind(ROBOT_TABULADOR)
      .first<{ activo: number; rol: string }>();
    expect(robot).toEqual({ activo: 0, rol: 'admin' });
  });

  it('corre una sola vez (la marca queda puesta)', async () => {
    const m = await escenario();
    expect(await sembrarTabuladorGuayana(m.DB)).not.toBeNull();
    expect(await sembrarTabuladorGuayana(m.DB)).toBeNull();
  });
});
