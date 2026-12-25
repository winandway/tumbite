import { expect, it } from 'vitest';
import { asegurarEsquema } from './esquema';
import { pasoDeMudanza, type Paso, type Sentido } from './mudanza';
import { crearBasePruebas } from './pruebas/d1';
import { crearAlmacenPruebas } from './pruebas/r2';

/**
 * C-CASOS-DE-DINERO-VIAJAN (25 dic 2026) — Venezuela. Los casos de la bandeja de dinero SALEN de los
 * datos (una incidencia, un pedido, una recarga); lo que el equipo ya hizo con cada uno (resuelto, en
 * revisión, sus notas) se guarda aparte. Al mudar un estado viajaba el dato y no el seguimiento: un caso
 * ya resuelto habría vuelto a aparecer abierto en la bandeja de ese estado. Datos sintéticos.
 */
it('el seguimiento de un caso de dinero viaja con su caso, ida y vuelta, sin duplicar notas', async () => {
  const central = crearBasePruebas();
  const celda = crearBasePruebas();
  const { bucket } = crearAlmacenPruebas();
  await asegurarEsquema(central, null, 'DB');
  for (const sql of [
    "INSERT OR IGNORE INTO zonas(id,nombre,pais,lat,lng,moneda,zona_horaria) VALUES('VE-CAR-VALENCIA','Ensayo','VE',10,-68,'USD','America/Caracas')",
    "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash) VALUES('sim-equipo','equipo@example.invalid','Equipo','admin','!ensayo')",
    "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,zona_id) VALUES('sim-conductor','c@example.invalid','Ejemplo','repartidor','!ensayo','VE-CAR-VALENCIA')",
    "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,zona_id) VALUES('sim-otro','o@example.invalid','Ejemplo','repartidor','!ensayo',NULL)",
    "INSERT INTO incidencias_dinero(id,tipo,referencia,cuenta_id,pais,moneda,detalle) VALUES('inc-car','faltante','ref-car','sim-conductor','VE','USD','ensayo')",
    "INSERT INTO incidencias_dinero(id,tipo,referencia,cuenta_id,pais,moneda,detalle) VALUES('inc-otra','faltante','ref-otra','sim-otro','VE','USD','ensayo')",
    "INSERT INTO casos_dinero(clave,estado,responsable_id) VALUES('incidencia:inc-car','resuelto','sim-equipo'),('incidencia:inc-otra','en_revision','sim-equipo')",
    "INSERT INTO casos_dinero_historial(clave,accion,nota,autor_id,idempotencia) VALUES('incidencia:inc-car','resolver','ensayo','sim-equipo','incidencia:inc-car:uno'),('incidencia:inc-otra','tomar','ensayo','sim-equipo','incidencia:inc-otra:uno')",
  ])
    await central.prepare(sql).run();
  const mudar = async (sentido: Sentido) => {
    for (const p of ['plan', 'copiar', 'verificar', 'directorio', 'sesiones', 'quitar'] as Paso[])
      for (let i = 0; i < 30; i++) {
        const r = await pasoDeMudanza({ central, celda }, bucket, 'VE-CAR', sentido, p);
        if (p === 'verificar' && r.hecho) expect(r.diferencias, sentido).toEqual({});
        if (r.hecho) break;
      }
  };
  const casos = async (db: D1Database) =>
    (
      await db
        .prepare('SELECT clave, estado FROM casos_dinero ORDER BY clave')
        .all<{ clave: string; estado: string }>()
    ).results.map((f) => `${f.clave} ${f.estado}`);
  const notas = async (db: D1Database) =>
    (
      await db
        .prepare('SELECT idempotencia FROM casos_dinero_historial ORDER BY idempotencia')
        .all<{ idempotencia: string }>()
    ).results.map((f) => f.idempotencia);

  await mudar('ida');
  // En Carabobo: solo su caso, con lo que el equipo ya hizo. El de otra persona no.
  expect(await casos(celda)).toEqual(['incidencia:inc-car resuelto']);
  expect(await notas(celda)).toEqual(['incidencia:inc-car:uno']);

  // El equipo lo reabre desde Carabobo y deja otra nota; al volver, la central lo sabe y no duplica nada.
  await celda
    .prepare("UPDATE casos_dinero SET estado = 'en_revision' WHERE clave = 'incidencia:inc-car'")
    .run();
  await celda
    .prepare(
      "INSERT INTO casos_dinero_historial(clave,accion,nota,autor_id,idempotencia) VALUES('incidencia:inc-car','reabrir','ensayo','sim-equipo','incidencia:inc-car:dos')",
    )
    .run();
  await mudar('vuelta');
  expect(await casos(central)).toEqual([
    'incidencia:inc-car en_revision',
    'incidencia:inc-otra en_revision',
  ]);
  expect(await notas(central)).toEqual([
    'incidencia:inc-car:dos',
    'incidencia:inc-car:uno',
    'incidencia:inc-otra:uno',
  ]);
}, 180_000);
