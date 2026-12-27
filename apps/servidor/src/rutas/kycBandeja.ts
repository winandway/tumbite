import { puedeTrabajarSql } from '../aprobadosNoElegibles';
import { CONFIANZA_VERDE, lecturaGuardadaConFecha } from '../verificacionIa';
import {
  claseDePaso,
  pideReversoDocumento,
  textoPlano,
  TOPE_CONTADOR_SIN_ENVIAR,
  type PasoVerificacion,
} from '@tumbite/compartido';
import { politicaDesdeConfig } from '../plazoPapeles';
import { zonaRealSql } from '../cuentaPais';
import { CON_FOTO_PEDIDA, FOTOS_PEDIDAS_EN_COLA_SQL } from '../fotosPedidas';
import { sqlPlano } from '../buscadorSql';
import { sqlFiltroCuentas } from './cuentaPrueba';
import type { GrupoFlota } from '@tumbite/compartido';
import {
  type ZonaLugar,
  condicionZonaLugar,
  tieneVehiculoDeGrupoSql,
} from '../flotaVerificaciones';
import { patronLike } from '../limitesD1';

/**
 * C-VERIFICACIONES-BANDEJA (22 nov 2026, Gerencia: «está mal organizada… un arreglo serio,
 * profesional») — todos los países. La bandeja de Verificaciones del superadmin trae, en UNA consulta
 * por página, todo lo que la fila necesita: la miniatura, el ID del conductor, la zona, cuánto lleva
 * esperando, si la cuenta es de prueba y el resumen de la comprobación automática de CADA foto.
 *
 * Mirar no escribe. La comprobación automática nunca aprueba ni rechaza aquí: solo se muestra lo que
 * dijo, para que decida una persona.
 */

/**
 * Las pestañas de la bandeja. «sin_enviar» (C-VERIFICACIONES-SIN-ENVIAR) no sale de la tabla de
 * verificaciones: son las cuentas que se registraron y todavía no mandaron sus fotos.
 */
/**
 * C-KYC-UN-SOLO-LUGAR (6 dic 2026, Richard: «cuando yo le dé a ese filtro, todo el tiempo voy a andar
 * allí… muy confuso») — todos los países. Cada persona está en UNA sola pestaña, según su estado real:
 * C-DOS-BANDEJAS (17 dic 2026, Richard: «cuando alguien llama diciendo "verifica a la persona que se
 *   acaba de registrar", no la encuentro»): la cola se parte en dos, y una persona NUNCA sale en las dos.
 * - «cuentas_nuevas» (la de primera, la del día a día): quien todavía no ha tenido su primera habilitación
 *   completa para trabajar (`NUEVA_SQL`); cualquier pendiente suyo está aquí. Lo más nuevo arriba.
 * - «por_revisar» («Documentos por revisar»): solo quien YA trabajaba y subió un documento suelto
 *   después: inspección, seguro, la foto nueva de la moto. Lo más nuevo arriba, con su fecha.
 * - «pueden_trabajar»: nada por revisar y la regla única (`quienesPuedenTrabajar`) dice que puede.
 * - «no_pueden»: nada por revisar, identidad aprobada, y todavía no puede (le falta algo suyo).
 * - «rechazado» y «sin_enviar», como antes, sin quien tenga algo por revisar.
 */
export const ESTADOS_BANDEJA = [
  'cuentas_nuevas',
  'por_revisar',
  'esperando_conductor',
  'pueden_trabajar',
  'no_pueden',
  'rechazado',
  'sin_enviar',
] as const;
export type EstadoBandeja = (typeof ESTADOS_BANDEJA)[number];
/** Los nombres viejos (un enlace o una preferencia guardada) caen en su pestaña nueva. */
const ESTADOS_VIEJOS: Readonly<Record<string, EstadoBandeja>> = {
  pendiente: 'cuentas_nuevas',
  le_falta_algo: 'por_revisar',
  aprobado: 'pueden_trabajar',
};
export const leerEstadoBandeja = (v: string | undefined | null): EstadoBandeja =>
  (ESTADOS_BANDEJA as readonly string[]).includes(v ?? '')
    ? (v as EstadoBandeja)
    : (new Map(Object.entries(ESTADOS_VIEJOS)).get(v ?? '') ?? 'cuentas_nuevas');

/** Filas por página. */
export const POR_PAGINA_BANDEJA = 50;

/** Las fotos de la verificación que se resumen en la fila, en el orden en que se muestran. */
export const PIEZAS_BANDEJA = ['doc_frente', 'doc_reverso', 'selfie', 'local'] as const;
export type PiezaBandeja = (typeof PIEZAS_BANDEJA)[number];

/** El tono del sistema de diseño del panel (verde hecho, ámbar pendiente, gris apagado). */
export type TonoComprobacion = 'hecho' | 'pendiente' | 'apagado' | 'problema';

/**
 * Por qué, en una palabra que el panel traduce: «cuadra» (verde), «otra_clase», «vencido»,
 * «ilegible», «foto_de_foto», «confianza_baja», «repetir» (el equipo la pidió de nuevo), «a_mano»
 * (no hubo comprobación automática), y para el local «cerca» o «lejos».
 */
export type MotivoComprobacion =
  | 'cuadra'
  | 'otra_clase'
  | 'vencido'
  | 'ilegible'
  | 'foto_de_foto'
  | 'confianza_baja'
  | 'repetir'
  | 'a_mano'
  | 'cerca'
  | 'lejos'
  // C-MERCHANT-POR-FOTO: la foto de un negocio, decidida con su botón o por revisar (nunca «a mano»).
  | 'aprobada'
  | 'por_revisar'
  // C-FOTO-ESTADO-REAL: la verificación se rechazó (rojo) o la foto obligatoria no llegó (ámbar).
  | 'rechazada'
  | 'falta';

export type Comprobacion = {
  pieza: PiezaBandeja;
  tono: TonoComprobacion;
  motivo: MotivoComprobacion;
  /** Lo que la comprobación cree que se ve (solo si no coincide con lo pedido). */
  clase?: string;
};

type FilaFotoIa = {
  paso: string;
  clave: string;
  estado: string;
  color: string;
  clase: string;
  lectura: string;
};

type Lectura = {
  clase?: string;
  legible?: boolean;
  vencido?: string;
  fotoDeOtraFoto?: boolean;
};

const leer = (s: string | null | undefined): Lectura | null => {
  if (!s) return null;
  try {
    const x = JSON.parse(s) as unknown;
    // C-VENCIDO-POR-FECHA: el «vencido» guardado que contradice su propia fecha se corrige al mostrarlo.
    return x && typeof x === 'object'
      ? (lecturaGuardadaConFecha(x as Record<string, unknown>) as Lectura)
      : null;
  } catch {
    return null;
  }
};

const PASO_DE_PIEZA = new Map<PiezaBandeja, PasoVerificacion>([
  ['doc_frente', 'doc_frente'],
  ['doc_reverso', 'doc_reverso'],
  ['selfie', 'cara'],
]);

/**
 * El resumen de UNA foto, como lo ve la fila. Pura (lleva su prueba). La comprobación automática
 * adelanta: verde si todo cuadra; ámbar si hay duda (rojo de la comprobación también es duda, porque
 * nunca decide sola); gris si no hubo comprobación y la mira una persona.
 */
export function resumenComprobacion(
  pieza: PiezaBandeja,
  foto: Pick<FilaFotoIa, 'estado' | 'color' | 'clase' | 'lectura'> | null,
  local?: { distanciaM: number | null; lejos: boolean },
): Comprobacion {
  if (pieza === 'local') {
    if (local?.lejos) return { pieza, tono: 'pendiente', motivo: 'lejos' };
    if (local?.distanciaM != null) return { pieza, tono: 'hecho', motivo: 'cerca' };
    return { pieza, tono: 'apagado', motivo: 'a_mano' };
  }
  if (!foto || foto.color === 'sin_ia') return { pieza, tono: 'apagado', motivo: 'a_mano' };
  if (foto.estado === 'repetir') return { pieza, tono: 'pendiente', motivo: 'repetir' };
  if (foto.color === 'verde') return { pieza, tono: 'hecho', motivo: 'cuadra' };
  const l = leer(foto.lectura);
  const paso = PASO_DE_PIEZA.get(pieza);
  const clase = l?.clase ?? foto.clase;
  if (paso && clase && clase !== claseDePaso(paso))
    return { pieza, tono: 'pendiente', motivo: 'otra_clase', clase };
  if (l?.vencido === 'si') return { pieza, tono: 'pendiente', motivo: 'vencido' };
  if (l && l.legible === false) return { pieza, tono: 'pendiente', motivo: 'ilegible' };
  if (l?.fotoDeOtraFoto) return { pieza, tono: 'pendiente', motivo: 'foto_de_foto' };
  return { pieza, tono: 'pendiente', motivo: 'confianza_baja' };
}

/** La comparación de la cara en vivo con la foto del documento, en el mismo código de colores. */
export function resumenCara(
  resultado: string | null | undefined,
): { resultado: string; tono: TonoComprobacion } | null {
  if (!resultado) return null;
  if (resultado === 'misma') return { resultado, tono: 'hecho' };
  if (resultado === 'dudoso' || resultado === 'distinta') return { resultado, tono: 'pendiente' };
  return { resultado, tono: 'apagado' };
}

/** «%» y «_» se buscan tal cual (no como comodines). */

/** Solo los dígitos del teléfono de la cuenta (alias `u`). */
const TELEFONO_U =
  "replace(replace(replace(replace(replace(COALESCE(u.telefono, ''), ' ', ''), '-', ''), '(', ''), ')', ''), '+', '')";

/**
 * La zona de la persona: la del restaurante si es dueña de uno; si no, la real del conductor (nunca
 * el valor por defecto de la tabla), y si no hay, la de su cuenta.
 */
export const ZONA_BANDEJA_SQL = `CASE WHEN u.rol = 'restaurante' THEN COALESCE(rs.zona_id, u.zona_id) ELSE ${zonaRealSql('d', 'u')} END`;

/**
 * La búsqueda de la bandeja: por nombre (sin acentos ni mayúsculas), ID del conductor (también uno
 * viejo, con o sin «#»), correo, teléfono (sus dígitos), zona (nombre o código), restaurante o el id
 * de la cuenta. Todo «contiene»: la tabla de verificaciones es chica (una fila por persona) y la
 * consulta ya va acotada por la pestaña.
 */
export function condicionBusqueda(
  entrada: string,
  /** La columna con el id de la persona («u.id» en la pestaña «Sin enviar»). */
  persona = 'k.usuario_id',
): { sql: string; valores: string[] } | null {
  const texto = entrada.replace(/\s+/g, ' ').trim().slice(0, 80).replace(/^#\s*/, '');
  if (!texto) return null;
  // C-LIMITES-D1: cada patrón a la medida de los 50 bytes de D1 (un texto largo respondía 500).
  const plano = patronLike(textoPlano(texto), 'contiene');
  const mayus = patronLike(texto.toUpperCase(), 'contiene');
  const partes = [
    `${sqlPlano('u.nombre')} LIKE ? ESCAPE '\\'`,
    `${sqlPlano("COALESCE(rs.nombre, '')")} LIKE ? ESCAPE '\\'`,
    `${sqlPlano("COALESCE(z.nombre, '')")} LIKE ? ESCAPE '\\'`,
    `lower(u.correo) LIKE ? ESCAPE '\\'`,
    `upper(COALESCE(d.codigo, '')) LIKE ? ESCAPE '\\'`,
    `upper(COALESCE(${ZONA_BANDEJA_SQL}, '')) LIKE ? ESCAPE '\\'`,
    `${persona} IN (SELECT usuario_id FROM codigos_repartidor_anteriores WHERE upper(codigo) LIKE ? ESCAPE '\\')`,
    `${persona} = ?`,
  ];
  const valores = [
    plano,
    plano,
    plano,
    patronLike(texto.toLowerCase(), 'contiene'),
    mayus,
    mayus,
    mayus,
    texto,
  ];
  const digitos = texto.replace(/\D/g, '');
  if (digitos.length >= 3 && /^[\d\s().+-]+$/.test(texto)) {
    partes.push(`${TELEFONO_U} LIKE ?`);
    valores.push(patronLike(digitos, 'contiene', { escapar: false }));
  }
  return { sql: `(${partes.join(' OR ')})`, valores };
}

export const ORDENES_BANDEJA = ['espera', 'nuevo', 'cerca'] as const;
export type OrdenBandeja = (typeof ORDENES_BANDEJA)[number];
/** El orden pedido; lo desconocido cae en «nuevo»: C-DOS-BANDEJAS, lo más nuevo siempre arriba. */
export const leerOrdenBandeja = (v: string | undefined | null): OrdenBandeja =>
  v === 'espera' || v === 'cerca' ? v : 'nuevo';

export type FiltrosBandeja = {
  estado: EstadoBandeja;
  /**
   * Solo en las dos bandejas de trabajo. C-DOS-BANDEJAS (17 dic 2026, Richard): «nuevo» (por defecto) =
   * lo último que llegó arriba; «espera» = quien lleva más tiempo esperando arriba (era el orden de
   * C-VERIFICACION-MAS-VIEJA-PRIMERO, 16 dic, y quedó como opción); «cerca» = primero quien está más
   * cerca de activarse (C-VERIFICACION-UNICA).
   */
  orden?: OrdenBandeja;
  zona: string;
  cuentas: string | undefined;
  q: string;
  alcance: { sql: string; valores: unknown[] };
  /**
   * C-MERCHANT-PESTANA (29 nov 2026, Richard): «Divoox Driver» (conductores) o «Divoox Merchant»
   * (negocios: restaurantes, ferreterías, supermercados, farmacias). Vacío = las dos (lo de antes).
   */
  tipo?: TipoBandeja;
  /** C-ROBOT-IDENTIDAD: solo esta persona (el robot al instante, tras su envío). */
  soloId?: string;
  /** C-REVISION-AUTOMATICA-A-LA-VISTA: «aprobo» = lo que aprobó sola; «dudas» = lo que marcó. */
  revision?: RevisionAutomatica;
  /**
   * C-KYC-ZONA: la revisión automática va primero. Con esto, solo sale quien envió hace más de
   * MINUTOS_ROBOT_PRIMERO (el robot ya lo miró al llegar y no pudo aprobarlo solo). La usa la bandeja
   * de los gerentes de la ciudad.
   */
  trasRobot?: boolean;
  /** La bandeja del Gerente: sin lo que solo decide el equipo de Divoox sobre un camión. */
  sinCamiones?: boolean;
  /**
   * C-KYC-UN-SOLO-LUGAR: quiénes pueden trabajar (lista en JSON de `quienesPuedenTrabajar`, la regla
   * única de la ficha). Sin ella, nadie cuenta como «puede trabajar».
   */
  puedenTrabajar?: string;
  /**
   * C-CIUDADES-MUNICIPIOS: dónde vive la persona (estado, y ciudad con su municipio del catálogo). Ya
   * armada sobre `u` (la arma la ruta con `condicionLugarBandeja`).
   */
  lugar?: { sql: string; valores: unknown[] };
  /**
   * C-VERIFICACIONES-FLOTA: el país y el estado del selector de ciudad cuando no hay ciudad elegida
   * (antes solo servían para achicar la lista de ciudades y la bandeja no filtraba).
   */
  zonaLugar?: ZonaLugar;
  /** C-VERIFICACIONES-FLOTA: solo quien tiene un vehículo aprobado de ese grupo (al tocar una ficha). */
  vehiculo?: GrupoFlota | '';
  /**
   * C-BANDEJAS-ORDEN-REGISTRO (17 dic 2026, Richard): solo quien subió algo en los últimos N días (1, 3, 10
   * o 30). Solo en las dos bandejas de trabajo; vacío o cualquier otro valor = sin filtro.
   */
  subioDias?: number;
};

/** Los plazos que el equipo puede pedir en «subió algo en los últimos…». */
export const DIAS_SUBIO = [1, 3, 10, 30] as const;
export const leerDiasSubio = (v: string | number | undefined | null): number | undefined => {
  const n = Number(v);
  return DIAS_SUBIO.some((d) => d === n) ? n : undefined;
};

/** La cuenta de sistema del robot de verificación y la marca de que alguien le corrigió una persona. */
export const ROBOT_ID = 'robot-verificacion';
/** C-KYC-ZONA: lo que tiene el robot para mirar un envío antes de que le llegue a la ciudad. */
export const MINUTOS_ROBOT_PRIMERO = 10;
export const ACCION_CORRIGE_ROBOT = 'kyc.corrige_robot';

export type RevisionAutomatica = 'aprobo' | 'dudas' | '';
export const leerRevision = (v: string | undefined | null): RevisionAutomatica =>
  v === 'aprobo' || v === 'dudas' ? v : '';
const REVISION_SQL = {
  aprobo: `k.revisado_por = '${ROBOT_ID}' AND k.estado = 'aprobado'`,
  dudas: `(EXISTS (SELECT 1 FROM verificacion_fotos vf WHERE vf.conductor_id = k.usuario_id
      AND vf.estado IN ('vigente', 'repetir') AND (vf.ia_color IN ('amarillo', 'rojo','sin_ia') OR vf.ia_confianza < ${CONFIANZA_VERDE}))
    OR EXISTS (SELECT 1 FROM lecturas_papeles l WHERE l.conductor_id=k.usuario_id
      AND (l.color <> 'verde' OR COALESCE(l.confianza,0) < ${CONFIANZA_VERDE} OR l.legible=0)
      AND (EXISTS (SELECT 1 FROM conductor_documentos cd WHERE cd.id=l.doc_id AND cd.conductor_id=l.conductor_id AND cd.estado='pendiente')
       OR EXISTS (SELECT 1 FROM vehiculo_documentos vd JOIN vehiculos v ON v.id=vd.vehiculo_id
         WHERE vd.id=l.doc_id AND vd.estado='pendiente' AND v.conductor_id=l.conductor_id AND v.estado NOT IN ('retirado','suspendido'))))
    OR EXISTS (SELECT 1 FROM verificacion_caras vx WHERE vx.conductor_id = k.usuario_id
      AND vx.resultado IN ('distinta', 'dudoso')))`,
};

export const TIPOS_BANDEJA = ['conductores', 'negocios'] as const;
export type TipoBandeja = (typeof TIPOS_BANDEJA)[number] | '';
export const leerTipoBandeja = (v: string | undefined | null): TipoBandeja =>
  (TIPOS_BANDEJA as readonly string[]).includes(v ?? '') ? (v as TipoBandeja) : '';
const ROL_DE_TIPO = { conductores: 'repartidor', negocios: 'restaurante' } as const;

/** Los filtros comunes (sin la pestaña): los usan la página y los totales de cada pestaña. */
export function condicionesBandeja(f: Omit<FiltrosBandeja, 'estado'>, persona = 'k.usuario_id') {
  const sql: string[] = [];
  const valores: unknown[] = [];
  const cuentas = sqlFiltroCuentas(f.cuentas);
  if (cuentas) sql.push(cuentas);
  if (f.tipo) {
    sql.push('u.rol = ?');
    valores.push(ROL_DE_TIPO[f.tipo]);
  }
  if (f.zona) {
    sql.push(`${ZONA_BANDEJA_SQL} = ?`);
    valores.push(f.zona);
  } else if (f.zonaLugar) {
    const z = condicionZonaLugar(f.zonaLugar, ZONA_BANDEJA_SQL, 'z.pais');
    sql.push(...z.sql);
    valores.push(...z.valores);
  }
  if (f.vehiculo) {
    sql.push(tieneVehiculoDeGrupoSql(persona));
    valores.push(f.vehiculo);
  }
  const b = condicionBusqueda(f.q, persona);
  if (b) {
    sql.push(b.sql);
    valores.push(...b.valores);
  }
  if (f.soloId) {
    sql.push(`${persona} = ?`);
    valores.push(f.soloId);
  }
  // «Sin enviar» sale de las cuentas: ahí la revisión automática todavía no decidió nada.
  if (f.revision)
    sql.push(
      persona !== 'u.id' ? REVISION_SQL[f.revision].replaceAll('k.usuario_id', persona) : '0',
    );
  // C-KYC-ZONA: lo que el robot todavía puede aprobar solo no le llega a la ciudad (ni lo sin enviar).
  if (f.trasRobot)
    sql.push(
      persona !== 'u.id'
        ? `(k.enviado_en IS NULL OR k.enviado_en < datetime('now', '-${MINUTOS_ROBOT_PRIMERO} minutes'))`
        : '0',
    );
  if (f.alcance.sql) {
    // El alcance se arma sobre `k.usuario_id`; en «Por revisar» la persona es `pr.id` (puede no tener fila de kyc).
    sql.push(f.alcance.sql.replace(/^ AND /, '').replaceAll('k.usuario_id', persona));
    valores.push(...f.alcance.valores);
  }
  if (f.lugar?.sql) {
    sql.push(f.lugar.sql);
    valores.push(...f.lugar.valores);
  }
  return { sql, valores };
}

export const DESDE_BANDEJA = `FROM kyc k JOIN usuarios u ON u.id = k.usuario_id
  LEFT JOIN repartidores d ON d.usuario_id = k.usuario_id
  LEFT JOIN restaurantes rs ON rs.dueno_id = k.usuario_id
  LEFT JOIN zonas z ON z.id = ${ZONA_BANDEJA_SQL}`;

/** La fecha con que se ordena cada pestaña: la de llegada (pendientes) o la de la decisión. */
const FECHA_ORDEN = "COALESCE(k.revisado_en, k.enviado_en, '')";

/**
 * El cursor de la página siguiente: «fecha|id». Un cursor viejo (solo la fecha, como lo mandaba el
 * panel antes) sigue sirviendo.
 */
export function leerCursor(despues: string): { fecha: string; id: string } | null {
  if (!despues) return null;
  const i = despues.lastIndexOf('|');
  return i < 0
    ? { fecha: despues, id: '' }
    : { fecha: despues.slice(0, i), id: despues.slice(i + 1) };
}

/**
 * C-VERIFICACION-UNICA (23 nov 2026, Richard: «pensaba que aceptando el KYC ya estaba aceptando todo y
 * no sabía que la moto se aceptaba por separado») — todos los países. Verificaciones es UN pendiente
 * por CONDUCTOR: está en «Pendientes» si algo suyo espera una decisión del equipo (su identidad, su
 * vehículo en revisión o un papel suyo, como la licencia), no solo su identidad. La misma condición
 * cuenta el número del menú y baja al decidirlo.
 */
/**
 * C-POR-REVISAR-UNA-COLA (17 dic 2026, caso Angel Aguiar): lo del vehículo por decidir es el vehículo en
 * revisión O cualquier documento suyo subido y sin revisar (foto del frente, de la placa, registro,
 * seguro, inspección…), aunque el vehículo ya esté aprobado: subir una foto nueva o resubirla tras un
 * rechazo también espera a una persona. Un vehículo retirado o suspendido no cuenta (no acepta documentos).
 * C-CAMIONES-ROTC (26 dic 2026): y los permisos opcionales de un camión, que viven en su propia tabla.
 * El «+» deja el plan por la persona (sus vehículos y los documentos de cada uno): sin él SQLite recorre
 * todos los documentos pendientes por cada persona.
 */
export const VEHICULOS_SIN_COLA = `('retirado', 'suspendido')`;
export const VEHICULO_POR_DECIDIR = (col: string) =>
  `(EXISTS (SELECT 1 FROM vehiculos vr WHERE vr.conductor_id = ${col} AND vr.estado = 'en_revision')
    OR EXISTS (SELECT 1 FROM vehiculos vq JOIN vehiculo_documentos vd ON vd.vehiculo_id = vq.id
        WHERE vq.conductor_id = ${col} AND vq.estado NOT IN ${VEHICULOS_SIN_COLA} AND +vd.estado = 'pendiente')
    OR EXISTS (SELECT 1 FROM camiones_permisos cp JOIN vehiculos vc ON vc.id = cp.vehiculo_id
        WHERE cp.conductor_id = ${col} AND +cp.estado = 'pendiente' AND vc.estado NOT IN ${VEHICULOS_SIN_COLA}))`;
export const PAPEL_POR_DECIDIR = (col: string) =>
  `EXISTS (SELECT 1 FROM conductor_documentos cd WHERE cd.conductor_id = ${col} AND cd.estado = 'pendiente')`;
export const POR_DECIDIR_SQL = (kyc = 'k') =>
  `(${kyc}.estado = 'pendiente' OR ${VEHICULO_POR_DECIDIR(`${kyc}.usuario_id`)} OR ${PAPEL_POR_DECIDIR(`${kyc}.usuario_id`)} OR ${CON_FOTO_PEDIDA(`${kyc}.usuario_id`)})`;
// La versión «para el equipo» de las tres piezas se declara más abajo (necesita los pedidos abiertos).
/**
 * C-KYC-UN-SOLO-LUGAR: lo que se subió y espera revisión, con su fecha: la identidad enviada, el
 * vehículo en revisión y cada papel pendiente. La pieza ÚNICA de «qué subió y cuándo» (la fila de
 * «Por revisar» y el aviso del timbre).
 */
/**
 * C-ESPERANDO-AL-CONDUCTOR (18 dic 2026, Richard: «cuando yo entro y acepto el documento… y salgo, sigue
 * diciendo nuevo… los que tengan un documento para aceptar, que yo tenga que hundir un botón verde») —
 * todos los países. Un documento subido y sin decidir solo espera al EQUIPO (un botón verde por tocar) si
 * la última palabra no fue nuestra. Si se PIDIÓ DE NUEVO después de que se subió, no hay nada que decidir:
 * le toca al conductor, y la tarjeta se va a «Esperando al conductor» hasta que suba lo nuevo.
 *
 * Las señales son las mismas que lee la ficha, una por pieza (así cada consulta lleva pocas búsquedas):
 * - Identidad, licencia y seguro: la foto del asistente marcada «repetir» (`verificacion_fotos`). Es la que
 *   pone el robot y la que NO se cierra sola: el pedido de reemplazo de Jesús se cerró a los 4 s y la foto
 *   siguió en «repetir». La licencia y el seguro también entran por «Tus papeles»: ahí se compara con la
 *   FECHA de lo subido, y lo que el conductor sube DESPUÉS de lo pedido vuelve a esperar al equipo.
 * - El vehículo y sus demás documentos (fotos, registro…): el pedido abierto de reemplazo
 *   (`pedidos_reemplazo`, C-PEDIR-NO-QUITA-VERDE), también comparado con la fecha de lo subido.
 * Caso real: Jesús Rodríguez (VE-VAL-000159): el robot pidió el seguro de nuevo (el lector vio un
 * certificado médico); la tarjeta seguía diciendo «Nuevo · Subió el seguro» y «Por decidir: Vehículo y sus
 * fotos» con el carro ya aprobado.
 */
const FOTO_PEDIDA = (conductor: string, pasos: string, desde?: string) =>
  `EXISTS (SELECT 1 FROM verificacion_fotos pf WHERE pf.conductor_id = ${conductor} AND pf.estado = 'repetir'
      AND pf.paso IN (${pasos})${desde ? ` AND pf.creado_en >= datetime(${desde}, '-2 minutes')` : ''})`;
const PEDIDO_ABIERTO = (conductor: string, claves: string, desde: string) =>
  `EXISTS (SELECT 1 FROM pedidos_reemplazo pq WHERE pq.conductor_id = ${conductor} AND pq.resuelto_en IS NULL
      AND pq.clave IN (${claves}) AND pq.creado_en >= ${desde})`;
// Sin el reverso: lo pide la cédula entera (también marca el frente) y un reverso sobrante en «repetir»
// (el país que no lo pide, C-DOCUMENTO-SIN-REVERSO) no es un pedido. Lo mismo con el de la licencia.
const PEDIDO_DE_IDENTIDAD = (conductor: string) => FOTO_PEDIDA(conductor, `'doc_frente', 'cara'`);
const CLAVES_VEHICULO = `'vehiculo', 'foto_frente', 'foto_placa', 'foto_interior', 'foto_equipo_frio', 'permiso_sanitario', 'registro', 'seguro'`;
/** El vehículo en revisión: se pidió alguna de sus piezas después de que entró a revisión. */
const PEDIDO_DE_VEHICULO = (conductor: string, desde: string) =>
  PEDIDO_ABIERTO(conductor, CLAVES_VEHICULO, desde);
/** Un papel suelto (`doc` es su alias): solo la licencia se pide de nuevo por la foto del asistente. */
const PEDIDO_DE_PAPEL = (conductor: string, doc: string) =>
  `(${doc}.tipo IN ('licencia_moto', 'licencia_conducir') AND ${FOTO_PEDIDA(conductor, `'licencia_frente'`, `${doc}.creado_en`)})`;
/** Un documento del vehículo (`doc` es su alias): su pedido abierto o, en el seguro, la foto del asistente en «repetir». */
const PEDIDO_DE_DOC_VEHICULO = (conductor: string, doc: string) =>
  `(EXISTS (SELECT 1 FROM pedidos_reemplazo pq WHERE pq.conductor_id = ${conductor} AND pq.resuelto_en IS NULL
      AND pq.creado_en >= ${doc}.creado_en AND (pq.clave = ${doc}.tipo OR (pq.clave = 'vehiculo' AND ${doc}.tipo IN ('foto_frente', 'foto_placa'))))
    OR (${doc}.tipo = 'seguro' AND ${FOTO_PEDIDA(conductor, `'seguro'`, `${doc}.creado_en`)}))`;

/** Los permisos de camión por revisar (C-CAMIONES-ROTC) y las fotos pedidas que ya llegaron (C-PEDIDO-SE-SUBE). */
const PERMISOS_Y_FOTOS_PEDIDAS_SQL = `SELECT v.conductor_id AS id, CASE d.tipo WHEN 'rotc' THEN 'doc_vehiculo:rotc' WHEN 'foto' THEN 'doc_vehiculo:foto_aviso' ELSE 'doc_vehiculo:permiso_camion' END AS que, d.creado_en AS en, 1 AS eq
      FROM camiones_permisos d JOIN vehiculos v ON v.id = d.vehiculo_id
      WHERE d.estado = 'pendiente' AND v.estado NOT IN ${VEHICULOS_SIN_COLA}
    UNION ALL ${FOTOS_PEDIDAS_EN_COLA_SQL}`;
/**
 * Todo lo subido y sin decidir, con su fecha y `eq`: 1 si lo decide el EQUIPO (un botón verde por tocar), 0
 * si ya se pidió de nuevo y le toca al conductor. UNA sola pasada: cada pieza va por su índice de estado y
 * lleva sus comprobaciones de pedido una vez. La última es la foto pedida que ya llegó con lo de antes
 * todavía aprobado (C-PEDIDO-SE-SUBE): no deja nada «pendiente», pero alguien tiene que mirarla.
 *
 * C-UNIONES-D1: la base real admite CINCO consultas unidas y aquí ya van cinco. Los permisos de camión
 * (C-CAMIONES-ROTC) y las fotos pedidas van juntos en una subconsulta: una pieza nueva entra ahí dentro.
 */
export const SUBIDAS_CON_ESTADO_SQL = `SELECT usuario_id AS id, 'identidad' AS que, enviado_en AS en,
      NOT ${PEDIDO_DE_IDENTIDAD('kq.usuario_id')} AS eq FROM kyc kq WHERE estado = 'pendiente'
    UNION ALL SELECT conductor_id, 'vehiculo:' || tipo, actualizado_en,
      NOT ${PEDIDO_DE_VEHICULO('vq.conductor_id', 'vq.actualizado_en')} FROM vehiculos vq WHERE estado = 'en_revision'
    UNION ALL SELECT conductor_id, tipo, creado_en,
      NOT ${PEDIDO_DE_PAPEL('cq.conductor_id', 'cq')} FROM conductor_documentos cq WHERE estado = 'pendiente'
    UNION ALL SELECT v.conductor_id, 'doc_vehiculo:' || d.tipo, d.creado_en,
      NOT ${PEDIDO_DE_DOC_VEHICULO('v.conductor_id', 'd')} FROM vehiculo_documentos d
      JOIN vehiculos v ON v.id = d.vehiculo_id WHERE d.estado = 'pendiente' AND v.estado NOT IN ${VEHICULOS_SIN_COLA}
    UNION ALL SELECT id, que, en, eq FROM (${PERMISOS_Y_FOTOS_PEDIDAS_SQL})`;
/** Lo que espera una decisión del EQUIPO, con su fecha (el aviso del timbre y el número del menú). */
export const SUBIDAS_SQL = `SELECT id, que, en FROM (${SUBIDAS_CON_ESTADO_SQL}) WHERE eq = 1`;
/**
 * Una fila por persona con algo subido y sin decidir: `eq` = 1 si algo lo decide el equipo (va a «Cuentas
 * nuevas» o «Documentos por revisar»), 0 si todo está pedido de nuevo (va a «Esperando al conductor»);
 * `subida` es lo último que subió («fecha|qué») entre lo que decide el equipo (o, si no hay nada, entre lo
 * pedido); `ques_eq` y `ques_todas` son la lista de lo subido (lo del equipo, y todo).
 */
const PERSONAS_CON_SUBIDA = `SELECT id, MAX(eq) AS eq,
    COALESCE(MAX(CASE WHEN eq = 1 THEN en || '|' || que END), MAX(en || '|' || que)) AS subida,
    group_concat(CASE WHEN eq = 1 THEN que END) AS ques_eq, group_concat(que) AS ques_todas
  FROM (${SUBIDAS_CON_ESTADO_SQL}) GROUP BY id`;

/** La lista de lo subido de una persona (la columna `ques`: «identidad,doc_vehiculo:seguro»). */
export const listaQues = (ques: string | null | undefined): string[] =>
  String(ques ?? '')
    .split(',')
    .filter(Boolean);
const esDeVehiculo = (que: string) => que.startsWith('vehiculo') || que.startsWith('doc_vehiculo');

/** La tarjeta de la ficha donde se revisa cada subida (el ancla `#doc-…` del botón «Revisar»). */
export function documentoDeSubida(que: string): string {
  if (que === 'identidad') return 'cedula';
  if (que.startsWith('vehiculo') || que.startsWith('doc_vehiculo')) return 'vehiculo';
  // Las licencias llevan su tipo (la ficha puede tener la de moto y la de carro a la vez).
  return que;
}
/** Horas que una subida lleva la etiqueta «Nuevo». */
export const HORAS_NUEVO = 24;

/** Puede trabajar: conductor en la lista de la regla única; negocio aprobado con su comercio aprobado. */
const PUEDE_SQL = (kyc = 'k') =>
  `((u.rol = 'repartidor' AND ${puedeTrabajarSql(`${kyc}.usuario_id`)}) OR (u.rol = 'restaurante' AND rs.estado = 'aprobado'))`;
export const POR_REVISAR_SQL = (kyc = 'k') => POR_DECIDIR_SQL(kyc);
export const PUEDEN_SQL = (kyc = 'k') =>
  `(NOT ${POR_DECIDIR_SQL(kyc)} AND ${kyc}.estado = 'aprobado' AND ${PUEDE_SQL(kyc)})`;
export const NO_PUEDEN_SQL = (kyc = 'k') =>
  `(NOT ${POR_DECIDIR_SQL(kyc)} AND ${kyc}.estado = 'aprobado' AND NOT ${PUEDE_SQL(kyc)})`;
const RECHAZADO_SQL = (kyc = 'k') =>
  `(NOT ${POR_DECIDIR_SQL(kyc)} AND ${kyc}.estado = 'rechazado')`;
/**
 * C-DOS-BANDEJAS (17 dic 2026, Richard y Gerencia): ¿es una CUENTA NUEVA? Lo es quien todavía no ha tenido su
 * primera habilitación completa para trabajar: cualquier pendiente suyo (su identidad, un papel dudoso que
 * el robot dejó, la inspección) va a «Cuentas nuevas», porque lo que Richard busca cuando lo llaman es «el
 * que se acaba de registrar». «Documentos por revisar» es solo para quien YA trabajaba y subió un papel
 * suelto después.
 *
 * La marca de la primera habilitación es la del aviso «Tu cuenta fue activada» (`repartidores.activacion_
 * avisada_en`, una sola vez en la vida: C-BARRA-ACTIVACION); en un comercio, que su negocio ya esté
 * aprobado. Dos búsquedas por llave por persona. Medido en producción el 17 dic: de las 26 cuentas con
 * identidad aprobada y sin marca que tenían algo por revisar, 25 se aprobaron entre el 10 y el 17 dic
 * (de verdad nuevas).
 */
export const NUEVA_SQL = (col: string) =>
  `(NOT EXISTS (SELECT 1 FROM repartidores dn WHERE dn.usuario_id = ${col} AND dn.activacion_avisada_en IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM restaurantes rn WHERE rn.dueno_id = ${col} AND rn.estado = 'aprobado'))`;
/** La condición de cada pestaña (sin «Sin enviar», que sale de las cuentas). */
const CONDICION_PESTANA = new Map<EstadoBandeja, string>([
  ['cuentas_nuevas', POR_REVISAR_SQL()],
  ['por_revisar', POR_REVISAR_SQL()],
  ['pueden_trabajar', PUEDEN_SQL()],
  ['no_pueden', NO_PUEDEN_SQL()],
  ['rechazado', RECHAZADO_SQL()],
]);
/** ¿La condición de la pestaña lleva la lista de quienes pueden trabajar? */
const LLEVA_LISTA = (e: EstadoBandeja) => e === 'pueden_trabajar' || e === 'no_pueden';

/** «Más cerca de activarse»: cuántas cosas le faltan (identidad, vehículo aprobado, papeles). */
const LEJANIA_SQL = (p: string) => `((COALESCE(k.estado, 'sin_enviar') != 'aprobado')
  + (NOT EXISTS (SELECT 1 FROM vehiculos va WHERE va.conductor_id = ${p} AND va.estado IN ('aprobado', 'en_revision')))
  + (NOT EXISTS (SELECT 1 FROM vehiculos vx WHERE vx.conductor_id = ${p} AND vx.estado = 'aprobado'))
  + ${PAPEL_POR_DECIDIR(p)})`;

/**
 * C-POR-REVISAR-UNA-COLA: la base de las tres colas de trabajo («Cuentas nuevas», «Documentos por revisar» y
 * «Esperando al conductor»). Parte de LAS PERSONAS que tienen algo subido y sin revisar
 * (`PERSONAS_CON_SUBIDA`, cada parte por su índice de estado), no de la tabla de verificaciones: quien subió
 * la foto de su moto sin haber enviado nunca su identidad no tiene fila de kyc y también entra.
 */
export const DESDE_POR_REVISAR = `FROM (${PERSONAS_CON_SUBIDA}) pr
  JOIN usuarios u ON u.id = pr.id
  LEFT JOIN kyc k ON k.usuario_id = pr.id
  LEFT JOIN repartidores d ON d.usuario_id = pr.id
  LEFT JOIN restaurantes rs ON rs.dueno_id = pr.id
  LEFT JOIN zonas z ON z.id = ${ZONA_BANDEJA_SQL}`;

/** Lo mismo para contar sin búsqueda, zona ni alcance: solo hace falta la cuenta (real o de prueba). */
const DESDE_POR_REVISAR_SENCILLO = `FROM (${PERSONAS_CON_SUBIDA}) pr JOIN usuarios u ON u.id = pr.id`;

/**
 * C-CAMIONES-ROTC: los permisos y las fotos de un camión los decide el equipo de Divoox. En la bandeja del
 * Gerente no cuentan: ahí nadie los podría resolver.
 */
const comoLaVe = (f: { sinCamiones?: boolean }, sql: string) =>
  f.sinCamiones
    ? sql.replaceAll('FROM camiones_permisos ', 'FROM (SELECT * FROM camiones_permisos WHERE 0) ')
    : sql;

/** La consulta de UNA página de la bandeja. */
export function consultaPagina(f: FiltrosBandeja, despues: string) {
  const estado = f.estado === 'sin_enviar' ? 'por_revisar' : f.estado;
  // «Por revisar» es la cola, por la fecha de lo último que subió (la misma de «Espera hace 14 h»):
  // por defecto quien lleva más tiempo esperando arriba (C-VERIFICACION-MAS-VIEJA-PRIMERO).
  const esperando = estado === 'esperando_conductor';
  const revisar = estado === 'por_revisar' || estado === 'cuentas_nuevas' || esperando;
  // La persona de la fila: en la cola, de quien subió algo (con o sin fila de kyc); en las demás, de la fila de kyc.
  const P = revisar ? 'pr.id' : 'k.usuario_id';
  const comun = condicionesBandeja(f, P);
  const donde = [
    ...(esperando
      ? ['pr.eq = 0']
      : revisar
        ? ['pr.eq = 1', estado === 'cuentas_nuevas' ? NUEVA_SQL(P) : `NOT ${NUEVA_SQL(P)}`]
        : [CONDICION_PESTANA.get(estado) ?? POR_REVISAR_SQL()]),
    ...comun.sql,
  ];
  const valores: unknown[] = [
    ...(LLEVA_LISTA(estado) ? [f.puedenTrabajar ?? '[]'] : []),
    ...comun.valores,
  ];
  // «Más cerca de activarse» ordena de otra forma: una sola página, sin cursor.
  const cerca = revisar && f.orden === 'cerca';
  // Las demás pestañas siguen con lo más reciente arriba (lo último que se decidió).
  // C-DOS-BANDEJAS: por defecto lo más nuevo arriba; «espera» (el que más lleva esperando) se pide aparte.
  const antiguo = revisar && !cerca && leerOrdenBandeja(f.orden) === 'espera';
  const cursor = cerca ? null : leerCursor(despues);
  // C-BANDEJAS-ORDEN-REGISTRO (17 dic 2026, Richard: «no sé dónde están los que se registraron hoy»): en
  // «Cuentas nuevas» el orden por defecto es por el día en que SE REGISTRÓ la persona (la más reciente
  // arriba), no por su última subida: así quien se registró hoy queda arriba aunque otro suba una foto.
  const porRegistro =
    estado === 'cuentas_nuevas' && !cerca && leerOrdenBandeja(f.orden) === 'nuevo';
  const fecha = revisar
    ? porRegistro
      ? `COALESCE(u.creado_en, '')`
      : `COALESCE(pr.subida, '')`
    : FECHA_ORDEN;
  const dias = revisar ? leerDiasSubio(f.subioDias) : undefined;
  if (dias) donde.push(`COALESCE(pr.subida, '') >= datetime('now', '-${dias} days')`);
  if (cursor) {
    const c = antiguo ? '>' : '<';
    donde.push(`(${fecha} ${c} ? OR (${fecha} = ? AND ${P} ${c} ?))`);
    valores.push(cursor.fecha, cursor.fecha, cursor.id);
  }
  const orden = cerca
    ? `${LEJANIA_SQL(P)}, k.enviado_en, ${P}`
    : antiguo
      ? `${fecha} ASC, ${P} ASC`
      : `${fecha} DESC, ${P} DESC`;
  const sql = `SELECT ${P} AS id, COALESCE(k.estado, 'sin_enviar') AS estado, k.doc_tipo AS docTipo, k.enviado_en AS enviado,
      k.revisado_en AS revisado, k.motivo, k.local_distancia_m AS distancia, k.proxima_revision AS proxima,
      k.revisado_por = '${ROBOT_ID}' AS por_robot,
      k.doc_frente IS NOT NULL AS con_doc_frente, k.doc_reverso IS NOT NULL AS con_doc_reverso,
      k.selfie IS NOT NULL AS con_selfie, k.local IS NOT NULL AS con_local,
      k.selfie_miniatura IS NOT NULL AS con_miniatura,
      u.nombre, u.correo, u.telefono, u.rol, COALESCE(u.es_prueba, 0) AS es_prueba,
      u.telefono_verificado_en IS NOT NULL AS tel_ok, u.correo_confirmado_en IS NOT NULL AS confirmado,
      d.codigo, rs.id AS restaurante_id, rs.nombre AS restaurante, rs.tipo_comercio, ${ZONA_BANDEJA_SQL} AS zona_id, z.nombre AS zona_nombre,
      z.pais AS pais, (SELECT valor FROM config WHERE clave = 'pais:' || z.pais) AS cfg_pais,
      vc.resultado AS cara,
      (SELECT json_group_array(json_object('paso', f.paso, 'clave', f.clave, 'estado', f.estado,
                'color', f.ia_color, 'clase', f.ia_clase, 'lectura', f.ia_json))
         FROM verificacion_fotos f
        WHERE f.conductor_id = ${P} AND f.estado IN ('vigente', 'repetir')
          AND f.clave IN (k.doc_frente, k.doc_reverso, k.selfie)) AS fotos,
      (SELECT json_group_object(kp.pieza, kp.estado) FROM kyc_piezas kp WHERE kp.usuario_id = ${P}) AS piezas_negocio,
      rs.estado AS estado_comercio,
      ${revisar ? `pr.subida AS subida, ${esperando ? 'pr.ques_todas' : 'pr.ques_eq'} AS ques, u.creado_en AS registrado,` : ''}
      ${esperando ? 'NULL' : `datetime('now', '-${HORAS_NUEVO} hours')`} AS desde_nuevo
    ${revisar ? DESDE_POR_REVISAR : DESDE_BANDEJA}
    LEFT JOIN verificacion_caras vc ON vc.conductor_id = ${P}
    ${donde.length ? `WHERE ${donde.join(' AND ')}` : ''}
    ORDER BY ${orden} LIMIT ${cerca ? POR_PAGINA_BANDEJA : POR_PAGINA_BANDEJA + 1}`;
  return {
    sql: comoLaVe(f, sql),
    valores,
    // En «Por revisar» el cursor es la subida entera («fecha|qué»): es lo que se ordena.
    fecha: (r: FilaBandeja) =>
      revisar ? (porRegistro ? (r.registrado ?? '') : (r.subida ?? '')) : (r.revisado ?? r.enviado),
  };
}

/**
 * Cuántas hay en cada pestaña CON los mismos filtros (así la búsqueda encuentra también lo cerrado). UNA
 * pasada: cada persona cae en su única pestaña (el mismo orden de las condiciones de la página). Sin
 * búsqueda, zona ni alcance no hace falta unir la ficha de conductor ni la zona.
 */
export function consultaTotales(f: Omit<FiltrosBandeja, 'estado'>) {
  const comun = condicionesBandeja(f);
  // «Por revisar» se cuenta sobre las personas que subieron algo (con o sin fila de kyc): las demás
  // pestañas, sobre la tabla de verificaciones, sin quien ya está en la cola.
  const cola = condicionesBandeja(f, 'pr.id');
  const sencilla = !f.zona && !f.zonaLugar && !f.q.trim() && !f.alcance.sql && !f.soloId;
  // El conteo corto de la cola no une la verificación: con el filtro de revisión automática sí hace falta.
  const colaSencilla = sencilla && !f.revision && !f.trasRobot;
  const desde = sencilla
    ? `FROM kyc k JOIN usuarios u ON u.id = k.usuario_id
  LEFT JOIN restaurantes rs ON rs.dueno_id = k.usuario_id`
    : DESDE_BANDEJA;
  return {
    sql: comoLaVe(
      f,
      `SELECT estado, COUNT(*) AS n FROM (
        SELECT CASE WHEN pr.eq = 0 THEN 'esperando_conductor' WHEN ${NUEVA_SQL('pr.id')} THEN 'cuentas_nuevas' ELSE 'por_revisar' END AS estado ${colaSencilla ? DESDE_POR_REVISAR_SENCILLO : DESDE_POR_REVISAR}${cola.sql.length ? ` WHERE ${cola.sql.join(' AND ')}` : ''}
        UNION ALL
        SELECT CASE
          WHEN ${POR_DECIDIR_SQL()} THEN NULL
          WHEN k.estado = 'aprobado' AND ${PUEDE_SQL()} THEN 'pueden_trabajar'
          WHEN k.estado = 'aprobado' THEN 'no_pueden'
          WHEN k.estado = 'rechazado' THEN 'rechazado'
        END AS estado
        ${desde}
        WHERE k.estado IN ('pendiente', 'aprobado', 'rechazado', 'sin_enviar')${comun.sql.map((x) => ` AND ${x}`).join('')}
      ) WHERE estado IS NOT NULL GROUP BY estado`,
    ),
    valores: [...cola.valores, f.puedenTrabajar ?? '[]', ...comun.valores],
  };
}

// ───────────────────────── «Sin enviar» (C-VERIFICACIONES-SIN-ENVIAR) ─────────────────────────

/** Los roles que pasan por verificación. */
export const ROLES_SIN_ENVIAR = ['repartidor', 'restaurante'] as const;
// C-CONTADOR-EXACTO: el contador de «Sin enviar» va exacto; solo corta en su cota de seguridad (compartido).
export { TOPE_CONTADOR_SIN_ENVIAR };

const DESDE_SIN_ENVIAR = `FROM usuarios u LEFT JOIN kyc k ON k.usuario_id = u.id
  LEFT JOIN repartidores d ON d.usuario_id = u.id
  LEFT JOIN restaurantes rs ON rs.dueno_id = u.id
  LEFT JOIN zonas z ON z.id = ${ZONA_BANDEJA_SQL}`;
/** Sin fila de verificación, o devuelta a «sin enviar»; nunca una cuenta borrada por su dueño. */
// C-KYC-UN-SOLO-LUGAR: quien ya subió algo por revisar está en «Por revisar», no aquí.
const ES_SIN_ENVIAR = `(k.usuario_id IS NULL OR (k.estado = 'sin_enviar' AND NOT ${VEHICULO_POR_DECIDIR('k.usuario_id')} AND NOT ${PAPEL_POR_DECIDIR('k.usuario_id')} AND NOT ${CON_FOTO_PEDIDA('k.usuario_id')})) AND NOT (u.activo = 0 AND u.nombre = 'Cuenta borrada')`;

/**
 * Una página de «Sin enviar»: una consulta por rol (cada una baja por el índice `usuarios_rol_creado`
 * desde la cuenta más nueva y corta al llenar la página); la ruta las junta y ordena.
 */
export function consultasSinEnviar(f: Omit<FiltrosBandeja, 'estado'>, despues: string) {
  const comun = condicionesBandeja(f, 'u.id');
  const cursor = leerCursor(despues);
  const donde = ['u.rol = ?', ES_SIN_ENVIAR, ...comun.sql];
  const valores: unknown[] = [...comun.valores];
  if (cursor) {
    donde.push('(u.creado_en < ? OR (u.creado_en = ? AND u.id < ?))');
    valores.push(cursor.fecha, cursor.fecha, cursor.id);
  }
  const sql = `SELECT u.id, u.creado_en AS creado, u.correo_confirmado_en IS NOT NULL AS confirmado,
      (SELECT COUNT(*) FROM verificacion_fotos f WHERE f.conductor_id = u.id AND f.estado = 'vigente') AS fotos_subidas,
      k.doc_frente IS NOT NULL AS con_doc_frente, k.doc_reverso IS NOT NULL AS con_doc_reverso,
      k.selfie IS NOT NULL AS con_selfie, k.selfie_miniatura IS NOT NULL AS con_miniatura,
      k.local IS NOT NULL AS con_local, k.consentimiento_en IS NOT NULL AS con_consentimiento,
      z.pais AS pais, (SELECT valor FROM config WHERE clave = 'pais:' || z.pais) AS cfg_pais,
      u.nombre, u.correo, u.telefono, u.rol, COALESCE(u.es_prueba, 0) AS es_prueba,
      u.telefono_verificado_en IS NOT NULL AS tel_ok,
      d.codigo, rs.id AS restaurante_id, rs.nombre AS restaurante, rs.tipo_comercio, ${ZONA_BANDEJA_SQL} AS zona_id, z.nombre AS zona_nombre
    ${DESDE_SIN_ENVIAR}
    WHERE ${donde.join(' AND ')}
    ORDER BY u.creado_en DESC, u.id DESC LIMIT ${POR_PAGINA_BANDEJA + 1}`;
  return ROLES_SIN_ENVIAR.filter((rol) => !f.tipo || ROL_DE_TIPO[f.tipo] === rol).map((rol) => ({
    sql: comoLaVe(f, sql),
    valores: [rol, ...valores],
  }));
}

/**
 * Cuántas cuentas hay «sin enviar» con los mismos filtros, hasta el tope: la consulta corta en cuanto
 * junta la cota de seguridad (20.000). Sin búsqueda, zona ni alcance solo mira la cuenta y su
 * verificación (por su llave), sin las demás tablas.
 */
export function consultaTotalSinEnviar(f: Omit<FiltrosBandeja, 'estado'>) {
  const comun = condicionesBandeja(f, 'u.id');
  const sencilla = !f.zona && !f.zonaLugar && !f.q.trim() && !f.alcance.sql;
  const desde = sencilla
    ? 'FROM usuarios u LEFT JOIN kyc k ON k.usuario_id = u.id'
    : DESDE_SIN_ENVIAR;
  return {
    sql: comoLaVe(
      f,
      `SELECT COUNT(*) AS n FROM (SELECT 1 ${desde}
      WHERE u.rol IN ('repartidor', 'restaurante') AND ${ES_SIN_ENVIAR}${comun.sql.map((s) => ` AND ${s}`).join('')}
      LIMIT ${TOPE_CONTADOR_SIN_ENVIAR})`,
    ),
    valores: comun.valores,
  };
}

export type FilaSinEnviar = {
  id: string;
  creado: string;
  confirmado: number;
  /** C-CELULAR-VERIFICADO: 1 si su celular está verificado (telefono_verificado_en no nulo). */
  tel_ok?: number | null;
  fotos_subidas: number;
  con_doc_frente?: number | null;
  con_doc_reverso?: number | null;
  con_selfie?: number | null;
  con_miniatura?: number | null;
  con_local?: number | null;
  con_consentimiento?: number | null;
  pais?: string | null;
  cfg_pais?: string | null;
  nombre: string;
  correo: string;
  telefono: string | null;
  rol: string;
  es_prueba: number;
  codigo: string | null;
  restaurante: string | null;
  restaurante_id: string | null;
  tipo_comercio?: string | null;
  piezas_negocio?: string | null;
  zona_id: string | null;
  zona_nombre: string | null;
};

/** Junta las páginas de cada rol: lo más nuevo primero, sin repetir a nadie. */
export function juntarSinEnviar(listas: FilaSinEnviar[][]): FilaSinEnviar[] {
  const vistos = new Set<string>();
  return listas
    .flat()
    .filter((r) => (vistos.has(r.id) ? false : (vistos.add(r.id), true)))
    .sort((a, b) =>
      a.creado === b.creado ? (a.id < b.id ? 1 : -1) : a.creado < b.creado ? 1 : -1,
    );
}

/** Lo que puede faltarle a quien está en «Sin enviar» (C-LLEGA-SOLO-A-REVISION). */
export type FaltaSinEnviar = 'doc_frente' | 'doc_reverso' | 'cara' | 'consentimiento' | 'local';

/**
 * Qué le falta de verdad para que su identidad llegue a revisión, con la misma regla del servidor:
 * el documento por delante, el reverso donde su país lo pide, la cara y el consentimiento (el
 * restaurante, además, la foto del local). Sin consultas: sale de la misma fila.
 */
export function faltaSinEnviar(r: FilaSinEnviar): FaltaSinEnviar[] {
  const si = (x: number | null | undefined) => Number(x) === 1;
  const conductor = r.rol === 'repartidor';
  const pideReverso =
    !conductor ||
    !r.pais ||
    pideReversoDocumento(politicaDesdeConfig(String(r.pais).toUpperCase(), r.cfg_pais ?? null));
  const falta: FaltaSinEnviar[] = [];
  if (!si(r.con_doc_frente)) falta.push('doc_frente');
  if (pideReverso && !si(r.con_doc_reverso)) falta.push('doc_reverso');
  if (!si(r.con_selfie)) falta.push('cara');
  // C-CONSENTIMIENTO-CON-LA-CARA: se acepta en el paso de la cara; antes de tomarla no es una falta aparte.
  if (conductor && si(r.con_selfie) && !si(r.con_consentimiento)) falta.push('consentimiento');
  if (!conductor && !si(r.con_local)) falta.push('local');
  return falta;
}

/** La fila de «Sin enviar», con la misma forma que las demás pestañas. */
export function filaSinEnviar(r: FilaSinEnviar) {
  return {
    id: r.id,
    estado: 'sin_enviar',
    docTipo: '',
    nombre: r.nombre,
    correo: r.correo,
    telefono: r.telefono ?? '',
    rol: r.rol,
    codigo: r.codigo ?? null,
    restaurante: r.restaurante ?? null,
    restauranteId: r.restaurante_id ?? null,
    tipoComercio: r.rol === 'restaurante' ? (r.tipo_comercio ?? 'restaurante') : null,
    enviado: '',
    revisado: null,
    motivo: '',
    distancia: null,
    lejos: false,
    zonaId: r.zona_id ?? '',
    zona: r.zona_nombre ?? '',
    esPrueba: Number(r.es_prueba) === 1,
    // C-MINIATURA-SIEMPRE (23 nov 2026, Richard): la cara que ya subió se ve aunque no haya enviado.
    miniatura:
      Number(r.con_miniatura) === 1 ? 'mini' : Number(r.con_selfie) === 1 ? 'selfie' : null,
    /** C-LLEGA-SOLO-A-REVISION: lo que le falta para que su identidad llegue sola a revisión. */
    falta: faltaSinEnviar(r),
    comprobaciones: [],
    cara: null,
    /** Cuándo creó la cuenta. */
    creado: r.creado,
    correoConfirmado: Number(r.confirmado) === 1,
    /** C-CELULAR-VERIFICADO: el chulito verde junto al celular. */
    telefonoVerificado: Number(r.tel_ok) === 1,
    /** Fotos que ya subió en el asistente sin llegar a enviar. */
    fotosSubidas: Number(r.fotos_subidas ?? 0),
  };
}

export type FilaBandeja = {
  id: string;
  estado: string;
  docTipo: string;
  enviado: string | null;
  revisado: string | null;
  motivo: string;
  distancia: number | null;
  proxima: string | null;
  con_doc_frente: number;
  con_doc_reverso: number;
  con_selfie: number;
  con_local: number;
  con_miniatura: number;
  nombre: string;
  correo: string;
  telefono: string | null;
  /** C-CELULAR-VERIFICADO: celular verificado y correo confirmado (1/0). */
  tel_ok?: number | null;
  confirmado?: number | null;
  rol: string;
  es_prueba: number;
  por_robot?: number | null;
  codigo: string | null;
  restaurante: string | null;
  restaurante_id: string | null;
  tipo_comercio?: string | null;
  piezas_negocio?: string | null;
  zona_id: string | null;
  zona_nombre: string | null;
  cara: string | null;
  fotos: string | null;
  /** C-ESPERANDO-AL-CONDUCTOR: lo subido y sin decidir de esa persona, separado por comas («identidad,doc_vehiculo:seguro»). */
  ques?: string | null;
  /** C-DOCUMENTO-SIN-REVERSO: el país de la zona y su configuración (de ahí, si pide el reverso). */
  pais?: string | null;
  cfg_pais?: string | null;
  /** C-KYC-UN-SOLO-LUGAR: lo último que subió («fecha|qué»), solo en «Por revisar». */
  subida?: string | null;
  /** C-BANDEJAS-ORDEN-REGISTRO: el día en que se registró la persona (solo en las dos bandejas de trabajo). */
  registrado?: string | null;
  /** Desde cuándo una subida es «Nueva». */
  desde_nuevo?: string | null;
  /** El estado de su comercio (negocios). */
  estado_comercio?: string | null;
};

/** C-KYC-UN-SOLO-LUGAR: qué subió, cuándo y si es «Nuevo». */
export function subidaDe(
  subida: string | null | undefined,
  desdeNuevo: string | null | undefined,
): { que: string; en: string; nuevo: boolean } | null {
  if (!subida) return null;
  const i = subida.indexOf('|');
  if (i < 0) return null;
  const en = subida.slice(0, i);
  return { que: subida.slice(i + 1), en, nuevo: Boolean(desdeNuevo) && en >= String(desdeNuevo) };
}

/**
 * C-FOTO-ESTADO-REAL: el estado de UNA foto, igual en la lista y en la ficha (conductores y negocios).
 * Orden: no llegó (ámbar «falta») → lo que decidió una persona con su botón → lo decidido de la
 * verificación entera (verde «aprobada», rojo «rechazada») → por revisar: el negocio «por revisar»;
 * el conductor, su comprobación automática, y sin ella «por revisar» (nunca «a mano»).
 */
export function comprobacionReal(
  p: PiezaBandeja,
  o: {
    tiene: boolean;
    decidida: string | undefined;
    estado: string;
    rol: string;
    automatica: () => Comprobacion;
  },
): Comprobacion {
  if (!o.tiene) return { pieza: p, tono: 'pendiente', motivo: 'falta' };
  if (o.decidida === 'aprobado') return { pieza: p, tono: 'hecho', motivo: 'aprobada' };
  if (o.decidida === 'repetir') return { pieza: p, tono: 'pendiente', motivo: 'repetir' };
  if (o.estado === 'aprobado') return { pieza: p, tono: 'hecho', motivo: 'aprobada' };
  if (o.estado === 'rechazado') return { pieza: p, tono: 'problema', motivo: 'rechazada' };
  if (o.rol === 'restaurante') return { pieza: p, tono: 'pendiente', motivo: 'por_revisar' };
  const c = o.automatica();
  return c.motivo === 'a_mano' ? { pieza: p, tono: 'pendiente', motivo: 'por_revisar' } : c;
}

/** Lo que la bandeja manda de cada fila. */
export function leerPiezasNegocio(json: string | null | undefined): Map<string, string> {
  try {
    const o: unknown = JSON.parse(json || '{}');
    return new Map(
      Object.entries(o && typeof o === 'object' ? o : {}).filter(
        (e): e is [string, string] => typeof e[1] === 'string',
      ),
    );
  } catch (e) {
    console.error('bandeja: decisiones del negocio ilegibles', e);
    return new Map();
  }
}

export function filaDeBandeja(r: FilaBandeja, distanciaMaxima: number) {
  const fotos = ((): FilaFotoIa[] => {
    try {
      const x = JSON.parse(r.fotos ?? '[]') as unknown;
      return Array.isArray(x) ? (x as FilaFotoIa[]) : [];
    } catch {
      return [];
    }
  })();
  const porPaso = new Map(fotos.map((f) => [f.paso, f]));
  const lejos = r.distancia != null && Number(r.distancia) > distanciaMaxima;
  // C-DOCUMENTO-SIN-REVERSO: el conductor de un país sin reverso (Venezuela) no muestra un «reverso»
  // sobrante; la foto que alguien llegó a subir se queda guardada y se ignora.
  const sinReverso =
    r.rol === 'repartidor' &&
    Boolean(r.pais) &&
    !pideReversoDocumento(politicaDesdeConfig(String(r.pais).toUpperCase(), r.cfg_pais ?? null));
  const tiene = new Map<PiezaBandeja, boolean>([
    ['doc_frente', Number(r.con_doc_frente) === 1],
    ['doc_reverso', !sinReverso && Number(r.con_doc_reverso) === 1],
    ['selfie', Number(r.con_selfie) === 1],
    ['local', Number(r.con_local) === 1],
  ]);
  // C-MERCHANT-POR-FOTO y C-FOTO-ESTADO-REAL (29 nov 2026, caso Villa Recarga: «Cara: a mano» con la
  // foto aprobada) — conductores y negocios. Cada etiqueta dice el estado REAL de su foto: lo que
  // decidió una persona con su botón; si no, lo que se decidió de la verificación entera (aprobada en
  // verde, rechazada en rojo); la foto obligatoria que no llegó, en ámbar. Solo lo pendiente muestra
  // la comprobación automática, y sin ella dice «por revisar» (ámbar), nunca «a mano».
  const decididas = leerPiezasNegocio(r.piezas_negocio);
  const obligatorias = new Set<PiezaBandeja>([
    'doc_frente',
    'selfie',
    ...(r.rol === 'restaurante' ? (['local'] as const) : []),
  ]);
  const comprobaciones = PIEZAS_BANDEJA.filter((p) => tiene.get(p) || obligatorias.has(p)).map(
    (p): Comprobacion =>
      comprobacionReal(p, {
        tiene: Boolean(tiene.get(p)),
        decidida: decididas.get(p),
        estado: r.estado,
        rol: r.rol,
        automatica: () =>
          resumenComprobacion(
            p,
            porPaso.get(PASO_DE_PIEZA.get(p) ?? '') ?? null,
            p === 'local' ? { distanciaM: r.distancia, lejos } : undefined,
          ),
      }),
  );
  return {
    id: r.id,
    estado: r.estado,
    docTipo: r.docTipo,
    nombre: r.nombre,
    correo: r.correo,
    telefono: r.telefono ?? '',
    // C-CELULAR-VERIFICADO: chulito verde o «Sin verificar» junto al celular y el correo.
    telefonoVerificado: Number(r.tel_ok) === 1,
    correoConfirmado: Number(r.confirmado) === 1,
    rol: r.rol,
    codigo: r.codigo ?? null,
    restaurante: r.restaurante ?? null,
    /** El restaurante del dueño (para abrir su ficha completa). */
    restauranteId: r.restaurante_id ?? null,
    tipoComercio: r.rol === 'restaurante' ? (r.tipo_comercio ?? 'restaurante') : null,
    enviado: r.enviado ?? '',
    revisado: r.revisado ?? null,
    motivo: r.estado === 'rechazado' ? r.motivo : '',
    distancia: r.distancia,
    lejos,
    zonaId: r.zona_id ?? '',
    zona: r.zona_nombre ?? '',
    esPrueba: Number(r.es_prueba) === 1,
    /** C-ROBOT-IDENTIDAD: la aprobó el robot (todo en verde), no una persona. */
    porRobot: Number(r.por_robot) === 1,
    /** La foto de la fila: la miniatura si ya existe (aprobada); si no, la cara; si no, ninguna. */
    miniatura:
      Number(r.con_miniatura) === 1 ? 'mini' : Number(r.con_selfie) === 1 ? 'selfie' : null,
    comprobaciones,
    cara: resumenCara(r.cara),
    subido: subidaDe(r.subida, r.desde_nuevo),
    registrado: r.registrado ?? null,
    estadoComercio: r.rol === 'restaurante' ? (r.estado_comercio ?? null) : null,
    ...porDecidirDe(r, comprobaciones, resumenCara(r.cara)),
  };
}

/**
 * C-VERIFICACION-UNICA: lo que espera una decisión de ese conductor y si está «en verde» (se puede
 * aprobar desde la lista sin entrar): solo su identidad por decidir, con TODAS sus comprobaciones
 * automáticas en verde y la cara igual a la del documento. Un vehículo o un papel no tienen
 * comprobación automática: esos los mira una persona en su ficha. La IA nunca aprueba.
 */
function porDecidirDe(
  r: FilaBandeja,
  comprobaciones: { tono: string }[],
  cara: { tono: string } | null,
): { porDecidir: string[]; enVerde: boolean } {
  const ques = listaQues(r.ques);
  const porDecidir = [
    // El orden de siempre: cédula y cara (la identidad), licencia (papeles) y vehículo.
    ...(ques.includes('identidad') ? ['identidad'] : []),
    ...(ques.some((q) => q !== 'identidad' && !esDeVehiculo(q)) ? ['papeles'] : []),
    ...(ques.some(esDeVehiculo) ? ['vehiculo'] : []),
  ];
  const enVerde =
    porDecidir.length === 1 &&
    porDecidir[0] === 'identidad' &&
    r.rol === 'repartidor' &&
    comprobaciones.length > 0 &&
    comprobaciones.every((c) => c.tono === 'hecho') &&
    cara?.tono === 'hecho';
  return { porDecidir, enVerde };
}
