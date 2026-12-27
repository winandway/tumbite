import { auditorEncendido, cursorDe } from './avance';
import {
  anotarCambio,
  dejarDeMirar,
  guardarAsunto,
  guardarAvance,
  iguales,
  type Fila,
  pasarAFicha,
  quitarAsunto,
  quitarHistorial,
} from './escrituras';
import { leerGuardados, medir, type Medicion, POR_TANDA } from './medir';
import { aSql, DIA, DIAS_REPASO, HORA, ms } from './reglas';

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
/** Cuántas filas escribe como mucho una vuelta, para el reloj (con sus índices). */
export const PRESUPUESTO_AUDITOR = 1500;

export type ResultadoVuelta = {
  apagado: boolean;
  /** Mensajes de personas leídos en esta vuelta. */
  leidos: number;
  personas: number;
  asuntos: number;
  cambiados: number;
  /** Asuntos que no se pudieron medir por un error: salen en la pantalla. */
  errores: number;
  /** Quedaron mensajes por leer para la vuelta siguiente. */
  faltan: boolean;
  /** No había nada por leer, o todo lo leído quedó guardado y el avance subió. */
  avanzo: boolean;
};

type Leido = { r: number; id: string; persona_id: string; creado_en: string };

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
    errores: 0,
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
    .all<Leido>();
  const personas = new Set<string>();
  /** La hora del mensaje más viejo de cada una: pudo llegar con fecha de antes. */
  const primeros = new Map<string, number>();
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
    const t = ms(m.creado_en) ?? ahora;
    primeros.set(m.persona_id, Math.min(t, primeros.get(m.persona_id) ?? t));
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
    const estas = lista.slice(i, i + POR_TANDA);
    const guardados = await leerGuardados(db, estas);
    const m = await medir(db, estas, {
      ahora,
      limite,
      repaso: desdeRepaso,
      guardados,
      nuevos: primeros,
    });
    r.asuntos += m.mirados;
    r.errores += m.errores;
    r.cambiados += await guardar(db, m, guardados, ahora);
    llego = llego || (ultimo !== null && estas.includes(ultimo.persona_id) && quedo(m, ultimo));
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

/** El último mensaje leído quedó dentro de un asunto, o es de alguien sin ficha en esta base. */
function quedo(m: Medicion, ultimo: Leido): boolean {
  const suyos = m.armados.get(ultimo.persona_id);
  const t = ms(ultimo.creado_en);
  return !suyos || t === null || suyos.some((a) => a.inicio <= t && t <= a.fin);
}

/** Guarda de un golpe lo que cambió. Devuelve cuántos asuntos cambiaron. */
async function guardar(
  db: D1Database,
  m: Medicion,
  guardados: readonly Fila[],
  ahora: number,
): Promise<number> {
  const anterior = new Map(guardados.map((f) => [f.id, f]));
  const escribir: D1PreparedStatement[] = [];
  let cambiados = 0;
  for (const { fila } of m.medidos.values()) {
    const g = anterior.get(fila.id);
    if (g && iguales(g, fila)) continue;
    cambiados += 1;
    escribir.push(guardarAsunto(db, fila, ahora));
    if (g?.estado !== fila.estado) escribir.push(anotarCambio(db, fila, g?.estado ?? '', ahora));
  }
  escribir.push(...(await acomodarSueltos(db, m)));
  if (escribir.length) await db.batch(escribir);
  return cambiados;
}

/**
 * Asuntos guardados que ya no salen al rearmar. Si el mensaje pasó a otra ficha (se unieron dos), el asunto
 * se va con él; si quedó dentro de otro asunto de la misma persona, sobra. Si el mensaje no está en esta
 * base, el asunto y su historial se quedan como están y solo deja de mirarse: se borran con la cuenta.
 */
async function acomodarSueltos(
  db: D1Database,
  { sueltos, armados }: Medicion,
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
    if (persona && armados.has(persona)) return [quitarHistorial(db, f.id), quitarAsunto(db, f.id)];
    return f.revisar_hasta === null ? [] : [dejarDeMirar(db, f.id)];
  });
}
