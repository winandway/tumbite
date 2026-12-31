/* eslint-disable security/detect-object-injection -- las claves son países (dos letras validadas con zod) y pasos de listas propias */
import { momentoEn, versionMenor } from '@tumbite/compartido';
import { esOmitido, exigirAutorizado } from './destinosDePruebas';
import { z } from 'zod';
import type { Env } from './env';
import { nuevoId } from './cripto';
import { paisConLugarSql, zonaRealSql } from './cuentaPais';
import { guardarError } from './errores';
import { ZONA_REVISION_TIENDAS } from './panicoZona';
import { type Activacion, barraActivacion } from './activacion';
import { telefonoE164 } from './sms';
import { minimaLeRige, situacionConductor, vieneDeAfuera } from './appVieja';
import { versionesDe } from './rutas/versionesApp';
import { proveedorWhatsapp, whatsappConfigurado } from './whatsapp';
import {
  type DefinicionPlantillaFalta,
  type PlantillaEnMeta,
  PLANTILLAS_ACTIVADO,
  PLANTILLAS_ALTA_EQUIPO,
  PLANTILLAS_FALTA,
  TODAS_LAS_PLANTILLAS,
  PLANTILLA_FALTA_CATEGORIA,
  envioEnMeta,
  textoDePlantilla,
} from './whatsappPlantillaFalta';
import { PLANTILLAS_AVISOS } from './whatsappPlantillasAvisos';

/**
 * C-WHATSAPP-FALTA (25 nov 2026, encargo urgente de Richard: ese día no se activó ningún conductor y
 * todos habían confirmado su celular por WhatsApp) — todos los países, con interruptor por país.
 *
 * El vigilante de registros (rezagados.ts) le manda al conductor trabado, SOLO por WhatsApp, la
 * plantilla de utilidad «te falta: …» con el paso exacto de su barra de activación, en palabras. El
 * equipo puede mandarla a mano desde la ficha, desde Verificaciones y a todos los trabados de una zona.
 *
 * Candados (cada uno con su prueba en rojo, en whatsappFalta.test.ts):
 * - CONSENTIMIENTO: solo a quien confirmó SU celular actual con el código que le llegó por WhatsApp
 *   (codigos_telefono.canal = 'whatsapp' y el mismo número), y que no pidió la baja. Nadie lo salta,
 *   ni el envío a mano.
 * - TOPES: como mucho uno cada 24 horas por persona (el equipo puede saltarlo a mano, confirmando) y
 *   tres por paso (nunca se salta).
 * - PLANTILLA: solo con la plantilla APROBADA y de categoría UTILIDAD guardada en la base. Pendiente,
 *   rechazada, pausada o pasada a marketing = no se envía (y el panel lo dice).
 * - PRESUPUESTO: tope diario de mensajes y de dólares (costo estimado por mensaje), configurables.
 * - PAÍS: interruptor por país. De fábrica Venezuela encendido (sale solo con la plantilla aprobada) y
 *   Estados Unidos apagado; el resto, apagado.
 * - Sin credenciales de Meta o con el proveedor Twilio (que no tiene esta plantilla): no envía, no
 *   falla, y lo dice.
 *
 * Regla de la nube: mirar no escribe. Una vuelta sin nada que mandar no escribe nada; cada mensaje que
 * sale deja UNA fila en rezagados_mensajes (canal «whatsapp»), que es también su línea de tiempo.
 */

type Idioma = 'es' | 'en';

// ───────────────────────── Ajustes y estado de la plantilla ─────────────────────────

export const CLAVE_AJUSTES = 'whatsapp_falta';
export const CLAVE_PLANTILLAS = 'whatsapp_plantillas';

/**
 * C-WHATSAPP-PEDIDOS: todas las plantillas cuyo estado en Meta sigue el servidor (las de la cuenta del
 * conductor y las de los avisos de pedidos, saldo y conductores).
 */
export const PLANTILLAS_SEGUIDAS: readonly PlantillaEnMeta[] = [
  ...TODAS_LAS_PLANTILLAS,
  ...PLANTILLAS_AVISOS,
];

/** Lo que cuesta un mensaje de utilidad (Meta, Venezuela, noviembre de 2026: unos 0,01 USD). */
export const COSTO_UTILIDAD_USD = 0.01;
/** Como mucho tres por paso, nunca más (ni a mano). */
export const MAX_POR_PASO = 3;
/** Uno cada 24 horas por persona (el equipo lo salta a mano, confirmando). */
export const HORAS_ENTRE_MENSAJES = 24;
/** Cuántas barras de activación mira una vuelta del reloj como mucho (cada una son unas pocas lecturas). */
export const LOTE_VUELTA = 25;
/** Cuántos conductores muestra y manda de una vez el envío «a todos los trabados de la zona». */
export const LOTE_ZONA = 25;

export const esquemaAjustesWhatsappFalta = z.object({
  /** País (dos letras) → encendido. Lo que no está, apagado. */
  paises: z.record(z.string().regex(/^[A-Z]{2}$/), z.boolean()),
  /** Mensajes al día, entre todos los países (automáticos y a mano). */
  topeDiario: z.number().int().min(0).max(5000),
  /** Dólares al día, con el costo estimado de abajo. */
  presupuestoDiaUsd: z.number().min(0).max(1000),
  /** Costo estimado de un mensaje de utilidad. */
  costoUsd: z.number().min(0).max(1),
});
export type AjustesWhatsappFalta = z.infer<typeof esquemaAjustesWhatsappFalta>;

export const AJUSTES_WHATSAPP_FALTA_DE_FABRICA: AjustesWhatsappFalta = {
  // C-WHATSAPP-PAIS (27 nov 2026, Richard): los dos países donde trabajamos, abiertos, con el mismo
  // tope por persona y por día. Utilidad en EE. UU.: 0,0034 USD por mensaje (tarifa de Meta del 1 oct).
  paises: { VE: true, US: true },
  topeDiario: 150,
  presupuestoDiaUsd: 3,
  costoUsd: COSTO_UTILIDAD_USD,
};

export const ESTADOS_PLANTILLA = [
  'sin_crear',
  'PENDING',
  'APPROVED',
  'REJECTED',
  'PAUSED',
  'DISABLED',
  'IN_APPEAL',
] as const;
export type EstadoMetaPlantilla = (typeof ESTADOS_PLANTILLA)[number];

export const esquemaEstadoPlantilla = z.object({
  estado: z.enum(ESTADOS_PLANTILLA),
  categoria: z.string().max(40).nullable(),
  motivo: z.string().max(300).nullable(),
  actualizadoEn: z.string().max(40),
  /** «meta» = lo dijo el aviso de Meta; «equipo» = lo marcó una persona en el panel (con auditoría). */
  fuente: z.enum(['meta', 'equipo']),
});
export type EstadoPlantilla = z.infer<typeof esquemaEstadoPlantilla>;

const SIN_CREAR: EstadoPlantilla = {
  estado: 'sin_crear',
  categoria: null,
  motivo: null,
  actualizadoEn: '',
  fuente: 'equipo',
};

const llavePlantilla = (nombre: string, idioma: string) => `${nombre}:${idioma}`;

async function leerConfig(db: D1Database, clave: string): Promise<unknown> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(clave)
    .first<{ valor: string }>();
  if (!f) return null;
  try {
    return JSON.parse(f.valor) as unknown;
  } catch (e) {
    console.error(`whatsapp falta: «${clave}» ilegible, van los de fábrica`, String(e));
    return null;
  }
}

async function guardarConfig(db: D1Database, clave: string, valor: unknown) {
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
    )
    .bind(clave, JSON.stringify(valor))
    .run();
}

export async function leerAjustesWhatsappFalta(db: D1Database): Promise<AjustesWhatsappFalta> {
  const v = await leerConfig(db, CLAVE_AJUSTES);
  if (!v) return AJUSTES_WHATSAPP_FALTA_DE_FABRICA;
  const r = esquemaAjustesWhatsappFalta.safeParse({
    ...AJUSTES_WHATSAPP_FALTA_DE_FABRICA,
    ...(v as object),
  });
  if (r.success) return r.data;
  console.error('whatsapp falta: ajustes inválidos, van los de fábrica', r.error.message);
  return AJUSTES_WHATSAPP_FALTA_DE_FABRICA;
}

export const guardarAjustesWhatsappFalta = (db: D1Database, a: AjustesWhatsappFalta) =>
  guardarConfig(db, CLAVE_AJUSTES, a);

/** C-WHATSAPP-PEDIDOS: el estado guardado de todas las plantillas (el tablero de avisos lo muestra). */
export const leerPlantillasEstado = (db: D1Database) => leerPlantillas(db);

async function leerPlantillas(db: D1Database): Promise<Record<string, EstadoPlantilla>> {
  const v = await leerConfig(db, CLAVE_PLANTILLAS);
  const r = z.record(z.string(), esquemaEstadoPlantilla).safeParse(v ?? {});
  if (r.success) return r.data;
  console.error('whatsapp falta: estado de plantillas inválido', r.error.message);
  return {};
}

export async function estadoDePlantilla(
  db: D1Database,
  def: Pick<PlantillaEnMeta, 'nombre' | 'idioma'>,
): Promise<EstadoPlantilla> {
  return (await leerPlantillas(db))[llavePlantilla(def.nombre, def.idioma)] ?? SIN_CREAR;
}

/** Guarda el estado de una plantilla (del aviso de Meta o del panel). Solo escribe si cambió. */
export async function guardarEstadoPlantilla(
  db: D1Database,
  nombre: string,
  idioma: string,
  e: Omit<EstadoPlantilla, 'actualizadoEn'>,
): Promise<boolean> {
  const todas = await leerPlantillas(db);
  const llave = llavePlantilla(nombre, idioma);
  const antes = todas[llave];
  if (
    antes &&
    antes.estado === e.estado &&
    antes.categoria === e.categoria &&
    antes.motivo === e.motivo
  )
    return false;
  todas[llave] = { ...e, actualizadoEn: new Date().toISOString() };
  await guardarConfig(db, CLAVE_PLANTILLAS, todas);
  return true;
}

/**
 * La plantilla aprobada sirve solo si además se SABE que es de UTILIDAD (Meta puede recategorizarla).
 * Sin categoría conocida no se asume nada: no se envía hasta saberla (aviso de Meta o el panel).
 */
export const plantillaUsable = (e: EstadoPlantilla) =>
  e.estado === 'APPROVED' && e.categoria === PLANTILLA_FALTA_CATEGORIA;

// ───────────────────────── ¿Está listo el canal? ─────────────────────────

export type MotivoCanal =
  | 'sin_credenciales'
  | 'proveedor_sin_plantilla'
  | 'plantilla_no_aprobada'
  | 'plantilla_sin_categoria'
  | 'plantilla_no_es_utilidad';

export type EstadoCanal = {
  listo: boolean;
  motivo: MotivoCanal | null;
  plantilla: EstadoPlantilla;
  ajustes: AjustesWhatsappFalta;
};

/** Credenciales primero (sin leer la base): sin ellas no hay nada que mirar. */
function motivoSinBase(env: Env): MotivoCanal | null {
  if (!whatsappConfigurado(env)) return 'sin_credenciales';
  if (proveedorWhatsapp(env) !== 'meta') return 'proveedor_sin_plantilla';
  return null;
}

export async function estadoCanal(
  env: Env,
  db: D1Database,
  idioma: Idioma = 'es',
): Promise<EstadoCanal> {
  return (await estadosCanal(env, db))[idioma];
}

/** C-WHATSAPP-FALTA-IDIOMAS: el canal de cada idioma (cada uno con su plantilla), con una lectura. */
export async function estadosCanal(env: Env, db: D1Database): Promise<Record<Idioma, EstadoCanal>> {
  const [ajustes, plantillas] = await Promise.all([
    leerAjustesWhatsappFalta(db),
    leerPlantillas(db),
  ]);
  return {
    es: canalDeIdioma(env, ajustes, plantillas, 'es'),
    en: canalDeIdioma(env, ajustes, plantillas, 'en'),
  };
}

function canalDeIdioma(
  env: Env,
  ajustes: AjustesWhatsappFalta,
  plantillas: Record<string, EstadoPlantilla>,
  idioma: Idioma,
): EstadoCanal {
  const def = PLANTILLAS_FALTA[idioma];
  const plantilla = def
    ? (plantillas[llavePlantilla(def.nombre, def.idioma)] ?? SIN_CREAR)
    : SIN_CREAR;
  const sinBase = motivoSinBase(env);
  const motivo: MotivoCanal | null =
    sinBase ??
    (plantilla.estado !== 'APPROVED'
      ? 'plantilla_no_aprobada'
      : !plantilla.categoria
        ? 'plantilla_sin_categoria'
        : !plantillaUsable(plantilla)
          ? 'plantilla_no_es_utilidad'
          : null);
  return { listo: motivo === null, motivo, plantilla, ajustes };
}

// ───────────────────────── Lo que le falta, en palabras ─────────────────────────

/** Las faltas que se le dicen por WhatsApp (solo lo que depende del conductor). */
export const FALTAS_WHATSAPP = [
  'actualizar',
  'telefono',
  'cara',
  'documento',
  'repetir',
  'vehiculo',
  'placa',
  // C-FOTO-VEHICULO-PARA-EMPEZAR: la foto del frente, la que ve el cliente.
  'foto_vehiculo',
  'vehiculo_enviar',
  'vehiculo_corregir',
  'saldo',
  'papeles',
  'conectarse',
  // C-PEDIR-NO-QUITA-VERDE: lo que el equipo pidió de nuevo (una foto o un documento).
  'pedido',
  // C-TRABADAS-AUTO: el aviso al conductor trabado mientras Meta aprueba su plantilla propia.
  'trabada_solicitudes',
  'trabada_actualiza',
  'trabada_avisos',
  'trabada_conectate',
  'trabada_sin_conexion',
  'trabada_viaje',
] as const;
export type FaltaWhatsapp = (typeof FALTAS_WHATSAPP)[number];

/** El nombre del documento de identidad en cada país (así lo llama la gente). */
const DOCUMENTO_DEL_PAIS: Record<string, string> = {
  VE: 'tu cédula',
  CO: 'tu cédula',
  EC: 'tu cédula',
  PE: 'tu DNI',
  AR: 'tu DNI',
  MX: 'tu INE',
  US: 'tu documento de identidad',
};

/** C-WHATSAPP-FALTA-IDIOMAS: cada texto de {{2}} en los dos idiomas de las plantillas. */
const TEXTOS_FALTA = {
  es: {
    veh: (tipo: string | null | undefined) =>
      tipo === 'moto' ? 'tu moto' : tipo === 'carro' ? 'tu carro' : 'tu vehículo',
    documento: (pais: string | null) =>
      `subir la foto de ${DOCUMENTO_DEL_PAIS[pais ?? ''] ?? 'tu documento de identidad'}`,
    actualizar: 'actualizar la app Divoox Driver',
    telefono: 'confirmar tu celular',
    enviar: (v: string) => `enviar ${v} a revisión`,
    cara: 'tomarte la foto de la cara',
    repetir: 'repetir la foto que te pedimos',
    enviarFotos: 'enviar tus fotos a revisión',
    placa: (v: string) => `escribir la placa de ${v}`,
    fotoVehiculo: (v: string) => `subir la foto de ${v}, la que ve tu cliente`,
    registrar: (v: string) => `registrar ${v} con su placa`,
    corregir: (v: string) => `corregir lo que te pedimos de ${v}`,
    elegir: (v: string) => `elegir ${v} para trabajar`,
    saldo: 'recargar saldo en tu billetera',
    papeles: 'subir tus papeles',
    encender: 'encender tu servicio y conectarte',
    conectarte: 'conectarte en la app',
    cuandoAbra: 'para cuando abramos en tu ciudad',
  },
  en: {
    veh: (tipo: string | null | undefined) =>
      tipo === 'moto' ? 'your motorcycle' : tipo === 'carro' ? 'your car' : 'your vehicle',
    documento: (pais: string | null) =>
      `upload a photo of ${pais === 'US' ? 'your driver’s license or state ID' : 'your ID'}`,
    actualizar: 'update the Divoox Driver app',
    telefono: 'confirm your phone number',
    enviar: (v: string) => `send ${v} for review`,
    cara: 'take your face photo',
    repetir: 'retake the photo we asked for',
    enviarFotos: 'send your photos for review',
    placa: (v: string) => `add the license plate of ${v}`,
    fotoVehiculo: (v: string) => `upload the photo of ${v}, the one your customer sees`,
    registrar: (v: string) => `register ${v} with its license plate`,
    corregir: (v: string) => `fix what we asked for on ${v}`,
    elegir: (v: string) => `choose ${v} to drive with`,
    saldo: 'add funds to your wallet',
    papeles: 'upload your documents',
    encender: 'turn on your service and go online',
    conectarte: 'go online in the app',
    cuandoAbra: 'for when we open in your city',
  },
} as const;

/**
 * La falta y su texto corto (va en {{2}}): sale del PRIMER paso que le toca A ÉL en su barra de
 * activación, en el MISMO orden que ve el panel. Lo que le toca al equipo, o nada, devuelve null
 * (no se le escribe). Pieza pura.
 *
 * C-WHATSAPP-FALTA-COHERENTE (4 dic 2026, caso Nefer Dario): antes solo se miraba `siguiente`. Si el
 * primer paso era del equipo (por ejemplo, aprobar la identidad) y más abajo había uno suyo (registrar
 * el vehículo), el perfil decía «le falta» y el WhatsApp «no hay nada que le toque»: dos pantallas
 * contradiciéndose. También devolvía null a quien espera su ciudad aunque el perfil sí le pidiera su
 * vehículo. Ahora se busca el primer paso suyo en toda la barra y, a quien espera, se le dice que es
 * «para cuando abramos en tu ciudad»: la plantilla aprobada no le promete viajes hoy.
 */
export function faltaDeBarra(
  b: Pick<Activacion, 'listo' | 'recibiendo' | 'siguiente' | 'pasos' | 'vehiculo' | 'enEspera'>,
  o: { pais: string | null; appVieja: boolean; idioma?: Idioma },
): { clave: FaltaWhatsapp; texto: string } | null {
  const T = TEXTOS_FALTA[o.idioma === 'en' ? 'en' : 'es'];
  if (b.recibiendo) return null;
  // Con la app vieja no puede dar ningún otro paso: esto va primero.
  if (o.appVieja) return { clave: 'actualizar', texto: T.actualizar };
  const veh = T.veh(b.vehiculo?.tipo);
  // C-VEHICULO-SIN-ENVIAR: registrado y sin enviar se le dice aunque ya trabaje en su plazo.
  const sinEnviar = b.pasos.find(
    (p) => p.falta === 'vehiculo_sin_enviar' && p.estado !== 'hecho' && p.quien === 'conductor',
  );
  // El primer paso suyo que de verdad lo frena, igual que la lista de «lo que le falta» del panel.
  // No se mira solo `siguiente`: puede ser del equipo y el suyo venir después.
  const suyo = b.listo
    ? null
    : (b.pasos.find(
        (p) =>
          p.estado !== 'hecho' && !p.opcional && p.clave !== 'conectado' && p.quien === 'conductor',
      ) ??
      // Si lo único que queda es conectarse, se le recuerda (el panel dice «puede trabajar»), salvo
      // que espere su ciudad: ahí conectarse no le da viajes todavía y el perfil no se lo pide.
      (!b.enEspera && b.siguiente?.clave === 'conectado' && b.siguiente.quien === 'conductor'
        ? b.siguiente
        : null));
  if (!suyo) return sinEnviar ? { clave: 'vehiculo_enviar', texto: T.enviar(veh) } : null;
  let r: { clave: FaltaWhatsapp; texto: string } | null;
  switch (suyo.clave) {
    case 'telefono':
      r = { clave: 'telefono', texto: T.telefono };
      break;
    case 'cara':
      r = { clave: 'cara', texto: T.cara };
      break;
    case 'documento':
      r = { clave: 'documento', texto: T.documento(o.pais) };
      break;
    case 'identidad':
      r =
        suyo.estado === 'problema'
          ? { clave: 'repetir', texto: T.repetir }
          : { clave: 'documento', texto: T.enviarFotos };
      break;
    case 'vehiculo':
      r =
        suyo.falta === 'sin_placa'
          ? { clave: 'placa', texto: T.placa(veh) }
          : { clave: 'vehiculo', texto: T.registrar(veh) };
      break;
    case 'foto_vehiculo':
      r = { clave: 'foto_vehiculo', texto: T.fotoVehiculo(veh) };
      break;
    case 'vehiculo_aprobado':
      r =
        suyo.falta === 'vehiculo_rechazado' || suyo.estado === 'problema'
          ? { clave: 'vehiculo_corregir', texto: T.corregir(veh) }
          : { clave: 'vehiculo_enviar', texto: T.enviar(veh) };
      break;
    case 'vehiculo_activo':
      r = { clave: 'vehiculo_enviar', texto: T.elegir(veh) };
      break;
    case 'saldo':
      r = { clave: 'saldo', texto: T.saldo };
      break;
    case 'papeles':
    case 'papeles_pais':
      r = { clave: 'papeles', texto: T.papeles };
      break;
    case 'conectado':
      r = {
        clave: 'conectarse',
        texto: suyo.falta === 'sin_servicio_encendido' ? T.encender : T.conectarte,
      };
      break;
    default:
      r = sinEnviar ? { clave: 'vehiculo_enviar', texto: T.enviar(veh) } : null;
  }
  // A quien espera su ciudad no se le promete que hoy empieza: lo suyo es para el día que abramos.
  if (r && b.enEspera && r.clave !== 'actualizar')
    return { ...r, texto: `${r.texto} ${T.cuandoAbra}` };
  return r;
}

/** ¿Hay alguna mínima de Driver puesta, en Configuración o en la variable? */
export async function hayMinimaDriver(env: Env, db: D1Database): Promise<boolean> {
  const [android, ios] = await Promise.all([
    versionesDe(db, env, 'repartidor', 'android'),
    versionesDe(db, env, 'repartidor', 'ios'),
  ]);
  return Boolean(android.minima || ios.minima);
}

/**
 * ¿Su versión de Driver lo está frenando? Su última entrada fue con una más vieja que la mínima vigente
 * (la de Configuración o la de APP_VERSION_MINIMA). C-ACTUALIZAR-COMO-LOS-GRANDES: a quien lleva un viaje
 * o pedido nunca se le dice; a un conectado, solo si la mínima es crítica (la de rutina no le quita nada).
 */
export async function appVieja(env: Env, db: D1Database, id: string): Promise<boolean> {
  const f = await db
    .prepare(
      `SELECT version, plataforma FROM rastro_cuenta WHERE usuario_id = ? AND app = 'repartidor' AND version IS NOT NULL
          AND (plataforma IS NULL OR plataforma NOT LIKE 'web%')
        ORDER BY creado_en DESC LIMIT 1`,
    )
    .bind(id)
    .first<{ version: string; plataforma: string | null }>();
  const version = /^\d+\.\d+\.\d+/.exec(f?.version ?? '')?.[0];
  if (!version) return false;
  // C-VERSION-MINIMA-POR-PLATAFORMA: el mínimo de Android no cuenta para quien entró con un iPhone.
  const v = await versionesDe(db, env, 'repartidor', f?.plataforma ?? null);
  // C-LO-NUEVO-EN-TU-APP: la de rutina no lo frena hasta que llega su madrugada.
  if (!(await minimaLeRige(db, v, version, id))) return false;
  const s = await situacionConductor(db, id);
  if (s.trabajando || s.recienTermino) return false;
  return vieneDeAfuera(s) || versionMenor(version, v.critica);
}

// ───────────────────────── Consentimiento, historial y presupuesto ─────────────────────────

export type MotivoConsentimiento =
  | 'cuenta_interna'
  | 'zona_revision'
  | 'sin_celular'
  | 'no_confirmo_por_whatsapp'
  | 'celular_cambio'
  | 'whatsapp_fallo'
  | 'baja';

type FilaConsentimiento = {
  id: string;
  telefono: string | null;
  verificado: string | null;
  canal: string | null;
  tel_codigo: string | null;
  entrega: string | null;
  baja: number;
  pais: string | null;
  zona: string | null;
  interna: number;
  /** C-ALTA-EQUIPO: quién del equipo la registró (con el consentimiento de WhatsApp marcado). */
  alta: string | null;
};

/**
 * C-WHATSAPP-FALTA: nunca a una cuenta nuestra (de prueba, correo de windoce.com o «Soporte» en el
 * nombre) ni a la zona de revisión de las tiendas (la usa el revisor de Apple). La misma regla que el
 * canario de pánico (panicoZona.ts). En SQL, alias `u` = usuarios.
 */
export const SQL_CUENTA_INTERNA = (u = 'u') =>
  `(${u}.es_prueba = 1 OR lower(${u}.correo) LIKE '%@windoce.com' OR lower(${u}.nombre) LIKE '%soporte%')`;

/**
 * CONSENTIMIENTO (C-WHATSAPP-FALTA): el canal WhatsApp vale SOLO para quien confirmó su celular ACTUAL
 * con el código que le llegó por WhatsApp (pidió el código, lo recibió en WhatsApp y lo escribió). La
 * casilla de SMS no vale para WhatsApp (es otro canal). La baja de los recordatorios lo apaga todo.
 * Una lectura para todos los dados.
 */
export async function consentimientos(
  db: D1Database,
  ids: readonly string[],
): Promise<
  Map<
    string,
    { ok: boolean; motivo: MotivoConsentimiento | null; para: string | null; pais?: string | null }
  >
> {
  const r = new Map<
    string,
    { ok: boolean; motivo: MotivoConsentimiento | null; para: string | null; pais?: string | null }
  >();
  const lista = [...new Set(ids)];
  for (let i = 0; i < lista.length; i += 80) {
    const lote = lista.slice(i, i + 80);
    const { results } = await db
      .prepare(
        `WITH ids AS MATERIALIZED (SELECT value AS id FROM json_each(?))
         SELECT u.id, u.telefono, u.telefono_verificado_en AS verificado, ct.canal, ct.telefono AS tel_codigo,
                u.alta_equipo_por AS alta,
                (SELECT s.entrega FROM sms_enviados s WHERE s.referencia = ct.referencia AND ct.referencia IS NOT NULL LIMIT 1) AS entrega,
                EXISTS (SELECT 1 FROM rezagados_bajas b WHERE b.usuario_id = u.id) AS baja,
                -- C-WHATSAPP-PAIS: el país con la misma regla de sus papeles (para escribir su número).
                (SELECT ${paisConLugarSql('z', 'rp', 'u')} FROM zonas z
                  WHERE z.id = COALESCE(${zonaRealSql('rp', 'u')}, rp.zona_id, 'US-FL-MIAMI')) AS pais,
                ${zonaRealSql('rp', 'u')} AS zona, ${SQL_CUENTA_INTERNA('u')} AS interna
           FROM ids JOIN usuarios u ON u.id = ids.id
           LEFT JOIN codigos_telefono ct ON ct.usuario_id = u.id
           LEFT JOIN repartidores rp ON rp.usuario_id = u.id`,
      )
      .bind(JSON.stringify(lote))
      .all<FilaConsentimiento>();
    for (const f of results) {
      const para = telefonoE164(f.telefono, f.pais);
      const motivo: MotivoConsentimiento | null = Number(f.interna)
        ? 'cuenta_interna'
        : f.zona === ZONA_REVISION_TIENDAS
          ? 'zona_revision'
          : Number(f.baja)
            ? 'baja'
            : !para
              ? 'sin_celular'
              : // C-ALTA-EQUIPO: la registró el equipo con su «sí» a WhatsApp; mientras no confirme
                // por WhatsApp, vale su celular de la cuenta (el que escribió el equipo).
                f.alta && !(f.verificado && f.canal === 'whatsapp')
                ? null
                : !f.verificado || f.canal !== 'whatsapp'
                  ? 'no_confirmo_por_whatsapp'
                  : f.tel_codigo !== para
                    ? 'celular_cambio'
                    : f.entrega === 'failed'
                      ? 'whatsapp_fallo'
                      : null;
      r.set(f.id, {
        ok: motivo === null,
        motivo,
        para: motivo === null ? para : null,
        pais: f.pais,
      });
    }
  }
  return r;
}

export type HistorialWhatsapp = { ultimoEn: string | null; porPaso: Map<string, number> };

/** Lo que ya se le mandó por WhatsApp: el último intento y cuántos salieron por cada paso. */
export async function historiales(
  db: D1Database,
  ids: readonly string[],
): Promise<Map<string, HistorialWhatsapp>> {
  const r = new Map<string, HistorialWhatsapp>();
  const lista = [...new Set(ids)];
  for (let i = 0; i < lista.length; i += 80) {
    const lote = lista.slice(i, i + 80);
    const { results } = await db
      .prepare(
        // Un rechazo de Meta («fallido») también cuenta: un envío que siempre falla no se repite sin fin.
        // Lo «omitido» (solo existe en el sitio de pruebas, C-PRUEBAS-SOLO-AUTORIZADOS), igual.
        `SELECT usuario_id, paso, SUM(estado IN ('enviado', 'entregado', 'fallido', 'omitido')) AS salieron, MAX(creado_en) AS ultimo
           FROM rezagados_mensajes WHERE canal = 'whatsapp' AND estado <> 'sin_destino'
            AND usuario_id IN (${lote.map(() => '?').join(',')})
          GROUP BY usuario_id, paso`,
      )
      .bind(...lote)
      .all<{ usuario_id: string; paso: string; salieron: number; ultimo: string }>();
    for (const f of results) {
      const h = r.get(f.usuario_id) ?? { ultimoEn: null, porPaso: new Map<string, number>() };
      h.porPaso.set(f.paso, Number(f.salieron));
      if (!h.ultimoEn || f.ultimo > h.ultimoEn) h.ultimoEn = f.ultimo;
      r.set(f.usuario_id, h);
    }
  }
  return r;
}

const sqlFecha = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ');
const horasDesde = (desde: string, ahora: Date) =>
  (ahora.getTime() - new Date(`${desde.replace(' ', 'T')}Z`).getTime()) / 3_600_000;

/** Lo que salió en las últimas 24 horas (por el índice de fecha). */
export async function gastoDelDia(
  db: D1Database,
  ajustes: AjustesWhatsappFalta,
  ahora = new Date(),
): Promise<{ mensajes: number; usd: number }> {
  const f = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM rezagados_mensajes WHERE creado_en >= ? AND canal = 'whatsapp' AND estado IN ('enviado', 'entregado')",
    )
    .bind(sqlFecha(new Date(ahora.getTime() - 86_400_000)))
    .first<{ n: number }>();
  const mensajes = Number(f?.n ?? 0);
  return { mensajes, usd: Math.round(mensajes * ajustes.costoUsd * 1000) / 1000 };
}

/** ¿Cabe uno más hoy? (mensajes y dólares). */
export const cabeOtro = (g: { mensajes: number; usd: number }, a: AjustesWhatsappFalta) =>
  g.mensajes < a.topeDiario && g.usd + a.costoUsd <= a.presupuestoDiaUsd + 1e-9;

// ───────────────────────── Decidir y enviar ─────────────────────────

export type MotivoNo =
  | MotivoCanal
  | MotivoConsentimiento
  | 'pais_apagado'
  | 'idioma_sin_plantilla'
  | 'nada_que_le_toque'
  | 'tope_paso'
  | 'ya_hoy'
  | 'tope_diario'
  | 'no_es_conductor';

export type Persona = {
  id: string;
  nombre: string;
  /** El idioma en que se le manda (el de su cuenta, o el que eligió el equipo en el panel). */
  idioma: Idioma;
  /** C-WHATSAPP-FALTA-IDIOMAS: el de su cuenta, cuando el equipo eligió otro. */
  idiomaCuenta?: Idioma;
  pais: string | null;
  rol: string;
};

export type Evaluacion = {
  persona: Persona;
  falta: { clave: FaltaWhatsapp; texto: string } | null;
  /** El texto exacto que le llegaría (vista previa). */
  texto: string | null;
  puede: boolean;
  motivo: MotivoNo | null;
  /** Cuántos le salieron ya por ese paso y cuándo fue el último. */
  delPaso: number;
  ultimoEn: string | null;
  para: string | null;
  /** C-WHATSAPP-FALTA-IDIOMAS: en qué idiomas se le puede mandar ahora (plantilla aprobada). */
  idiomas: Record<Idioma, boolean>;
};

const primerNombre = (nombre: string) =>
  (nombre.trim().split(/\s+/)[0] || nombre.trim()).slice(0, 30);

type Contexto = {
  /** El de español: los ajustes (países, topes) son los mismos para los dos idiomas. */
  canal: EstadoCanal;
  canales: Record<Idioma, EstadoCanal>;
  consentimiento: Awaited<ReturnType<typeof consentimientos>>;
  historial: Awaited<ReturnType<typeof historiales>>;
  gasto: { mensajes: number; usd: number };
};

async function contexto(env: Env, db: D1Database, ids: readonly string[], ahora: Date) {
  const canales = await estadosCanal(env, db);
  const canal = canales.es;
  const [consentimiento, historial, gasto] = await Promise.all([
    consentimientos(db, ids),
    historiales(db, ids),
    gastoDelDia(db, canal.ajustes, ahora),
  ]);
  return { canal, canales, consentimiento, historial, gasto } satisfies Contexto;
}

/**
 * Decide si se le puede mandar AHORA y arma el texto exacto. Lee su barra de activación (la misma del
 * panel y del reparto). Nunca escribe. Nada se salta, tampoco a mano: ni el consentimiento, ni las 24
 * horas, ni el tope por paso, ni la plantilla, ni el país, ni el presupuesto.
 */
async function evaluarCon(
  env: Env,
  db: D1Database,
  p: Persona,
  ctx: Contexto,
  o: { ahora: Date; barra?: Activacion; faltaFija?: { clave: FaltaWhatsapp; texto: string } },
): Promise<Evaluacion> {
  const h = ctx.historial.get(p.id);
  const idiomas = { es: ctx.canales.es.listo, en: ctx.canales.en.listo };
  const base = {
    persona: p,
    falta: null,
    texto: null,
    delPaso: 0,
    ultimoEn: h?.ultimoEn ?? null,
    para: null,
    idiomas,
  };
  const no = (motivo: MotivoNo, extra: Partial<Evaluacion> = {}): Evaluacion => ({
    ...base,
    ...extra,
    puede: false,
    motivo,
  });
  if (p.rol !== 'repartidor') return no('no_es_conductor');
  // Lo nuestro y la zona de revisión de las tiendas, antes que nada (ni se mira su barra).
  const c = ctx.consentimiento.get(p.id);
  if (c?.motivo === 'cuenta_interna' || c?.motivo === 'zona_revision') return no(c.motivo);
  // Lo que le falta y su texto se arman siempre (la vista previa lo muestra aunque no se pueda enviar).
  const barra = o.barra ?? (await barraActivacion(db, p.id));
  // C-WHATSAPP-FALTA-IDIOMAS: el texto va entero en el idioma en que se le manda (o se elige).
  const def = PLANTILLAS_FALTA[p.idioma] ?? null;
  const vista = def ?? PLANTILLAS_FALTA.es;
  // C-PEDIR-NO-QUITA-VERDE: el pedido de una foto trae su propio texto (no sale de la barra).
  const falta =
    o.faltaFija ??
    faltaDeBarra(barra, {
      pais: p.pais,
      appVieja: await appVieja(env, db, p.id),
      idioma: def ? p.idioma : 'es',
    });
  const texto =
    falta && vista ? textoDePlantilla(vista, primerNombre(p.nombre), falta.texto) : null;
  const delPaso = falta ? (h?.porPaso.get(falta.clave) ?? 0) : 0;
  const extra = { falta, texto, delPaso };
  if (!falta) return no('nada_que_le_toque', extra);
  const canal = ctx.canales[p.idioma];
  // Su idioma todavía sin plantilla aprobada, pero el otro sí: el panel ofrece mandarlo en ese.
  if ((!def || !canal.listo) && (ctx.canales.es.listo || ctx.canales.en.listo))
    return no('idioma_sin_plantilla', extra);
  if (!canal.listo) return no(canal.motivo ?? 'plantilla_no_aprobada', extra);
  if (!p.pais || !ctx.canal.ajustes.paises[p.pais]) return no('pais_apagado', extra);
  if (!c?.ok) return no(c?.motivo ?? 'no_confirmo_por_whatsapp', extra);
  if (delPaso >= MAX_POR_PASO) return no('tope_paso', extra);
  const reciente = Boolean(h?.ultimoEn && horasDesde(h.ultimoEn, o.ahora) < HORAS_ENTRE_MENSAJES);
  if (!cabeOtro(ctx.gasto, ctx.canal.ajustes)) return no('tope_diario', extra);
  if (reciente) return no('ya_hoy', extra);
  return { ...base, ...extra, puede: true, motivo: null, para: c.para };
}

/** Para el panel (un conductor): solo lee. */
export async function evaluarUno(
  env: Env,
  db: D1Database,
  p: Persona,
  o: { ahora?: Date; faltaFija?: { clave: FaltaWhatsapp; texto: string } } = {},
) {
  const ahora = o.ahora ?? new Date();
  const ctx = await contexto(env, db, [p.id], ahora);
  return {
    evaluacion: await evaluarCon(env, db, p, ctx, { ahora, faltaFija: o.faltaFija }),
    canal: ctx.canal,
    gasto: ctx.gasto,
  };
}

const TIEMPO_MS = 10_000;
const META_REAL = 'https://graph.facebook.com';
export function baseMeta(env: Env) {
  try {
    const o = new URL(env.META_WHATSAPP_API_URL ?? META_REAL);
    return o.hostname === 'localhost' || o.hostname === '127.0.0.1' ? o.origin : META_REAL;
  } catch {
    return META_REAL;
  }
}

/**
 * C-WHATSAPP-PLANTILLAS-SYNC (29 nov 2026, caso Ruben Mendoza): el estado de TODAS nuestras plantillas
 * se lee de Meta, no solo del aviso (webhook). El aviso de Meta no llegó cuando se aprobaron
 * `divoox_driver_activado` (es y en_US) y la base siguió en PENDING: el conductor activado no recibió
 * su WhatsApp. Ahora el reloj lo pregunta cada hora y el panel al abrirse, con UNA lectura a Meta, y
 * solo escribe si algo cambió. La cuenta de WhatsApp Business (WABA) no es secreta.
 */
export const WABA_DIVOOX = '2670238166742449';

export type ResultadoSyncPlantillas = {
  consultadas: number;
  cambiadas: number;
  faltan: string[];
  error: string | null;
};

export async function sincronizarPlantillasMeta(
  env: Env,
  db: D1Database,
): Promise<ResultadoSyncPlantillas> {
  const r: ResultadoSyncPlantillas = { consultadas: 0, cambiadas: 0, faltan: [], error: null };
  if (motivoSinBase(env)) return { ...r, error: 'sin_credenciales' };
  const waba = /^\d{5,25}$/.test(env.META_WHATSAPP_WABA_ID ?? '')
    ? env.META_WHATSAPP_WABA_ID!
    : WABA_DIVOOX;
  const version = /^v\d+\.\d+$/.test(env.META_WHATSAPP_VERSION ?? '')
    ? env.META_WHATSAPP_VERSION!
    : 'v25.0';
  let lista: {
    name?: string;
    language?: string;
    status?: string;
    category?: string;
    rejected_reason?: string;
  }[];
  try {
    const res = await fetch(
      `${baseMeta(env)}/${version}/${waba}/message_templates?fields=name,language,status,category,rejected_reason&limit=200`,
      {
        headers: { authorization: `Bearer ${env.META_WHATSAPP_TOKEN}` },
        signal: AbortSignal.timeout(TIEMPO_MS),
      },
    );
    const j = (await res.json().catch(() => null)) as {
      data?: typeof lista;
      error?: { message?: string; code?: number };
    } | null;
    if (!res.ok || !Array.isArray(j?.data))
      throw new Error(
        `${j?.error?.code ?? res.status} ${j?.error?.message ?? 'respuesta sin lista'}`,
      );
    lista = j.data;
  } catch (e) {
    const motivo = `meta: ${String(e instanceof Error ? e.message : e)}`.slice(0, 200);
    await guardarError(db, 'WHATSAPP', 'whatsapp/plantillas-sync', new Error(motivo)).catch(
      (x: unknown) => console.error('whatsapp plantillas: no se pudo anotar el error', String(x)),
    );
    return { ...r, error: motivo };
  }
  for (const def of PLANTILLAS_SEGUIDAS) {
    const t = lista.find((x) => x.name === def.nombre && x.language === def.idioma);
    if (!t) {
      r.faltan.push(`${def.nombre}:${def.idioma}`);
      continue;
    }
    r.consultadas++;
    const estado = (ESTADOS_PLANTILLA as readonly string[]).includes(String(t.status))
      ? (t.status as EstadoMetaPlantilla)
      : 'PENDING';
    const cambio = await guardarEstadoPlantilla(db, def.nombre, def.idioma, {
      estado,
      categoria: t.category ? String(t.category).toUpperCase().slice(0, 40) : null,
      motivo:
        t.rejected_reason && t.rejected_reason !== 'NONE'
          ? String(t.rejected_reason).slice(0, 300)
          : null,
      fuente: 'meta',
    });
    if (cambio) r.cambiadas++;
  }
  return r;
}

/** Manda la plantilla por la API de Meta. Devuelve el wamid o lanza con el motivo. */
async function mandarPorMeta(
  env: Env,
  def: DefinicionPlantillaFalta,
  para: string,
  nombre: string,
  falta: string,
) {
  await exigirAutorizado(env, 'numero', para);
  const version = /^v\d+\.\d+$/.test(env.META_WHATSAPP_VERSION ?? '')
    ? env.META_WHATSAPP_VERSION!
    : 'v25.0';
  const res = await fetch(
    `${baseMeta(env)}/${version}/${encodeURIComponent(env.META_WHATSAPP_PHONE_ID ?? '')}/messages`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.META_WHATSAPP_TOKEN}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(envioEnMeta(def, para, nombre, falta)),
      signal: AbortSignal.timeout(TIEMPO_MS),
    },
  );
  const r = (await res.json().catch(() => null)) as {
    messages?: { id?: string }[];
    error?: { message?: string; code?: number };
  } | null;
  const id = r?.messages?.[0]?.id;
  if (!res.ok || !id)
    throw new Error(`${r?.error?.code ?? res.status} ${r?.error?.message ?? 'sin identificador'}`);
  return id;
}

export let ultimoErrorWhatsappFalta: { cuando: string; motivo: string } | null = null;
/** Solo para pruebas. */
export function olvidarErrorWhatsappFalta() {
  ultimoErrorWhatsappFalta = null;
}

export type ResultadoEnvio = {
  estado: 'enviado' | 'fallido' | 'omitido';
  detalle: string;
  id: string;
};

/**
 * Manda la evaluación ya aprobada (`puede`) y deja UNA fila en rezagados_mensajes, salga o no. Un
 * fallo de Meta queda escrito («fallido», con su motivo), en el canario y en errores_servidor, y
 * cuenta para los tres por paso.
 * C-WHATSAPP-FALTA (auditoría): a mano, la fila de auditoria_admin se RESERVA antes de llamar a Meta
 * (si no se puede escribir, no sale nada) y se completa después con el resultado: nunca queda un
 * mensaje enviado sin su registro.
 */
async function enviar(
  env: Env,
  db: D1Database,
  ev: Evaluacion,
  o: { origen: 'auto' | 'manual'; actorId: string | null; auditoria?: Record<string, unknown> },
): Promise<ResultadoEnvio> {
  const id = nuevoId();
  let auditoriaId: number | null = null;
  if (o.origen === 'manual' && o.actorId) {
    const reserva = await db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, NULL, ?)',
      )
      .bind(
        o.actorId,
        'whatsapp_falta_enviar',
        `usuario:${ev.persona.id}`,
        JSON.stringify({ falta: ev.falta?.clave, estado: 'enviando', mensaje: id, ...o.auditoria }),
      )
      .run();
    auditoriaId = Number(reserva.meta.last_row_id);
  }
  const def = PLANTILLAS_FALTA[ev.persona.idioma]!;
  let estado: ResultadoEnvio['estado'] = 'enviado';
  let detalle = 'meta';
  let referencia: string | null = null;
  try {
    referencia = await mandarPorMeta(
      env,
      def,
      ev.para!,
      primerNombre(ev.persona.nombre),
      ev.falta!.texto,
    );
    ultimoErrorWhatsappFalta = null;
  } catch (e) {
    if (esOmitido(e)) {
      estado = 'omitido';
      detalle = e.message;
    } else {
      estado = 'fallido';
      detalle = `meta: ${String(e instanceof Error ? e.message : e)}`.slice(0, 200);
      ultimoErrorWhatsappFalta = { cuando: new Date().toISOString(), motivo: detalle };
      console.error('whatsapp falta: Meta no aceptó el mensaje', detalle);
      await guardarError(db, 'WHATSAPP', 'whatsapp/te-falta', new Error(detalle)).catch(
        (x: unknown) => console.error('whatsapp falta: no se pudo anotar el error', String(x)),
      );
    }
  }
  const fila = db
    .prepare(
      `INSERT INTO rezagados_mensajes (id, usuario_id, paso, canal, origen, numero, estado, detalle, referencia, texto, actor_id)
       VALUES (?, ?, ?, 'whatsapp', ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      ev.persona.id,
      ev.falta!.clave,
      o.origen,
      ev.delPaso + 1,
      estado,
      detalle,
      referencia,
      (ev.texto ?? '').slice(0, 1500),
      o.actorId,
    );
  // La fila del mensaje y la auditoría completa, juntas.
  await db.batch([
    fila,
    ...(auditoriaId
      ? [
          db
            .prepare('UPDATE auditoria_admin SET despues_json = ? WHERE id = ?')
            .bind(
              JSON.stringify({ falta: ev.falta?.clave, estado, mensaje: id, ...o.auditoria }),
              auditoriaId,
            ),
        ]
      : []),
  ]);
  return { estado, detalle, id };
}

/** A mano (ficha o Verificaciones): vuelve a decidir en el servidor, nunca confía en la vista previa. */
export async function enviarUno(
  env: Env,
  db: D1Database,
  p: Persona,
  o: { actorId: string; ahora?: Date; faltaFija?: { clave: FaltaWhatsapp; texto: string } },
): Promise<{ evaluacion: Evaluacion; resultado: ResultadoEnvio | null }> {
  const { evaluacion } = await evaluarUno(env, db, p, o);
  if (!evaluacion.puede) return { evaluacion, resultado: null };
  return {
    evaluacion,
    resultado: await enviar(env, db, evaluacion, { origen: 'manual', actorId: o.actorId }),
  };
}

/**
 * C-TRABADAS-AUTO (11 dic 2026): la plantilla «te falta» ya aprobada, con un texto fijo, mandada por
 * el reloj (sin persona detrás). Los MISMOS candados de siempre, sin saltarse ninguno: consentimiento,
 * una cada 24 horas por persona, tres por paso, plantilla aprobada, país y presupuesto del día.
 */
export async function enviarFaltaFijaAuto(
  env: Env,
  db: D1Database,
  p: Persona,
  falta: { clave: FaltaWhatsapp; texto: string },
  ahora?: Date,
): Promise<{ evaluacion: Evaluacion; resultado: ResultadoEnvio | null }> {
  const { evaluacion } = await evaluarUno(env, db, p, { ahora, faltaFija: falta });
  if (!evaluacion.puede) return { evaluacion, resultado: null };
  return {
    evaluacion,
    resultado: await enviar(env, db, evaluacion, { origen: 'auto', actorId: null }),
  };
}

// ───────────────────────── Varios a la vez (zona y reloj) ─────────────────────────

/**
 * Evalúa a varios con UNA lectura de consentimientos, una de historiales y una del gasto; cada uno
 * con su barra. Al enviar, el gasto del día se va sumando: nunca pasa el tope en medio del lote.
 */
export async function evaluarVarios(
  env: Env,
  db: D1Database,
  personas: readonly Persona[],
  o: {
    ahora?: Date;
    enviar?: {
      origen: 'auto' | 'manual';
      actorId: string | null;
      auditoria?: Record<string, unknown>;
    };
    /** El contexto ya leído (el reloj lo lee antes para filtrar sin mirar barras). */
    ctx?: Contexto;
    /** C-VEHICULO-SIN-FOTOS: solo sale si lo que le falta es exactamente esto (ciudad «solo foto»). */
    soloFalta?: FaltaWhatsapp;
    /** Cuántos mensajes pueden salir como mucho en esta llamada. */
    maximo?: number;
  } = {},
) {
  const ahora = o.ahora ?? new Date();
  const ctx =
    o.ctx ??
    (await contexto(
      env,
      db,
      personas.map((p) => p.id),
      ahora,
    ));
  const filas: (Evaluacion & { resultado: ResultadoEnvio | null })[] = [];
  let salieron = 0;
  for (const p of personas) {
    const ev = await evaluarCon(env, db, p, ctx, { ahora });
    let resultado: ResultadoEnvio | null = null;
    const leToca = !o.soloFalta || ev.falta?.clave === o.soloFalta;
    const cabe = o.maximo === undefined || salieron < o.maximo;
    if (ev.puede && o.enviar && leToca && cabe) {
      resultado = await enviar(env, db, ev, o.enviar);
      if (resultado.estado === 'enviado') salieron++;
      // Lo intentado cuenta para sus topes aunque Meta lo rechace; el gasto, solo lo que salió.
      const h = ctx.historial.get(p.id) ?? { ultimoEn: null, porPaso: new Map<string, number>() };
      h.ultimoEn = sqlFecha(ahora);
      h.porPaso.set(ev.falta!.clave, (h.porPaso.get(ev.falta!.clave) ?? 0) + 1);
      ctx.historial.set(p.id, h);
      if (resultado.estado === 'enviado') {
        ctx.gasto = {
          mensajes: ctx.gasto.mensajes + 1,
          usd: ctx.gasto.usd + ctx.canal.ajustes.costoUsd,
        };
      }
    }
    filas.push({ ...ev, resultado });
  }
  return { filas, canal: ctx.canal, gasto: ctx.gasto };
}

/**
 * Los conductores reales de una zona, de a LOTE_ZONA por página (los más nuevos primero), para «a
 * todos los trabados». La barra de cada uno dice si está trabado y en qué: quien ya recibe carreras
 * sale como «nada que le toque» y no se le manda nada.
 */
export async function conductoresDeZona(
  db: D1Database,
  zona: string,
  pagina = 0,
): Promise<Persona[]> {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, u.idioma, z.pais
         FROM usuarios u JOIN repartidores r ON r.usuario_id = u.id JOIN zonas z ON z.id = ${zonaRealSql('r', 'u')}
        WHERE z.id = ? AND z.id <> ? AND u.rol = 'repartidor' AND u.activo = 1 AND NOT ${SQL_CUENTA_INTERNA('u')}
        ORDER BY u.creado_en DESC LIMIT ${LOTE_ZONA} OFFSET ?`,
    )
    .bind(zona, ZONA_REVISION_TIENDAS, Math.max(0, Math.floor(pagina)) * LOTE_ZONA)
    .all<{ id: string; nombre: string; idioma: string; pais: string | null }>();
  return results.map((f) => ({
    id: f.id,
    nombre: f.nombre,
    idioma: f.idioma === 'en' ? 'en' : 'es',
    pais: f.pais,
    rol: 'repartidor',
  }));
}

export const CLAVE_CURSOR = 'whatsapp_falta_cursor';

/**
 * La vuelta del reloj (la llama correrRezagados): a los conductores trabados en un paso SUYO de las
 * zonas donde el vigilante está encendido, dentro del horario de su zona y quietos el plazo del
 * recordatorio que toca.
 * C-WHATSAPP-FALTA (revisión): ANTES de mirar ninguna barra se descarta, con una lectura por lote,
 * a quien no puede recibirlo (sin consentimiento, cuenta nuestra, zona de revisión, país apagado, ya
 * tuvo uno en 24 h o no cumplió el plazo) y se corta por el presupuesto del día: así los que no pueden
 * no tapan a los demás ni gastan lecturas. Si quedan más de LOTE_VUELTA, un cursor guardado en
 * `config` hace que la siguiente vuelta siga donde quedó (solo se escribe cuando hay más que el lote).
 * Sin canal listo no lee nada más que sus ajustes y no escribe nada.
 */
export async function vueltaWhatsappFalta(
  env: Env,
  db: D1Database,
  lista: readonly {
    id: string;
    rol: string;
    nombre: string;
    idioma: Idioma;
    pais: string | null;
    paso: string | null;
    horasQuieto: number;
    quietoDesde: string;
    zonaHoraria: string;
  }[],
  a: { plazosHoras: readonly number[]; horaDesde: number; horaHasta: number },
  ahora = new Date(),
  /**
   * C-VEHICULO-SIN-FOTOS: la vuelta aparte de las ciudades «solo foto del vehículo». Solo sale ese
   * paso, con su tope de mensajes y su propio cursor (para no mover el de la vuelta de siempre).
   */
  solo?: { falta: FaltaWhatsapp; maximo: number; cursor: string },
): Promise<{ enviados: number; evaluados: number; motivo: MotivoCanal | null }> {
  const claveCursor = solo?.cursor ?? CLAVE_CURSOR;
  const sinBase = motivoSinBase(env);
  if (sinBase) return { enviados: 0, evaluados: 0, motivo: sinBase };
  const posibles = lista.filter((c) => {
    if (
      c.rol !== 'repartidor' ||
      !c.paso ||
      c.paso === 'clave' ||
      c.paso === 'correo' ||
      c.paso === 'linea'
    )
      return false;
    const { minutos } = momentoEn(c.zonaHoraria, ahora);
    return minutos >= a.horaDesde * 60 && minutos < a.horaHasta * 60;
  });
  if (!posibles.length) return { enviados: 0, evaluados: 0, motivo: null };
  const canales = await estadosCanal(env, db);
  const canal = canales.es;
  // C-WHATSAPP-FALTA-IDIOMAS: cada uno recibe la de su idioma; sin ninguna aprobada, nada sale.
  if (!canal.listo && !canales.en.listo) return { enviados: 0, evaluados: 0, motivo: canal.motivo };
  const delPais = posibles.filter((c) => c.pais && canal.ajustes.paises[c.pais]);
  if (!delPais.length) return { enviados: 0, evaluados: 0, motivo: null };
  const ids = delPais.map((c) => c.id);
  const [consentimiento, historial, gasto] = await Promise.all([
    consentimientos(db, ids),
    historiales(db, ids),
    gastoDelDia(db, canal.ajustes, ahora),
  ]);
  if (!cabeOtro(gasto, canal.ajustes)) return { enviados: 0, evaluados: 0, motivo: null };
  const llave = (c: (typeof delPais)[number]) => `${c.quietoDesde}|${c.id}`;
  const listos = delPais
    .filter((c) => {
      if (!consentimiento.get(c.id)?.ok) return false;
      const h = historial.get(c.id);
      const yaSalieron = h ? [...h.porPaso.values()].reduce((s, n) => s + n, 0) : 0;
      const plazo = a.plazosHoras[Math.min(yaSalieron, a.plazosHoras.length - 1)] ?? Infinity;
      return (
        c.horasQuieto >= plazo &&
        !(h?.ultimoEn && horasDesde(h.ultimoEn, ahora) < HORAS_ENTRE_MENSAJES)
      );
    })
    // Primero quien lleva más tiempo esperando.
    .sort((x, y) => llave(x).localeCompare(llave(y)));
  if (!listos.length) return { enviados: 0, evaluados: 0, motivo: null };
  let tanda = listos;
  // La vuelta «solo foto» mira tantos como puede mandar: así su cursor no salta a quien no le tocó.
  const lote = solo ? Math.min(LOTE_VUELTA, solo.maximo) : LOTE_VUELTA;
  if (listos.length > lote) {
    const f = await db
      .prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(claveCursor)
      .first<{ valor: string }>();
    const cursor = f?.valor ?? '';
    const despues = listos.filter((c) => llave(c) > cursor);
    tanda = [...despues, ...listos.filter((c) => llave(c) <= cursor)].slice(0, lote);
    const ultimo = llave(tanda[tanda.length - 1]!);
    if (ultimo !== cursor)
      await db
        .prepare(
          `INSERT INTO config (clave, valor) VALUES (?, ?)
           ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
        )
        .bind(claveCursor, ultimo)
        .run();
  }
  const r = await evaluarVarios(
    env,
    db,
    tanda.map((c) => ({ id: c.id, nombre: c.nombre, idioma: c.idioma, pais: c.pais, rol: c.rol })),
    {
      ahora,
      enviar: { origen: 'auto', actorId: null },
      ctx: { canal, canales, consentimiento, historial, gasto },
      ...(solo ? { soloFalta: solo.falta, maximo: solo.maximo } : {}),
    },
  );
  return {
    enviados: r.filas.filter((f) => f.resultado?.estado === 'enviado').length,
    evaluados: tanda.length,
    motivo: null,
  };
}

// ───────────────────────── Avisos de Meta ─────────────────────────

type AvisoMeta = {
  entry?: {
    changes?: {
      field?: string;
      value?: {
        statuses?: { id?: string; status?: string }[];
        event?: string;
        message_template_name?: string;
        message_template_language?: string;
        reason?: string | null;
        new_category?: string;
        message_template_category?: string;
        previous_category?: string;
      };
    }[];
  }[];
};

/**
 * El aviso de Meta (el mismo webhook del código, C-WHATSAPP-ENTREGA):
 * - `messages`: el estado de entrega de NUESTROS mensajes «te falta» (entregado / fallido). Una
 *   búsqueda por el índice parcial; solo escribe si la fila existe y cambió.
 * - `message_template_status_update` y `template_category_update`: el estado y la categoría de la
 *   plantilla, que es lo que enciende o apaga el envío.
 */
export async function anotarAvisoFalta(db: D1Database, aviso: AvisoMeta): Promise<void> {
  for (const entrada of aviso.entry ?? [])
    for (const cambio of entrada.changes ?? []) {
      const v = cambio.value;
      if (!v) continue;
      // C-WHATSAPP-PEDIDOS: el estado de entrega (y de lectura) de los avisos de pedidos.
      if (v.statuses?.length) {
        const { anotarEstadosAvisos } = await import('./avisosWhatsapp');
        await anotarEstadosAvisos(db, v.statuses);
      }
      for (const s of v.statuses ?? []) {
        const estado =
          s.status === 'delivered' || s.status === 'read'
            ? 'entregado'
            : s.status === 'failed'
              ? 'fallido'
              : null;
        if (!s.id || !estado) continue;
        await db
          .prepare(
            `UPDATE rezagados_mensajes SET estado = ?1 WHERE canal = 'whatsapp' AND referencia = ?2
               AND estado <> ?1 AND estado <> 'fallido'
               AND NOT (?1 = 'fallido' AND estado IN ('entregado', 'leido'))`,
          )
          .bind(estado, s.id)
          .run();
      }
      const nombre = v.message_template_name;
      const idioma = v.message_template_language;
      if (!nombre || !idioma) continue;
      // C-KYC-ACTIVADO: también la de «tu cuenta fue activada».
      const def = PLANTILLAS_SEGUIDAS.find((d) => d.nombre === nombre && d.idioma === idioma);
      if (!def) continue;
      const antes = await estadoDePlantilla(db, def);
      if (cambio.field === 'message_template_status_update' && v.event) {
        const estado = (ESTADOS_PLANTILLA as readonly string[]).includes(v.event)
          ? (v.event as EstadoMetaPlantilla)
          : 'PENDING';
        await guardarEstadoPlantilla(db, nombre, idioma, {
          estado,
          // La categoría solo si Meta la dice (o la que ya se sabía); nunca se supone UTILIDAD.
          categoria: v.message_template_category
            ? String(v.message_template_category).toUpperCase().slice(0, 40)
            : antes.categoria,
          motivo: v.reason && v.reason !== 'NONE' ? String(v.reason).slice(0, 300) : null,
          fuente: 'meta',
        });
      } else if (cambio.field === 'template_category_update' && v.new_category) {
        await guardarEstadoPlantilla(db, nombre, idioma, {
          estado: antes.estado,
          categoria: String(v.new_category).toUpperCase().slice(0, 40),
          motivo: antes.motivo,
          fuente: 'meta',
        });
      }
    }
}

// ───────────────────────── Canario ─────────────────────────

/**
 * La pieza `whatsappFalta` del canario. «pendiente» mientras no pueda salir (sin credenciales, sin
 * plantilla aprobada o con todos los países apagados): no es una avería. «error» si el último envío
 * falló; «atrasado» desde el 80 % del presupuesto del día; «tope» al llegar. Sin credenciales no lee
 * la base; con ellas, la fila de ajustes, la de plantillas y una cuenta por el índice de fecha.
 */
export async function saludWhatsappFalta(
  env: Env,
  db: D1Database | undefined,
): Promise<'ok' | 'pendiente' | 'atrasado' | 'tope' | 'error'> {
  if (motivoSinBase(env) || !db) return 'pendiente';
  const canal = await estadoCanal(env, db);
  if (!canal.listo || !Object.values(canal.ajustes.paises).some(Boolean)) return 'pendiente';
  if (ultimoErrorWhatsappFalta) return 'error';
  const g = await gastoDelDia(db, canal.ajustes);
  const a = canal.ajustes;
  if (!cabeOtro(g, a)) return 'tope';
  return g.mensajes >= a.topeDiario * 0.8 || g.usd >= a.presupuestoDiaUsd * 0.8 ? 'atrasado' : 'ok';
}

// ───────────────────────── C-KYC-ACTIVADO: «tu cuenta fue activada» ─────────────────────────

const SERVICIO_EN_PALABRAS: Record<string, { es: string; en: string }> = {
  moto: { es: 'Moto', en: 'Moto' },
  carro: { es: 'Carro', en: 'Car' },
  comida: { es: 'Comida', en: 'Food' },
  envios: { es: 'Envíos', en: 'Deliveries' },
  flex: { es: 'Flex', en: 'Flex' },
};

/** Los servicios en palabras («Moto y Comida»). */
export function serviciosEnPalabras(servicios: readonly string[], idioma: Idioma): string {
  const nombres = servicios.map((s) => SERVICIO_EN_PALABRAS[s]?.[idioma] ?? s);
  if (!nombres.length) return idioma === 'en' ? 'Divoox' : 'Divoox';
  if (nombres.length === 1) return nombres[0]!;
  return `${nombres.slice(0, -1).join(', ')} ${idioma === 'en' ? 'and' : 'y'} ${nombres.at(-1)}`;
}

/** «+584241234567» → «+58 424 123 4567» (como lo lee la persona en el mensaje). */
export function celularEnPalabras(numero: string) {
  const e164 = `+${numero.replace(/\D/g, '')}`;
  const m =
    /^\+(58|57|51)(\d{3})(\d{3})(\d{4})$/.exec(e164) ?? /^\+(1)(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return m ? `+${m[1]} ${m[2]} ${m[3]} ${m[4]}` : e164;
}

export type MotivoActivado = MotivoCanal | MotivoConsentimiento | 'pais_apagado' | 'tope_diario';

/**
 * El WhatsApp «Tu cuenta fue activada, ya puedes trabajar», UNA vez (lo llama el aviso único de
 * activación, que ya tomó su marca). Los MISMOS candados que «te falta»: plantilla aprobada y de
 * utilidad, consentimiento por WhatsApp, interruptor del país, cuentas nuestras fuera y tope diario.
 * Nunca lanza: un fallo queda en su fila y en errores_servidor, y la activación sigue.
 */
export async function avisarActivadoPorWhatsapp(
  env: Env,
  db: D1Database,
  id: string,
  servicios: readonly string[],
): Promise<{ enviado: boolean; motivo: MotivoActivado | 'fallo' | null }> {
  try {
    const sinBase = motivoSinBase(env);
    if (sinBase) return { enviado: false, motivo: sinBase };
    const [u, ajustes, plantillas, consentimiento] = await Promise.all([
      db
        .prepare('SELECT nombre, idioma, alta_equipo_por AS alta FROM usuarios WHERE id = ?')
        .bind(id)
        .first<{ nombre: string; idioma: string | null; alta: string | null }>(),
      leerAjustesWhatsappFalta(db),
      leerPlantillas(db),
      consentimientos(db, [id]),
    ]);
    if (!u) return { enviado: false, motivo: 'sin_celular' };
    // C-ALTA-EQUIPO: a quien registró el equipo le va la bienvenida que dice con qué entrar (su
    // celular), en lugar de «tu cuenta fue activada». Si esa plantilla espera a Meta, va la de siempre.
    const usableAlta = (i: Idioma) => {
      const def = PLANTILLAS_ALTA_EQUIPO[i];
      const e = plantillas[llavePlantilla(def.nombre, def.idioma)] ?? SIN_CREAR;
      return u.alta && plantillaUsable(e) ? def : null;
    };
    const usable = (i: Idioma) => {
      const alta = usableAlta(i);
      if (alta) return alta;
      const def = PLANTILLAS_ACTIVADO[i];
      const e = plantillas[llavePlantilla(def.nombre, def.idioma)] ?? SIN_CREAR;
      return plantillaUsable(e) ? def : null;
    };
    const idioma: Idioma = u.idioma === 'en' ? 'en' : 'es';
    // En inglés, si la suya todavía espera a Meta, va la española (nunca se queda sin aviso).
    const def = usable(idioma) ?? usable('es');
    if (!def) return { enviado: false, motivo: 'plantilla_no_aprobada' };
    const c = consentimiento.get(id);
    if (!c?.ok || !c.para)
      return { enviado: false, motivo: c?.motivo ?? 'no_confirmo_por_whatsapp' };
    if (!c.pais || !ajustes.paises[c.pais]) return { enviado: false, motivo: 'pais_apagado' };
    if (!cabeOtro(await gastoDelDia(db, ajustes), ajustes))
      return { enviado: false, motivo: 'tope_diario' };
    const i: Idioma = def.idioma === 'es' ? 'es' : 'en';
    const nombre = primerNombre(u.nombre);
    // C-ALTA-EQUIPO-PLANTILLA: las dos plantillas llevan nombre y servicios (nunca el celular).
    const que = serviciosEnPalabras(servicios, i);
    let estado: 'enviado' | 'fallido' | 'omitido' = 'enviado';
    let detalle = 'meta';
    let referencia: string | null = null;
    try {
      referencia = await mandarPorMeta(env, def, c.para, nombre, que);
    } catch (e) {
      if (esOmitido(e)) {
        estado = 'omitido';
        detalle = e.message;
      } else {
        estado = 'fallido';
        detalle = `meta: ${String(e instanceof Error ? e.message : e)}`.slice(0, 200);
        await guardarError(db, 'WHATSAPP', 'whatsapp/activado', new Error(detalle)).catch(
          (x: unknown) => console.error('whatsapp activado: no se pudo anotar el error', String(x)),
        );
      }
    }
    await db
      .prepare(
        `INSERT INTO rezagados_mensajes (id, usuario_id, paso, canal, origen, numero, estado, detalle, referencia, texto)
         VALUES (?, ?, 'activado', 'whatsapp', 'auto', 1, ?, ?, ?, ?)`,
      )
      .bind(nuevoId(), id, estado, detalle, referencia, textoDePlantilla(def, nombre, que))
      .run();
    return { enviado: estado === 'enviado', motivo: estado === 'enviado' ? null : 'fallo' };
  } catch (e) {
    console.error('whatsapp activado', String(e));
    return { enviado: false, motivo: 'fallo' };
  }
}
