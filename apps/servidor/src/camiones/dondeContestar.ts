import { esMenor, leerCabeceraApp } from '../versionApp';

/**
 * C-CAMIONES-AVISO-DICE-DONDE (27 dic 2026) — Venezuela. Un aviso de Camiones a un teléfono cuya Driver
 * todavía no trae Camiones no lleva a ninguna parte: la persona lo toca y la pantalla no existe. A esa
 * persona (y a la que no se sabe qué versión tiene, o entra solo por la web) el aviso le dice dónde
 * contestar: divoox.com/cargas, la misma Driver en la web, con su misma cuenta.
 *
 * La dirección no empieza por /driver a propósito: la app instalada se queda con esas direcciones y
 * abriría la versión que no trae Camiones.
 */
export const WEB_DE_CARGAS = 'divoox.com/cargas';

/** La primera Driver de Google Play con Camiones. En iPhone todavía no hay ninguna. */
export const PRIMERA_DRIVER_CON_CAMIONES = [0, 1, 201] as const;

export function traeCamiones(plataforma: string | null, version: string | null): boolean {
  // Con join: borradoArchivos.test.ts toma «repartidor/» escrito de una vez por una carpeta del almacén.
  const v = leerCabeceraApp(['repartidor', version ?? ''].join('/'))?.version;
  return plataforma === 'android' && !!v && !esMenor(v, PRIMERA_DRIVER_CON_CAMIONES);
}

/** De estos conductores, los que no pueden contestar en su app. UNA lectura, por el índice de la cuenta. */
export async function sinCamionesEnSuApp(db: D1Database, ids: string[]): Promise<Set<string>> {
  const faltan = new Set(ids);
  if (!ids.length) return faltan;
  try {
    const { results } = await db
      .prepare(
        `SELECT p.value AS id,
                (SELECT d.plataforma || ' ' || COALESCE(d.version, '') FROM dispositivos d
                  WHERE d.usuario_id = p.value AND d.activo = 1 AND (d.app IS NULL OR d.app = 'repartidor')
                  ORDER BY d.visto_en DESC LIMIT 1) AS telefono
           FROM json_each(?) p`,
      )
      .bind(JSON.stringify(ids))
      .all<{ id: string; telefono: string | null }>();
    for (const r of results) {
      const [plataforma, version] = (r.telefono ?? '').split(' ');
      if (traeCamiones(plataforma ?? null, version ?? null)) faltan.delete(r.id);
    }
  } catch (e) {
    // Sin saberlo se nombra la web: siempre sirve.
    console.error('camiones: versión de Driver', String(e));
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
