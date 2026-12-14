import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { rehacerVehiculoDocumentos, vehiculoDocumentosViejos } from './esquemaVehiculoDocumentos';

/**
 * C-CARGA-REFRIGERADA (13 dic 2026) — todos los países. La tabla de papeles del vehículo que todavía no
 * acepta el equipo de frío ni el permiso sanitario se rehace sin perder filas, columnas, su índice ni
 * su disparador, y la regla de aprobar el vehículo (que la lee desde otra tabla) sigue viva.
 */
async function tablaVieja(db: D1Database) {
  const f = await db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'vehiculo_documentos'")
    .first<{ sql: string }>();
  const { results: anexos } = await db
    .prepare(
      "SELECT sql FROM sqlite_master WHERE tbl_name = 'vehiculo_documentos' AND type IN ('index', 'trigger') AND sql IS NOT NULL",
    )
    .all<{ sql: string }>();
  const sinFrio = String(f?.sql).replace(", 'foto_equipo_frio', 'permiso_sanitario'", '');
  const vieja = `CREATE TABLE vehiculo_documentos ${sinFrio.slice(sinFrio.indexOf('('))}`;
  expect(vieja).not.toContain('permiso_sanitario');
  await db.batch([
    db.prepare('CREATE TABLE vd_tmp AS SELECT * FROM vehiculo_documentos'),
    db.prepare('DROP TABLE vehiculo_documentos'),
    db.prepare(vieja),
    db.prepare('INSERT INTO vehiculo_documentos SELECT * FROM vd_tmp'),
    db.prepare('DROP TABLE vd_tmp'),
    ...anexos.map((a) => db.prepare(a.sql)),
  ]);
}

describe('C-CARGA-REFRIGERADA: la tabla de papeles del vehículo', () => {
  it('se rehace una sola vez, sin perder filas, y acepta el equipo de frío y el permiso sanitario', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const rep = await m.cuenta('repartidor', 'Camión Frío');
    const db = m.DB;
    await db
      .prepare(
        `INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, carroceria, estado)
         VALUES ('v-frio', ?, 'carro', 'Marca', 'Cava', 'Blanco', 'FRIO01', 'camion_refrigerado', 'en_revision')`,
      )
      .bind(rep.id)
      .run();
    await db
      .prepare(
        "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, placa_leida) VALUES ('d-1', 'v-frio', 'registro', 'k1', 'FRIO01')",
      )
      .run();
    await tablaVieja(db);
    // La vieja no acepta el permiso sanitario.
    await expect(
      db
        .prepare(
          "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave) VALUES ('d-x', 'v-frio', 'permiso_sanitario', 'k')",
        )
        .run(),
    ).rejects.toThrow();
    expect(await rehacerVehiculoDocumentos(db)).toBe(true);
    expect(await rehacerVehiculoDocumentos(db)).toBe(false);
    // La fila de antes sigue, con sus columnas sumadas.
    expect(
      await db
        .prepare("SELECT tipo, placa_leida FROM vehiculo_documentos WHERE id = 'd-1'")
        .first(),
    ).toEqual({ tipo: 'registro', placa_leida: 'FRIO01' });
    // Los papeles nuevos entran, y el disparador de reemplazo sigue vivo.
    for (const [id, tipo] of [
      ['d-2', 'foto_equipo_frio'],
      ['d-3', 'permiso_sanitario'],
      ['d-4', 'permiso_sanitario'],
    ])
      await db
        .prepare(
          "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave) VALUES (?, 'v-frio', ?, 'k')",
        )
        .bind(id, tipo)
        .run();
    expect(
      await db.prepare("SELECT estado FROM vehiculo_documentos WHERE id = 'd-3'").first(),
    ).toEqual({ estado: 'reemplazado' });
    // La regla de aprobar el vehículo (disparador de `vehiculos` que lee esta tabla) sigue mandando.
    await expect(
      db.prepare("UPDATE vehiculos SET estado = 'aprobado' WHERE id = 'v-frio'").run(),
    ).rejects.toThrow(/vehiculo_sin_documentos_aprobados/);
    // Y el índice sigue.
    expect(
      await db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'vehiculo_documentos_vehiculo'",
        )
        .first(),
    ).toEqual({ name: 'vehiculo_documentos_vehiculo' });
  });

  it('la tabla nueva no se toca', () => {
    expect(vehiculoDocumentosViejos("CHECK (tipo IN ('registro', 'permiso_sanitario'))")).toBe(
      false,
    );
    expect(vehiculoDocumentosViejos("CHECK (tipo IN ('registro'))")).toBe(true);
    expect(vehiculoDocumentosViejos(null)).toBe(false);
  });
});
