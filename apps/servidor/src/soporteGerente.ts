import { PERMISO_SOPORTE } from '@tumbite/compartido';
import type { Env } from './env';
import { ErrorDatos } from './validar';
import type { QuienOpera } from './gerentesOperaciones';
import { zonasDeRegistros } from './registrosCiudad';
import { responderComoEquipo } from './camila/respuestaEquipo';
import { soloPersonasSql } from './camila/atencionPersonas';
import { humanoActivo, personaPorId } from './camila/memoria';

/**
 * C-SOPORTE-GERENTE (13 dic 2026, Richard por Gerencia: «que cada gerente de zona tenga esa bandeja
 * de entrada con los mensajes para responder… yo lo sigo viendo, porque si ellos no responden, yo
 * debo responder. Camila seguirá respondiendo») — todos los países.
 *
 * La bandeja de soporte del gerente: las conversaciones con Camila de personas de SUS ciudades que
 * necesitan a una persona (un caso abierto, o la persona habló de último). Es la MISMA lista que ve el
 * superadministrador en «Camila», recortada a sus ciudades:
 *
 * - Las ciudades salen del gerente en la base (`zonasDeRegistros`), nunca de la petición. El gerente de
 *   operaciones ve la ciudad principal del panel de su Gerente.
 * - La ciudad de una conversación es la de la persona; si todavía no tiene, la de su cuenta (el
 *   conductor, por su ciudad de trabajo). Lo que no tiene ciudad sigue siendo solo del equipo central.
 * - Responder sale por el MISMO canal por el que escribió la persona (WhatsApp, correo, web, app o
 *   SMS), firmado como Soporte Divoox, y toma la conversación 12 horas (Camila no contesta encima),
 *   igual que cuando responde el equipo. Queda en el hilo con quién respondió.
 * - «Resuelto» cierra los casos abiertos de esa persona y le devuelve la conversación a Camila.
 * - Si una persona lleva más de HORAS_SUBE_A_DIVOOX horas esperando en una ciudad que tiene gerente
 *   de soporte, el caso «sube a Divoox»: el superadministrador lo ve marcado y arriba de su lista. Se
 *   calcula al leer: mirar no escribe y no hace falta reloj.
 * - Richard (admin) sigue viendo y respondiendo todo desde «Camila», como siempre.
 */
export const HORAS_SUBE_A_DIVOOX = 3;
export const TOPE_BANDEJA_GERENTE = 60;
const LARGO_VISTA_PREVIA = 180;

/** La ciudad de una conversación (sobre `p`, una fila de camila_personas). */
export const ZONA_PERSONA_SQL = `COALESCE(p.zona_id, (SELECT COALESCE(r.zona_id, u.zona_id) FROM usuarios u
  LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = p.usuario_id))`;

/** Las columnas de espera de una conversación (sobre `p`). */
const COLUMNAS_ESPERA = `
  (SELECT m.autor FROM camila_mensajes m WHERE m.persona_id = p.id ORDER BY m.creado_en DESC, m.rowid DESC LIMIT 1) AS ultimo_autor,
  (SELECT MAX(m.creado_en) FROM camila_mensajes m WHERE m.persona_id = p.id AND m.autor = 'persona') AS ultimo_persona,
  (SELECT MAX(m.creado_en) FROM camila_mensajes m WHERE m.persona_id = p.id AND m.autor = 'equipo') AS ultimo_equipo,
  (SELECT MAX(m.creado_en) FROM camila_mensajes m WHERE m.persona_id = p.id AND m.autor <> 'persona') AS ultima_respuesta,
  (SELECT MIN(k.creado_en) FROM camila_casos k WHERE k.persona_id = p.id AND k.estado = 'abierto') AS caso_desde,
  (SELECT MAX(k.cerrado_en) FROM camila_casos k WHERE k.persona_id = p.id AND k.estado = 'cerrado') AS ultimo_resuelto`;

/**
 * C-SOPORTE-RESUELTO-QUEDA (15 dic 2026, Loriana en Valencia: cuatro chats marcados «Resuelto» seguían
 * pendientes): que la persona hablara de último solo pide a alguien del equipo si escribió DESPUÉS de
 * la última vez que se resolvió su conversación. Un «Gracias» o una respuesta automática anteriores al
 * «Resuelto» ya no la devuelven a la bandeja. La misma regla en SQL, para los WHERE de las bandejas.
 */
export const PERSONA_HABLO_SIN_RESOLVER_SQL = (x: string) =>
  `(${x}.ultimo_autor = 'persona' AND COALESCE(${x}.ultimo_persona, '') > COALESCE(${x}.ultimo_resuelto, ''))`;

type FilaEspera = {
  ultimo_autor: string | null;
  ultimo_persona: string | null;
  ultimo_equipo: string | null;
  ultima_respuesta: string | null;
  caso_desde: string | null;
  /** La última vez que se resolvió la conversación (cierre de su último caso). */
  ultimo_resuelto?: string | null;
  /** El primer mensaje de la persona después de la última respuesta del equipo. */
  tras_equipo: string | null;
  /** El primer mensaje de la persona después de la última respuesta de cualquiera. */
  tras_respuesta: string | null;
};

const SUBCONSULTAS_DESDE = `
  (SELECT MIN(m.creado_en) FROM camila_mensajes m WHERE m.persona_id = x.id AND m.autor = 'persona'
     AND m.creado_en > COALESCE(x.ultimo_equipo, '')) AS tras_equipo,
  (SELECT MIN(m.creado_en) FROM camila_mensajes m WHERE m.persona_id = x.id AND m.autor = 'persona'
     AND m.creado_en > COALESCE(x.ultima_respuesta, '')) AS tras_respuesta`;

const fecha = (s: string) => new Date(`${s.replace(' ', 'T')}Z`).getTime();

/**
 * ¿Espera a una persona del equipo, y desde cuándo? La misma regla que «Esperando soporte» del
 * superadministrador (C-CAMILA-ESPERANDO): la persona habló de último, o su caso está abierto y
 * escribió después de la última respuesta del equipo (o nadie del equipo le ha respondido).
 */
export function esperaDe(f: FilaEspera & { caso_abierto: boolean }): {
  esperando: boolean;
  desde: string | null;
} {
  const esperando =
    (f.ultimo_autor === 'persona' &&
      String(f.ultimo_persona ?? '') > String(f.ultimo_resuelto ?? '')) ||
    (f.caso_abierto &&
      Boolean(f.ultimo_persona) &&
      String(f.ultimo_persona) > String(f.ultimo_equipo ?? ''));
  if (!esperando) return { esperando: false, desde: null };
  // Con un caso abierto, la espera cuenta desde que se abrió el caso o desde su primer mensaje sin
  // respuesta del equipo (lo que sea más reciente). Sin caso, desde su primer mensaje sin respuesta.
  const desde = f.caso_desde
    ? [f.caso_desde, f.tras_equipo ?? ''].sort().at(-1) || f.caso_desde
    : (f.tras_respuesta ?? f.ultimo_persona);
  return { esperando, desde: desde || null };
}

export const subeADivoox = (desde: string | null, ahora = new Date()) =>
  Boolean(desde) && ahora.getTime() - fecha(String(desde)) >= HORAS_SUBE_A_DIVOOX * 3_600_000;

export type ConversacionGerente = {
  id: string;
  nombre: string;
  canal: string;
  ciudad: string;
  actualizado: string;
  resumen: string | null;
  ultimo: string;
  ultimoAutor: 'persona' | 'camila' | 'equipo' | null;
  esperando: boolean;
  esperaDesde: string | null;
  casoAbierto: boolean;
  subioADivoox: boolean;
  /** Alguien del equipo (o un gerente) la tomó: Camila no contesta por ahora. */
  tomada: boolean;
};

export async function zonasDeSoporte(db: D1Database, a: Pick<QuienOpera, 'id' | 'operador'>) {
  return (await zonasDeRegistros(db, a, 'zonas')).zonas;
}

/** La bandeja del gerente: lo que necesita a una persona en sus ciudades. Solo lee. */
export async function bandejaGerente(
  db: D1Database,
  a: Pick<QuienOpera, 'id' | 'operador'>,
  ahora = new Date(),
): Promise<{
  zonas: { id: string; nombre: string }[];
  horasSube: number;
  esperando: number;
  conversaciones: ConversacionGerente[];
}> {
  const zonas = await zonasDeSoporte(db, a);
  if (!zonas.length)
    return { zonas, horasSube: HORAS_SUBE_A_DIVOOX, esperando: 0, conversaciones: [] };
  const marcas = zonas.map(() => '?').join(', ');
  const { results } = await db
    .prepare(
      `SELECT x.*, ${SUBCONSULTAS_DESDE} FROM (
         SELECT p.id, p.nombre, p.canal_ultimo, p.humano_hasta, p.actualizado_en, ${ZONA_PERSONA_SQL} AS zona,
           EXISTS (SELECT 1 FROM camila_casos k WHERE k.persona_id = p.id AND k.estado = 'abierto') AS caso_abierto,
           (SELECT k.resumen FROM camila_casos k WHERE k.persona_id = p.id AND k.estado = 'abierto' ORDER BY k.creado_en DESC LIMIT 1) AS resumen,
           (SELECT m.texto FROM camila_mensajes m WHERE m.persona_id = p.id ORDER BY m.creado_en DESC, m.rowid DESC LIMIT 1) AS ultimo,
           ${COLUMNAS_ESPERA}
         FROM camila_personas p
        WHERE p.mensajes > 0 AND ${ZONA_PERSONA_SQL} IN (${marcas})
       ) x WHERE x.caso_abierto = 1 OR ${PERSONA_HABLO_SIN_RESOLVER_SQL('x')}
       ORDER BY x.actualizado_en DESC LIMIT ${TOPE_BANDEJA_GERENTE}`,
    )
    .bind(...zonas.map((z) => z.id))
    .all<
      FilaEspera & {
        id: string;
        nombre: string;
        canal_ultimo: string;
        humano_hasta: string | null;
        actualizado_en: string;
        zona: string;
        caso_abierto: number;
        resumen: string | null;
        ultimo: string | null;
      }
    >();
  const ciudad = new Map(zonas.map((z) => [z.id, z.nombre]));
  const conversaciones = results
    .map((f): ConversacionGerente => {
      const e = esperaDe({ ...f, caso_abierto: Number(f.caso_abierto) === 1 });
      return {
        id: f.id,
        nombre: f.nombre,
        canal: f.canal_ultimo,
        ciudad: ciudad.get(f.zona) ?? '',
        actualizado: f.actualizado_en,
        resumen: f.resumen,
        ultimo: String(f.ultimo ?? '').slice(0, LARGO_VISTA_PREVIA),
        ultimoAutor: (f.ultimo_autor as ConversacionGerente['ultimoAutor']) ?? null,
        esperando: e.esperando,
        esperaDesde: e.desde,
        casoAbierto: Number(f.caso_abierto) === 1,
        subioADivoox: e.esperando && subeADivoox(e.desde, ahora),
        tomada: humanoActivo({ humano_hasta: f.humano_hasta } as never, ahora),
      };
    })
    // Primero quien espera (el que más lleva esperando arriba); después lo demás, lo último primero.
    .sort((x, y) =>
      x.esperando !== y.esperando
        ? Number(y.esperando) - Number(x.esperando)
        : x.esperando
          ? String(x.esperaDesde).localeCompare(String(y.esperaDesde))
          : y.actualizado.localeCompare(x.actualizado),
    );
  return {
    zonas,
    horasSube: HORAS_SUBE_A_DIVOOX,
    esperando: conversaciones.filter((c) => c.esperando).length,
    conversaciones,
  };
}

/** La conversación, solo si es de una de SUS ciudades. Otra: 404, igual que la que no existe. */
export async function personaDeSusCiudades(
  db: D1Database,
  a: Pick<QuienOpera, 'id' | 'operador'>,
  personaId: string,
) {
  const zonas = await zonasDeSoporte(db, a);
  const f = zonas.length
    ? await db
        .prepare(
          `SELECT p.id FROM camila_personas p WHERE p.id = ? AND ${ZONA_PERSONA_SQL} IN (${zonas
            .map(() => '?')
            .join(', ')})`,
        )
        .bind(personaId, ...zonas.map((z) => z.id))
        .first<{ id: string }>()
    : null;
  const p = f ? await personaPorId(db, f.id) : null;
  if (!p) throw new ErrorDatos('No encontramos esa conversación.', undefined, 404);
  return p;
}

export async function hiloGerente(
  db: D1Database,
  a: Pick<QuienOpera, 'id' | 'operador'>,
  personaId: string,
) {
  const p = await personaDeSusCiudades(db, a, personaId);
  const [mensajes, casos] = await db.batch([
    db
      .prepare(
        `SELECT m.id, m.canal, m.autor, m.texto, m.creado_en AS fecha,
           (SELECT tipo FROM soporte_medios_wa WHERE mensaje_id=m.id) AS medio,
           EXISTS (SELECT 1 FROM camila_adjuntos x WHERE x.mensaje_id = m.id) AS adjunto
           FROM camila_mensajes m WHERE m.persona_id = ? ORDER BY m.creado_en, m.rowid LIMIT 300`,
      )
      .bind(p.id),
    db
      .prepare(
        "SELECT id, resumen, motivo, creado_en AS fecha FROM camila_casos WHERE persona_id = ? AND estado = 'abierto' ORDER BY creado_en DESC LIMIT 10",
      )
      .bind(p.id),
  ]);
  return {
    persona: {
      id: p.id,
      nombre: p.nombre,
      canal: p.canal_ultimo,
      idioma: p.idioma,
      tomada: humanoActivo(p),
    },
    // Sin celular ni correo: el gerente responde desde aquí, por el canal de la persona.
    mensajes: ((mensajes?.results ?? []) as Record<string, unknown>[]).map((m) => ({
      id: String(m.id),
      canal: String(m.canal),
      autor: String(m.autor),
      texto: String(m.texto),
      fecha: String(m.fecha),
      medio: m.medio ? String(m.medio) : undefined,
      adjunto: Number(m.adjunto) === 1,
    })),
    casos: (casos?.results ?? []) as {
      id: string;
      resumen: string;
      motivo: string;
      fecha: string;
    }[],
  };
}

/** Quién respondió, para el hilo: el gerente (su cuenta) o el gerente de operaciones (su ficha). */
const firmaInterna = (a: Pick<QuienOpera, 'id' | 'operador'>) =>
  a.operador ? `gerencia:operaciones:${a.operador.id}` : `gerencia:gerente:${a.id}`;

export async function responderGerente(
  env: Env,
  db: D1Database,
  a: Pick<QuienOpera, 'id' | 'operador' | 'usuario_id'>,
  personaId: string,
  texto: string,
) {
  const p = await personaDeSusCiudades(db, a, personaId);
  // C-RESPUESTA-FUERA-DE-VENTANA: la misma vía que el resto del equipo. Si la persona escribió por
  // WhatsApp hace más de 24 horas, sale por la plantilla, el aviso al celular y el correo de su cuenta,
  // en vez de quedarse guardada sin salir. Firma como el equipo (la persona no ve a qué gerente le tocó).
  const r = await responderComoEquipo(
    env,
    db,
    p,
    texto,
    a.operador ? null : (a.usuario_id ?? null),
    {
      herramienta: firmaInterna(a),
    },
  );
  return { ok: true, enviado: r.enviado, por: r.por, motivo: r.motivo };
}

/** «Resuelto»: cierra sus casos abiertos y le devuelve la conversación a Camila. */
export async function resolverGerente(
  db: D1Database,
  a: Pick<QuienOpera, 'id' | 'operador'>,
  personaId: string,
) {
  const p = await personaDeSusCiudades(db, a, personaId);
  const [, cierre] = await db.batch([
    // C-SOPORTE-RESUELTO-QUEDA: sin caso abierto, «Resuelto» igual deja su huella (un caso ya cerrado),
    // para que lo que la persona escribió antes no la devuelva a la bandeja.
    db
      .prepare(
        `INSERT INTO camila_casos (id, persona_id, resumen, motivo, estado, cerrado_en, cerrado_por)
         SELECT ?1, ?2, 'Resuelto por el equipo', 'resuelto', 'cerrado', datetime('now'), ?3
          WHERE NOT EXISTS (SELECT 1 FROM camila_casos WHERE persona_id = ?2 AND estado = 'abierto')`,
      )
      .bind(`resuelto-${crypto.randomUUID()}`, p.id, firmaInterna(a)),
    db
      .prepare(
        "UPDATE camila_casos SET estado = 'cerrado', cerrado_en = datetime('now'), cerrado_por = ? WHERE persona_id = ? AND estado = 'abierto'",
      )
      .bind(firmaInterna(a), p.id),
    db
      // La de quien pidió que solo la atiendan personas la quita el equipo de Divoox, no «Resuelto».
      .prepare(
        `UPDATE camila_personas SET humano_hasta = NULL, humano_id = NULL WHERE id = ? AND NOT (${soloPersonasSql('camila_personas')})`,
      )
      .bind(p.id),
  ]);
  return { ok: true, cerrados: Number(cierre?.meta.changes ?? 0) };
}

/**
 * Para el superadministrador: de estas conversaciones, cuáles ya «subieron a Divoox» (su ciudad
 * tiene gerente de soporte y la persona lleva más de HORAS_SUBE_A_DIVOOX horas esperando). Una
 * consulta, solo lectura.
 */
export async function subidasADivoox(
  db: D1Database,
  personas: string[],
  ahora = new Date(),
): Promise<Set<string>> {
  if (!personas.length) return new Set();
  const { results } = await db
    .prepare(
      `WITH soporte AS (
         SELECT a.zona_id AS zona FROM permisos_gerente pg JOIN agentes a ON a.id = pg.sujeto_id
          WHERE pg.sujeto_tipo = 'gerente' AND pg.permiso = ?1 AND pg.activo = 1 AND a.estado = 'activo'
         UNION
         SELECT g.zona_id FROM permisos_gerente pg JOIN agentes a ON a.id = pg.sujeto_id
           JOIN gerentes_zona g ON g.usuario_id = a.usuario_id AND g.fin_en IS NULL
          WHERE pg.sujeto_tipo = 'gerente' AND pg.permiso = ?1 AND pg.activo = 1 AND a.estado = 'activo'
         UNION
         SELECT a.zona_id FROM permisos_gerente pg JOIN gerentes_operaciones o ON o.id = pg.sujeto_id
           JOIN agentes a ON a.id = o.agente_id
          WHERE pg.sujeto_tipo = 'operaciones' AND pg.permiso = ?1 AND pg.activo = 1 AND o.estado = 'activo'
       )
       SELECT x.*, ${SUBCONSULTAS_DESDE} FROM (
         SELECT p.id, EXISTS (SELECT 1 FROM camila_casos k WHERE k.persona_id = p.id AND k.estado = 'abierto') AS caso_abierto,
           ${COLUMNAS_ESPERA}
           FROM camila_personas p
          WHERE p.id IN (SELECT value FROM json_each(?2)) AND ${ZONA_PERSONA_SQL} IN (SELECT zona FROM soporte)
       ) x`,
    )
    .bind(PERMISO_SOPORTE, JSON.stringify(personas))
    .all<FilaEspera & { id: string; caso_abierto: number }>();
  const subidas = new Set<string>();
  for (const f of results) {
    const e = esperaDe({ ...f, caso_abierto: Number(f.caso_abierto) === 1 });
    if (e.esperando && subeADivoox(e.desde, ahora)) subidas.add(f.id);
  }
  return subidas;
}
