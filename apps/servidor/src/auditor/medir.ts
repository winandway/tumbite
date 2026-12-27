import { armarAsuntos, type Asunto, type Mensaje, type Parte } from './asuntos';
import { conQuien, dequienDepende, loQueEspera, type Quien } from './depende';
import { COLUMNAS, type Fila } from './escrituras';
import { cumpleSalvoLoEscrito, decidirEstado, loQueQuitaDespues } from './estados';
import { type Hecho, leerTema, quienesEsperan } from './expediente';
import { FUENTES, HORAS_MAXIMAS } from './fuentes';
import { leerCuentas, leerFrenadas, leerHechos, type Pedido } from './hechos';
import { estaResuelto } from './numeros';
import type { Condicion } from './puerta';
import {
  aSql,
  type Evidencia,
  esEstado,
  HORA,
  HORAS_AVISO,
  HORAS_ENTRE_ASUNTOS,
  ms,
  type Razon,
  SIN_FECHA_FIN,
  VERSION_REGLAS,
} from './reglas';
import { esReclamo, loQueDice } from './temas';

/**
 * C-CAMILA-AUDITOR: medir a unas personas. Aquí se lee y se decide, y no se escribe nada: la vuelta de
 * cada hora guarda lo que sale, y el guion en seco solo lo cuenta. Son las mismas funciones.
 */
type Persona = { id: string; usuario_id: string | null; correo: string | null };
type Abierto = { de: string; creado_en: string };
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

/**
 * Con qué se decide: el asunto como estaba al quedar bien, si en algún momento quedó, o entero. Lo que la
 * persona escribió después no cambia lo que constaba: lo mira la condición «nada en contra».
 */
function lecturasDe(
  a: Asunto,
  hechos: readonly Hecho[],
  enContra: boolean,
  ahora: number,
): { parte: Parte; lecturas: ReturnType<typeof leerTema>[] } {
  const leer = (parte: Parte) =>
    parte.temas
      .filter((t) => FUENTES.has(t))
      .map((tema) => leerTema(tema, parte, a.dichos, hechos, enContra, ahora));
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
  const armados = new Map(
    fichas.results.map(({ id: p }) => {
      const suyos = guardados.get(p) ?? [];
      return [
        p,
        armarAsuntos(mensajesDe.get(p) ?? [], {
          desde: anclas.get(p) ?? 0,
          // Al releer, lo que ya se había leído sigue leído.
          limite: Math.max(limite, ...suyos.map((f) => lugar.get(f.ultimo_id) ?? 0)),
          primeros: new Set(suyos.map((f) => f.id)),
        }).filter((a) => a.ultimo),
      ] as const;
    }),
  );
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
  // Lo que espera a otros se mira en todas las fuentes, aunque la persona hable de otra cosa.
  const reclama = (a: Asunto) =>
    a.dichos.some((d) => esReclamo(d.texto) || loQueDice(d.texto, []) === 'contra');
  const pedidos = new Map<string, Pedido>();
  for (const a of mirados) {
    const cuenta = cuentaDe(a);
    if (!cuenta || !(conFuente(a).length || reclama(a))) continue;
    const desde = a.inicio - HORAS_MAXIMAS * HORA;
    const hasta = (a.respuesta ?? a.fin) + HORAS_MAXIMAS * HORA;
    const p = pedidos.get(cuenta.id);
    if (p) {
      p.desde = Math.min(p.desde, desde);
      p.hasta = Math.max(p.hasta, hasta);
    } else pedidos.set(cuenta.id, { cuenta, temas: new Set(FUENTES.keys()), desde, hasta });
  }
  const hechos = await leerHechos(db, [...pedidos.values()]);

  const medidos = new Map<string, Medido>();
  /** Qué espera a otros en cada asunto mirado. */
  const esperas = new Map<string, Quien | null>();
  for (const a of mirados) {
    const suya = ficha.get(a.personaId);
    const cuenta = cuentaDe(a);
    const susCasos = casosDe.get(a.personaId) ?? [];
    const susTickets = llavesDe(suya).flatMap((llave) => ticketsDe.get(llave) ?? []);
    const frenada = frenadas.has(cuenta?.id ?? '');
    const enContra = susCasos.length > 0 || susTickets.length > 0 || frenada;
    const suyos = hechos.get(cuenta?.id ?? '') ?? [];
    const { parte, lecturas } = lecturasDe(a, suyos, enContra, ahora);
    const espera = loQueEspera({
      conCuenta: Boolean(cuenta),
      conElEquipo: susCasos.length > 0 || susTickets.length > 0,
      frenada,
      esperan: quienesEsperan(suyos, ahora),
    });
    esperas.set(a.id, espera);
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
    const v = decidirEstado({
      asunto: { ...parte, diceSi: a.diceSi, diceNo: a.diceNo },
      lecturas,
      conCuenta: Boolean(cuenta),
      casoAbierto,
      ticketAbierto,
      espera,
      contestaron: a,
    });
    const horas = Math.max(0, ...conFuente(a).map((t) => FUENTES.get(t)?.horas ?? 0));
    const vence = Math.max(
      a.fin + margen,
      a.respuesta === null ? 0 : a.respuesta + horas * HORA,
      ...lecturas.map((l) => l.mirarHasta ?? 0),
    );
    const comprobables = lecturas.filter(
      (l) => l.prueba.reclamo === 'si' && l.prueba.antes === 'si',
    );
    medidos.set(a.id, {
      cayo: v.cayo,
      fila: {
        id: a.id,
        persona_id: a.personaId,
        canal: a.canal,
        tema: a.temas[0] ?? 'sin_clasificar',
        temas: a.temas.join(','),
        estado: v.estado,
        razon: conQuien(v.razon, v.depende),
        evidencia: JSON.stringify(v.evidencia),
        // Solo si se puede comprobar entero: con un tema sin fuente nunca llegaría a confirmarse.
        comprobable: comprobables.length === parte.temas.length ? 1 : 0,
        contesto: contesto(a),
        inicio_en: aSql(a.inicio),
        fin_en: aSql(a.fin),
        respuesta_en: a.respuesta === null ? null : aSql(a.respuesta),
        ultimo_id: a.ultimo?.id ?? a.id,
        ultimo_en: a.ultimo?.en ?? aSql(a.inicio),
        revisar_hasta:
          casoAbierto || ticketAbierto ? SIN_FECHA_FIN : vence > ahora ? aSql(vence) : null,
        reglas: VERSION_REGLAS,
      },
    });
  }
  reabrir(guardados, armados, medidos, esperas);

  const sueltos = op.guardados.filter(
    (f) =>
      (ms(f.inicio_en) ?? 0) >= (anclas.get(f.persona_id) ?? 0) &&
      !(armados.get(f.persona_id) ?? []).some((a) => a.id === f.id),
  );
  return { armados, medidos, sueltos, mirados: mirados.length };
}

/**
 * Lo que escribió en otro asunto, dentro de los 14 días, también puede quitar una confirmación: si dice que
 * sigue o nombra lo mismo, «Reabierto»; si no se reconoce, «Sin evidencia suficiente».
 */
function reabrir(
  guardados: ReadonlyMap<string, Fila[]>,
  armados: ReadonlyMap<string, readonly Asunto[]>,
  medidos: Map<string, Medido>,
  esperas: ReadonlyMap<string, Quien | null>,
) {
  for (const [p, siguientes] of armados) {
    const suyos = new Map((guardados.get(p) ?? []).map((f) => [f.id, f]));
    for (const a of siguientes) {
      const m = medidos.get(a.id);
      if (m) suyos.set(a.id, m.fila);
    }
    for (const f of suyos.values()) {
      if (!esEstado(f.estado)) continue;
      const yaDudoso = f.razon === ('escribio_despues' satisfies Razon);
      if (!estaResuelto(f.estado) && !yaDudoso) continue;
      const buenas = (JSON.parse(f.evidencia) as Evidencia[]).filter((e) => e.uso === 'buena');
      const temas = buenas.map((e) => e.tema);
      const desde = Math.min(...buenas.map((e) => ms(e.en) ?? Infinity));
      const quita = siguientes.map((a) => ({
        a,
        dice: a.id === f.id ? null : loQueQuitaDespues({ temas, desde }, a.dichos),
      }));
      const contra = quita.find((x) => x.dice === 'contra');
      if (contra) {
        const razon: Razon = 'volvio_mismo_tema';
        const depende = dequienDepende(razon, {
          // Si no se miró en esta vuelta, no se sabe qué espera.
          espera: esperas.has(contra.a.id) ? (esperas.get(contra.a.id) ?? null) : 'sin_saber',
          asunto: { camila: f.contesto === 'camila', equipo: f.contesto !== 'camila' },
        });
        medidos.set(f.id, {
          fila: { ...f, estado: 'reabierto', razon: conQuien(razon, depende) },
          cayo: null,
        });
      } else if (!yaDudoso && quita.some((x) => x.dice === 'no_se_reconoce'))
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
