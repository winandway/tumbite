import { expect, it } from 'vitest';
import { asegurarEsquema } from './esquema';
import { MARCAS_DE_BITACORA, pasoDeMudanza, type Paso, type Sentido } from './mudanza';
import { crearBasePruebas } from './pruebas/d1';
import { crearAlmacenPruebas } from './pruebas/r2';
import { ACCION_CORRIGE_ROBOT } from './rutas/kycBandeja';

/**
 * C-MARCAS-VIAJAN-CON-LA-CUENTA (25 dic 2026) — Venezuela. La bitácora del equipo se queda en la base
 * que la escribió, pero el robot de verificación y el fondo del Gerente la leen como marca en la base
 * de la cuenta. Al mudar un estado, esas marcas viajan con la cuenta, ida y vuelta, sin duplicarse.
 * Datos sintéticos, bases en memoria.
 */
it('la marca «a esta persona la mira una persona» y la constancia usada viajan con la cuenta, ida y vuelta', async () => {
  expect(MARCAS_DE_BITACORA).toContain(ACCION_CORRIGE_ROBOT);
  const central = crearBasePruebas();
  const celda = crearBasePruebas();
  const { bucket } = crearAlmacenPruebas();
  await asegurarEsquema(central, null, 'DB');
  for (const sql of [
    "INSERT OR IGNORE INTO zonas(id,nombre,pais,lat,lng,moneda,zona_horaria) VALUES('VE-CAR-VALENCIA','Ensayo','VE',10,-68,'USD','America/Caracas')",
    "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash) VALUES('sim-equipo','equipo@example.invalid','Equipo','admin','!ensayo')",
    "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,zona_id) VALUES('sim-conductor','c@example.invalid','Ejemplo','repartidor','!ensayo','VE-CAR-VALENCIA')",
    "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,zona_id) VALUES('sim-otro','o@example.invalid','Ejemplo','cliente','!ensayo',NULL)",
    `INSERT INTO auditoria_admin(actor_id,accion,objeto,antes_json,despues_json,creado_en) VALUES
       ('sim-equipo','${ACCION_CORRIGE_ROBOT}','usuario:sim-conductor','{}','{"motivo":"ensayo"}','2026-12-01 10:00:00'),
       ('sim-equipo','agente.fondo_bs.fondo','agente:sim-conductor',NULL,'{"constancia":"ensayo/1.jpg"}','2026-12-02 10:00:00'),
       ('sim-equipo','usuario.editar','usuario:sim-conductor',NULL,'{}','2026-12-03 10:00:00'),
       ('sim-equipo','${ACCION_CORRIGE_ROBOT}','usuario:sim-otro','{}','{}','2026-12-04 10:00:00')`,
  ])
    await central.prepare(sql).run();
  const mudar = async (sentido: Sentido) => {
    for (const p of ['plan', 'copiar', 'verificar', 'directorio', 'sesiones', 'quitar'] as Paso[])
      for (let i = 0; i < 30; i++) {
        const r = await pasoDeMudanza({ central, celda }, bucket, 'VE-CAR', sentido, p);
        if (r.hecho) break;
      }
  };
  const marcas = async (db: D1Database) =>
    (
      await db
        .prepare('SELECT accion, objeto FROM auditoria_admin ORDER BY creado_en')
        .all<{ accion: string; objeto: string }>()
    ).results.map((f) => `${f.accion} ${f.objeto}`);

  await mudar('ida');
  // En Carabobo: las dos marcas del conductor. Ni lo que no es marca ni la marca de otra persona.
  expect(await marcas(celda)).toEqual([
    `${ACCION_CORRIGE_ROBOT} usuario:sim-conductor`,
    'agente.fondo_bs.fondo agente:sim-conductor',
  ]);
  // La central conserva su bitácora entera.
  expect(await marcas(central)).toHaveLength(4);

  // Mientras Carabobo atiende, el equipo corrige allí otra vez; al volver, esa marca llega a la central.
  await celda
    .prepare(
      `INSERT INTO auditoria_admin(actor_id,accion,objeto,antes_json,despues_json,creado_en)
       VALUES ('sim-equipo','agente.fondo_bs.pedir_firma','agente:sim-conductor',NULL,'{"constancia":"ensayo/2.jpg"}','2026-12-20 10:00:00')`,
    )
    .run();
  await mudar('vuelta');
  const enCentral = await marcas(central);
  // La central conserva TODA su bitácora (también lo que no es marca) y suma lo anotado en Carabobo.
  expect(enCentral).toContain('usuario.editar usuario:sim-conductor');
  expect(enCentral).toHaveLength(5);
  expect(enCentral).toContain('agente.fondo_bs.pedir_firma agente:sim-conductor');
}, 180_000);
