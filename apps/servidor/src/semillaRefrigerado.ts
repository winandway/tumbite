import {
  PRECIO_REFRIGERADO_APROBADO,
  ZONAS_REFRIGERADO_APROBADO,
  factorRefrigeradoDesdeCava,
} from '@tumbite/compartido';
import { nuevoId } from './cripto';
import { leerMarcaSemilla, semillaPorCorrer } from './semillaTabuladorVigia';

/**
 * C-CARGA-REFRIGERADA, precio aprobado (13 dic 2026, Richard por Gerencia: «30 % sobre el camión cava y
 * mínimo 25 USD por viaje en Valencia… las demás ciudades apagadas hasta nueva orden») — Venezuela.
 *
 * UNA sola vez por base, Valencia enciende el camión refrigerado en su tarifa de Carga activa: el factor
 * sale de la cava de la ciudad (+30 %) y el viaje refrigerado nunca baja de 25 USD. Es una tarifa NUEVA
 * (la de antes queda cerrada, como al guardar desde el panel), con su motivo y la marca.
 * - Sin tarifa de Carga activa en Valencia (o sin cava, o en otra moneda) no escribe nada ni pone la
 *   marca: lo vuelve a intentar en la publicación siguiente.
 * - Si el equipo ya le puso precio al refrigerado desde el panel, no lo pisa: solo pone la marca.
 * - Después de la marca, el precio es del panel (otra publicación no lo toca). Se revisa a las dos
 *   semanas con los conductores fundadores.
 * - Presupuesto (regla de la nube): como mucho tres escrituras (cerrar la tarifa de antes, la nueva y la
 *   marca).
 */
export const CLAVE_SEMILLA_REFRIGERADO = 'semilla:refrigerado-valencia:v1';

type FilaTarifa = Record<string, unknown> & {
  id: string;
  zona_id: string;
  moneda: string;
  carga_cerrado_pb: number | null;
  carga_refrigerado_pb: number | null;
};

/** Lo que la semilla escribe en la tarifa copiada (y lo que NO copia de la de antes). */
const NO_SE_COPIA = new Set(['id', 'activa', 'creada_en', 'cerrada_en', 'motivo', 'creada_por']);

const leerMarca = async (db: D1Database) =>
  leerMarcaSemilla(
    (
      await db
        .prepare('SELECT valor FROM config WHERE clave = ?')
        .bind(CLAVE_SEMILLA_REFRIGERADO)
        .first<{ valor: string }>()
    )?.valor,
  );

const marcar = (db: D1Database, valor: object) =>
  db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
    )
    .bind(CLAVE_SEMILLA_REFRIGERADO, JSON.stringify(valor));

export type ResultadoSemillaRefrigerado =
  | { hecho: false; motivo: 'ya_sembrado' | 'sin_tarifa' }
  | { hecho: true; zona: string; tarifaId: string | null; factorPb: number | null };

export async function sembrarRefrigerado(db: D1Database): Promise<ResultadoSemillaRefrigerado> {
  if (!semillaPorCorrer(await leerMarca(db))) return { hecho: false, motivo: 'ya_sembrado' };
  const zona = ZONAS_REFRIGERADO_APROBADO[0];
  const t = await db
    .prepare(
      "SELECT * FROM tarifas_viaje WHERE servicio_id = 'carga' AND zona_id = ? AND activa = 1 ORDER BY creada_en DESC LIMIT 1",
    )
    .bind(zona)
    .first<FilaTarifa>();
  if (!t || !t.carga_cerrado_pb || t.moneda !== PRECIO_REFRIGERADO_APROBADO.moneda)
    return { hecho: false, motivo: 'sin_tarifa' };
  // El equipo ya le puso precio desde el panel: es suyo.
  if (t.carga_refrigerado_pb) {
    await marcar(db, { hecha: true, zona, tarifaId: null, nota: 'precio del panel' }).run();
    return { hecho: true, zona, tarifaId: null, factorPb: null };
  }
  const factorPb = factorRefrigeradoDesdeCava(
    t.carga_cerrado_pb,
    PRECIO_REFRIGERADO_APROBADO.sobreCavaPb,
  );
  const id = nuevoId();
  const nueva: Record<string, unknown> = {
    ...Object.fromEntries(Object.entries(t).filter(([k]) => !NO_SE_COPIA.has(k))),
    id,
    activa: 1,
    motivo: 'C-CARGA-REFRIGERADA: precio aprobado por Richard (+30 % sobre la cava, mínimo 25 USD)',
    carga_refrigerado_pb: factorPb,
    carga_refrigerado_minimo: PRECIO_REFRIGERADO_APROBADO.minimo,
  };
  const columnas = Object.keys(nueva);
  await db.batch([
    db
      .prepare(
        "UPDATE tarifas_viaje SET activa = 0, cerrada_en = datetime('now') WHERE id = ? AND activa = 1",
      )
      .bind(t.id),
    db
      .prepare(
        `INSERT INTO tarifas_viaje (${columnas.join(', ')}) VALUES (${columnas.map(() => '?').join(', ')})`,
      )
      .bind(...columnas.map((k) => new Map(Object.entries(nueva)).get(k) ?? null)),
    marcar(db, { hecha: true, zona, tarifaId: id, factorPb }),
  ]);
  return { hecho: true, zona, tarifaId: id, factorPb };
}
