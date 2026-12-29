import { z } from 'zod';
import { metrosEntre, sha256Texto } from '@tumbite/compartido';
import { leerToken, type Ctx } from './sesion';
import { ErrorDatos } from './validar';
import { firmaRecogida } from './recorridoGps';

const entero = (min: number, max: number) => z.number().int().min(min).max(max);
export const esquema = z
  .object({
    activa: z.boolean(),
    radio: entero(50, 200),
    tope: entero(50, 300),
    edad: entero(5, 60),
    ausencia: entero(3, 30),
  })
  .strict()
  .refine((r) => r.radio <= r.tope);
export type Regla = z.infer<typeof esquema>;
export const inicial: Regla = { activa: false, radio: 200, tope: 300, edad: 30, ausencia: 8 };
export function valida(r: Regla, m: number | null, p: number | null, edad: number) {
  return (
    m != null &&
    m >= 0 &&
    Number.isFinite(m) &&
    edad >= 0 &&
    edad <= r.edad &&
    (p == null || (p >= 0 && p <= 100)) &&
    m <= Math.min(r.tope, r.radio + (p ?? 0))
  );
}
// Solo filtra compatibilidad. La identidad sale de la sesión autenticada y
// la autorización de la lista de la empresa. Sin configuración, flujo anterior.
export const clave = 'espera_gps_driver_235_v1';
const piloto = z
  .object({
    conductores: z.array(z.string().min(1).max(64)).max(500),
    edad: entero(5, 60).optional(),
  })
  .strict();
export async function pilotoEspera(db: D1Database, conductor: string, app?: string) {
  if (app !== 'repartidor/0.1.235 android') return;
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave=?')
    .bind(clave)
    .first<{ valor: string }>();
  if (!f) return;
  try {
    const cfg = piloto.parse(JSON.parse(f.valor));
    if (cfg.conductores.includes(conductor))
      return JSON.stringify({ ...inicial, activa: true, edad: cfg.edad ?? inicial.edad });
  } catch {
    console.error('Espera GPS: configuración de piloto inválida. Se conserva el flujo anterior.');
  }
}
export type Punto = { lat: number; lng: number; precision_m: number | null; edad: number };
// El usuario normal no lleva sesionId. Derivar el vínculo en memoria tras
// autenticar, sin guardar ni devolver el valor de la sesión.
export function sesionRecogida(c: Ctx) {
  const token = leerToken(c);
  return token ? sha256Texto(token) : undefined;
}
export async function gps(db: D1Database, id: string, viaje?: string, sesion?: string) {
  const f = await db
    .prepare(
      `SELECT r.lat,r.lng,unixepoch()-unixepoch(r.ubicacion_en) edad,unixepoch(r.ubicacion_en) instante,
 unixepoch(v.asignado_en) asignacion, json_extract(v.recorrido_marcas,'$.recogida.firma') firma,
 json_extract(v.recorrido_marcas,'$.recogida.efectiva') efectiva,
 (SELECT x.precision_m FROM ubicaciones_recientes x WHERE x.usuario_id=r.usuario_id AND x.lat=r.lat AND x.lng=r.lng AND x.creado_en=r.ubicacion_en ORDER BY x.id DESC LIMIT 1) precision_m
 FROM repartidores r LEFT JOIN viajes v ON v.operacion_id=?2
 WHERE r.usuario_id=?1 AND r.lat IS NOT NULL AND r.lng IS NOT NULL AND r.ubicacion_en IS NOT NULL
 AND (?2 IS NULL OR r.ubicacion_en>=v.asignado_en)`,
    )
    .bind(id, viaje ?? null)
    .first<
      Punto & {
        instante: number;
        asignacion: number;
        firma: string | null;
        efectiva: number | null;
      }
    >();
  if (!f) return null;
  if (viaje && f.firma && (!sesion || f.firma !== firmaRecogida(viaje, id, f.asignacion, sesion)))
    return null;
  // No devolver el vínculo interno. Una marca anterior a la asignación nunca acredita presencia.
  const edad = f.efectiva == null ? f.edad : Math.max(f.edad, (Date.now() - f.efectiva) / 1000);
  const instante =
    f.efectiva == null ? f.instante : Math.min(f.instante, Math.floor(f.efectiva / 1000));
  return { lat: f.lat, lng: f.lng, precision_m: f.precision_m, edad, instante };
}
export async function vigente(db: D1Database, id: string) {
  const f = await db
    .prepare(
      `SELECT p.regla FROM proteccion_llegada p JOIN operaciones o ON o.id=p.operacion_id JOIN viajes v ON v.operacion_id=o.id WHERE p.operacion_id=? AND p.conductor_id=o.conductor_id AND p.asignado_en=v.asignado_en`,
    )
    .bind(id)
    .first<{ regla: string }>();
  return f ? esquema.parse(JSON.parse(f.regla)) : inicial;
}
export async function comprobarEspera(
  db: D1Database,
  id: string,
  conductor: string,
  origen: { lat: number; lng: number },
  segundos: number | null,
  ausencia: boolean,
) {
  const r = await vigente(db, id);
  if (!r.activa) return;
  const l = await db
    .prepare('SELECT lejos,en_punto_en FROM llegadas_viaje WHERE operacion_id=?')
    .bind(id)
    .first<{ lejos: number; en_punto_en: string | null }>();
  if (!l || (l.lejos && !l.en_punto_en))
    throw new ErrorDatos(
      'Llegada pendiente. Acércate al punto de recogida o contacta a soporte.',
      undefined,
      409,
    );
  if (ausencia) {
    const d = await gps(db, conductor);
    if (
      !d ||
      !valida(r, metrosEntre(d, origen), d.precision_m, d.edad) ||
      (segundos ?? 0) < r.ausencia * 60
    )
      throw new ErrorDatos(
        'Para declarar una ausencia necesitas estar en el punto y completar la espera. Puedes pedir ayuda.',
        undefined,
        409,
      );
  }
}

export async function validarConsulta(db: D1Database, id: string) {
  // El GET del pasajero no trae una lectura nueva. Con protección, solo el
  // gesto, observar() con GPS posterior o la confirmación explícita acreditan.
  return !(await vigente(db, id)).activa;
}
