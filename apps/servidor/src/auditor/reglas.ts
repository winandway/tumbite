/**
 * C-CAMILA-AUDITOR (26 dic 2026) — todos los países. Las reglas del auditor de Camila, etapa uno.
 * El diseño entero está en docs/CAMILA-AUDITOR.md. Camila no decide si su propio trabajo sirvió: lo
 * decide este módulo con registros que Camila no escribe. Solo lee las tablas de los demás y escribe
 * en las tres suyas, `auditor_asuntos`, `auditor_historial` y `auditor_avance`, desde escrituras.ts.
 *
 * Si cambia una regla, sube VERSION_REGLAS: dos cifras de reglas distintas no se comparan.
 */
export const VERSION_REGLAS = 8;

/**
 * La muestra que el equipo revisó a mano. Mientras esté vacía, o si un solo «resuelto» estaba mal, la
 * pantalla dice que las cifras están «en observación». No hay botón: se llena aquí, con un cambio de
 * código que trae la muestra revisada, y vale solo para las reglas con las que se sacó.
 */
export type MuestraRevisada = {
  reglas: number;
  revisada: string;
  asuntos: number;
  resueltosMal: number;
};
export const MUESTRA_REVISADA: MuestraRevisada | null = null;
export const enObservacion = (m: MuestraRevisada | null) =>
  !m || m.reglas !== VERSION_REGLAS || m.asuntos < 1 || m.resueltosMal > 0;

export const HORA = 3_600_000;
export const DIA = 24 * HORA;

/** Dos mensajes con esta distancia o más son de asuntos distintos. */
export const HORAS_ENTRE_ASUNTOS = 24;
/** Lo que la persona escriba dentro de estos días todavía puede quitar la confirmación. */
export const DIAS_REABRE = 14;
/** La primera vez repasa estos días, por partes. */
export const DIAS_REPASO = 30;
/** Un aviso que salió solo explica un mensaje suelto durante estas horas. */
export const HORAS_AVISO = 72;
/** Un asunto con un caso abierto se sigue mirando sin fecha de fin. */
export const SIN_FECHA_FIN = '9999-12-31 23:59:59';

export const ESTADOS = [
  'resuelto_confirmado',
  'resuelto_persona',
  'parcial',
  'pendiente',
  'sin_evidencia',
  'reabierto',
  'fallido',
] as const;
export type Estado = (typeof ESTADOS)[number];
export const esEstado = (x: string): x is Estado => (ESTADOS as readonly string[]).includes(x);

/** Por qué quedó en ese estado. El panel las dice en palabras. */
export type Razon =
  | 'con_constancia'
  | 'dice_que_ya'
  | 'un_tema_de_varios'
  | 'queda_algo'
  | 'falta_aprobacion'
  | 'caso_abierto'
  | 'ticket_abierto'
  | 'plazo_corre'
  | 'volvio_mismo_tema'
  | 'volvio_a_reclamar'
  | 'senal_contraria'
  | 'dice_que_sigue'
  | 'sigue_sin_atender'
  | 'sigue_rechazado'
  | 'se_atendio_tarde'
  | 'escribio_despues'
  | 'sin_respuesta'
  | 'sin_cuenta'
  | 'tema_sin_senal'
  | 'reclamo_no_claro'
  | 'sin_antes'
  | 'sin_despues'
  | 'otra_cosa'
  /** Solo saludos, gracias o emojis: no es un asunto y no entra en ningún número. */
  | 'solo_cortesia'
  | 'no_se_pudo_medir';

/** Las clases de señal. Es lo único que se guarda de cada una, con su tabla y su hora. */
export type Clase =
  | 'conexion'
  | 'rechazo_conexion'
  | 'documento_subido'
  | 'documento_aprobado'
  | 'documento_rechazado'
  | 'recarga_pedida'
  | 'recarga_aprobada'
  | 'recarga_rechazada'
  | 'palabras';

/**
 * Una señal guardada. `antes` es la constancia de que estaba mal, `buena` el hecho que lo arregló,
 * `contraria` niega, `paso` es lo que hizo la persona y espera aprobación, y `no_cuenta` el hecho que no
 * alcanzó para confirmar. Nunca lleva el texto de la persona, su nombre ni su contacto.
 */
export type Evidencia = {
  tema: string;
  uso: 'antes' | 'buena' | 'contraria' | 'paso' | 'no_cuenta';
  clase: Clase;
  tabla: string;
  en: string;
  /** Qué papel es, si es uno: su tipo, como lo guarda la base. */
  tipo?: string;
};

/** La evidencia guardada. Si no se puede leer, ninguna. */
export function leerEvidencia(texto: string): Evidencia[] {
  try {
    const x = JSON.parse(texto) as unknown;
    return Array.isArray(x)
      ? (x as unknown[]).filter((e): e is Evidencia => typeof e === 'object' && e !== null)
      : [];
  } catch {
    return [];
  }
}

/** La hora de la base («AAAA-MM-DD HH:MM:SS», UTC, a veces en ISO o con milésimas), al segundo. */
export function ms(hora: string | null | undefined): number | null {
  if (!hora) return null;
  const n = Date.parse(`${hora.slice(0, 19).replace(' ', 'T')}Z`);
  return Number.isFinite(n) ? n : null;
}
/** Al revés: como la guarda la base. */
export const aSql = (n: number) => new Date(n).toISOString().slice(0, 19).replace('T', ' ');
