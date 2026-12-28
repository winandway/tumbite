import { z } from 'zod';

/**
 * C-BITACORA-CORTES (28 dic 2026, Gerencia por orden de Richard) — todos los países · servidor.
 *
 * La historia de los cortes de ubicación de Driver, con su causa, y de las sesiones de conexión. Sirve
 * para ver a distancia por qué se corta el rastreo en teléfonos que no tenemos en la mano, y para
 * comparar el motor viejo con el nuevo (cortes por cada cien horas de conexión, por marca y por causa).
 *
 * PRESUPUESTO DE ESCRITURAS: una fila por corte y una por conexión, nunca más. La ruta es idempotente
 * (el id lo pone el teléfono; repetir el envío no escribe) y cada conductor tiene un tope por día: lo
 * que pase del tope se da por recibido y no se guarda. SIN ubicación y sin datos de la persona: solo
 * su id.
 */

/**
 * Las listas cerradas, escritas aquí: el servidor no depende de la app para saber qué acepta. Son las
 * causas del informe del corte de siempre, las que solo se saben mirando el teléfono y las del motor
 * nativo. Una causa que esta lista todavía no tiene NO tumba el corte: se guarda sin causa.
 */
export const CAUSAS_BITACORA = [
  'aviso',
  'pulso',
  'encendido',
  'conductor',
  'gps',
  'permiso',
  'aproximada',
  'bateria',
  'mientras_se_usa',
  'negado',
  'internet',
  'primer_plano_quitado',
  'sesion_terminada',
  'permiso_quitado',
  'gps_apagado',
  'proceso_muerto',
  'servicio_detenido',
  'envio_fallo',
  'sin_lecturas',
] as const;
export const MOTORES_RASTREO = ['viejo', 'nuevo'] as const;
export const CIERRES_DE_SESION = ['desconectado', 'sin_cerrar', 'sesion_terminada'] as const;
export const MAX_CORTES_POR_ENVIO = 10;
export const MAX_SESIONES_POR_ENVIO = 5;
export const MAX_CORTES_AL_DIA = 150;
export const MAX_SESIONES_AL_DIA = 40;

const id = z
  .string()
  .min(6)
  .max(40)
  .regex(/^[A-Za-z0-9_-]+$/);
/** Una hora del reloj del teléfono, en milisegundos. */
const hora = z.number().int().min(1_600_000_000_000).max(4_200_000_000_000);
const cuenta = z.number().int().min(0).max(1_000_000);
const corto = (n: number) =>
  z
    .string()
    .max(200)
    .transform((s) => s.slice(0, n));
const contadores = z.object({
  lecturas: cuenta,
  enviosBuenos: cuenta,
  sinRed: cuenta,
  tiempoAgotado: cuenta,
  error5xx: cuenta,
  error429: cuenta,
  descartado4xx: cuenta,
});
const ficha = {
  marca: corto(40),
  modelo: corto(60),
  android: corto(12),
  version: corto(20),
  motor: z.enum(MOTORES_RASTREO),
};
/** Lo que no se pudo leer, falta. Una clave que no conocemos se ignora. */
const telefono = z
  .object({
    pantalla: z.boolean().optional(),
    reposo: z.boolean().optional(),
    reposoLigero: z.boolean().optional(),
    cargando: z.boolean().optional(),
    red: z.enum(['wifi', 'datos', 'otra', 'ninguna']).optional(),
    bateria: z.number().int().min(0).max(100).optional(),
    ahorro: z.boolean().optional(),
    exenta: z.boolean().optional(),
    permisoFondo: z.boolean().optional(),
    grupoUso: z.number().int().min(0).max(100).optional(),
    restringida: z.boolean().optional(),
    servicio: z.boolean().optional(),
    primerPlano: z.boolean().optional(),
  })
  .nullable();
const corte = z.object({
  id,
  sesionId: id.nullable(),
  inicio: hora,
  fin: hora,
  s: z.number().int().min(1).max(604_800),
  origen: z.enum(['tarea', 'pantalla', 'arranque']),
  // Una causa que este servidor todavía no conoce no tumba el corte: queda sin causa.
  causa: z.enum(CAUSAS_BITACORA).nullable().catch(null),
  conViaje: z.boolean(),
  tramo: contadores,
  ultimaLecturaEn: hora.nullable(),
  alVolver: telefono,
  antes: telefono,
  muerte: z
    .object({
      razon: corto(40),
      importancia: z.number().int().min(0).max(2000),
      en: hora,
      detalle: corto(80).optional(),
      senal: z.number().int().min(-100_000).max(100_000).optional(),
    })
    .nullable(),
  ...ficha,
});
const sesion = z.object({
  id,
  conectadoEn: hora,
  desconectadoEn: hora.nullable(),
  ultimaActividadEn: hora.nullable(),
  cierre: z.enum(CIERRES_DE_SESION),
  total: contadores,
  cortes: cuenta,
  // El teléfono al conectarse y al desconectarse: con el de cada corte dice si perdió la exención de
  // batería (o quedó «Restringida») DESPUÉS de conectarse. Un teléfono que no lo manda, queda vacío.
  alConectar: telefono.optional().default(null),
  alDesconectar: telefono.optional().default(null),
  ...ficha,
});
export const esquemaBitacoraCortes = z.object({
  cortes: z.array(corte).max(MAX_CORTES_POR_ENVIO).default([]),
  sesiones: z.array(sesion).max(MAX_SESIONES_POR_ENVIO).default([]),
});
type Envio = z.infer<typeof esquemaBitacoraCortes>;

const texto = (ms: number | null | undefined) =>
  ms == null ? null : new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
const bit = (b: boolean | undefined) => (b == null ? null : Number(b));

const SQL_CORTE = `INSERT OR IGNORE INTO ubicacion_cortes (
    usuario_id, id, sesion_id, inicio_en, fin_en, duracion_s, origen, causa, motor, con_viaje,
    lecturas, envios_buenos, f_sin_red, f_tiempo, f_5xx, f_429, f_4xx, ultima_lectura_en,
    v_pantalla, v_reposo, v_reposo_ligero, v_cargando, v_red, v_bateria, v_ahorro, v_exenta,
    v_permiso_fondo, v_grupo_uso, v_restringida, v_servicio, v_primer_plano, a_primer_plano, antes,
    muerte_razon, muerte_importancia, muerte_en, muerte_detalle, muerte_senal,
    marca, modelo, android, version)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
const SQL_SESION = `INSERT OR IGNORE INTO conexion_sesiones (
    usuario_id, id, conectado_en, desconectado_en, ultima_actividad_en, cierre, motor,
    lecturas, envios_buenos, f_sin_red, f_tiempo, f_5xx, f_429, f_4xx, cortes,
    c_exenta, c_restringida, d_exenta, d_restringida,
    marca, modelo, android, version)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

/**
 * Guarda lo que mandó el teléfono. Devuelve los ids que el teléfono ya puede soltar: los guardados,
 * los repetidos y los que pasaron del tope del día (esos no se guardan, pero tampoco vuelven).
 */
export async function guardarBitacoraCortes(
  db: D1Database,
  usuarioId: string,
  d: Envio,
): Promise<{ recibidos: string[]; guardados: number; sinCupo: number }> {
  const recibidos = [...d.cortes.map((c) => c.id), ...d.sesiones.map((s) => s.id)];
  if (!recibidos.length) return { recibidos, guardados: 0, sinCupo: 0 };
  // Una sola lectura: cuántas filas lleva hoy este conductor en cada tabla.
  const hoy = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM ubicacion_cortes
           WHERE usuario_id = ?1 AND recibido_en > datetime('now', '-1 day')) AS cortes,
         (SELECT COUNT(*) FROM conexion_sesiones
           WHERE usuario_id = ?1 AND recibido_en > datetime('now', '-1 day')) AS sesiones`,
    )
    .bind(usuarioId)
    .first<{ cortes: number; sesiones: number }>();
  const cortes = d.cortes.slice(0, Math.max(0, MAX_CORTES_AL_DIA - (hoy?.cortes ?? 0)));
  const sesiones = d.sesiones.slice(0, Math.max(0, MAX_SESIONES_AL_DIA - (hoy?.sesiones ?? 0)));
  const sinCupo = recibidos.length - cortes.length - sesiones.length;
  const sentencias = [
    ...cortes.map((c) =>
      db
        .prepare(SQL_CORTE)
        .bind(
          usuarioId,
          c.id,
          c.sesionId,
          texto(c.inicio),
          texto(c.fin),
          c.s,
          c.origen,
          c.causa,
          c.motor,
          Number(c.conViaje),
          c.tramo.lecturas,
          c.tramo.enviosBuenos,
          c.tramo.sinRed,
          c.tramo.tiempoAgotado,
          c.tramo.error5xx,
          c.tramo.error429,
          c.tramo.descartado4xx,
          texto(c.ultimaLecturaEn),
          bit(c.alVolver?.pantalla),
          bit(c.alVolver?.reposo),
          bit(c.alVolver?.reposoLigero),
          bit(c.alVolver?.cargando),
          c.alVolver?.red ?? null,
          c.alVolver?.bateria ?? null,
          bit(c.alVolver?.ahorro),
          bit(c.alVolver?.exenta),
          bit(c.alVolver?.permisoFondo),
          c.alVolver?.grupoUso ?? null,
          bit(c.alVolver?.restringida),
          bit(c.alVolver?.servicio),
          bit(c.alVolver?.primerPlano),
          bit(c.antes?.primerPlano),
          c.antes ? JSON.stringify(c.antes) : null,
          c.muerte?.razon ?? null,
          c.muerte?.importancia ?? null,
          texto(c.muerte?.en),
          c.muerte?.detalle ?? null,
          c.muerte?.senal ?? null,
          c.marca,
          c.modelo,
          c.android,
          c.version,
        ),
    ),
    ...sesiones.map((s) =>
      db
        .prepare(SQL_SESION)
        .bind(
          usuarioId,
          s.id,
          texto(s.conectadoEn),
          texto(s.desconectadoEn),
          texto(s.ultimaActividadEn),
          s.cierre,
          s.motor,
          s.total.lecturas,
          s.total.enviosBuenos,
          s.total.sinRed,
          s.total.tiempoAgotado,
          s.total.error5xx,
          s.total.error429,
          s.total.descartado4xx,
          s.cortes,
          bit(s.alConectar?.exenta),
          bit(s.alConectar?.restringida),
          bit(s.alDesconectar?.exenta),
          bit(s.alDesconectar?.restringida),
          s.marca,
          s.modelo,
          s.android,
          s.version,
        ),
    ),
  ];
  let guardados = 0;
  if (sentencias.length) {
    const r = await db.batch(sentencias);
    guardados = r.reduce((n, x) => n + (x.meta?.changes ?? 0), 0);
  }
  return { recibidos, guardados, sinCupo };
}
