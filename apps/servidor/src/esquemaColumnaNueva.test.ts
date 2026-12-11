import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: módulo de Node sin tipos (el mismo que genera la lista)
import { columnasDelEsquema } from '../../../scripts/generar-columnas.mjs';
import { COLUMNAS, reiniciarEsquema } from './esquema';
import { mundo } from './pruebas/ayuda';
import BASE from './esquemaBaseProduccion.json';

/**
 * C-COLUMNA-NUEVA-MIGRADA (3 dic 2026, el sitio de pruebas en 503 frenó TODAS las publicaciones):
 * `lista_espera.avisado_en` se agregó al CREATE de schema.sql pero no a COLUMNAS. schema.sql no toca
 * una tabla que ya existe, así que la columna no llegó a ninguna base y la salud quedó en «esquema:
 * error». Esta prueba mira las columnas que tenía producción el 3 dic (`esquemaBaseProduccion.json`):
 * toda columna de schema.sql en una de esas tablas que no estaba ahí tiene que ir en COLUMNAS.
 */
describe('C-COLUMNA-NUEVA-MIGRADA', () => {
  it('toda columna nueva en una tabla que ya existía llega con su migración (COLUMNAS)', () => {
    const esquema = columnasDelEsquema(
      readFileSync(join(__dirname, '..', '..', '..', 'schema.sql'), 'utf8'),
    ) as Record<string, string[]>;
    const migradas = new Set(COLUMNAS.map(([t, c]) => `${t}.${c}`));
    const base = BASE as Record<string, string[]>;
    const sinMigrar = Object.entries(esquema).flatMap(([t, cols]) =>
      base[t]
        ? cols
            .filter((c) => !base[t]!.includes(c) && !migradas.has(`${t}.${c}`))
            .map((c) => `${t}.${c}`)
        : [],
    );
    expect(sinMigrar).toEqual([]);
  });
});

describe('C-SEMAFORO-DICE-LA-CAUSA: la salud dice por qué está en rojo', () => {
  it('con una columna que falta, dice cuál', async () => {
    const m = mundo();
    await m.llamar('GET', '/datos/salud');
    await m.DB.prepare('ALTER TABLE lista_espera DROP COLUMN avisado_en').run();
    // Sin volver a migrar (como una base vieja con el servidor ya arrancado): la revisión la ve.
    reiniciarEsquema();
    await m.DB.prepare('SELECT 1').run();
    const salud = await m.llamar('GET', '/datos/salud');
    // La migración la vuelve a poner sola (COLUMNAS); la salud queda en ok y sin detalle.
    expect(salud.datos.piezas.esquema).toBe('ok');
    expect(salud.datos.detalles.esquema).toBeUndefined();
  });

  it('una revisión del saldo olvidada de una cuenta real se dice con su conteo; la de una cuenta de prueba no frena', async () => {
    const m = mundo();
    const prueba = await m.cuenta('cliente', 'Cliente Guion');
    const real = await m.cuenta('cliente', 'Cliente Real');
    await m.DB.prepare(
      'UPDATE usuarios SET es_prueba = CASE id WHEN ? THEN 1 ELSE 0 END WHERE id IN (?, ?)',
    )
      .bind(prueba.id, prueba.id, real.id)
      .run();
    const olvidada = (op: string, cliente: string) =>
      m.DB.prepare(
        `INSERT INTO usos_saldo_divoox (operacion_id, cliente_id, conductor_id, monto, apartado, pais, estado, creado_en)
         VALUES (?, ?, 'k-1', 100, 100, 'VE', 'en_revision', datetime('now', '-8 days'))`,
      )
        .bind(op, cliente)
        .run();
    await olvidada('op-guion', prueba.id);
    const sinFreno = await m.llamar('GET', '/datos/salud');
    expect(sinFreno.datos.piezas.saldo_clientes).toBe('ok');
    await olvidada('op-real', real.id);
    const conFreno = await m.llamar('GET', '/datos/salud');
    // C-SEMAFORO-ESPERA-DUENO (11 dic 2026): la revisión olvidada espera la decisión del dueño: se ve
    // como «espera» con su conteo, no como rojo, y no pone el sitio en 503.
    expect(conFreno.datos.piezas.saldo_clientes).toBe('espera');
    expect(conFreno.datos.detalles.saldo_clientes).toMatchObject({ revisionesOlvidadas: 1 });
    // Una rotura de verdad en la misma pieza (la pasada a lotes falló) sigue en rojo y en 503.
    await m.DB.prepare(
      "INSERT OR REPLACE INTO config (clave, valor) VALUES ('saldo_lotes_migracion', '{\"ok\":false}')",
    ).run();
    const rota = await m.llamar('GET', '/datos/salud');
    expect(rota.datos.piezas.saldo_clientes).toBe('error');
    expect(rota.estado).toBe(503);
  });
});
