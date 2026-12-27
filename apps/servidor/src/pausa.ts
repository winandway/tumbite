import { correosEquipo } from './avisosEquipo';
import { APP_WEB, PAUSA_SIN_SENAL_MINUTOS } from '@tumbite/compartido';
import type { Env } from './env';
import { DOMINIO_PUBLICO, enviarCorreo } from './correo';
import { AVISOS, notificar } from './notificaciones';

/**
 * Entrega 3 · C-PAUSA-SIN-SENAL (16 oct 2026). Como el «Tablet Heartbeat» de DoorDash: si la app
 * o el panel del restaurante no preguntan por pedidos en 5 minutos, la tienda no recibe pedidos
 * (la pausa se calcula al leer, con `conSenal`, sin depender del reloj) y vuelve sola cuando
 * vuelven a preguntar. Ficha: docs/investigaciones-rea/2026-10-16-pausa-sin-senal.md.
 */

/** Minutos sin señal antes de pausar (config `pausa_sin_senal_minutos`; 0 = apagado). */
export async function minutosPausa(db: D1Database): Promise<number> {
  const f = await db
    .prepare("SELECT valor FROM config WHERE clave = 'pausa_sin_senal_minutos'")
    .first<{ valor: string }>();
  const n = f ? Number(f.valor) : PAUSA_SIN_SENAL_MINUTOS;
  return Number.isFinite(n) && n >= 0 ? n : PAUSA_SIN_SENAL_MINUTOS;
}

/** La app o el panel preguntaron por pedidos: anota la señal, una escritura cada 30 s como mucho. */
export async function anotarSenal(db: D1Database, restauranteId: string): Promise<void> {
  await db
    .prepare(
      "UPDATE restaurantes SET senal_en = datetime('now') WHERE id = ? AND (senal_en IS NULL OR senal_en < datetime('now', '-30 seconds'))",
    )
    .bind(restauranteId)
    .run();
}

type Fila = { id: string; nombre: string; dueno_id: string; correo: string; idioma: string };

/**
 * Los restaurantes que hoy están en pausa por falta de señal (por su índice, C-RELOJ-CON-HOLGURA). El orden es
 * el que ya salía al recorrer la tabla; el «+» es para que ordene lo encontrado y no la vuelva a recorrer.
 */
export const EN_PAUSA_SQL = `SELECT r.id, r.nombre, r.dueno_id, u.correo, u.idioma, r.abierto,
              (r.senal_en IS NOT NULL AND r.senal_en >= datetime('now', ?)) AS con_senal
         FROM restaurantes r JOIN usuarios u ON u.id = r.dueno_id WHERE r.pausa_aviso_en IS NOT NULL
        ORDER BY +r.rowid`;

/**
 * Tarea del reloj (no crítica): avisa UNA vez al dueño y al equipo cuando su tienda abierta se
 * queda sin señal, y avisa la vuelta. La marca `pausa_aviso_en` se pone y se borra con UPDATE
 * condicionales, así dos vueltas del reloj a la vez nunca avisan dos veces.
 */
export async function pausarSinSenal(env: Env, db: D1Database) {
  const minutos = await minutosPausa(db);
  const limite = `-${minutos} minutes`;
  const sinSenal =
    minutos > 0
      ? (
          await db
            .prepare(
              `SELECT r.id, r.nombre, r.dueno_id, u.correo, u.idioma FROM restaurantes r JOIN usuarios u ON u.id = r.dueno_id
               WHERE r.estado = 'aprobado' AND r.abierto = 1 AND r.pausa_aviso_en IS NULL
                 AND r.senal_en IS NOT NULL AND r.senal_en < datetime('now', ?)`,
            )
            .bind(limite)
            .all<Fila>()
        ).results
      : [];
  let pausados = 0;
  for (const r of sinSenal) {
    const marca = await db
      .prepare(
        "UPDATE restaurantes SET pausa_aviso_en = datetime('now') WHERE id = ? AND pausa_aviso_en IS NULL",
      )
      .bind(r.id)
      .run();
    if (!marca.meta.changes) continue;
    pausados++;
    await avisar(env, db, r, 'pausa', minutos);
  }
  // Vuelve la señal (o el dueño cerró, o la pausa se apagó): se borra la marca.
  const { results: marcados } = await db
    .prepare(EN_PAUSA_SQL)
    .bind(limite)
    .all<Fila & { abierto: number; con_senal: number }>();
  let reanudados = 0;
  for (const r of marcados) {
    const volvio = Number(r.con_senal) === 1 || minutos === 0;
    if (!volvio && Number(r.abierto) === 1) continue;
    const borrada = await db
      .prepare(
        'UPDATE restaurantes SET pausa_aviso_en = NULL WHERE id = ? AND pausa_aviso_en IS NOT NULL',
      )
      .bind(r.id)
      .run();
    if (!borrada.meta.changes) continue;
    if (volvio && Number(r.abierto) === 1) {
      reanudados++;
      await avisar(env, db, r, 'vuelta');
    }
  }
  return { pausados, reanudados };
}

/** Los dos finales posibles del asunto del correo al dueño (español e inglés). */
const ASUNTOS_SIN_SENAL = ['% no está recibiendo pedidos', '% isn’t receiving orders'] as const;

/**
 * C-TIENDA-SIN-SENAL-CLARO: ¿ya le llegó hoy al dueño el correo de «sin señal»? Se mira en el
 * historial de comunicaciones (solo lee); un correo omitido por cupo o que falló no cuenta: no llegó. El aviso al celular sale siempre; el correo, uno por día:
 * un negocio que abre y cierra la app varias veces no recibe un correo cada vez.
 */
async function yaTuvoCorreoHoy(db: D1Database, duenoId: string): Promise<boolean> {
  const f = await db
    .prepare(
      `SELECT 1 AS hay FROM comunicaciones WHERE usuario_id = ? AND canal = 'correo'
         AND creado_en >= datetime('now', '-24 hours') AND estado IN ('enviado', 'rebotado')
         AND (asunto LIKE ? OR asunto LIKE ?) LIMIT 1`,
    )
    .bind(duenoId, ...ASUNTOS_SIN_SENAL)
    .first<{ hay: number }>();
  return Boolean(f);
}

async function avisar(env: Env, db: D1Database, r: Fila, que: 'pausa' | 'vuelta', minutos = 5) {
  const sinSenal = (i: string) => AVISOS.tiendaSinSenal(i, r.nombre, minutos);
  const aviso = que === 'pausa' ? sinSenal(r.idioma) : AVISOS.tiendaConSenal(r.idioma);
  await notificar(env, db, { id: r.dueno_id, app: 'restaurante' }, (i) =>
    que === 'pausa' ? sinSenal(i) : AVISOS.tiendaConSenal(i),
  ).catch((e: unknown) => console.error('pausa sin señal: aviso al celular', r.id, e));
  if (que !== 'pausa') return;
  const repetido = await yaTuvoCorreoHoy(db, r.dueno_id).catch(() => false);
  if (!repetido) {
    const abrir = `${String(env.SITIO_URL ?? `https://${DOMINIO_PUBLICO}`).replace(/\/$/, '')}${APP_WEB.restaurantes.ruta}`;
    await enviarCorreo(env, {
      de: 'avisos',
      para: r.correo,
      idioma: r.idioma === 'en' ? 'en' : 'es',
      asunto: aviso.titulo,
      // El enlace solo en su línea se vuelve el botón «Abrir Divoox Merchant».
      texto: `${aviso.cuerpo}\n\n${abrir}`,
      // C-CORREO-CUPO: el dueño ya recibe el aviso en la app; el correo solo sirve en el momento.
      prioridad: 'momento',
    }).catch((e: unknown) => console.error('pausa sin señal: correo al dueño', r.id, e));
  }
  for (const para of await correosEquipo(env, 'pedidos'))
    await enviarCorreo(env, {
      de: 'avisos',
      para,
      asunto: `Tienda sin señal: ${r.nombre}`,
      // C-CORREO-CUPO: solo sirve en el momento; con el cupo alto se omite (queda contado).
      prioridad: 'momento',
      texto: `${r.nombre} está abierta pero su app o su panel no responden hace un rato. Los clientes no pueden pedirle hasta que vuelva.`,
    }).catch((e: unknown) => console.error('pausa sin señal: correo al equipo', r.id, e));
}
