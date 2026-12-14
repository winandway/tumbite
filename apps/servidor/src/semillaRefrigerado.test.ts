import { describe, expect, it } from 'vitest';
import { PRECIO_REFRIGERADO_APROBADO, tarifaDeCarga } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { CLAVE_SEMILLA_REFRIGERADO, sembrarRefrigerado } from './semillaRefrigerado';

/**
 * C-CARGA-REFRIGERADA, precio aprobado (13 dic 2026, Richard por Gerencia) — Venezuela. Valencia
 * enciende el camión refrigerado a +30 % sobre su cava y con 25 USD de mínimo por viaje, una sola vez;
 * las demás ciudades siguen sin refrigerado y lo que el equipo ponga después en el panel no se pisa.
 */
const VALENCIA = 'VE-CAR-VALENCIA';

async function conCarga(cerradoPb = 23_000, refrigeradoPb: number | null = null) {
  const m = mundo();
  // La primera llamada arma el esquema completo (con las columnas de COLUMNAS).
  await m.llamar('GET', '/datos/salud');
  await m.DB.prepare(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES (?, 'Valencia', 'VE', 'USD', 'America/Caracas', 10.162, -68.0077, 25, 1)`,
  )
    .bind(VALENCIA)
    .run();
  for (const [id, zona] of [
    ['t-valencia', VALENCIA],
    ['t-miami', 'US-FL-MIAMI'],
  ] as const)
    await m.DB.prepare(
      `INSERT INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo,
         espera_gratis_s, por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento,
         tope_dinamico_pb, redondeo, de_prueba, motivo, carga_van_pb, carga_350_pb, carga_cerrado_pb,
         carga_mudanza_pb, cargo_ayudante, carga_refrigerado_pb)
       VALUES (?, 'carga', ?, 'USD', 400, 70, 8, 800, 1800, 10, 120, 200, 300, 10000, 50, 0, 'Carga',
         12500, 19000, ?, 31000, 500, ?)`,
    )
      .bind(id, zona, cerradoPb, zona === VALENCIA ? refrigeradoPb : null)
      .run();
  const activa = (zona: string) =>
    m.DB.prepare(
      "SELECT * FROM tarifas_viaje WHERE servicio_id = 'carga' AND zona_id = ? AND activa = 1",
    )
      .bind(zona)
      .all<Record<string, unknown>>();
  return { m, activa };
}

describe('C-CARGA-REFRIGERADA: el precio aprobado en Valencia', () => {
  it('el refrigerado de la tarifa nunca baja del mínimo por viaje; los demás vehículos no cambian', () => {
    const t = {
      base: 400,
      porKm: 70,
      porMinuto: 8,
      minimo: 800,
      cargaCerradoPb: 23_000,
      cargaRefrigeradoPb: 29_900,
      cargaRefrigeradoMinimo: 2_500,
    };
    expect(tarifaDeCarga(t, 'camion_refrigerado')?.minimo).toBe(2_500);
    expect(tarifaDeCarga(t, 'camion_cerrado')?.minimo).toBe(1_840);
    // Un mínimo propio más alto que el del factor manda el factor.
    expect(tarifaDeCarga({ ...t, minimo: 1_000 }, 'camion_refrigerado')?.minimo).toBe(2_990);
  });

  it('Valencia enciende el refrigerado a +30 % sobre su cava y 25 USD de mínimo, una sola vez', async () => {
    const { m, activa } = await conCarga();
    const r = await sembrarRefrigerado(m.DB);
    expect(r.hecho).toBe(true);
    const { results } = await activa(VALENCIA);
    expect(results).toHaveLength(1);
    const t = results[0]!;
    expect(t.id).not.toBe('t-valencia');
    expect(t.carga_refrigerado_pb).toBe(29_900);
    expect(t.carga_refrigerado_minimo).toBe(PRECIO_REFRIGERADO_APROBADO.minimo);
    expect(PRECIO_REFRIGERADO_APROBADO.minimo).toBe(2_500);
    // El resto de la tarifa sigue igual.
    expect(t.carga_cerrado_pb).toBe(23_000);
    expect(t.base).toBe(400);
    expect(t.de_prueba).toBe(0);
    // Las demás ciudades siguen sin refrigerado.
    expect((await activa('US-FL-MIAMI')).results[0]!.carga_refrigerado_pb).toBeNull();
    // Otra publicación no vuelve a escribir.
    expect(await sembrarRefrigerado(m.DB)).toEqual({ hecho: false, motivo: 'ya_sembrado' });
    const marca = await m.DB.prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_SEMILLA_REFRIGERADO)
      .first<{ valor: string }>();
    expect(JSON.parse(marca!.valor).hecha).toBe(true);
  });

  it('el precio que el equipo ya puso desde el panel no se pisa', async () => {
    const { m, activa } = await conCarga(23_000, 34_000);
    await sembrarRefrigerado(m.DB);
    const t = (await activa(VALENCIA)).results[0]!;
    expect(t.id).toBe('t-valencia');
    expect(t.carga_refrigerado_pb).toBe(34_000);
  });

  it('sin tarifa de Carga en Valencia no escribe nada y lo intenta en la próxima publicación', async () => {
    const m = mundo();
    await m.llamar('GET', '/datos/salud');
    expect(await sembrarRefrigerado(m.DB)).toEqual({ hecho: false, motivo: 'sin_tarifa' });
    const marca = await m.DB.prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_SEMILLA_REFRIGERADO)
      .first();
    expect(marca).toBeNull();
  });
});
