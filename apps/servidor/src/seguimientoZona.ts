import type { MotivoTrabada } from '@tumbite/compartido';
import type { QuienOpera } from './gerentesOperaciones';
import { tipoDe } from './tipoOperador';
import { ErrorDatos } from './validar';

// Misma regla que conductorDelTipo, en una lectura para todo el panel.
export async function delVehiculo<T>(
  db: D1Database,
  tipo: string | undefined,
  filas: T[],
  id: (f: T) => string,
) {
  if (!tipo || !filas.length) return filas;
  const { results } = await db
    .prepare(
      `SELECT conductor_id,tipo,carroceria FROM vehiculos
    WHERE conductor_id IN (SELECT value FROM json_each(?)) AND estado NOT IN ('rechazado','retirado')`,
    )
    .bind(JSON.stringify([...new Set(filas.map(id))]))
    .all<{ conductor_id: string; tipo: string; carroceria: string | null }>();
  const conVehiculo = new Set<string>(),
    permitidos = new Set<string>();
  for (const v of results) {
    const clase = tipoDe(v);
    if (clase) conVehiculo.add(v.conductor_id);
    if (clase === tipo) permitidos.add(v.conductor_id);
  }
  return filas.filter((f) => !conVehiculo.has(id(f)) || permitidos.has(id(f)));
}

const enZona = `FROM cuentas_trabadas t JOIN usuarios u ON u.id=t.conductor_id
 LEFT JOIN repartidores r ON r.usuario_id=t.conductor_id`;
const vigente = 't.zona_id=?1 AND COALESCE(r.zona_id,u.zona_id)=?1';

export async function seguimientoZona(db: D1Database, a: QuienOpera) {
  const { results } = await db
    .prepare(
      `SELECT t.id,t.conductor_id,u.nombre,t.motivo,t.resuelta_en,
    x.incidente_id, COALESCE(s.avisos,0) avisos
    ${enZona}
    LEFT JOIN contactos_seguimiento_zona x ON x.incidente_id=t.id AND x.zona_id=t.zona_id
    LEFT JOIN trabadas_seguimiento s ON s.conductor_id=t.conductor_id AND s.cerrado_en IS NULL
    WHERE ${vigente} AND (t.resuelta_en IS NULL OR t.resuelta_en>=datetime('now','-7 days'))
    ORDER BY t.resuelta_en IS NULL DESC,t.resuelta_en DESC,t.motivo='viaje_trabado' DESC,t.motivo='vehiculo_sin_fotos',t.desde,t.id`,
    )
    .bind(a.zona_id)
    .all<{
      id: string;
      conductor_id: string;
      nombre: string;
      motivo: MotivoTrabada;
      resuelta_en: string | null;
      incidente_id: string | null;
      avisos: number;
    }>();
  const por = new Map<
    string,
    {
      conductorId: string;
      nombre: string;
      motivos: { motivo: MotivoTrabada }[];
      incidentes: string[];
      estado: 'pendiente' | 'contactado' | 'resuelto';
      avisos: number;
    }
  >();
  for (const f of results) {
    let c = por.get(f.conductor_id);
    if (!c) {
      c = {
        conductorId: f.conductor_id,
        nombre: f.nombre,
        motivos: [],
        incidentes: [],
        estado: f.resuelta_en ? 'resuelto' : 'contactado',
        avisos: f.resuelta_en ? 0 : f.avisos,
      };
      por.set(f.conductor_id, c);
    }
    if (f.resuelta_en) continue;
    if (!f.incidente_id) c.estado = 'pendiente';
    c.incidentes.push(f.id);
    c.motivos.push({ motivo: f.motivo });
  }
  return delVehiculo(db, a.operador?.vehiculo, [...por.values()], (c) => c.conductorId);
}

export async function registrarContacto(
  db: D1Database,
  a: QuienOpera,
  id: string,
  incidentes: string[],
) {
  // La lista exacta debe seguir abierta. Un reintento conserva el primer registro.
  const r = await db
    .prepare(
      `WITH abiertos AS (SELECT t.id ${enZona} WHERE ${vigente}
      AND t.conductor_id=?2 AND t.resuelta_en IS NULL)
    INSERT INTO contactos_seguimiento_zona(incidente_id,zona_id,agente_id,operador_id)
    SELECT id,?1,?3,?4 FROM abiertos WHERE (SELECT COUNT(*) FROM abiertos)=json_array_length(?5)
      AND NOT EXISTS (SELECT id FROM abiertos EXCEPT SELECT value FROM json_each(?5))
    ON CONFLICT(incidente_id) DO UPDATE SET incidente_id=excluded.incidente_id RETURNING incidente_id`,
    )
    .bind(a.zona_id, id, a.id, a.operador?.id ?? null, JSON.stringify(incidentes))
    .all();
  if (!r.results.length)
    throw new ErrorDatos('El seguimiento cambió. Actualiza la lista.', undefined, 409);
}
