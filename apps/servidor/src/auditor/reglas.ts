/**
 * C-CAMILA-AUDITOR (26 dic 2026) — todos los países. Las reglas del auditor de Camila, etapa uno.
 * El diseño entero está en docs/CAMILA-AUDITOR.md. Camila no decide si su propio trabajo sirvió: lo
 * decide este módulo con registros que Camila no escribe. Solo lee las tablas de los demás y escribe
 * en las tres suyas, `auditor_asuntos`, `auditor_historial` y `auditor_avance`, desde escrituras.ts.
 *
 * Si cambia una regla, sube VERSION_REGLAS: dos cifras de reglas distintas no se comparan.
 */
export const VERSION_REGLAS = 1;

export const HORA = 3_600_000;
export const DIA = 24 * HORA;

/** Dos mensajes con esta distancia o más son de asuntos distintos. */
export const HORAS_ENTRE_ASUNTOS = 24;
/** Volver con el mismo tema dentro de estos días reabre el asunto. */
export const DIAS_REABRE = 14;
/** La primera vez repasa estos días, por partes. */
export const DIAS_REPASO = 30;
/** Un aviso que salió solo explica un mensaje suelto durante estas horas. */
export const HORAS_AVISO = 72;
/** El registro de conexiones empieza aquí: de antes no se sabe quién se conectaba. */
export const INICIO_CONEXIONES = Date.parse('2026-12-26T20:48:00Z');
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
export const estaResuelto = (e: Estado) => e === 'resuelto_confirmado' || e === 'resuelto_persona';

/** Por qué quedó en ese estado. El panel las dice en palabras. */
export type Razon =
  | 'senal_nueva'
  | 'dice_que_ya'
  | 'un_tema_de_varios'
  | 'falta_aprobacion'
  | 'caso_abierto'
  | 'ticket_abierto'
  | 'plazo_corre'
  | 'volvio_mismo_tema'
  | 'senal_contraria'
  | 'dice_que_sigue'
  | 'sin_respuesta'
  | 'sin_cuenta'
  | 'tema_sin_senal'
  | 'ya_estaba'
  | 'sin_historia'
  | 'sin_senal';

/** Las clases de señal. Es lo único que se guarda de cada una, con su tabla y su hora. */
export type Clase =
  | 'conexion'
  | 'rechazo_conexion'
  | 'oferta'
  | 'documento_aprobado'
  | 'documento_rechazado'
  | 'documento_subido'
  | 'documento_reemplazado'
  | 'vehiculo_aprobado'
  | 'bloqueo_levantado'
  | 'recarga_aprobada'
  | 'recarga_rechazada'
  | 'carga_equipo'
  | 'sesion'
  | 'correo_confirmado'
  | 'equipo_al_dia'
  | 'equipo_viejo'
  | 'palabras';

/**
 * Una señal guardada. `buena` confirma, `contraria` niega, `paso` es lo que hizo la persona y espera
 * aprobación, `antes` es lo que la hace nueva, `previa` es la que ya estaba y `no_cuenta` la que llegó
 * sin ser nueva. Nunca lleva el texto de la persona, su nombre ni su contacto.
 */
export type Evidencia = {
  tema: string;
  uso: 'buena' | 'contraria' | 'paso' | 'antes' | 'previa' | 'no_cuenta';
  clase: Clase;
  tabla: string;
  en: string;
};

/** La hora de la base («AAAA-MM-DD HH:MM:SS», UTC, a veces en ISO o con milésimas), al segundo. */
export function ms(hora: string | null | undefined): number | null {
  if (!hora) return null;
  const n = Date.parse(`${hora.slice(0, 19).replace(' ', 'T')}Z`);
  return Number.isFinite(n) ? n : null;
}
/** Al revés: como la guarda la base. */
export const aSql = (n: number) => new Date(n).toISOString().slice(0, 19).replace('T', ' ');
