import {
  type AcuerdoDeCamion,
  type CamionPublico,
  type CargaPerdida,
  type Idioma,
  type MensajeDeCamion,
  type MomentoPago,
  PASOS_CAMION,
  type PasoCamion,
  type PermisoDeCamion,
  type PrecioReferencia,
  TEXTO_PASO_CAMION,
  capacidadKgDeCamion,
  pesoConUnidad,
  conHora,
  diasParaElViaje,
  esDia,
  formatearMonto,
  montoATexto,
  pagoQueToca,
  partesDePago,
  pasoSiguienteDeCamion,
  type Mudanza,
} from '@tumbite/compartido';
import type { LlamadaAppDelViaje } from '@tumbite/movil/src/llamadaApp';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026) — Venezuela. Lo que Driver decide sin red ni pantalla: qué
 * botón toca en cada paso, cómo se lee el día, si falta saldo para la comisión, a dónde lleva un aviso
 * y si la entrada «Camiones» se ve.
 */
export type Reparto = {
  precio: number;
  comision: number;
  ganancia: number;
  /** La ciudad no tiene su comisión puesta: esa ganancia todavía no es la final. */
  comisionPorConfirmar?: boolean;
};

export type CargaParaMi = Mudanza & {
  id: string;
  queLleva: string;
  /** Lo que pesa, si el cliente lo dijo. */
  pesoKg?: number | null;
  /** Antes del acuerdo, solo el sector y la ciudad (C-CAMIONES-SOLO-SECTOR). */
  recoger: string;
  entregar: string;
  /** Kilómetros en línea recta entre los puntos reales; vacío = no se sabe. */
  km?: number | null;
  dia: string;
  ciudad: string;
  /** Los nombres de las dos ciudades; vacío = no se sabe. */
  ciudadRecoger?: string;
  ciudadEntregar?: string;
  /** Solo el nombre de pila. */
  cliente: string;
  paraMi: boolean;
  moneda: string;
  /** C-CAMIONES-REFERENCIA: una guía por la ruta; vacío = no se dice nada. */
  referencia?: PrecioReferencia | null;
  creadaEn: string;
  /** Hasta cuándo vale su precio, y en qué hora se cuenta. */
  venceEn?: string;
  zonaHoraria?: string;
  sinLeer: number;
  /** Para cuál de sus camiones es. */
  camion?: { id: string; nombre: string } | null;
  miRespuesta: Reparto | null;
};
export type RespuestaCargas = {
  abierto: boolean;
  camion: CamionPublico | null;
  cargas: CargaParaMi[];
  /** Las que se le avisaron y ya no están abiertas: tres como mucho, de los últimos siete días. */
  perdidas?: CargaPerdida[];
};

export type FichaDeCamion = {
  vehiculoId: string;
  estado: string;
  carroceria: string;
  nombre: string;
  vehiculo: string;
  placa: string;
  capacidadKg: number;
  volumenM3: number;
  capacidad: string;
  nota: string;
  visible: boolean;
  /** C-CAMIONES-GALERIA: hasta diez, en orden; la primera es la portada. */
  fotos: { id: string; url: string; estado?: PermisoDeCamion['estado']; motivo?: string }[];
  /** C-CAMIONES-ROTC: el ROTC y los otros permisos, opcionales. */
  permisos?: PermisoDeCamion[];
};
export type RespuestaFicha = {
  zona: { id: string; nombre: string } | null;
  abierto: boolean;
  /** Tiene un flete contratado sin terminar, aunque el equipo haya cerrado la ciudad después. */
  fletesVivos?: boolean;
  /** El correo de una carga nueva solo sale a un correo confirmado. */
  correoConfirmado?: boolean;
  /** El ROTC solo existe en Venezuela. */
  conRotc?: boolean;
  camiones: FichaDeCamion[];
};

export type AcuerdoMio = AcuerdoDeCamion &
  Reparto & {
    pesoKg?: number | null;
    comisionEstado: 'sin_cobro' | 'apartada' | 'cobrada';
    cambio: { precio: number | null; nota: string } | null;
    calificado?: boolean;
    llamada?: LlamadaAppDelViaje;
  };

export type RespuestaChat = {
  carga: Mudanza & {
    id: string;
    queLleva: string;
    pesoKg?: number | null;
    recoger: string;
    entregar: string;
    km?: number | null;
    dia: string;
    estado: string;
  };
  cliente: string;
  /** Bloqueó al cliente de este hilo: ya no puede mandarle un acuerdo. */
  bloqueaste?: boolean;
  mensajes: MensajeDeCamion[];
  acuerdo: AcuerdoMio | null;
};

export const LARGO_NOTA = 160;
export const CAPACIDAD_MAXIMA_KG = 60_000;

const en = (idioma: Idioma) => idioma === 'en';

// ---------------------------------------------------------------- los pasos del flete

type DatosDePago = Pick<
  AcuerdoDeCamion,
  'precio' | 'moneda' | 'cuandoPaga' | 'pagoCarga' | 'pagoAvisado'
>;

/** C-CAMIONES-CUANDO-PAGA: «Recibí los $90.00 de Ana», desde que recogió y hasta que lo confirma. */
export function botonDelPagoAlCargar(
  a: Pick<AcuerdoDeCamion, 'estado' | 'paso' | 'cliente'> & Partial<DatosDePago>,
  idioma: Idioma,
): { texto: string; ruta: string } | null {
  const { precio, moneda, cuandoPaga, pagoCarga, pagoAvisado } = a;
  if (precio === undefined || !moneda || !cuandoPaga || !pagoCarga) return null;
  const toca = pagoQueToca(
    {
      estado: a.estado,
      paso: a.paso,
      precio,
      cuandoPaga,
      pagoCarga,
      pagoAvisado: Boolean(pagoAvisado),
    },
    'conductor',
  );
  if (toca?.parte !== 'carga') return null;
  const monto = formatearMonto(toca.monto, moneda, idioma);
  return {
    ruta: 'pago-carga-recibido',
    texto: en(idioma) ? `I got ${a.cliente}’s ${monto}` : `Recibí ${monto} de ${a.cliente}`,
  };
}

/** El botón del paso siguiente: a quién afecta y qué ruta llama. `null` si ya no queda ninguno. */
export function botonDelPaso(
  a: Pick<AcuerdoDeCamion, 'estado' | 'paso' | 'cliente'> & Partial<DatosDePago>,
  idioma: Idioma,
): { texto: string; ruta: string; paso: PasoCamion } | null {
  if (a.estado !== 'aceptado' || !a.paso) return null;
  const sigue = pasoSiguienteDeCamion(a.paso);
  const x = a.cliente;
  switch (sigue) {
    case 'recogida':
      return {
        paso: sigue,
        ruta: 'recogida',
        texto: en(idioma) ? 'I picked up the load' : 'Ya recogí la carga',
      };
    case 'en_viaje':
      return {
        paso: sigue,
        ruta: 'en-viaje',
        texto: en(idioma) ? 'I’m on my way' : 'Salí de viaje',
      };
    case 'entregado':
      return {
        paso: sigue,
        ruta: 'entregado',
        texto: en(idioma) ? 'I delivered the load' : 'Entregué la carga',
      };
    case 'pagado': {
      // Con el pago al cargar sin confirmar, primero ese: son dos pagos y dos confirmaciones.
      const carga = botonDelPagoAlCargar(a, idioma);
      if (carga) return { ...carga, paso: sigue };
      // Pagó la mitad al cargar: aquí va la otra mitad, con su monto, para no confirmarla sin querer.
      if (a.cuandoPaga === 'mitad' && a.precio !== undefined && a.moneda) {
        const monto = formatearMonto(partesDePago('mitad', a.precio).entrega, a.moneda, idioma);
        return {
          paso: sigue,
          ruta: 'pago-recibido',
          texto: en(idioma) ? `I got ${x}’s ${monto}` : `Recibí ${monto} de ${x}`,
        };
      }
      return {
        paso: sigue,
        ruta: 'pago-recibido',
        texto: en(idioma) ? `I got ${x}’s payment` : `Recibí el pago de ${x}`,
      };
    }
    default:
      return null;
  }
}

const NOMBRE_PASO = new Map(Object.entries(TEXTO_PASO_CAMION));

/** La franja: los cinco nombres, cuáles ya pasaron y cuál es el actual. */
export function franja(paso: PasoCamion | null, idioma: Idioma) {
  const actual = paso ? PASOS_CAMION.indexOf(paso) : -1;
  return PASOS_CAMION.map((p, i) => ({
    paso: p,
    nombre: NOMBRE_PASO.get(p)?.[en(idioma) ? 'en' : 'es'] ?? '',
    hecho: i <= actual,
    actual: i === actual,
  }));
}

/** Solo se cancela antes de recoger la carga. */
export const seCancela = (a: Pick<AcuerdoDeCamion, 'estado' | 'paso'>) =>
  a.estado === 'propuesto' ||
  a.estado === 'cambio_pedido' ||
  (a.estado === 'aceptado' && (a.paso === null || a.paso === 'contratado'));

// ---------------------------------------------------------------- los días

/** El día de hoy en el teléfono, `AAAA-MM-DD`. */
export function hoyLocal(ahora = new Date()): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}`;
}

/** El día de hoy donde se recoge la carga: es el que manda, aunque el teléfono tenga otra hora. */
export function hoyEnCiudad(zonaHoraria: string | undefined, ahora = new Date()): string {
  if (!zonaHoraria) return hoyLocal(ahora);
  try {
    const m = new Intl.DateTimeFormat('en-US', {
      timeZone: zonaHoraria,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .format(ahora)
      .match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    return m ? `${m[3]}-${m[1]}-${m[2]}` : hoyLocal(ahora);
  } catch {
    // El teléfono no conoce esa zona.
    return hoyLocal(ahora);
  }
}

const DIAS = {
  es: ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
} as const;
const MESES = {
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
} as const;

/** «lun 28 dic» · «Mon, Dec 28». */
export function diaCorto(dia: string, idioma: Idioma): string {
  if (!esDia(dia)) return dia;
  const d = new Date(`${dia}T00:00:00Z`);
  const semana = (en(idioma) ? DIAS.en : DIAS.es).at(d.getUTCDay());
  const mes = (en(idioma) ? MESES.en : MESES.es).at(d.getUTCMonth());
  return en(idioma) ? `${semana}, ${mes} ${d.getUTCDate()}` : `${semana} ${d.getUTCDate()} ${mes}`;
}

/** «lunes 28 de diciembre» · «Monday, December 28». */
export function diaLargo(dia: string, idioma: Idioma, hora?: string | null): string {
  if (!esDia(dia)) return dia;
  const texto = new Intl.DateTimeFormat(en(idioma) ? 'en-US' : 'es-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${dia}T00:00:00Z`));
  return conHora(en(idioma) ? texto : texto.replace(', ', ' '), hora, en(idioma) ? 'en' : 'es');
}

/** El día al empezar un renglón: «Lunes 28 de diciembre». */
export function diaTitulo(dia: string, idioma: Idioma, hora?: string | null): string {
  const d = diaLargo(dia, idioma, hora);
  return d.charAt(0).toUpperCase() + d.slice(1);
}

/** «Una sala» → «una sala» en medio de una frase; «TV» se queda como está. */
export const enMinuscula = (x: string) =>
  /^\p{Lu}(?!\p{Lu})/u.test(x) ? x.charAt(0).toLowerCase() + x.slice(1) : x;

/** «Unos 5.000 kg» / «About 11,023 lb»; vacío si el cliente no dijo el peso. */
export function pesoEscrito(pesoKg: number | null | undefined, idioma: Idioma): string {
  if (!pesoKg || pesoKg <= 0) return '';
  return `${en(idioma) ? 'About' : 'Unos'} ${pesoConUnidad(pesoKg, en(idioma) ? 'en' : 'es')}`;
}

/** Lo que lleva y, si el cliente lo dijo, cuánto pesa: «Una sala · Unos 5.000 kg». */
export const cargaConPeso = (c: { queLleva: string; pesoKg?: number | null }, idioma: Idioma) =>
  [c.queLleva, pesoEscrito(c.pesoKg, idioma)].filter(Boolean).join(' · ');

/**
 * De dónde a dónde, para un título: la ciudad de cada punta si se sabe. Dentro de una misma ciudad
 * van los sectores («Caracas a Caracas» no dice nada).
 */
export function puntasDeRuta(
  c: Pick<CargaParaMi, 'recoger' | 'entregar' | 'ciudadRecoger' | 'ciudadEntregar'>,
): [recoger: string, entregar: string] {
  if (c.ciudadRecoger && c.ciudadRecoger === c.ciudadEntregar) return [c.recoger, c.entregar];
  return [c.ciudadRecoger || c.recoger, c.ciudadEntregar || c.entregar];
}

/** Lo que falta para poner precio debajo de ese título: los sectores, si no están en él, y la distancia. */
export function detalleDeRuta(
  c: Pick<CargaParaMi, 'recoger' | 'entregar' | 'ciudadRecoger' | 'ciudadEntregar' | 'km'>,
  t: { deA: (a: string, b: string) => string; kilometros: (km: number) => string },
): string {
  const [recoger, entregar] = puntasDeRuta(c);
  const sectores = recoger !== c.recoger || entregar !== c.entregar;
  return [sectores ? t.deA(c.recoger, c.entregar) : '', c.km ? t.kilometros(c.km) : '']
    .filter(Boolean)
    .join(' · ');
}

/** El porcentaje de la comisión, si sale entero: 15 de 18.000 → 2.700. Si no, no se dice. */
export function porcentajeDe(r: Reparto): number | null {
  if (r.precio <= 0) return null;
  const p = Math.round((r.comision * 100) / r.precio);
  // El centavo de redondeo no cambia el porcentaje; una comisión distinta, sí.
  return p > 0 && Math.abs(r.comision - (r.precio * p) / 100) < 1 ? p : null;
}

/** Lo que falta para el viaje. Vacío si el día ya pasó: ahí manda el paso, no la cuenta. */
export function textoDias(dia: string, hoy: string, idioma: Idioma): string {
  if (!esDia(dia)) return '';
  const n = diasParaElViaje(dia, hoy);
  if (n < 0) return '';
  if (n === 0) return en(idioma) ? 'The trip is today' : 'El viaje es hoy';
  if (n === 1) return en(idioma) ? 'The trip is tomorrow' : 'El viaje es mañana';
  return en(idioma) ? `${n} days until the trip` : `Faltan ${n} días para el viaje`;
}

// ---------------------------------------------------------------- el saldo y el acuerdo

/** ¿El servidor frenó el acuerdo por la comisión? Entonces va el botón que lleva a recargar. */
export function faltaSaldo(x: { estado: number; campo?: string; message: string }): boolean {
  return x.estado === 409 && (x.campo === 'saldo' || /\bsaldo\b|\bbalance\b/i.test(x.message));
}

export type BorradorAcuerdo = {
  queLleva: string;
  recoger: string;
  entregar: string;
  dia: string;
  precio: string;
  cuandoPaga: MomentoPago;
};

/**
 * La tarjeta de acuerdo ya llena: lo de la carga y su precio. Si ya mandó una, parte de esa; y si el
 * cliente pidió otro precio, viene con el que pidió.
 */
export function acuerdoInicial(
  carga: RespuestaChat['carga'],
  acuerdo: AcuerdoMio | null,
  miPrecio: number | null,
  moneda: string,
): BorradorAcuerdo {
  const a = acuerdo && acuerdo.estado !== 'cancelado' ? acuerdo : null;
  const precio = a?.cambio?.precio ?? a?.precio ?? miPrecio;
  const m = a?.moneda ?? moneda;
  return {
    queLleva: a?.queLleva ?? carga.queLleva,
    recoger: a?.recoger ?? carga.recoger,
    entregar: a?.entregar ?? carga.entregar,
    dia: a?.dia ?? carga.dia,
    precio: precio ? montoATexto(precio, m) : '',
    cuandoPaga: a?.cuandoPaga ?? 'al_entregar',
  };
}

// ---------------------------------------------------------------- por dónde se entra

export type SeccionCamiones = 'cargas' | 'fletes' | 'aviso';
export type DestinoCamiones = {
  seccion: SeccionCamiones;
  cargaId?: string;
  acuerdoId?: string;
  /** Abre directo la conversación de esa carga. */
  chat?: boolean;
  /** La foto de su aviso que el equipo pidió cambiar. */
  foto?: string;
  /** El cliente quiso aceptar y no le alcanza el saldo: su flete sale con «Recargar saldo». */
  faltaSaldo?: boolean;
};

/**
 * Con un viaje en curso, tocar el aviso de una carga nueva NO abre Camiones encima del viaje: esa carga
 * le salta sola en la hoja al terminar. Un mensaje, un acuerdo o un flete suyo sí se abre.
 */
export function esperaAlViaje(d: DestinoCamiones): boolean {
  return d.seccion !== 'fletes' && !d.chat;
}

/** Qué abre un aviso de Camiones tocado en el celular; `null` si el aviso es de otra cosa. */
export function destinoDelAviso(d: Record<string, unknown>): DestinoCamiones | null {
  const id = (x: unknown) => (typeof x === 'string' && x ? x : undefined);
  const cargaId = id(d.cargaId);
  const acuerdoId = id(d.acuerdoId);
  switch (d.tipo) {
    case 'camiones_carga':
    case 'camiones_cambio':
    case 'camiones_tomada':
      // Si ya no está abierta, la lista lo dice arriba.
      return { seccion: 'cargas', cargaId };
    case 'camiones_mensaje':
    case 'camiones_respuesta':
      return { seccion: 'cargas', cargaId, chat: Boolean(cargaId) };
    case 'camiones_acuerdo':
    case 'camiones_atraso':
      return { seccion: 'fletes', cargaId, acuerdoId };
    case 'camiones_aviso':
      return { seccion: 'aviso', foto: id(d.foto) };
    case 'camiones_saldo':
      return { seccion: 'fletes', cargaId, acuerdoId, faltaSaldo: true };
    default:
      return null;
  }
}

export type EntradaCamiones = { cargas: number; sinLeer: number };

/**
 * ¿Se ve la entrada «Camiones»? Con un camión aprobado y su ciudad abierta. Si el conductor ocultó su
 * camión el servidor no lo manda en la lista de cargas, pero la entrada sigue: es por donde lo vuelve
 * a mostrar.
 */
export function entradaDe(
  ficha: RespuestaFicha,
  cargas: RespuestaCargas | null,
): EntradaCamiones | null {
  // Con un flete en curso la entrada NO desaparece aunque cierren la ciudad: por ahí marca los pasos.
  if (!ficha.abierto) return ficha.fletesVivos ? { cargas: 0, sinLeer: 0 } : null;
  const aprobados = ficha.camiones.filter((c) => c.estado === 'aprobado');
  if (!aprobados.length) return null;
  if (aprobados.every((c) => !c.visible)) return { cargas: 0, sinLeer: 0 };
  if (!cargas?.camion || !cargas.abierto)
    return ficha.fletesVivos ? { cargas: 0, sinLeer: 0 } : null;
  return {
    cargas: cargas.cargas.length,
    sinLeer: cargas.cargas.reduce((s, c) => s + c.sinLeer, 0),
  };
}

/** La carga del aviso va primero; las demás, como vinieron. */
export function conPrimera(cargas: CargaParaMi[], id?: string): CargaParaMi[] {
  if (!id || !cargas.some((c) => c.id === id)) return cargas;
  return [...cargas.filter((c) => c.id === id), ...cargas.filter((c) => c.id !== id)];
}

// ---------------------------------------------------------------- la hoja «Cargas para tu camión»

/** Lo que ya le saltó en este teléfono: ids de cargas abiertas y de cargas perdidas. */
export type CargasVistas = { cargas: string[]; perdidas: string[] };
export const SIN_VISTAS: CargasVistas = { cargas: [], perdidas: [] };
/** El servidor muestra una carga unos días: con las últimas doscientas sobra. */
export const TOPE_VISTAS = 200;
const TOPE_PERDIDAS = 3;

export function leerVistas(texto: string | null | undefined): CargasVistas {
  let crudo: Partial<Record<keyof CargasVistas, unknown>> | null;
  try {
    crudo = texto ? JSON.parse(texto) : null;
  } catch {
    // Un dato roto cuenta como «no ha visto ninguna»: a lo sumo una carga salta otra vez.
    crudo = null;
  }
  const ids = (x: unknown) =>
    Array.isArray(x) ? x.filter((i): i is string => typeof i === 'string') : [];
  return { cargas: ids(crudo?.cargas), perdidas: ids(crudo?.perdidas) };
}

/** Suma las que acaban de salir, sin repetir y sin crecer sin fin (se van las más viejas). */
export function sumarVistas(
  v: CargasVistas,
  cargas: readonly string[],
  perdidas: readonly string[],
): CargasVistas {
  const sumar = (antes: string[], mas: readonly string[]) =>
    [...new Set([...antes, ...mas])].slice(-TOPE_VISTAS);
  return { cargas: sumar(v.cargas, cargas), perdidas: sumar(v.perdidas, perdidas) };
}

/** Las que saltan: abiertas, sin su precio todavía y que no le habían saltado. */
export const cargasQueSaltan = (cargas: readonly CargaParaMi[], v: CargasVistas): CargaParaMi[] =>
  cargas.filter((c) => !c.miRespuesta && !v.cargas.includes(c.id));

/**
 * Lo que ya no está, una sola vez. Si la carga ya le había salido abierta no se la perdió; el precio que
 * él mandó y ya venció sí se le dice, aunque la haya visto.
 */
export const perdidasNuevas = (
  perdidas: readonly CargaPerdida[] | undefined,
  v: CargasVistas,
): CargaPerdida[] =>
  (perdidas ?? [])
    .filter((p) => !v.perdidas.includes(p.id) && (p.miPrecio != null || !v.cargas.includes(p.id)))
    .slice(0, TOPE_PERDIDAS);

export type DatosHojaCargas = { cargas: CargaParaMi[]; perdidas: CargaPerdida[] };

/**
 * La hoja con lo recién leído. Si un viaje la interrumpió, sigue con las que aún están abiertas (tal
 * como están ahora) y suma las nuevas.
 */
export function juntarHoja(
  antes: DatosHojaCargas | null,
  abiertas: readonly CargaParaMi[],
  nuevas: DatosHojaCargas,
): DatosHojaCargas {
  const estaban = (antes?.cargas ?? []).flatMap((c) => abiertas.find((x) => x.id === c.id) ?? []);
  const perdidas = antes?.perdidas ?? [];
  return {
    cargas: [...estaban, ...nuevas.cargas.filter((c) => !estaban.some((x) => x.id === c.id))],
    perdidas: [
      ...perdidas,
      ...nuevas.perdidas.filter((p) => !perdidas.some((x) => x.id === p.id)),
    ].slice(0, TOPE_PERDIDAS),
  };
}

/** Salta solo en el inicio, sin viaje, oferta ni pedido en curso, y nunca encima de otra hoja. */
export const hojaPuedeSaltar = (e: { enInicio: boolean; ocupado: boolean; otraHoja: boolean }) =>
  e.enInicio && !e.ocupado && !e.otraHoja;

/** El aviso que, con la app abierta, trae la hoja en vivo. */
export const esAvisoDeCargaNueva = (d: Record<string, unknown> | null | undefined): boolean =>
  d?.tipo === 'camiones_carga';

// ---------------------------------------------------------------- dos camiones, el mismo día, problemas

/** Con cuáles de sus camiones puede contestar: aprobados, a la vista y que pueden con el peso. */
export const camionesQuePueden = (
  camiones: readonly FichaDeCamion[],
  pesoKg: number | null | undefined,
): FichaDeCamion[] =>
  camiones.filter(
    (c) =>
      c.estado === 'aprobado' &&
      c.visible &&
      capacidadKgDeCamion(c.carroceria, c.capacidadKg) >= (pesoKg ?? 0),
  );

/** ¿Ya tiene otro flete contratado ese día, sin entregar? Se le dice; no se le impide. */
export const fleteElMismoDia = (
  fletes: readonly Pick<AcuerdoMio, 'cargaId' | 'estado' | 'paso' | 'dia'>[],
  dia: string,
  cargaId: string,
): boolean =>
  fletes.some(
    (a) =>
      a.estado === 'aceptado' &&
      a.dia === dia &&
      a.cargaId !== cargaId &&
      (a.paso === 'contratado' || a.paso === 'recogida' || a.paso === 'en_viaje'),
  );

/** Qué va donde se cuenta un problema del flete; `null` si todavía no hay flete contratado. */
export function avisoDelProblema(
  a: Pick<AcuerdoMio, 'estado' | 'problema' | 'enDisputa'>,
): 'contar' | 'recibido' | 'del_cliente' | 'disputa' | null {
  if (a.estado !== 'aceptado') return null;
  if (a.enDisputa) return 'disputa';
  if (!a.problema) return 'contar';
  return a.problema.de === 'conductor' ? 'recibido' : 'del_cliente';
}
