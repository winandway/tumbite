/**
 * C-CONTRATO-FIRMA (6 dic 2026) — todos los países. Frenos de la base para los contratos de zona:
 * lo firmado ya no se edita ni se borra, aunque alguien se salte el servidor.
 *
 * - Una vez firmado (firmado, contrafirmado o alterado), el texto, su huella, los datos, la plantilla y
 *   los datos de la firma no cambian: la base rechaza el cambio.
 * - Un contrato firmado no se borra.
 * - Un contrato no vuelve atrás de «firmado» a «enviado» o «visto».
 */
const FIRMADO = "OLD.estado IN ('firmado', 'contrafirmado', 'alterado')";

export const ESQUEMA_CONTRATOS: readonly string[] = [
  `CREATE TRIGGER IF NOT EXISTS contratos_firmado_inmutable
   BEFORE UPDATE OF texto_final, huella, datos, plantilla, zona_id, firmado_en, firma_nombre,
     firma_cedula, firma_correo, firma_celular, firma_ip, firma_aparato, firma_imagen, firma_empresa, firma_rif ON contratos
   WHEN ${FIRMADO}
     AND (NEW.texto_final IS NOT OLD.texto_final OR NEW.huella IS NOT OLD.huella
       OR NEW.datos IS NOT OLD.datos OR NEW.plantilla IS NOT OLD.plantilla
       OR NEW.zona_id IS NOT OLD.zona_id OR NEW.firmado_en IS NOT OLD.firmado_en
       OR NEW.firma_nombre IS NOT OLD.firma_nombre OR NEW.firma_cedula IS NOT OLD.firma_cedula
       OR NEW.firma_correo IS NOT OLD.firma_correo OR NEW.firma_celular IS NOT OLD.firma_celular
       OR NEW.firma_ip IS NOT OLD.firma_ip OR NEW.firma_aparato IS NOT OLD.firma_aparato
       OR NEW.firma_imagen IS NOT OLD.firma_imagen
       OR NEW.firma_empresa IS NOT OLD.firma_empresa OR NEW.firma_rif IS NOT OLD.firma_rif)
   BEGIN SELECT RAISE(ABORT, 'contrato_firmado_no_se_edita'); END`,
  `CREATE TRIGGER IF NOT EXISTS contratos_firmado_no_vuelve
   BEFORE UPDATE OF estado ON contratos
   WHEN ${FIRMADO} AND NEW.estado IN ('enviado', 'visto')
   BEGIN SELECT RAISE(ABORT, 'contrato_firmado_no_vuelve'); END`,
  `CREATE TRIGGER IF NOT EXISTS contratos_firmado_no_se_borra
   BEFORE DELETE ON contratos
   WHEN ${FIRMADO}
   BEGIN SELECT RAISE(ABORT, 'contrato_firmado_no_se_borra'); END`,
];
