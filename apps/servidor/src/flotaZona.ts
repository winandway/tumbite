import { MINUTOS_CONECTADO_SIN_UBICACION } from './conectadosReales';
import { tipoDe } from './tipoOperador';
type Fila = {
  tipo: string | null;
  carroceria: string | null;
  conectado: number;
  ubicacion_en: string | null;
  ocupado: number;
};
type Cuenta = [registrados: number, conectados: number, enCarrera: number];
// El permiso «camión» abarca toda la carga, pero una pickup no es un camión.
export function claseFlota(tipo: string | null, carroceria: string | null) {
  if (tipo !== 'carro') return tipo ?? 'sin';
  if (carroceria?.startsWith('camion_')) return 'camion';
  return !carroceria || carroceria === 'auto' ? 'carro' : carroceria;
}
export function resumirFlota(filas: Fila[], ahora = Date.now()) {
  const resumen = new Map<string, Cuenta>([
    ['moto', [0, 0, 0]],
    ['carro', [0, 0, 0]],
    ['camion', [0, 0, 0]],
  ]);
  for (const f of filas) {
    const tipo = claseFlota(f.tipo, f.carroceria);
    const fila: Cuenta = resumen.get(tipo) ?? [0, 0, 0];
    resumen.set(tipo, fila);
    fila[0]++;
    const conectado =
      f.conectado &&
      f.ubicacion_en &&
      Math.round((ahora - Date.parse(f.ubicacion_en.replace(' ', 'T') + 'Z')) / 60000) <=
        MINUTOS_CONECTADO_SIN_UBICACION;
    if (conectado) {
      fila[1]++;
      if (f.ocupado) fila[2]++;
    }
  }
  return Object.fromEntries(resumen);
}
// Mismo universo que Operación de ciudad. Solo se exponen agregados, sin limitar al directorio.
export async function flotaZona(db: D1Database, zona: string, tipo?: string) {
  const { results } = await db
    .prepare(
      `SELECT v.tipo,v.carroceria,r.conectado,r.ubicacion_en,
 EXISTS(SELECT 1 FROM operaciones o WHERE o.conductor_id=u.id AND o.estado_general IN ('asignada','en_curso')) ocupado
 FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id=u.id
 LEFT JOIN vehiculos v ON v.id=(SELECT v2.id FROM vehiculos v2 WHERE v2.conductor_id=u.id AND v2.estado NOT IN ('rechazado','retirado') ORDER BY (v2.estado='aprobado') DESC,v2.creado_en DESC,v2.id LIMIT 1)
 WHERE u.rol='repartidor' AND u.activo=1 AND (r.zona_id=?1 OR r.zona_base_id=?1 OR u.zona_id=?1)`,
    )
    .bind(zona)
    .all<Fila>();
  return resumirFlota(
    tipo
      ? results.filter((f) => f.tipo && tipoDe({ tipo: f.tipo, carroceria: f.carroceria }) === tipo)
      : results,
  );
}
