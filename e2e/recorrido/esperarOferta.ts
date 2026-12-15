import { type Page, expect } from './fixtures';
import { sqlLocal } from './sqlLocal';

/**
 * Espera la oferta de un viaje en el Driver. Si no llega, la prueba dice POR QUÉ, leyendo el despacho
 * en la base local: el viaje, sus ofertas, si el conductor cuenta como disponible, si está ocupado y
 * qué más busca conductor. En la nube la oferta a veces no llega y aquí no se repite: sin esto solo
 * quedaba «no se vio» (15 dic 2026, rama del Inicio nuevo de Driver).
 */
export async function esperarOferta(p: Page, viajeId: string, conductorId: string) {
  try {
    await expect(p.getByTestId('oferta-viaje')).toBeVisible({ timeout: 30_000 });
  } catch (e) {
    const leer = (consulta: string) => {
      try {
        return sqlLocal(consulta);
      } catch (fallo) {
        return String(fallo).slice(0, 200);
      }
    };
    const diagnostico = {
      viaje: leer(
        `SELECT o.estado_general, o.creado_en, v.estado FROM operaciones o JOIN viajes v ON v.operacion_id = o.id WHERE o.id = '${viajeId}'`,
      ),
      ofertas: leer(
        `SELECT conductor_id = '${conductorId}' AS es_el, estado, creada_en, expira_en, intentos FROM ofertas_operacion WHERE operacion_id = '${viajeId}'`,
      ),
      elegible: leer(
        `SELECT servicio_id, ubicacion_en, datetime('now') AS ahora FROM conductores_elegibles WHERE conductor_id = '${conductorId}'`,
      ),
      conductor: leer(
        `SELECT conectado, pausado, zona_id, ubicacion_en, (SELECT COUNT(*) FROM conductor_ocupacion x WHERE x.conductor_id = '${conductorId}') AS ocupado FROM repartidores WHERE usuario_id = '${conductorId}'`,
      ),
      buscando: leer(
        `SELECT servicio_id, zona_id, COUNT(*) AS n FROM operaciones WHERE estado_general = 'buscando' GROUP BY 1, 2`,
      ),
      conectadosMiami: leer(
        `SELECT COUNT(*) AS n FROM repartidores WHERE conectado = 1 AND zona_id = 'US-FL-MIAMI'`,
      ),
    };
    throw new Error(`La oferta no llegó: ${JSON.stringify(diagnostico)}`, { cause: e });
  }
}
