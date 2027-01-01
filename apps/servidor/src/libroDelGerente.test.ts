import { expect, it } from 'vitest';
import { asegurarEsquema } from './esquema';
import { LIBROS_DE_DINERO, pasoDeMudanza, type Paso, type Sentido } from './mudanza';
import { crearBasePruebas } from './pruebas/d1';
import { crearAlmacenPruebas } from './pruebas/r2';

/**
 * C-LIBRO-DEL-GERENTE-SE-COMPARA (1 ene 2027) — Venezuela. El libro del Gerente va por el id de su
 * ficha (`agentes`), no por el de su cuenta. La verificación lo buscaba con el de la cuenta: no lo
 * comparaba nunca y, con una sola venta de saldo, la mudanza se trancaba al verificar. Salió en el ensayo
 * de Carabobo en la nube. Datos sintéticos.
 */
const montar = async () => {
  const central = crearBasePruebas();
  const celda = crearBasePruebas();
  const { bucket } = crearAlmacenPruebas();
  await asegurarEsquema(central, null, 'DB');
  for (const sql of [
    "INSERT OR IGNORE INTO zonas(id,nombre,pais,lat,lng,moneda,zona_horaria) VALUES('VE-CAR-VALENCIA','Ensayo','VE',10,-68,'USD','America/Caracas')",
    "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,zona_id) VALUES('sim-gerente','g@example.invalid','Ejemplo','repartidor','!ensayo','VE-CAR-VALENCIA')",
    "INSERT INTO agentes(id,nombre,correo,zona_id,usuario_id) VALUES('sim-ficha','Ejemplo','g@example.invalid','VE-CAR-VALENCIA','sim-gerente')",
    "INSERT INTO agente_libro(id,agente_id,cuenta,monto,concepto,referencia) VALUES('al-1','sim-ficha','fondo',5000,'carga','ref-1'),('al-2','sim-ficha','fondo',-500,'venta_saldo','ref-2')",
  ])
    await central.prepare(sql).run();
  const paso = async (sentido: Sentido, p: Paso) => {
    for (let i = 0; ; i++) {
      const r = await pasoDeMudanza({ central, celda }, bucket, 'VE-CAR', sentido, p);
      if (r.hecho || i > 30) return r;
    }
  };
  const fondo = (db: D1Database) =>
    db.prepare('SELECT COALESCE(SUM(monto), 0) AS s FROM agente_libro').first<number>('s');
  return { central, celda, paso, fondo };
};

it('un Gerente con ventas se muda y vuelve, y su fondo no cambia', async () => {
  const { central, celda, paso, fondo } = await montar();
  const todos: Paso[] = ['plan', 'copiar', 'verificar', 'directorio', 'sesiones', 'quitar'];
  for (const p of todos) expect((await paso('ida', p)).hecho, p).toBe(true);
  expect([await fondo(central), await fondo(celda)]).toEqual([0, 4500]);
  for (const p of todos) expect((await paso('vuelta', p)).hecho, p).toBe(true);
  expect(await fondo(central)).toBe(4500);
}, 180_000);

it('una venta del Gerente durante la copia frena la mudanza', async () => {
  const { central, paso } = await montar();
  for (const p of ['plan', 'copiar'] as Paso[]) await paso('ida', p);
  await central
    .prepare(
      "INSERT INTO agente_libro(id,agente_id,cuenta,monto,concepto,referencia) VALUES('al-3','sim-ficha','fondo',-100,'venta_saldo','ref-3')",
    )
    .run();
  expect((await paso('ida', 'verificar')).saldosIguales).toBe(false);
  await expect(paso('ida', 'directorio')).rejects.toThrow();
}, 180_000);

it('cada libro de dinero busca a su dueño en la tabla que nombra su columna', async () => {
  const { central } = await montar();
  for (const l of LIBROS_DE_DINERO) {
    const { results } = await central
      .prepare(`SELECT "table" AS t FROM pragma_foreign_key_list('${l.tabla}') WHERE "from" = ?`)
      .bind(l.cuenta)
      .all<{ t: string }>();
    expect(results[0]?.t ?? 'usuarios', l.tabla).toBe(l.duenos ?? 'usuarios');
  }
}, 60_000);
