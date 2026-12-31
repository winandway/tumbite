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
 * su id. Cada fila se valida sola: una mala se descarta y se dice cuál fue, las buenas se guardan.
 *
 * PURGA: las dos tablas guardan noventa días. La limpieza diaria del reloj (la que ya existe, una vez
 * al día) borra lo más viejo, con tope de filas por pasada y por tabla (`PURGA_BITACORA_CORTES`).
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
/** Cuántos días se guarda la bitácora y cuántas filas, como mucho, mira y borra una pasada por tabla. */
export const DIAS_BITACORA_CORTES = 90;
export const PURGA_FILAS_POR_PASADA = 5_000;
/**
 * De la muerte del proceso se guarda solo la razón, y solo si es un nombre de código (los de
 * `ApplicationExitInfo.REASON_*` en minúsculas). El detalle que da Android es texto libre y puede
 * nombrar otra app: no se recibe ni se guarda.
 */
const RAZON_DE_MUERTE = /^[a-z0-9_]{1,40}$/;

/**
 * La purga de una tabla: mira solo las `tope` filas más viejas (por rowid, que crece con la llegada;
 * sin índice de fecha y sin recorrer la tabla) y borra las que pasaron de los noventa días.
 * PRESUPUESTO: como mucho `tope` filas leídas y `tope` borradas por tabla y por día.
 */
export const sqlPurgaBitacora = (
  tabla: 'ubicacion_cortes' | 'conexion_sesiones',
  tope = PURGA_FILAS_POR_PASADA,
) =>
  `DELETE FROM ${tabla} WHERE rowid IN (SELECT rowid FROM ${tabla} ORDER BY rowid LIMIT ${tope})
     AND recibido_en < datetime('now', '-${DIAS_BITACORA_CORTES} days')`;
export const PURGA_BITACORA_CORTES = [
  sqlPurgaBitacora('ubicacion_cortes'),
  sqlPurgaBitacora('conexion_sesiones'),
] as const;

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
  // Lo que hasta el 30 dic 2026 se perdía sin anotarse. Una app que no los manda cuenta cero, y un valor
  // que no se entiende tampoco tumba la fila.
  vieja: cuenta.catch(0).default(0),
  acuse: cuenta.catch(0).default(0),
  sesion: cuenta.catch(0).default(0),
});
const ficha = {
  marca: corto(40),
  modelo: corto(60),
  android: corto(12),
  version: corto(20),
  motor: z.enum(MOTORES_RASTREO),
};
/**
 * C-RESCATE-GPS: lo que pasó DENTRO del corte (rescates del GPS del sistema, contactos con posición vieja,
 * fallos con la red sin salida o bloqueada para Driver). Va dentro de `antes`, sin columna nueva. Lo que
 * no se entiende se ignora: nunca tumba el corte.
 */
const veces = cuenta.optional().catch(undefined);
const durante = z.object({
  rescates: veces,
  rescatesFallidos: veces,
  contactos: veces,
  avisosRed: veces,
  sinSalida: veces,
  bloqueada: veces,
  // C-ENTREGA-EN-BLOQUE, en segundos: lo más que Driver estuvo sin ejecutar nada, lo que durmió el
  // procesador y la edad de la lectura más atrasada al llegar. Dicen QUIÉN calló al teléfono.
  silencioS: veces,
  dormidoS: veces,
  atrasoS: veces,
  // C-MODO-DESPIERTO, en segundos: lo que duró tomado el candado del experimento dentro del corte; y,
  // desde el corte anterior, cuánto esperó libre y sin cargar y cuántos puntos de batería gastó en eso.
  retenidoS: veces,
  esperaS: veces,
  esperaPct: veces,
  // C-BURBUJA-DRIVER: los envíos sin respuesta del corte, contados por la clase del fallo.
  clase: z
    .object({ dns: veces, rechazada: veces, tls: veces, tiempo: veces, otra: veces })
    .optional()
    .catch(undefined),
});
/** C-MODO-DESPIERTO: en qué grupo del experimento iba el teléfono. Sin experimento, falta. */
const GRUPOS_DESPIERTO = ['despierto', 'control'] as const;
/** C-BURBUJA-DRIVER: cómo iba la burbuja al cortarse. Sin experimento, falta. */
const ESTADOS_BURBUJA = ['visible', 'oculta', 'sin_permiso', 'control'] as const;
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
    redValidada: z.boolean().optional().catch(undefined),
    redBloqueada: z.boolean().optional().catch(undefined),
    prueba: z.enum(GRUPOS_DESPIERTO).optional().catch(undefined),
    burbuja: z.enum(ESTADOS_BURBUJA).optional().catch(undefined),
    durante: durante.optional().catch(undefined),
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
      // Lo que no sea un nombre de código queda «desconocida»: nunca se guarda texto libre.
      razon: z.string().regex(RAZON_DE_MUERTE).catch('desconocida'),
      importancia: z.number().int().min(0).max(2000),
      en: hora,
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
/**
 * El sobre: solo se mira cuántas filas trae. Cada fila se valida sola al guardar, para que una mala
 * (un reloj atrasado, un corte de más de siete días) no tumbe a las demás.
 */
export const esquemaBitacoraCortes = z.object({
  cortes: z.array(z.unknown()).max(MAX_CORTES_POR_ENVIO).default([]),
  sesiones: z.array(z.unknown()).max(MAX_SESIONES_POR_ENVIO).default([]),
});
type Envio = z.infer<typeof esquemaBitacoraCortes>;

/** Parte las filas en buenas y malas. De una mala se rescata el id, si se puede leer. */
function separar<T>(filas: unknown[], esquema: z.ZodType<T>) {
  const buenas: T[] = [];
  const descartados: string[] = [];
  let sinLeer = 0;
  for (const fila of filas) {
    const r = esquema.safeParse(fila);
    if (r.success) {
      buenas.push(r.data);
      continue;
    }
    const suyo = id.safeParse((fila as { id?: unknown } | null)?.id);
    if (suyo.success) descartados.push(suyo.data);
    else sinLeer++;
  }
  return { buenas, descartados, sinLeer };
}

const texto = (ms: number | null | undefined) =>
  ms == null ? null : new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
const bit = (b: boolean | undefined) => (b == null ? null : Number(b));

/**
 * C-MODO-DESPIERTO: la conexión no tiene dónde guardar el grupo del experimento sin una columna nueva, así
 * que va pegado al motor («nuevo_despierto», «nuevo_control»). Sin experimento, el motor de siempre. Quien
 * cuente conexiones del motor nuevo mientras esté encendido busca `motor LIKE 'nuevo%'`.
 */
const motorConGrupo = (motor: string, grupo: string | undefined) =>
  motor === 'nuevo' && grupo ? `${motor}_${grupo}` : motor;

const SQL_CORTE = `INSERT OR IGNORE INTO ubicacion_cortes (
    usuario_id, id, sesion_id, inicio_en, fin_en, duracion_s, origen, causa, motor, con_viaje,
    lecturas, envios_buenos, f_sin_red, f_tiempo, f_5xx, f_429, f_4xx, f_vieja, f_acuse, f_sesion, ultima_lectura_en,
    v_pantalla, v_reposo, v_reposo_ligero, v_cargando, v_red, v_bateria, v_ahorro, v_exenta,
    v_permiso_fondo, v_grupo_uso, v_restringida, v_servicio, v_primer_plano, a_primer_plano, antes,
    muerte_razon, muerte_importancia, muerte_en, muerte_senal,
    marca, modelo, android, version)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
const SQL_SESION = `INSERT OR IGNORE INTO conexion_sesiones (
    usuario_id, id, conectado_en, desconectado_en, ultima_actividad_en, cierre, motor,
    lecturas, envios_buenos, f_sin_red, f_tiempo, f_5xx, f_429, f_4xx, f_vieja, f_acuse, f_sesion, cortes,
    c_exenta, c_restringida, d_exenta, d_restringida,
    marca, modelo, android, version)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

/**
 * Guarda lo que mandó el teléfono, fila por fila. Devuelve:
 * - `recibidos`: los ids tomados (guardados, repetidos y los que pasaron del tope del día, que no se
 *   guardan pero tampoco vuelven);
 * - `descartados`: los ids de las filas imposibles, que no se guardan;
 * - `sinLeer`: cuántas filas ni siquiera traían un id legible.
 * Con un 200 el teléfono suelta TODO lo que mandó: nada de esto vuelve.
 */
export async function guardarBitacoraCortes(
  db: D1Database,
  usuarioId: string,
  d: Envio,
): Promise<{
  recibidos: string[];
  descartados: string[];
  sinLeer: number;
  guardados: number;
  sinCupo: number;
}> {
  const deCortes = separar(d.cortes, corte);
  const deSesiones = separar(d.sesiones, sesion);
  const recibidos = [...deCortes.buenas.map((x) => x.id), ...deSesiones.buenas.map((x) => x.id)];
  const descartados = [...deCortes.descartados, ...deSesiones.descartados];
  const sinLeer = deCortes.sinLeer + deSesiones.sinLeer;
  if (!recibidos.length) return { recibidos, descartados, sinLeer, guardados: 0, sinCupo: 0 };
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
  const cortes = deCortes.buenas.slice(0, Math.max(0, MAX_CORTES_AL_DIA - (hoy?.cortes ?? 0)));
  const sesiones = deSesiones.buenas.slice(
    0,
    Math.max(0, MAX_SESIONES_AL_DIA - (hoy?.sesiones ?? 0)),
  );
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
          c.tramo.vieja,
          c.tramo.acuse,
          c.tramo.sesion,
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
          motorConGrupo(s.motor, s.alDesconectar?.prueba),
          s.total.lecturas,
          s.total.enviosBuenos,
          s.total.sinRed,
          s.total.tiempoAgotado,
          s.total.error5xx,
          s.total.error429,
          s.total.descartado4xx,
          s.total.vieja,
          s.total.acuse,
          s.total.sesion,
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
  return { recibidos, descartados, sinLeer, guardados, sinCupo };
}
