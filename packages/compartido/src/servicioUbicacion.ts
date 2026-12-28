/**
 * C-SERVICIO-NO-TUMBA (28 dic 2026) — todos los países · Driver Android. Cuando Android niega el servicio
 * de ubicación en primer plano, la app no se cierra: sigue con el GPS de la pantalla, lo intenta de nuevo
 * con pausa y le dice al conductor qué lo arregla. Aquí vive la regla; el teléfono la aplica en
 * `apps/repartidor/src/ubicacionFondo.ts`.
 */
export type EstadoServicioUbicacion = {
  vivo: boolean;
  motivo: string | null;
  detalle: string | null;
  /** Reloj del teléfono (ms) en que el servicio lo dejó escrito. */
  en: number;
  /** C-SERVICIO-REVIVE: quién lo levantó la última vez y cuándo (reloj del teléfono, ms). */
  levantadoPor?: string | null;
  levantadoEn?: number;
};

/** Pausa antes del siguiente intento: medio minuto, uno, dos y de ahí en adelante cinco. */
const PAUSAS_MS = [30_000, 60_000, 120_000, 300_000];
export const pausaTrasNegativa = (negativas: number) =>
  PAUSAS_MS[Math.min(Math.max(negativas, 1), PAUSAS_MS.length) - 1]!;

/**
 * ¿Toca volver a armar el servicio? Sin negativas, siempre. Con ellas, al cumplirse la pausa o en cuanto
 * cambió el permiso de ubicación (el conductor lo arregló): nunca una vez por segundo.
 */
export function tocaIntentarServicio(p: {
  negativas: number;
  ultimaEn: number | null;
  ahora: number;
  permisoCambio: boolean;
}): boolean {
  if (p.negativas === 0 || p.ultimaEn === null || p.permisoCambio) return true;
  const pasado = p.ahora - p.ultimaEn;
  return pasado < 0 || pasado >= pausaTrasNegativa(p.negativas);
}

/** Lo que contestó el servicio a ESTE intento; null = todavía nada (lo de antes no cuenta). */
export function respuestaDelServicio(
  estado: EstadoServicioUbicacion | null,
  intentoEn: number,
): 'vivo' | 'negado' | null {
  if (!estado || estado.en < intentoEn) return null;
  if (estado.vivo) return 'vivo';
  return estado.motivo ? 'negado' : null;
}

/**
 * Lo que ve el conductor, o null. Falta un permiso: enseguida. Android lo niega teniendo los permisos: a la
 * segunda, para no alarmar por algo que se arregla solo. Si la app iba detrás («detras»), se arma al volver.
 */
export function avisoDelServicio(
  motivo: string | null,
  negativas: number,
  falla: FallaUbicacion | null = null,
): 'permiso' | 'ajustes' | 'gps' | 'precisa' | 'bateria' | null {
  // C-SERVICIO-REVIVE: esto no lo arregla ningún reintento; se dice aunque el servicio viva.
  if (falla === 'gps_apagado') return 'gps';
  if (falla === 'aproximada') return 'precisa';
  if (falla === 'bateria_restringida') return 'bateria';
  if (negativas === 0 || !motivo || motivo === 'detras') return null;
  if (motivo === 'bateria_restringida') return 'bateria';
  if (motivo === 'sin_permiso' || motivo === 'mientras_se_usa') return 'permiso';
  return negativas >= 2 ? 'ajustes' : null;
}

/**
 * C-SERVICIO-REVIVE (28 dic 2026): la única revisión de la ubicación, al abrir y al volver a pantalla. Lo
 * que no se pudo leer (null) se da por bueno. Devuelve lo primero que hay que arreglar.
 */
export type FallaUbicacion =
  | 'gps_apagado'
  | 'sin_permiso'
  | 'aproximada'
  | 'mientras_se_usa'
  | 'bateria_restringida'
  | 'servicio_muerto';
export function revisarUbicacion(p: {
  gps: boolean | null;
  permiso: boolean | null;
  precisa: boolean | null;
  fondo: boolean | null;
  /** «Restringida», no «optimizada»: Android le quita el primer plano al servicio. */
  bateriaRestringida?: boolean | null;
  servicioVivo: boolean | null;
}): FallaUbicacion | null {
  if (p.gps === false) return 'gps_apagado';
  if (p.permiso === false) return 'sin_permiso';
  if (p.precisa === false) return 'aproximada';
  if (p.fondo === false) return 'mientras_se_usa';
  if (p.bateriaRestringida) return 'bateria_restringida';
  return p.servicioVivo === false ? 'servicio_muerto' : null;
}

/** Lo que tarda Driver en volver a armar el servicio al abrirse, con margen: antes no se dice nada. */
export const MARGEN_PRIMER_PLANO_MS = 10_000;

/**
 * C-SERVICIO-REVIVE (28 dic 2026): lo que la pantalla puede decir con honestidad. «Conectado» en el
 * servidor no basta: sin primer plano, con la pantalla apagada no sale la ubicación. `primerPlano` es lo
 * que dice Android; null (iPhone, web, compilación anterior) no acusa a nadie. `sinPrimerPlanoDesde` es
 * cuándo se vio por primera vez que faltaba.
 */
export function estadoConectado(p: {
  conectado: boolean;
  primerPlano: boolean | null;
  sinPrimerPlanoDesde: number | null;
  ahora: number;
}): 'desconectado' | 'conectado' | 'sin_primer_plano' {
  if (!p.conectado) return 'desconectado';
  if (p.primerPlano !== false || p.sinPrimerPlanoDesde === null) return 'conectado';
  const lleva = p.ahora - p.sinPrimerPlanoDesde;
  return lleva >= 0 && lleva < MARGEN_PRIMER_PLANO_MS ? 'conectado' : 'sin_primer_plano';
}

/** Quién puede levantar el servicio desde fuera de la pantalla (lo anota el lado nativo). */
const LEVANTADORES = ['aviso', 'pulso', 'encendido'] as const;
/** Por qué se cortó la ubicación o cómo volvió. El servidor guarda «origen/causa». */
export const CAUSAS_CORTE = [
  ...LEVANTADORES,
  'conductor',
  'gps',
  'permiso',
  'aproximada',
  'bateria',
  'negado',
  'internet',
] as const;
export type CausaCorte = (typeof CAUSAS_CORTE)[number];
const CAUSA_DE_FALLA: Record<FallaUbicacion, CausaCorte | null> = {
  gps_apagado: 'gps',
  sin_permiso: 'permiso',
  aproximada: 'aproximada',
  mientras_se_usa: 'permiso',
  bateria_restringida: 'bateria',
  servicio_muerto: null,
};

/**
 * La causa del corte que acaba de terminar, o null si no se sabe. Solo cuenta lo que pasó DESPUÉS del
 * último envío bueno (`desde`): lo de antes es de otro corte.
 */
export function causaDelCorte(p: {
  desde: number;
  falla: { cual: FallaUbicacion; en: number } | null;
  servicio: EstadoServicioUbicacion | null;
  appDelante: boolean;
  rearmadoEn: number | null;
  negadoEn: number | null;
  sinRedEn: number | null;
}): CausaCorte | null {
  const enElCorte = (en: number | null | undefined) => en != null && en >= p.desde;
  const deLaFalla = p.falla && enElCorte(p.falla.en) ? CAUSA_DE_FALLA[p.falla.cual] : null;
  if (deLaFalla) return deLaFalla;
  const por = LEVANTADORES.find((x) => x === p.servicio?.levantadoPor);
  if (por && p.servicio?.vivo && enElCorte(p.servicio.levantadoEn)) return por;
  if (enElCorte(p.rearmadoEn) || (p.appDelante && p.servicio?.vivo === false)) return 'conductor';
  if (enElCorte(p.negadoEn)) return 'negado';
  return enElCorte(p.sinRedEn) ? 'internet' : null;
}

/** El tope de precisión que admite el servidor, en metros (`puntoConPrecision` en operacion.ts). */
export const PRECISION_MAX_M = 100_000;

/**
 * ¿El servidor admite esta lectura? Una sola con un dato imposible tumba el lote entero, con la última
 * posición incluida: se aparta antes de juntarla. Sola tampoco servía: la rechaza igual.
 */
export function ubicacionAdmisible(p: {
  lat: number;
  lng: number;
  precision?: number | null;
}): boolean {
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return false;
  if (Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180) return false;
  return p.precision == null || (p.precision >= 0 && p.precision <= PRECISION_MAX_M);
}

/**
 * Las lecturas de un lote que van ANTES de la última y todavía no se usaron, en orden. Con el teléfono
 * reteniendo trabajos, varias llegan juntas: son el camino del viaje. Las que ya
 * salieron (o son más viejas que lo último que mandó la pantalla) no se repiten: sumarían de más.
 */
export function anterioresDelLote<T extends { timestamp: number }>(
  lecturas: readonly T[],
  ultimaUsada: number | null,
): T[] {
  return lecturas
    .slice(0, -1)
    .filter((l) => ultimaUsada === null || l.timestamp > ultimaUsada)
    .sort((a, b) => a.timestamp - b.timestamp);
}

/** Así empiezan todas las constancias, para poder contarlas en el registro de errores. */
export const PREFIJO_SERVICIO_NEGADO = 'servicio-ubicacion-negado';

/** Lo último que se quiso contar desde este teléfono: qué versión, qué día y si llegó. */
export type ConstanciaServicio = { version: string; dia: string; llego: boolean };

/**
 * ¿Se cuenta esta negativa? Una por teléfono y VERSIÓN, y nunca dos el mismo día: el registro de errores
 * guarda pocas filas y ahí viven los errores de verdad. Si no llegó, se prueba al día siguiente.
 */
export function tocaContarNegativa(
  antes: ConstanciaServicio | null,
  version: string,
  dia: string,
): boolean {
  if (!antes) return true;
  if (antes.dia === dia) return false;
  return antes.version !== version || !antes.llego;
}

/** El texto de la constancia: motivo, Android, modelo y lo que dijo el sistema, sin números de proceso. */
export function textoNegativa(p: {
  motivo: string;
  android: string;
  modelo: string;
  detalle: string | null;
}): string {
  const detalle = (p.detalle ?? '')
    .replace(/ProcessRecord\{[^}]*\}/g, 'ProcessRecord')
    .replace(/\b(uid|pid)\s*[=:]?\s*\d+/gi, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return `${PREFIJO_SERVICIO_NEGADO} ${p.motivo} · Android ${p.android} · ${p.modelo} · ${detalle}`.slice(
    0,
    400,
  );
}
