import { avisarApertura, loAbrioLaGerencia } from './avisoAlAbrir';
import type { Env } from '../env';
import { nuevoId, sha256 } from '../cripto';
import { ErrorDatos } from '../validar';
import {
  type CargoSoporte,
  type PersonaSoporte,
  cuentasDeGerencias,
  personaPorCodigo,
  personaPorId,
} from './codigos';
import { type ResultadoAviso, avisarPaso } from './correos';
import {
  type AfectadoCaso,
  type CasoPublico,
  type EstadoCaso,
  type TipoCaso,
  casoPublico,
  casoPublicoPorNumero,
  leerNumeroDeCaso,
} from './publico';

/**
 * C-CASOS-SOPORTE (25 dic 2026, Richard: «tiene que ser algo muy completo, no algo por la mitad») —
 * todos los países. El caso de soporte que pide una gerencia: se abre con su número («C-214»), se
 * anota cada paso en dos capas (la pública para quien lo pidió y la interna, solo del equipo), cambia
 * de estado y se cierra dejando lo aprendido. Lo usan la puerta de las sesiones de trabajo, el
 * superadmin y la entrada de correo. Las lecturas para el Gerente y Camila viven en `publico.ts`.
 */
/**
 * Un caso resuelto sigue abierto 72 horas: una respuesta en ese plazo lo reabre. Pasado el plazo se
 * cierra solo, y lo que llegue después abre un caso nuevo que sigue al anterior (Richard, 25 dic 2026).
 */
export const HORAS_PARA_CERRAR = 72;
export const MAXIMO_NOTA = 1500;
export const MAXIMO_RESUMEN = 140;

const recortar = (v: string | null | undefined, max: number) =>
  String(v ?? '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);

/** El resumen es UNA línea: sin saltos. */
const unaLinea = (v: string) => recortar(v.replace(/\s+/g, ' '), MAXIMO_RESUMEN);

/** Quién escribe en la bitácora: «sesion:nombre», «equipo:<id>» o «sistema». */
export const quienValido = (v: string) =>
  /^[a-z]{3,12}:[A-Za-z0-9._-]{2,60}$/.test(v) || v === 'sistema';

async function siguienteNumero(db: D1Database) {
  const c = await db
    .prepare(
      "INSERT INTO contadores (clave, n) VALUES ('caso_soporte', 1) ON CONFLICT(clave) DO UPDATE SET n = n + 1 RETURNING n",
    )
    .first<{ n: number }>();
  if (!c?.n) throw new ErrorDatos('No se pudo dar número al caso.', undefined, 503);
  return c.n;
}

export type PasoPublico = {
  entendimos?: string;
  hicimos?: string;
  falta?: string;
  teToca?: string;
};

export type NuevoCaso = {
  persona: PersonaSoporte;
  resumen: string;
  tipo?: TipoCaso;
  urgencia?: 'normal' | 'alta';
  afectado?: { tipo: AfectadoCaso; id?: string | null; nombre?: string };
  lleva?: string;
  quien: string;
  paso?: PasoPublico;
  interna?: string;
  sigueA?: string | null;
  /** Lo escribió la gerencia dentro de una app, o sigue a uno que se escribió ahí: nace con su marca. */
  enLaApp?: boolean;
  /** Lo que escribió la persona, para el aviso al equipo cuando todavía no está en el caso. */
  textoOriginal?: string;
};

export type ResultadoPaso = { caso: CasoPublico; correo: ResultadoAviso | '' };

async function escribirPublica(
  db: D1Database,
  casoId: string,
  d: {
    autor: 'equipo' | 'gerente' | 'camila';
    estado?: EstadoCaso | '';
    paso?: PasoPublico;
    texto?: string;
    messageId?: string | null;
    desdeOtra?: string;
  },
) {
  const id = nuevoId();
  await db
    .prepare(
      `INSERT INTO casos_soporte_publico
         (id, caso_id, autor, estado, entendimos, hicimos, falta, te_toca, texto, message_id, desde_otra)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      casoId,
      d.autor,
      d.estado ?? '',
      recortar(d.paso?.entendimos, MAXIMO_NOTA),
      recortar(d.paso?.hicimos, MAXIMO_NOTA),
      recortar(d.paso?.falta, MAXIMO_NOTA),
      recortar(d.paso?.teToca, MAXIMO_NOTA),
      recortar(d.texto, MAXIMO_NOTA * 2),
      d.messageId ?? null,
      recortar(d.desdeOtra, 160),
    )
    .run();
  return id;
}

/** Una nota interna suelta, sin mover el caso: para juntarla con otros cambios. */
export const notaInterna = (db: D1Database, casoId: string, quien: string, texto: string) =>
  db
    .prepare('INSERT INTO casos_soporte_interno (id, caso_id, quien, texto) VALUES (?, ?, ?, ?)')
    .bind(nuevoId(), casoId, quien, texto);

/** C-CASOS-SOPORTE-SOLO: marca la última respuesta del equipo como salida sola. `ES_SOLA` lee esa marca. */
export const notaDeSola = (db: D1Database, casoId: string, quien: string, texto: string) =>
  db
    .prepare(
      `INSERT OR IGNORE INTO casos_soporte_interno (id, caso_id, quien, texto)
       SELECT 'sola-' || n.id, n.caso_id, ?2, ?3 FROM casos_soporte_publico n
        WHERE n.caso_id = ?1 AND n.autor = 'equipo' ORDER BY n.creado_en DESC, n.rowid DESC LIMIT 1`,
    )
    .bind(casoId, quien, texto);
export const ES_SOLA = (n: string) =>
  `EXISTS (SELECT 1 FROM casos_soporte_interno i WHERE i.id = 'sola-' || ${n}.id)`;

/** La nota técnica del equipo. Nunca sale del equipo. */
export async function anotarInterno(db: D1Database, casoId: string, quien: string, texto: string) {
  const limpio = recortar(texto, 4000);
  if (!limpio) return;
  await db.batch([
    notaInterna(db, casoId, quien, limpio),
    db
      .prepare(
        "UPDATE casos_soporte SET movido_en = datetime('now'), alarma_en = NULL WHERE id = ?",
      )
      .bind(casoId),
  ]);
}

export async function bitacoraInterna(db: D1Database, casoId: string) {
  const { results } = await db
    .prepare(
      'SELECT id, quien, texto, creado_en FROM casos_soporte_interno WHERE caso_id = ? ORDER BY creado_en, rowid LIMIT 200',
    )
    .bind(casoId)
    .all<{ id: string; quien: string; texto: string; creado_en: string }>();
  return results;
}

/**
 * C-CAMILA-SOPORTE-SIN-PERMISO: la gerencia escribió en ese caso desde una página abierta dentro de una app. Una nota
 * por caso, con su propio id; no mueve el caso ni su reloj (dice de dónde vino, no es un avance). Hay dos: la que
 * pone el sistema al verlo entrar, que no se quita, y la que pone a mano una persona del equipo, que sí.
 */
const notaDeLaApp = (casoId: string) => `app-${casoId}`;
const notaAMano = (casoId: string) => `app-mano-${casoId}`;
const vinoDeLaApp = (db: D1Database, casoId: string) =>
  db
    .prepare(
      "INSERT OR IGNORE INTO casos_soporte_interno (id, caso_id, quien, texto) VALUES (?, ?, 'sistema', 'La gerencia escribió aquí desde una página abierta dentro de la app.')",
    )
    .bind(notaDeLaApp(casoId), casoId);
export async function anotarQueVinoDeLaApp(db: D1Database, casoId: string) {
  await vinoDeLaApp(db, casoId).run();
}
/** Una persona del equipo marca el caso como escrito en la app, o quita la marca que alguien puso a mano. */
export async function marcarEscritoEnLaApp(
  db: D1Database,
  casoId: string,
  quien: string,
  marcar: boolean,
) {
  if (marcar) {
    await db
      .prepare(
        "INSERT OR IGNORE INTO casos_soporte_interno (id, caso_id, quien, texto) SELECT ?1, ?2, ?3, 'Marcó este caso como escrito en la app: no sale por las puertas automáticas.' WHERE NOT EXISTS (SELECT 1 FROM casos_soporte_interno WHERE id = ?4)",
      )
      .bind(notaAMano(casoId), casoId, quien, notaDeLaApp(casoId))
      .run();
    return;
  }
  const sola = await db
    .prepare('SELECT 1 AS si FROM casos_soporte_interno WHERE id = ?')
    .bind(notaDeLaApp(casoId))
    .first();
  if (sola)
    throw new ErrorDatos(
      'Esta marca no se quita: el sistema vio que la gerencia escribió dentro de la app.',
      'marca_del_sistema',
      409,
    );
  // La nota de quien la puso se queda en la bitácora, ya sin efecto, y debajo quién la quitó.
  const quito = nuevoId();
  await db.batch([
    db
      .prepare(
        "INSERT INTO casos_soporte_interno (id, caso_id, quien, texto) SELECT ?1, ?2, ?3, 'Quitó la marca «escrito en la app»: el caso vuelve a salir por las puertas automáticas.' WHERE EXISTS (SELECT 1 FROM casos_soporte_interno WHERE id = ?4)",
      )
      .bind(quito, casoId, quien, notaAMano(casoId)),
    db
      .prepare('UPDATE casos_soporte_interno SET id = ? WHERE id = ?')
      .bind(nuevoId(), notaAMano(casoId)),
  ]);
}
export async function casosQueVinieronDeLaApp(db: D1Database, ids: string[]) {
  const { results } = await db
    .prepare(
      'SELECT caso_id FROM casos_soporte_interno WHERE id IN (SELECT value FROM json_each(?))',
    )
    .bind(JSON.stringify(ids.flatMap((id) => [notaDeLaApp(id), notaAMano(id)])))
    .all<{ caso_id: string }>();
  return results.map((r) => r.caso_id);
}

/** Abre el caso, le da número y manda el correo de «recibido». */
export async function abrirCaso(env: Env, db: D1Database, d: NuevoCaso): Promise<ResultadoPaso> {
  const resumen = unaLinea(d.resumen);
  if (resumen.length < 8)
    throw new ErrorDatos('El resumen del caso va en una línea de al menos ocho letras.');
  const zona = await db
    .prepare('SELECT pais FROM zonas WHERE id = ?')
    .bind(d.persona.zona_id)
    .first<{ pais: string }>();
  const id = nuevoId();
  const numero = await siguienteNumero(db);
  const hilo = (await sha256(`caso-soporte:${id}:${nuevoId()}`)).slice(0, 20);
  const fila = db
    .prepare(
      `INSERT INTO casos_soporte
         (id, numero, persona_id, zona_id, pais, afectado_tipo, afectado_id, afectado_nombre, tipo,
          urgencia, lleva, estado, resumen, hilo, sigue_a)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'recibido', ?, ?, ?)`,
    )
    .bind(
      id,
      numero,
      d.persona.id,
      d.persona.zona_id,
      (zona?.pais ?? '').toUpperCase(),
      d.afectado?.tipo ?? '',
      d.afectado?.id ?? null,
      recortar(d.afectado?.nombre, 80),
      d.tipo ?? 'otro',
      d.urgencia ?? 'normal',
      recortar(d.lleva || d.quien, 60),
      resumen,
      hilo,
      d.sigueA ?? null,
    );
  // Juntos: ni un instante el caso existe sin decir que se escribió dentro de una app.
  await db.batch([
    fila,
    ...(d.enLaApp ? [vinoDeLaApp(db, id)] : []),
    ...(loAbrioLaGerencia(d.quien)
      ? [
          db
            .prepare(
              "INSERT INTO casos_soporte_interno (id, caso_id, quien, texto) VALUES (?, ?, 'sistema', 'Lo abrió la gerencia.')",
            )
            .bind(`abrio-${id}`, id),
        ]
      : []),
  ]);
  const notaId = await escribirPublica(db, id, {
    autor: 'equipo',
    estado: 'recibido',
    paso: { entendimos: d.paso?.entendimos || resumen, ...d.paso },
  });
  if (d.interna) await anotarInterno(db, id, d.quien, d.interna);
  const correo = await avisarPaso(env, db, id, notaId);
  const caso = await casoPublico(db, id);
  if (!caso) throw new ErrorDatos('El caso no quedó guardado.', undefined, 503);
  if (loAbrioLaGerencia(d.quien))
    await avisarApertura(env, caso, d.textoOriginal || d.paso?.entendimos || '');
  return { caso, correo };
}

/**
 * C-CASOS-SOPORTE-VARIAS-CIUDADES: el caso nació sin saber de cuál de sus ciudades es. Espera a que la
 * persona lo diga. La marca es una nota con su propio id: mientras exista, el caso todavía no tiene ciudad
 * segura y no se consulta ninguna cuenta por él.
 */
const notaSinCiudad = (casoId: string) => `ciudad-${casoId}`;
export async function esperarCiudad(db: D1Database, casoId: string, ciudades: string[]) {
  await db.batch([
    db
      .prepare(
        "INSERT OR IGNORE INTO casos_soporte_interno (id, caso_id, quien, texto) VALUES (?, ?, 'sistema', ?)",
      )
      .bind(
        notaSinCiudad(casoId),
        casoId,
        `No dijo la ciudad. Se le preguntó: ${ciudades.join(', ')}.`,
      ),
    db.prepare("UPDATE casos_soporte SET estado = 'esperando_gerente' WHERE id = ?").bind(casoId),
  ]);
}
export async function faltaLaCiudad(db: D1Database, casoId: string) {
  return Boolean(
    await db
      .prepare('SELECT 1 AS si FROM casos_soporte_interno WHERE id = ?')
      .bind(notaSinCiudad(casoId))
      .first(),
  );
}
/** La persona dijo la ciudad: el caso pasa a ella, con el código que tiene ahí, y deja de esperarla. */
export async function ponerCiudad(db: D1Database, casoId: string, persona: PersonaSoporte) {
  await db.batch([
    db
      .prepare(
        `UPDATE casos_soporte SET persona_id = ?1, zona_id = ?2,
                pais = COALESCE((SELECT UPPER(pais) FROM zonas WHERE id = ?2), pais) WHERE id = ?3`,
      )
      .bind(persona.id, persona.zona_id, casoId),
    // La nota se queda en la bitácora, ya sin efecto.
    db
      .prepare('UPDATE casos_soporte_interno SET id = ? WHERE id = ?')
      .bind(nuevoId(), notaSinCiudad(casoId)),
  ]);
}

/**
 * Un paso del equipo: la nota pública (con sus cuatro partes), la nota interna si la hay y, si viene,
 * el estado nuevo. Manda el correo a quien pidió el caso. Una nota solo interna no manda nada.
 */
export async function anotarPaso(
  env: Env,
  db: D1Database,
  casoId: string,
  d: { quien: string; estado?: EstadoCaso; paso?: PasoPublico; interna?: string; lleva?: string },
): Promise<ResultadoPaso> {
  const antes = await casoPublico(db, casoId);
  if (!antes) throw new ErrorDatos('Ese caso no existe.', undefined, 404);
  const hayPublica = Boolean(
    d.paso &&
    [d.paso.entendimos, d.paso.hicimos, d.paso.falta, d.paso.teToca].some((v) => v?.trim()),
  );
  if (!hayPublica && !d.interna?.trim() && !d.estado && !d.lleva)
    throw new ErrorDatos('Falta qué anotar en el caso.');
  if (d.estado === 'resuelto' && antes.estado !== 'resuelto')
    throw new ErrorDatos('Un caso se cierra con «cerrar», que guarda lo aprendido.');
  if (d.estado === 'esperando_gerente' && !d.paso?.teToca?.trim())
    throw new ErrorDatos('Para esperar al Gerente hay que decirle qué le toca hacer.');
  if (d.estado && d.estado !== antes.estado && !hayPublica)
    throw new ErrorDatos('Un cambio de estado lleva su nota para quien pidió el caso.');
  const estado = d.estado && d.estado !== 'resuelto' ? d.estado : null;
  if (d.interna) await anotarInterno(db, casoId, d.quien, d.interna);
  if (estado || d.lleva || hayPublica)
    await db
      .prepare(
        `UPDATE casos_soporte SET estado = COALESCE(?1, CASE WHEN estado = 'recibido' AND ?4 = 1 THEN 'en_proceso' ELSE estado END),
                lleva = COALESCE(NULLIF(?2, ''), lleva),
                cerrado_en = CASE WHEN ?1 IS NOT NULL THEN NULL ELSE cerrado_en END,
                movido_en = datetime('now'), alarma_en = NULL WHERE id = ?3`,
      )
      .bind(estado, recortar(d.lleva, 60), casoId, hayPublica ? 1 : 0)
      .run();
  let correo: ResultadoAviso | '' = '';
  if (hayPublica) {
    const ahora = await casoPublico(db, casoId);
    const notaId = await escribirPublica(db, casoId, {
      autor: 'equipo',
      estado: ahora?.estado ?? '',
      ...(d.paso ? { paso: d.paso } : {}),
    });
    correo = await avisarPaso(env, db, casoId, notaId);
  }
  const caso = await casoPublico(db, casoId);
  if (!caso) throw new ErrorDatos('Ese caso no existe.', undefined, 404);
  return { caso, correo };
}

export type Aprendido = { problema: string; causa: string; solucion: string };

/**
 * Cierra el caso. Pide lo aprendido (problema, causa y solución, sin datos de nadie) y la nota final
 * para quien lo pidió. El aprendizaje y el aviso al tercero los hace quien llama (`cierre.ts`).
 */
export async function cerrarCaso(
  env: Env,
  db: D1Database,
  casoId: string,
  d: { quien: string; paso: PasoPublico; aprendido: Aprendido; interna?: string },
): Promise<ResultadoPaso> {
  const antes = await casoPublico(db, casoId);
  if (!antes) throw new ErrorDatos('Ese caso no existe.', undefined, 404);
  if (antes.estado === 'resuelto')
    throw new ErrorDatos('Ese caso ya está resuelto.', undefined, 409);
  const hicimos = recortar(d.paso.hicimos, MAXIMO_NOTA);
  if (!hicimos) throw new ErrorDatos('Para cerrar hay que decirle a quien lo pidió qué se hizo.');
  const a = {
    problema: recortar(d.aprendido.problema, 400),
    causa: recortar(d.aprendido.causa, 600),
    solucion: recortar(d.aprendido.solucion, 900),
  };
  if (!a.problema || !a.causa || !a.solucion)
    throw new ErrorDatos('Para cerrar hacen falta el problema, la causa y la solución.');
  if (d.interna) await anotarInterno(db, casoId, d.quien, d.interna);
  const r = await db
    .prepare(
      `UPDATE casos_soporte SET estado = 'resuelto', cerrado_en = datetime('now'), movido_en = datetime('now'),
              alarma_en = NULL, problema = ?, causa = ?, solucion = ? WHERE id = ? AND estado <> 'resuelto'`,
    )
    .bind(a.problema, a.causa, a.solucion, casoId)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Ese caso ya está resuelto.', undefined, 409);
  const notaId = await escribirPublica(db, casoId, {
    autor: 'equipo',
    estado: 'resuelto',
    paso: { ...d.paso, hicimos },
  });
  const correo = await avisarPaso(env, db, casoId, notaId);
  const caso = await casoPublico(db, casoId);
  if (!caso) throw new ErrorDatos('Ese caso no existe.', undefined, 404);
  return { caso, correo };
}

export type EntradaDeGerente =
  | { hecho: 'anotado'; caso: CasoPublico; reabierto: boolean; notaId: string }
  | { hecho: 'repetido'; caso: CasoPublico }
  | { hecho: 'nuevo'; caso: CasoPublico; origen: CasoPublico; notaId: string };

const cerradoHaceMucho = (caso: CasoPublico) =>
  caso.estado === 'resuelto' &&
  caso.cerrado_en !== null &&
  Date.parse(`${caso.cerrado_en.replace(' ', 'T')}Z`) < Date.now() - HORAS_PARA_CERRAR * 3_600_000;

/**
 * El caso donde de verdad cae lo que escriben sobre este: él mismo, o —si lleva más de 72 horas
 * cerrado y ya se abrió uno que lo sigue— el último de esa cadena. Así una fila de correos a un caso
 * viejo no abre un caso por correo, y si el que lo siguió también se cerró, se reabre ese (o se abre
 * el siguiente a partir de ese), nunca otro suelto desde el primero.
 */
export async function casoVivoDe(db: D1Database, caso: CasoPublico): Promise<CasoPublico> {
  let actual = caso;
  for (let salto = 0; salto < 6 && cerradoHaceMucho(actual); salto++) {
    const sigue = await db
      .prepare(
        'SELECT id FROM casos_soporte WHERE sigue_a = ? ORDER BY creado_en DESC, numero DESC LIMIT 1',
      )
      .bind(actual.id)
      .first<{ id: string }>();
    const siguiente = sigue ? await casoPublico(db, sigue.id) : null;
    if (!siguiente) break;
    actual = siguiente;
  }
  return actual;
}

/**
 * Lo que escribe quien pidió el caso (por correo o desde su panel). Queda en la capa pública; si el
 * caso lo esperaba, vuelve a «en proceso»; si estaba resuelto hace poco, se reabre; y si lleva más de
 * 72 horas cerrado, abre uno nuevo enlazado. Un mismo correo no entra dos veces.
 */
export async function entradaDeGerente(
  env: Env,
  db: D1Database,
  casoDado: CasoPublico,
  /**
   * `desdeOtra`: quien escribe no es la persona del caso (otra dirección, o sin autenticar). Solo se
   * anota, con esa dirección en su columna: no reabre, no cambia el estado ni abre un caso nuevo.
   * `enLaApp`: lo escribió dentro de una app; la marca va en el caso donde CAE el texto, antes que el texto.
   */
  d: { texto: string; messageId?: string | null; desdeOtra?: string; enLaApp?: boolean },
): Promise<EntradaDeGerente> {
  const caso = await casoVivoDe(db, casoDado);
  const texto = recortar(d.texto, MAXIMO_NOTA * 2);
  if (d.messageId) {
    const ya = await db
      .prepare('SELECT 1 AS si FROM casos_soporte_publico WHERE message_id = ?')
      .bind(d.messageId)
      .first<{ si: number }>();
    if (ya) return { hecho: 'repetido', caso };
  }
  if (d.desdeOtra) {
    const notaId = await escribirPublica(db, caso.id, {
      autor: 'gerente',
      texto,
      messageId: d.messageId ?? null,
      desdeOtra: d.desdeOtra,
    });
    return { hecho: 'anotado', caso, reabierto: false, notaId };
  }
  const viejo = cerradoHaceMucho(caso);
  if (viejo) {
    const persona = await personaPorId(db, caso.persona_id);
    if (!persona) throw new ErrorDatos('Ese caso no existe.', undefined, 404);
    const nuevo = await abrirCaso(env, db, {
      persona,
      resumen: caso.resumen,
      tipo: caso.tipo,
      urgencia: caso.urgencia,
      ...(caso.afectado_tipo
        ? {
            afectado: {
              tipo: caso.afectado_tipo,
              id: caso.afectado_id,
              nombre: caso.afectado_nombre,
            },
          }
        : {}),
      quien: 'sistema',
      sigueA: caso.id,
      // Lleva el resumen del anterior: si aquel se escribió dentro de una app, este también lo dice.
      enLaApp: Boolean(d.enLaApp) || (await casosQueVinieronDeLaApp(db, [caso.id])).length > 0,
      paso: { entendimos: texto.slice(0, MAXIMO_NOTA) },
      interna: `Sigue al caso C-${caso.numero}, cerrado hace más de ${HORAS_PARA_CERRAR} horas.`,
    });
    const notaId = await escribirPublica(db, nuevo.caso.id, {
      autor: 'gerente',
      texto,
      messageId: d.messageId ?? null,
    });
    return { hecho: 'nuevo', caso: nuevo.caso, origen: caso, notaId };
  }
  if (d.enLaApp) await anotarQueVinoDeLaApp(db, caso.id);
  const notaId = await escribirPublica(db, caso.id, {
    autor: 'gerente',
    texto,
    messageId: d.messageId ?? null,
  });
  const reabierto = caso.estado === 'resuelto';
  await db
    .prepare(
      `UPDATE casos_soporte SET estado = CASE WHEN estado IN ('esperando_gerente', 'resuelto') THEN 'en_proceso' ELSE estado END,
              cerrado_en = NULL, movido_en = datetime('now'), alarma_en = NULL WHERE id = ?`,
    )
    .bind(caso.id)
    .run();
  const ahora = await casoPublico(db, caso.id);
  return { hecho: 'anotado', caso: ahora ?? caso, reabierto, notaId };
}

/** Lo que Camila le contestó a quien pidió el caso: queda en la capa pública. */
export async function anotarRespuestaDeCamila(db: D1Database, casoId: string, texto: string) {
  await escribirPublica(db, casoId, { autor: 'camila', texto });
}

/** El caso por su número («C-214») o por su id. */
export async function casoPorReferencia(db: D1Database, ref: string) {
  const n = /^\d{1,7}$/.test(ref.trim()) ? Number(ref) : leerNumeroDeCaso(ref);
  return n ? casoPublicoPorNumero(db, n) : casoPublico(db, ref.trim());
}

export async function personaPorReferencia(db: D1Database, ref: string) {
  return (await personaPorCodigo(db, ref)) ?? (await personaPorId(db, ref.trim()));
}

export type CasoDeEquipo = CasoPublico & {
  lleva: string;
  horas_quieto: number;
  alarma: boolean;
  grupo: GrupoCaso;
  problema: string;
  causa: string;
  solucion: string;
  persona_nombre: string;
  /** Escrito dentro de una app: '' no, 'sistema' lo vio entrar así, 'equipo' lo marcó una persona. */
  de_la_app: '' | 'sistema' | 'equipo';
};

export const HORAS_ALARMA = 24;

/**
 * C-CASOS-SOPORTE-GRUPOS (30 dic 2026, fase 0 aprobada por Richard) — todos los países. A quién le toca:
 * - `sin_responder`: la gerencia escribió y nadie del equipo le ha contestado (lo que Camila contesta sola
 *   no cuenta), o lo abrió por correo o con Camila. El plazo corre desde el PRIMER mensaje sin contestar,
 *   así insistir no lo alarga: 15 minutos si es urgente o de dinero, 2 horas lo demás.
 * - `nuestro`: ya le contestamos y falta algo de nuestro lado. Plazo: 24 horas sin moverse.
 * - `esperando`: le toca a la gerencia. Nunca se pone rojo.
 */
export type GrupoCaso = 'sin_responder' | 'nuestro' | 'esperando' | 'cerrado';
export const MINUTOS_SIN_RESPONDER = { urgente: 15, normal: 120 } as const;
/** Lo abrió la gerencia (por correo o con Camila), no el equipo. No depende de quién lo lleve después. */
export const LO_ABRIO = `EXISTS (SELECT 1 FROM casos_soporte_interno i WHERE i.id = 'abrio-' || c.id)`;
export const GRUPO = `CASE c.estado WHEN 'resuelto' THEN 'cerrado' WHEN 'esperando_gerente' THEN 'esperando'
  ELSE CASE WHEN (SELECT n.autor FROM casos_soporte_publico n
                   WHERE n.caso_id = c.id AND n.autor <> 'camila' AND n.desde_otra = ''
                   ORDER BY n.creado_en DESC, n.rowid DESC LIMIT 1) = 'gerente'
              OR (c.estado = 'recibido' AND ${LO_ABRIO})
       THEN 'sin_responder' ELSE 'nuestro' END END`;
/** Rojo: nos toca a nosotros y pasó el plazo. Sobre el alias «c». */
export const EN_ROJO = `CASE ${GRUPO}
  WHEN 'nuestro' THEN c.movido_en < datetime('now', '-${HORAS_ALARMA} hours')
  WHEN 'sin_responder' THEN
    CASE WHEN c.estado = 'recibido' AND ${LO_ABRIO} THEN c.creado_en ELSE
      COALESCE((SELECT MIN(n.creado_en) FROM casos_soporte_publico n
                 WHERE n.caso_id = c.id AND n.autor = 'gerente' AND n.desde_otra = ''
                   AND NOT EXISTS (SELECT 1 FROM casos_soporte_publico e
                         WHERE e.caso_id = c.id AND e.autor = 'equipo'
                           AND (e.creado_en, e.rowid) > (n.creado_en, n.rowid))), c.movido_en) END
    < datetime('now', CASE WHEN c.urgencia = 'alta' OR c.tipo IN ('recarga', 'retiro')
                           THEN '-${MINUTOS_SIN_RESPONDER.urgente} minutes'
                           ELSE '-${MINUTOS_SIN_RESPONDER.normal} minutes' END)
  ELSE 0 END`;

const EQUIPO = `c.id, c.numero, p.codigo, c.persona_id, c.zona_id, COALESCE(z.nombre, '') AS ciudad, c.pais,
  c.afectado_tipo, c.afectado_id, c.afectado_nombre, c.tipo, c.urgencia, c.estado, c.resumen, c.hilo,
  c.creado_en, c.movido_en, c.cerrado_en, c.lleva, c.problema, c.causa, c.solucion,
  CAST((julianday('now') - julianday(c.movido_en)) * 24 AS INTEGER) AS horas_quieto,
  ${GRUPO} AS grupo, ${EN_ROJO} AS en_rojo,
  p.cargo AS persona_cargo, p.ref_id AS persona_ref, p.zona_id AS persona_zona,
  CASE WHEN EXISTS (SELECT 1 FROM casos_soporte_interno n WHERE n.id = 'app-' || c.id) THEN 'sistema'
       WHEN EXISTS (SELECT 1 FROM casos_soporte_interno n WHERE n.id = 'app-mano-' || c.id) THEN 'equipo'
       ELSE '' END AS de_la_app`;
/**
 * Lo que entró por «Mis casos» (una nota de la gerencia que no llegó por correo, o el caso que Camila le abrió ahí)
 * y no dice si fue dentro de una app: los que alguien del equipo mira y marca a mano.
 */
const SIN_ORIGEN = `(EXISTS (SELECT 1 FROM casos_soporte_publico n WHERE n.caso_id = c.id AND n.autor = 'gerente' AND n.message_id IS NULL AND n.desde_otra = '')
          OR EXISTS (SELECT 1 FROM casos_soporte_interno n WHERE n.caso_id = c.id AND n.quien = 'camila:casos'))
        AND NOT EXISTS (SELECT 1 FROM casos_soporte_interno n WHERE n.id IN ('app-' || c.id, 'app-mano-' || c.id))`;
const DESDE_EQUIPO = `FROM casos_soporte c JOIN soporte_personas p ON p.id = c.persona_id
         LEFT JOIN zonas z ON z.id = c.zona_id`;
type FilaDeEquipo = Omit<CasoDeEquipo, 'alarma' | 'persona_nombre'> & {
  en_rojo: number;
  persona_cargo: CargoSoporte;
  persona_ref: string;
  persona_zona: string;
};
/** El nombre de quien lo pidió vive en la base de su ciudad: se lee aparte, una vez por base. */
async function paraElEquipo(db: D1Database, filas: FilaDeEquipo[]): Promise<CasoDeEquipo[]> {
  const partes = filas.map(({ en_rojo, persona_cargo, persona_ref, persona_zona, ...caso }) => ({
    caso,
    alarma: Number(en_rojo) === 1,
    persona: {
      id: caso.persona_id,
      cargo: persona_cargo,
      ref_id: persona_ref,
      zona_id: persona_zona,
    },
  }));
  const gerencias = await cuentasDeGerencias(
    db,
    partes.map((x) => x.persona),
  );
  return partes.map(({ caso, alarma }) => ({
    ...caso,
    persona_nombre: gerencias.get(caso.persona_id)?.nombre ?? '',
    alarma,
  }));
}

/**
 * C-CASOS-SOPORTE-BORRADOR: los casos que esperan nuestra respuesta y todavía no tienen una preparada para
 * el último mensaje de la gerencia. El que no sabe de qué ciudad es no entra: no se miran cuentas a ciegas.
 */
export async function casosSinBorrador(db: D1Database, intentos: number, max: number) {
  const nota = `COALESCE((SELECT n.id FROM casos_soporte_publico n
    WHERE n.caso_id = c.id AND n.autor = 'gerente' AND n.desde_otra = ''
    ORDER BY n.creado_en DESC, n.rowid DESC LIMIT 1), '')`;
  const { results } = await db
    .prepare(
      `SELECT c.id, ${nota} AS nota_id FROM casos_soporte c INDEXED BY casos_soporte_abiertos
        WHERE c.estado IN ('recibido', 'en_proceso') AND (${GRUPO}) = 'sin_responder'
          AND NOT EXISTS (SELECT 1 FROM casos_soporte_interno i WHERE i.id = 'ciudad-' || c.id)
          AND NOT EXISTS (SELECT 1 FROM casos_soporte_borradores b
                WHERE b.caso_id = c.id AND b.nota_id = ${nota}
                  AND (b.estado <> 'fallo' OR b.intentos >= ?1
                       OR b.creado_en > datetime('now', '-10 minutes')))
        ORDER BY (c.urgencia = 'alta') DESC, c.movido_en LIMIT ?2`,
    )
    .bind(intentos, max)
    .all<{ id: string; nota_id: string }>();
  return results;
}

/** Un caso con lo que ve el equipo (quién lo lleva, cuánto lleva quieto, cómo se resolvió). */
export async function casoDeEquipo(db: D1Database, id: string) {
  const c = await db
    .prepare(`SELECT ${EQUIPO} ${DESDE_EQUIPO} WHERE c.id = ?`)
    .bind(id)
    .first<FilaDeEquipo>();
  return c ? ((await paraElEquipo(db, [c]))[0] ?? null) : null;
}

/** Cuántos casos abiertos hay, cuántos esperan nuestra respuesta y cuántos están en rojo, por ciudad. */
export async function cuentaPorCiudad(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT c.zona_id, c.pais, COUNT(*) AS abiertos,
              SUM(${EN_ROJO}) AS alarma, SUM((${GRUPO}) = 'sin_responder') AS sin_responder
         FROM casos_soporte c WHERE c.estado <> 'resuelto' GROUP BY c.zona_id, c.pais LIMIT 500`,
    )
    .all<{
      zona_id: string;
      pais: string;
      abiertos: number;
      alarma: number;
      sin_responder: number;
    }>();
  return results;
}

/** La lista del equipo: abiertos primero, y entre ellos el que más lleva sin moverse. */
export async function listaDelEquipo(
  db: D1Database,
  f: {
    zonaId?: string;
    /** `sin_origen`: los de «Mis casos» sin marca, abiertos y resueltos. */
    estado?: EstadoCaso | 'abiertos' | 'todos' | 'sin_origen';
    max?: number;
  } = {},
) {
  const filtros: string[] = [];
  const valores: (string | number)[] = [];
  if (f.zonaId) {
    filtros.push('c.zona_id = ?');
    valores.push(f.zonaId);
  }
  const estado = f.estado ?? 'abiertos';
  if (estado === 'abiertos') filtros.push("c.estado <> 'resuelto'");
  else if (estado === 'sin_origen') filtros.push(SIN_ORIGEN);
  else if (estado !== 'todos') {
    filtros.push('c.estado = ?');
    valores.push(estado);
  }
  const { results } = await db
    .prepare(
      `SELECT ${EQUIPO} ${DESDE_EQUIPO}
        ${filtros.length ? `WHERE ${filtros.join(' AND ')}` : ''}
        ORDER BY (c.estado = 'resuelto'), c.movido_en LIMIT ?`,
    )
    .bind(...valores, Math.min(f.max ?? 200, 500))
    .all<FilaDeEquipo>();
  return paraElEquipo(db, results);
}
