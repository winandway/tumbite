import { REQUISITOS_DEL_SEGURO } from '@tumbite/compartido';

/**
 * C-SEGURO-UNICO en el servidor (12 dic 2026, decisión de negocio de Richard) — todos los países.
 * La regla está en `packages/compartido/src/seguroUnico.ts`: al conductor se le pide UN solo papel,
 * «Seguro», y ese papel aprobado cumple los dos requisitos del catálogo.
 *
 * Aquí viven dos cosas:
 * 1. `cumpleSeguro`: lo que se escribe en `cumplimientos` cada vez que alguien decide sobre el seguro
 *    de un vehículo (la ficha, la verificación automática, la foto que sube el equipo, el registro
 *    hecho por el equipo). Siempre los DOS requisitos, con el mismo estado y la misma fecha.
 * 2. `unirSeguros`: la reparación de arranque, una sola vez. Lo que ya estaba subido como «seguro de
 *    pasajeros» pasa a ser el seguro, y quien tenía cualquiera de los dos aprobado queda cumplido en
 *    los dos requisitos. A nadie se le quita un aprobado ni se le pide de nuevo.
 */

type Db = D1Database;

const SQL_CUMPLE = `INSERT INTO cumplimientos (conductor_id, vehiculo_id, requisito, estado, fuente, fuente_id, vence_en, aprobado_por)
 VALUES (?, ?, ?, ?, 'documento_vehiculo', ?, ?, ?)
 ON CONFLICT(conductor_id, vehiculo_id, requisito) DO UPDATE SET estado = excluded.estado,
   fuente = excluded.fuente, fuente_id = excluded.fuente_id, vence_en = excluded.vence_en,
   aprobado_por = excluded.aprobado_por, actualizado_en = datetime('now')`;

/** Las sentencias que dejan el seguro de un vehículo escrito en los dos requisitos del catálogo. */
export function cumpleSeguro(
  db: Db,
  d: {
    conductorId: string;
    vehiculoId: string;
    estado: 'aprobado' | 'rechazado';
    documentoId: string;
    venceEn: string | null;
    por: string;
  },
): D1PreparedStatement[] {
  return REQUISITOS_DEL_SEGURO.map((requisito) =>
    db
      .prepare(SQL_CUMPLE)
      .bind(d.conductorId, d.vehiculoId, requisito, d.estado, d.documentoId, d.venceEn, d.por),
  );
}

export const CLAVE_SEGURO_UNICO = 'reparacion:seguro-unico:1';
export const CLAVE_SEGURO_UNICO_RESULTADO = 'reparacion:seguro-unico:1:resultado';

const VIVOS = "('pendiente', 'aprobado', 'rechazado')";
const VIGENTE = (a: string) => `(${a}.vence_en IS NULL OR ${a}.vence_en > datetime('now'))`;
const HAY_SEGURO = (estados: string, extra = '') =>
  `EXISTS (SELECT 1 FROM vehiculo_documentos s WHERE s.vehiculo_id = vehiculo_documentos.vehiculo_id
            AND s.tipo = 'seguro' AND s.estado IN ${estados}${extra})`;

/**
 * Los pasos, en orden. Después de correr no queda ningún «seguro de pasajeros» vivo y cada vehículo
 * tiene, como mucho, un seguro vivo (la misma regla del disparador `vehiculo_documentos_reemplaza`).
 */
export const SQL_UNIR_SEGUROS: readonly string[] = [
  // 1. Ya tiene su seguro aprobado y vigente: el de pasajeros sobra (queda en el historial).
  `UPDATE vehiculo_documentos SET estado = 'reemplazado'
    WHERE tipo = 'seguro_pasajeros' AND estado IN ${VIVOS}
      AND ${HAY_SEGURO("('aprobado')", ` AND ${VIGENTE('s')}`)}`,
  // 2. Solo tenía aprobado el de pasajeros: ese pasa a ser su seguro. Lo que tuviera a medias como
  //    seguro queda en el historial (lo aprobado manda: no se le pide de nuevo).
  `UPDATE vehiculo_documentos SET estado = 'reemplazado'
    WHERE tipo = 'seguro' AND estado IN ('pendiente', 'rechazado')
      AND EXISTS (SELECT 1 FROM vehiculo_documentos p WHERE p.vehiculo_id = vehiculo_documentos.vehiculo_id
                   AND p.tipo = 'seguro_pasajeros' AND p.estado = 'aprobado' AND ${VIGENTE('p')})`,
  `UPDATE vehiculo_documentos SET tipo = 'seguro'
    WHERE tipo = 'seguro_pasajeros' AND estado = 'aprobado' AND ${VIGENTE('vehiculo_documentos')}`,
  // 3. Ninguno aprobado y su seguro ya está en revisión: se revisa ese; el de pasajeros sobra.
  `UPDATE vehiculo_documentos SET estado = 'reemplazado'
    WHERE tipo = 'seguro_pasajeros' AND estado IN ${VIVOS} AND ${HAY_SEGURO("('pendiente')")}`,
  // 4. Solo le queda el de pasajeros: ese es su seguro. Un seguro rechazado o ya vencido queda atrás.
  `UPDATE vehiculo_documentos SET estado = 'reemplazado'
    WHERE tipo = 'seguro' AND estado IN ('rechazado', 'aprobado')
      AND EXISTS (SELECT 1 FROM vehiculo_documentos p WHERE p.vehiculo_id = vehiculo_documentos.vehiculo_id
                   AND p.tipo = 'seguro_pasajeros' AND p.estado IN ${VIVOS})`,
  `UPDATE vehiculo_documentos SET tipo = 'seguro' WHERE tipo = 'seguro_pasajeros' AND estado IN ${VIVOS}`,
  // 5. Quien tiene su seguro aprobado y vigente queda cumplido en los dos requisitos del catálogo.
  ...REQUISITOS_DEL_SEGURO.map(
    (
      requisito,
    ) => `INSERT INTO cumplimientos (conductor_id, vehiculo_id, requisito, estado, fuente, fuente_id, vence_en, aprobado_por)
   SELECT v.conductor_id, v.id, '${requisito}', 'aprobado',
          CASE WHEN d.revisado_por IS NULL THEN 'sistema' ELSE 'documento_vehiculo' END,
          d.id, d.vence_en, d.revisado_por
     FROM vehiculo_documentos d JOIN vehiculos v ON v.id = d.vehiculo_id
    WHERE d.tipo = 'seguro' AND d.estado = 'aprobado' AND ${VIGENTE('d')}
      AND NOT EXISTS (SELECT 1 FROM cumplimientos c
                       WHERE c.conductor_id = v.conductor_id AND c.vehiculo_id = v.id
                         AND c.requisito = '${requisito}' AND c.estado = 'aprobado'
                         AND ${VIGENTE('c')})
   ON CONFLICT(conductor_id, vehiculo_id, requisito) DO UPDATE SET estado = excluded.estado,
     fuente = excluded.fuente, fuente_id = excluded.fuente_id, vence_en = excluded.vence_en,
     aprobado_por = excluded.aprobado_por, actualizado_en = datetime('now')`,
  ),
];

/**
 * Corre una sola vez, dentro de la migración de arranque. La marca en `config` se toma ANTES de
 * empezar con `INSERT OR IGNORE`: si dos servidores arrancan a la vez, solo uno la consigue.
 * Devuelve cuántas filas tocó cada paso, o null si ya había corrido.
 */
export async function unirSeguros(db: Db): Promise<number[] | null> {
  const marca = await db
    .prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, 'corriendo')")
    .bind(CLAVE_SEGURO_UNICO)
    .run();
  if (!Number(marca.meta?.changes ?? 0)) return null;
  const hechos = await db.batch(SQL_UNIR_SEGUROS.map((sql) => db.prepare(sql)));
  const filas = hechos.map((r) => Number(r.meta?.changes ?? 0));
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_SEGURO_UNICO_RESULTADO, JSON.stringify(filas)),
    db
      .prepare(
        "UPDATE config SET valor = 'hecha', actualizado_en = datetime('now') WHERE clave = ?",
      )
      .bind(CLAVE_SEGURO_UNICO),
  ]);
  console.warn('esquema: los dos seguros quedaron en uno (C-SEGURO-UNICO)', filas);
  return filas;
}
