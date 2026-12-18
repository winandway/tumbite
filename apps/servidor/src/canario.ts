import { correosEquipo, smsEquipo } from './avisosEquipo';
import { enviarCorreo } from './correo';
import type { Env } from './env';

type Estado = 'ok' | 'error' | 'pendiente' | 'atrasado' | 'estimada' | 'tope' | 'espera';

/**
 * Aviso al equipo cuando una pieza del canario (/datos/salud) pasa a rojo, y otro cuando vuelve
 * a estar bien. Un correo por cambio de estado, no por consulta: el estado anterior vive en la
 * tabla `alertas_canario`. F11 de la auditoría final (C-CANARIO-AVISA). Nunca frena la salud.
 */
export async function alertarCanario(
  env: Env,
  db: D1Database,
  piezas: Record<string, Estado>,
  /** C-MEDIDOR-BASES: el detalle de una pieza (qué base y qué cifra), al final del correo. */
  detalles: Partial<Record<string, string>> = {},
): Promise<void> {
  const previas = await db
    .prepare('SELECT pieza, estado FROM alertas_canario')
    .all<{ pieza: string; estado: string }>()
    .then((r) => new Map(r.results.map((f) => [f.pieza, f.estado])))
    .catch(() => new Map<string, string>());
  // C-LECTURAS-SALUD: los correos del equipo se buscan solo si hay que avisar (antes, en cada
  // llamada al canario aunque nada cambiara de color).
  let destinos: string[] | null = null;
  for (const [pieza, estado] of Object.entries(piezas)) {
    const rojo = estado === 'error';
    const estabaRojo = previas.get(pieza) === 'error';
    if (rojo === estabaRojo) {
      // Sin cambio de color: solo se deja constancia del estado si cambió el texto.
      if (previas.has(pieza) && previas.get(pieza) !== estado)
        await db
          .prepare(
            "UPDATE alertas_canario SET estado = ?, cambiado_en = datetime('now') WHERE pieza = ?",
          )
          .bind(estado, pieza)
          .run();
      else if (!previas.has(pieza))
        await db
          .prepare('INSERT OR IGNORE INTO alertas_canario (pieza, estado) VALUES (?, ?)')
          .bind(pieza, estado)
          .run();
      continue;
    }
    await db
      .prepare(
        `INSERT INTO alertas_canario (pieza, estado, cambiado_en, avisado_en) VALUES (?, ?, datetime('now'), datetime('now'))
         ON CONFLICT(pieza) DO UPDATE SET estado = excluded.estado, cambiado_en = excluded.cambiado_en, avisado_en = excluded.avisado_en`,
      )
      .bind(pieza, estado)
      .run();
    const asunto = rojo
      ? `Canario en ROJO: ${pieza}`
      : `Canario recuperado: ${pieza} vuelve a estar bien`;
    const texto = rojo
      ? `La pieza «${pieza}» de /datos/salud pasó a error. Revisa el sitio y el registro de errores en YaDominios Cloud. Este aviso se manda una sola vez; llegará otro cuando se recupere.`
      : `La pieza «${pieza}» de /datos/salud volvió a «${estado}».`;
    const detalle = new Map(Object.entries(detalles)).get(pieza);
    destinos ??= await correosEquipo(env, 'sistema');
    for (const para of destinos)
      await enviarCorreo(env, {
        de: 'avisos',
        para,
        asunto,
        texto: detalle ? `${texto}\n\n${detalle}` : texto,
        prioridad: 'indispensable',
      }).catch((e: unknown) => console.error('canario: correo al equipo', e));
    // C-SMS-EQUIPO: la caída también por SMS (la recuperación basta con el correo).
    if (rojo)
      await smsEquipo(env, 'sistema', `Divoox: ${asunto}. Revisa el sitio.`).catch((e: unknown) =>
        console.error('canario: SMS al equipo', e),
      );
  }
}
