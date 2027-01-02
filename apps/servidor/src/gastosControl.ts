import { z } from 'zod';
import type { Env } from './env';
import {
  type BaseGasto,
  PROVEEDORES,
  type ProveedorId,
  type TarifasGastos,
  fechaEnZona,
  leerTarifasGastos,
  masDias,
} from './gastos';
import { type Lectura, leerProveedores } from './gastosConectores';

/**
 * C-GASTOS-CONECTADOS (1 ene 2027, Richard: quiere ver casi en tiempo real lo que debe) — todos los
 * países. Junta lo que dijo cada proveedor con lo que anotó el equipo (tarjeta, tope, fecha de cobro)
 * y saca lo que necesita atención. La pantalla y los avisos usan la MISMA lista (`atenciones`): nunca
 * llega un aviso que la pantalla no muestre.
 *
 * Mirar no escribe. El reloj guarda UNA fila de `config` por hora: la última lectura de cada proveedor
 * y lo gastado por día, para saber qué es «lo normal» y cuánto consumió un saldo prepago.
 */
export const CLAVE_LECTURAS = 'gastos_lecturas';
/** Por debajo de esto un saldo prepago avisa, si el equipo no anotó otro mínimo. */
export const SALDO_MINIMO_USD = 5;
const DIAS_GUARDADOS = 62;
const DIAS_PARA_LO_NORMAL = 14;
const NIVELES = [100, 80, 50] as const;

const redondear = (x: number) => Math.round(x * 10_000) / 10_000;
type Dias = Record<string, number>;

const guardada = z.object({
  leidoEn: z.string(),
  lectura: z.looseObject({
    estado: z.enum(['ok', 'esperando', 'falta_permiso', 'error']),
    fuente: z.enum(['oficial', 'contador', 'estimacion']),
    mesUsd: z.number().nullable(),
    saldoUsd: z.number().optional(),
  }),
});
const esquemaGuardado = z.object({
  /** La última lectura con dato de cada proveedor. */
  ultimas: z.record(z.string(), guardada),
  /** Gastado por día («2027-01-05» → USD). */
  dias: z.record(z.string(), z.record(z.string(), z.number())),
});
export type Guardado = {
  ultimas: Partial<Record<ProveedorId, { leidoEn: string; lectura: Lectura }>>;
  dias: Partial<Record<ProveedorId, Dias>>;
};

export async function leerGuardado(db: D1Database): Promise<Guardado> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_LECTURAS)
    .first<{ valor: string }>();
  if (!f) return { ultimas: {}, dias: {} };
  try {
    return esquemaGuardado.parse(JSON.parse(f.valor)) as Guardado;
  } catch (e) {
    console.error('gastos: lecturas guardadas ilegibles, se empieza de nuevo', e);
    return { ultimas: {}, dias: {} };
  }
}

export async function guardarLecturas(db: D1Database, g: Guardado): Promise<void> {
  await db
    .prepare(
      'INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor',
    )
    .bind(CLAVE_LECTURAS, JSON.stringify(g))
    .run();
}

/** ¿Trae algo que mostrar o guardar? */
const conDato = (l: Lectura) => l.mesUsd !== null || l.saldoUsd !== undefined || Boolean(l.porDia);

/**
 * Una estimación nunca tapa lo que dijo el proveedor: si hoy no hay factura que leer, sigue valiendo la
 * última leída, con su hora.
 */
const taparia = (nueva: Lectura, previa: Lectura | undefined) =>
  nueva.fuente === 'estimacion' && previa?.fuente === 'oficial' && previa.mesUsd !== null;

/**
 * Lo gastado entre dos lecturas. De un prepago, lo que bajó el saldo (una recarga no es gasto); de los
 * demás, lo que subió el mes. Nada la primera vez, ni cuando cambia de dónde sale el dato: la
 * diferencia entre una estimación y lo real no es gasto de hoy.
 */
function gastadoEntre(
  id: ProveedorId,
  antes: Lectura,
  ahora: Lectura,
  otroMes: boolean,
): number | null {
  if (antes.saldoUsd !== undefined && ahora.saldoUsd !== undefined)
    return Math.max(0, antes.saldoUsd - ahora.saldoUsd);
  if (antes.fuente !== ahora.fuente || antes.mesUsd === null || ahora.mesUsd === null) return null;
  // Con el mes nuevo (o el periodo de factura de Cloudflare) la cuenta vuelve a empezar.
  const empezoDeNuevo = otroMes || id === 'cloudflare';
  if (ahora.mesUsd < antes.mesUsd) return empezoDeNuevo ? ahora.mesUsd : 0;
  return otroMes && id !== 'cloudflare' ? ahora.mesUsd : ahora.mesUsd - antes.mesUsd;
}

/** Suma las lecturas nuevas a lo guardado. No toca la base. */
export function sumarLecturas(
  g: Guardado,
  lecturas: ReadonlyMap<ProveedorId, { lectura: Lectura; leidoEn: string }>,
  zona: string,
): Guardado {
  const ultimas = new Map(Object.entries(g.ultimas)) as Map<
    ProveedorId,
    { leidoEn: string; lectura: Lectura }
  >;
  const dias = new Map(Object.entries(g.dias)) as Map<ProveedorId, Dias>;
  for (const [id, nueva] of lecturas) {
    if (!conDato(nueva.lectura)) continue;
    const previa = ultimas.get(id);
    // No contestó el saldo: se conserva el último, y la próxima resta cubre todo el tramo.
    if (nueva.lectura.estado !== 'ok' && previa?.lectura.saldoUsd !== undefined) continue;
    if (taparia(nueva.lectura, previa?.lectura)) continue;
    const hoy = fechaEnZona(new Date(nueva.leidoEn), zona);
    const propios = new Map(Object.entries(dias.get(id) ?? {}));
    if (nueva.lectura.porDia) {
      propios.set(hoy, 0);
      for (const [d, n] of Object.entries(nueva.lectura.porDia)) propios.set(d, n);
    } else if (previa && previa.leidoEn < nueva.leidoEn) {
      const diaPrevio = fechaEnZona(new Date(previa.leidoEn), zona);
      const otroMes = diaPrevio.slice(0, 7) !== hoy.slice(0, 7);
      const gasto = gastadoEntre(id, previa.lectura, nueva.lectura, otroMes);
      // El gasto de un mes nuevo empieza el día 1: no se reparte hacia el mes anterior.
      const delMes = otroMes && nueva.lectura.saldoUsd === undefined && id !== 'cloudflare';
      const primero = delMes ? `${hoy.slice(0, 7)}-01` : diaPrevio;
      if (gasto !== null) {
        // Si el reloj estuvo parado, lo gastado se reparte: no es todo de hoy.
        const parado = Date.parse(nueva.leidoEn) - Date.parse(previa.leidoEn) > 6 * 3_600_000;
        const tramo = [hoy];
        for (let d = masDias(hoy, -1); parado && d >= primero && tramo.length < 62;)
          d = masDias((tramo.push(d), d), -1);
        for (const d of tramo)
          propios.set(d, redondear((propios.get(d) ?? 0) + gasto / tramo.length));
      }
    }
    const desde = masDias(hoy, -DIAS_GUARDADOS);
    dias.set(id, Object.fromEntries([...propios].filter(([d]) => d >= desde).sort()));
    // Lo de cada día ya quedó en `dias`.
    const lectura = { ...nueva.lectura };
    delete lectura.porDia;
    ultimas.set(id, { leidoEn: nueva.leidoEn, lectura });
  }
  return { ultimas: Object.fromEntries(ultimas), dias: Object.fromEntries(dias) };
}

const finDeMes = (anio: number, mes: number) => new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();

/** El próximo cobro desde `hoy`, contando por mes o por año desde la fecha anotada. */
export function proximoCobro(
  ancla: string,
  cada: 'mes' | 'anio' | 'unico',
  hoy: string,
): string | null {
  if (ancla >= hoy) return ancla;
  if (cada === 'unico') return null;
  const [a, m, d] = ancla.split('-').map(Number) as [number, number, number];
  const paso = cada === 'mes' ? 1 : 12;
  for (let i = paso; i <= 1_200; i += paso) {
    const total = a * 12 + (m - 1) + i;
    const anio = Math.floor(total / 12);
    const mes = total % 12;
    // Un cobro del día 31 cae el último día de los meses cortos y vuelve al 31 en los largos.
    const dia = Math.min(d, finDeMes(anio, mes));
    const f = `${anio}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
    if (f >= hoy) return f;
  }
  return null;
}

type Pago = { estado: 'pagado' | 'pendiente' | 'rechazado'; fecha: string; usd: number };
export type FilaGasto = {
  id: string;
  /** Solo los fijos: el nombre que escribió el equipo. */
  nombre?: string;
  tipo: 'proveedor' | 'fijo';
  /** Cómo llega el dato; «anotado» = gasto fijo escrito a mano. */
  estado: Lectura['estado'] | 'anotado';
  fuente: Lectura['fuente'] | 'anotado';
  mesUsd: number | null;
  /** Prepago sin dato del mes: desde qué día se está midiendo. */
  medidoDesde?: string;
  hoyUsd: number | null;
  /** Lo que gasta un día normal (las últimas dos semanas); `null` si hay pocos días. */
  normalUsd: number | null;
  saldoUsd?: number;
  saldoMinimoUsd?: number;
  debeUsd?: number;
  proximo?: { fecha: string; usd: number | null };
  tarjeta?: string;
  topeUsd?: number;
  ultimoPago?: Pago;
  pagoRechazado: boolean;
  leidoEn?: string;
  /** El proveedor no contestó ahora: se muestra lo último que se leyó, con su hora. */
  guardado?: boolean;
  motivo?: string;
  mapas?: Lectura['mapas'];
  /** El gasto del mes solo cubre estos días. */
  parcial?: Lectura['parcial'];
  cuentasSinDato?: number;
};

export type Atencion = {
  tipo: 'rechazado' | 'tope' | 'saldo' | 'doble' | 'cobro';
  id: string;
  nombre?: string;
  nivel?: number;
  usd: number | null;
  /** El tope, el mínimo de saldo o lo normal por día, según el tipo. */
  contraUsd?: number;
  fecha?: string;
  tarjeta?: string;
};

export type Control = {
  mes: string;
  totalUsd: number;
  /** Cuánto de ese total es estimación. */
  estimadoUsd: number;
  /**
   * Los que no dieron su dato: la pantalla los nombra. NO están en el total, salvo la parte que se
   * pudo estimar (`estimadoUsd`), que no es su factura.
   */
  sinDato: string[];
  /** Pagos de una sola vez de este mes: van aparte, no en el total. */
  unaVez: { nombre: string; usd: number | null }[];
  filas: FilaGasto[];
  atencion: Atencion[];
};

const suma = (x: number[]) => redondear(x.reduce((s, n) => s + n, 0));

function filaProveedor(
  id: ProveedorId,
  viva: { lectura: Lectura; leidoEn: string } | undefined,
  g: Guardado,
  t: TarifasGastos,
  hoy: string,
): FilaGasto {
  const mes = hoy.slice(0, 7);
  const anotado = new Map(Object.entries(t.proveedores)).get(id) ?? {};
  const previa = new Map(Object.entries(g.ultimas)).get(id);
  const esSms = id === 'smsmasivo' || id === 'twilio';
  const esDelMes = (x: { leidoEn: string } | undefined) =>
    Boolean(x) && fechaEnZona(new Date(x!.leidoEn), t.zonaHoraria).startsWith(mes);
  const sirve =
    viva && conDato(viva.lectura) && !(esDelMes(previa) && taparia(viva.lectura, previa?.lectura));
  const usarPrevia = Boolean(previa && (esSms || conDato(previa.lectura)) && !sirve);
  const de = usarPrevia ? previa : viva;
  const l: Lectura = de?.lectura ?? { estado: 'error', fuente: 'oficial', mesUsd: null };
  const dias = new Map(Object.entries(new Map(Object.entries(g.dias)).get(id) ?? {}));
  for (const [d, n] of Object.entries(viva?.lectura.porDia ?? {})) dias.set(d, n);
  const delMes = [...dias].filter(([d]) => d.startsWith(mes)).sort();
  const sumado = delMes.length ? suma(delMes.map(([, n]) => n)) : null;
  // Una lectura del mes pasado no es el gasto de este.
  const dicho = esDelMes(de) ? l.mesUsd : null;
  const mesUsd = esSms
    ? (sumado ?? (viva?.lectura.porDia ? 0 : null))
    : l.saldoUsd !== undefined && sumado !== null
      ? Math.max(dicho ?? 0, sumado)
      : dicho;
  const anteriores = [...dias]
    .filter(([d]) => d < hoy && d >= masDias(hoy, -DIAS_PARA_LO_NORMAL))
    .map(([, n]) => n);
  const fechaAnotada = anotado.proximoCobro && proximoCobro(anotado.proximoCobro, 'mes', hoy);
  return {
    id,
    tipo: 'proveedor',
    estado: viva?.lectura.estado ?? l.estado,
    fuente: l.fuente,
    mesUsd,
    ...(l.mesUsd === null && !esSms && delMes[0] ? { medidoDesde: delMes[0][0] } : {}),
    hoyUsd: dias.get(hoy) ?? null,
    normalUsd: anteriores.length >= 5 ? suma(anteriores) / anteriores.length : null,
    ...(l.saldoUsd === undefined
      ? {}
      : { saldoUsd: l.saldoUsd, saldoMinimoUsd: anotado.saldoMinimoUsd ?? SALDO_MINIMO_USD }),
    ...(l.debeUsd === undefined ? {} : { debeUsd: l.debeUsd }),
    ...(l.proximo && l.proximo.fecha >= hoy
      ? { proximo: l.proximo }
      : fechaAnotada
        ? { proximo: { fecha: fechaAnotada, usd: l.debeUsd ?? mesUsd } }
        : {}),
    ...(anotado.tarjeta ? { tarjeta: anotado.tarjeta } : {}),
    ...(anotado.topeUsd ? { topeUsd: anotado.topeUsd } : {}),
    ...(anotado.ultimoPago ? { ultimoPago: anotado.ultimoPago } : {}),
    pagoRechazado: Boolean(l.pagoRechazado) || anotado.ultimoPago?.estado === 'rechazado',
    ...(de ? { leidoEn: de.leidoEn } : {}),
    ...(usarPrevia ? { guardado: true } : {}),
    ...(viva?.lectura.motivo ? { motivo: viva.lectura.motivo } : {}),
    ...(l.mapas ? { mapas: l.mapas } : {}),
    ...(l.cuentasSinDato ? { cuentasSinDato: l.cuentasSinDato } : {}),
    ...(l.parcial && mesUsd !== null ? { parcial: l.parcial } : {}),
  };
}

function filaFija(f: TarifasGastos['fijos'][number], hoy: string): FilaGasto {
  const fecha = f.proximoCobro ? proximoCobro(f.proximoCobro, f.cada, hoy) : null;
  return {
    id: f.id,
    nombre: f.nombre,
    tipo: 'fijo',
    estado: 'anotado',
    fuente: 'anotado',
    // Lo anual pesa un doceavo cada mes.
    mesUsd: f.usd !== null && f.cada === 'anio' ? redondear(f.usd / 12) : f.usd,
    hoyUsd: null,
    normalUsd: null,
    ...(fecha ? { proximo: { fecha, usd: f.usd } } : {}),
    ...(f.tarjeta ? { tarjeta: f.tarjeta } : {}),
    ...(f.topeUsd ? { topeUsd: f.topeUsd } : {}),
    ...(f.ultimoPago ? { ultimoPago: f.ultimoPago } : {}),
    pagoRechazado: f.ultimoPago?.estado === 'rechazado',
  };
}

/** Lo que necesita atención, lo más urgente primero. */
export function atenciones(filas: readonly FilaGasto[], hoy: string): Atencion[] {
  const lista: Atencion[] = [];
  for (const f of filas) {
    const quien = {
      id: f.id,
      ...(f.nombre ? { nombre: f.nombre } : {}),
      ...(f.tarjeta ? { tarjeta: f.tarjeta } : {}),
    };
    if (f.pagoRechazado)
      lista.push({
        ...quien,
        tipo: 'rechazado',
        usd: f.ultimoPago?.estado === 'rechazado' ? f.ultimoPago.usd : (f.debeUsd ?? null),
      });
    const parte = f.topeUsd && f.mesUsd !== null ? (f.mesUsd / f.topeUsd) * 100 : 0;
    // Un gasto fijo que vale justo su tope está en lo previsto: solo avisa si lo pasa.
    const nivel =
      f.tipo === 'fijo' ? (parte > 100 ? 100 : undefined) : NIVELES.find((n) => parte >= n);
    if (nivel) lista.push({ ...quien, tipo: 'tope', nivel, usd: f.mesUsd, contraUsd: f.topeUsd! });
    if (f.saldoUsd !== undefined && f.saldoUsd <= (f.saldoMinimoUsd ?? SALDO_MINIMO_USD))
      lista.push({
        ...quien,
        tipo: 'saldo',
        usd: f.saldoUsd,
        contraUsd: f.saldoMinimoUsd ?? SALDO_MINIMO_USD,
      });
    if (f.hoyUsd !== null && f.normalUsd !== null && f.hoyUsd >= 1 && f.hoyUsd >= 2 * f.normalUsd)
      lista.push({
        ...quien,
        tipo: 'doble',
        usd: f.hoyUsd,
        contraUsd: redondear(f.normalUsd),
        fecha: hoy,
      });
    if (f.proximo && f.proximo.fecha <= masDias(hoy, 3))
      lista.push({ ...quien, tipo: 'cobro', usd: f.proximo.usd, fecha: f.proximo.fecha });
  }
  const orden = ['rechazado', 'tope', 'saldo', 'doble', 'cobro'];
  const peso = (a: Atencion) => orden.indexOf(a.tipo) * 1_000 - (a.nivel ?? 0);
  return lista.sort((a, b) => peso(a) - peso(b));
}

/**
 * Un plan que ya estaba anotado a mano y ahora tiene conector no se cuenta dos veces. Con dato del
 * proveedor manda el conector, con la tarjeta y el tope de la nota; sin dato, queda la nota.
 */
/** La nota se reconoce porque su nombre empieza igual que el proveedor. */
const PLANES: readonly ProveedorId[] = ['expo', 'elevenlabs'];
function sinRepetir(proveedores: FilaGasto[], fijas: FilaGasto[]): FilaGasto[] {
  let [p, f] = [proveedores, fijas];
  for (const id of PLANES) {
    const nota = f.find((x) => x.nombre?.trim().toLowerCase().startsWith(id));
    const plan = p.find((x) => x.id === id);
    if (!nota || !plan) continue;
    if (plan.mesUsd === null) {
      p = p.filter((x) => x !== plan);
      continue;
    }
    f = f.filter((x) => x !== nota);
    const { tarjeta, topeUsd, ultimoPago, proximo } = nota;
    p = p.map((x) =>
      x === plan
        ? {
            ...(tarjeta ? { tarjeta } : {}),
            ...(topeUsd ? { topeUsd } : {}),
            ...(ultimoPago ? { ultimoPago } : {}),
            ...(proximo ? { proximo } : {}),
            ...x,
          }
        : x,
    );
  }
  return [...p, ...f];
}

/** Arma la pantalla entera con lo leído y lo guardado. No consulta nada. */
export function armarControl(
  lecturas: ReadonlyMap<ProveedorId, { lectura: Lectura; leidoEn: string }>,
  g: Guardado,
  t: TarifasGastos,
  ahora: Date,
): Control {
  const hoy = fechaEnZona(ahora, t.zonaHoraria);
  const unaVez = t.fijos.filter((f) => f.cada === 'unico');
  const filas = sinRepetir(
    PROVEEDORES.map((id) => filaProveedor(id, lecturas.get(id), g, t, hoy)),
    t.fijos.filter((f) => f.cada !== 'unico').map((f) => filaFija(f, hoy)),
  ).sort((a, b) => (b.mesUsd ?? -1) - (a.mesUsd ?? -1));
  return {
    mes: hoy.slice(0, 7),
    totalUsd: suma(filas.map((f) => f.mesUsd ?? 0)),
    estimadoUsd: suma(filas.filter((f) => f.fuente === 'estimacion').map((f) => f.mesUsd ?? 0)),
    sinDato: filas.filter((f) => f.mesUsd === null || f.fuente === 'estimacion').map((f) => f.id),
    unaVez: unaVez
      .filter((f) => f.proximoCobro?.startsWith(hoy.slice(0, 7)))
      .map(({ nombre, usd }) => ({ nombre, usd })),
    filas,
    // Lo de una sola vez también avisa antes de cobrarse.
    atencion: atenciones([...filas, ...unaVez.map((f) => filaFija(f, hoy))], hoy),
  };
}

/** C-GASTOS-TODOS-LOS-ESTADOS: la central y cada estado encendido, sumados aquí una sola vez. */
export async function basesDeGastos(env: Env, db: D1Database): Promise<BaseGasto[]> {
  if (env.CELDA) return [{ celda: null, db }];
  const { baseDeCelda, listaEncendidas } = await import('./celdas');
  return [
    { celda: null, db },
    ...listaEncendidas(env).map((celda) => ({ celda, db: baseDeCelda(env, celda) })),
  ];
}

/** Para la pantalla: lee y arma. Solo lee. */
export async function controlDeGastos(
  env: Env,
  db: D1Database,
  bases: readonly BaseGasto[],
  t: TarifasGastos,
  ahora = new Date(),
): Promise<Control> {
  const [lecturas, g] = await Promise.all([
    leerProveedores(env, bases, t, { ahora }),
    leerGuardado(db),
  ]);
  return armarControl(lecturas, sumarLecturas(g, lecturas, t.zonaHoraria), t, ahora);
}

/** Para el reloj: lee, guarda la fila y devuelve lo armado. */
export async function leerYGuardar(env: Env, db: D1Database, ahora = new Date()): Promise<Control> {
  const [t, g, bases] = await Promise.all([
    leerTarifasGastos(db),
    leerGuardado(db),
    basesDeGastos(env, db),
  ]);
  const hoy = fechaEnZona(ahora, t.zonaHoraria);
  // Los días de SMS ya guardados no se vuelven a contar: solo desde ayer (o el mes, la primera vez).
  const conMes = Boolean(g.dias.smsmasivo && g.dias.twilio);
  const ultima = g.ultimas.smsmasivo?.leidoEn;
  const alDia = conMes && ultima && ahora.getTime() - Date.parse(ultima) < 20 * 3_600_000;
  const lecturas = await leerProveedores(env, bases, t, {
    ahora,
    ...(alDia ? { smsDesde: masDias(hoy, -1) } : {}),
  });
  const nuevo = sumarLecturas(g, lecturas, t.zonaHoraria);
  await guardarLecturas(db, nuevo);
  return armarControl(lecturas, nuevo, t, ahora);
}
