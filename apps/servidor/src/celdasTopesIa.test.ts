import { describe, expect, it } from 'vitest';
import { contarDelDia, gastoDeHoy } from './camila/modelo';
import { envDeCelda } from './celdas';
import type { Env } from './env';
import { crearBasePruebas } from './pruebas/d1';
import { smsMasivoDeHoy } from './smsMasivo';
import { codigosDeHoy, gastoHoy } from './telefonoVuelta';

/**
 * C-TOPES-IA-EN-LA-CENTRAL (18 dic 2026, antes de mudar Carabobo) — todos los países · servidor. Un
 * tope diario de IA es UNO para toda la plataforma: lo que gasta o cuenta una petición de Carabobo va a
 * la central, nunca a una copia del tope en la base del estado.
 */
function estados() {
  const central = crearBasePruebas();
  const car = crearBasePruebas();
  const env = { DB: central, DB_VE_CARABOBO: car, CELDAS_ENCENDIDAS: 'VE-CAR' } as unknown as Env;
  const e = envDeCelda(env, 'VE-CAR');
  if (!('env' in e)) throw new Error(e.error);
  return { central, car, enCarabobo: e.env.DB!, envCarabobo: e.env, env };
}

describe('C-TOPES-IA-EN-LA-CENTRAL', () => {
  it('el tope del día se cuenta una sola vez entre la central y Carabobo', async () => {
    const { central, car, enCarabobo } = estados();
    expect(await contarDelDia(central, 'casos', 1)).toBe(true);
    // Desde Carabobo el tope ya está lleno: es el mismo.
    expect(await contarDelDia(enCarabobo, 'casos', 1)).toBe(false);
    expect((await gastoDeHoy(enCarabobo)).llamadas).toBe((await gastoDeHoy(central)).llamadas);
    // La base de Carabobo no guarda ninguna copia del tope.
    for (const t of [
      'camila_gasto',
      'one_gasto',
      'casos_soporte_gasto',
      'verificacion_ia_gasto',
      'catalogo_ia_gasto',
      'camila_correo_dia',
    ])
      expect(await car.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first(), t).toEqual({ n: 0 });
  });

  it('lo demás sigue en la base del estado, y un lote no mezcla el tope con otras tablas', async () => {
    const { central, car, enCarabobo } = estados();
    await enCarabobo
      .prepare("INSERT INTO config (clave, valor) VALUES ('prueba_topes', '1')")
      .run();
    expect(
      await car.prepare("SELECT valor FROM config WHERE clave = 'prueba_topes'").first(),
    ).toEqual({ valor: '1' });
    expect(
      await central.prepare("SELECT valor FROM config WHERE clave = 'prueba_topes'").first(),
    ).toBeNull();
    await expect(
      enCarabobo.batch([
        enCarabobo.prepare("INSERT INTO camila_gasto (dia) VALUES ('2026-12-18')"),
        enCarabobo.prepare("INSERT INTO config (clave, valor) VALUES ('otra', '1')"),
      ]),
    ).rejects.toThrow(/C-TOPES-IA-EN-LA-CENTRAL/);
  });

  it('la forma de las tablas del tope (el esquema de cada base) sigue en la base del estado', async () => {
    const { central, car, enCarabobo } = estados();
    await enCarabobo.prepare('ALTER TABLE camila_gasto ADD COLUMN prueba_forma INTEGER').run();
    const columnas = (db: D1Database) =>
      db
        .prepare("SELECT name FROM pragma_table_info('camila_gasto') WHERE name = 'prueba_forma'")
        .all()
        .then((r) => r.results.length);
    expect([await columnas(car), await columnas(central), await columnas(enCarabobo)]).toEqual([
      1, 0, 1,
    ]);
  });

  it('C-TOPES-DE-ENVIO-GLOBALES: el presupuesto de SMS y el cupo de códigos cuentan todos los estados', async () => {
    const { central, car, enCarabobo, envCarabobo, env } = estados();
    for (const [db, id, proveedor] of [
      [central, 'sms-c', 'twilio'],
      [car, 'sms-v', 'smsmasivo'],
      [car, 'wa-v', 'whatsapp'],
    ] as const) {
      await db
        .prepare(
          "INSERT INTO usuarios (id, nombre, correo, clave_hash, rol) VALUES (?, 'X', ?, 'x', 'cliente')",
        )
        .bind(`u-${id}`, `${id}@prueba.invalid`)
        .run();
      await db
        .prepare(
          "INSERT INTO sms_enviados (id, usuario_id, tipo, estado, proveedor) VALUES (?, ?, 'codigo', 'enviado', ?)",
        )
        .bind(id, `u-${id}`, proveedor)
        .run();
      await db
        .prepare('INSERT INTO envios_codigo_telefono (id, usuario_id, telefono) VALUES (?, ?, ?)')
        .bind(`env-${id}`, `u-${id}`, `+58414000000${id.length}`)
        .run();
    }
    for (const [db, e] of [
      [enCarabobo, envCarabobo],
      [central, env],
    ] as const) {
      const g = await gastoHoy(db, e);
      expect([g.sms, g.whatsapp]).toEqual([2, 1]);
      expect(await codigosDeHoy(db, e)).toBe(3);
      expect(await smsMasivoDeHoy(db, e)).toBe(1);
    }
  });
});
