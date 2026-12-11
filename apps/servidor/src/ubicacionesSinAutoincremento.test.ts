import { describe, expect, it } from 'vitest';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';
import { rehacerUbicacionesRecientes } from './esquemaUbicaciones';

/**
 * C-UBICACIONES-SIN-AUTOINCREMENTO (9 dic 2026) — todos los países. Cada punto del GPS escribía tres
 * filas (la suya, su índice y el contador interno `sqlite_sequence`); ahora escribe dos. El 8 dic,
 * 20.688 filas de 6.896 puntos. El GPS del despacho no cambia: mismos puntos, mismas lecturas.
 */
const BASE = { lat: 25.77, lng: -80.19 };

async function conductorConectado() {
  const m = mundo();
  const rep = await m.cuenta('repartidor', 'Repartidor Prueba');
  await m.llamar('POST', '/datos/repartidor/conectar', { conectado: true, ...BASE }, rep.token);
  return { m, rep };
}

describe('C-UBICACIONES-SIN-AUTOINCREMENTO · el búfer del GPS no escribe el contador interno', () => {
  it('un punto del GPS no deja fila en sqlite_sequence y la tabla nace sin AUTOINCREMENT', async () => {
    const { m, rep } = await conductorConectado();
    // C-GPS-LIBRE-SIN-MUESTRAS: sin trabajo ya no se guardan muestras; con un pedido aceptado, sí.
    const dueno = await m.cuenta('restaurante');
    const cliente = await m.cuenta('cliente', 'Ana Cliente');
    const resto = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
    await m.DB.prepare(
      `INSERT INTO pedidos (id, cliente_id, restaurante_id, repartidor_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion, lat, lng)
       VALUES (?, ?, ?, ?, 'aceptado', '[]', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'basico', 'Calle', 25.78, -80.2)`,
    )
      .bind(crypto.randomUUID(), cliente.id, String(resto.datos.restaurante.id), rep.id)
      .run();
    const r = await m.llamar(
      'POST',
      '/datos/repartidor/ubicacion',
      { ...BASE, precision: 10 },
      rep.token,
    );
    expect(r.estado).toBe(200);
    const puntos = await m.DB.prepare(
      'SELECT COUNT(*) AS n FROM ubicaciones_recientes WHERE usuario_id = ?',
    )
      .bind(rep.id)
      .first<{ n: number }>();
    expect(puntos?.n).toBeGreaterThan(0);
    const contador = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM sqlite_sequence WHERE name = 'ubicaciones_recientes'",
    ).first<{ n: number }>();
    expect(contador?.n ?? 0).toBe(0);
    const f = await m.DB.prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'ubicaciones_recientes'",
    ).first<{ sql: string }>();
    expect(f?.sql).not.toMatch(/AUTOINCREMENT/i);
  });

  it('la tabla vieja (con AUTOINCREMENT) se rehace una sola vez sin perder puntos, y el GPS sigue andando', async () => {
    const { m, rep } = await conductorConectado();
    const db = m.DB;
    await db.prepare('DROP TABLE ubicaciones_recientes').run();
    await db
      .prepare(
        `CREATE TABLE ubicaciones_recientes (id INTEGER PRIMARY KEY AUTOINCREMENT, usuario_id TEXT NOT NULL REFERENCES usuarios(id),
         lat REAL NOT NULL, lng REAL NOT NULL, precision_m REAL, creado_en TEXT NOT NULL DEFAULT (datetime('now')))`,
      )
      .run();
    await db
      .prepare(
        'INSERT INTO ubicaciones_recientes (usuario_id, lat, lng, precision_m) VALUES (?, ?, ?, 8)',
      )
      .bind(rep.id, BASE.lat, BASE.lng)
      .run();
    expect(await rehacerUbicacionesRecientes(db)).toBe(true);
    expect(await rehacerUbicacionesRecientes(db)).toBe(false);
    expect(
      await db
        .prepare('SELECT lat, precision_m FROM ubicaciones_recientes WHERE usuario_id = ?')
        .bind(rep.id)
        .first(),
    ).toEqual({ lat: BASE.lat, precision_m: 8 });
    const indice = await db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'ubicaciones_recientes_idx'",
      )
      .first<{ name: string }>();
    expect(indice?.name).toBe('ubicaciones_recientes_idx');
    const r = await m.llamar(
      'POST',
      '/datos/repartidor/ubicacion',
      { lat: BASE.lat + 0.01, lng: BASE.lng, precision: 10 },
      rep.token,
    );
    expect(r.estado).toBe(200);
    const contador = await db
      .prepare("SELECT COUNT(*) AS n FROM sqlite_sequence WHERE name = 'ubicaciones_recientes'")
      .first<{ n: number }>();
    expect(contador?.n ?? 0).toBe(0);
  });
});
