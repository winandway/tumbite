import { armarAsuntos, type Asunto, type Mensaje } from './asuntos';
import { auditorEncendido, cursorDe } from './avance';
import {
  anotarCambio,
  COLUMNAS,
  type Fila,
  guardarAsunto,
  guardarAvance,
  iguales,
  pasarAFicha,
  quitarAsunto,
  quitarHistorial,
} from './escrituras';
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
  /** No había nada por leer, o todo lo leído quedó guardado y el avance subió. */
  avanzo: boolean;
};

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
      `SELECT rowid AS r, id, persona_id, creado_en FROM camila_mensajes
        WHERE rowid > ?1 AND autor = 'persona' AND creado_en >= ?2 ORDER BY rowid LIMIT ?3`,
    )
    .bind(cursor, aSql(desdeRepaso), TOPE_MENSAJES)
    .all<{ r: number; id: string; persona_id: string; creado_en: string }>();
  const personas = new Set<string>();
  const dias = new Set<string>();
  let limite = cursor;
  let ultimo: Leido | null = null;
  for (const m of nuevos) {
    const dia = `${m.persona_id} ${m.creado_en.slice(0, 10)}`;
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
    ultimo = m;
    r.leidos += 1;
  }
  r.faltan = r.faltan || nuevos.length === TOPE_MENSAJES;
  let llego = false;

  for (const p of await vivosQueTocan(db, ahora)) personas.add(p);
  const lista = [...personas];
  r.personas = lista.length;
  for (let i = 0; i < lista.length; i += POR_TANDA) {
    const t = await tanda(db, lista.slice(i, i + POR_TANDA), {
      ahora,
      limite,
      desdeRepaso,
      ultimo,
    });
    r.asuntos += t.asuntos;
    r.cambiados += t.cambiados;
    llego = llego || t.llego;
  }
  // Solo ahora, con todas las tandas guardadas, sube el avance (sin mensajes nuevos no se escribe).
  if (ultimo && llego) await guardarAvance(db, ultimo, ahora).run();
  r.avanzo = !ultimo || llego;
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
type Leido = { id: string; persona_id: string; creado_en: string };

/** Una tanda de personas: lee todo lo suyo de un golpe, decide y guarda lo que cambió. */
async function tanda(
  db: D1Database,
  personas: readonly string[],
  op: { ahora: number; limite: number; desdeRepaso: number; ultimo: Leido | null },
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
  const cuentas = await leerCuentas(db, usuarios);
  /** Por dónde pudo entrar un ticket suyo: su cuenta, el correo de su cuenta o el de su ficha. */
  const llavesDe = (f: Persona | undefined) =>
    [f?.usuario_id, cuentas.get(f?.usuario_id ?? '')?.correo, f?.correo].flatMap((x) =>
      x ? [x.toLowerCase()] : [],
    );
  const [ticketsCuenta, ticketsCorreo] = await Promise.all([
    ticketsAbiertos(db, 'usuario_id', usuarios),
    ticketsAbiertos(db, 'correo', [
      ...new Set(fichas.results.flatMap(llavesDe).filter((x) => x.includes('@'))),
    ]),
  ]);
  const casosDe = agrupar(casos.results, (c) => c.de);
  const ticketsDe = agrupar([...ticketsCuenta, ...ticketsCorreo], (t) => t.de.toLowerCase());

  // Qué asuntos se miran: los nuevos, los vivos y los que cambiaron. Uno cerrado no se recalcula.
  type Mirado = { a: Asunto; g: Fila | undefined; cuenta: Cuenta | undefined };
  const mensajesDe = agrupar(msjs.results, (m) => m.persona_id);
  const lugar = new Map(msjs.results.map((m) => [m.id, m.r]));
  const armados = new Map(
    personas.map((p) => {
      const suyos = guardados.get(p) ?? [];
      return [
        p,
        armarAsuntos(mensajesDe.get(p) ?? [], {
          desde: anclas.get(p) ?? 0,
          // Al releer, lo que ya se había leído sigue leído.
          limite: Math.max(limite, ...suyos.map((f) => lugar.get(f.ultimo_id) ?? 0)),
          primeros: new Set(suyos.map((f) => f.id)),
        }),
      ];
    }),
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
  const hechos = await leerHechos(db, [...pedidos.values()], ahora);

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
    const suyosAbiertos = llavesDe(suya).flatMap((llave) => ticketsDe.get(llave) ?? []);
    const ticketAbierto = suyosAbiertos.some((k) => {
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
      // Solo si se puede comprobar entero: con un tema sin señal nunca llegaría a confirmarse.
      comprobable: lecturas.length === a.temas.length ? 1 : 0,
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

  // El último mensaje leído quedó dentro de un asunto, o es de antes del último que ya se midió.
  const { ultimo } = op;
  const t = ultimo ? ms(ultimo.creado_en) : null;
  const deQuien = ultimo?.persona_id ?? '';
  return {
    asuntos: mirados.length,
    cambiados,
    llego:
      t !== null &&
      personas.includes(deQuien) &&
      (t < (anclas.get(deQuien) ?? 0) ||
        (armados.get(deQuien) ?? []).some((a) => a.inicio <= t && t <= a.fin)),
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
    if (persona && persona !== f.persona_id) return [pasarAFicha(db, f.id, persona)];
    if (persona) return [quitarAsunto(db, f.id)];
    return [quitarHistorial(db, f.id), quitarAsunto(db, f.id)];
  });
}
