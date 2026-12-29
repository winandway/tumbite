import { intervaloQuieto } from './esperaProtegida';
import { metrosEntre } from '@tumbite/compartido';
import { esquema, valida } from './llegadaSegura';
import { ponerEnPunto } from './rutas/pinMataMapa';
type Viaje = {
  id: string;
  asignado_en: string;
  origen_lat: number;
  origen_lng: number;
  lejos: number | null;
  en_punto_en: string | null;
  salida: number | null;
  marca_lat: number | null;
  marca_lng: number | null;
};
const campos = `o.id,v.asignado_en,v.origen_lat,v.origen_lng,l.lejos,l.en_punto_en,p.salida,l.lat marca_lat,l.lng marca_lng`;
export async function observar(
  db: D1Database,
  conductor: string,
  d: { lat: number; lng: number; precision?: number | null },
  instante: number,
  viajeId?: string,
) {
  const f = await db
    .prepare(
      `SELECT ${campos},p.regla FROM operaciones o JOIN viajes v ON v.operacion_id=o.id
 LEFT JOIN llegadas_viaje l ON l.operacion_id=o.id JOIN proteccion_llegada p ON p.operacion_id=o.id AND p.conductor_id=o.conductor_id AND p.asignado_en=v.asignado_en
 WHERE v.estado='conductor_llego' AND o.conductor_id=? AND o.estado_general IN ('asignada','en_curso') AND o.tipo_operacion='viaje_pasajero' AND unixepoch(v.asignado_en)<=? LIMIT 1`,
    )
    .bind(conductor, instante)
    .first<Viaje & { regla: string | null }>();
  if (!f || (viajeId && f.id !== viajeId)) return;
  if (!f.regla) return;
  const r = esquema.parse(JSON.parse(f.regla));
  const edad = Math.floor(Date.now() / 1000) - instante;
  if (
    !r.activa ||
    edad < 0 ||
    edad > r.edad ||
    d.precision == null ||
    d.precision > 100 ||
    d.precision < 0
  )
    return;
  const metros = metrosEntre(d, { lat: f.origen_lat, lng: f.origen_lng });
  const cerca = valida(r, metros, d.precision, edad);
  const confirmaAhora =
    cerca && f.lejos && !f.en_punto_en && !f.salida
      ? await ponerEnPunto(db, f.id, conductor, f.asignado_en)
      : false;
  // Si el pasajero confirma un punto alternativo, no invalidar su respuesta en la siguiente lectura.
  const enMarcaConfirmada =
    f.lejos &&
    f.en_punto_en &&
    f.marca_lat != null &&
    f.marca_lng != null &&
    metrosEntre(d, { lat: f.marca_lat, lng: f.marca_lng }) <= r.tope;
  const fuera = metros > r.tope && !enMarcaConfirmada && (!f.lejos || Boolean(f.en_punto_en));
  if (fuera) {
    // Suspender cualquier cobro desde que se pierde la prueba. Una nueva confirmación reinicia la espera desde cero.
    await db.batch([
      db
        .prepare(
          `UPDATE proteccion_llegada SET salida=1 WHERE operacion_id=? AND conductor_id=? AND asignado_en=? AND EXISTS(SELECT 1 FROM viajes WHERE operacion_id=? AND estado='conductor_llego')`,
        )
        .bind(f.id, conductor, f.asignado_en, f.id),
      db
        .prepare(
          'UPDATE llegadas_viaje SET lejos=1,en_punto_en=NULL WHERE operacion_id=? AND changes()=1',
        )
        .bind(f.id),
    ]);
  }
  // Solo la presencia válida mantiene el contador. No guardar coordenadas si no se pidió trazado.
  if ((cerca || enMarcaConfirmada) && !f.salida) {
    // C-ESPERA-ACREDITADA. El mismo UPDATE descuenta una sola vez la parte
    // descubierta del tramo. El predicado de orden protege incluso dos envíos
    // simultáneos. Una confirmación nueva jamás arrastra el tiempo anterior.
    const inicio = 'unixepoch(COALESCE(l.en_punto_en,v.llego_en))';
    const anterior = `COALESCE(ultimo_gps,${inicio})`;
    await db
      .prepare(
        `UPDATE proteccion_llegada SET
         desde_gps=(SELECT CASE
           WHEN ultimo_gps IS NULL OR (l.lejos=1 AND COALESCE(desde_gps,0)<${inicio}) THEN MAX(?1,${inicio})
           WHEN ?1-${anterior}>?5 THEN unixepoch()
           ELSE MAX(COALESCE(desde_gps,0),${inicio}) + MAX(0,?1-MAX(${inicio},${anterior}+?6))
         END FROM viajes v JOIN llegadas_viaje l ON l.operacion_id=v.operacion_id WHERE v.operacion_id=?2),
         ultimo_gps=?1
         WHERE operacion_id=?2 AND conductor_id=?3 AND asignado_en=?4 AND salida=0
           AND (ultimo_gps IS NULL OR ultimo_gps<?1)
           AND EXISTS(SELECT 1 FROM viajes v JOIN operaciones o ON o.id=v.operacion_id
             JOIN llegadas_viaje l ON l.operacion_id=v.operacion_id
             WHERE o.id=?2 AND o.conductor_id=?3 AND v.asignado_en=?4 AND v.estado='conductor_llego'
               AND v.iniciado_en IS NULL AND (l.lejos=0 OR l.en_punto_en IS NOT NULL)
               AND (?7=1 OR ?1>=${inicio}))`,
      )
      .bind(
        instante,
        f.id,
        conductor,
        f.asignado_en,
        intervaloQuieto + r.edad,
        r.edad,
        Number(confirmaAhora),
      )
      .run();
  }
}
