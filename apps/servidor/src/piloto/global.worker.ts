import { globalEnsayo } from './servidores';

// El estado de salud comprueba la base incluso cuando el laboratorio está cerrado.
// Solo lee metadatos y las cuatro filas de configuración, nunca identidades ni sesiones.
export default {
  async fetch(r: Request, e: Parameters<typeof globalEnsayo>[1]) {
    const respuesta = await globalEnsayo(r, e);
    if (r.method !== 'GET' || respuesta.status !== 204) return respuesta;
    try {
      const fila = await e.GLOBAL.prepare(
        `SELECT 1 AS ok FROM piloto_versiones
         WHERE destino='divoox-global-pruebas' AND version=1
         AND (SELECT COUNT(*) FROM piloto_versiones)=1
         AND (SELECT COUNT(*) FROM piloto_servicios)=4
         AND (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN
           ('piloto_directorio','piloto_residencias','piloto_cambios_aprobados',
            'piloto_sesiones_origen','piloto_pases','piloto_consultas','piloto_intentos','piloto_auditoria'))=8
         AND (SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name IN
           ('piloto_cambia_estado','piloto_cambia_origen','piloto_aplicar_cambio'))=3`,
      ).first<{ ok: number }>();
      if (fila?.ok === 1) return respuesta;
    } catch {
      // El 503 señala el fallo sin exponer la consulta ni la respuesta del proveedor.
      return new Response(null, { status: 503, headers: respuesta.headers });
    }
    return new Response(null, { status: 503, headers: respuesta.headers });
  },
};
