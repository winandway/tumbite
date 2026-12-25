import { expect, it } from 'vitest';
import { asegurarEsquema } from './esquema';
import { pasoDeMudanza, type Paso, type Sentido } from './mudanza';
import { crearBasePruebas } from './pruebas/d1';
import { crearAlmacenPruebas } from './pruebas/r2';

/**
 * C-NUMERACION-POR-ESTADO (25 dic 2026) — Venezuela. Muchas tablas numeran sus filas solas (1, 2, 3…).
 * Con un estado en su base, la central y el estado seguían la MISMA cuenta: al devolver el estado
 * (la reversión), su fila número N pisaba la fila número N de otra persona en la central, y la
 * verificación lo daba por bueno. Datos sintéticos, bases en memoria.
 */
it('devolver un estado a la central no pisa ni pierde filas numeradas de nadie', async () => {
  const central = crearBasePruebas();
  const celda = crearBasePruebas();
  const { bucket } = crearAlmacenPruebas();
  await asegurarEsquema(central, null, 'DB');
  const rastro = (db: D1Database, u: string, app: string) =>
    db
      .prepare("INSERT INTO rastro_cuenta (usuario_id, tipo, app) VALUES (?, 'entrada', ?)")
      .bind(u, app)
      .run();
  const aviso = (db: D1Database, u: string, titulo: string) =>
    db
      .prepare(
        "INSERT INTO avisos_enviados (usuario_id, titulo_es, cuerpo_es, titulo_en, cuerpo_en) VALUES (?, ?, '-', '-', '-')",
      )
      .bind(u, titulo)
      .run();
  for (const sql of [
    "INSERT OR IGNORE INTO zonas(id,nombre,pais,lat,lng,moneda,zona_horaria) VALUES('VE-CAR-VALENCIA','Ensayo','VE',10,-68,'USD','America/Caracas')",
    "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,zona_id) VALUES('sim-carabobo','c@example.invalid','Ejemplo','cliente','!ensayo','VE-CAR-VALENCIA')",
    "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,zona_id) VALUES('sim-otra','o@example.invalid','Ejemplo','cliente','!ensayo',NULL)",
  ])
    await central.prepare(sql).run();
  await rastro(central, 'sim-carabobo', 'antes-c');
  await rastro(central, 'sim-otra', 'antes-o');
  await aviso(central, 'sim-carabobo', 'antes-c');
  await aviso(central, 'sim-otra', 'antes-o');

  const mudar = async (sentido: Sentido) => {
    for (const p of ['plan', 'copiar', 'verificar', 'directorio', 'sesiones', 'quitar'] as Paso[])
      for (let i = 0; i < 30; i++) {
        const r = await pasoDeMudanza({ central, celda }, bucket, 'VE-CAR', sentido, p);
        if (p === 'verificar' && r.hecho) expect(r.diferencias, sentido).toEqual({});
        if (r.hecho) break;
      }
  };
  await mudar('ida');
  // Carabobo atiende desde su base y la central sigue con los demás: las dos escriben a la vez.
  await rastro(celda, 'sim-carabobo', 'durante-c');
  await aviso(celda, 'sim-carabobo', 'durante-c');
  await rastro(central, 'sim-otra', 'durante-o');
  await aviso(central, 'sim-otra', 'durante-o');
  await mudar('vuelta');

  const de = async (tabla: string, col: string, u: string) =>
    (
      await central
        .prepare(`SELECT ${col} AS v FROM ${tabla} WHERE usuario_id = ? ORDER BY ${col}`)
        .bind(u)
        .all<{ v: string }>()
    ).results.map((f) => f.v);
  expect(await de('rastro_cuenta', 'app', 'sim-otra')).toEqual(['antes-o', 'durante-o']);
  expect(await de('rastro_cuenta', 'app', 'sim-carabobo')).toEqual(['antes-c', 'durante-c']);
  expect(await de('avisos_enviados', 'titulo_es', 'sim-otra')).toEqual(['antes-o', 'durante-o']);
  expect(await de('avisos_enviados', 'titulo_es', 'sim-carabobo')).toEqual([
    'antes-c',
    'durante-c',
  ]);
  // Y en Carabobo no queda nada de la cuenta.
  expect(await celda.prepare('SELECT count(*) AS n FROM rastro_cuenta').first<number>('n')).toBe(0);
}, 180_000);
