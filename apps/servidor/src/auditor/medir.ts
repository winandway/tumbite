import { armarAsuntos, type Asunto, type Mensaje, type Parte, sinRecarga } from './asuntos';
import { conQuien } from './depende';
import { COLUMNAS, type Fila } from './escrituras';
import { cumpleSalvoLoEscrito, decidirEstado, loQueQuitaDespues, type Veredicto } from './estados';
import { type Hecho, type Lectura, leerTema } from './expediente';
import { FUENTES, HORAS_MAXIMAS } from './fuentes';
import { DIAS_RECARGA, leerCuentas, leerFrenadas, leerHechos, type Pedido } from './hechos';
import { estaResuelto } from './numeros';
import type { Condicion } from './puerta';
import {
  aSql,
  DIA,
  esEstado,
  HORA,
  HORAS_AVISO,
  HORAS_ENTRE_ASUNTOS,
  leerEvidencia,
  ms,
  type Razon,
  SIN_FECHA_FIN,
  VERSION_REGLAS,
} from './reglas';
import { ValorProhibido } from './soloLeer';

/**
 * C-CAMILA-AUDITOR: medir a unas personas. Aquí se lee y se decide, y no se escribe nada: la vuelta de
 * cada hora guarda lo que sale, y el guion en seco solo lo cuenta. Son las mismas funciones.
 */
type Persona = { id: string; usuario_id: string | null; correo: string | null };
type Abierto = { de: string; creado_en: string };
type Decidido = { v: Veredicto; parte: Parte; lecturas: Lectura[] };
/** Cómo queda el asunto y, si no se confirmó, en cuál de las seis condiciones cayó. */
export type Medido = { fila: Fila; cayo: Condicion | null };
export type Medicion = {
  /** Los asuntos rearmados de cada persona con ficha. */
  armados: ReadonlyMap<string, readonly Asunto[]>;
  /** Los que se miraron o cambiaron, por su nombre. */
  medidos: ReadonlyMap<string, Medido>;
  /** Los guardados que ya no salen al rearmar. */
  sueltos: readonly Fila[];
  /** Cuántos se miraron. */
  mirados: number;
  /** Cuántos asuntos, o personas enteras, no se pudieron medir por un error. */
  errores: number;
};

export const POR_TANDA = 50;

export async function leerGuardados(db: D1Database, personas: readonly string[]) {
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNAS.join(', ')} FROM auditor_asuntos
        WHERE persona_id IN (SELECT value FROM json_each(?1)) ORDER BY persona_id, inicio_en, id`,
    )
    .bind(JSON.stringify(personas))
    .all<Fila>();
  return results;
}

/**
 * Desde cuándo se rearma lo de una persona: su asunto vivo más viejo o, si no hay, el último, para que los
 * nombres no cambien. Si llegó un mensaje con fecha más vieja (se unieron dos fichas, o vino de otra
 * base), desde ese mensaje, o desde el principio del asunto al que se pega.
 */
function desdeCuando(suyos: readonly Fila[], nuevo: number | undefined, repaso: number): number {
  const inicio = (f: Fila) => ms(f.inicio_en) ?? repaso;
  const desde = [...suyos.filter((f) => f.revisar_hasta !== null), ...suyos.slice(-1)]
    .map(inicio)
    .reduce<number | null>((a, b) => (a === null ? b : Math.min(a, b)), null);
  if (desde === null) return repaso;
  if (nuevo === undefined || nuevo >= desde) return desde;
  const pegado = suyos.find(
    (f) => inicio(f) <= nuevo && nuevo - (ms(f.fin_en) ?? inicio(f)) < HORAS_ENTRE_ASUNTOS * HORA,
  );
  return pegado ? inicio(pegado) : nuevo;
}

const leerTemas = (
  parte: Parte,
  dichos: Asunto['dichos'],
  hechos: readonly Hecho[],
  enContra: boolean,
  ahora: number,
): Lectura[] =>
  parte.temas
    .filter((t) => FUENTES.has(t))
    .map((tema) => leerTema(tema, parte, dichos, hechos, enContra, ahora));

/**
 * Con qué se decide: el asunto como estaba al quedar bien, si en algún momento quedó, o entero. Lo que la
 * persona escribió después no cambia lo que constaba: lo mira la condición «nada en contra».
 */
function lecturasDe(
  a: Asunto,
  hechos: readonly Hecho[],
  enContra: boolean,
  ahora: number,
): { parte: Parte; lecturas: Lectura[] } {
  const leer = (parte: Parte) => leerTemas(parte, a.dichos, hechos, enContra, ahora);
  const buenos = hechos
    .filter((h) => h.lado === 'bien' && h.en > a.inicio && h.en <= ahora)
    .map((h) => h.en)
    .sort((x, y) => y - x);
  let mirada: Parte | null = null;
  for (const en of buenos) {
    const parte = a.hasta(en);
    if (parte === mirada) continue;
    mirada = parte;
    const lecturas = leer(parte);
    if (cumpleSalvoLoEscrito(parte.temas, lecturas)) return { parte, lecturas };
  }
  return { parte: a, lecturas: leer(a) };
}

/**
 * Lo que se lee de una cuenta abarca todos sus asuntos juntos. Cada uno usa solo lo de su propia ventana: si
 * no, daría distinto según qué otros asuntos se miraran con él.
 */
function enSuVentana(hechos: readonly Hecho[], a: Asunto): readonly Hecho[] {
  const desde = a.inicio - HORAS_MAXIMAS * HORA;
  const viejas = new Set(
    hechos
      .filter((h) => h.clase === 'recarga_pedida' && h.en < desde - DIAS_RECARGA * DIA)
      .map((h) => h.cosa),
  );
  return hechos.filter((h) =>
    h.tema === 'conectarse' ? h.en >= desde : h.tema !== 'saldo_recarga' || !viejas.has(h.cosa),
  );
}

const contesto = (a: Asunto) =>
  a.camila && a.equipo ? 'ambos' : a.equipo ? 'equipo' : a.camila ? 'camila' : 'nadie';

export async function medir(
  db: D1Database,
  personas: readonly string[],
  op: {
    ahora: number;
    /** Hasta qué lugar de la tabla de mensajes se leyó. */
    limite: number;
    /** El principio de los 30 días. */
    repaso: number;
    /** Lo que ya estaba guardado de esas personas. En seco, nada. */
    guardados: readonly Fila[];
    /** La hora del mensaje nuevo más viejo de cada persona. */
    nuevos?: ReadonlyMap<string, number>;
  },
): Promise<Medicion> {
  const { ahora, limite, repaso } = op;
  const lista = JSON.stringify(personas);
  const guardados = agrupar(op.guardados, (f) => f.persona_id);
  const anclas = new Map(
    personas.map((p) => [p, desdeCuando(guardados.get(p) ?? [], op.nuevos?.get(p), repaso)]),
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

  const frenadas = await leerFrenadas(db, usuarios, ahora);

  // Sin ficha no se mide a nadie: su ficha está en otra base, o se unió a otra.
  const mensajesDe = agrupar(msjs.results, (m) => m.persona_id);
  const lugar = new Map(msjs.results.map((m) => [m.id, m.r]));
  const medidos = new Map<string, Medido>();
  let errores = 0;
  /** Una que falla no tumba la vuelta: se cuenta, se ve y se vuelve a mirar en la siguiente. */
  const fallo = (que: string, e: unknown) => {
    errores += 1;
    console.error(`auditor de Camila: ${que}`, e instanceof Error && e.name);
  };
  const armados = new Map<string, readonly Asunto[]>();
  const sinArmar = new Set<string>();
  for (const { id: p } of fichas.results) {
    const suyos = guardados.get(p) ?? [];
    try {
      armados.set(
        p,
        armarAsuntos(mensajesDe.get(p) ?? [], {
          desde: anclas.get(p) ?? 0,
          // Al releer, lo que ya se había leído sigue leído.
          limite: Math.max(limite, ...suyos.map((f) => lugar.get(f.ultimo_id) ?? 0)),
          primeros: new Set(suyos.map((f) => f.id)),
        }).filter((a) => a.ultimo),
      );
    } catch (e) {
      fallo('no se pudieron armar los asuntos de una persona', e);
      sinArmar.add(p);
      const fila = sinMedir(p, suyos, mensajesDe.get(p) ?? [], anclas.get(p) ?? 0, limite);
      if (fila) medidos.set(fila.id, { cayo: null, fila });
    }
  }
  // Se miran los nuevos, los vivos y los que cambiaron. Uno cerrado que sigue igual no se recalcula.
  const mirados = [...armados].flatMap(([p, asuntos]) => {
    const suyos = new Map((guardados.get(p) ?? []).map((f) => [f.id, f]));
    return asuntos.filter((a) => {
      const g = suyos.get(a.id);
      return !(
        g?.revisar_hasta === null &&
        g.estado !== 'pendiente' &&
        g.ultimo_id === a.ultimo?.id &&
        g.inicio_en === aSql(a.inicio) &&
        g.fin_en === aSql(a.fin) &&
        g.respuesta_en === (a.respuesta === null ? null : aSql(a.respuesta))
      );
    });
  });

  const cuentaDe = (a: Asunto) => cuentas.get(ficha.get(a.personaId)?.usuario_id ?? '');
  const conFuente = (a: Asunto) => a.temas.filter((t) => FUENTES.has(t));
  const pedidos = new Map<string, Pedido>();
  for (const a of mirados) {
    const cuenta = cuentaDe(a);
    const temas = conFuente(a);
    if (!cuenta || !temas.length) continue;
    const desde = a.inicio - HORAS_MAXIMAS * HORA;
    const hasta = (a.respuesta ?? a.fin) + HORAS_MAXIMAS * HORA;
    const p = pedidos.get(cuenta.id);
    if (p) {
      p.desde = Math.min(p.desde, desde);
      p.hasta = Math.max(p.hasta, hasta);
      p.temas = new Set([...p.temas, ...temas]);
    } else pedidos.set(cuenta.id, { cuenta, temas: new Set(temas), desde, hasta });
  }
  const { hechos, sinLeer } = await leerPorPartes(db, [...pedidos.values()]);

  /** Lo que no depende de cómo salió. */
  const comun = (a: Asunto) => ({
    id: a.id,
    persona_id: a.personaId,
    canal: a.canal,
    tema: a.temas[0] ?? 'sin_clasificar',
    temas: a.temas.join(','),
    contesto: contesto(a),
    inicio_en: aSql(a.inicio),
    fin_en: aSql(a.fin),
    respuesta_en: a.respuesta === null ? null : aSql(a.respuesta),
    ultimo_id: a.ultimo?.id ?? a.id,
    ultimo_en: a.ultimo?.en ?? aSql(a.inicio),
    reglas: VERSION_REGLAS,
  });
  const nada = (a: Asunto, razon: Razon, revisar_hasta: string | null): Medido => ({
    cayo: null,
    fila: {
      ...comun(a),
      estado: 'sin_evidencia',
      razon,
      evidencia: '[]',
      comprobable: 0,
      revisar_hasta,
    },
  });
  const uno = (a: Asunto): Medido => {
    if (a.soloCortesia) return nada(a, 'solo_cortesia', null);
    const suya = ficha.get(a.personaId);
    const cuenta = cuentaDe(a);
    if (cuenta && conFuente(a).length && sinLeer.has(cuenta.id))
      throw new Error('sus registros no se pudieron leer');
    const susCasos = casosDe.get(a.personaId) ?? [];
    const susTickets = llavesDe(suya).flatMap((llave) => ticketsDe.get(llave) ?? []);
    const enContra = susCasos.length > 0 || susTickets.length > 0 || frenadas.has(cuenta?.id ?? '');
    const suyos = enSuVentana(hechos.get(cuenta?.id ?? '') ?? [], a);
    const esUltimo = armados.get(a.personaId)?.at(-1)?.id === a.id;
    const casoAbierto = susCasos.some((c) => {
      const t = ms(c.creado_en) ?? 0;
      // También el caso que venía abierto de antes: sigue esperando en el último asunto.
      return (t >= a.inicio - HORA && t <= a.fin + HORA) || (esUltimo && t < a.inicio);
    });
    const margen = HORAS_ENTRE_ASUNTOS * HORA;
    const ticketAbierto = susTickets.some((k) => {
      const t = ms(k.creado_en) ?? 0;
      return t >= a.inicio - margen && t <= a.fin + margen;
    });
    const venceEl = (p: Parte, fin: number) => {
      const horas = Math.max(0, ...p.temas.map((t) => FUENTES.get(t)?.horas ?? 0));
      return Math.max(fin + margen, p.respuesta === null ? 0 : p.respuesta + horas * HORA);
    };
    const vence = venceEl(a, a.fin);
    // Repetir la queja no adelanta el plazo de la primera.
    let plazo = 0;
    const reclamos = a.reclamos().map((r) => {
      plazo = Math.max(plazo, venceEl(r.parte, r.fin));
      return { ...r, vence: plazo };
    });
    // Se sigue mirando hasta que venza el último plazo, sea el del asunto o el de un reclamo suyo.
    const ultimoPlazo = Math.max(vence, ...reclamos.map((r) => r.vence));
    const comoEsta = { conCuenta: Boolean(cuenta), casoAbierto, ticketAbierto };
    // Un reclamo vencido puede seguir vivo: el papel que volvió a subir tiene su propio plazo.
    let vivo = false;
    const alVencer = (): Decidido | null => {
      for (const r of reclamos) {
        if (ahora < r.vence) continue;
        // Lo que corrigió a tiempo cuenta, aunque lo haya dicho después de este mensaje.
        const suParte = a.niegaHasta(r.vence) ? sinRecarga(r.parte) : r.parte;
        const suyas = leerTemas(suParte, r.dichos, suyos, enContra, ahora);
        const v = decidirEstado({
          ...comoEsta,
          // Lo que dijo después de su plazo ya no cuenta para este reclamo.
          asunto: { ...suParte, diceSi: a.diceSiHasta(r.vence), diceNo: r.diceNo },
          lecturas: suyas,
          cerrado: true,
        });
        if (v.estado === 'fallido') return { v, parte: suParte, lecturas: suyas };
        vivo ||= suyas.some((l) => l.sigueVivo);
      }
      return null;
    };
    const entero = lecturasDe(a, suyos, enContra, ahora);
    const { v, parte, lecturas } = alVencer() ?? {
      ...entero,
      v: decidirEstado({
        ...comoEsta,
        asunto: { ...entero.parte, diceSi: a.diceSi, diceNo: a.diceNo },
        lecturas: entero.lecturas,
        cerrado: ahora >= vence,
      }),
    };
    const sinFin = casoAbierto || ticketAbierto || vivo || lecturas.some((l) => l.sigueVivo);
    const comprobables = lecturas.filter(
      (l) => l.prueba.reclamo === 'si' && l.prueba.antes === 'si',
    );
    return {
      cayo: v.cayo,
      fila: {
        ...comun(a),
        estado: v.estado,
        razon: conQuien(v.razon, v.depende),
        evidencia: JSON.stringify(v.evidencia),
        // Solo si se puede comprobar entero: con un tema sin fuente nunca llegaría a confirmarse.
        comprobable: comprobables.length === parte.temas.length ? 1 : 0,
        revisar_hasta: sinFin ? SIN_FECHA_FIN : ultimoPlazo > ahora ? aSql(ultimoPlazo) : null,
      },
    };
  };
  const yaGuardados = new Map(op.guardados.map((f) => [f.id, f]));
  for (const a of mirados) {
    let m: Medido;
    try {
      m = uno(a);
    } catch (e) {
      fallo('un asunto no se pudo medir', e);
      m = nada(a, 'no_se_pudo_medir', SIN_FECHA_FIN);
    }
    medidos.set(a.id, conservarFallido(yaGuardados.get(a.id), m));
  }
  for (const [p, siguientes] of armados)
    try {
      reabrir(guardados.get(p) ?? [], siguientes, medidos);
    } catch (e) {
      fallo('no se pudo mirar si algo volvió', e);
    }

  const sueltos = op.guardados.filter(
    (f) =>
      !sinArmar.has(f.persona_id) &&
      (ms(f.inicio_en) ?? 0) >= (anclas.get(f.persona_id) ?? 0) &&
      !(armados.get(f.persona_id) ?? []).some((a) => a.id === f.id),
  );
  return { armados, medidos, sueltos, mirados: mirados.length, errores };
}

/** Un «Fallido» ya dicho con estas reglas no cambia porque un registro cambie después o no se pueda leer. */
function conservarFallido(g: Fila | undefined, m: Medido): Medido {
  if (g?.estado !== 'fallido' || g.reglas !== VERSION_REGLAS || m.fila.estado === 'fallido')
    return m;
  const { estado, razon, evidencia, comprobable } = g;
  return { ...m, fila: { ...m.fila, estado, razon, evidencia, comprobable } };
}

/**
 * Lo que queda de una persona cuyos asuntos no se pudieron armar: su último asunto tal como estaba o, si no
 * tenía, uno que dice que no se pudo medir. En los dos casos se vuelve a mirar en la vuelta siguiente.
 */
function sinMedir(
  persona: string,
  suyos: readonly Fila[],
  mensajes: readonly Mensaje[],
  desde: number,
  limite: number,
): Fila | null {
  const ultima = suyos.at(-1);
  if (ultima) return { ...ultima, revisar_hasta: SIN_FECHA_FIN };
  const primero = mensajes
    .filter((m) => m.autor === 'persona' && m.r <= limite && (ms(m.creado_en) ?? 0) >= desde)
    .sort((a, b) => (a.creado_en < b.creado_en ? -1 : 1))[0];
  if (!primero) return null;
  const en = aSql(ms(primero.creado_en) ?? 0);
  return {
    id: primero.id,
    persona_id: persona,
    canal: primero.canal,
    tema: 'sin_clasificar',
    temas: 'sin_clasificar',
    estado: 'sin_evidencia',
    razon: 'no_se_pudo_medir' satisfies Razon,
    evidencia: '[]',
    comprobable: 0,
    contesto: 'nadie',
    inicio_en: en,
    fin_en: en,
    respuesta_en: null,
    ultimo_id: primero.id,
    ultimo_en: primero.creado_en,
    revisar_hasta: SIN_FECHA_FIN,
    reglas: VERSION_REGLAS,
  };
}

/**
 * Los registros de todas las cuentas de un golpe. Si falla, se parte en dos hasta dar con la cuenta que no se
 * puede leer. Si no se pudo leer ninguna, no es una cuenta: es la base, y eso sí corta la vuelta.
 */
async function leerPorPartes(db: D1Database, pedidos: readonly Pedido[]) {
  const hechos = new Map<string, Hecho[]>();
  const sinLeer = new Set<string>();
  const leer = async (estos: readonly Pedido[]): Promise<void> => {
    try {
      for (const [cuenta, suyos] of await leerHechos(db, estos)) hechos.set(cuenta, suyos);
    } catch (e) {
      // El lector de solo lectura ya lleva su propia cuenta de lo que no deja pasar.
      if (e instanceof ValorProhibido) throw e;
      const [primero] = estos;
      if (estos.length > 1) {
        const mitad = Math.ceil(estos.length / 2);
        await leer(estos.slice(0, mitad));
        await leer(estos.slice(mitad));
      } else if (primero) sinLeer.add(primero.cuenta.id);
      if (pedidos.length > 1 && sinLeer.size === pedidos.length) throw e;
    }
  };
  if (pedidos.length) await leer(pedidos);
  return { hechos, sinLeer };
}

/**
 * Lo que escribió en otro asunto, dentro de los 14 días, también puede quitar una confirmación: si dice que
 * sigue o nombra lo mismo, «Reabierto»; si no se reconoce, «Sin evidencia suficiente».
 */
function reabrir(
  guardados: readonly Fila[],
  siguientes: readonly Asunto[],
  medidos: Map<string, Medido>,
) {
  const suyos = new Map(guardados.map((f) => [f.id, f]));
  for (const a of siguientes) {
    const m = medidos.get(a.id);
    if (m) suyos.set(a.id, m.fila);
  }
  for (const f of suyos.values()) {
    if (!esEstado(f.estado)) continue;
    const yaDudoso = f.razon === ('escribio_despues' satisfies Razon);
    if (!estaResuelto(f.estado) && !yaDudoso) continue;
    const buenas = leerEvidencia(f.evidencia).filter((e) => e.uso === 'buena');
    const horas = buenas.flatMap((e) => ms(e.en) ?? []);
    // Sin la hora en que quedó bien no se sabe qué vino después.
    if (!horas.length) continue;
    const bien = { temas: buenas.map((e) => e.tema), desde: Math.min(...horas) };
    const dicen = siguientes.map((a) => (a.id === f.id ? null : loQueQuitaDespues(bien, a.dichos)));
    if (dicen.includes('contra'))
      medidos.set(f.id, {
        fila: {
          ...f,
          estado: 'reabierto',
          razon: conQuien('volvio_mismo_tema' satisfies Razon, 'sin_saber'),
        },
        cayo: null,
      });
    else if (!yaDudoso && dicen.includes('no_se_reconoce'))
      medidos.set(f.id, {
        fila: {
          ...f,
          estado: 'sin_evidencia',
          razon: 'escribio_despues' satisfies Razon,
        },
        cayo: 'nadaEnContra',
      });
  }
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
