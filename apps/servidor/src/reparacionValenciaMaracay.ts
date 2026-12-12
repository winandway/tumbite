import { PREFIJO_ESPERA_PEDIDA } from './esperaPedida';
import { olvidarSaludPanico } from './panicoZona';
import { claveExigePanico } from './zonaRecibeConductores';

/** Marca en `config`: la reparación de Valencia y Maracay del 11 dic ya se hizo. */
export const MARCA_VALENCIA_MARACAY = 'reparacion:panico-valencia-maracay:v1';

/** Las dos ciudades que, por orden de Richard, trabajan sin teléfono de pánico propio por ahora. */
export const ZONAS_SIN_PANICO_PROPIO = ['VE-CAR-VALENCIA', 'VE-ARA-MARACAY'] as const;

/**
 * C-PANICO-SIN-COPIA · Valencia y Maracay (11 dic 2026, Richard: «lo de Valencia tiene que estar al día»
 * y «dejar Valencia y Maracay sin teléfono de pánico por ahora; poner el número de alguien requiere su
 * consentimiento») — Venezuela.
 *
 * Lo que había: las dos zonas se abrieron con la marca «no recibe conductores sin teléfono de pánico»
 * (C-ZONA-SIN-PANICO-SIN-CONDUCTORES). Sin teléfono, todo conductor nuevo de Valencia y Maracay quedaba
 * esperando su ciudad, y la copia automática le puso a Valencia el número de un Gerente de El Vigía sin
 * su permiso. Ahora, UNA sola vez: se borra el número copiado (nunca uno puesto a mano), las dos zonas
 * reciben conductores (su pánico va al equipo central, C-PANICO-CENTRAL) y se pide el paso de los que
 * esperaban (el reloj lo hace por tandas, `esperas_pedidas`). Ni dinero ni regalos.
 */
export async function repararValenciaMaracay(db: D1Database): Promise<boolean> {
  const hecho = await db
    .prepare('SELECT 1 AS si FROM config WHERE clave = ?')
    .bind(MARCA_VALENCIA_MARACAY)
    .first<{ si: number }>();
  if (hecho) return false;
  const zonas = [...ZONAS_SIN_PANICO_PROPIO];
  await db.batch([
    ...zonas.map((z) =>
      db
        .prepare(
          `UPDATE zonas SET responsable_nombre = '', responsable_telefono = '', responsable_heredado_de = ''
            WHERE id = ? AND responsable_heredado_de <> ''`,
        )
        .bind(z),
    ),
    ...zonas.map((z) => db.prepare('DELETE FROM config WHERE clave = ?').bind(claveExigePanico(z))),
    ...zonas.map((z) =>
      db
        .prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, '')")
        .bind(`${PREFIJO_ESPERA_PEDIDA}${z}`),
    ),
    db
      .prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, '1')")
      .bind(MARCA_VALENCIA_MARACAY),
  ]);
  olvidarSaludPanico();
  console.warn('reparación: Valencia y Maracay reciben conductores, sin número de pánico copiado');
  return true;
}
