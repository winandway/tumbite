import { it, expect } from 'vitest';
import { crearBasePruebas } from './pruebas/d1';
import { listarReglas } from './saldoRegalos';

it('el panel separa los ocho ensayos de los 500 clientes reales sin editar sus lotes', async () => {
  const db = crearBasePruebas();
  await db
    .prepare(
      "INSERT INTO saldo_reglas_regalo(id,tipo,zona_id,monto,presupuesto) VALUES('promo','bienvenida','VE-CAR-VALENCIA',200,100000)",
    )
    .run();
  await db
    .prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<508)
INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,es_prueba)
SELECT 'ensayo'||i,i||'@example.invalid','Ejemplo','cliente','sin-acceso',i>500 FROM n`,
    )
    .run();
  await db
    .prepare(
      `INSERT INTO saldo_cliente_lotes(id,cliente_id,tipo,origen,regla_id,monto_inicial,restante,movimiento_ref)
SELECT id,id,'regalo','bienvenida','promo',200,CASE WHEN es_prueba THEN 0 ELSE 200 END,id FROM usuarios WHERE id LIKE 'ensayo%'`,
    )
    .run();
  expect((await listarReglas(db)).find((x) => x.id === 'promo')).toMatchObject({
    personas: 500,
    gastado: 100000,
    disponible: 0,
    usadoEnViajes: 0,
    entregadoHoy: 100000,
  });
  expect(
    await db
      .prepare("SELECT count(*) n FROM saldo_cliente_lotes WHERE regla_id='promo'")
      .first('n'),
  ).toBe(508);
});
