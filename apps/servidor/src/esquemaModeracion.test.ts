import { describe, expect, it } from 'vitest';
import {
  CONTENIDO_OCULTO_DDL,
  REPORTES_CONTENIDO_DDL,
  moderacionVieja,
  rehacerModeracion,
} from './esquemaModeracion';
import { mundo } from './pruebas/ayuda';

/**
 * C-FLEX-MODERACION (22 dic 2026) — todos los países. En producción, `reportes_contenido` y
 * `contenido_oculto` son las viejas (sin el chat del paquete): se rehacen una sola vez, sin perder un
 * reporte ni un mensaje oculto, con su índice único (reportar dos veces no escribe dos filas).
 * Comprobado en ROJO: sin `rehacerModeracion`, reportar un mensaje del paquete falla por el CHECK.
 */
const sinCamiones = (ddl: string) =>
  ddl.replace(", 'mensaje_camion', 'ficha_camion'", '').replace(", 'carga', 'camion'", '');
const sinFlex = (ddl: string) =>
  sinCamiones(ddl).replace(", 'mensaje_flex'", '').replace(", 'paquete'", '');

describe('C-FLEX-MODERACION · las tablas viejas se rehacen sin perder filas', () => {
  it('rehace una sola vez, conserva reportes y ocultos, y acepta el chat del paquete', async () => {
    const m = mundo();
    await m.cuenta('cliente'); // arma el esquema
    const db = m.DB;
    await db.prepare('DROP TABLE reportes_contenido').run();
    await db.prepare('DROP TABLE contenido_oculto').run();
    await db.prepare(sinFlex(REPORTES_CONTENIDO_DDL)).run();
    await db.prepare(sinFlex(CONTENIDO_OCULTO_DDL)).run();
    await db
      .prepare(
        `INSERT INTO reportes_contenido (id, tipo, ref, objeto, objeto_id, reporta_id, motivo, texto)
         VALUES ('r1', 'mensaje_viaje', '7', 'viaje', 'op-1', 'u-1', 'acoso', 'hola')`,
      )
      .run();
    await db
      .prepare(
        "INSERT INTO contenido_oculto (tipo, ref, motivo) VALUES ('mensaje_viaje', '7', 'x')",
      )
      .run();
    const nuevoFlex = db.prepare(
      `INSERT INTO reportes_contenido (id, tipo, ref, objeto, objeto_id, reporta_id, motivo)
       VALUES ('r2', 'mensaje_flex', '9', 'paquete', 'env-1', 'u-2', 'spam')`,
    );
    // La vieja no acepta el chat del paquete.
    await expect(nuevoFlex.run()).rejects.toThrow();
    const sql = await db
      .prepare("SELECT sql FROM sqlite_master WHERE name = 'reportes_contenido'")
      .first<{ sql: string }>();
    expect(moderacionVieja(sql?.sql ?? null)).toBe(true);

    expect(await rehacerModeracion(db)).toEqual({ reportes: true, oculto: true });
    expect(await rehacerModeracion(db)).toEqual({ reportes: false, oculto: false });
    expect(
      await db.prepare("SELECT id, tipo, texto FROM reportes_contenido WHERE id = 'r1'").first(),
    ).toEqual({ id: 'r1', tipo: 'mensaje_viaje', texto: 'hola' });
    expect(
      await db.prepare("SELECT ref FROM contenido_oculto WHERE tipo = 'mensaje_viaje'").first(),
    ).toEqual({ ref: '7' });
    await nuevoFlex.run();
    await db
      .prepare("INSERT INTO contenido_oculto (tipo, ref, motivo) VALUES ('mensaje_flex', '9', 'x')")
      .run();
    // El índice único volvió: la misma persona no reporta dos veces lo mismo.
    const repetido = await db
      .prepare(
        `INSERT OR IGNORE INTO reportes_contenido (id, tipo, ref, objeto, objeto_id, reporta_id, motivo)
         VALUES ('r3', 'mensaje_flex', '9', 'paquete', 'env-1', 'u-2', 'spam')`,
      )
      .run();
    expect(repetido.meta.changes).toBe(0);
  });
});

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026) — todos los países. La tabla de producción ya conoce Flex pero
 * no Camiones: se rehace una sola vez y conserva lo que tenía.
 */
describe('C-CAMIONES-CLASIFICADOS · la tabla con Flex y sin Camiones se rehace una vez', () => {
  it('conserva los reportes de Flex, acepta los de Camiones y la segunda pasada no hace nada', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    const db = m.DB;
    await db.prepare('DROP TABLE reportes_contenido').run();
    await db.prepare('DROP TABLE contenido_oculto').run();
    expect(sinCamiones(REPORTES_CONTENIDO_DDL)).toContain("'mensaje_flex'");
    expect(sinCamiones(REPORTES_CONTENIDO_DDL)).not.toContain('camion');
    await db.prepare(sinCamiones(REPORTES_CONTENIDO_DDL)).run();
    await db.prepare(sinCamiones(CONTENIDO_OCULTO_DDL)).run();
    await db.batch([
      db.prepare(
        `INSERT INTO reportes_contenido (id, tipo, ref, objeto, objeto_id, reporta_id, motivo, texto)
         VALUES ('f1', 'mensaje_flex', '9', 'paquete', 'env-1', 'u-2', 'spam', 'hola')`,
      ),
      db.prepare(
        "INSERT INTO contenido_oculto (tipo, ref, motivo) VALUES ('mensaje_flex', '9', 'x')",
      ),
    ]);
    const nuevos = ['mensaje_camion', 'ficha_camion'].map((tipo) =>
      db.prepare(
        `INSERT INTO reportes_contenido (id, tipo, ref, objeto, objeto_id, reporta_id, motivo)
         VALUES ('${tipo}', '${tipo}', 'uuid-1', '${tipo === 'mensaje_camion' ? 'carga' : 'camion'}', 'c-1', 'u-2', 'spam')`,
      ),
    );
    await expect(nuevos[0]!.run()).rejects.toThrow();

    expect(await rehacerModeracion(db)).toEqual({ reportes: true, oculto: true });
    expect(await rehacerModeracion(db)).toEqual({ reportes: false, oculto: false });
    expect(
      await db
        .prepare("SELECT tipo, objeto, texto FROM reportes_contenido WHERE id = 'f1'")
        .first(),
    ).toEqual({ tipo: 'mensaje_flex', objeto: 'paquete', texto: 'hola' });
    expect(
      await db.prepare("SELECT ref FROM contenido_oculto WHERE tipo = 'mensaje_flex'").first(),
    ).toEqual({ ref: '9' });
    for (const n of nuevos) await n.run();
  });

  it('una base recién creada con schema.sql ya nace con Camiones: no se rehace nada', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    expect(await rehacerModeracion(m.DB)).toEqual({ reportes: false, oculto: false });
  });
});
