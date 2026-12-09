import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { cobertura } from './territorio';
import { type Paso, planApertura, verificacion } from './zonas/aperturaZona';
import { DATOS_MARACAY, MODELO_MARACAY } from './zonas/datosMaracay';
import { DATOS_VALENCIA } from './zonas/datosValencia';

/**
 * C-ZONA-MARACAY (9 dic 2026, Richard por Gerencia, campaña de Maracay) — Venezuela. Maracay se abre
 * con el plan de Valencia y con Valencia como modelo: el id es EXACTO (la política de comisión del 15 %
 * ya lo espera), la segunda pasada no cambia ni una fila, el polígono cubre el Gran Maracay con Turmero,
 * Cagua y La Victoria y deja fuera Choroní, Villa de Cura y Valencia, y no pisa a Valencia.
 */
type M = ReturnType<typeof mundo>;
const Z = DATOS_MARACAY.id;

/** Valencia como zona modelo, con sus servicios, tarifas, agente y regalo (lo que se copia). */
async function modeloValencia(m: M) {
  await m.cuenta('admin', 'Soporte Divoox');
  const db = m.DB;
  // Valencia se abre con su propio plan sobre su modelo mínimo (zona, servicios y tarifas).
  await db
    .prepare(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES ('VE-BOL-GUAYANA', 'Guayana', 'VE', 'USD', 'America/Caracas', 8.296, -62.711, 30, 1)`,
    )
    .run();
  for (const s of ['moto', 'carro', 'comida'])
    await db
      .prepare(
        'INSERT OR IGNORE INTO servicios_implementados (servicio_id, contrato) VALUES (?, 1)',
      )
      .bind(s)
      .run();
  for (const [s, estado] of [
    ['moto', 'disponible'],
    ['carro', 'disponible'],
    ['comida', 'disponible'],
    ['envios', 'proximamente'],
  ])
    await db
      .prepare(
        `INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES (?, 'VE-BOL-GUAYANA', ?)
         ON CONFLICT(servicio_id, zona_id) DO UPDATE SET estado = excluded.estado`,
      )
      .bind(s, estado)
      .run();
  for (const [s, base, porKm, porMin, minimo, nsp] of [
    ['moto', 50, 22, 3, 100, 75],
    ['carro', 150, 45, 6, 250, 150],
  ] as const)
    await db
      .prepare(
        `INSERT INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo, espera_gratis_s,
           por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento, tope_dinamico_pb, redondeo)
         VALUES (?, ?, 'VE-BOL-GUAYANA', 'USD', ?, ?, ?, ?, 180, 5, 120, 50, ?, 10000, 1)`,
      )
      .bind(`guayana-${s}`, s, base, porKm, porMin, minimo, nsp)
      .run();
  await correr(
    m,
    planApertura(DATOS_VALENCIA, {
      modelo: 'VE-BOL-GUAYANA',
      columnasTarifa: await columnasTarifa(m, 'VE-BOL-GUAYANA'),
    }),
  );
}

async function columnasTarifa(m: M, zona: string) {
  const f = await m.DB.prepare('SELECT * FROM tarifas_viaje WHERE zona_id = ? LIMIT 1')
    .bind(zona)
    .first<Record<string, unknown>>();
  return Object.keys(f ?? {});
}

async function correr(m: M, pasos: Paso[]) {
  const cambios: number[] = [];
  for (const p of pasos) {
    const r = await m.DB.prepare(p.sql)
      .bind(...p.params)
      .run()
      .catch((e: unknown) => {
        throw new Error(`${p.que}: ${String(e)}`);
      });
    cambios.push(Number(r.meta.changes ?? 0));
  }
  return cambios;
}

async function abrirMaracay(m: M) {
  await modeloValencia(m);
  const pasos = planApertura(DATOS_MARACAY, {
    modelo: MODELO_MARACAY,
    columnasTarifa: await columnasTarifa(m, MODELO_MARACAY),
  });
  return { pasos, cambios: await correr(m, pasos) };
}

describe('C-ZONA-MARACAY', () => {
  it('el id es exacto, el modelo es Valencia y el polígono cabe bajo el tope del sistema', () => {
    expect(Z).toBe('VE-ARA-MARACAY');
    expect(MODELO_MARACAY).toBe('VE-CAR-VALENCIA');
    expect(DATOS_MARACAY.area.poligono.length).toBeLessThanOrEqual(300);
    expect(DATOS_MARACAY.bandas).toEqual(DATOS_VALENCIA.bandas);
  });

  it('el guion es idempotente y copia de Valencia servicios y tarifas; cupos y regalo apagados', async () => {
    const m = mundo();
    const { pasos, cambios } = await abrirMaracay(m);
    expect(cambios.reduce((a, b) => a + b, 0)).toBeGreaterThan(100);
    const segunda = await correr(m, pasos);
    expect(pasos.filter((_, i) => segunda[i]! > 0).map((p) => p.que)).toEqual([]);
    for (const v of verificacion(DATOS_MARACAY)) {
      const f = await m.DB.prepare(v.sql)
        .bind(...v.params)
        .first<{ n: number }>();
      expect(Number(f?.n), v.que).toBeGreaterThanOrEqual(v.minimo);
    }
    const moto = await m.DB.prepare(
      "SELECT moneda, base, por_km, minimo, cargo_no_se_presento FROM tarifas_viaje WHERE zona_id = ? AND servicio_id = 'moto' AND activa = 1",
    )
      .bind(Z)
      .first();
    expect(moto).toMatchObject({
      moneda: 'USD',
      base: 50,
      por_km: 22,
      minimo: 100,
      cargo_no_se_presento: 75,
    });
    const servicios = await m.DB.prepare(
      "SELECT servicio_id, estado FROM servicios_zona WHERE zona_id = ? AND servicio_id IN ('moto', 'carro', 'comida', 'envios') ORDER BY servicio_id",
    )
      .bind(Z)
      .all();
    expect(servicios.results).toEqual([
      { servicio_id: 'carro', estado: 'disponible' },
      { servicio_id: 'comida', estado: 'disponible' },
      { servicio_id: 'envios', estado: 'proximamente' },
      { servicio_id: 'moto', estado: 'disponible' },
    ]);
    expect(
      await m.DB.prepare('SELECT moneda, responsable_telefono FROM zonas WHERE id = ?')
        .bind(Z)
        .first(),
    ).toEqual({ moneda: 'USD', responsable_telefono: '' });
    const cupos = await m.DB.prepare(
      'SELECT COUNT(*) AS n, SUM(encendido) AS encendidos FROM campana_cupos WHERE zona_id = ?',
    )
      .bind(Z)
      .first();
    expect(cupos).toEqual({ n: 3, encendidos: 0 });
  });

  it('el polígono cubre el Gran Maracay, Turmero, Cagua y La Victoria; fuera Choroní, Villa de Cura y Valencia', async () => {
    const m = mundo();
    await abrirMaracay(m);
    const dentro: [string, number, number][] = [
      ['Plaza Bolívar de Maracay', 10.2494, -67.5933],
      ['El Limón', 10.2904, -67.6275],
      ['El Castaño', 10.3156, -67.5574],
      ['Santa Rita', 10.2044, -67.5649],
      ['Palo Negro', 10.1615, -67.553],
      ['Turmero', 10.2269, -67.4685],
      ['Santa Cruz', 10.1808, -67.5083],
      ['Cagua', 10.1857, -67.4577],
      ['La Victoria', 10.2171, -67.3387],
    ];
    for (const [nombre, lat, lng] of dentro) {
      const c = await cobertura(m.DB, lat, lng);
      expect(c.zona?.id, nombre).toBe(Z);
    }
    const fuera: [string, number, number][] = [
      ['Choroní', 10.5052, -67.6063],
      ['Villa de Cura', 10.0386, -67.4893],
      ['Valencia (Plaza Bolívar)', 10.1828, -68.0033],
      ['Los Guayos (Valencia)', 10.1804, -67.9313],
    ];
    for (const [nombre, lat, lng] of fuera) {
      const c = await cobertura(m.DB, lat, lng);
      expect(c.zona?.id ?? null, nombre).not.toBe(Z);
    }
    // Valencia sigue siendo Valencia: las dos zonas no se pisan.
    expect((await cobertura(m.DB, 10.1828, -68.0033)).zona?.id).toBe('VE-CAR-VALENCIA');
  });

  it('todos los sectores del tabulador caen dentro del polígono', async () => {
    const m = mundo();
    await abrirMaracay(m);
    for (const s of DATOS_MARACAY.sectores) {
      const c = await cobertura(m.DB, s.lat, s.lng);
      expect(c.zona?.id, s.nombre).toBe(Z);
    }
  });
});
