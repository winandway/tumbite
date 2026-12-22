import { CONFIANZA_VERDE } from './verificacionIa';
import { ROBOT_ID } from './rutas/kycBandeja';

// C-KYC-PLAZO. Comparación agregada por país. No selecciona imágenes, números ni vectores faciales.
// Solo decisiones humanas sobre las mismas piezas que se compararon antes de la decisión.
export const SQL_PATRON_IDENTIDAD = `SELECT k.estado,count(distinct k.usuario_id) total
FROM kyc k JOIN usuarios u ON u.id=k.usuario_id
JOIN verificacion_caras c ON c.conductor_id=k.usuario_id
JOIN verificacion_fotos f ON f.conductor_id=k.usuario_id AND f.clave=k.doc_frente AND f.paso='doc_frente'
JOIN verificacion_fotos s ON s.conductor_id=k.usuario_id AND s.clave=k.selfie AND s.paso='cara'
WHERE u.rol='repartidor' AND u.es_prueba=0 AND k.estado IN ('aprobado','rechazado')
AND k.revisado_por<>?1 AND f.pais=?2 AND k.usuario_id<>?3
AND EXISTS (
 SELECT 1 FROM kyc actual
 JOIN verificacion_caras comparacion ON comparacion.conductor_id=actual.usuario_id
 JOIN verificacion_fotos doc ON doc.conductor_id=actual.usuario_id AND doc.clave=actual.doc_frente AND doc.paso='doc_frente'
 JOIN verificacion_fotos cara ON cara.conductor_id=actual.usuario_id AND cara.clave=actual.selfie AND cara.paso='cara'
 JOIN verificacion_permiso_ia permiso ON permiso.conductor_id=actual.usuario_id AND permiso.acepto=1
 WHERE actual.usuario_id=?3 AND actual.estado='pendiente' AND doc.pais=?2 AND cara.pais=?2
 AND doc.estado='vigente' AND cara.estado='vigente'
 AND comparacion.comparado_en>=doc.creado_en AND comparacion.comparado_en>=cara.creado_en
 AND comparacion.resultado='misma' AND comparacion.color='verde' AND comparacion.confianza>=?4
 AND doc.ia_color='verde' AND cara.ia_color='verde' AND doc.ia_confianza>=?4 AND cara.ia_confianza>=?4
)
AND EXISTS (SELECT 1 FROM usuarios a WHERE a.id=k.revisado_por AND a.rol='admin')
AND EXISTS (SELECT 1 FROM verificacion_permiso_ia p WHERE p.conductor_id=k.usuario_id AND p.acepto=1) AND s.pais=f.pais
AND f.ia_color='verde' AND s.ia_color='verde' AND c.resultado='misma' AND c.color='verde'
AND c.confianza>=?4 AND f.ia_confianza>=?4 AND s.ia_confianza>=?4
AND c.comparado_en<=k.revisado_en AND f.creado_en<=k.revisado_en AND s.creado_en<=k.revisado_en AND c.comparado_en>=s.creado_en AND c.comparado_en>=f.creado_en GROUP BY k.estado`;

export async function historialCompatible(db: D1Database, pais: string, id: string) {
  const { results } = await db
    .prepare(SQL_PATRON_IDENTIDAD)
    .bind(ROBOT_ID, pais, id, CONFIANZA_VERDE)
    .all<{ estado: string; total: number }>();
  // Umbral operativo conservador, no una estimación de la tasa de fraude.
  return (
    results.some((r) => r.estado === 'aprobado' && r.total >= 30) &&
    !results.some((r) => r.estado === 'rechazado' && r.total > 0)
  );
}
