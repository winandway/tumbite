import { armarAsuntos, type Asunto, type Mensaje } from './asuntos';
import { auditorEncendido, cursorDe } from './avance';
import { decidirEstado, seReabre } from './estados';
import { type Cuenta, leerCuentas, leerHechos, type Pedido } from './hechos';
import {
  aSql,
  DIA,
  DIAS_REPASO,
  type Estado,
  esEstado,
  estaResuelto,
  type Evidencia,
  HORA,
  HORAS_AVISO,
  HORAS_ENTRE_ASUNTOS,
  ms,
  SIN_FECHA_FIN,
  VERSION_REGLAS,
} from './reglas';
import { esTema } from './temas';
import { eventosGuardados, HORAS_MAXIMAS, leerSenal, REGLAS_DE_TEMA } from './senales';

/**
 * C-CAMILA-AUDITOR: una vuelta del auditor. Lee los mensajes nuevos de las personas (desde donde quedó),
 * vuelve a mirar los asuntos que siguen vivos y guarda solo lo que cambió. Sin cambios, cero escrituras.
 */
export const TOPE_PERSONAS = 100;
export const TOPE_MENSAJES = 600;
/** Asuntos nuevos por vuelta, contados como días distintos de cada persona (nunca salen más que eso). */
export const TOPE_ASUNTOS = 150;
/** De los que siguen vivos, tantos por vuelta: primero los que ya vencieron. */
export const TOPE_VIVOS = 100;
const POR_TANDA = 50;
/** Cuántas filas escribe como mucho una vuelta, para el reloj (con sus índices). */
export const PRESUPUESTO_AUDITOR = 1500;

export type ResultadoVuelta = {
  apagado: boolean;
  /** Mensajes de personas leídos en esta vuelta. */
  leidos: number;
  personas: number;
  asuntos: number;
  cambiados: number;
  /** Quedaron mensajes por leer para la vuelta siguiente. */
  faltan: boolean;
  /** Había mensajes por leer y alguno quedó dado por leído. */
  avanzo: boolean;
};

type Fila = {
  id: string;
  persona_id: string;
  canal: string;
  tema: string;
  temas: string;
  estado: string;
  razon: string;
  evidencia: string;
  comprobable: number;
  contesto: string;
  inicio_en: string;
  fin_en: string;
  respuesta_en: string | null;
  ultimo_id: string;
  ultimo_en: string;
  revisar_hasta: string | null;
  reglas: number;
};
const COLUMNAS = [
  'id',
  'persona_id',
  'canal',
  'tema',
  'temas',
  'estado',
  'razon',
  'evidencia',
  'comprobable',
  'contesto',
  'inicio_en',
  'fin_en',
  'respuesta_en',
  'ultimo_id',
  'ultimo_en',
  'revisar_hasta',
  'reglas',
] as const satisfies readonly (keyof Fila)[];
const valoresDe = (f: Fila) => {
  const todos = new Map<string, unknown>(Object.entries(f));
  return COLUMNAS.map((c) => todos.get(c) ?? null);
};
const iguales = (a: Fila, b: Fila) => JSON.stringify(valoresDe(a)) === JSON.stringify(valoresDe(b));

export function leerEvidencia(texto: string): Evidencia[] {
  try {
    const x = JSON.parse(texto) as unknown;
    return Array.isArray(x) ? (x as Evidencia[]) : [];
  } catch {
    return [];
  }
}

const contesto = (a: Asunto) =>
  a.camila && a.equipo ? 'ambos' : a.equipo ? 'equipo' : a.camila ? 'camila' : 'nadie';

export async function vueltaAuditor(
  db: D1Database,
  { ahora = Date.now(), tope = TOPE_PERSONAS }: { ahora?: number; tope?: number } = {},
): Promise<ResultadoVuelta> {
  const r: ResultadoVuelta = {
    apagado: false,
    leidos: 0,
    personas: 0,
    asuntos: 0,
    cambiados: 0,
    faltan: false,
    avanzo: false,
  };
  if (!(await auditorEncendido(db))) return { ...r, apagado: true };

  const cursor = await cursorDe(db, ahora);
  const desdeRepaso = ahora - DIAS_REPASO * DIA;
  const { results: nuevos } = await db
    .prepare(
      `SELECT rowid AS r, persona_id, substr(creado_en, 1, 10) AS dia FROM camila_mensajes
        WHERE rowid > ?1 AND autor = 'persona' AND creado_en >= ?2 ORDER BY rowid LIMIT ?3`,
    )
    .bind(cursor, aSql(desdeRepaso), TOPE_MENSAJES)
    .all<{ r: number; persona_id: string; dia: string }>();
  const personas = new Set<string>();
  const dias = new Set<string>();
  let limite = cursor;
  for (const m of nuevos) {
    const dia = `${m.persona_id} ${m.dia}`;
    if (
      (!personas.has(m.persona_id) && personas.size >= tope) ||
      (!dias.has(dia) && dias.size >= TOPE_ASUNTOS)
    ) {
      r.faltan = true;
      break;
    }
    personas.add(m.persona_id);
    dias.add(dia);
    limite = Number(m.r);
    r.leidos += 1;
  }
  r.faltan = r.faltan || nuevos.length === TOPE_MENSAJES;
  r.avanzo = r.leidos === 0;

  for (const p of await vivosQueTocan(db, ahora)) personas.add(p);
  const lista = [...personas];
  r.personas = lista.length;
  for (let i = 0; i < lista.length; i += POR_TANDA) {
    const t = await tanda(db, lista.slice(i, i + POR_TANDA), { ahora, limite, desdeRepaso });
    r.asuntos += t.asuntos;
    r.cambiados += t.cambiados;
    r.avanzo = r.avanzo || t.llego;
  }
  return r;
}

/** Los vivos que tocan: los vencidos primero y, de los demás, una parte distinta cada hora. */
async function vivosQueTocan(db: D1Database, ahora: number): Promise<string[]> {
  const hora = aSql(ahora);
  const cuantos = await db
    .prepare('SELECT COUNT(*) AS n FROM auditor_asuntos WHERE revisar_hasta > ?1')
    .bind(hora)
    .first<{ n: number }>();
  const partes = Math.max(1, Math.ceil(Number(cuantos?.n ?? 0) / TOPE_VIVOS));
  const parte = Math.floor(ahora / HORA) % partes;
  const r = await db.batch<{ persona_id: string }>([
    db
      .prepare(
        `SELECT persona_id FROM auditor_asuntos WHERE revisar_hasta <= ?1
          ORDER BY revisar_hasta LIMIT ${TOPE_VIVOS}`,
      )
      .bind(hora),
    db
      .prepare(
        `SELECT persona_id FROM auditor_asuntos WHERE revisar_hasta > ?1
          ORDER BY revisar_hasta, id LIMIT ${TOPE_VIVOS} OFFSET ?2`,
      )
      .bind(hora, parte * TOPE_VIVOS),
  ]);
  return r.flatMap((x) => x.results.map((f) => f.persona_id));
}

type Persona = { id: string; usuario_id: string | null; correo: string | null };
type Abierto = { de: string; creado_en: string };

/** Una tanda de personas: lee todo lo suyo de un golpe, decide y guarda lo que cambió. */
async function tanda(
  db: D1Database,
  personas: readonly string[],
  op: { ahora: number; limite: number; desdeRepaso: number },
): Promise<{ asuntos: number; cambiados: number; llego: boolean }> {
  const { ahora, limite } = op;
  const lista = JSON.stringify(personas);
  const { results: filas } = await db
    .prepare(
      `SELECT ${COLUMNAS.join(', ')} FROM auditor_asuntos
        WHERE persona_id IN (SELECT value FROM json_each(?1)) ORDER BY persona_id, inicio_en, id`,
    )
    .bind(lista)
    .all<Fila>();
  const guardados = agrupar(filas, (f) => f.persona_id);
  // Se rearma desde el asunto vivo más viejo o, si no hay, desde el último: así los ids no cambian.
  const anclas = new Map(
    personas.map((p) => {
      const suyos = guardados.get(p) ?? [];
      const desde = [...suyos.filter((f) => f.revisar_hasta !== null), ...suyos.slice(-1)]
        .map((f) => ms(f.inicio_en) ?? op.desdeRepaso)
        .reduce<number | null>((a, b) => (a === null ? b : Math.min(a, b)), null);
      return [p, desde ?? op.desdeRepaso];
    }),
  );
  const [msjs, fichas, casos] = await Promise.all([
    db
      .prepare(
        `SELECT m.rowid AS r, m.id, m.persona_id, m.canal, m.autor, m.autor_id, m.texto,
                m.herramienta, m.creado_en
           FROM json_each(?1) j CROSS JOIN camila_mensajes m
             ON m.persona_id = json_extract(j.value, '$.p')
            AND m.creado_en >= json_extract(j.value, '$.d')`,
      )
      .bind(JSON.stringify([...anclas].map(([p, d]) => ({ p, d: aSql(d - HORAS_AVISO * HORA) }))))
      .all<Mensaje>(),
    db
      .prepare(
        `SELECT id, usuario_id, correo FROM camila_personas
          WHERE id IN (SELECT value FROM json_each(?1))`,
      )
      .bind(lista)
      .all<Persona>(),
    db
      .prepare(
        `SELECT persona_id AS de, creado_en FROM camila_casos
          WHERE persona_id IN (SELECT value FROM json_each(?1)) AND estado = 'abierto'`,
      )
      .bind(lista)
      .all<Abierto>(),
  ]);
  const ficha = new Map(fichas.results.map((f) => [f.id, f]));
  const usuarios = fichas.results.flatMap((f) => (f.usuario_id ? [f.usuario_id] : []));
  const correos = fichas.results.flatMap((f) => (!f.usuario_id && f.correo ? [f.correo] : []));
  const [cuentas, ticketsCuenta, ticketsCorreo] = await Promise.all([
    leerCuentas(db, usuarios),
    ticketsAbiertos(db, 'usuario_id', usuarios),
    ticketsAbiertos(db, 'correo', correos),
  ]);
  const casosDe = agrupar(casos.results, (c) => c.de);
  const ticketsDe = agrupar([...ticketsCuenta, ...ticketsCorreo], (t) => t.de.toLowerCase());

  // Qué asuntos se miran: los nuevos, los vivos y los que cambiaron. Uno cerrado no se recalcula.
  type Mirado = { a: Asunto; g: Fila | undefined; cuenta: Cuenta | undefined };
  const mensajesDe = agrupar(msjs.results, (m) => m.persona_id);
  const armados = new Map(
    personas.map((p) => [
      p,
      armarAsuntos(mensajesDe.get(p) ?? [], { desde: anclas.get(p) ?? 0, limite }),
    ]),
  );
  const mirados: Mirado[] = [];
  for (const [p, asuntos] of armados) {
    const suyos = new Map((guardados.get(p) ?? []).map((f) => [f.id, f]));
    const cuenta = cuentas.get(ficha.get(p)?.usuario_id ?? '');
    for (const a of asuntos) {
      if (!a.ultimo) continue;
      const g = suyos.get(a.id);
      const igual =
        g &&
        g.revisar_hasta === null &&
        g.ultimo_id === a.ultimo.id &&
        g.fin_en === aSql(a.fin) &&
        g.respuesta_en === (a.respuesta === null ? null : aSql(a.respuesta));
      if (!igual) mirados.push({ a, g, cuenta });
    }
  }

  const temasDeCuenta = ({ a, cuenta }: Mirado) =>
    a.temas.flatMap((tema) => {
      const regla = REGLAS_DE_TEMA.get(tema);
      return regla && cuenta && (cuenta.conductor || !regla.deConductor) ? [{ tema, regla }] : [];
    });
  const pedidos = new Map<string, Pedido & { temas: Set<string> }>();
  for (const m of mirados) {
    const temas = temasDeCuenta(m).map((t) => t.tema);
    if (!m.cuenta || !temas.length) continue;
    const desde = m.a.inicio - HORAS_MAXIMAS * HORA;
    const hasta = (m.a.respuesta ?? m.a.fin) + HORAS_MAXIMAS * HORA;
    const p = pedidos.get(m.cuenta.id);
    if (p) {
      for (const t of temas) p.temas.add(t);
      p.desde = Math.min(p.desde, desde);
      p.hasta = Math.max(p.hasta, hasta);
    } else pedidos.set(m.cuenta.id, { cuenta: m.cuenta, temas: new Set(temas), desde, hasta });
  }
  const hechos = await leerHechos(db, [...pedidos.values()]);

  const finales = new Map<string, Fila>();
  for (const m of mirados) {
    const { a, g, cuenta } = m;
    const suya = ficha.get(a.personaId);
    const antes = g ? leerEvidencia(g.evidencia) : [];
    const lecturas = temasDeCuenta(m).map(({ tema, regla }) =>
      leerSenal(
        tema,
        regla,
        a,
        // Lo de hoy va primero: si es la misma señal, se explica igual que la vuelta pasada.
        [...(hechos.get(cuenta?.id ?? '') ?? []), ...eventosGuardados(antes, tema, ms)],
        ahora,
      ),
    );
    const esUltimo = armados.get(a.personaId)?.at(-1)?.id === a.id;
    const casoAbierto = (casosDe.get(a.personaId) ?? []).some((c) => {
      const t = ms(c.creado_en) ?? 0;
      // También el caso que venía abierto de antes: sigue esperando en el último asunto.
      return (t >= a.inicio - HORA && t <= a.fin + HORA) || (esUltimo && t < a.inicio);
    });
    const margen = HORAS_ENTRE_ASUNTOS * HORA;
    const llave = suya?.usuario_id ?? suya?.correo ?? '';
    const ticketAbierto = (ticketsDe.get(llave.toLowerCase()) ?? []).some((k) => {
      const t = ms(k.creado_en) ?? 0;
      return t >= a.inicio - margen && t <= a.fin + margen;
    });
    const v = decidirEstado({
      asunto: a,
      lecturas,
      conCuenta: Boolean(cuenta),
      casoAbierto,
      ticketAbierto,
    });
    const horas = Math.max(0, ...temasDeCuenta(m).map((t) => t.regla.horas));
    const vence = Math.max(a.fin + margen, a.respuesta === null ? 0 : a.respuesta + horas * HORA);
    finales.set(a.id, {
      id: a.id,
      persona_id: a.personaId,
      canal: a.canal,
      tema: a.temas[0] ?? 'sin_clasificar',
      temas: a.temas.join(','),
      estado: v.estado,
      razon: v.razon,
      evidencia: JSON.stringify(v.evidencia),
      comprobable: lecturas.length ? 1 : 0,
      contesto: contesto(a),
      inicio_en: aSql(a.inicio),
      fin_en: aSql(a.fin),
      respuesta_en: a.respuesta === null ? null : aSql(a.respuesta),
      ultimo_id: a.ultimo?.id ?? a.id,
      ultimo_en: a.ultimo?.en ?? aSql(a.inicio),
      revisar_hasta:
        casoAbierto || ticketAbierto ? SIN_FECHA_FIN : vence > ahora ? aSql(vence) : null,
      reglas: VERSION_REGLAS,
    });
  }

  reabrir(personas, guardados, armados, finales);

  const anterior = new Map(filas.map((f) => [f.id, f]));
  const escribir: D1PreparedStatement[] = [];
  let cambiados = 0;
  for (const f of finales.values()) {
    const g = anterior.get(f.id);
    if (g && iguales(g, f)) continue;
    cambiados += 1;
    escribir.push(guardarAsunto(db, f, ahora));
    if (g?.estado !== f.estado) escribir.push(anotarCambio(db, f, g?.estado ?? '', ahora));
  }
  const sueltos = filas.filter(
    (f) =>
      f.revisar_hasta !== null && !(armados.get(f.persona_id) ?? []).some((a) => a.id === f.id),
  );
  escribir.push(...(await acomodarSueltos(db, sueltos)));
  if (escribir.length) await db.batch(escribir);

  const ultimoLeido = msjs.results.find((m) => m.r === limite)?.id;
  return {
    asuntos: mirados.length,
    cambiados,
    llego:
      ultimoLeido !== undefined && [...finales.values()].some((f) => f.ultimo_id === ultimoLeido),
  };
}

function agrupar<T>(xs: readonly T[], llave: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) {
    const k = llave(x);
    const ya = m.get(k);
    if (ya) ya.push(x);
    else m.set(k, [x]);
  }
  return m;
}

async function ticketsAbiertos(
  db: D1Database,
  por: 'usuario_id' | 'correo',
  de: readonly string[],
): Promise<Abierto[]> {
  if (!de.length) return [];
  const { results } = await db
    .prepare(
      `SELECT ${por} AS de, creado_en FROM tickets
        WHERE ${por} IN (SELECT value FROM json_each(?1)) AND estado = 'abierto'
          AND tipo IN ('queja', 'soporte')`,
    )
    .bind(JSON.stringify(de))
    .all<Abierto>();
  return results;
}

/** El asunto que estaba resuelto y volvió con el mismo tema pasa a «Reabierto». Se marca el primero. */
function reabrir(
  personas: readonly string[],
  guardados: ReadonlyMap<string, Fila[]>,
  armados: ReadonlyMap<string, Asunto[]>,
  finales: Map<string, Fila>,
) {
  for (const p of personas) {
    const siguientes = (armados.get(p) ?? []).filter((a) => a.ultimo);
    const suyos = new Map((guardados.get(p) ?? []).map((f) => [f.id, f]));
    for (const f of finales.values()) if (f.persona_id === p) suyos.set(f.id, f);
    for (const f of suyos.values()) {
      const fin = ms(f.fin_en);
      if (fin === null || !esTema(f.tema)) continue;
      if (!esEstado(f.estado) || !estaResuelto(f.estado)) continue;
      const vuelve = siguientes.some((a) =>
        seReabre({ tema: f.tema, fin }, { ...a, tema: a.temas[0] ?? '' }),
      );
      if (!vuelve) continue;
      const estado: Estado = 'reabierto';
      finales.set(f.id, { ...f, estado, razon: 'volvio_mismo_tema' });
    }
  }
}

function guardarAsunto(db: D1Database, f: Fila, ahora: number) {
  const cambia = COLUMNAS.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`);
  return db
    .prepare(
      `INSERT INTO auditor_asuntos (${COLUMNAS.join(', ')}, cambiado_en)
       VALUES (${COLUMNAS.map(() => '?').join(', ')}, ?)
       ON CONFLICT(id) DO UPDATE SET ${cambia.join(', ')}, cambiado_en = excluded.cambiado_en`,
    )
    .bind(...valoresDe(f), aSql(ahora));
}

/** El historial solo crece: cada cambio de estado, con su razón, su evidencia y sus reglas. */
function anotarCambio(db: D1Database, f: Fila, antes: string, ahora: number) {
  return db
    .prepare(
      `INSERT INTO auditor_historial (asunto_id, en, antes, estado, razon, evidencia, reglas)
       VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
    )
    .bind(f.id, aSql(ahora), antes, f.estado, f.razon, f.evidencia, f.reglas);
}

/**
 * Asuntos vivos que ya no salen al rearmar. Si el mensaje pasó a otra ficha (se unieron dos), el asunto
 * se va con él y la vuelta siguiente lo mira ahí; si sigue en la misma, quedó dentro de otro asunto; si
 * el mensaje ya no existe, tampoco el asunto ni su historial.
 */
async function acomodarSueltos(
  db: D1Database,
  sueltos: readonly Fila[],
): Promise<D1PreparedStatement[]> {
  if (!sueltos.length) return [];
  const { results } = await db
    .prepare(
      `SELECT id, persona_id FROM camila_mensajes
        WHERE id IN (SELECT value FROM json_each(?1))`,
    )
    .bind(JSON.stringify(sueltos.map((f) => f.id)))
    .all<{ id: string; persona_id: string }>();
  const hoy = new Map(results.map((x) => [x.id, x.persona_id]));
  return sueltos.flatMap((f) => {
    const persona = hoy.get(f.id);
    if (persona && persona !== f.persona_id)
      return [
        db.prepare('UPDATE auditor_asuntos SET persona_id = ?2 WHERE id = ?1').bind(f.id, persona),
      ];
    const quitar = db.prepare('DELETE FROM auditor_asuntos WHERE id = ?1').bind(f.id);
    if (persona) return [quitar];
    return [db.prepare('DELETE FROM auditor_historial WHERE asunto_id = ?1').bind(f.id), quitar];
  });
}
