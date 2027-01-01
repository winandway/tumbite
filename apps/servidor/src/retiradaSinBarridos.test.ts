import { expect, it } from 'vitest';
import { asegurarEsquema } from './esquema';
import {
  FILAS_SIN_INDICE,
  leerTablas,
  pasoDeMudanza,
  relacionesSinIndice,
  type Paso,
} from './mudanza';
import { crearBasePruebas } from './pruebas/d1';
import { crearAlmacenPruebas } from './pruebas/r2';

/**
 * C-RETIRADA-SIN-BARRIDOS (1 ene 2027) — Venezuela. Al quitar de la central lo ya mudado, cada cuenta
 * borrada hacía recorrer enteras las tablas grandes que la nombran sin índice: en el ensayo de Carabobo el
 * resto del país recibió errores a ratos durante casi dos minutos. Datos sintéticos.
 */
it('mientras se borra, ninguna tabla grande se recorre entera; al terminar no queda ningún índice de más', async () => {
  const central = crearBasePruebas();
  const celda = crearBasePruebas();
  const { bucket } = crearAlmacenPruebas();
  await asegurarEsquema(central, null, 'DB');
  await central
    .prepare(
      "INSERT OR IGNORE INTO zonas(id,nombre,pais,lat,lng,moneda,zona_horaria) VALUES('VE-CAR-VALENCIA','Ensayo','VE',10,-68,'USD','America/Caracas'),('VE-MER-VIGIA','Ensayo','VE',8,-71,'USD','America/Caracas')",
    )
    .run();
  // Los de Mérida se quedan en la central: sus filas son las que se recorrían con cada borrado.
  for (const [pre, zona] of [
    ['sim', 'VE-CAR-VALENCIA'],
    ['mer', 'VE-MER-VIGIA'],
  ]) {
    const ids = JSON.stringify(
      Array.from({ length: FILAS_SIN_INDICE + 50 }, (_, i) => `${pre}-${i}`),
    );
    await central
      .prepare(
        "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,zona_id) SELECT value, value || '@example.invalid','Ejemplo','cliente','!ensayo',? FROM json_each(?)",
      )
      .bind(zona, ids)
      .run();
    await central
      .prepare(
        "INSERT INTO sms_enviados(id,usuario_id,tipo,estado) SELECT value, value,'ensayo','enviado' FROM json_each(?)",
      )
      .bind(ids)
      .run();
  }

  const indices = async () =>
    (
      await central
        .prepare("SELECT name FROM sqlite_master WHERE type = 'index' ORDER BY name")
        .all<{ name: string }>()
    ).results.map((r) => r.name);
  const antes = await indices();
  const tablas = await leerTablas(central);
  expect(await relacionesSinIndice(central, tablas)).toContainEqual({
    tabla: 'sms_enviados',
    columna: 'usuario_id',
  });

  // En el momento de borrar cuentas se mira qué relaciones grandes siguen sin índice.
  const alBorrar: ReturnType<typeof relacionesSinIndice>[] = [];
  const espiada = new Proxy(central, {
    get(t, k) {
      const v: unknown = Reflect.get(t, k);
      if (typeof v !== 'function') return v;
      if (k !== 'prepare') return v.bind(t);
      return (sql: string) => {
        if (/^DELETE FROM "?usuarios"? /.test(sql.trim()))
          alBorrar.push(relacionesSinIndice(central, tablas));
        return t.prepare(sql);
      };
    },
  });
  for (const p of ['plan', 'copiar', 'verificar', 'directorio', 'sesiones', 'quitar'] as Paso[])
    for (let i = 0; i < 40; i++)
      if ((await pasoDeMudanza({ central: espiada, celda }, bucket, 'VE-CAR', 'ida', p)).hecho)
        break;
  expect(alBorrar.length).toBeGreaterThan(0);
  for (const x of await Promise.all(alBorrar)) expect(x).toEqual([]);
  expect(
    await central.prepare("SELECT COUNT(*) AS n FROM usuarios WHERE id LIKE 'sim-%'").first('n'),
  ).toBe(0);
  expect(await indices()).toEqual(antes);
}, 180_000);
