import { enviarCorreo } from './correo';
import type { Env } from './env';
import { notificar } from './notificaciones';

/**
 * C-SIN-RESPONDER-ESCALA (13 dic 2026, Richard por Gerencia: «¿por qué una queja queda 22 horas sin que
 * nadie la vea?») — todos los países. Antes, el único aviso de un caso nuevo era UN correo a los
 * administradores, sin prioridad: la noche del 12 el cupo de correo estaba lleno, ese correo no salió y
 * nadie supo de dos quejas durante 22 horas. Ahora, cada hora:
 * - un caso que espera a una persona hace HORAS_GERENTE o más le llega al Gerente de Zona de su ciudad
 *   (al celular y por correo indispensable), con lo que dijo la persona;
 * - si a las HORAS_GERENCIA sigue sin respuesta, le llega a Gerencia (los administradores).
 * Cada caso avisa UNA vez por nivel (tabla avisos_sin_responder). Una lectura por vuelta si no hay nada.
 * «Espera a una persona» = ticket de ayuda o queja abierto cuya última palabra es de la persona, o caso
 * de Camila abierto donde el equipo no escribió después de abrirse.
 */
export const HORAS_GERENTE = 1;
export const HORAS_GERENCIA = 4;
/** No se miran casos más viejos que esto (lo viejo ya pasó a Gerencia o se vacía a mano). */
export const DIAS_MAXIMO = 7;
export const LOTE_SIN_RESPONDER = 60;

export type Pendiente = {
  tipo: 'ticket' | 'camila';
  ref: string;
  zona: string | null;
  desde: string;
  texto: string;
  canal: string;
};

const SQL_PENDIENTES = `
  SELECT 'ticket' AS tipo, t.id AS ref, COALESCE(NULLIF(t.zona_id, ''), u.zona_id) AS zona, t.creado_en AS desde,
    (SELECT substr(m.texto, 1, 300) FROM ticket_mensajes m WHERE m.ticket_id = t.id ORDER BY m.creado_en DESC LIMIT 1) AS texto,
    'ticket' AS canal
  FROM tickets t LEFT JOIN usuarios u ON u.id = t.usuario_id
  WHERE t.estado = 'abierto' AND t.tipo IN ('soporte', 'queja')
    AND t.creado_en > datetime('now', '-${DIAS_MAXIMO} days')
    AND t.creado_en < datetime('now', '-${HORAS_GERENTE} hours')
    AND (SELECT m.autor FROM ticket_mensajes m WHERE m.ticket_id = t.id ORDER BY m.creado_en DESC LIMIT 1) = 'persona'
  UNION ALL
  SELECT 'camila', k.id, p.zona_id, k.creado_en,
    (SELECT substr(m.texto, 1, 300) FROM camila_mensajes m WHERE m.persona_id = p.id AND m.autor = 'persona'
      ORDER BY m.creado_en DESC, m.rowid DESC LIMIT 1),
    p.canal_ultimo
  FROM camila_casos k JOIN camila_personas p ON p.id = k.persona_id
  WHERE k.estado = 'abierto'
    AND k.creado_en > datetime('now', '-${DIAS_MAXIMO} days')
    AND k.creado_en < datetime('now', '-${HORAS_GERENTE} hours')
    AND NOT EXISTS (SELECT 1 FROM camila_mensajes m WHERE m.persona_id = k.persona_id
      AND m.autor = 'equipo' AND m.creado_en >= k.creado_en)
  ORDER BY desde LIMIT ${LOTE_SIN_RESPONDER}`;

/** Horas desde una fecha de SQLite («2026-12-12 22:07:40»). */
export const horasDesde = (f: string, ahora = Date.now()) =>
  (ahora - Date.parse(`${f.replace(' ', 'T')}Z`)) / 3_600_000;

/** Quién recibe cada caso: el Gerente de Zona (nivel 1) y Gerencia (nivel 2). Puro, para la prueba. */
export function aQuienAvisar(
  p: Pendiente,
  yaAvisados: ReadonlySet<string>,
  ahora = Date.now(),
): Array<1 | 2> {
  const h = horasDesde(p.desde, ahora);
  const niveles: Array<1 | 2> = [];
  if (h >= HORAS_GERENTE && !yaAvisados.has(`${p.tipo}:${p.ref}:1`)) niveles.push(1);
  if (h >= HORAS_GERENCIA && !yaAvisados.has(`${p.tipo}:${p.ref}:2`)) niveles.push(2);
  return niveles;
}

const lineaDe = (p: Pendiente) =>
  `• ${p.tipo === 'ticket' ? 'Ticket' : `Mensaje (${p.canal})`} de hace ${Math.max(1, Math.round(horasDesde(p.desde)))} h${p.zona ? ` · ${p.zona}` : ''}: «${(p.texto ?? '').replace(/\s+/g, ' ').slice(0, 160)}»`;

export async function avisarSinResponder(env: Env, db: D1Database): Promise<number> {
  const { results: pendientes } = await db.prepare(SQL_PENDIENTES).all<Pendiente>();
  if (!pendientes.length) return 0;
  const { results: hechos } = await db
    .prepare(
      `SELECT tipo || ':' || ref || ':' || nivel AS k FROM avisos_sin_responder
        WHERE ref IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(pendientes.map((p) => p.ref)))
    .all<{ k: string }>();
  const ya = new Set(hechos.map((h) => h.k));
  const ahora = Date.now();
  // Lo de cada gerente, junto: un aviso por persona por vuelta, nunca uno por caso.
  const porZona = new Map<string, Pendiente[]>();
  const aGerencia: Pendiente[] = [];
  const marcas: { p: Pendiente; nivel: 1 | 2 }[] = [];
  for (const p of pendientes)
    for (const nivel of aQuienAvisar(p, ya, ahora)) {
      marcas.push({ p, nivel });
      if (nivel === 2) aGerencia.push(p);
      else if (p.zona) porZona.set(p.zona, [...(porZona.get(p.zona) ?? []), p]);
      // Sin ciudad no hay gerente: va directo a Gerencia, sin esperar las cuatro horas.
      else aGerencia.push(p);
    }
  if (!marcas.length) return 0;
  // Se anota ANTES de avisar: si la vuelta se corta, no se repite (mejor un aviso menos que veinte).
  await db.batch(
    marcas.map(({ p, nivel }) =>
      db
        .prepare('INSERT OR IGNORE INTO avisos_sin_responder (tipo, ref, nivel) VALUES (?, ?, ?)')
        .bind(p.tipo, p.ref, nivel),
    ),
  );
  const sitio = (env.SITIO_URL ?? 'https://divoox.com').replace(/\/$/, '');
  let avisos = 0;
  for (const [zona, lista] of porZona) {
    const { results: gerentes } = await db
      .prepare(
        `SELECT DISTINCT g.usuario_id, u.correo FROM gerentes_zona g JOIN usuarios u ON u.id = g.usuario_id
          WHERE g.zona_id = ? AND g.fin_en IS NULL`,
      )
      .bind(zona)
      .all<{ usuario_id: string; correo: string | null }>();
    // Ciudad sin Gerente de Zona: Gerencia lo recibe ya.
    if (!gerentes.length) {
      aGerencia.push(...lista);
      continue;
    }
    for (const g of gerentes) {
      await notificar(env, db, g.usuario_id, (i) => ({
        titulo:
          i === 'en'
            ? `${lista.length} ${lista.length === 1 ? 'person is' : 'people are'} waiting for an answer`
            : `${lista.length} ${lista.length === 1 ? 'persona espera' : 'personas esperan'} respuesta`,
        cuerpo: (lista.at(0)?.texto ?? '').slice(0, 140),
        datos: { tipo: 'soporte_sin_responder' },
      })).catch((e: unknown) => console.error('sin responder: aviso al gerente', String(e)));
      if (g.correo)
        await enviarCorreo(env, {
          de: 'avisos',
          para: g.correo,
          asunto: `Personas de tu ciudad esperan respuesta · ${lista.length}`,
          texto: [
            'Estas personas de tu ciudad escribieron y todavía nadie les respondió:',
            '',
            ...lista.map(lineaDe),
            '',
            `Respóndeles desde tu bandeja: ${sitio}/es/gerente?vista=soporte`,
          ].join('\n'),
          // Que la queja no se pierda por el cupo, como la noche del 12 de diciembre.
          prioridad: 'indispensable',
          tipo: 'aviso sin responder',
        }).catch((e: unknown) => console.error('sin responder: correo al gerente', String(e)));
      avisos++;
    }
  }
  if (aGerencia.length) {
    const unicos = [...new Map(aGerencia.map((p) => [`${p.tipo}:${p.ref}`, p])).values()];
    for (const para of (env.ADMIN_CORREOS ?? '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)) {
      await enviarCorreo(env, {
        de: 'avisos',
        para,
        asunto: `Sin responder hace horas · ${unicos.length}`,
        texto: [
          'Estos casos llevan horas sin que nadie les responda (o su ciudad no tiene Gerente de Zona):',
          '',
          ...unicos.map(lineaDe),
          '',
          `Bandeja: ${sitio}/panel`,
        ].join('\n'),
        prioridad: 'indispensable',
        tipo: 'aviso sin responder',
      }).catch((e: unknown) => console.error('sin responder: correo a Gerencia', String(e)));
      avisos++;
    }
  }
  return avisos;
}

export const TAREA_SIN_RESPONDER = {
  nombre: 'sin_responder',
  critica: false,
  cada: 'hora' as const,
  escriturasEsperadas: LOTE_SIN_RESPONDER * 2,
  correr: (env: Env, db: D1Database) => avisarSinResponder(env, db),
};
