import {
  type AcuerdoDeCamion,
  type CamionPublico,
  type Idioma,
  type MensajeDeCamion,
  PASOS_CAMION,
  type PasoCamion,
  TEXTO_PASO_CAMION,
  diasParaElViaje,
  esDia,
  montoATexto,
  pasoSiguienteDeCamion,
} from '@tumbite/compartido';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026) — Venezuela. Lo que Driver decide sin red ni pantalla: qué
 * botón toca en cada paso, cómo se lee el día, si falta saldo para la comisión, a dónde lleva un aviso
 * y si la entrada «Camiones» se ve.
 */
export type Reparto = { precio: number; comision: number; ganancia: number };

export type CargaParaMi = {
  id: string;
  queLleva: string;
  /** Lo que pesa, si el cliente lo dijo. */
  pesoKg?: number | null;
  recoger: string;
  entregar: string;
  dia: string;
  ciudad: string;
  /** Solo el nombre de pila. */
  cliente: string;
  paraMi: boolean;
  moneda: string;
  creadaEn: string;
  sinLeer: number;
  miRespuesta: Reparto | null;
};
export type RespuestaCargas = {
  abierto: boolean;
  camion: CamionPublico | null;
  cargas: CargaParaMi[];
};

export type FichaDeCamion = {
  vehiculoId: string;
  estado: string;
  nombre: string;
  vehiculo: string;
  placa: string;
  capacidadKg: number;
  capacidad: string;
  nota: string;
  visible: boolean;
  foto: string;
};
export type RespuestaFicha = {
  zona: { id: string; nombre: string } | null;
  abierto: boolean;
  /** Tiene un flete contratado sin terminar, aunque el equipo haya cerrado la ciudad después. */
  fletesVivos?: boolean;
  camiones: FichaDeCamion[];
};

export type AcuerdoMio = AcuerdoDeCamion &
  Reparto & {
    pesoKg?: number | null;
    comisionEstado: 'sin_cobro' | 'cobrada' | 'pendiente';
    cambio: { precio: number | null; nota: string } | null;
    calificado?: boolean;
  };

export type RespuestaChat = {
  carga: {
    id: string;
    queLleva: string;
    pesoKg?: number | null;
    recoger: string;
    entregar: string;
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

/** El botón del paso siguiente: a quién afecta y qué ruta llama. `null` si ya no queda ninguno. */
export function botonDelPaso(
  a: Pick<AcuerdoDeCamion, 'estado' | 'paso' | 'cliente'>,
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
    case 'pagado':
      return {
        paso: sigue,
        ruta: 'pago-recibido',
        texto: en(idioma) ? `I got ${x}’s payment` : `Recibí el pago de ${x}`,
      };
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
export function diaLargo(dia: string, idioma: Idioma): string {
  if (!esDia(dia)) return dia;
  const texto = new Intl.DateTimeFormat(en(idioma) ? 'en-US' : 'es-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${dia}T00:00:00Z`));
  return en(idioma) ? texto : texto.replace(', ', ' ');
}

/** El día al empezar un renglón: «Lunes 28 de diciembre». */
export function diaTitulo(dia: string, idioma: Idioma): string {
  const d = diaLargo(dia, idioma);
  return d.charAt(0).toUpperCase() + d.slice(1);
}

/** «Una sala» → «una sala» en medio de una frase; «TV» se queda como está. */
export const enMinuscula = (x: string) =>
  /^\p{Lu}(?!\p{Lu})/u.test(x) ? x.charAt(0).toLowerCase() + x.slice(1) : x;

/** Lo que lleva y, si el cliente lo dijo, cuánto pesa: «Una sala · Unos 5.000 kg». */
export function cargaConPeso(
  c: { queLleva: string; pesoKg?: number | null },
  idioma: Idioma,
): string {
  if (!c.pesoKg || c.pesoKg <= 0) return c.queLleva;
  const kilos = Math.round(c.pesoKg);
  const miles = Math.floor(kilos / 1000);
  const n = miles
    ? `${miles}${en(idioma) ? ',' : '.'}${String(kilos % 1000).padStart(3, '0')}`
    : String(kilos);
  return `${c.queLleva} · ${en(idioma) ? `About ${n} kg` : `Unos ${n} kg`}`;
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
  adelanto: string;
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
    adelanto: a?.adelanto ? montoATexto(a.adelanto, m) : '',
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
};

/** Qué abre un aviso de Camiones tocado en el celular; `null` si el aviso es de otra cosa. */
export function destinoDelAviso(d: Record<string, unknown>): DestinoCamiones | null {
  const id = (x: unknown) => (typeof x === 'string' && x ? x : undefined);
  const cargaId = id(d.cargaId);
  const acuerdoId = id(d.acuerdoId);
  switch (d.tipo) {
    case 'camiones_carga':
      return { seccion: 'cargas', cargaId };
    case 'camiones_mensaje':
    case 'camiones_respuesta':
      return { seccion: 'cargas', cargaId, chat: Boolean(cargaId) };
    case 'camiones_acuerdo':
      return { seccion: 'fletes', cargaId, acuerdoId };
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
