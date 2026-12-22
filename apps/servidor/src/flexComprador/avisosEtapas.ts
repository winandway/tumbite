import {
  EVENTOS_CON_AVISO,
  avisoEtapa,
  etapaDeEvento,
  nombrePaisLlegada,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { SONIDO_CLIENTE } from '../flex/avisosFlex';
import { notificar } from '../notificaciones';

/**
 * C-FLEX-COMPRADOR · aviso al celular en cada etapa de antes de la ruta (recibido en el origen, en
 * tránsito internacional, en aduana, llegó al país, en el centro, en traslado y llegó a tu ciudad),
 * como Amazon y DHL [OBS]. «En camino», «eres la próxima parada» y «entregado» los sigue mandando
 * C-AVISO-PAQUETE en el momento.
 *
 * Los eventos los escribe la empresa (panel, manifiesto o API); aquí el reloj los lee por su número
 * (`paquete_eventos.id`) desde el último que ya miró, guardado en `config`. Así ninguna ruta de la
 * empresa tiene que acordarse de avisar. Un aviso por envío, persona y tipo de evento (clave en
 * `flex_avisos`). Sin eventos nuevos no escribe nada.
 */
export const CLAVE_CURSOR = 'flex_comprador_cursor_eventos';
/** Cuántos eventos mira por vuelta (lo que sobra lo toma la siguiente). */
export const EVENTOS_POR_VUELTA = 300;

export async function avisarEtapasComprador(env: Env, db: D1Database) {
  const tope = await db
    .prepare('SELECT MAX(id) AS id FROM paquete_eventos')
    .first<{ id: number | null }>();
  const ultimo = Number(tope?.id ?? 0);
  const guardado = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_CURSOR)
    .first<{ valor: string }>();
  // La primera vez arranca en el presente: nunca se avisa la historia vieja de golpe.
  if (!guardado) {
    await guardarCursor(db, ultimo);
    return { avisos: 0, eventos: 0 };
  }
  const desde = Number(guardado.valor) || 0;
  if (ultimo <= desde) return { avisos: 0, eventos: 0 };
  const { results } = await db
    .prepare(
      `SELECT pe.id, pe.tipo, p.envio_id AS envio, e.destinatario_usuario_id AS dueno,
              m.nombre AS empresa, m.pais
         FROM paquete_eventos pe JOIN paquetes p ON p.id = pe.paquete_id
         JOIN envios e ON e.id = p.envio_id JOIN empresas m ON m.id = e.empresa_id
        WHERE pe.id > ?1 AND pe.id <= ?2 AND pe.tipo IN (SELECT value FROM json_each(?3))
        ORDER BY pe.id LIMIT ?4`,
    )
    .bind(desde, ultimo, JSON.stringify(EVENTOS_CON_AVISO), EVENTOS_POR_VUELTA)
    .all<{
      id: number;
      tipo: string;
      envio: string;
      dueno: string | null;
      empresa: string;
      pais: string;
    }>();
  // Si se llenó el lote, la próxima vuelta sigue desde el último que miró; si no, ya está al día.
  const hasta = results.length === EVENTOS_POR_VUELTA ? results[results.length - 1]!.id : ultimo;
  let avisos = 0;
  for (const f of results) {
    const etapa = etapaDeEvento(f.tipo);
    if (!etapa) continue;
    const personas = await destinatarios(db, f.envio);
    for (const quien of personas) {
      const r = await db
        .prepare(
          'INSERT OR IGNORE INTO flex_avisos (clave, usuario_id, tipo, ruta_id) VALUES (?, ?, ?, NULL)',
        )
        .bind(`d:etapa:${f.tipo}:${f.envio}:${quien.id}`, quien.id, `paquete_${etapa}`)
        .run();
      if (!r.meta.changes) continue;
      await notificar(env, db, { id: quien.id, app: 'cliente' }, (i) => ({
        ...avisoEtapa(etapa, i, {
          empresa: f.empresa,
          pais: nombrePaisLlegada(f.pais, i),
          tipo: f.tipo,
        }),
        sonido: SONIDO_CLIENTE,
        datos: { tipo: 'flex_paquete', evento: etapa, envioId: f.envio },
      })).catch((e: unknown) => console.error('aviso de etapa del paquete', f.envio, e));
      avisos++;
    }
  }
  await guardarCursor(db, hasta);
  return { avisos, eventos: results.length };
}

/** El comprador vinculado y quien sigue el número de seguimiento en su app. */
async function destinatarios(db: D1Database, envioId: string) {
  const { results } = await db
    .prepare(
      `SELECT e.destinatario_usuario_id AS id FROM envios e
        WHERE e.id = ?1 AND e.destinatario_usuario_id IS NOT NULL
       UNION
       SELECT s.usuario_id AS id FROM paquetes p JOIN paquetes_seguidos s ON s.codigo = p.codigo_seguimiento
        WHERE p.envio_id = ?1`,
    )
    .bind(envioId)
    .all<{ id: string }>();
  return results;
}

async function guardarCursor(db: D1Database, hasta: number) {
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?1, ?2)
       ON CONFLICT (clave) DO UPDATE SET valor = ?2 WHERE valor != ?2`,
    )
    .bind(CLAVE_CURSOR, String(hasta))
    .run();
}

/** La tarea del reloj (cada minuto; en hora pico, cada cinco). */
export const TAREAS_FLEX_COMPRADOR = [
  {
    nombre: 'flex_comprador_etapas',
    critica: false,
    // C-RELOJ-FONDO: el aviso de una etapa no tiene apuro de segundos; no le come el turno a las
    // tareas urgentes de cada minuto.
    fondo: true,
    escriturasEsperadas: 200,
    correr: (env: Env, db: D1Database) => avisarEtapasComprador(env, db),
  },
] as const;
