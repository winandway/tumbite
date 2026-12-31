import { CAUSAS_CORTE } from './servicioUbicacion';
import type { OrigenCorte } from './rastreoConductor';

/**
 * C-BITACORA-CORTES (28 dic 2026, Gerencia por orden de Richard) — todos los países · Driver Android.
 *
 * La bitácora de cortes de ubicación CON CAUSA. Sirve para ver a distancia, en teléfonos que nunca
 * tendremos en la mano, por qué se corta el rastreo: por cada hueco de tres minutos o más entre dos
 * envíos que el servidor recibió, una fila con cuánto duró, quién lo revivió, qué pasó en el tramo
 * (¿llegaban lecturas y no salían, o no llegaba ninguna?), cómo estaba el teléfono y por qué murió el
 * proceso la última vez. Y una fila por conexión, para poder contar cortes por cada cien horas.
 *
 * Aquí vive solo la cuenta, sin disco ni red: la «libreta». Quien la guarda y la manda es
 * `apps/repartidor/src/bitacoraCortes.ts`. Nada de esto lleva la ubicación ni datos de la persona.
 */

/**
 * La lista cerrada de causas de la bitácora: las del informe del corte (C-SERVICIO-REVIVE) más dos que
 * solo se saben mirando el teléfono. «bateria»: la batería de la app está «Restringida».
 * «primer_plano_quitado»: el servicio seguía vivo pero Android le había quitado el primer plano.
 */
export const CAUSAS_BITACORA = [
  ...new Set([...CAUSAS_CORTE, 'bateria', 'mientras_se_usa', 'primer_plano_quitado'] as const),
];
export type CausaBitacora = (typeof CAUSAS_BITACORA)[number];

export const MOTORES_RASTREO = ['viejo', 'nuevo'] as const;
export type MotorRastreo = (typeof MOTORES_RASTREO)[number];

/** Por qué no salió un envío. */
export const CLASES_DE_FALLO = [
  'sinRed',
  'tiempoAgotado',
  'error5xx',
  'error429',
  'descartado4xx',
] as const;
/**
 * C-UBICACION-NO-ENMUDECE (30 dic 2026): tres casos en que el envío no sirvió y no quedaba rastro.
 * «vieja»: el servidor contestó que la lectura llegó tarde. «acuse»: contestó algo que no es su acuse (el
 * portal de un wifi). «sesion»: el teléfono no pudo leer la sesión guardada. Solo viajan si pasaron.
 */
export const FALLOS_ANTES_MUDOS = ['vieja', 'acuse', 'sesion'] as const;
type FalloAntesMudo = (typeof FALLOS_ANTES_MUDOS)[number];
export type ClaseDeFallo = (typeof CLASES_DE_FALLO)[number] | FalloAntesMudo;

export type ContadoresRastreo = { lecturas: number; enviosBuenos: number } & Record<
  (typeof CLASES_DE_FALLO)[number],
  number
> &
  Partial<Record<FalloAntesMudo, number>>;
export const contadoresEnCero = (): ContadoresRastreo => ({
  lecturas: 0,
  enviosBuenos: 0,
  sinRed: 0,
  tiempoAgotado: 0,
  error5xx: 0,
  error429: 0,
  descartado4xx: 0,
});

/** El mensaje con que `conCorte` rechaza cuando se acaba el tiempo del envío. */
export const MENSAJE_TIEMPO_AGOTADO = 'sin respuesta a tiempo';

/**
 * De qué clase fue el fallo de un envío: la respuesta del servidor (su estado) o el error de la red.
 * null = no fue un fallo que se cuente (una respuesta buena, o un 401 y un 409 que tienen su camino).
 */
export function claseDeFallo(p: { estado?: number | null; error?: unknown }): ClaseDeFallo | null {
  if (p.error !== undefined) {
    const texto = p.error instanceof Error ? p.error.message : String(p.error);
    return texto.includes(MENSAJE_TIEMPO_AGOTADO) || /abort|cancelada/i.test(texto)
      ? 'tiempoAgotado'
      : 'sinRed';
  }
  const e = p.estado ?? 0;
  if (e === 429) return 'error429';
  if (e >= 500) return 'error5xx';
  if (e === 401 || e === 409) return null;
  return e >= 400 ? 'descartado4xx' : null;
}

/** Cómo estaba el teléfono. Lo que no se pudo leer, falta: nunca se inventa. */
export type EstadoTelefonoCorte = {
  /** Pantalla encendida. */
  pantalla?: boolean;
  /** Reposo profundo de Android (Doze) y el ligero. */
  reposo?: boolean;
  reposoLigero?: boolean;
  cargando?: boolean;
  red?: 'wifi' | 'datos' | 'otra' | 'ninguna';
  /** Batería, de 0 a 100. */
  bateria?: number;
  ahorro?: boolean;
  /** La app está exenta de la optimización de batería. */
  exenta?: boolean;
  /** Tiene «Permitir todo el tiempo». */
  permisoFondo?: boolean;
  /** El grupo de uso en que Android puso a la app (10 activa … 45 restringida). */
  grupoUso?: number;
  /** Batería de la app «Restringida» en los ajustes (distinto de «optimizada»). */
  restringida?: boolean;
  /** Hay algún servicio de la app corriendo y, si lo hay, si Android lo tiene DE VERDAD en primer plano. */
  servicio?: boolean;
  primerPlano?: boolean;
  /** C-MODO-DESPIERTO: el grupo del experimento en que iba. Sin experimento, falta. */
  prueba?: 'despierto' | 'control';
  /** C-BURBUJA-DRIVER: cómo iba la burbuja. Sin experimento, falta. */
  burbuja?: EstadoBurbujaCorte;
};

export const ESTADOS_BURBUJA = ['visible', 'oculta', 'sin_permiso', 'control'] as const;
export type EstadoBurbujaCorte = (typeof ESTADOS_BURBUJA)[number];

/**
 * La causa del corte con lo que dice el teléfono al volver. Si el servicio seguía vivo pero Android le
 * había quitado el primer plano (al cortarse o al volver), esa es la causa, salvo que ya haya una más
 * concreta del propio teléfono (GPS apagado, permiso quitado, ubicación aproximada, batería restringida).
 */
export function causaConTelefono(
  causa: CausaBitacora | null,
  alVolver: EstadoTelefonoCorte | null,
  antes: EstadoTelefonoCorte | null,
): CausaBitacora | null {
  const CONCRETAS: readonly CausaBitacora[] = [
    'gps',
    'permiso',
    'aproximada',
    'bateria',
    'mientras_se_usa',
  ];
  if (causa && CONCRETAS.includes(causa)) return causa;
  const quitado = (t: EstadoTelefonoCorte | null) =>
    t?.servicio === true && t.primerPlano === false;
  return quitado(alVolver) || quitado(antes) ? 'primer_plano_quitado' : causa;
}

const CLAVES_SI_NO = [
  'pantalla',
  'reposo',
  'reposoLigero',
  'cargando',
  'ahorro',
  'exenta',
  'permisoFondo',
  'restringida',
  'servicio',
  'primerPlano',
] as const;
const REDES: readonly unknown[] = ['wifi', 'datos', 'otra', 'ninguna'];
const entero = (x: unknown, min: number, max: number): number | null =>
  typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? Math.round(x) : null;

/**
 * Lo que contestó el lado nativo, pasado por la lista de lo que la bitácora conoce: cada dato con su
 * tipo, y nada más. Un dato raro falta; algo que no es un objeto es «sin dato» (null). Nunca lanza.
 */
export function telefonoLimpio(crudo: unknown): EstadoTelefonoCorte | null {
  if (!crudo || typeof crudo !== 'object') return null;
  const dato = new Map<string, unknown>(Object.entries(crudo));
  const bateria = entero(dato.get('bateria'), 0, 100);
  const grupoUso = entero(dato.get('grupoUso'), 0, 100);
  const red = dato.get('red');
  const prueba = dato.get('prueba');
  const burbuja = ESTADOS_BURBUJA.find((x) => x === dato.get('burbuja'));
  return {
    ...Object.fromEntries(
      CLAVES_SI_NO.flatMap((k) => (typeof dato.get(k) === 'boolean' ? [[k, dato.get(k)]] : [])),
    ),
    ...(REDES.includes(red) ? { red: red as EstadoTelefonoCorte['red'] } : {}),
    ...(prueba === 'despierto' || prueba === 'control' ? { prueba } : {}),
    ...(burbuja ? { burbuja } : {}),
    ...(bateria === null ? {} : { bateria }),
    ...(grupoUso === null ? {} : { grupoUso }),
  };
}

/** Las razones de `ApplicationExitInfo` de Android, y «desconocida» para la que no esté aquí. */
export const RAZONES_DE_MUERTE = [
  'exit_self',
  'signaled',
  'low_memory',
  'crash',
  'crash_native',
  'anr',
  'initialization_failure',
  'permission_change',
  'excessive_resource_usage',
  'user_requested',
  'user_stopped',
  'dependency_died',
  'other',
  'freezer',
  'package_state_change',
  'package_updated',
  'desconocida',
] as const;
export type RazonDeMuerte = (typeof RAZONES_DE_MUERTE)[number];

/**
 * Por qué murió el proceso la última vez: SOLO la razón (lista cerrada), la importancia y la hora. El
 * texto libre de Android (su «descripción», que puede nombrar otra app del teléfono) y el código de
 * salida no salen de aquí aunque el lado nativo los entregue.
 */
export type MuerteDelProceso = {
  razon: RazonDeMuerte;
  importancia: number;
  /** Cuándo (reloj del teléfono, ms). */
  en: number;
};

/** La muerte que contestó el lado nativo, sin nada de texto libre. Sin hora o sin razón, «sin dato». */
export function muerteLimpia(crudo: unknown): MuerteDelProceso | null {
  if (!crudo || typeof crudo !== 'object') return null;
  const dato = new Map<string, unknown>(Object.entries(crudo));
  const en = entero(dato.get('en'), 1, Number.MAX_SAFE_INTEGER);
  const razon = dato.get('razon');
  if (en === null || typeof razon !== 'string') return null;
  return {
    razon: RAZONES_DE_MUERTE.find((r) => r === razon) ?? 'desconocida',
    importancia: entero(dato.get('importancia'), 0, 2000) ?? 0,
    en,
  };
}

export type FichaDelTelefono = { marca: string; modelo: string; android: string; version: string };

export type FilaCorte = {
  /** Lo pone el teléfono: mandar dos veces el mismo corte no lo duplica. */
  id: string;
  /** De quién es: el id de la cuenta que estaba dentro cuando se anotó. Nunca viaja al servidor. */
  dueno: string | null;
  sesionId: string | null;
  inicio: number;
  fin: number;
  s: number;
  origen: OrigenCorte;
  causa: CausaBitacora | null;
  motor: MotorRastreo;
  conViaje: boolean;
  /** Lo que pasó en el tramo, sin contar la lectura que lo cerró. */
  tramo: ContadoresRastreo;
  /** La última lectura que la tarea recibió ANTES de volver (null = ninguna en el tramo). */
  ultimaLecturaEn: number | null;
  /** El teléfono al volver y, si se supo, en el último envío bueno antes del corte. */
  alVolver: EstadoTelefonoCorte | null;
  antes: EstadoTelefonoCorte | null;
  muerte: MuerteDelProceso | null;
} & FichaDelTelefono;

export const CIERRES_DE_SESION = ['desconectado', 'sin_cerrar'] as const;
export type CierreDeSesion = (typeof CIERRES_DE_SESION)[number];

export type FilaSesion = {
  id: string;
  /** De quién es: el id de la cuenta que estaba dentro cuando se anotó. Nunca viaja al servidor. */
  dueno: string | null;
  conectadoEn: number;
  /** null = nunca se desconectó (el proceso murió o pasó un día): vale `ultimaActividadEn`. */
  desconectadoEn: number | null;
  ultimaActividadEn: number | null;
  cierre: CierreDeSesion;
  motor: MotorRastreo;
  total: ContadoresRastreo;
  cortes: number;
  /**
   * El teléfono al conectarse y al desconectarse (null = sin dato). Con el de cada corte (`alVolver`)
   * dice si perdió la exención de batería, o quedó «Restringida», DESPUÉS de conectarse.
   */
  alConectar: EstadoTelefonoCorte | null;
  alDesconectar: EstadoTelefonoCorte | null;
} & FichaDelTelefono;

export type Libreta = {
  v: 1;
  /**
   * De quién es lo que se anota ahora (el id de la cuenta) y la huella de su sesión. Lo pendiente solo
   * sale con esa sesión: en un teléfono compartido, los cortes de un conductor no viajan con otro.
   */
  dueno: string | null;
  huella: string | null;
  sesion: {
    id: string;
    desde: number;
    motor: MotorRastreo;
    total: ContadoresRastreo;
    cortes: number;
    alConectar: EstadoTelefonoCorte | null;
  } | null;
  /** Desde el último envío bueno. */
  tramo: ContadoresRastreo;
  ultimaLecturaEn: number | null;
  lecturaPreviaEn: number | null;
  /** Las lecturas del último lote, que todavía no terminó su envío: no cuentan para el tramo que cierran. */
  lecturasEnCurso: number;
  ultimoEnvioEn: number | null;
  /** El teléfono en el último envío bueno. */
  telefonoAlEnvio: EstadoTelefonoCorte | null;
  telefonoAlEnvioEn: number | null;
  pendientes: { cortes: FilaCorte[]; sesiones: FilaSesion[] };
  guardadaEn: number;
};

/** Lo que se guarda sin mandar como mucho: si no hay red por días, lo más viejo se suelta. */
export const MAX_CORTES_PENDIENTES = 30;
export const MAX_SESIONES_PENDIENTES = 10;
/** Cada cuánto se guarda en disco, como mucho, lo que solo es «llegó otra lectura». */
export const GUARDAR_LIBRETA_CADA_MS = 90_000;
/**
 * Pasado esto sin un envío bueno (más que los dos minutos del latido normal), algo anda mal: cada lote
 * de lecturas se guarda. Con la app detrás el motor de JavaScript se destruye a los pocos segundos de
 * cada lote, y lo que no está en disco se pierde.
 */
export const GUARDAR_SIEMPRE_TRAS_MS = 150_000;
/** Cada cuánto se vuelve a leer el estado del teléfono en un envío bueno. */
export const LEER_TELEFONO_CADA_MS = 120_000;
/** Sin actividad por más de esto, la sesión abierta es de otra jornada. */
export const SESION_ABANDONADA_MS = 86_400_000;

export const libretaNueva = (): Libreta => ({
  v: 1,
  dueno: null,
  huella: null,
  sesion: null,
  tramo: contadoresEnCero(),
  ultimaLecturaEn: null,
  lecturaPreviaEn: null,
  lecturasEnCurso: 0,
  ultimoEnvioEn: null,
  telefonoAlEnvio: null,
  telefonoAlEnvioEn: null,
  pendientes: { cortes: [], sesiones: [] },
  guardadaEn: 0,
});

/** La libreta leída del disco. Algo que no es una libreta de esta versión, es una nueva. */
export function libretaDe(texto: string | null): Libreta {
  if (!texto) return libretaNueva();
  try {
    const l = JSON.parse(texto) as Partial<Libreta> | null;
    if (!l || l.v !== 1 || !l.tramo || !l.pendientes) return libretaNueva();
    return { ...libretaNueva(), ...l };
  } catch {
    return libretaNueva();
  }
}

const ultimaActividad = (l: Libreta): number | null => {
  const en = Math.max(l.ultimaLecturaEn ?? 0, l.ultimoEnvioEn ?? 0);
  return en > 0 ? en : null;
};

const sumar = (c: ContadoresRastreo, cual: keyof ContadoresRastreo, n = 1): ContadoresRastreo => {
  const cuenta = new Map<string, number>(Object.entries(c));
  return { ...c, ...Object.fromEntries([[cual, (cuenta.get(cual) ?? 0) + n]]) };
};
const fallosDe = (c: ContadoresRastreo) =>
  Object.entries(c).reduce(
    (n, [k, v]) => (k === 'lecturas' || k === 'enviosBuenos' ? n : n + v),
    0,
  );

function conPendientes(l: Libreta, corte: FilaCorte | null, sesion: FilaSesion | null): Libreta {
  return {
    ...l,
    pendientes: {
      cortes: [...l.pendientes.cortes, ...(corte ? [corte] : [])].slice(-MAX_CORTES_PENDIENTES),
      sesiones: [...l.pendientes.sesiones, ...(sesion ? [sesion] : [])].slice(
        -MAX_SESIONES_PENDIENTES,
      ),
    },
  };
}

/**
 * Cierra la sesión abierta y la deja pendiente de mandar. Desconectarse deja la cuenta en cero: el
 * tiempo desconectado no es un corte.
 */
export function cerrarSesion(
  l: Libreta,
  p: {
    ahora: number;
    cierre: CierreDeSesion;
    ficha: FichaDelTelefono;
    /** El teléfono al desconectarse, si se pudo leer. */
    telefono?: EstadoTelefonoCorte | null;
  },
): Libreta {
  if (!l.sesion) return { ...l, tramo: contadoresEnCero(), ultimoEnvioEn: null };
  const fila: FilaSesion = {
    id: l.sesion.id,
    dueno: l.dueno,
    conectadoEn: l.sesion.desde,
    desconectadoEn: p.cierre === 'desconectado' ? p.ahora : null,
    ultimaActividadEn: ultimaActividad(l),
    cierre: p.cierre,
    motor: l.sesion.motor,
    total: l.sesion.total,
    cortes: l.sesion.cortes,
    alConectar: l.sesion.alConectar ?? null,
    // Solo vale el de quien se desconectó ahora: una sesión que quedó abierta no sabe cómo terminó.
    alDesconectar: p.cierre === 'desconectado' ? (p.telefono ?? null) : null,
    ...p.ficha,
  };
  return {
    ...conPendientes(l, null, fila),
    sesion: null,
    tramo: contadoresEnCero(),
    ultimaLecturaEn: null,
    lecturaPreviaEn: null,
    lecturasEnCurso: 0,
    ultimoEnvioEn: null,
    telefonoAlEnvio: null,
    telefonoAlEnvioEn: null,
  };
}

/**
 * Deja una sesión abierta. Si ya había una con actividad reciente, es la misma conexión (la app se
 * reabrió o el proceso renació): sigue. Si lleva más de un día sin actividad, se cierra «sin cerrar»
 * y empieza otra.
 */
export function asegurarSesion(
  l: Libreta,
  p: {
    ahora: number;
    id: string;
    motor: MotorRastreo;
    ficha: FichaDelTelefono;
    /** El teléfono al conectarse, si se pudo leer: queda en la fila de la conexión. */
    telefono?: EstadoTelefonoCorte | null;
  },
): Libreta {
  if (!abreSesionNueva(l, p)) return l;
  const base = l.sesion
    ? cerrarSesion(l, { ahora: p.ahora, cierre: 'sin_cerrar', ficha: p.ficha })
    : l;
  return {
    ...base,
    sesion: {
      id: p.id,
      desde: p.ahora,
      motor: p.motor,
      total: contadoresEnCero(),
      cortes: 0,
      alConectar: p.telefono ?? null,
    },
  };
}

/** ¿`asegurarSesion` va a abrir una conexión nueva? Solo entonces hace falta leer el teléfono. */
export function abreSesionNueva(l: Libreta, p: { ahora: number; motor: MotorRastreo }): boolean {
  if (!l.sesion) return true;
  const quieta = p.ahora - (ultimaActividad(l) ?? l.sesion.desde);
  return quieta > SESION_ABANDONADA_MS || l.sesion.motor !== p.motor;
}

/**
 * Una huella corta de la sesión (FNV-1a de 32 bits): sirve para saber si la sesión de ahora es la
 * misma que declaró al dueño, sin guardar la llave. No es un secreto ni permite reconstruirla.
 */
export function huellaDeSesion(token: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < token.length; i += 1) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/**
 * Quién está dentro ahora (null = nadie: cerró sesión). Con la misma cuenta solo se pone al día la
 * huella. Si la cuenta cambia, la conexión abierta se cierra con el nombre de su dueño, la cuenta
 * empieza de cero y, al entrar alguien, lo pendiente que no es suyo se DESCARTA: no hay sesión con la
 * que pueda salir. Al cerrar sesión lo pendiente se queda, rotulado, por si vuelve su dueño.
 */
export function conDueno(
  l: Libreta,
  p: { dueno: string | null; huella: string | null; ahora: number; ficha: FichaDelTelefono },
): Libreta {
  if (l.dueno === p.dueno) {
    const huella = p.huella ?? l.huella;
    return huella === l.huella ? l : { ...l, huella };
  }
  const cerrada = cerrarSesion(l, { ahora: p.ahora, cierre: 'sin_cerrar', ficha: p.ficha });
  const suyo = (f: { dueno?: string | null }) => p.dueno === null || f.dueno === p.dueno;
  return {
    ...cerrada,
    dueno: p.dueno,
    huella: p.dueno === null ? null : p.huella,
    pendientes: {
      cortes: cerrada.pendientes.cortes.filter(suyo),
      sesiones: cerrada.pendientes.sesiones.filter(suyo),
    },
  };
}

export const MAX_CORTES_POR_ENVIO = 10;
export const MAX_SESIONES_POR_ENVIO = 5;

/**
 * Lo que puede salir AHORA: solo si la sesión de ahora es la que declaró al dueño, y solo las filas de
 * ese dueño. Sin dueño, con otra sesión o con una fila sin rótulo, no sale nada. El rótulo se queda en
 * el teléfono: el servidor sabe quién es por la sesión.
 */
export function paraMandar(
  l: Libreta,
  huellaAhora: string | null,
): { cortes: Omit<FilaCorte, 'dueno'>[]; sesiones: Omit<FilaSesion, 'dueno'>[] } {
  if (!l.dueno || !l.huella || l.huella !== huellaAhora) return { cortes: [], sesiones: [] };
  const suyas = <T extends { dueno: string | null }>(filas: T[], tope: number) =>
    filas
      .filter((f) => f.dueno === l.dueno)
      .slice(0, tope)
      .map((f) => {
        const { dueno, ...resto } = f;
        void dueno;
        return resto;
      });
  return {
    cortes: suyas(l.pendientes.cortes, MAX_CORTES_POR_ENVIO),
    sesiones: suyas(l.pendientes.sesiones, MAX_SESIONES_POR_ENVIO),
  };
}

/** La tarea recibió un lote de `n` lecturas del GPS. */
export function anotarLectura(l: Libreta, ahora: number, n = 1): Libreta {
  if (n < 1) return l;
  return {
    ...l,
    tramo: sumar(l.tramo, 'lecturas', n),
    sesion: l.sesion && { ...l.sesion, total: sumar(l.sesion.total, 'lecturas', n) },
    lecturaPreviaEn: l.ultimaLecturaEn,
    ultimaLecturaEn: ahora,
    lecturasEnCurso: n,
  };
}

/** Un envío no salió. */
export function anotarFallo(l: Libreta, clase: ClaseDeFallo): Libreta {
  return {
    ...l,
    tramo: sumar(l.tramo, clase),
    sesion: l.sesion && { ...l.sesion, total: sumar(l.sesion.total, clase) },
    lecturasEnCurso: 0,
  };
}

/**
 * El servidor recibió un envío. Si cerró un corte, se arma su fila con lo que pasó en el tramo y queda
 * pendiente de mandar. El tramo empieza de cero.
 */
export function anotarEnvioBueno(
  l: Libreta,
  p: {
    ahora: number;
    /** El corte que este envío cerró (`corteDeUbicacion`), con su inicio, o null. */
    corte: {
      id: string;
      inicio: number;
      s: number;
      origen: OrigenCorte;
      causa: CausaBitacora | null;
    } | null;
    conViaje: boolean;
    /** El teléfono ahora, si se leyó en este envío. */
    telefono: EstadoTelefonoCorte | null;
    muerte: MuerteDelProceso | null;
    ficha: FichaDelTelefono;
  },
): Libreta {
  const sesion = l.sesion && {
    ...l.sesion,
    total: sumar(l.sesion.total, 'enviosBuenos'),
    cortes: l.sesion.cortes + (p.corte ? 1 : 0),
  };
  // El teléfono «antes» solo vale si se leyó antes de que empezara el corte.
  const antes =
    p.corte && l.telefonoAlEnvioEn != null && l.telefonoAlEnvioEn <= p.corte.inicio + 1000
      ? l.telefonoAlEnvio
      : null;
  const fila: FilaCorte | null = p.corte && {
    id: p.corte.id,
    dueno: l.dueno,
    sesionId: l.sesion?.id ?? null,
    inicio: p.corte.inicio,
    fin: p.ahora,
    s: p.corte.s,
    origen: p.corte.origen,
    causa: causaConTelefono(p.corte.causa, p.telefono, antes),
    motor: l.sesion?.motor ?? 'viejo',
    conViaje: p.conViaje,
    tramo: {
      ...l.tramo,
      lecturas: Math.max(0, l.tramo.lecturas - l.lecturasEnCurso),
    },
    ultimaLecturaEn: l.lecturasEnCurso > 0 ? l.lecturaPreviaEn : l.ultimaLecturaEn,
    alVolver: p.telefono,
    antes,
    muerte: p.muerte,
    ...p.ficha,
  };
  return {
    ...conPendientes(l, fila, null),
    sesion,
    tramo: contadoresEnCero(),
    lecturasEnCurso: 0,
    ultimoEnvioEn: p.ahora,
    ...(p.telefono ? { telefonoAlEnvio: p.telefono, telefonoAlEnvioEn: p.ahora } : {}),
  };
}

/** El servidor ya tiene estas filas (o las dio por recibidas): salen de lo pendiente. */
export function quitarEnviados(l: Libreta, ids: readonly string[]): Libreta {
  const fuera = new Set(ids);
  return {
    ...l,
    pendientes: {
      cortes: l.pendientes.cortes.filter((c) => !fuera.has(c.id)),
      sesiones: l.pendientes.sesiones.filter((s) => !fuera.has(s.id)),
    },
  };
}

export const hayPendientes = (l: Libreta): boolean =>
  l.pendientes.cortes.length + l.pendientes.sesiones.length > 0;

/**
 * ¿Toca escribir la libreta en el disco? Siempre que cambió algo que no se puede perder (un fallo, un
 * corte, la sesión, lo pendiente) y, cuando ya pasó demasiado sin un envío bueno, con cada lote de
 * lecturas. Si todo va bien y solo llegó otra lectura o salió otro envío, como mucho una vez cada
 * `GUARDAR_LIBRETA_CADA_MS`: la batería también cuenta. Por eso, en los primeros dos minutos y medio
 * de un corte la cuenta de lecturas es un piso; después es exacta.
 */
export function tocaGuardarLibreta(antes: Libreta, ahora: Libreta, reloj: number): boolean {
  const fallos = fallosDe;
  if (
    antes.dueno !== ahora.dueno ||
    antes.huella !== ahora.huella ||
    antes.sesion?.id !== ahora.sesion?.id ||
    antes.pendientes.cortes.length !== ahora.pendientes.cortes.length ||
    antes.pendientes.sesiones.length !== ahora.pendientes.sesiones.length ||
    fallos(antes.tramo) !== fallos(ahora.tramo) ||
    // Un envío bueno que cierra un tramo con historia (fallos o varias lecturas): el tramo vuelve a
    // cero y eso sí tiene que quedar.
    (ahora.ultimoEnvioEn !== antes.ultimoEnvioEn &&
      (fallos(antes.tramo) > 0 || antes.tramo.lecturas > 1))
  )
    return true;
  const sinEnvioDesde = ahora.ultimoEnvioEn ?? ahora.sesion?.desde ?? null;
  if (
    antes.tramo.lecturas !== ahora.tramo.lecturas &&
    sinEnvioDesde != null &&
    reloj - sinEnvioDesde >= GUARDAR_SIEMPRE_TRAS_MS
  )
    return true;
  if (antes === ahora) return false;
  return reloj - ahora.guardadaEn >= GUARDAR_LIBRETA_CADA_MS;
}

/** ¿Toca leer otra vez el estado del teléfono en este envío bueno? Siempre si cerró un corte. */
export const tocaLeerTelefono = (l: Libreta, ahora: number, huboCorte: boolean): boolean =>
  huboCorte || l.telefonoAlEnvioEn == null || ahora - l.telefonoAlEnvioEn >= LEER_TELEFONO_CADA_MS;
