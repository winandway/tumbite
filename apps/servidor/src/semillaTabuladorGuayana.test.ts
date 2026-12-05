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
  it('el formulario del equipo aplica solo, sin cuenta, y guarda los dólares como centavos', async () => {
    const m = await escenario();
    const r = await m.llamar('POST', '/datos/tabulador/equipo', {
      zona: 'guayana',
      clave: 'guayana',
      filas: [{ lugar: 'Alta Vista', moto: 1.3, carro: 2.5 }],
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.aplicados).toBe(2);
    const rutas = await m.DB.prepare(
      "SELECT servicio_id, precio FROM rutas_precio_zona WHERE zona_id = ? AND lower(hasta_nombre) = 'alta vista' ORDER BY servicio_id",
    )
      .bind(ZONA_GUAYANA)
      .all<{ servicio_id: string; precio: number }>();
    expect(rutas.results).toEqual([
      { servicio_id: 'carro', precio: 250 },
      { servicio_id: 'moto', precio: 130 },
    ]);
  });

  it('entran TODOS en «revisar» (no son del Gerente), con su punto cuando lo tienen, y nada se cobra fijo', async () => {
    const m = await escenario();
    const r = await sembrarTabuladorGuayana(m.DB);
    const conPrecio = SECTORES_GUAYANA.reduce(
      (n, s) => n + (s.moto ? 1 : 0) + (s.carro ? 1 : 0),
      0,
    );
    expect(r).toEqual({ aplicadas: 0, pendientes: 0, revisar: conPrecio });
    const rutas = await m.DB.prepare(
      'SELECT COUNT(*) AS n FROM rutas_precio_zona WHERE zona_id = ?',
    )
      .bind(ZONA_GUAYANA)
      .first<{ n: number }>();
    expect(rutas?.n).toBe(0);
    const conPunto = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM tabulador_propuestas WHERE zona_id = ? AND estado = 'revisar' AND lat IS NOT NULL",
    )
      .bind(ZONA_GUAYANA)
      .first<{ n: number }>();
    expect(conPunto?.n).toBe(
      SECTORES_GUAYANA.filter((s) => s.lat != null).reduce(
        (n, s) => n + (s.moto ? 1 : 0) + (s.carro ? 1 : 0),
        0,
      ),
    );
    const robot = await m.DB.prepare('SELECT activo, rol FROM usuarios WHERE id = ?')
      .bind(ROBOT_TABULADOR)
      .first<{ activo: number; rol: string }>();
    expect(robot).toEqual({ activo: 0, rol: 'admin' });
  });

  it('el superadmin aprueba con un toque una de Divoox que ya tiene punto', async () => {
    const m = await escenario();
    await sembrarTabuladorGuayana(m.DB);
    const p = await m.DB.prepare(
      "SELECT id FROM tabulador_propuestas WHERE zona_id = ? AND estado = 'revisar' AND lat IS NOT NULL LIMIT 1",
    )
      .bind(ZONA_GUAYANA)
      .first<{ id: string }>();
    const admin = await m.cuenta('admin', 'Soporte Revisor');
    const a = await m.llamar(
      'POST',
      `/datos/admin/tabulador/propuestas/${p!.id}/aprobar`,
      {},
      admin.token,
    );
    expect(a.estado, JSON.stringify(a.datos)).toBe(200);
    expect(a.datos.propuesta.estado).toBe('aplicada');
  });

  it('v2: si una carga anterior quedó a mitad, completa SOLO lo que falta (sin duplicar)', async () => {
    const m = await escenario();
    await sembrarTabuladorGuayana(m.DB);
    const total = await m.DB.prepare('SELECT COUNT(*) AS n FROM tabulador_propuestas').first<{
      n: number;
    }>();
    // Simula el corte de producción: queda la mitad y la marca se va.
    await m.DB.prepare(
      `DELETE FROM tabulador_propuestas WHERE id IN (
         SELECT id FROM tabulador_propuestas ORDER BY id LIMIT (SELECT COUNT(*) / 2 FROM tabulador_propuestas))`,
    ).run();
    await m.DB.prepare('DELETE FROM config WHERE clave = ?').bind(MARCA_SEMILLA_GUAYANA).run();
    const r = await sembrarTabuladorGuayana(m.DB);
    expect(r!.revisar).toBeGreaterThan(0);
    const despues = await m.DB.prepare(
      'SELECT COUNT(*) AS n, COUNT(DISTINCT lower(lugar) || servicio_id) AS distintas FROM tabulador_propuestas',
    ).first<{ n: number; distintas: number }>();
    expect(despues).toEqual({ n: total!.n, distintas: total!.n });
  });

  it('corre una sola vez (la marca queda puesta)', async () => {
    const m = await escenario();
    expect(await sembrarTabuladorGuayana(m.DB)).not.toBeNull();
    expect(await sembrarTabuladorGuayana(m.DB)).toBeNull();
  });
});
