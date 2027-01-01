import { expect, it } from 'vitest';
import { asegurarEsquema } from './esquema';
import { pasoDeMudanza, type Paso, type Sentido } from './mudanza';
import { crearBasePruebas } from './pruebas/d1';
import { crearAlmacenPruebas } from './pruebas/r2';

/**
 * C-VUELTA-CON-COMISIONES (1 ene 2027) — Venezuela. La comisión de cada viaje se anota a nombre de la
 * plataforma, que no es una cuenta de persona. El control del dinero solo contaba asientos de personas:
 * con un solo viaje cobrado en el estado, la vuelta atrás se paraba. Salió en el ensayo de Carabobo en
 * la nube. Datos sintéticos.
 */
const TODOS: Paso[] = ['plan', 'copiar', 'verificar', 'directorio', 'sesiones', 'quitar'];
const mudado = async () => {
  const central = crearBasePruebas();
  const celda = crearBasePruebas();
  const { bucket } = crearAlmacenPruebas();
  await asegurarEsquema(central, null, 'DB');
  for (const sql of [
    "INSERT OR IGNORE INTO zonas(id,nombre,pais,lat,lng,moneda,zona_horaria) VALUES('VE-CAR-VALENCIA','Ensayo','VE',10,-68,'USD','America/Caracas')",
    "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,zona_id) VALUES('sim-k','k@example.invalid','Ejemplo','repartidor','!ensayo','VE-CAR-VALENCIA')",
  ])
    await central.prepare(sql).run();
  const asiento = (db: D1Database, id: string, cuenta: string, monto: number) =>
    db
      .prepare(
        "INSERT INTO libro(id,cuenta_id,bolsillo,pais,moneda,monto,concepto,referencia) VALUES(?,?,'prepago','VE','USD',?,'ensayo',?)",
      )
      .bind(id, cuenta, monto, `ref-${id}`)
      .run();
  await asiento(central, 'l-recarga', 'sim-k', 2000);
  await asiento(central, 'l-vieja', 'tumbite', 50);
  const paso = async (sentido: Sentido, p: Paso) => {
    for (let i = 0; ; i++) {
      const r = await pasoDeMudanza({ central, celda }, bucket, 'VE-CAR', sentido, p);
      if (r.hecho || i > 30) return r;
    }
  };
  for (const p of TODOS) expect((await paso('ida', p)).hecho, p).toBe(true);
  // Ya encendido: un viaje cobrado en el estado.
  await asiento(celda, 'l-viaje', 'sim-k', -17);
  await asiento(celda, 'l-comision', 'tumbite', 17);
  return { central, celda, asiento, paso };
};

it('con un viaje cobrado en el estado, la vuelta trae el saldo y la comisión de Divoox', async () => {
  const { central, paso } = await mudado();
  for (const p of TODOS) expect((await paso('vuelta', p)).hecho, p).toBe(true);
  const { results } = await central
    .prepare('SELECT id, monto FROM libro ORDER BY id')
    .all<{ id: string; monto: number }>();
  expect(results.map((f) => [f.id, f.monto])).toEqual([
    ['l-comision', 17],
    ['l-recarga', 2000],
    ['l-viaje', -17],
    ['l-vieja', 50],
  ]);
}, 180_000);

it('una comisión anotada después del plan frena la vuelta: no se queda olvidada en el estado', async () => {
  const { celda, asiento, paso } = await mudado();
  for (const p of ['plan', 'copiar'] as Paso[]) await paso('vuelta', p);
  await asiento(celda, 'l-tarde', 'tumbite', 9);
  await expect(paso('vuelta', 'verificar')).rejects.toThrow('Conciliar los libros');
}, 180_000);
