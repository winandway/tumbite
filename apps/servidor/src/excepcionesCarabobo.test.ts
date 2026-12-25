import { expect, it } from 'vitest';
import { asegurarEsquema } from './esquema';
import { pasoDeMudanza, type Paso } from './mudanza';
import { crearBasePruebas } from './pruebas/d1';
import { crearAlmacenPruebas } from './pruebas/r2';

/**
 * Conciliación de Carabobo (24 dic 2026) — Venezuela. Qué hace el motor con los dos tipos de
 * excepción que encontró la conciliación, sin asignarle residencia ni zona a nadie:
 *  - residente declarado de Carabobo SIN zona: se queda en la central con su dinero y su sesión;
 *  - cuenta con zona de Carabobo SIN residencia declarada: viaja con Carabobo, tal cual.
 * Datos sintéticos, bases en memoria.
 */
it('el residente sin zona se queda en la central y la cuenta con zona sin residencia viaja, sin tocar sus datos', async () => {
  const central = crearBasePruebas();
  const celda = crearBasePruebas();
  const { bucket } = crearAlmacenPruebas();
  await asegurarEsquema(central, null, 'DB');
  for (const sql of [
    "INSERT OR IGNORE INTO zonas(id,nombre,pais,lat,lng,moneda,zona_horaria) VALUES('VE-CAR-VALENCIA','Ensayo','VE',10,-68,'USD','America/Caracas')",
    "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,zona_id,lugar_pais,lugar_estado) VALUES('sim-sin-zona','a@example.invalid','Ejemplo','cliente','!ensayo',NULL,'VE','G')",
    "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,zona_id,lugar_pais,lugar_estado) VALUES('sim-sin-residencia','b@example.invalid','Ejemplo','cliente','!ensayo','VE-CAR-VALENCIA',NULL,NULL)",
    "INSERT INTO libro(id,cuenta_id,bolsillo,pais,moneda,monto,concepto) VALUES('sim-1','sim-sin-zona','prepago','VE','USD',700,'carga'),('sim-2','sim-sin-residencia','prepago','VE','USD',300,'carga')",
    "INSERT INTO sesiones(id,usuario_id,expira_en) VALUES('sim-sesion','sim-sin-zona','2099-01-01')",
  ])
    await central.prepare(sql).run();
  for (const p of ['plan', 'copiar', 'verificar', 'directorio', 'sesiones', 'quitar'] as Paso[])
    for (let i = 0; i < 30; i++) {
      const r = await pasoDeMudanza({ central, celda }, bucket, 'VE-CAR', 'ida', p);
      if (!r.hecho) continue;
      if (p === 'verificar') {
        expect(r.diferencias).toEqual({});
        expect(r.saldosIguales).toBe(true);
      }
      break;
    }
  const cuenta = (db: D1Database, id: string) =>
    db
      .prepare(
        `SELECT u.zona_id, u.lugar_estado, (SELECT sum(monto) FROM libro WHERE cuenta_id = u.id) AS saldo
             FROM usuarios u WHERE u.id = ? AND u.clave_hash <> '!reflejo'`,
      )
      .bind(id)
      .first();
  // El residente sin zona: intacto en la central, con su saldo y su sesión; no existe en Carabobo.
  expect(await cuenta(central, 'sim-sin-zona')).toEqual({
    zona_id: null,
    lugar_estado: 'G',
    saldo: 700,
  });
  expect(await cuenta(celda, 'sim-sin-zona')).toBeNull();
  expect(
    await central.prepare("SELECT count(*) AS n FROM sesiones WHERE id = 'sim-sesion'").first('n'),
  ).toBe(1);
  // La cuenta con zona y sin residencia: viajó con su saldo y nadie le inventó una residencia.
  expect(await cuenta(celda, 'sim-sin-residencia')).toEqual({
    zona_id: 'VE-CAR-VALENCIA',
    lugar_estado: null,
    saldo: 300,
  });
  expect(await cuenta(central, 'sim-sin-residencia')).toBeNull();
  // Ni un centavo de más ni de menos entre las dos bases.
  const total = async (db: D1Database) =>
    (await db.prepare('SELECT COALESCE(sum(monto), 0) AS s FROM libro').first<number>('s'))!;
  expect((await total(central)) + (await total(celda))).toBe(1000);
}, 120_000);
