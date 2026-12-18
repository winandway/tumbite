import { describe, expect, it } from 'vitest';
import { asegurarEsquema } from './esquema';
import { crearBasePruebas } from './pruebas/d1';
import { replicarGlobales } from './replicaGlobal';

/**
 * C-BASE-POR-PAIS fase 3 (15 dic 2026) — Venezuela. Lo global manda la central y llega a cada estado;
 * si nada cambió no se escribe nada, y las marcas propias de cada base no se tocan.
 */
describe('la réplica de lo global (C-BASE-POR-PAIS fase 3)', { timeout: 60_000 }, () => {
  it('copia zonas y configuración de la plataforma, quita lo sembrado de más y no escribe por mirar', async () => {
    const central = crearBasePruebas();
    const celda = crearBasePruebas();
    await asegurarEsquema(central, null, 'DB');
    await asegurarEsquema(celda, null, 'VE-CAR');
    await central
      .prepare(
        `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
         VALUES ('VE-CAR-NUEVA', 'Zona nueva', 'VE', 'VES', 'America/Caracas', 10, -68, 20, 1)`,
      )
      .run();
    await central
      .prepare(
        `INSERT OR REPLACE INTO config (clave, valor) VALUES ('retiros_activos', '1'), ('reloj_marca', 'central')`,
      )
      .run();
    await celda
      .prepare(`INSERT OR REPLACE INTO config (clave, valor) VALUES ('reloj_marca', 'celda')`)
      .run();
    // Una zona que solo sembró el estado: sobra.
    await celda
      .prepare(
        `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
         VALUES ('VE-CAR-SOBRA', 'Sobra', 'VE', 'VES', 'America/Caracas', 10, -68, 20, 1)`,
      )
      .run();

    expect(await replicarGlobales(central, celda)).toBeGreaterThan(0);
    const valor = (db: D1Database, clave: string) =>
      db.prepare('SELECT valor FROM config WHERE clave = ?').bind(clave).first<string>('valor');
    expect(
      await celda.prepare(`SELECT nombre FROM zonas WHERE id = 'VE-CAR-NUEVA'`).first('nombre'),
    ).toBe('Zona nueva');
    expect(
      await celda.prepare(`SELECT count(*) AS n FROM zonas WHERE id = 'VE-CAR-SOBRA'`).first('n'),
    ).toBe(0);
    expect(await valor(celda, 'retiros_activos')).toBe('1');
    expect(await valor(celda, 'reloj_marca')).toBe('celda');

    // Nada cambió: cero escrituras.
    expect(await replicarGlobales(central, celda)).toBe(0);
    // El equipo cambia el nombre en la central: llega solo eso.
    await central
      .prepare(`UPDATE zonas SET nombre = 'Zona renombrada' WHERE id = 'VE-CAR-NUEVA'`)
      .run();
    expect(await replicarGlobales(central, celda)).toBe(1);
    expect(
      await celda.prepare(`SELECT nombre FROM zonas WHERE id = 'VE-CAR-NUEVA'`).first('nombre'),
    ).toBe('Zona renombrada');
  });
});
