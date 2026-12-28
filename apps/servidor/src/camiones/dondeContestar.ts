import { CAPACIDAD_CAMIONES } from '@tumbite/compartido';

/**
 * C-CAMIONES-AVISO-DICE-DONDE (27 dic 2026) — Venezuela. Un aviso de Camiones a un teléfono cuya Driver
 * todavía no trae Camiones no lleva a ninguna parte: la persona lo toca y la pantalla no existe. A esa
 * persona (y a la que no tiene la app, o entra solo por la web) el aviso le dice dónde contestar:
 * divoox.com/cargas, la misma Driver en la web, con su misma cuenta.
 *
 * Lo dice la app al registrar el teléfono, con la capacidad `camiones`; nunca su número de versión: las
 * copias con Camiones y las de tienda sin él comparten la misma cuenta de números.
 *
 * La dirección no empieza por /driver a propósito: la app instalada se queda con esas direcciones y
 * abriría la versión que no trae Camiones.
 */
export const WEB_DE_CARGAS = 'divoox.com/cargas';

/** De estos conductores, los que no pueden contestar en su app. UNA lectura, por el índice de la cuenta. */
export async function sinCamionesEnSuApp(db: D1Database, ids: string[]): Promise<Set<string>> {
  const faltan = new Set(ids);
  if (!ids.length) return faltan;
  try {
    const { results } = await db
      .prepare(
        `SELECT p.value AS id,
                (SELECT d.capacidades FROM dispositivos d
                  WHERE d.usuario_id = p.value AND d.activo = 1 AND (d.app IS NULL OR d.app = 'repartidor')
                  ORDER BY d.visto_en DESC LIMIT 1) AS capacidades
           FROM json_each(?) p`,
      )
      .bind(JSON.stringify(ids))
      .all<{ id: string; capacidades: string | null }>();
    for (const r of results)
      if ((r.capacidades ?? '').split(',').includes(CAPACIDAD_CAMIONES)) faltan.delete(r.id);
  } catch (e) {
    // Sin saberlo se nombra la web: siempre sirve.
    console.error('camiones: capacidades de Driver', String(e));
  }
  return faltan;
}

/** Lo que cabe del mensaje del cliente para que la dirección se lea sin abrir el aviso. */
const TOPE_MENSAJE = 90;

/** El cuerpo del aviso con el sitio donde se contesta, según de qué es el aviso. */
export function conSitio(cuerpo: string, tipo: string | undefined, idioma: 'es' | 'en'): string {
  const en = idioma === 'en';
  switch (tipo) {
    // Solo cuenta que el cliente escogió otro camión: no hay nada que contestar.
    case 'camiones_tomada':
      return cuerpo;
    case 'camiones_carga':
      return `${cuerpo} ${en ? `Go to ${WEB_DE_CARGAS} and send your price.` : `Entra a ${WEB_DE_CARGAS} y pon tu precio.`}`;
    case 'camiones_mensaje': {
      const corto =
        cuerpo.length > TOPE_MENSAJE ? `${cuerpo.slice(0, TOPE_MENSAJE).trimEnd()}…` : cuerpo;
      return `${corto} · ${en ? `Reply at ${WEB_DE_CARGAS}` : `Contéstale en ${WEB_DE_CARGAS}`}`;
    }
    case 'camiones_cambio':
      return `${cuerpo} ${en ? `Go to ${WEB_DE_CARGAS}.` : `Entra a ${WEB_DE_CARGAS}.`}`;
    case 'camiones_aviso':
      return `${cuerpo} ${en ? `Go to ${WEB_DE_CARGAS}, under “My listing”.` : `Entra a ${WEB_DE_CARGAS}, en «Mi aviso».`}`;
    default:
      return `${cuerpo} ${en ? `Go to ${WEB_DE_CARGAS}, under “My hauls”.` : `Entra a ${WEB_DE_CARGAS}, en «Mis fletes».`}`;
  }
}
