import { fotoPedida, guardarMiniDoc, pideMini } from '../miniDocumento';
import { revisarSubida } from '../revisarSubida';
import { avisarSiAbreLaCiudad } from '../ciudadSinAbrir';
import {
  SERVICIO_PASAJEROS_DE,
  SQL_TIPOS_PASAJEROS,
  sqlElEnUsoNoDaTrabajo,
} from '../vehiculoQueDaTrabajo';
import { recordar } from '../memoriaCorta';
import { asegurarMarcaIphone } from '../rastro';
import {
  COMERCIOS_DE_SERVICIO,
  SERVICIOS_CON_CONDUCTOR,
  hayComerciosEnZona,
  hayQuienLoTome,
} from '../servicioSinOferta';
import { avisarSiQuedoActivo } from '../activacion';
import { ZONA_CONDUCTOR_SQL, admiteCiudadInicial } from '../cuentaPais';
import { cuantosHay } from '../canarioLecturas';
import { ALTA_REPARTIDOR } from '../zonaConductor';
import {
  type RequisitoServicio,
  type VehiculoConductor,
  carroceriaSirve,
  nombreVehiculo,
  vehiculoQueSirve,
} from '../vehiculoQueSirve';
import { darRegaloConductorNuevo } from '../saldoConductores';
import { alActivarseConductor } from '../camila/bienvenida';
import { guardarFoto } from '../fotoLimpia';
import { Hono } from 'hono';
import { TIPOS_DOCUMENTO_VEHICULO } from '../esquemaVehiculoDocumentos';
import {
  CUMPLE_PEDIDO,
  esPiezaDeVehiculo,
  cumplirPedidos,
  cumplirPorAprobacion,
  pedidosAbiertos,
} from '../pedidosReemplazo';
import { documentoDelPedido, tiposQueCumplen, vehiculoDelPedido } from '../pedidoSeSube';
import { esConductorOcupado } from '../operaciones';
import { z } from 'zod';
import type { Env } from '../env';
import { nuevoId } from '../cripto';
import { SERVICIOS_EN_PRUEBA, SERVICIOS_PILOTO, serviciosImplementados } from '../esquema';
import { esParticipante } from './piloto';
import { esCuentaPrueba } from './cuentaPrueba';
import {
  type MiradaVehiculo,
  type QueMuestra,
  colorDeVehiculo,
  esperadoDeFoto,
  leerPlacaDeVehiculo,
  mirarFotoVehiculo,
  estadoPermisoIa,
} from '../verificacionIa';
import { cruceDePlacas } from '../placaCruzada';
import { entornoDe } from '../entorno';
import { loQuePinta } from '../loQuePinta';
import { type Ctx, type Variables, base, exigir } from '../sesion';
import {
  CONFIG_CAMIONES_FABRICA,
  PAISES_CAMIONES,
  SERVICIO_CAMIONES,
  configCamiones,
  type Entorno,
  errorPlaca,
  faltaParaAprobarSinEnviar,
  faltaPapelesDeCarroceria,
  papelesDeCarroceria,
  textoPlano,
  zAnioVehiculo,
  zPlaca,
} from '@tumbite/compartido';
import {
  REQUISITO_EDAD,
  edadPorServicio,
  serviciosQuePidenEdad,
  sincronizarEdad,
} from '../edadYDocumento';
import { heredarResponsablesPanico } from '../panicoZona';
import { ErrorDatos, leerCuerpo } from '../validar';
import { baseReal } from '../agrupador';
import { ZONA_INICIAL, sinZonasDePrueba, zonaParaCuenta } from './zonas';
import { exigirComisionEnMoneda } from '../finanzas/conductor';
import { cumpleSeguro } from '../seguroUnico';
import {
  CARROCERIAS,
  type Carroceria,
  MOTORRATON_RETIRADO,
  MOTOCARRO,
  plazasMotocarro,
  MOTOCARGA,
  plazasMinimasPasajeros,
  plazasPorDefecto,
  CATEGORIAS_CARRO,
  type CategoriaCarro,
  SERVICIOS_VIAJE,
  carroCumpleCategoria,
  perfilPasajeros,
  tipoVehiculoDelPais,
  PAPEL_SEGURO,
  tipoDePapelSeguro,
} from '@tumbite/compartido';
import { paisDelConductor } from '../paisConductor';
import { listaEncendidaDelConductor } from '../papelesPais';
import {
  PAISES_PASAJEROS_ABRIBLES,
  SOLICITUD_MARCA_EEUU,
  abrible,
  aperturaPais,
  aperturasVigentes,
  clavePasajerosPais,
  paisAbiertoPara,
} from '../pasajerosPais';
import { accesoDe, alcanceObjetoSql, alcanceHabilitacionSql } from '../accesoInterno';
import { sqlPlano } from '../buscadorSql';

const SERVICIOS_VIAJE_SET = new Set<string>(SERVICIOS_VIAJE);

/**
 * Multiservicio, Fase 1 (15 oct 2026). Catálogo de servicios, vehículos, habilitaciones y
 * preferencias del conductor (docs/ARQUITECTURA-MULTISERVICIO-V1.md §11, §13, §14 y V1.1).
 * Comida no lee nada de esto todavía: el despacho de Comida sigue igual (migración M6 aparte).
 * Moto y Carro NO se pueden encender: no están en SERVICIOS_IMPLEMENTADOS, los disparadores de
 * schema.sql lo exigen y, además, esta fase rechaza encender un servicio que lleva personas.
 */
import {
  type Gracia,
  graciaDe,
  graciasDe,
  papelesParaAprobar,
  papelesParaEnviar,
  reabrirPlazoConVehiculo,
  requisitosConGracia,
  seguroEnPlazo,
} from '../plazoPapeles';
import { aprobarHabilitacionesSolas, habilitarConPapelesCompletos } from '../plazoPapelesHabilita';
import { anotarDecisionHumana } from './verificacionConductor';
import { CLAVE_REPARTO_TURNOS, modoDeReparto } from '../turnoReparto';
import { textoParaLike } from '../limitesD1';
import { desdeFuera } from '../camiones/desdeFuera';
export const servicios = new Hono<{ Bindings: Env; Variables: Variables }>();
type Db = D1Database;

// ---------------------------------------------------------------- ayudas comunes

/** «cliente@1.4.0» → 1004000. Sin cabecera, la versión publicada antes de este cambio (0.1.0). */
export function versionNum(v: string | undefined | null): number {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(v ?? '');
  if (!m) return versionNum('0.1.0');
  return Number(m[1]) * 1_000_000 + Number(m[2]) * 1_000 + Number(m[3]);
}
export const versionDeApp = (cabecera: string | undefined, app: 'cliente' | 'driver') => {
  const [nombre, version] = (cabecera ?? '').split('@');
  return versionNum(nombre === app ? version : undefined);
};

/** Convierte el aviso de un disparador de la base en un mensaje claro (409). */
const RESTRICCIONES = new Map<string, string>([
  ['servicio_no_implementado', 'Este servicio todavía no está programado; no se puede encender.'],
  [
    'servicio_pasajeros_sin_requisitos_minimos',
    'Un servicio de pasajeros no se puede encender sin sus requisitos mínimos de seguridad.',
  ],
  ['vehiculo_transicion_invalida', 'Ese cambio de estado no está permitido para este vehículo.'],
  [
    'vehiculo_sin_documentos_aprobados',
    'Primero aprueba el registro y el seguro vigentes del vehículo.',
  ],
  [
    'habilitacion_con_requisitos_faltantes',
    'A esta persona todavía le faltan requisitos para este servicio.',
  ],
  ['vehiculos_placa_unica', 'Esa placa ya está registrada en otra cuenta.'],
  ['UNIQUE constraint failed: index', 'Esa placa ya está registrada en otra cuenta.'],
  ['CHECK constraint failed', 'Faltan datos obligatorios para ese cambio (por ejemplo, la placa).'],
]);
async function conRestricciones<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    const texto = String(e instanceof Error ? e.message : e);
    for (const [clave, mensaje] of RESTRICCIONES)
      if (texto.includes(clave)) throw new ErrorDatos(mensaje, undefined, 409);
    throw e;
  }
}

async function auditar(
  db: Db,
  actor: string,
  accion: string,
  objeto: string,
  antes: unknown,
  despues: unknown,
) {
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(actor, accion, objeto, JSON.stringify(antes ?? null), JSON.stringify(despues ?? null))
    .run();
}

export type Servicio = {
  id: string;
  tipo_operacion: string;
  nombre_es: string;
  nombre_en: string;
  descripcion_es: string;
  descripcion_en: string;
  icono: string;
  orden: number;
  estado: string;
  transporta_personas: number;
  version_min_cliente: string;
  version_min_driver: string;
  zona_estado: string | null;
  activo_desde: string | null;
  activo_hasta: string | null;
  implementado: number;
  piloto: number;
  /** C-CUENTA-PRUEBA: encendido en esta zona solo para las cuentas marcadas de prueba. */
  solo_prueba: number;
  /** C-SERVICIO-SIN-TARIFA: hay tarifa activa de este servicio en la zona. */
  con_tarifa: number;
};

/**
 * C-SERVICIO-SIN-TARIFA (18 nov 2026, todos los países): los servicios que se cobran con la tarifa
 * por ciudad (tarifas_viaje). Sin tarifa activa en la zona no se ofrecen («no disponible en tu
 * zona»), aunque estén encendidos: antes el cliente veía Envíos y al pedir le salía «todavía no
 * tiene precio en tu ciudad», con el botón de solicitar activo.
 */
export const SERVICIOS_CON_TARIFA = new Set([
  'moto',
  'carro',
  'envios',
  'carga',
  'motocarga',
  // C-MOTOCARRO (13 dic 2026).
  'motocarro',
]);

export async function catalogo(db: Db, zonaId: string | null): Promise<Servicio[]> {
  const { results } = await db
    .prepare(
      `SELECT s.*, sz.estado AS zona_estado, sz.activo_desde, sz.activo_hasta,
              EXISTS (SELECT 1 FROM servicios_implementados si WHERE si.servicio_id = s.id) AS implementado,
              EXISTS (SELECT 1 FROM servicios_piloto sp WHERE sp.servicio_id = s.id AND sp.zona_id = ?) AS piloto,
              EXISTS (SELECT 1 FROM servicios_prueba sx WHERE sx.servicio_id = s.id AND sx.zona_id = ?) AS solo_prueba,
              EXISTS (SELECT 1 FROM tarifas_viaje t WHERE t.servicio_id = s.id AND t.zona_id = ? AND t.activa = 1) AS con_tarifa
         FROM servicios s
         LEFT JOIN servicios_zona sz ON sz.servicio_id = s.id AND sz.zona_id = ?
        WHERE s.estado != 'oculto'
        ORDER BY s.orden, s.id`,
    )
    .bind(zonaId ?? '', zonaId ?? '', zonaId ?? '', zonaId ?? '')
    .all<Servicio>();
  return results;
}

/**
 * C-PREGUNTA-CORTA (F0-6, 16 dic 2026): la lista de servicios de una ciudad se guarda un minuto por base,
 * solo donde se MUESTRA (el panel de servicios de Driver y el inicio del cliente, que se piden solos).
 * El despacho, las cotizaciones y las altas leen siempre la base (`catalogo`). Un cambio del equipo
 * la olvida en el acto (`olvidarCatalogos`, después de cada escritura en /datos/admin); en los demás
 * servidores vale como mucho un minuto.
 */
const MEMORIA_CATALOGO = new WeakMap<D1Database, Map<string, { en: number; filas: Servicio[] }>>();
const MS_CATALOGO = 60_000;
let vueltaCatalogo = 0;
export const olvidarCatalogos = () => {
  vueltaCatalogo += 1;
};

export async function catalogoGuardado(db: Db, zonaId: string | null): Promise<Servicio[]> {
  const real = baseReal(db);
  const clave = `${vueltaCatalogo}:${zonaId ?? ''}`;
  const porZona =
    MEMORIA_CATALOGO.get(real) ?? new Map<string, { en: number; filas: Servicio[] }>();
  const guardado = porZona.get(clave);
  if (guardado && Date.now() - guardado.en < MS_CATALOGO) return guardado.filas;
  const filas = await catalogo(db, zonaId);
  // Solo la vuelta vigente: las claves de una vuelta ya olvidada no se guardan más.
  for (const k of porZona.keys()) if (!k.startsWith(`${vueltaCatalogo}:`)) porZona.delete(k);
  porZona.set(clave, { en: Date.now(), filas });
  MEMORIA_CATALOGO.set(real, porZona);
  return filas;
}

/** Estado efectivo de un servicio en una zona, sin mirar la versión de la app. */
function estadoEfectivo(
  s: Servicio,
  ahora: string,
  participante = false,
  prueba = false,
): 'disponible' | 'proximamente' | 'suspendido' | 'no_disponible_zona' {
  const e = estadoSinTarifa(s, ahora, participante, prueba);
  // C-SERVICIO-SIN-TARIFA: encendido pero sin precio en la ciudad = no se ofrece.
  if (e === 'disponible' && SERVICIOS_CON_TARIFA.has(s.id) && !s.con_tarifa)
    return 'no_disponible_zona';
  return e;
}
function estadoSinTarifa(
  s: Servicio,
  ahora: string,
  participante: boolean,
  prueba = false,
): 'disponible' | 'proximamente' | 'suspendido' | 'no_disponible_zona' {
  if (s.estado === 'suspendido') return 'suspendido';
  // C-CUENTA-PRUEBA: encendido en esta ciudad solo para cuentas de prueba (y ya construido).
  if (prueba && s.solo_prueba && s.implementado && s.zona_estado !== 'suspendido')
    return 'disponible';
  // C-PILOTO-SERVICIOS: encendido «solo piloto» en esta ciudad, para los participantes.
  if (participante && s.piloto && SERVICIOS_PILOTO.has(s.id) && s.zona_estado !== 'suspendido')
    return 'disponible';
  if (s.estado !== 'disponible' || !s.implementado) return 'proximamente';
  if (!s.zona_estado) return 'no_disponible_zona';
  if (s.zona_estado === 'proximamente') return 'proximamente';
  if (s.zona_estado === 'suspendido') return 'suspendido';
  if (s.zona_estado !== 'disponible') return 'no_disponible_zona';
  if (s.activo_desde && s.activo_desde > ahora) return 'proximamente';
  if (s.activo_hasta && s.activo_hasta <= ahora) return 'no_disponible_zona';
  return 'disponible';
}
const ahoraSql = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

export type ServicioAbierto = { id: string; es: string; en: string };

/**
 * C-PAIS-ABIERTO-SIN-PRONTO (25 nov 2026, todos los países): qué servicios están abiertos HOY al
 * público en cada país, con la misma regla que ve un cliente sin sesión en el catálogo
 * (`estadoEfectivo`): servicio encendido y construido, encendido en una ciudad activa que no es de
 * pruebas, dentro de su horario y con tarifa si se cobra por ciudad. En producción, un servicio de
 * pasajeros cuenta solo en un país abierto por el superadmin (C-MOTO-POR-PAIS). De aquí sale que
 * la web diga «Ya estamos en Venezuela» y nunca «muy pronto» para un país abierto. Solo lee: una
 * consulta y la de las aperturas; la ruta pública va con caché.
 */
export async function paisesAbiertos(
  db: Db,
  entorno: Entorno | null,
): Promise<Record<string, ServicioAbierto[]>> {
  return (await abiertosParaLaWeb(db, entorno)).paises;
}

/**
 * C-CIUDAD-ABIERTA-SIN-PRONTO (25 nov 2026, orden de Richard: la web pública sí tiene páginas de
 * ciudad) — Venezuela y todos los países. La clave pública de una ciudad: el nombre de su zona sin
 * acentos, en minúsculas y con guiones («El Vigía» → «el-vigia»). Nunca el id interno de la zona.
 */
export const claveCiudadPublica = (nombre: string) =>
  nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export type AbiertosWeb = {
  paises: Record<string, ServicioAbierto[]>;
  /** Por país, cada ciudad pública (por su clave) con lo que tiene abierto HOY. */
  ciudades: Record<string, Record<string, ServicioAbierto[]>>;
};

/**
 * Los países y las ciudades con al menos un servicio abierto al público, con la misma regla del
 * catálogo sin sesión. Una consulta, la de las aperturas y, por servicio con conductor o comercio y
 * ciudad, la de si hay quien lo tome. Sin zonas de pruebas ni ids internos.
 */
export async function abiertosParaLaWeb(db: Db, entorno: Entorno | null): Promise<AbiertosWeb> {
  const [{ results }, aperturas] = await Promise.all([
    db
      .prepare(
        `SELECT s.*, z.pais AS pais, z.id AS zona_id, z.nombre AS zona_nombre, sz.estado AS zona_estado, sz.activo_desde, sz.activo_hasta,
                EXISTS (SELECT 1 FROM servicios_implementados si WHERE si.servicio_id = s.id) AS implementado,
                0 AS piloto, 0 AS solo_prueba,
                EXISTS (SELECT 1 FROM tarifas_viaje t WHERE t.servicio_id = s.id AND t.zona_id = z.id AND t.activa = 1) AS con_tarifa
           FROM servicios_zona sz
           JOIN servicios s ON s.id = sz.servicio_id
           JOIN zonas z ON z.id = sz.zona_id
          WHERE sz.estado = 'disponible' AND s.estado = 'disponible' AND z.activa = 1
            AND ${sinZonasDePrueba('z.nombre')}
          ORDER BY z.pais, s.orden, s.id`,
      )
      .all<Servicio & { pais: string; zona_id: string; zona_nombre: string }>(),
    entorno === 'pruebas' ? Promise.resolve(null) : aperturasVigentes(db),
  ]);
  const ahora = ahoraSql();
  const porPais: Record<string, ServicioAbierto[]> = {};
  const porCiudad: Record<string, Record<string, ServicioAbierto[]>> = {};
  for (const s of results) {
    if (estadoEfectivo(s, ahora) !== 'disponible') continue;
    if (
      s.transporta_personas === 1 &&
      aperturas &&
      !aperturas.some(([sv, p]) => sv === s.id && p === s.pais)
    )
      continue;
    const clave = claveCiudadPublica(s.zona_nombre ?? '');
    let enCiudad: ServicioAbierto[] | null = null;
    if (clave) {
      const delPais = (porCiudad[s.pais] ??= {});
      enCiudad = new Map(Object.entries(delPais)).get(clave) ?? [];
      Object.assign(delPais, { [clave]: enCiudad });
    }
    if (enCiudad?.some((x) => x.id === s.id)) continue;
    // C-SERVICIO-SIN-OFERTA: encendido pero sin quien lo tome (Envíos sin conductores, Comida sin
    // restaurantes aprobados) no cuenta como abierto: el cliente tampoco lo puede pedir.
    if (SERVICIOS_CON_CONDUCTOR.has(s.id) && !(await hayQuienLoTome(db, s.zona_id, s.id))) continue;
    if (COMERCIOS_DE_SERVICIO.has(s.id) && !(await hayComerciosEnZona(db, s.zona_id, s.id)))
      continue;
    const item = { id: s.id, es: s.nombre_es, en: s.nombre_en };
    enCiudad?.push(item);
    const lista = (porPais[s.pais] ??= []);
    if (!lista.some((x) => x.id === s.id)) lista.push(item);
  }
  const conAlgo = <T extends unknown[]>(o: Record<string, T>) =>
    Object.fromEntries(Object.entries(o).filter(([, xs]) => xs.length > 0));
  const ciudades = Object.fromEntries(
    Object.entries(porCiudad)
      .map(([pais, cs]) => [pais, conAlgo(cs)] as const)
      .filter(([, cs]) => Object.keys(cs).length > 0),
  );
  return { paises: conAlgo(porPais), ciudades };
}

/** El estado efectivo de UN servicio en una zona (lo usan las cotizaciones de viaje). */
export async function estadoServicioEnZona(
  db: Db,
  servicioId: string,
  zonaId: string,
  usuarioId: string | null = null,
) {
  const s = (await catalogo(db, zonaId)).find((x) => x.id === servicioId);
  const participante = usuarioId ? await esParticipante(db, usuarioId) : false;
  const prueba = usuarioId ? await esCuentaPrueba(db, usuarioId) : false;
  // La cotización mira la tarifa aparte, con su propio mensaje («todavía no tiene precio»).
  return s ? estadoSinTarifa(s, ahoraSql(), participante, prueba) : 'no_disponible_zona';
}
/**
 * C-BANNER-SEGUN-SERVICIO (22 nov 2026) — todos los países. Los servicios que el PÚBLICO puede abrir
 * en una zona (sin piloto ni cuentas de prueba, con tarifa cuando la necesita). Lo usa la ruta pública
 * de banners para no anunciar un servicio donde no funciona. Sin zona: ninguno.
 */
export async function serviciosPublicosEnZona(db: Db, zonaId: string | null): Promise<Set<string>> {
  if (!zonaId) return new Set();
  const ahora = ahoraSql();
  const filas = await catalogo(db, zonaId);
  const sinQuien = await sinQuienLoTome(db, zonaId, filas, ahora);
  return new Set(
    filas
      .filter((s) => estadoEfectivo(s, ahora) === 'disponible' && !sinQuien.has(s.id))
      .map((s) => s.id),
  );
}

/**
 * C-SERVICIO-SIN-OFERTA (lado del cliente): de los servicios abiertos AL PÚBLICO en la zona, los que
 * necesitan un conductor y nadie de la zona tomaría (`SERVICIOS_CON_CONDUCTOR`), y Comida y tiendas
 * sin un comercio aprobado de su tipo (`COMERCIOS_DE_SERVICIO`). El piloto y
 * lo encendido solo para pruebas no se tocan. Una lectura por servicio abierto, y solo si lo está.
 */
async function sinQuienLoTome(db: Db, zonaId: string | null, filas: Servicio[], ahora: string) {
  const fuera = new Set<string>();
  if (!zonaId) return fuera;
  for (const s of filas) {
    if (s.zona_estado !== 'disponible' || estadoEfectivo(s, ahora) !== 'disponible') continue;
    if (SERVICIOS_CON_CONDUCTOR.has(s.id) && !(await hayQuienLoTome(db, zonaId, s.id)))
      fuera.add(s.id);
    // Comida y tiendas: solo donde hay un comercio aprobado de su tipo.
    else if (COMERCIOS_DE_SERVICIO.has(s.id) && !(await hayComerciosEnZona(db, zonaId, s.id)))
      fuera.add(s.id);
  }
  return fuera;
}
const ACCION = new Map([
  ['disponible', 'abrir'],
  ['proximamente', 'muy_pronto'],
  ['suspendido', 'en_pausa'],
  ['no_disponible_zona', 'no_disponible_zona'],
]);

// ---------------------------------------------------------------- catálogo (cliente)

const coord = z.coerce.number().finite().optional();
servicios.get('/servicios', async (c) => {
  const db = base(c);
  const q = z.object({ lat: coord, lng: coord }).safeParse(c.req.query());
  const lat = q.success ? q.data.lat : undefined;
  const lng = q.success ? q.data.lng : undefined;
  const u = c.get('usuario');
  // C-ZONA-REAL-Y-PRUEBAS: una cuenta de prueba ve los servicios de la zona de pruebas de ese punto.
  let zona: { id: string; nombre: string } | null = await zonaParaCuenta(db, u?.id, lat, lng);
  if (!zona && (lat == null || lng == null) && u) {
    const f = await db
      .prepare(
        'SELECT z.id, z.nombre FROM usuarios u JOIN zonas z ON z.id = u.zona_id WHERE u.id = ?',
      )
      .bind(u.id)
      .first<{ id: string; nombre: string }>();
    if (f) zona = f;
  }
  // Sin ubicación (la web sin permiso de GPS), la ciudad inicial: lo mismo que /datos/restaurantes,
  // así el inicio no marca «Pronto» a Comida mientras la lista de restaurantes sí carga.
  // C-NUNCA-MIAMI-POR-DEFECTO: nunca a un pasajero de otro país (queda sin zona hasta su ubicación).
  if (!zona && lat == null && lng == null && (await admiteCiudadInicial(db, u?.id))) {
    const f = await db
      .prepare('SELECT id, nombre FROM zonas WHERE id = ?')
      .bind(ZONA_INICIAL)
      .first<{ id: string; nombre: string }>();
    if (f) zona = f;
  }
  const version = versionDeApp(c.req.header('x-tumbite-app'), 'cliente');
  const ingles = (c.req.header('x-idioma') ?? '').startsWith('en');
  const ahora = ahoraSql();
  const participante = u ? await esParticipante(db, u.id) : false;
  const prueba = u ? await esCuentaPrueba(db, u.id) : false;
  // C-PREGUNTA-CORTA: el inicio del cliente muestra la lista; un minuto de memoria por ciudad.
  const filas = await catalogoGuardado(db, zona?.id ?? null);
  const sinQuien = await sinQuienLoTome(db, zona?.id ?? null, filas, ahora);
  const lista = filas.map((s) => {
    let estado: string = estadoEfectivo(s, ahora, participante, prueba);
    // C-SERVICIO-SIN-OFERTA: abierto en la zona, pero nadie lo toma: no se ofrece (la app de la
    // tienda pinta la baldosa con la hoja «aún no hay» y no deja pedir).
    if (estado === 'disponible' && sinQuien.has(s.id)) estado = 'no_disponible_zona';
    let accion = ACCION.get(estado) ?? 'muy_pronto';
    if (estado === 'disponible' && version < versionNum(s.version_min_cliente))
      accion = 'actualizar_app';
    if (!zona && estado === 'disponible') {
      estado = 'no_disponible_zona';
      accion = 'no_disponible_zona';
    }
    return {
      id: s.id,
      nombre: ingles ? s.nombre_en : s.nombre_es,
      descripcion: ingles ? s.descripcion_en : s.descripcion_es,
      icono: s.icono,
      orden: s.orden,
      estado,
      accion,
    };
  });
  // C-CAMIONES-CLASIFICADOS (26 dic 2026): un camión se contrata desde cualquier país, así que
  // Camiones abre en el inicio de todos cuando está encendido en ALGUNA ciudad (o, para una cuenta de
  // prueba, donde se encendió solo para pruebas). Apagado en todas: el inicio queda como siempre y
  // Camiones ni siquiera viaja en la lista. Solo cuentan los países del servicio.
  const camion = lista.find((s) => s.id === 'camiones');
  let camiones: { banner: boolean; desdeFuera: boolean } | undefined;
  if (camion && camion.estado !== 'suspendido') {
    const f = await db
      .prepare(
        `SELECT (s.estado = 'disponible' AND EXISTS (
                   SELECT 1 FROM servicios_zona sz JOIN zonas z ON z.id = sz.zona_id
                    WHERE sz.servicio_id = s.id AND sz.estado = 'disponible'
                      AND z.pais IN (SELECT value FROM json_each(?2))
                      AND (sz.activo_desde IS NULL OR sz.activo_desde <= ?1)
                      AND (sz.activo_hasta IS NULL OR sz.activo_hasta > ?1))) AS publico,
                EXISTS (SELECT 1 FROM servicios_prueba sx JOIN zonas z ON z.id = sx.zona_id
                         WHERE sx.servicio_id = s.id AND z.pais IN (SELECT value FROM json_each(?2))) AS pruebas,
                (SELECT valor FROM config WHERE clave = 'camiones') AS ajustes,
                (SELECT pais FROM zonas WHERE id = ?3) AS pais
           FROM servicios s WHERE s.id = 'camiones'`,
      )
      .bind(ahora, JSON.stringify(PAISES_CAMIONES), zona?.id ?? null)
      .first<{ publico: number; pruebas: number; ajustes: string | null; pais: string | null }>()
      // Si esta lectura falla, el inicio sale igual, sin Camiones: nunca se cae el catálogo entero.
      .catch((e: unknown) => {
        console.error('camiones: no se pudo leer si está encendido', String(e));
        return null;
      });
    if (f && (f.publico === 1 || (prueba && f.pruebas === 1))) {
      camion.estado = 'disponible';
      camion.accion =
        version < versionNum(filas.find((s) => s.id === 'camiones')?.version_min_cliente ?? '')
          ? 'actualizar_app'
          : 'abrir';
      let banner = CONFIG_CAMIONES_FABRICA.bannerInicio;
      try {
        banner = configCamiones(f.ajustes ? JSON.parse(f.ajustes) : null).bannerInicio;
      } catch (e) {
        console.error('camiones: configuración ilegible, se usa la de fábrica', String(e));
      }
      // C-CAMIONES-BANNER-EN-SU-PAIS: el cuadro lo ve todo el mundo; el banner, solo quien está en una
      // zona de un país de Camiones. Sin zona, sin banner.
      banner &&= PAISES_CAMIONES.includes(f.pais ?? '');
      // C-CAMIONES-DICE-VENEZUELA: el banner le dice a quien está fuera dónde están los camiones.
      camiones = { banner, desdeFuera: desdeFuera(c) };
    }
  }
  // Con sesión la lista es de esa persona (el piloto cambia lo que ve): nunca en la caché compartida.
  // Con Camiones, la respuesta dice si pide desde fuera: solo la guarda ese teléfono, nunca una caché de todos.
  c.header(
    'cache-control',
    u ? 'private, no-store' : camiones ? 'private, max-age=60' : 'public, max-age=60',
  );
  // C-APP-DECLARA-LO-QUE-PINTA: la app que declara qué servicios pinta recibe solo esos. Igual para
  // todo el que declare lo mismo (la declaración va en la dirección: cada una tiene su caché).
  const pinta = loQuePinta(c.req.query('pinta'));
  const visibles = camiones ? lista : lista.filter((s) => s.id !== SERVICIO_CAMIONES);
  return c.json({
    zona: zona ? { id: zona.id, nombre: zona.nombre } : null,
    servicios: pinta ? visibles.filter((s) => pinta.has(s.id)) : visibles,
    ...(camiones && (!pinta || pinta.has('camiones')) ? { camiones } : {}),
  });
});

// ---------------------------------------------------------------- conductor

export type EstadoConductor = {
  servicioId: string;
  nombre: string;
  estadoServicio: string;
  habilitacion: string;
  vehiculoCompatible: boolean;
  requisitosFaltantes: string[];
  preferencia: boolean;
  puedeActivar: boolean;
  motivo: string;
  /** C-CONEXION-INTENTOS: de los que faltan, los que tuvo aprobados y se vencieron (solo si hay). */
  requisitosVencidos?: string[];
  /** C-CAMBIAR-VEHICULO: otro vehículo aprobado suyo que cumple todo lo de este servicio. */
  cambiarA?: { id: string; nombre: string; tipo: string } | null;
};

/**
 * La regla de un servicio para un conductor, sin consultas (ETP-5): la usan `estadoDelConductor`
 * (uno a uno, lo que ve el conductor) y el despacho por lotes (`motivosServicio`). Una sola regla.
 */
export function evaluarServicio(e: {
  s: Servicio;
  ahora: string;
  habilitacion: { estado: string; vence_en: string | null } | undefined;
  preferencia: boolean | undefined;
  vehiculo: { tipo: string; estado: string } | null;
  tiposCompatibles: string[];
  requisitosFaltantes: string[];
  versionDriver: number;
  ingles: boolean;
  /** C-PLAZO-PAPELES: la política de su país y, si corre, su plazo para subir papeles. */
  gracia?: Gracia;
  /** C-CUENTA-PRUEBA: el conductor es cuenta de prueba (ve lo encendido solo para pruebas). */
  prueba?: boolean;
}): EstadoConductor {
  const { s, ahora, vehiculo } = e;
  const enPlazo = Boolean(e.gracia?.activa);
  // Lo que su país no exige nunca no cuenta; dentro del plazo, solo lo que se pide para empezar.
  const requisitosFaltantes = requisitosConGracia(e.requisitosFaltantes, e.gracia);
  // El conductor puede conectarse aunque la ciudad aún no tenga tarifa (no le llegará nada hasta
  // que la tenga): C-SERVICIO-SIN-TARIFA solo cambia lo que se le ofrece al cliente.
  const estadoServicio = estadoSinTarifa(s, ahora, false, e.prueba === true);
  const h = e.habilitacion;
  // Comida, compatibilidad: quien ya reparte hoy no tiene fila y sigue habilitado («legado»).
  let habilitacion = h?.estado ?? (s.id === 'comida' ? 'aprobada' : 'sin_solicitar');
  if (habilitacion === 'aprobada' && h?.vence_en && h.vence_en <= ahora) habilitacion = 'vencida';
  // C-PLAZO-PAPELES: dentro de su plazo trabaja sin esperar la aprobación del equipo. Lo que el
  // equipo ya le negó o le suspendió sigue negado.
  if (enPlazo && (habilitacion === 'sin_solicitar' || habilitacion === 'pendiente'))
    habilitacion = 'aprobada';
  const vehiculoCompatible =
    s.id === 'comida' && !vehiculo
      ? true // Comida hoy no exige vehículo registrado en esta tabla
      : Boolean(
          vehiculo &&
          (vehiculo.estado === 'aprobado' || (enPlazo && vehiculoEnPlazo(vehiculo.estado))) &&
          e.tiposCompatibles.includes(vehiculo.tipo),
        );
  const versionOk = e.versionDriver >= versionNum(s.version_min_driver);
  const puedeActivar =
    estadoServicio === 'disponible' &&
    habilitacion === 'aprobada' &&
    vehiculoCompatible &&
    requisitosFaltantes.length === 0 &&
    versionOk;
  const motivo =
    estadoServicio === 'proximamente'
      ? 'proximamente'
      : estadoServicio === 'suspendido'
        ? 'en_pausa'
        : estadoServicio === 'no_disponible_zona'
          ? 'no_disponible_zona'
          : !versionOk
            ? 'actualizar_app'
            : habilitacion === 'pendiente'
              ? 'pendiente_aprobacion'
              : habilitacion !== 'aprobada'
                ? 'sin_habilitacion'
                : requisitosFaltantes.length
                  ? 'requisitos_faltantes'
                  : !vehiculoCompatible
                    ? 'vehiculo_incompatible'
                    : 'habilitado';
  return {
    servicioId: s.id,
    nombre: e.ingles ? s.nombre_en : s.nombre_es,
    estadoServicio,
    habilitacion,
    vehiculoCompatible,
    requisitosFaltantes,
    preferencia: (e.preferencia ?? s.id === 'comida') && puedeActivar,
    puedeActivar,
    motivo,
  };
}

export const ahoraServicios = () => ahoraSql();

/** C-PLAZO-PAPELES: dentro del plazo sirve el vehículo declarado, salvo el que el equipo rechazó. */
export const vehiculoEnPlazo = (estado: string) =>
  estado !== 'rechazado' && estado !== 'suspendido' && estado !== 'retirado';

export async function estadoDelConductor(
  db: Db,
  conductorId: string,
  ingles: boolean,
  versionDriver: number,
  /**
   * C-PLAZO-PAPELES: `sinPlazo` = la regla entera, como si su plazo ya hubiera vencido.
   * C-PREGUNTA-CORTA: `memoriaCatalogo` = la lista de servicios de su ciudad con un minuto de memoria
   * (solo el panel que Driver pide solo; lo que decide algo lee la base).
   */
  op: { sinPlazo?: boolean; memoriaCatalogo?: boolean } = {},
): Promise<{
  vehiculoActivo: {
    id: string;
    tipo: string;
    estado: string;
    categoria?: string;
    anio?: number | null;
    plazas?: number | null;
  } | null;
  servicios: EstadoConductor[];
}> {
  // La fila de repartidores nace la primera vez que usa la app; antes, su zona es la de su cuenta
  // (y si no tiene, la misma de fábrica que usa la tabla de repartidores).
  // C-MENOS-LLAMADAS: lo que no depende de otra cosa se pide a la vez (con la base del panel de
  // servicios, `agrupador.ts`, sale en pocas tandas). El vehículo activo se lee unido a su ficha.
  const edadesDe = serviciosQuePidenEdad(db).then(async (piden) => ({
    piden,
    edades: piden.length
      ? await edadPorServicio(db, conductorId, piden)
      : new Map<string, { falta: string | null }>(),
  }));
  // Si lo de abajo falla primero, este error no queda suelto (se espera más abajo).
  edadesDe.catch(() => undefined);
  const [rep, vehiculo, leida, prueba, habs, prefs, compat] = await Promise.all([
    db
      .prepare(
        `SELECT ${ZONA_CONDUCTOR_SQL} AS zona_id, r.vehiculo_activo_id
           FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?`,
      )
      .bind(conductorId)
      .first<{ zona_id: string; vehiculo_activo_id: string | null }>(),
    db
      .prepare(
        `SELECT v.id, v.tipo, v.estado, v.categoria, v.anio, v.plazas, v.carroceria
           FROM repartidores r JOIN vehiculos v ON v.id = r.vehiculo_activo_id AND v.conductor_id = r.usuario_id
          WHERE r.usuario_id = ?`,
      )
      .bind(conductorId)
      .first<{
        id: string;
        tipo: string;
        estado: string;
        categoria: string;
        anio: number | null;
        plazas: number | null;
        carroceria: string | null;
      }>(),
    // C-PLAZO-PAPELES: una lectura más (política del país y su plazo).
    graciaDe(db, conductorId),
    esCuentaPrueba(db, conductorId),
    db
      .prepare('SELECT servicio_id, estado, vence_en FROM habilitaciones WHERE conductor_id = ?')
      .bind(conductorId)
      .all<{ servicio_id: string; estado: string; vence_en: string | null }>(),
    db
      .prepare('SELECT servicio_id, activa FROM preferencias_servicio WHERE conductor_id = ?')
      .bind(conductorId)
      .all<{ servicio_id: string; activa: number }>(),
    // C-DRIVER-LIVIANO: los vehículos de cada servicio (tabla de configuración), de la memoria corta.
    recordar('servicio_vehiculos', () =>
      db
        .prepare('SELECT servicio_id, vehiculo_tipo, anio_minimo FROM servicio_vehiculos')
        .all<{ servicio_id: string; vehiculo_tipo: string; anio_minimo: number | null }>(),
    ),
  ]);
  const gracia: Gracia = op.sinPlazo ? { ...leida, activa: false } : leida;
  const vale = (v: { estado: string } | null) =>
    Boolean(v && (v.estado === 'aprobado' || (gracia.activa && vehiculoEnPlazo(v.estado))));
  // El catálogo de la zona se lee siempre: el equipo abre o pausa un servicio y el conductor lo ve
  // (y se conecta) en el acto.
  const [lista, { piden: pidenEdad, edades }, faltan] = await Promise.all([
    op.memoriaCatalogo
      ? catalogoGuardado(db, rep?.zona_id ?? null)
      : catalogo(db, rep?.zona_id ?? null),
    edadesDe,
    db
      .prepare(
        // C-CONEXION-INTENTOS: `vencido` = lo tuvo aprobado y se le pasó la fecha. Misma consulta; solo
        // mira, por su clave, la fila de lo que falta.
        `SELECT sr.servicio_id, sr.requisito, EXISTS (
                SELECT 1 FROM cumplimientos x
                 WHERE x.conductor_id = ?1 AND x.requisito = sr.requisito AND x.estado = 'aprobado'
                   AND x.vehiculo_id = CASE rd.nivel WHEN 'vehiculo' THEN ?2 ELSE '' END) AS vencido
           FROM servicio_requisitos sr
           JOIN requisitos_def rd ON rd.requisito = sr.requisito
          WHERE sr.obligatorio = 1 AND NOT EXISTS (
                SELECT 1 FROM cumplimientos c
                 WHERE c.conductor_id = ?1 AND c.requisito = sr.requisito AND c.estado = 'aprobado'
                   AND c.vehiculo_id = CASE rd.nivel WHEN 'vehiculo' THEN ?2 ELSE '' END
                   AND (c.vence_en IS NULL OR c.vence_en > datetime('now')))
         UNION
         -- G4: lo que pide el vehículo activo (licencia y seguro en carro o moto).
         SELECT svr.servicio_id, svr.requisito, EXISTS (
                SELECT 1 FROM cumplimientos x
                 WHERE x.conductor_id = ?1 AND x.requisito = svr.requisito AND x.estado = 'aprobado'
                   AND x.vehiculo_id = CASE rd.nivel WHEN 'vehiculo' THEN ?2 ELSE '' END) AS vencido
           FROM servicio_vehiculo_requisitos svr
           JOIN requisitos_def rd ON rd.requisito = svr.requisito
          WHERE svr.vehiculo_tipo = ?3 AND NOT EXISTS (
                SELECT 1 FROM cumplimientos c
                 WHERE c.conductor_id = ?1 AND c.requisito = svr.requisito AND c.estado = 'aprobado'
                   AND c.vehiculo_id = CASE rd.nivel WHEN 'vehiculo' THEN ?2 ELSE '' END
                   AND (c.vence_en IS NULL OR c.vence_en > datetime('now')))
          ORDER BY 1, 2`,
      )
      .bind(
        conductorId,
        vehiculo && vale(vehiculo) ? vehiculo.id : '-',
        vehiculo && vale(vehiculo) ? vehiculo.tipo : '-',
      )
      .all<{ servicio_id: string; requisito: string; vencido: number }>(),
  ]);
  // C-EDAD-POR-PAIS: la edad de CADA servicio se mira con la fecha guardada y la edad de su país (no con
  // el requisito suelto, que es uno para todos): falta si no hay fecha o no llega a la de ese servicio.
  const faltanConEdad = [
    ...faltan.results.filter((f) => f.requisito !== REQUISITO_EDAD),
    ...pidenEdad
      .filter((sv) => edades.get(sv)?.falta)
      .map((sv) => ({ servicio_id: sv, requisito: REQUISITO_EDAD })),
  ];
  const hab = new Map(habs.results.map((h) => [h.servicio_id, h]));
  const pref = new Map(prefs.results.map((p) => [p.servicio_id, p.activa === 1]));
  const ahora = ahoraSql();
  const serviciosConductor = lista.map((s) =>
    evaluarServicio({
      s,
      ahora,
      habilitacion: hab.get(s.id),
      preferencia: pref.get(s.id),
      vehiculo,
      tiposCompatibles: compat.results
        .filter((x) => x.servicio_id === s.id)
        .map((x) => x.vehiculo_tipo)
        // La carrocería que pide cada servicio (C-CAMIONETA, C-CARGA, C-MOTOCARGA, C-MOTOCARRO).
        .filter((t) => t !== vehiculo?.tipo || carroceriaSirve(s.id, vehiculo)),
      requisitosFaltantes: faltanConEdad
        .filter((f) => f.servicio_id === s.id)
        .map((f) => f.requisito),
      versionDriver,
      ingles,
      gracia,
      prueba,
    }),
  );
  const vencidos = new Set(
    faltan.results.filter((f) => f.vencido).map((f) => `${f.servicio_id}|${f.requisito}`),
  );
  for (const x of vencidos.size ? serviciosConductor : []) {
    const suyos = x.requisitosFaltantes.filter((r) => vencidos.has(`${x.servicioId}|${r}`));
    if (suyos.length) x.requisitosVencidos = suyos;
  }
  // C-CAMBIAR-VEHICULO (robot, 18 nov 2026): si un servicio no se puede activar con el vehículo
  // activo pero SÍ con otro vehículo aprobado del conductor, se dice cuál (como «Vehicles» de Uber
  // Driver). Solo se consulta con un servicio aprobado que no se puede activar (lecturas pequeñas).
  const pendientes = serviciosConductor.filter(
    (x) =>
      !x.puedeActivar &&
      x.habilitacion === 'aprobada' &&
      x.estadoServicio === 'disponible' &&
      (x.motivo === 'requisitos_faltantes' || x.motivo === 'vehiculo_incompatible'),
  );
  if (pendientes.length) {
    const [vehs, reqs, cumplidos] = await Promise.all([
      db
        .prepare(
          "SELECT id, tipo, marca, modelo, anio, carroceria FROM vehiculos WHERE conductor_id = ? AND estado = 'aprobado'",
        )
        .bind(conductorId)
        .all<VehiculoConductor>(),
      db
        .prepare(
          `SELECT sr.servicio_id, sr.requisito, rd.nivel, NULL AS vehiculo_tipo FROM servicio_requisitos sr
             JOIN requisitos_def rd ON rd.requisito = sr.requisito WHERE sr.obligatorio = 1
           UNION ALL
           SELECT svr.servicio_id, svr.requisito, rd.nivel, svr.vehiculo_tipo FROM servicio_vehiculo_requisitos svr
             JOIN requisitos_def rd ON rd.requisito = svr.requisito`,
        )
        .all<RequisitoServicio>(),
      db
        .prepare(
          `SELECT requisito, vehiculo_id FROM cumplimientos WHERE conductor_id = ? AND estado = 'aprobado'
             AND (vence_en IS NULL OR vence_en > datetime('now'))`,
        )
        .bind(conductorId)
        .all<{ requisito: string; vehiculo_id: string }>(),
    ]);
    const hechos = new Set(cumplidos.results.map((x) => `${x.requisito}|${x.vehiculo_id}`));
    for (const x of pendientes) {
      const otro = vehiculoQueSirve({
        servicioId: x.servicioId,
        activoId: vehiculo?.id ?? null,
        vehiculos: vehs.results,
        tiposCompatibles: compat.results
          .filter((c) => c.servicio_id === x.servicioId)
          .map((c) => c.vehiculo_tipo),
        anioMinimo: new Map(
          compat.results
            .filter((c) => c.servicio_id === x.servicioId)
            .map((c) => [c.vehiculo_tipo, c.anio_minimo]),
        ),
        requisitos: reqs.results,
        cumplidos: hechos,
      });
      if (otro) {
        x.cambiarA = { id: otro.id, nombre: nombreVehiculo(otro), tipo: otro.tipo };
        // Revisor (18 nov 2026): `motivo` NO cambia: la Driver 25 publicada espera los de siempre
        // («vehiculo_incompatible» trae su botón «Usar este vehículo»). La app nueva mira `cambiarA`.
      }
    }
  }
  return { vehiculoActivo: vehiculo ?? null, servicios: serviciosConductor };
}

servicios.get('/conductor/servicios', async (c) => {
  const u = exigir(c, 'repartidor');
  return c.json(
    await estadoDelConductor(
      base(c),
      u.id,
      (c.req.header('x-idioma') ?? '').startsWith('en'),
      versionDeApp(c.req.header('x-tumbite-app'), 'driver'),
    ),
  );
});

servicios.put('/conductor/preferencias', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const { servicioId, activa } = await leerCuerpo(
    c,
    z.object({ servicioId: z.string().min(2).max(32), activa: z.boolean() }),
  );
  const estado = await estadoDelConductor(
    db,
    u.id,
    false,
    versionDeApp(c.req.header('x-tumbite-app'), 'driver'),
  );
  const s = estado.servicios.find((x) => x.servicioId === servicioId);
  if (!s) throw new ErrorDatos('Ese servicio no existe.', 'servicioId', 404);
  if (activa && !s.puedeActivar)
    throw new ErrorDatos('Este servicio todavía no está disponible para ti.', 'servicioId', 409);
  await db
    .prepare(
      `INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES (?, ?, ?)
       ON CONFLICT(conductor_id, servicio_id) DO UPDATE SET activa = excluded.activa, actualizado_en = datetime('now')`,
    )
    .bind(u.id, servicioId, activa ? 1 : 0)
    .run();
  return c.json({ servicioId, activa });
});

// ---------------------------------------------------------------- vehículos (conductor)

const MOTORIZADOS = new Set(['carro', 'moto', 'scooter']);
const datosVehiculo = z.object({
  tipo: z.enum(['carro', 'moto', 'scooter', 'bicicleta', 'a_pie']),
  marca: z.string().trim().max(40).default(''),
  modelo: z.string().trim().max(40).default(''),
  // C-CASILLA-CON-SU-TIPO (27 nov 2026): el año, 4 dígitos de 1990 al año que viene; la placa, letras y
  // números en mayúsculas, sin símbolos (el formato del país se mira en `exigirPlaca`).
  anio: zAnioVehiculo().nullable().optional(),
  color: z.string().trim().max(30).default(''),
  placa: zPlaca().default(''),
  placaEstado: z
    .string()
    .trim()
    .max(2)
    .regex(/^[A-Za-z]{0,2}$/, 'El estado de la placa son dos letras (por ejemplo, FL).')
    .default(''),
  plazas: z.number().int().min(1).max(8).nullable().optional(),
  // C-ENVIO-TAMANO: una moto con cajón lleva paquetes medianos (hasta 15 kg).
  conCajon: z.boolean().optional(),
  // C-CAMIONETA: la carrocería del carro (las apps de antes no la mandan: queda «auto»).
  // C-MOTOCARGA: en una moto, «motocarga» marca la moto de tres ruedas con cajón de carga.
  // C-MOTOCARRO: «motocarro», la de tres ruedas cerrada, con techo (pasajeros y carga). El
  // «motorraton» (retirado el 13 dic 2026) todavía lo mandan apps instaladas: se acepta y se guarda
  // como moto normal (`carroceriaYPlazas`).
  carroceria: z.enum([...CARROCERIAS, MOTORRATON_RETIRADO, MOTOCARGA, MOTOCARRO]).optional(),
});

/**
 * C-CAMIONETA: la carrocería que se guarda (solo un carro la tiene; lo demás queda en «auto») y sus
 * plazas: si el conductor elige camioneta o van y no dice las plazas, nacen con las de la carrocería.
 */
export function carroceriaYPlazas(d: {
  tipo: string;
  carroceria?:
    Carroceria | typeof MOTORRATON_RETIRADO | typeof MOTOCARGA | typeof MOTOCARRO | undefined;
  plazas?: number | null | undefined;
}): { carroceria: Carroceria | typeof MOTOCARGA | typeof MOTOCARRO; plazas: number | null } {
  // C-MOTOCARRO: el motorratón se retiró: lo que manden las apps instaladas es una moto normal.
  if (d.carroceria === MOTORRATON_RETIRADO)
    return carroceriaYPlazas({ ...d, carroceria: undefined });
  // C-MOTOCARRO: la de tres ruedas cerrada es una moto con su marca y sus puestos para pasajeros.
  if (d.carroceria === MOTOCARRO) {
    if (d.tipo !== 'moto')
      throw new ErrorDatos('Solo una moto puede registrarse como motocarro.', undefined, 422);
    return { carroceria: MOTOCARRO, plazas: plazasMotocarro(d.plazas) };
  }
  // C-MOTOCARGA: la moto de tres ruedas con cajón es una moto con su marca; un carro nunca lo es.
  if (d.carroceria === MOTOCARGA) {
    if (d.tipo !== 'moto')
      throw new ErrorDatos('Solo una moto puede registrarse como motocarga.', undefined, 422);
    return { carroceria: MOTOCARGA, plazas: null };
  }
  const carroceria: Carroceria = d.tipo === 'carro' ? (d.carroceria ?? 'auto') : 'auto';
  const plazas =
    d.plazas ??
    (d.tipo === 'carro' && d.carroceria && d.carroceria !== 'auto'
      ? plazasPorDefecto(carroceria)
      : null);
  exigirPlazasDeLaCarroceria(carroceria, plazas);
  return { carroceria, plazas };
}

/** C-CAMIONETA: la pick-up doble cabina tiene 4 asientos o más con el conductor (3 plazas o más). */
export function exigirPlazasDeLaCarroceria(carroceria: Carroceria, plazas: number | null): void {
  if (plazas != null && plazas < plazasMinimasPasajeros(carroceria))
    throw new ErrorDatos(
      'Una pick-up doble cabina tiene al menos 3 plazas para pasajeros. Si tiene 2 puertas, elige «Pick-up cabina sencilla».',
      'plazas',
      422,
    );
}

/**
 * C-PAPELES-CONDUCTOR: donde la placa es nacional (Venezuela) no hay «estado que la emitió»: se
 * guarda con el código del país, así la placa sigue siendo única y el envío no la pide.
 */
export function conPlacaDelPais<T extends { placaEstado: string }>(
  d: T,
  donde: { pais: string },
): T {
  return perfilPasajeros(donde.pais).placaNacional ? { ...d, placaEstado: donde.pais } : d;
}

/**
 * C-SCOOTER-ES-MOTO (30 dic 2026): donde el país lo dice (Venezuela), un «scooter» se guarda como moto.
 * Con «scooter» solo podía hacer Comida y la ficha decía «abrir el servicio en su ciudad».
 */
export function conTipoDelPais<T extends { tipo: string }>(d: T, donde: { pais: string }): T {
  return { ...d, tipo: tipoVehiculoDelPais(d.tipo, donde.pais) };
}

/**
 * C-QUE-TE-FALTA (23 nov 2026): un vehículo con motor se guarda CON su placa (y el estado que la emitió,
 * donde aplica). Antes se guardaba sin placa y «Enviar a revisión» fallaba después; un conductor de
 * Venezuela quedó con su moto sin placa y sin poder corregirla.
 */
export function exigirPlaca(
  d: { tipo: string; placa: string; placaEstado: string },
  pais: string,
  idioma: 'es' | 'en' = 'es',
) {
  if (!MOTORIZADOS.has(d.tipo)) return;
  if (!d.placa)
    throw new ErrorDatos(
      idioma === 'en' ? 'Enter your vehicle’s license plate.' : 'Escribe la placa de tu vehículo.',
      'placa',
      422,
    );
  // C-CASILLA-CON-SU-TIPO: la placa con el formato de su país (Venezuela: letras y números, 5 a 8).
  const formato = errorPlaca(d.placa, idioma, pais);
  if (formato) throw new ErrorDatos(formato, 'placa', 422);
  if (!d.placaEstado && !perfilPasajeros(pais).placaNacional)
    throw new ErrorDatos(
      'Escribe el estado que emitió la placa (dos letras, por ejemplo, FL).',
      'placaEstado',
      422,
    );
}

async function miVehiculo(db: Db, conductorId: string, id: string) {
  const v = await db
    .prepare('SELECT * FROM vehiculos WHERE id = ? AND conductor_id = ?')
    .bind(id, conductorId)
    .first<{
      id: string;
      tipo: string;
      estado: string;
      placa: string;
      placa_estado: string;
      carroceria: string | null;
    }>();
  if (!v) throw new ErrorDatos('No encontramos ese vehículo.', undefined, 404);
  return v;
}

servicios.get('/conductor/vehiculos', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const [{ results: vehiculos }, { results: docs }, rep] = await Promise.all([
    db
      .prepare(
        "SELECT id, tipo, marca, modelo, anio, color, placa, placa_estado AS placaEstado, plazas, carroceria, estado, motivo, categoria, acepta_menores AS aceptaMenores, lleva_menores AS llevaMenores FROM vehiculos WHERE conductor_id = ? AND estado != 'retirado' ORDER BY creado_en",
      )
      .bind(u.id)
      .all<{
        id: string;
        tipo: string;
        anio: number | null;
        plazas: number | null;
        aceptaMenores: number;
        carroceria: string | null;
        estado: string;
      }>(),
    db
      .prepare(
        "SELECT d.id, d.vehiculo_id AS vehiculoId, d.tipo, d.estado, d.motivo, d.vence_en AS venceEn FROM vehiculo_documentos d JOIN vehiculos v ON v.id = d.vehiculo_id WHERE v.conductor_id = ? AND d.estado != 'reemplazado'",
      )
      .bind(u.id)
      .all<{ vehiculoId: string; tipo: string; estado: string; motivo: string }>(),
    db
      .prepare('SELECT vehiculo_activo_id AS id FROM repartidores WHERE usuario_id = ?')
      .bind(u.id)
      .first<{ id: string | null }>(),
  ]);
  // C-PEDIDO-A-LA-VISTA: lo que el equipo pidió de nuevo sale «por corregir» en su app.
  const pedidos = await pedidosAbiertos(db, u.id);
  // C-CARRO-CATEGORIAS: qué pide cada categoría en el país del conductor (para decírselo en su app).
  const requisitos = perfilPasajeros((await paisDelConductor(db, u.id)).pais).carro.categorias;
  return c.json({
    vehiculoActivoId: rep?.id ?? null,
    requisitosCategoria: requisitos,
    // C-SEGURO-EN-PLAZO y C-PAPEL-DICE-LA-VERDAD: dentro del plazo la póliza no frena la revisión; la
    // app lo usa para decir exactamente qué falta (la misma regla de `faltaAlVehiculo`).
    seguroEnPlazo: seguroEnPlazo(await graciaDe(db, u.id)),
    vehiculos: vehiculos.map((v) => ({
      ...v,
      aceptaMenores: Boolean(v.aceptaMenores),
      documentos: docsConPedidos(
        docs.filter((d) => d.vehiculoId === v.id),
        pedidos.filter(
          (p) =>
            esPiezaDeVehiculo(p.clave) &&
            vehiculoDelPedido(p.clave, vehiculos, docs, rep?.id ?? null)?.id === v.id,
        ),
      ),
    })),
  });
});

/**
 * C-PEDIDO-A-LA-VISTA (7 dic 2026, Richard: «al conductor debería salirle que se lo tiene que volver a
 * enviar») — todos los países. Un documento del vehículo con un pedido abierto le llega a su app como
 * «rechazado» con el motivo: la app ya publicada enseña «Hay que corregir» y sus botones de subir. Al
 * subir la foto nueva el pedido se cierra solo (`cumplirPedidos`).
 *
 * C-PEDIDO-SE-SUBE (26 dic 2026): también lo que estaba «en revisión» al pedirlo (así pide el robot, que
 * no rechaza nada): decía «En revisión», sin ningún botón. Y lo que nunca llegó sale
 * como una fila por corregir: sin fila no había dónde subirlo. `suyos` son los pedidos de ESTE vehículo:
 * pedir la placa de la moto no marca la del carro.
 */
export function docsConPedidos<D extends { tipo: string; estado: string; motivo: string }>(
  docs: D[],
  suyos: readonly { clave: string; motivo: string }[],
): (D | { id: string; tipo: string; estado: string; motivo: string; venceEn: null })[] {
  if (!suyos.length) return docs;
  const sinFila = suyos.filter((p) => !docs.some((d) => tiposQueCumplen(p.clave).includes(d.tipo)));
  return [
    ...docs.map((d) => {
      const p = suyos.find((x) => tiposQueCumplen(x.clave).includes(d.tipo));
      return p ? { ...d, estado: 'rechazado', motivo: p.motivo } : d;
    }),
    ...sinFila.map((p) => ({
      id: `pedido-${p.clave}`,
      tipo: documentoDelPedido(p.clave),
      estado: 'rechazado',
      motivo: p.motivo,
      venceEn: null,
    })),
  ];
}

/**
 * C-CARRO-CATEGORIAS (14 nov 2026, todos los países): la categoría de un carro (económico, Comfort o
 * Premium), como Uber Comfort y Uber Black. Los requisitos (antigüedad y plazas) viven en el perfil
 * del país; Premium además lo aprueba una persona del equipo. Ficha:
 * docs/investigaciones-rea/2026-11-14-carro-paradas-categorias-dinamica.md.
 */
export function categoriaAlAprobar(
  pais: string,
  carro: { tipo: string; anio: number | null; plazas: number | null },
  pedida: CategoriaCarro | undefined,
  hoy = new Date(),
): CategoriaCarro {
  if (carro.tipo !== 'carro') {
    if (pedida && pedida !== 'estandar')
      throw new ErrorDatos('Solo un carro puede ser Comfort o Premium.', 'categoria', 422);
    return 'estandar';
  }
  const req = perfilPasajeros(pais).carro.categorias;
  const anio = hoy.getUTCFullYear();
  if (pedida && pedida !== 'estandar') {
    const r = pedida === 'comfort' ? req.comfort : req.premium;
    if (!carroCumpleCategoria(r, carro, anio))
      throw new ErrorDatos(
        `Este carro no cumple lo que pide esa categoría: ${r.antiguedadMaxima} años como máximo y ${r.plazasMinimas} plazas o más.`,
        'categoria',
        422,
      );
    return pedida;
  }
  if (pedida === 'estandar') return 'estandar';
  // Sin decirlo: Comfort se da solo si el carro cumple; Premium siempre lo decide una persona.
  return !req.comfort.revisionManual && carroCumpleCategoria(req.comfort, carro, anio)
    ? 'comfort'
    : 'estandar';
}

/**
 * Al volver a aprobar un carro (después de una suspensión, por ejemplo) sin decir la categoría, se
 * conserva la que ya tenía si todavía la cumple: un Premium decidido por una persona no se pierde.
 */
export function categoriaQueConserva(
  pais: string,
  carro: { tipo: string; anio: number | null; plazas: number | null; categoria: string },
  hoy = new Date(),
): CategoriaCarro | undefined {
  if (carro.tipo !== 'carro' || (carro.categoria !== 'comfort' && carro.categoria !== 'premium'))
    return undefined;
  const r = perfilPasajeros(pais).carro.categorias;
  return carroCumpleCategoria(
    carro.categoria === 'comfort' ? r.comfort : r.premium,
    carro,
    hoy.getUTCFullYear(),
  )
    ? carro.categoria
    : undefined;
}

/** El conductor de un carro Comfort o Premium decide si también recibe los viajes de abajo. */
servicios.put('/conductor/vehiculos/:id/categorias-menores', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const v = await miVehiculo(db, u.id, c.req.param('id'));
  const { acepta } = await leerCuerpo(c, z.object({ acepta: z.boolean() }));
  await db
    .prepare(
      "UPDATE vehiculos SET acepta_menores = ?, actualizado_en = datetime('now') WHERE id = ? AND acepta_menores != ?",
    )
    .bind(acepta ? 1 : 0, v.id, acepta ? 1 : 0)
    .run();
  return c.json({ aceptaMenores: acepta });
});

/**
 * C-VIAJES-FIJOS: el conductor decide si lleva menores en este vehículo (viajes fijos de un menor,
 * con PIN). Nace apagado; sin encenderlo, nunca recibe el viaje de un menor.
 */
servicios.put('/conductor/vehiculos/:id/lleva-menores', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const v = await miVehiculo(db, u.id, c.req.param('id'));
  const { acepta } = await leerCuerpo(c, z.object({ acepta: z.boolean() }));
  await db
    .prepare(
      "UPDATE vehiculos SET lleva_menores = ?, actualizado_en = datetime('now') WHERE id = ? AND lleva_menores != ?",
    )
    .bind(acepta ? 1 : 0, v.id, acepta ? 1 : 0)
    .run();
  return c.json({ llevaMenores: acepta });
});

/** El equipo cambia la categoría de un carro ya aprobado (sube a Premium, baja a económico). */
servicios.put('/admin/vehiculos/:id/categoria', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const d = await leerCuerpo(
    c,
    z.object({
      categoria: z.enum(CATEGORIAS_CARRO),
      motivo: z.string().trim().min(3).max(200),
    }),
  );
  const antes = await db.prepare('SELECT * FROM vehiculos WHERE id = ?').bind(id).first<{
    conductor_id: string;
    tipo: string;
    anio: number | null;
    plazas: number | null;
    categoria: string;
  }>();
  if (!antes) throw new ErrorDatos('No encontramos ese vehículo.', undefined, 404);
  const categoria = categoriaAlAprobar(
    (await paisDelConductor(db, antes.conductor_id)).pais,
    antes,
    d.categoria,
  );
  await db
    .prepare("UPDATE vehiculos SET categoria = ?, actualizado_en = datetime('now') WHERE id = ?")
    .bind(categoria, id)
    .run();
  await auditar(db, admin.id, 'vehiculo.categoria', `vehiculo:${id}`, antes, d);
  return c.json({ categoria });
});

/**
 * C-VEHICULO-ALTA / C-CAMILA-FORMULARIO (1 dic 2026): registrar un vehículo del conductor con las mismas
 * reglas de siempre (placa del formato de su país, hasta 5 vehículos, placa única). La usan Driver y
 * Camila (WhatsApp y chat): una sola pieza.
 */
export async function registrarVehiculoDeConductor(
  db: Db,
  conductorId: string,
  crudo: unknown,
  idioma: 'es' | 'en' = 'es',
): Promise<string> {
  const leido = datosVehiculo.safeParse(crudo);
  if (!leido.success)
    throw new ErrorDatos(
      leido.error.issues[0]?.message ?? 'Revisa los datos del vehículo.',
      undefined,
      422,
    );
  const donde = await paisDelConductor(db, conductorId);
  const d = conTipoDelPais(conPlacaDelPais(leido.data, donde), donde);
  exigirPlaca(d, donde.pais, idioma);
  const cp = carroceriaYPlazas(d);
  const vivos = await db
    .prepare("SELECT COUNT(*) AS n FROM vehiculos WHERE conductor_id = ? AND estado != 'retirado'")
    .bind(conductorId)
    .first<{ n: number }>();
  if (Number(vivos?.n) >= 5)
    throw new ErrorDatos('Puedes tener hasta 5 vehículos registrados.', undefined, 409);
  const id = nuevoId();
  await conRestricciones(
    db
      .prepare(
        'INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, anio, color, placa, placa_estado, plazas, con_cajon, carroceria) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        id,
        conductorId,
        d.tipo,
        d.marca,
        d.modelo,
        d.anio ?? null,
        d.color,
        d.placa.toUpperCase(),
        d.placaEstado.toUpperCase(),
        cp.plazas,
        d.tipo === 'moto' && d.conCajon ? 1 : 0,
        cp.carroceria,
      )
      .run(),
  );
  // C-SEGURO-NO-FRENA-MOTO: si su plazo se cerró cuando no tenía vehículo, vuelve a correr.
  if (MOTORIZADOS.has(d.tipo)) await reabrirPlazoConVehiculo(db, conductorId);
  return id;
}

servicios.post('/conductor/vehiculos', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  // Los mensajes de validación de siempre (el esquema primero, con su campo).
  const crudo = await leerCuerpo(c, datosVehiculo);
  const id = await registrarVehiculoDeConductor(
    db,
    u.id,
    crudo,
    c.req.header('x-idioma') === 'en' ? 'en' : 'es',
  );
  return c.json({ id, estado: 'registrado' }, 201);
});

servicios.put('/conductor/vehiculos/:id', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const v = await miVehiculo(db, u.id, c.req.param('id'));
  if (!['registrado', 'rechazado'].includes(v.estado))
    throw new ErrorDatos(
      'Este vehículo ya está en revisión o aprobado; no se puede editar.',
      undefined,
      409,
    );
  const donde = await paisDelConductor(db, u.id);
  const d = conTipoDelPais(conPlacaDelPais(await leerCuerpo(c, datosVehiculo), donde), donde);
  exigirPlaca(d, donde.pais, c.req.header('x-idioma') === 'en' ? 'en' : 'es');
  const cp = carroceriaYPlazas(d);
  await conRestricciones(
    db
      .prepare(
        "UPDATE vehiculos SET tipo = ?, marca = ?, modelo = ?, anio = ?, color = ?, placa = ?, placa_estado = ?, plazas = ?, carroceria = CASE WHEN ? IS NULL THEN carroceria ELSE ? END, actualizado_en = datetime('now') WHERE id = ? AND estado IN ('registrado', 'rechazado')",
      )
      .bind(
        d.tipo,
        d.marca,
        d.modelo,
        d.anio ?? null,
        d.color,
        d.placa.toUpperCase(),
        d.placaEstado.toUpperCase(),
        cp.plazas,
        // Una app de antes no manda la carrocería: se conserva la que tenía (salvo que deje de ser carro).
        // Una moto se guarda siempre con lo que manda la app (motocarga, motocarro o moto normal).
        d.carroceria || d.tipo !== 'carro' ? cp.carroceria : null,
        cp.carroceria,
        v.id,
      )
      .run(),
  );
  // C-LLEGA-SOLO-A-REVISION: si lo que faltaba era la placa, con esto ya va a revisión.
  await vehiculosSoloARevision(db, u.id);
  return c.json({ ok: true });
});

export const MAX_DOC_BYTES = 5 * 1024 * 1024;

/** C-FOTO-ES-VEHICULO: veces que la IA frena una foto antes de dejarla entrar igual (en rojo). */
export const FRENADAS_ANTES_DE_PASAR = 2;

/** Lo que se le dice al conductor cuando la foto no muestra su vehículo. Pura (lleva su prueba). */
export function avisoFotoNoEs(
  tipoDoc: string,
  tipoVehiculo: string,
  que: QueMuestra,
  carroceria?: string | null,
): string {
  if (que === 'pantalla')
    return 'Esa foto parece una captura o la foto de una pantalla. Tómale la foto a tu vehículo de verdad, con la cámara.';
  if (tipoDoc === 'foto_interior')
    return 'Esa foto no parece el interior de tu vehículo. Abre la puerta y toma los asientos y el tablero.';
  // C-MOTOCARGA: a la motocarga se la nombra por su nombre.
  if (tipoVehiculo === 'moto' && carroceria === 'motocarga')
    return 'Esa foto no parece una motocarga. Tómale la foto a tu motocarga entera, con la cámara.';
  // C-MOTOCARRO: y al motocarro también.
  if (tipoVehiculo === 'moto' && carroceria === 'motocarro')
    return 'Esa foto no parece un motocarro. Tómale la foto a tu motocarro entero, con la cámara.';
  return tipoVehiculo === 'carro'
    ? 'Esa foto no parece un carro. Tómale la foto a tu carro entero, con la cámara.'
    : 'Esa foto no parece una moto. Tómale la foto a tu moto entera, con la cámara.';
}

/**
 * C-FOTO-ES-VEHICULO (7 dic 2026): la IA mira si la foto muestra el vehículo. Si con seguridad NO lo
 * muestra, la foto no entra y el conductor sabe por qué; a la tercera entra igual, en rojo, y la decide
 * el equipo (la IA nunca tranca a nadie). Sin IA, sin permiso, con PDF o en papeles, no pasa nada.
 */
async function mirarSiEsVehiculo(
  env: Env,
  db: Db,
  conductorId: string,
  v: { id: string; tipo: string; carroceria?: string | null },
  tipoDoc: string,
  bytes: Uint8Array,
  tipo: [string, string],
): Promise<MiradaVehiculo | null> {
  const esperado = esperadoDeFoto(tipoDoc, v.tipo, v.carroceria);
  if (!esperado || tipo[1] === 'pdf') return null;
  const mirada = await mirarFotoVehiculo(env, db, conductorId, { bytes, mime: tipo[0] }).catch(
    () => null,
  );
  if (!mirada || colorDeVehiculo(esperado, mirada) !== 'rojo') return mirada;
  // C-PEDIDO-SE-SUBE: la foto que se le pidió de nuevo no la frena la lectura automática: entra, queda
  // anotado lo que la máquina vio y la mira una persona del equipo.
  if (
    (await pedidosAbiertos(db, conductorId)).some((p) =>
      (CUMPLE_PEDIDO[p.clave] ?? []).includes(tipoDoc),
    )
  )
    return mirada;
  const f = await db
    .prepare(
      `INSERT INTO vehiculo_fotos_frenadas (vehiculo_id, tipo, veces, ultima_que) VALUES (?, ?, 1, ?)
       ON CONFLICT(vehiculo_id, tipo) DO UPDATE SET veces = veces + 1, ultima_que = excluded.ultima_que,
         actualizado_en = datetime('now')
       RETURNING veces`,
    )
    .bind(v.id, tipoDoc, mirada.que)
    .first<{ veces: number }>();
  if (Number(f?.veces ?? 0) <= FRENADAS_ANTES_DE_PASAR)
    throw new ErrorDatos(
      avisoFotoNoEs(tipoDoc, v.tipo, mirada.que, v.carroceria),
      'archivo',
      422,
      'foto_no_es_vehiculo',
    );
  return mirada;
}

/** C-PAPELES-POR-PAIS: los papeles que se guardan con el mismo archivo (solo con la lista encendida). */
async function papelesQueTambien(
  db: Db,
  conductorId: string,
  tipoVehiculo: string,
  tipoPapel: string,
): Promise<string[]> {
  if (tipoVehiculo !== 'moto' && tipoVehiculo !== 'carro') return [];
  const enc = await listaEncendidaDelConductor(db, conductorId);
  if (!enc) return [];
  const p = enc.lista.papeles.find(
    (x) => x.donde === 'vehiculo' && x.tipo === tipoPapel && x.servicios.includes(tipoVehiculo),
  );
  return p?.tambien ?? [];
}
// C-CARGA-REFRIGERADA: la lista única de la tabla (con el equipo de frío y el permiso sanitario).
const TIPOS_DOC = z.enum(TIPOS_DOCUMENTO_VEHICULO);
/** Mira los primeros bytes: JPG, PNG, WebP o PDF. */
function tipoDeArchivo(b: Uint8Array): [string, string] | null {
  const ascii = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ['image/jpeg', 'jpg'];
  if (b[0] === 0x89 && ascii(1, 3) === 'PNG') return ['image/png', 'png'];
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return ['image/webp', 'webp'];
  if (ascii(0, 5) === '%PDF-') return ['application/pdf', 'pdf'];
  return null;
}

/**
 * C-VEHICULO-DOCUMENTO / C-CAMILA-DOCUMENTOS (1 dic 2026): guardar un documento o una foto del vehículo
 * con todo lo de siempre: carpeta privada, el papel que «también» vale por otro, el envío solo a
 * revisión y el cierre de lo que el equipo pidió de nuevo. La usan Driver y Camila (la foto que llega
 * por WhatsApp): una sola pieza.
 */
export async function subirDocumentoVehiculo(
  env: Env,
  db: Db,
  conductorId: string,
  vehiculoId: string,
  tipoPedido: z.infer<typeof TIPOS_DOC>,
  bytes: Uint8Array,
  vence: string | null = null,
): Promise<string> {
  // C-SEGURO-UNICO: una app vieja que todavía mande «seguro de pasajeros» sube, en realidad, el seguro.
  const tipoDoc = tipoDePapelSeguro(tipoPedido);
  const v = await miVehiculo(db, conductorId, vehiculoId);
  if (['retirado', 'suspendido'].includes(v.estado))
    throw new ErrorDatos('Este vehículo no acepta documentos nuevos.', undefined, 409);
  if (!bytes.byteLength) throw new ErrorDatos('No llegó ningún archivo.', 'archivo', 400);
  if (bytes.byteLength > MAX_DOC_BYTES)
    throw new ErrorDatos('El archivo pesa demasiado. El máximo es 5 MB.', 'archivo', 413);
  const tipo = tipoDeArchivo(bytes);
  if (!tipo) throw new ErrorDatos('Sube el documento en JPG, PNG, WebP o PDF.', 'archivo', 415);
  if (!env.BUCKET)
    throw new ErrorDatos(
      'El almacén de fotos no está disponible en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  // C-FOTO-ES-VEHICULO: el frente, el lado y el interior pasan por la IA ANTES de guardarse.
  const mirada = await mirarSiEsVehiculo(env, db, conductorId, v, tipoDoc, bytes, tipo);
  const id = nuevoId();
  // Privado: no hay ruta pública que lo sirva; solo el panel de administración lo abre.
  const clave = `vehiculos/${conductorId}/${v.id}/${id}.${tipo[1]}`;
  // Documento del vehículo: es evidencia que se revisa; conserva el original (carpeta privada).
  await guardarFoto(env.BUCKET, clave, bytes, tipo[0], { conservarOriginal: 'evidencia' });
  await db
    .prepare(
      'INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, vence_en, ia_que, ia_confianza) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .bind(id, v.id, tipoDoc, clave, vence, mirada?.que ?? '', mirada?.confianza ?? null)
    .run();
  // C-PLACA-CRUZADA (5 dic 2026): la foto de la placa y el título/registro pasan por la IA para leer
  // la matrícula; así el panel las puede cruzar. Si la IA no está o el archivo es PDF, no pasa nada:
  // las revisa una persona como siempre. C-PLACA-CON-PERMISO: solo con el permiso de la IA vigente.
  if ((tipoDoc === 'foto_placa' || tipoDoc === 'registro') && tipo[1] !== 'pdf') {
    // C-LECTOR-PAPELES: con la placa escrita, para volver a mirar si la primera lectura no la da.
    const lectura = await leerPlacaDeVehiculo(
      env,
      db,
      conductorId,
      { bytes, mime: tipo[0] },
      v.placa,
    ).catch(() => null);
    if (lectura)
      await db
        .prepare(
          'UPDATE vehiculo_documentos SET placa_leida = ?, placa_clase = ?, placa_confianza = ? WHERE id = ?',
        )
        .bind(lectura.placa, lectura.clase, lectura.confianza, id)
        .run();
  }
  // C-PAPELES-POR-PAIS: con la lista del país encendida, un papel que «también» vale por otro (en
  // Venezuela, la póliza RCV es también la póliza de pasajeros) se guarda en las dos casillas con el
  // mismo archivo, como ya hace el asistente de fotos. Apagada, nada cambia.
  const tambien = await papelesQueTambien(db, conductorId, v.tipo, tipoDoc);
  if (tambien.length)
    await db.batch(
      tambien.flatMap((t) => [
        db
          .prepare(
            "UPDATE vehiculo_documentos SET estado = 'reemplazado' WHERE vehiculo_id = ? AND tipo = ? AND estado IN ('pendiente', 'rechazado')",
          )
          .bind(v.id, t),
        db
          .prepare(
            'INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, vence_en) VALUES (?, ?, ?, ?, ?)',
          )
          .bind(nuevoId(), v.id, t, clave, vence),
      ]),
    );
  // C-LLEGA-SOLO-A-REVISION: si con este papel el vehículo quedó completo, va a revisión solo. Lo que
  // suba estando ya en revisión se suma a la misma revisión (el equipo ve todos sus papeles).
  await vehiculosSoloARevision(db, conductorId);
  // C-PEDIR-NO-QUITA-VERDE: la foto pedida de nuevo entra a la misma revisión y cierra su pedido.
  const cerrados = await cumplirPedidos(db, conductorId, tipoDoc);
  // C-PEDIDO-SE-SUBE: el seguro que llegó por aquí reemplaza al que el asistente tenía «por repetir»;
  // si no, la app se lo seguía pidiendo después de mandarlo.
  if (cerrados && tipoDoc === 'seguro')
    await db
      .prepare(
        "UPDATE verificacion_fotos SET estado = 'reemplazada' WHERE conductor_id = ? AND paso = 'seguro' AND estado = 'repetir'",
      )
      .bind(conductorId)
      .run();
  return id;
}

servicios.post('/conductor/vehiculos/:id/documentos', async (c) => {
  const u = exigir(c, 'repartidor');
  // C-IPHONE-ESPERA-EL-SI: desde iPhone, la cuenta queda marcada antes de mirar el permiso.
  if ((await asegurarMarcaIphone(base(c), u.id, c.req)) === 'fallo')
    throw new ErrorDatos('No pudimos guardar tu foto. Inténtalo otra vez.', undefined, 503);
  const q = z
    .object({
      tipo: TIPOS_DOC,
      vence: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
    })
    .safeParse(c.req.query());
  if (!q.success) throw new ErrorDatos('Elige qué documento estás subiendo.', 'tipo', 400);
  if (Number(c.req.header('content-length') ?? 0) > MAX_DOC_BYTES)
    throw new ErrorDatos('El archivo pesa demasiado. El máximo es 5 MB.', 'archivo', 413);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  const id = await subirDocumentoVehiculo(
    c.env,
    base(c),
    u.id,
    c.req.param('id'),
    q.data.tipo,
    bytes,
    q.data.vence ?? null,
  );
  if (['seguro', 'registro', 'foto_frente', 'foto_interior', 'foto_placa'].includes(q.data.tipo))
    await revisarSubida(c, base(c), u.id);
  return c.json({ id, estado: 'pendiente' }, 201);
});

/**
 * Lo que le falta a un vehículo para ir a revisión, o null si ya puede ir. La misma regla para el
 * botón «Enviar mi moto a revisión» y para el envío solo (C-LLEGA-SOLO-A-REVISION).
 */
async function faltaAlVehiculo(
  db: Db,
  conductorId: string,
  v: { id: string; tipo: string; placa: string | null; placa_estado: string | null },
): Promise<{ mensaje: string; campo?: string } | null> {
  if (!MOTORIZADOS.has(v.tipo)) return null;
  if (!v.placa || !v.placa_estado)
    return { mensaje: 'Escribe la placa y el estado que la emitió.', campo: 'placa' };
  // C-VEHICULO-SE-ENVIA-SOLO (30 nov 2026): «Agrega tu vehículo» promete que con la foto del frente y
  // la de la placa se puede terminar. Con las dos, va a revisión (todos los países); los papeles que
  // falten los ve el equipo ahí, y aprobarlo los sigue exigiendo (vehiculos_aprobar_exige_documentos).
  const fotos = await db
    .prepare(
      `SELECT COUNT(DISTINCT tipo) AS n FROM vehiculo_documentos WHERE vehiculo_id = ? AND tipo IN ('foto_frente', 'foto_placa') AND estado IN ('pendiente', 'aprobado')`,
    )
    .bind(v.id)
    .first<{ n: number }>();
  if (Number(fotos?.n) === 2) return null;
  // C-SEGURO-EN-PLAZO: dentro de su plazo (y si su país no pide el seguro para empezar) basta el
  // registro; la póliza queda pendiente dentro del plazo. Fuera de plazo, los dos como siempre.
  // C-CIUDAD-PILOTO: en una ciudad en modo piloto, dentro del plazo, ninguno.
  // C-PLAZO-SIN-TITULO: para ENVIAR sin las dos fotos sigue valiendo el registro (lo de antes); para
  // APROBAR, en su plazo ya no hace falta (`papelesParaAprobar`).
  const pide = papelesParaEnviar(await graciaDe(db, conductorId));
  if (!pide.length) return null;
  const docs = await db
    .prepare(
      `SELECT COUNT(DISTINCT tipo) AS n FROM vehiculo_documentos WHERE vehiculo_id = ? AND tipo IN (${pide.map(() => '?').join(',')}) AND estado IN ('pendiente', 'aprobado')`,
    )
    .bind(v.id, ...pide)
    .first<{ n: number }>();
  if (Number(docs?.n) < pide.length)
    return {
      mensaje:
        pide.length === 1
          ? 'Sube el registro del vehículo antes de enviarlo.'
          : 'Sube el registro y el seguro antes de enviarlo.',
    };
  return null;
}

const A_REVISION =
  "UPDATE vehiculos SET estado = 'en_revision', motivo = '', aprobado_por = NULL, actualizado_en = datetime('now') WHERE id = ?";

/**
 * C-LLEGA-SOLO-A-REVISION (23 nov 2026, Richard): la moto o el carro «registrado» que ya tiene lo que
 * pide la revisión (placa y registro; el seguro solo fuera de plazo) pasa solo a «en revisión», con
 * el mismo efecto que el botón. Solo los motorizados (los que llevan papeles). Devuelve cuántos pasó.
 */
export async function vehiculosSoloARevision(db: Db, conductorId: string): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT id, tipo, placa, placa_estado FROM vehiculos
        WHERE conductor_id = ? AND estado = 'registrado' AND tipo IN (${[...MOTORIZADOS].map(() => '?').join(',')})`,
    )
    .bind(conductorId, ...MOTORIZADOS)
    .all<{ id: string; tipo: string; placa: string | null; placa_estado: string | null }>();
  let n = 0;
  for (const v of results) {
    if (await faltaAlVehiculo(db, conductorId, v)) continue;
    const r = await conRestricciones(
      db.prepare(`${A_REVISION} AND estado = 'registrado'`).bind(v.id).run(),
    );
    n += Number(r.meta?.changes ?? 0);
  }
  return n;
}

servicios.post('/conductor/vehiculos/:id/enviar', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const v = await miVehiculo(db, u.id, c.req.param('id'));
  // C-LLEGA-SOLO-A-REVISION: si ya llegó solo, el botón responde bien sin hacer nada más.
  if (v.estado === 'en_revision') return c.json({ estado: 'en_revision' });
  const falta = await faltaAlVehiculo(db, u.id, v);
  if (falta) throw new ErrorDatos(falta.mensaje, falta.campo, 422);
  await conRestricciones(db.prepare(A_REVISION).bind(v.id).run());
  return c.json({ estado: 'en_revision' });
});

/** ¿Tiene el conductor un pedido de Comida en curso? (no se cambia de vehículo a mitad). */
async function conPedidoEnCurso(db: Db, conductorId: string) {
  return Boolean(
    await db
      .prepare(
        `SELECT 1 FROM pedidos WHERE repartidor_id = ?1 AND estado IN ('aceptado', 'listo', 'en_camino')
          UNION ALL SELECT 1 FROM conductor_ocupacion WHERE conductor_id = ?1 LIMIT 1`,
      )
      .bind(conductorId)
      .first(),
  );
}

servicios.post('/conductor/vehiculos/:id/retirar', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const v = await miVehiculo(db, u.id, c.req.param('id'));
  const activo = await db
    .prepare('SELECT 1 FROM repartidores WHERE usuario_id = ? AND vehiculo_activo_id = ?')
    .bind(u.id, v.id)
    .first();
  if (activo && (await conPedidoEnCurso(db, u.id)))
    throw new ErrorDatos(
      'Termina tu entrega en curso antes de cambiar de vehículo.',
      undefined,
      409,
    );
  await conRestricciones(
    db.batch([
      db
        .prepare(
          "UPDATE vehiculos SET estado = 'retirado', actualizado_en = datetime('now') WHERE id = ?",
        )
        .bind(v.id),
      db
        .prepare(
          'UPDATE repartidores SET vehiculo_activo_id = NULL WHERE usuario_id = ? AND vehiculo_activo_id = ?',
        )
        .bind(u.id, v.id),
    ]),
  );
  return c.json({ estado: 'retirado' });
});

/**
 * C-VEHICULO-ACTIVO-SOLO (23 nov 2026, Gerencia por Richard: «la moto aprobada y única debe quedar
 * activa sola, para todos»). El equipo aprueba un vehículo y el conductor no tiene ninguno activo (o
 * el que tenía está retirado, rechazado o suspendido): ese vehículo queda activo solo, con las
 * mismas puertas que «Usar este vehículo» (`PUT /conductor/vehiculo-activo`): solo un vehículo suyo y
 * aprobado, nunca con un pedido u operación en curso (la base lo frena también, C-FLEX-OCUPACION), y si
 * reemplaza a otro que tenía, solo desconectado. Si ya tiene otro activo y válido, no se toca.
 *
 * Y el servicio de pasajeros de ese vehículo (Moto con la moto, Carro con el carro) queda elegido si
 * él nunca lo eligió ni lo apagó y hoy ya lo puede activar (mismas reglas que el panel: ciudad,
 * habilitación, papeles, plazo). Como en Uber, los tipos de viaje para los que estás aprobado vienen
 * encendidos; él lo apaga cuando quiera. Si le falta algo, no se enciende nada.
 *
 * C-VEHICULO-QUE-DA-TRABAJO (20 dic 2026, Richard, conductor real de Valencia): única vez que se
 * cambia un vehículo en uso válido — desconectado, el que tenía no lleva pasajeros (bicicleta, a pie),
 * su ciudad no tiene comercios todavía y el aprobado sí le da un servicio abierto allí (Moto o Carro).
 * Sin esto quedaba con la bicicleta en uso y la ficha decía «abrir el servicio en su ciudad».
 *
 * Devuelve qué hizo (para la reparación y las pruebas).
 */

export async function activarVehiculoAprobadoSolo(
  db: Db,
  conductorId: string,
  vehiculoId: string,
): Promise<{ activo: boolean; servicio: string | null }> {
  if (await conPedidoEnCurso(db, conductorId)) return { activo: false, servicio: null };
  await db.prepare(ALTA_REPARTIDOR).bind(conductorId).run();
  let r: D1Result;
  try {
    r = await db
      .prepare(
        `UPDATE repartidores SET vehiculo_activo_id = ?1
          WHERE usuario_id = ?2
            AND EXISTS (SELECT 1 FROM vehiculos WHERE id = ?1 AND conductor_id = ?2 AND estado = 'aprobado'
                          AND carroceria != 'ambulancia')
            AND (vehiculo_activo_id IS NULL
                 OR (conectado = 0 AND NOT EXISTS (
                       SELECT 1 FROM vehiculos x WHERE x.id = repartidores.vehiculo_activo_id
                          AND x.estado NOT IN ('retirado', 'rechazado', 'suspendido')))
                 -- C-VEHICULO-QUE-DA-TRABAJO: el que tenía en uso no le da trabajo en su ciudad.
                 OR (conectado = 0 AND ${sqlElEnUsoNoDaTrabajo('repartidores', '?1')}))`,
      )
      .bind(vehiculoId, conductorId)
      .run();
  } catch (e) {
    if (esConductorOcupado(e)) return { activo: false, servicio: null };
    throw e;
  }
  if (!Number(r.meta?.changes ?? 0)) return { activo: false, servicio: null };
  const v = await db
    .prepare('SELECT tipo FROM vehiculos WHERE id = ?')
    .bind(vehiculoId)
    .first<{ tipo: string }>();
  const servicio = SERVICIO_PASAJEROS_DE.get(v?.tipo ?? '') ?? null;
  const encendidos = await encenderServiciosDelVehiculo(db, conductorId, [
    ...(servicio ? [servicio] : []),
    ...SERVICIOS_SIN_SEGUNDO_REGISTRO,
  ]);
  return { activo: true, servicio: servicio && encendidos.includes(servicio) ? servicio : null };
}

/**
 * C-SERVICIOS-DEL-VEHICULO (23 nov 2026, Tucaní) — todos los países. Los servicios que el vehículo
 * en uso ya permite sin un segundo registro: hoy Envíos (con Moto o Carro, según su vehículo). Un
 * conductor de Tucaní con la moto aprobada no recibió un envío porque solo tenía encendido «moto».
 */
export const SERVICIOS_SIN_SEGUNDO_REGISTRO = [
  'envios',
  'carga',
  'motocarga',
  'motocarro',
] as const;

/**
 * Deja encendidos (preferencia activa) los `candidatos` que el conductor puede activar YA con la
 * misma regla de Driver (`puedeActivar`: servicio abierto en su zona, habilitación o plazo, vehículo
 * compatible y requisitos de su país). Solo CREA la fila si no existe: quien lo apagó a propósito
 * sigue apagado. Devuelve los que encendió. Lecturas por índice; una escritura por servicio nuevo.
 */
export async function encenderServiciosDelVehiculo(
  db: Db,
  conductorId: string,
  candidatos: readonly string[],
): Promise<string[]> {
  if (!candidatos.length) return [];
  const { results: ya } = await db
    .prepare(
      `SELECT servicio_id FROM preferencias_servicio WHERE conductor_id = ? AND servicio_id IN (${candidatos.map(() => '?').join(', ')})`,
    )
    .bind(conductorId, ...candidatos)
    .all<{ servicio_id: string }>();
  const tiene = new Set(ya.map((f) => f.servicio_id));
  const faltan = candidatos.filter((x) => !tiene.has(x));
  if (!faltan.length) return [];
  const estado = await estadoDelConductor(db, conductorId, false, Number.MAX_SAFE_INTEGER);
  const encender = faltan.filter(
    (x) => estado.servicios.find((s) => s.servicioId === x)?.puedeActivar,
  );
  for (const x of encender)
    await db
      .prepare(
        'INSERT OR IGNORE INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES (?, ?, 1)',
      )
      .bind(conductorId, x)
      .run();
  return encender;
}

servicios.put('/conductor/vehiculo-activo', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const { vehiculoId } = await leerCuerpo(
    c,
    z.object({ vehiculoId: z.string().max(64).nullable() }),
  );
  if (await conPedidoEnCurso(db, u.id))
    throw new ErrorDatos(
      'Termina tu entrega en curso antes de cambiar de vehículo.',
      undefined,
      409,
    );
  // Revisor (18 nov 2026): conectado con la moto, pasar al carro dejaba encendidos servicios que el
  // carro no cubre y podían llegarle ofertas del servicio equivocado. Como en Uber Driver: el
  // vehículo se cambia desconectado.
  const conectado = await db
    .prepare('SELECT conectado FROM repartidores WHERE usuario_id = ?')
    .bind(u.id)
    .first<{ conectado: number }>();
  if (Number(conectado?.conectado) === 1)
    throw new ErrorDatos('Desconéctate antes de cambiar de vehículo.', undefined, 409);
  let enPlazo = false;
  if (vehiculoId) {
    const v = await miVehiculo(db, u.id, vehiculoId);
    // C-AMBULANCIA: una ambulancia es un directorio, nunca el vehículo con que se reparten pedidos ni viajes.
    if (v.carroceria === 'ambulancia')
      throw new ErrorDatos(
        'Una ambulancia no se usa para repartos ni viajes: los clientes te llaman directamente.',
        'vehiculoId',
        409,
      );
    // C-PLAZO-PAPELES: dentro de su plazo usa el vehículo que declaró, sin esperar la aprobación.
    enPlazo = (await graciaDe(db, u.id)).activa && vehiculoEnPlazo(v.estado);
    if (v.estado !== 'aprobado' && !enPlazo)
      throw new ErrorDatos('Ese vehículo todavía no está aprobado.', 'vehiculoId', 409);
  }
  await db.prepare(ALTA_REPARTIDOR).bind(u.id).run();
  // Una sola sentencia: solo cambia si el vehículo sigue aprobado y es suyo en ese instante.
  // Fase 3: la base además lo impide con un pedido u operación en curso (aunque llegue a la vez).
  let r: D1Result;
  try {
    r = await db
      .prepare(
        `UPDATE repartidores SET vehiculo_activo_id = ?
          WHERE usuario_id = ? AND (? IS NULL OR EXISTS (
            SELECT 1 FROM vehiculos WHERE id = ? AND conductor_id = ?
               AND (estado = 'aprobado' OR (? = 1 AND estado NOT IN ('rechazado', 'suspendido', 'retirado')))))`,
      )
      .bind(vehiculoId, u.id, vehiculoId, vehiculoId, u.id, enPlazo ? 1 : 0)
      .run();
  } catch (e) {
    if (esConductorOcupado(e))
      throw new ErrorDatos(
        'Termina tu entrega en curso antes de cambiar de vehículo.',
        undefined,
        409,
      );
    throw e;
  }
  if (!r.meta.changes)
    throw new ErrorDatos('No se pudo cambiar el vehículo. Intenta otra vez.', undefined, 409);
  return c.json({ vehiculoActivoId: vehiculoId });
});

// ---------------------------------------------------------------- administración

const ESTADOS_SERVICIO = z.enum(['disponible', 'proximamente', 'suspendido', 'oculto']);
const FECHA = z
  .union([
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/),
  ])
  .nullable()
  .optional();
const VERSION = z
  .string()
  .regex(/^\d+\.\d+\.\d+$/)
  .optional();

/** Antes de escribir nada: ¿se puede encender este servicio en ese país? (lo usa «abrir ciudad»). */
export async function exigirPuedeEncender(c: Ctx, id: string, pais: string | null = null) {
  const s = await base(c)
    .prepare('SELECT transporta_personas FROM servicios WHERE id = ?')
    .bind(id)
    .first<{ transporta_personas: number }>();
  if (!s) throw new ErrorDatos('Ese servicio no existe.', undefined, 404);
  await bloquearPasajeros(c, id, s.transporta_personas, 'disponible', pais);
}

/**
 * Un servicio de pasajeros no se enciende salvo en dos casos: en el sitio de pruebas el que se está
 * construyendo (C-MOTO-SOLO-PRUEBAS), y en producción solo en un país que el superadmin abrió con la
 * marca en registro (C-MOTO-POR-PAIS; hoy ninguno). `pais` null = el servicio en general: basta con
 * que esté abierto en algún país.
 */
async function bloquearPasajeros(
  c: Ctx,
  id: string,
  transporta: number,
  estado: string | undefined,
  pais: string | null = null,
) {
  if (entornoDe(c.req.url) === 'pruebas' && SERVICIOS_EN_PRUEBA.has(id)) return;
  if (transporta !== 1 || estado !== 'disponible') return;
  const db = base(c);
  const abierto = pais
    ? await paisAbiertoPara(db, id, pais)
    : (await aperturasVigentes(db)).some(([s]) => s === id);
  if (abierto) return;
  throw new ErrorDatos(
    'Los servicios de pasajeros (Moto y Carro) no se pueden encender todavía.',
    'estado',
    409,
  );
}

servicios.get('/admin/servicios', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const [{ results: lista }, { results: zonas }, { results: habs }] = await Promise.all([
    db
      .prepare(
        'SELECT s.*, EXISTS (SELECT 1 FROM servicios_implementados si WHERE si.servicio_id = s.id) AS implementado FROM servicios s ORDER BY s.orden',
      )
      .all<{ id: string }>(),
    db.prepare('SELECT * FROM servicios_zona ORDER BY zona_id').all<{ servicio_id: string }>(),
    db
      .prepare(
        'SELECT servicio_id, estado, COUNT(*) AS n FROM habilitaciones GROUP BY servicio_id, estado',
      )
      .all<{ servicio_id: string }>(),
  ]);
  return c.json({
    implementadosEnEsteCodigo: [...serviciosImplementados(entornoDe(c.req.url)).keys()],
    servicios: lista.map((s) => ({
      ...s,
      zonas: zonas.filter((z) => z.servicio_id === s.id),
      habilitaciones: habs.filter((h) => h.servicio_id === s.id),
    })),
  });
});

servicios.put('/admin/servicios/:id', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const antes = await db
    .prepare('SELECT * FROM servicios WHERE id = ?')
    .bind(id)
    .first<{ transporta_personas: number }>();
  if (!antes) throw new ErrorDatos('Ese servicio no existe.', undefined, 404);
  const d = await leerCuerpo(
    c,
    z.object({
      nombreEs: z.string().trim().min(2).max(40).optional(),
      nombreEn: z.string().trim().min(2).max(40).optional(),
      descripcionEs: z.string().trim().max(200).optional(),
      descripcionEn: z.string().trim().max(200).optional(),
      orden: z.number().int().min(0).max(1000).optional(),
      estado: ESTADOS_SERVICIO.optional(),
      versionMinCliente: VERSION,
      versionMinDriver: VERSION,
    }),
  );
  await bloquearPasajeros(c, id, antes.transporta_personas, d.estado);
  await conRestricciones(
    db
      .prepare(
        `UPDATE servicios SET nombre_es = COALESCE(?, nombre_es), nombre_en = COALESCE(?, nombre_en),
           descripcion_es = COALESCE(?, descripcion_es), descripcion_en = COALESCE(?, descripcion_en),
           orden = COALESCE(?, orden), estado = COALESCE(?, estado),
           version_min_cliente = COALESCE(?, version_min_cliente), version_min_driver = COALESCE(?, version_min_driver),
           actualizado_en = datetime('now'), actualizado_por = ?
         WHERE id = ?`,
      )
      .bind(
        d.nombreEs ?? null,
        d.nombreEn ?? null,
        d.descripcionEs ?? null,
        d.descripcionEn ?? null,
        d.orden ?? null,
        d.estado ?? null,
        d.versionMinCliente ?? null,
        d.versionMinDriver ?? null,
        admin.id,
        id,
      )
      .run(),
  );
  const despues = await db.prepare('SELECT * FROM servicios WHERE id = ?').bind(id).first();
  await auditar(db, admin.id, 'servicio.editar', `servicio:${id}`, antes, despues);
  return c.json({ servicio: despues });
});

servicios.put('/admin/servicios/:id/zonas/:zona', async (c) => {
  const admin = exigir(c, 'admin');
  const { id, zona } = c.req.param();
  const d = await leerCuerpo(
    c,
    z.object({
      estado: z.enum(['disponible', 'proximamente', 'suspendido', 'no_disponible']),
      activoDesde: FECHA,
      activoHasta: FECHA,
      motivo: z.string().trim().max(200).default(''),
    }),
  );
  return c.json({ zona: await cambiarServicioEnZona(c, admin.id, id, zona, d) });
});

/** Cambia el estado de un servicio en una zona con todas sus compuertas (panel y «abrir ciudad»). */
export async function cambiarServicioEnZona(
  c: Ctx,
  adminId: string,
  id: string,
  zona: string,
  d: {
    estado: 'disponible' | 'proximamente' | 'suspendido' | 'no_disponible';
    activoDesde?: string | null;
    activoHasta?: string | null;
    motivo: string;
  },
) {
  const db = base(c);
  const s = await db
    .prepare('SELECT transporta_personas FROM servicios WHERE id = ?')
    .bind(id)
    .first<{ transporta_personas: number }>();
  if (!s) throw new ErrorDatos('Ese servicio no existe.', undefined, 404);
  const laZona = await db
    .prepare('SELECT pais, moneda FROM zonas WHERE id = ?')
    .bind(zona)
    .first<{ pais: string; moneda: string }>();
  if (!laZona) throw new ErrorDatos('Esa zona no existe.', undefined, 404);
  await bloquearPasajeros(c, id, s.transporta_personas, d.estado, laZona.pais);
  // C-CAMIONES-CLASIFICADOS: Camiones solo se abre en sus países, se encienda por donde se encienda.
  if (
    id === SERVICIO_CAMIONES &&
    d.estado === 'disponible' &&
    !PAISES_CAMIONES.includes(laZona.pais)
  )
    throw new ErrorDatos('Camiones todavía no se abre en ese país.', undefined, 422);
  // C-COMISION-MONEDA: un viaje no se enciende en una ciudad cuya moneda la comisión no cubre.
  if (d.estado === 'disponible' && SERVICIOS_VIAJE_SET.has(id))
    await exigirComisionEnMoneda(db, id, laZona);
  const antes = await db
    .prepare('SELECT * FROM servicios_zona WHERE servicio_id = ? AND zona_id = ?')
    .bind(id, zona)
    .first();
  // C-CIUDAD-SIN-ABRIR: ¿ya había algo abierto para conductores (fuera de Comida y de este servicio)?
  const otrosAbiertos = Boolean(
    await db
      .prepare(
        "SELECT 1 AS si FROM servicios_zona WHERE zona_id = ? AND estado = 'disponible' AND servicio_id NOT IN ('comida', 'ambulancia', 'camiones', ?) LIMIT 1",
      )
      .bind(zona, id)
      .first(),
  );
  await conRestricciones(
    db
      .prepare(
        `INSERT INTO servicios_zona (servicio_id, zona_id, estado, activo_desde, activo_hasta, motivo, actualizado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(servicio_id, zona_id) DO UPDATE SET estado = excluded.estado, activo_desde = excluded.activo_desde,
           activo_hasta = excluded.activo_hasta, motivo = excluded.motivo, actualizado_por = excluded.actualizado_por,
           actualizado_en = datetime('now')`,
      )
      .bind(id, zona, d.estado, d.activoDesde ?? null, d.activoHasta ?? null, d.motivo, adminId)
      .run(),
  );
  const despues = await db
    .prepare('SELECT * FROM servicios_zona WHERE servicio_id = ? AND zona_id = ?')
    .bind(id, zona)
    .first();
  await auditar(db, adminId, 'servicio.zona', `servicio:${id}:${zona}`, antes, despues);
  // C-CIUDAD-SIN-ABRIR: si este cambio abre la ciudad para los conductores, Camila les avisa. Nunca
  // frena el cambio.
  await avisarSiAbreLaCiudad(c.env, db, {
    zonaId: zona,
    servicioId: id,
    antes: (antes as { estado?: string } | null)?.estado ?? null,
    despues: d.estado,
    otrosAbiertos,
  }).catch((e: unknown) => console.error('ciudad sin abrir: aviso de apertura', zona, e));
  return despues;
}

/**
 * Encender un servicio de viajes en una zona, también el servicio en general si estaba apagado
 * (el estado efectivo exige los dos). Devuelve el estado que queda en la zona.
 */
export async function encenderServicioEnZona(
  c: Ctx,
  adminId: string,
  id: string,
  zona: string,
  motivo: string,
): Promise<string> {
  const db = base(c);
  const s = await db
    .prepare('SELECT estado, transporta_personas FROM servicios WHERE id = ?')
    .bind(id)
    .first<{ estado: string; transporta_personas: number }>();
  if (!s) throw new ErrorDatos('Ese servicio no existe.', undefined, 404);
  if (s.estado !== 'disponible') {
    await bloquearPasajeros(c, id, s.transporta_personas, 'disponible');
    await conRestricciones(
      db
        .prepare(
          "UPDATE servicios SET estado = 'disponible', actualizado_en = datetime('now'), actualizado_por = ? WHERE id = ?",
        )
        .bind(adminId, id)
        .run(),
    );
    await auditar(db, adminId, 'servicio.editar', `servicio:${id}`, s, { estado: 'disponible' });
  }
  const r = await cambiarServicioEnZona(c, adminId, id, zona, {
    estado: 'disponible',
    motivo: motivo.slice(0, 200),
  });
  return String((r as { estado?: string } | null)?.estado ?? 'disponible');
}

// C-DESPACHO-CATALOGO (NXT-6): el interruptor por zona del reparto de Comida por catálogo.
servicios.get('/admin/despacho-catalogo', async (c) => {
  exigir(c, 'admin');
  const { results } = await base(c)
    .prepare(
      `SELECT z.id, z.nombre, COALESCE(d.activo, 0) AS activo, d.actualizado_en
         FROM zonas z LEFT JOIN despacho_catalogo_zonas d ON d.zona_id = z.id
        WHERE z.activa = 1 ORDER BY z.nombre`,
    )
    .all<{ id: string; nombre: string; activo: number; actualizado_en: string | null }>();
  return c.json({
    zonas: results.map((r) => ({
      id: r.id,
      nombre: r.nombre,
      activo: Number(r.activo) === 1,
      actualizadoEn: r.actualizado_en,
    })),
  });
});

servicios.put('/admin/despacho-catalogo/:zona', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const zona = c.req.param('zona');
  const { activo } = await leerCuerpo(c, z.object({ activo: z.boolean() }));
  if (!(await db.prepare('SELECT 1 FROM zonas WHERE id = ?').bind(zona).first()))
    throw new ErrorDatos('Esa zona no existe.', undefined, 404);
  // Encenderlo donde Comida no está disponible dejaría la zona sin repartidores.
  if (activo && (await estadoServicioEnZona(db, 'comida', zona)) !== 'disponible')
    throw new ErrorDatos(
      'Comida no está disponible en esa zona: enciéndela antes de usar el catálogo para repartir.',
      'activo',
      409,
    );
  const antes = await db
    .prepare('SELECT activo FROM despacho_catalogo_zonas WHERE zona_id = ?')
    .bind(zona)
    .first<{ activo: number }>();
  await db
    .prepare(
      `INSERT INTO despacho_catalogo_zonas (zona_id, activo, actualizado_por) VALUES (?, ?, ?)
       ON CONFLICT(zona_id) DO UPDATE SET activo = excluded.activo,
         actualizado_por = excluded.actualizado_por, actualizado_en = datetime('now')`,
    )
    .bind(zona, activo ? 1 : 0, admin.id)
    .run();
  await auditar(
    db,
    admin.id,
    'despacho_catalogo.cambiar',
    `zona:${zona}`,
    { activo: Number(antes?.activo ?? 0) === 1 },
    { activo },
  );
  return c.json({ zonaId: zona, activo });
});

/**
 * C-TURNO-REPARTO (F0-2, 16 dic 2026): el interruptor del orden del reparto, viajes y comida.
 * Encendido (sin valor guardado también): por turnos entre ciudades y cercanía. Apagado: por orden
 * de llegada, como antes. Cada vuelta lo lee en su misma consulta: vale en la siguiente.
 */
servicios.get('/admin/reparto-turnos', async (c) => {
  exigir(c, 'admin');
  const f = await base(c)
    .prepare('SELECT valor, actualizado_en FROM config WHERE clave = ?')
    .bind(CLAVE_REPARTO_TURNOS)
    .first<{ valor: string; actualizado_en: string | null }>();
  return c.json({
    encendido: modoDeReparto(f?.valor) === 'turnos',
    actualizadoEn: f?.actualizado_en ?? null,
  });
});

servicios.put('/admin/reparto-turnos', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const { encendido } = await leerCuerpo(c, z.object({ encendido: z.boolean() }));
  const antes = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_REPARTO_TURNOS)
    .first<{ valor: string }>();
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
    )
    .bind(CLAVE_REPARTO_TURNOS, encendido ? '1' : '0')
    .run();
  await auditar(
    db,
    admin.id,
    'reparto_turnos.cambiar',
    `config:${CLAVE_REPARTO_TURNOS}`,
    { encendido: modoDeReparto(antes?.valor) === 'turnos' },
    { encendido },
  );
  return c.json({ encendido });
});

servicios.get('/admin/vehiculos', async (c) => {
  exigir(c, 'admin');
  const estadoPedido = z
    .enum([
      'todos',
      'registrado',
      'en_revision',
      'aprobado',
      'rechazado',
      'suspendido',
      'vencido',
      'retirado',
    ])
    .catch('en_revision')
    .parse(c.req.query('estado') ?? 'en_revision');
  const conductor = (c.req.query('conductor') ?? '').slice(0, 64);
  // C-FICHA-VEHICULO-SIEMPRE (27 nov 2026, Richard: «no encuentro la moto»): en la ficha de UN
  // conductor se piden todos sus vehículos, en cualquier estado (aprobado incluido). Sin conductor,
  // «todos» no existe: la cola sigue con lo que espera revisión.
  const estado = estadoPedido === 'todos' && !conductor ? 'en_revision' : estadoPedido;
  // C-VERIFICACIONES-VEHICULOS (25 nov 2026, Richard: «Verificaciones verifica TODO») — todos los
  // países. La pestaña «Vehículos» de Verificaciones: cuentas reales o de prueba, ciudad y buscador
  // (nombre, ID, placa, marca o modelo, desde la primera letra), con los totales de cada lista.
  const cuentas = z
    .enum(['reales', 'prueba', 'todas'])
    .catch('todas')
    .parse(c.req.query('cuentas') ?? 'todas');
  const zona = (c.req.query('zona') ?? '').slice(0, 60);
  const q = textoPlano((c.req.query('q') ?? '').slice(0, 60)).replace(/^#/, '');
  // C-LIMITES-D1: lo que va entre los «%», a la medida de los 50 bytes de D1 (60 letras respondían 500).
  const qLike = textoParaLike(q, 'contiene', { escapar: false });
  const db = base(c);
  // C-PERMISOS-FINOS: los vehículos de los conductores de su alcance.
  const alc = alcanceObjetoSql(accesoDe(c), 'repartidor', 'v.conductor_id');
  const filtros = `(? = '' OR v.conductor_id = ?)
          AND (? = 'todas' OR COALESCE(u.es_prueba, 0) = (? = 'prueba'))
          AND (? = '' OR EXISTS (SELECT 1 FROM repartidores rz WHERE rz.usuario_id = v.conductor_id AND rz.zona_id = ?))
          AND (? = '' OR ${sqlPlano('u.nombre')} LIKE '%' || ? || '%' OR lower(v.placa) LIKE '%' || ? || '%'
               OR ${sqlPlano("v.marca || ' ' || v.modelo")} LIKE '%' || ? || '%'
               OR EXISTS (SELECT 1 FROM repartidores rc WHERE rc.usuario_id = v.conductor_id AND lower(rc.codigo) LIKE '%' || ? || '%'))${alc.sql}`;
  const valores = [
    conductor,
    conductor,
    cuentas,
    cuentas,
    zona,
    zona,
    q,
    qLike,
    qLike,
    qLike,
    qLike,
    ...alc.valores,
  ];
  const [{ results }, totales] = await Promise.all([
    db
      .prepare(
        // C-PAPELES-POR-PAIS: el país del conductor, para nombrar sus papeles como se llaman allá.
        `SELECT v.*, u.nombre AS conductor, COALESCE(u.es_prueba, 0) AS es_prueba,
                (SELECT d.codigo FROM repartidores d WHERE d.usuario_id = v.conductor_id) AS codigo,
                (SELECT z.nombre FROM repartidores r JOIN zonas z ON z.id = r.zona_id
                  WHERE r.usuario_id = v.conductor_id) AS zona,
                (SELECT z.pais FROM repartidores r JOIN zonas z ON z.id = r.zona_id
                  WHERE r.usuario_id = v.conductor_id) AS pais
           FROM vehiculos v JOIN usuarios u ON u.id = v.conductor_id
          WHERE (? = 'todos' OR v.estado = ?) AND ${filtros} ORDER BY v.actualizado_en LIMIT 100`,
      )
      // C-VERIFICACION-UNICA: con `conductor`, solo los de esa persona (su ficha en Verificaciones).
      .bind(estado, estado, ...valores)
      .all<{ id: string; conductor_id: string; estado: string }>(),
    // Los totales de las dos listas de la pestaña (lo que espera revisión y lo que quedó sin enviar).
    conductor
      ? null
      : db
          .prepare(
            `SELECT SUM(v.estado = 'en_revision') AS en_revision, SUM(v.estado = 'registrado') AS registrado
               FROM vehiculos v JOIN usuarios u ON u.id = v.conductor_id
              WHERE v.estado IN ('en_revision', 'registrado') AND ${filtros}`,
          )
          .bind(...valores)
          .first<{ en_revision: number | null; registrado: number | null }>(),
  ]);
  const ids = results.map((v) => v.id);
  // C-SEGURO-EN-PLAZO: a quién le corre la póliza dentro de su plazo (una lectura por lote).
  const gracias = await graciasDe(db, [...new Set(results.map((v) => v.conductor_id))]);
  const docs = ids.length
    ? (
        await db
          .prepare(
            `SELECT id, vehiculo_id AS vehiculoId, tipo, estado, motivo, vence_en AS venceEn,
                    placa_leida AS placaLeida, placa_confianza AS placaConfianza
               FROM vehiculo_documentos
              WHERE estado != 'reemplazado' AND vehiculo_id IN (${ids.map(() => '?').join(',')})`,
          )
          .bind(...ids)
          .all<{ vehiculoId: string; id: string }>()
      ).results
    : [];
  return c.json({
    vehiculos: results.map((v) => {
      const g = gracias.get(v.conductor_id);
      const documentos = docs.filter((d) => d.vehiculoId === v.id);
      // C-PLACA-CRUZADA: la placa de la foto, la del registro y la escrita, cruzadas para el panel.
      const cruces = cruceDePlacas(
        documentos as unknown as { id: string; tipo: string; placaLeida: string | null }[],
        (v as unknown as { placa?: string | null }).placa ?? null,
      );
      return {
        ...v,
        documentos: documentos.map((d) => ({ ...d, cruce: cruces.get(d.id) ?? null })),
        // C-FICHA-VEHICULO-SIN-ENVIAR: lo que le falta a uno sin enviar para que el equipo lo apruebe.
        ...(v.estado === 'registrado'
          ? {
              faltaParaAprobar: faltaParaAprobarSinEnviar(
                v as unknown as { tipo: string; placa: string | null; placa_estado: string | null },
                documentos as unknown as { tipo: string; estado: string }[],
                papelesParaAprobar(g),
              ),
            }
          : {}),
        /** La póliza que todavía puede llegar dentro del plazo: cuándo vence ese plazo. */
        seguroEnPlazo: seguroEnPlazo(g) ? { venceEn: g?.venceEn ?? null } : null,
      };
    }),
    totales: totales
      ? {
          en_revision: Number(totales.en_revision ?? 0),
          registrado: Number(totales.registrado ?? 0),
        }
      : null,
  });
});

servicios.get('/admin/vehiculos/:id/documentos/:doc/archivo', async (c) => {
  exigir(c, 'admin');
  const d = await base(c)
    .prepare('SELECT clave FROM vehiculo_documentos WHERE id = ? AND vehiculo_id = ?')
    .bind(c.req.param('doc'), c.req.param('id'))
    .first<{ clave: string }>();
  // C-FICHA-MINIATURAS: «?mini=1» entrega la copia de tarjeta, si ya existe.
  const obj = await fotoPedida(c.env.BUCKET, d?.clave, pideMini(c));
  if (!obj) throw new ErrorDatos('No encontramos ese documento.', undefined, 404);
  return new Response(obj.body, {
    headers: {
      'content-type': obj.httpMetadata?.contentType ?? 'application/octet-stream',
      'cache-control': 'private, no-store',
    },
  });
});

/** C-FICHA-MINIATURAS: el navegador del equipo deja la copia de tarjeta de ese documento (una vez). */
servicios.post('/admin/vehiculos/:id/documentos/:doc/miniatura', async (c) => {
  exigir(c, 'admin');
  const d = await base(c)
    .prepare('SELECT clave FROM vehiculo_documentos WHERE id = ? AND vehiculo_id = ?')
    .bind(c.req.param('doc'), c.req.param('id'))
    .first<{ clave: string }>();
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  return c.json(await guardarMiniDoc(c.env.BUCKET, d?.clave, bytes), 201);
});

/**
 * Documento del vehículo → lo que deja escrito en `cumplimientos` (si cumple algún requisito).
 * C-SEGURO-UNICO (12 dic 2026): el seguro es UN solo papel y cumple los dos requisitos del catálogo
 * (`cumpleSeguro`); el de pasajeros ya no existe como papel aparte.
 */
function cumpleDocumento(
  db: Db,
  tipo: string,
  d: Parameters<typeof cumpleSeguro>[1],
): D1PreparedStatement[] {
  if (tipo === PAPEL_SEGURO) return cumpleSeguro(db, d);
  if (tipo !== 'inspeccion') return [];
  return [
    db
      .prepare(
        `INSERT INTO cumplimientos (conductor_id, vehiculo_id, requisito, estado, fuente, fuente_id, vence_en, aprobado_por)
         VALUES (?, ?, 'inspeccion_vehiculo', ?, 'documento_vehiculo', ?, ?, ?)
         ON CONFLICT(conductor_id, vehiculo_id, requisito) DO UPDATE SET estado = excluded.estado,
           fuente = excluded.fuente, fuente_id = excluded.fuente_id, vence_en = excluded.vence_en,
           aprobado_por = excluded.aprobado_por, actualizado_en = datetime('now')`,
      )
      .bind(d.conductorId, d.vehiculoId, d.estado, d.documentoId, d.venceEn, d.por),
  ];
}

/**
 * C-FICHA-VEHICULO-EQUIPO (29 nov 2026, prueba piloto, encargo de Gerencia P3) — todos los países.
 * Desde la ficha del conductor el equipo corrige los datos de su vehículo (lo que la persona le mandó
 * por WhatsApp) y sube sus fotos. Mismas reglas que Driver: la placa con la regla de su país y única,
 * el año de 1990 al año que viene, los archivos JPG, PNG, WebP o PDF de hasta 5 MB. Lo que sube el
 * equipo queda aprobado por quien lo subió (lo miró), como en «Registrar conductor»; la foto anterior
 * del mismo tipo queda «reemplazada» (no se borra). Todo deja su línea de auditoría.
 * Qué NO tocar: un vehículo retirado no se edita; la placa nunca se guarda sin `exigirPlaca`.
 */
const datosVehiculoEquipo = z.object({
  // C-SCOOTER-ES-MOTO: el equipo corrige un vehículo guardado con el tipo equivocado (sin mandarlo, queda igual).
  tipo: z.enum(['carro', 'moto', 'scooter', 'bicicleta', 'a_pie']).optional(),
  marca: z.string().trim().min(2, { error: 'Escribe la marca.' }).max(40),
  modelo: z.string().trim().max(40).default(''),
  anio: zAnioVehiculo().nullable().optional(),
  color: z.string().trim().min(3, { error: 'Escribe el color.' }).max(30),
  placa: zPlaca(),
  placaEstado: z
    .string()
    .trim()
    .max(2)
    .regex(/^[A-Za-z]{0,2}$/, 'El estado de la placa son dos letras (por ejemplo, FL).')
    .default(''),
});

const FALTA_DICHA: ReadonlyMap<string, string> = new Map([
  ['placa', 'la placa'],
  ['placa_estado', 'el estado de la placa'],
  ['foto_frente', 'la foto del frente'],
  ['foto_placa', 'la foto de la placa'],
  ['foto_interior', 'la foto del interior'],
  ['registro', 'el título o carnet de circulación'],
  ['seguro', 'el seguro'],
]);

async function vehiculoParaEquipo(db: Db, id: string) {
  const v = await db
    .prepare(
      'SELECT id, conductor_id, tipo, marca, modelo, anio, color, placa, placa_estado, estado FROM vehiculos WHERE id = ?',
    )
    .bind(id)
    .first<{
      id: string;
      conductor_id: string;
      tipo: string;
      marca: string;
      modelo: string;
      anio: number | null;
      color: string;
      placa: string | null;
      placa_estado: string | null;
      estado: string;
    }>();
  if (!v) throw new ErrorDatos('No encontramos ese vehículo.', undefined, 404);
  if (v.estado === 'retirado')
    throw new ErrorDatos('Este vehículo está retirado; no se puede cambiar.', undefined, 409);
  return v;
}

servicios.put('/admin/vehiculos/:id/datos', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const antes = await vehiculoParaEquipo(db, c.req.param('id'));
  const donde = await paisDelConductor(db, antes.conductor_id);
  const leido = await leerCuerpo(c, datosVehiculoEquipo);
  const d = conPlacaDelPais({ ...leido, tipo: leido.tipo ?? antes.tipo }, donde);
  const cambiaTipo = d.tipo !== antes.tipo;
  if (cambiaTipo && d.tipo !== 'moto' && d.tipo !== 'carro')
    throw new ErrorDatos('El tipo solo se corrige a moto o a carro.', 'tipo', 422);
  exigirPlaca(d, donde.pais, c.req.header('x-idioma') === 'en' ? 'en' : 'es');
  // Ya aprobado, no pasa a otro tipo sin las fotos y los papeles que ESE tipo pide para aprobarse.
  if (cambiaTipo && antes.estado === 'aprobado') {
    const { results: docs } = await db
      .prepare(
        "SELECT tipo, estado FROM vehiculo_documentos WHERE vehiculo_id = ? AND estado != 'reemplazado'",
      )
      .bind(antes.id)
      .all<{ tipo: string; estado: string }>();
    const falta = faltaParaAprobarSinEnviar(
      { tipo: d.tipo, placa: d.placa, placa_estado: d.placaEstado },
      docs,
      papelesParaAprobar(await graciaDe(db, antes.conductor_id)),
    );
    if (falta.length)
      throw new ErrorDatos(
        `Para pasarlo a ${d.tipo}, primero sube en su ficha: ${falta.map((f) => FALTA_DICHA.get(f) ?? f).join(', ')}.`,
        'tipo',
        409,
      );
  }
  const enUso = await db
    .prepare('SELECT conectado FROM repartidores WHERE usuario_id = ? AND vehiculo_activo_id = ?')
    .bind(antes.conductor_id, antes.id)
    .first<{ conectado: number }>();
  if (cambiaTipo && Number(enUso?.conectado) === 1)
    throw new ErrorDatos(
      'Está conectado con este vehículo. Para corregir el tipo, primero tiene que desconectarse.',
      'tipo',
      409,
    );
  await conRestricciones(
    db
      .prepare(
        // Con otro tipo, la carrocería y las plazas vuelven a las de siempre (se eligen aparte).
        "UPDATE vehiculos SET carroceria = CASE WHEN tipo = ?1 THEN carroceria ELSE 'auto' END, plazas = CASE WHEN tipo = ?1 THEN plazas ELSE NULL END, tipo = ?1, marca = ?2, modelo = ?3, anio = ?4, color = ?5, placa = ?6, placa_estado = ?7, actualizado_en = datetime('now') WHERE id = ?8",
      )
      .bind(
        d.tipo,
        d.marca,
        d.modelo,
        d.anio ?? null,
        d.color,
        d.placa.toUpperCase(),
        d.placaEstado.toUpperCase(),
        antes.id,
      )
      .run(),
  );
  await auditar(db, admin.id, 'vehiculo.datos_equipo', `vehiculo:${antes.id}`, antes, d);
  // Con el tipo corregido en el vehículo que usa, su servicio queda encendido si ya puede darlo.
  if (cambiaTipo && enUso && antes.estado === 'aprobado')
    await encenderServiciosDelVehiculo(db, antes.conductor_id, [
      d.tipo,
      ...SERVICIOS_SIN_SEGUNDO_REGISTRO,
    ]);
  return c.json({ ok: true });
});

/**
 * C-CAMIONETA (6 dic 2026, todos los países): el equipo corrige la carrocería y las plazas de un carro
 * desde la ficha del vehículo (por ejemplo, una camioneta que se registró como auto porque la opción no
 * existía). No toca el estado ni la aprobación; queda en la auditoría quién, cuándo, antes y después.
 */
servicios.put('/admin/vehiculos/:id/carroceria', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(
    c,
    z.object({
      carroceria: z.enum(CARROCERIAS),
      plazas: z.number().int().min(1).max(8),
      motivo: z.string().trim().max(200).default(''),
    }),
  );
  const v = await db
    .prepare('SELECT id, tipo, carroceria, plazas, estado FROM vehiculos WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{
      id: string;
      tipo: string;
      carroceria: string;
      plazas: number | null;
      estado: string;
    }>();
  if (!v) throw new ErrorDatos('No encontramos ese vehículo.', undefined, 404);
  if (v.tipo !== 'carro')
    throw new ErrorDatos('Solo un carro tiene carrocería.', 'carroceria', 422);
  exigirPlazasDeLaCarroceria(d.carroceria, d.plazas);
  // C-CARGA-REFRIGERADA: un vehículo ya aprobado no pasa a refrigerado sin sus papeles de frío (si no,
  // recibiría carga en frío sin que nadie viera su equipo ni su permiso sanitario).
  if (
    v.estado === 'aprobado' &&
    d.carroceria !== v.carroceria &&
    papelesDeCarroceria(d.carroceria).length
  ) {
    const { results: docs } = await db
      .prepare(
        "SELECT tipo, estado FROM vehiculo_documentos WHERE vehiculo_id = ? AND estado = 'aprobado'",
      )
      .bind(v.id)
      .all<{ tipo: string; estado: string }>();
    if (faltaPapelesDeCarroceria(d.carroceria, docs).length)
      throw new ErrorDatos(
        'Para pasarlo a camión refrigerado, primero sube y aprueba la foto del equipo de frío y el permiso sanitario.',
        'carroceria',
        409,
      );
  }
  await db
    .prepare(
      "UPDATE vehiculos SET carroceria = ?, plazas = ?, actualizado_en = datetime('now') WHERE id = ?",
    )
    .bind(d.carroceria, d.plazas, v.id)
    .run();
  await auditar(
    db,
    admin.id,
    'vehiculo.carroceria',
    `vehiculo:${v.id}`,
    { carroceria: v.carroceria, plazas: v.plazas, estado: v.estado },
    d,
  );
  return c.json({ carroceria: d.carroceria, plazas: d.plazas });
});

/** Las fotos y papeles que el equipo sube desde la ficha (los mismos tipos de Driver). */
const FOTOS_EQUIPO = z.enum([
  'foto_frente',
  // C-SCOOTER-ES-MOTO: la pide un carro; el equipo la sube al corregir el tipo.
  'foto_interior',
  'foto_lado',
  'foto_placa',
  'registro',
  'seguro',
  // C-CARGA-REFRIGERADA: los papeles del camión refrigerado.
  'foto_equipo_frio',
  'permiso_sanitario',
]);

servicios.post('/admin/vehiculos/:id/fotos', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const v = await vehiculoParaEquipo(db, c.req.param('id'));
  const q = z
    .object({
      tipo: FOTOS_EQUIPO,
      vence: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
    })
    .safeParse(c.req.query());
  if (!q.success) throw new ErrorDatos('Elige qué foto estás subiendo.', 'tipo', 400);
  if (Number(c.req.header('content-length') ?? 0) > MAX_DOC_BYTES)
    throw new ErrorDatos('El archivo pesa demasiado. El máximo es 5 MB.', 'archivo', 413);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (!bytes.byteLength) throw new ErrorDatos('No llegó ningún archivo.', 'archivo', 400);
  if (bytes.byteLength > MAX_DOC_BYTES)
    throw new ErrorDatos('El archivo pesa demasiado. El máximo es 5 MB.', 'archivo', 413);
  const tipo = tipoDeArchivo(bytes);
  if (!tipo) throw new ErrorDatos('Sube el documento en JPG, PNG, WebP o PDF.', 'archivo', 415);
  if (!c.env.BUCKET)
    throw new ErrorDatos(
      'El almacén de fotos no está disponible en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  const id = nuevoId();
  const clave = `vehiculos/${v.conductor_id}/${v.id}/${id}.${tipo[1]}`;
  await guardarFoto(c.env.BUCKET, clave, bytes, tipo[0], {
    cacheControl: 'private, no-store',
    conservarOriginal: 'evidencia',
  });
  const vence = q.data.vence ?? null;
  await db.batch([
    db
      .prepare(
        "UPDATE vehiculo_documentos SET estado = 'reemplazado' WHERE vehiculo_id = ? AND tipo = ? AND estado IN ('pendiente', 'aprobado', 'rechazado')",
      )
      .bind(v.id, q.data.tipo),
    db
      .prepare(
        `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, vence_en, estado, revisado_por, revisado_en)
         VALUES (?, ?, ?, ?, ?, 'aprobado', ?, datetime('now'))`,
      )
      .bind(id, v.id, q.data.tipo, clave, vence, admin.id),
    ...cumpleDocumento(db, q.data.tipo, {
      conductorId: v.conductor_id,
      vehiculoId: v.id,
      estado: 'aprobado',
      documentoId: id,
      venceEn: vence,
      por: admin.id,
    }),
  ]);
  await auditar(db, admin.id, 'vehiculo.foto_equipo', `vehiculo:${v.id}:${id}`, null, {
    tipo: q.data.tipo,
    venceEn: vence,
  });
  // C-BARRA-ACTIVACION: si con esta foto quedó listo para recibir carreras, se le avisa (una vez).
  await avisarSiQuedoActivo(c.env, db, v.conductor_id);
  return c.json({ id, tipo: q.data.tipo, estado: 'aprobado' }, 201);
});

servicios.put('/admin/vehiculos/:id/documentos/:doc', async (c) => {
  const admin = exigir(c, 'admin');
  const { id, doc } = c.req.param();
  const d = await leerCuerpo(
    c,
    z.object({
      estado: z.enum(['aprobado', 'rechazado']),
      motivo: z.string().trim().max(200).default(''),
      venceEn: FECHA,
    }),
  );
  return c.json(await decidirDocumentoVehiculo(c.env, base(c), admin.id, id, doc, d));
});

/**
 * La decisión sobre un papel o una foto de un vehículo (el seguro, el frente, la placa). Una sola
 * pieza para el botón de la ficha y para la verificación automática (C-KYC-AUTO): mismo requisito,
 * misma auditoría y el vehículo que se aprueba solo cuando ya cumple.
 */
export async function decidirDocumentoVehiculo(
  env: Env,
  db: Db,
  adminId: string,
  id: string,
  doc: string,
  d: { estado: 'aprobado' | 'rechazado'; motivo: string; venceEn?: string | null | undefined },
): Promise<{ estado: 'aprobado' | 'rechazado' }> {
  const admin = { id: adminId };
  const antes = await db
    .prepare(
      `SELECT d.*, v.conductor_id FROM vehiculo_documentos d JOIN vehiculos v ON v.id = d.vehiculo_id
        WHERE d.id = ? AND d.vehiculo_id = ? AND d.estado IN ('pendiente', 'aprobado', 'rechazado')`,
    )
    .bind(doc, id)
    .first<{ tipo: string; conductor_id: string; vence_en: string | null }>();
  if (!antes) throw new ErrorDatos('No encontramos ese documento.', undefined, 404);
  const vence = d.venceEn ?? antes.vence_en;
  await db.batch([
    db
      .prepare(
        "UPDATE vehiculo_documentos SET estado = ?, motivo = ?, vence_en = ?, revisado_por = ?, revisado_en = datetime('now') WHERE id = ?",
      )
      .bind(d.estado, d.motivo, vence, admin.id, doc),
    ...cumpleDocumento(db, antes.tipo, {
      conductorId: antes.conductor_id,
      vehiculoId: id,
      estado: d.estado,
      documentoId: doc,
      venceEn: vence,
      por: admin.id,
    }),
  ]);
  await auditar(db, admin.id, 'vehiculo.documento', `vehiculo:${id}:${doc}`, antes, {
    ...d,
    venceEn: vence,
  });
  // C-PEDIDO-SE-CIERRA: aprobado el documento, lo pedido de nuevo queda cerrado y su pausa levantada.
  if (d.estado === 'aprobado')
    await cumplirPorAprobacion(db, antes.conductor_id, antes.tipo, adminId);
  // C-VERIFICACION-IA: la decisión de la persona queda al lado de lo que dijo la IA.
  if (antes.tipo === 'seguro')
    await anotarDecisionHumana(env, db, {
      conductorId: antes.conductor_id,
      papel: ['seguro'],
      decision: d.estado,
      por: admin.id,
    });
  // C-VEHICULO-APRUEBA-SOLO: con esta foto aprobada, si ya cumple, el vehículo se aprueba solo.
  if (d.estado === 'aprobado') await aprobarVehiculoSiCumple(env, db, id, admin.id);
  // C-BARRA-ACTIVACION: si esta decisión lo dejó listo para recibir carreras, se le avisa (una vez).
  if (d.estado === 'aprobado') await avisarSiQuedoActivo(env, db, antes.conductor_id);
  return { estado: d.estado };
}

servicios.put('/admin/vehiculos/:id', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const d = await leerCuerpo(
    c,
    z.object({
      estado: z.enum(['aprobado', 'rechazado', 'suspendido']),
      motivo: z.string().trim().max(200).default(''),
      // C-CARRO-CATEGORIAS: al aprobar un carro, su categoría (sin decirla, la que le toca sola).
      categoria: z.enum(CATEGORIAS_CARRO).optional(),
    }),
  );
  if (d.estado !== 'aprobado' && !d.motivo)
    throw new ErrorDatos('Escribe el motivo para que la persona sepa qué corregir.', 'motivo', 422);
  const r = await decidirVehiculo(c.env, db, admin.id, id, d);
  if ('faltaParaAprobar' in r)
    return c.json(
      {
        error:
          'Este vehículo todavía no tiene completos sus fotos, su placa y sus papeles: no se puede aprobar sin ellos.',
        faltaParaAprobar: r.faltaParaAprobar,
      },
      422,
    );
  return c.json(r);
});

/**
 * C-SEGURO-NO-FRENA-MOTO: antes de que la base diga que no, se nombra el papel que de verdad falta
 * aprobar (y solo ese). La regla es la misma del disparador `vehiculos_aprobar_exige_documentos`.
 */
async function exigirPapelesAprobados(db: Db, conductorId: string, vehiculoId: string) {
  const pide = papelesParaAprobar(await graciaDe(db, conductorId));
  if (!pide.length) return;
  const { results } = await db
    .prepare(
      `SELECT DISTINCT tipo FROM vehiculo_documentos WHERE vehiculo_id = ? AND estado = 'aprobado'
          AND tipo IN ('registro', 'seguro') AND (vence_en IS NULL OR vence_en > datetime('now'))`,
    )
    .bind(vehiculoId)
    .all<{ tipo: string }>();
  const falta = pide.filter((p) => !results.some((r) => r.tipo === p));
  if (!falta.length) return;
  throw new ErrorDatos(
    falta.length === 2
      ? 'Primero aprueba el registro y el seguro vigentes del vehículo.'
      : falta[0] === 'registro'
        ? 'Primero aprueba el registro vigente del vehículo.'
        : 'Primero aprueba el seguro vigente del vehículo.',
    undefined,
    409,
  );
}

/**
 * La decisión del equipo sobre un vehículo. Una sola pieza para el botón de la ficha y para el alta
 * hecha por el equipo (C-ALTA-EQUIPO): las mismas fotos y papeles exigidos, la misma transición por
 * «en revisión», el vehículo activo solo, sus servicios encendidos y el aviso de cuenta activa.
 */
export async function decidirVehiculo(
  env: Env,
  db: Db,
  adminId: string,
  id: string,
  d: {
    estado: 'aprobado' | 'rechazado' | 'suspendido';
    motivo: string;
    categoria?: (typeof CATEGORIAS_CARRO)[number] | undefined;
  },
): Promise<
  { faltaParaAprobar: string[] } | { estado: string; categoria: string; activo: boolean }
> {
  const admin = { id: adminId };
  const antes = await db.prepare('SELECT * FROM vehiculos WHERE id = ?').bind(id).first<{
    conductor_id: string;
    tipo: string;
    anio: number | null;
    plazas: number | null;
    categoria: string;
    estado: string;
    placa: string | null;
    placa_estado: string | null;
    carroceria: string | null;
  }>();
  if (!antes) throw new ErrorDatos('No encontramos ese vehículo.', undefined, 404);
  // C-FICHA-VEHICULO-SIN-ENVIAR: uno que el conductor no envió se aprueba solo con sus fotos y su
  // placa completas; nunca sin ellas.
  if (d.estado === 'aprobado' && antes.estado === 'registrado') {
    const { results: docsAntes } = await db
      .prepare(
        "SELECT tipo, estado FROM vehiculo_documentos WHERE vehiculo_id = ? AND estado != 'reemplazado'",
      )
      .bind(id)
      .all<{ tipo: string; estado: string }>();
    const falta = faltaParaAprobarSinEnviar(
      antes,
      docsAntes,
      papelesParaAprobar(await graciaDe(db, antes.conductor_id)),
    );
    if (falta.length) return { faltaParaAprobar: falta };
  }
  // C-CARGA-REFRIGERADA: el camión refrigerado no se aprueba sin la foto de su equipo de frío y su
  // permiso sanitario (a mano ni solo: la aprobación sola pasa por aquí).
  if (d.estado === 'aprobado' && papelesDeCarroceria(antes.carroceria).length) {
    const { results: docsFrio } = await db
      .prepare(
        "SELECT tipo, estado FROM vehiculo_documentos WHERE vehiculo_id = ? AND estado != 'reemplazado'",
      )
      .bind(id)
      .all<{ tipo: string; estado: string }>();
    const falta = faltaPapelesDeCarroceria(antes.carroceria, docsFrio);
    // C-AMBULANCIA: además, el seguro del vehículo (no se aprueba una ambulancia sin él).
    if (
      antes.carroceria === 'ambulancia' &&
      !docsFrio.some((x) => x.tipo === 'seguro' && ['pendiente', 'aprobado'].includes(x.estado))
    )
      falta.push('seguro');
    if (falta.length) return { faltaParaAprobar: falta };
  }
  if (d.estado === 'aprobado' && antes.estado !== 'aprobado' && MOTORIZADOS.has(antes.tipo)) {
    // C-SEGURO-NO-FRENA-MOTO: el plazo vuelve antes de aprobar, sin esperar la vuelta del reloj.
    await reabrirPlazoConVehiculo(db, antes.conductor_id);
    await exigirPapelesAprobados(db, antes.conductor_id, id);
  }
  const pais = d.estado === 'aprobado' ? (await paisDelConductor(db, antes.conductor_id)).pais : '';
  const categoria =
    d.estado === 'aprobado'
      ? categoriaAlAprobar(pais, antes, d.categoria ?? categoriaQueConserva(pais, antes))
      : antes.categoria;
  await conRestricciones(
    db.batch([
      // C-FICHA-VEHICULO-SIN-ENVIAR: el sin enviar pasa primero por «en revisión» (la transición de
      // siempre), en el mismo lote: si la base no deja aprobarlo, tampoco queda enviado a medias.
      ...(d.estado === 'aprobado' && antes.estado === 'registrado'
        ? [db.prepare(`${A_REVISION} AND estado = 'registrado'`).bind(id)]
        : []),
      db
        .prepare(
          `UPDATE vehiculos SET estado = ?, motivo = ?, aprobado_por = ?, categoria = ?,
             aprobado_en = CASE WHEN ? = 'aprobado' THEN datetime('now') ELSE aprobado_en END,
             actualizado_en = datetime('now') WHERE id = ?`,
        )
        .bind(d.estado, d.motivo, admin.id, categoria, d.estado, id),
      // Un vehículo que deja de estar aprobado deja de ser el activo (Comida no lo lee aún).
      db
        .prepare(
          "UPDATE repartidores SET vehiculo_activo_id = NULL WHERE vehiculo_activo_id = ? AND ? != 'aprobado'",
        )
        .bind(id, d.estado),
    ]),
  );
  await auditar(db, admin.id, 'vehiculo.revision', `vehiculo:${id}`, antes, {
    ...d,
    categoria,
    ...(antes.estado === 'registrado' ? { sinEnviar: true } : {}),
  });
  // C-PEDIDO-SE-CIERRA: aprobado el vehículo entero POR UNA PERSONA, el «vehículo» pedido de nuevo
  // queda cerrado. La aprobación sola no cierra nada: nadie miró lo que el equipo pidió.
  if (d.estado === 'aprobado' && d.motivo !== MOTIVO_APRUEBA_SOLO)
    await cumplirPorAprobacion(db, antes.conductor_id, 'vehiculo', adminId);
  // C-VEHICULO-ACTIVO-SOLO: si no tiene otro activo y válido, el aprobado queda activo solo.
  const activo =
    d.estado === 'aprobado'
      ? await activarVehiculoAprobadoSolo(db, antes.conductor_id, id)
      : { activo: false, servicio: null };
  // C-SERVICIOS-DEL-VEHICULO: aunque ya estuviera en uso (por ejemplo, en su plazo de papeles), lo
  // que su vehículo aprobado permite sin otro registro queda encendido.
  if (d.estado === 'aprobado')
    await encenderServiciosDelVehiculo(
      db,
      antes.conductor_id,
      SERVICIOS_SIN_SEGUNDO_REGISTRO,
    ).catch((e: unknown) => console.error('vehículos: encender los servicios del vehículo', e));
  // C-BARRA-ACTIVACION: si esta decisión lo dejó listo para recibir carreras, se le avisa (una vez).
  if (d.estado === 'aprobado') await avisarSiQuedoActivo(env, db, antes.conductor_id);
  // C-PANICO-ANTES-DE-ACTIVAR: aprobar nunca se frena; si su zona quedó sin responsable de pánico, se
  // copia el de la ciudad más cercana del mismo país (la ficha lo avisaba antes y pide confirmarlo).
  if (d.estado === 'aprobado') {
    const ficha = await db
      .prepare('SELECT zona_id FROM repartidores WHERE usuario_id = ?')
      .bind(antes.conductor_id)
      .first<{ zona_id: string }>()
      .catch(() => null);
    if (ficha?.zona_id) await heredarResponsablesPanico(db, ficha.zona_id);
  }
  // C-PLAZO-SIN-TITULO: dentro del plazo ya pudo quedar en uso estando en revisión; «activo» dice si
  // quedó en uso, no si lo puso esta llamada.
  const enUso =
    activo.activo ||
    (d.estado === 'aprobado' &&
      Boolean(
        await db
          .prepare('SELECT 1 FROM repartidores WHERE usuario_id = ? AND vehiculo_activo_id = ?')
          .bind(antes.conductor_id, id)
          .first(),
      ));
  return { estado: d.estado, categoria, activo: enUso };
}

/**
 * C-VEHICULO-APRUEBA-SOLO (30 nov 2026, EMERGENCIA de Amable VE-TUC-000006, orden de Richard: «no hay
 * un bot o algo que revise esa vaina y los que estén como este, dejarlos trabajar») — todos los
 * países. Con la cédula aprobada y las fotos del vehículo (frente y placa; el carro, también el
 * interior) aprobadas por el equipo, más los papeles que pida su plazo (`papelesParaAprobar`: dentro
 * del plazo, ninguno en Venezuela), el vehículo se aprueba solo con la MISMA decisión del botón
 * (`decidirVehiculo`): queda en uso, con sus servicios encendidos y el aviso de cuenta activa. Nadie
 * del equipo tiene que tocar «Aprobar». Solo cuentan las fotos ya APROBADAS (nunca las pendientes).
 * Nunca rompe a quien lo llama: si algo falla, lo anota y devuelve false.
 */
export const MOTIVO_APRUEBA_SOLO =
  'Aprobado solo: cédula, frente y placa aprobados (C-VEHICULO-APRUEBA-SOLO).';

export async function aprobarVehiculoSiCumple(
  env: Env,
  db: Db,
  vehiculoId: string,
  actorId?: string | null,
): Promise<boolean> {
  try {
    const v = await db
      .prepare(
        `SELECT v.id, v.conductor_id, v.tipo, v.estado, v.placa, v.placa_estado,
                (SELECT k.estado FROM kyc k WHERE k.usuario_id = v.conductor_id) AS kyc
           , v.carroceria FROM vehiculos v WHERE v.id = ?`,
      )
      .bind(vehiculoId)
      .first<{
        id: string;
        conductor_id: string;
        tipo: string;
        carroceria: string | null;
        estado: string;
        placa: string | null;
        placa_estado: string | null;
        kyc: string | null;
      }>();
    if (!v || (v.estado !== 'registrado' && v.estado !== 'en_revision') || v.kyc !== 'aprobado')
      return false;
    // C-AMBULANCIA: una ambulancia la aprueba una persona del equipo viendo su permiso sanitario y su seguro.
    if (v.carroceria === 'ambulancia') return false;
    const { results: aprobados } = await db
      .prepare(
        "SELECT tipo, estado FROM vehiculo_documentos WHERE vehiculo_id = ? AND estado = 'aprobado'",
      )
      .bind(v.id)
      .all<{ tipo: string; estado: string }>();
    const falta = faltaParaAprobarSinEnviar(
      v,
      aprobados,
      papelesParaAprobar(await graciaDe(db, v.conductor_id)),
    );
    if (falta.length) return false;
    const actor =
      actorId ??
      (
        await db
          .prepare("SELECT id FROM usuarios WHERE rol = 'admin' ORDER BY creado_en LIMIT 1")
          .first<{ id: string }>()
      )?.id;
    if (!actor) return false;
    const r = await decidirVehiculo(env, db, actor, v.id, {
      estado: 'aprobado',
      motivo: MOTIVO_APRUEBA_SOLO,
    });
    return !('faltaParaAprobar' in r);
  } catch (e) {
    console.error('vehículo: la aprobación sola falló', vehiculoId, e);
    return false;
  }
}

/** Los vehículos de un conductor que se aprueban solos (al aprobar su cédula). */
export async function aprobarVehiculosDe(
  env: Env,
  db: Db,
  conductorId: string,
  actorId?: string | null,
): Promise<number> {
  const { results } = await db
    .prepare(
      "SELECT id FROM vehiculos WHERE conductor_id = ? AND estado IN ('registrado', 'en_revision')",
    )
    .bind(conductorId)
    .all<{ id: string }>();
  let n = 0;
  for (const r of results) if (await aprobarVehiculoSiCumple(env, db, r.id, actorId)) n++;
  return n;
}

/** El robot del reloj (cada hora): de a LOTE_APRUEBA_SOLO vehículos que ya cumplen y nadie aprobó. */
export const LOTE_APRUEBA_SOLO = 25;
export const SQL_CANDIDATOS_APRUEBA_SOLO = `SELECT v.id FROM vehiculos v
  JOIN usuarios u ON u.id = v.conductor_id AND u.rol = 'repartidor' AND u.activo = 1
  JOIN kyc k ON k.usuario_id = v.conductor_id AND k.estado = 'aprobado'
 WHERE v.estado IN ('registrado', 'en_revision') AND v.carroceria != 'ambulancia'
   AND EXISTS (SELECT 1 FROM vehiculo_documentos d WHERE d.vehiculo_id = v.id AND d.tipo = 'foto_frente' AND d.estado = 'aprobado')
   AND (v.tipo NOT IN ('carro', 'moto', 'scooter') OR EXISTS (
         SELECT 1 FROM vehiculo_documentos d WHERE d.vehiculo_id = v.id AND d.tipo = 'foto_placa' AND d.estado = 'aprobado'))
 ORDER BY v.actualizado_en LIMIT ${LOTE_APRUEBA_SOLO}`;

/**
 * C-SEGURO-NO-FRENA-MOTO (31 dic 2026) — todos los países. Al aprobar el vehículo se encienden sus
 * servicios, pero solo si en ESE momento ya los podía activar; a quien le faltaba algo (el plazo
 * cerrado, su cara, su documento) nadie se los encendía después: aprobado y sin recibir un viaje.
 * La vuelta de cada hora lo reintenta con la misma regla. Solo mira a quien no tiene NINGUNA fila de
 * preferencia: quien apagó un servicio a propósito tiene la suya y no se toca. En orden al azar, para
 * que los que todavía no cumplen no tapen a los demás.
 */
export const LOTE_ENCIENDE_SERVICIOS = 25;
export const SQL_APROBADOS_SIN_SERVICIOS = `SELECT r.usuario_id AS conductor_id, v.tipo
  FROM repartidores r
  JOIN usuarios u ON u.id = r.usuario_id AND u.rol = 'repartidor' AND u.activo = 1
                 AND COALESCE(u.es_prueba, 0) = 0
  JOIN vehiculos v ON v.id = r.vehiculo_activo_id AND v.conductor_id = r.usuario_id
                  AND v.estado = 'aprobado' AND v.carroceria != 'ambulancia'
 WHERE v.tipo IN (${SQL_TIPOS_PASAJEROS})
   AND NOT EXISTS (SELECT 1 FROM preferencias_servicio p WHERE p.conductor_id = r.usuario_id)
 ORDER BY RANDOM() LIMIT ${LOTE_ENCIENDE_SERVICIOS}`;

export async function encenderAprobadosSinServicios(db: Db): Promise<number> {
  const { results } = await db
    .prepare(SQL_APROBADOS_SIN_SERVICIOS)
    .all<{ conductor_id: string; tipo: string }>();
  let n = 0;
  for (const f of results) {
    const servicio = SERVICIO_PASAJEROS_DE.get(f.tipo);
    try {
      const encendidos = await encenderServiciosDelVehiculo(db, f.conductor_id, [
        ...(servicio ? [servicio] : []),
        ...SERVICIOS_SIN_SEGUNDO_REGISTRO,
      ]);
      if (encendidos.length) n++;
    } catch (e) {
      console.error('servicios: encender a un aprobado falló', f.conductor_id, e);
    }
  }
  if (n) console.warn(`robot: ${n} conductores aprobados con sus servicios encendidos`);
  return n;
}

export async function vehiculosApruebanSolos(env: Env, db: Db): Promise<number> {
  // C-SEGURO-NO-FRENA-MOTO: primero vuelve el plazo de quien registró su vehículo con el plazo cerrado.
  await reabrirPlazoConVehiculo(db);
  const { results } = await db.prepare(SQL_CANDIDATOS_APRUEBA_SOLO).all<{ id: string }>();
  let n = 0;
  for (const r of results) if (await aprobarVehiculoSiCumple(env, db, r.id)) n++;
  if (n) console.warn(`robot: ${n} vehículos aprobados solos (C-VEHICULO-APRUEBA-SOLO)`);
  await encenderAprobadosSinServicios(db);
  return n;
}

servicios.get('/admin/habilitaciones', async (c) => {
  exigir(c, 'admin');
  const servicio = c.req.query('servicio') ?? '';
  const estado = c.req.query('estado') ?? 'pendiente';
  // C-PERMISOS-FINOS: conductores de su alcance, y solo las habilitaciones de sus servicios.
  const alc = alcanceHabilitacionSql(accesoDe(c), 'h');
  const { results } = await base(c)
    .prepare(
      `SELECT h.*, u.nombre AS conductor FROM habilitaciones h JOIN usuarios u ON u.id = h.conductor_id
        WHERE (? = '' OR h.servicio_id = ?) AND h.estado = ?${alc.sql} ORDER BY h.actualizado_en LIMIT 100`,
    )
    .bind(servicio, servicio, estado, ...alc.valores)
    .all();
  return c.json({ habilitaciones: results });
});

/** Lo que le falta a un conductor para que la base deje habilitarlo en un servicio (sin lo exento). */
async function faltantesParaHabilitar(db: Db, conductor: string, servicio: string) {
  const { results } = await db
    .prepare(
      `SELECT sr.requisito FROM servicio_requisitos sr JOIN requisitos_def rd ON rd.requisito = sr.requisito
        WHERE sr.servicio_id = ? AND sr.obligatorio = 1 AND rd.nivel = 'conductor' AND NOT EXISTS (
          SELECT 1 FROM cumplimientos c WHERE c.conductor_id = ? AND c.vehiculo_id = '' AND c.requisito = sr.requisito
            AND c.estado = 'aprobado' AND (c.vence_en IS NULL OR c.vence_en > datetime('now')))`,
    )
    .bind(servicio, conductor)
    .all<{ requisito: string }>();
  // C-PLAZO-PAPELES y C-HABILITAR-IGUAL-LETRERO: lo exento no cuenta, y dentro de su plazo solo lo
  // que su país pide «para empezar» (la misma regla del disparador, de la vista y del letrero).
  return requisitosConGracia(
    results.map((r) => r.requisito),
    await graciaDe(db, conductor),
  );
}

servicios.put('/admin/habilitaciones/:conductor/:servicio', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const { conductor, servicio } = c.req.param();
  const d = await leerCuerpo(
    c,
    z.object({
      estado: z.enum(['pendiente', 'aprobada', 'rechazada', 'suspendida']),
      motivo: z.string().trim().max(200).default(''),
      venceEn: FECHA,
    }),
  );
  const existe = await db
    .prepare(
      "SELECT (SELECT 1 FROM usuarios WHERE id = ? AND rol = 'repartidor') AS persona, (SELECT 1 FROM servicios WHERE id = ?) AS servicio",
    )
    .bind(conductor, servicio)
    .first<{ persona: number | null; servicio: number | null }>();
  if (!existe?.persona || !existe.servicio)
    throw new ErrorDatos('No encontramos esa persona o ese servicio.', undefined, 404);
  const antes = await db
    .prepare('SELECT * FROM habilitaciones WHERE conductor_id = ? AND servicio_id = ?')
    .bind(conductor, servicio)
    .first();
  // C-EDAD-POR-PAIS: la edad de ESTE servicio en su país, con la fecha guardada. Si la cumple, el
  // requisito de edad queda al día (lo pone el sistema) antes de habilitar.
  // C-PLAZO-PAPELES: si el país del conductor declara la edad exenta, no se mira (como los demás).
  if (
    d.estado === 'aprobada' &&
    (await serviciosQuePidenEdad(db)).includes(servicio) &&
    !(await graciaDe(db, conductor)).exentos.has(REQUISITO_EDAD)
  ) {
    const e = (await edadPorServicio(db, conductor, [servicio])).get(servicio);
    if (e?.falta) {
      // Lo demás que le falte sale junto con la edad (la misma lista del disparador).
      const otros = (await faltantesParaHabilitar(db, conductor, servicio)).filter(
        (r) => r !== REQUISITO_EDAD,
      );
      return c.json(
        {
          error:
            e.falta === 'sin_fecha'
              ? 'Falta la fecha de nacimiento de esta persona: escríbela en su ficha o apruébale la identidad.'
              : `Esta persona tiene ${e.edad} años y para este servicio en su país hacen falta ${e.minima}.`,
          requisitosFaltantes: [...otros, REQUISITO_EDAD],
          edad: e,
        },
        409,
      );
    }
    await sincronizarEdad(db, conductor);
  }
  try {
    await conRestricciones(
      db
        .prepare(
          `INSERT INTO habilitaciones (conductor_id, servicio_id, estado, motivo, aprobado_por, aprobado_en, vence_en)
           VALUES (?, ?, ?, ?, ?, CASE WHEN ? = 'aprobada' THEN datetime('now') END, ?)
           ON CONFLICT(conductor_id, servicio_id) DO UPDATE SET estado = excluded.estado, motivo = excluded.motivo,
             aprobado_por = excluded.aprobado_por, aprobado_en = COALESCE(excluded.aprobado_en, habilitaciones.aprobado_en),
             vence_en = excluded.vence_en, actualizado_en = datetime('now')`,
        )
        .bind(conductor, servicio, d.estado, d.motivo, admin.id, d.estado, d.venceEn ?? null)
        .run(),
    );
  } catch (e) {
    if (e instanceof ErrorDatos && e.estado === 409 && d.estado === 'aprobada') {
      return c.json(
        {
          error: e.message,
          requisitosFaltantes: await faltantesParaHabilitar(db, conductor, servicio),
        },
        409,
      );
    }
    throw e;
  }
  const despues = await db
    .prepare('SELECT * FROM habilitaciones WHERE conductor_id = ? AND servicio_id = ?')
    .bind(conductor, servicio)
    .first();
  // C-HABILITAR-IGUAL-LETRERO: si se habilitó dentro de su plazo con papeles pendientes, se dice
  // hasta cuándo tiene y qué le queda por subir (la regla entera, como si el plazo ya hubiera vencido).
  let porPlazo: { venceEn: string | null; pendientes: string[] } | undefined;
  if (d.estado === 'aprobada') {
    const g = await graciaDe(db, conductor);
    if (g.activa) {
      const entero = await estadoDelConductor(db, conductor, false, Number.MAX_SAFE_INTEGER, {
        sinPlazo: true,
      });
      const pendientes = (
        entero.servicios.find((s) => s.servicioId === servicio)?.requisitosFaltantes ?? []
      ).filter((r) => !g.exentos.has(r));
      if (pendientes.length) porPlazo = { venceEn: g.venceEn, pendientes };
    }
  }
  // C-SALDO-CONDUCTOR: al aprobarlo, el regalo de arranque de su ciudad (una vez en la vida).
  if (d.estado === 'aprobada')
    await darRegaloConductorNuevo(db, conductor, c.env).catch((e: unknown) =>
      console.error('saldo: regalo de arranque', e),
    );
  // C-CAMILA-LIDER: el líder de su equipo recibe el contador (una sola vez).
  if (d.estado === 'aprobada') await alActivarseConductor(c.env, db, conductor);
  await auditar(
    db,
    admin.id,
    'habilitacion',
    `habilitacion:${conductor}:${servicio}`,
    antes,
    despues,
  );
  // C-BARRA-ACTIVACION: si esta decisión lo dejó listo para recibir carreras, se le avisa (una vez).
  if (d.estado === 'aprobada') await avisarSiQuedoActivo(c.env, db, conductor);
  return c.json({ habilitacion: despues, ...(porPlazo ? { porPlazo } : {}) });
});

/** Requisitos que revisa una persona del equipo (licencia, edad, capacitación, casco…). */
servicios.put('/admin/cumplimientos/:conductor/:requisito', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const { conductor, requisito } = c.req.param();
  const d = await leerCuerpo(
    c,
    z.object({
      estado: z.enum(['aprobado', 'rechazado', 'revocado']),
      venceEn: FECHA,
      vehiculoId: z.string().max(64).optional(),
    }),
  );
  const def = await db
    .prepare('SELECT nivel, verifica FROM requisitos_def WHERE requisito = ?')
    .bind(requisito)
    .first<{ nivel: string; verifica: string }>();
  if (!def) throw new ErrorDatos('Ese requisito no existe.', undefined, 404);
  // La identidad y los antecedentes los aprueban sus proveedores (KYC y Checkr), no una persona.
  // C-CUENTA-PRUEBA: en una cuenta marcada de prueba el equipo puede aprobar los antecedentes (Checkr
  // no corre sobre cuentas de prueba). La identidad sigue yendo por «Verificaciones».
  const deUnaCuentaPrueba =
    def.verifica === 'antecedentes' && (await esCuentaPrueba(db, conductor));
  if (def.verifica === 'kyc' || (def.verifica === 'antecedentes' && !deUnaCuentaPrueba))
    throw new ErrorDatos(
      'Este requisito lo aprueba la verificación automática, no el panel.',
      undefined,
      409,
    );
  // C-PAPELES-CONDUCTOR: la edad se aprueba solo si la fecha de nacimiento la cumple (piso del país).
  if (def.verifica === 'edad' && d.estado === 'aprobado') {
    const p = await db
      .prepare('SELECT fecha_nacimiento FROM usuarios WHERE id = ?')
      .bind(conductor)
      .first<{ fecha_nacimiento: string | null }>();
    // C-EDAD-POR-PAIS: la menor edad de los servicios de su país que la piden.
    const porServicio = await edadPorServicio(db, conductor, await serviciosQuePidenEdad(db));
    const minima = Math.min(...[...porServicio.values()].map((x) => x.minima), 99);
    const nacio = p?.fecha_nacimiento ? new Date(`${p.fecha_nacimiento}T00:00:00Z`) : null;
    const limite = new Date();
    limite.setUTCFullYear(limite.getUTCFullYear() - minima);
    if (!nacio || Number.isNaN(nacio.getTime()))
      throw new ErrorDatos(
        'Falta la fecha de nacimiento de esta persona para aprobar la edad.',
        'edad',
        422,
      );
    if (nacio > limite)
      throw new ErrorDatos(
        `Esta persona todavía no tiene ${minima} años: no se puede aprobar.`,
        'edad',
        409,
      );
  }
  const vehiculoId = def.nivel === 'vehiculo' ? (d.vehiculoId ?? '') : '';
  if (def.nivel === 'vehiculo') {
    const v = await db
      .prepare('SELECT 1 FROM vehiculos WHERE id = ? AND conductor_id = ?')
      .bind(vehiculoId, conductor)
      .first();
    if (!v) throw new ErrorDatos('Elige el vehículo de esta persona.', 'vehiculoId', 422);
  }
  const antes = await db
    .prepare(
      'SELECT * FROM cumplimientos WHERE conductor_id = ? AND vehiculo_id = ? AND requisito = ?',
    )
    .bind(conductor, vehiculoId, requisito)
    .first();
  await db
    .prepare(
      `INSERT INTO cumplimientos (conductor_id, vehiculo_id, requisito, estado, fuente, vence_en, aprobado_por)
       VALUES (?, ?, ?, ?, 'revision_manual', ?, ?)
       ON CONFLICT(conductor_id, vehiculo_id, requisito) DO UPDATE SET estado = excluded.estado, fuente = excluded.fuente,
         vence_en = excluded.vence_en, aprobado_por = excluded.aprobado_por, actualizado_en = datetime('now')`,
    )
    .bind(conductor, vehiculoId, requisito, d.estado, d.venceEn ?? null, admin.id)
    .run();
  await auditar(
    db,
    admin.id,
    'cumplimiento',
    `cumplimiento:${conductor}:${vehiculoId}:${requisito}`,
    antes,
    d,
  );
  // C-PLAZO-HABILITA-SOLO: si era lo último que le faltaba, queda habilitado (como con sus papeles).
  if (d.estado === 'aprobado') await habilitarConPapelesCompletos(db, conductor);
  return c.json({ requisito, estado: d.estado });
});

servicios.get('/admin/auditoria', async (c) => {
  exigir(c, 'admin');
  const objeto = (c.req.query('objeto') ?? '').slice(0, 120);
  const { results } = await base(c)
    .prepare(
      "SELECT * FROM auditoria_admin WHERE (? = '' OR objeto LIKE ? || '%') ORDER BY id DESC LIMIT 100",
    )
    // C-LIMITES-D1: el comienzo buscado, a la medida de los 50 bytes de D1 (120 letras respondían 500).
    .bind(objeto, textoParaLike(objeto, 'empieza', { escapar: false }))
    .all();
  return c.json({ auditoria: results });
});

// ---------------------------------------------------------------- C-MOTO-POR-PAIS

/** Qué países se pueden abrir para pasajeros y cuáles están abiertos hoy (superadmin). */
servicios.get('/admin/pasajeros-pais', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const lista = await Promise.all(
    [...PAISES_PASAJEROS_ABRIBLES].flatMap(([servicio, paises]) =>
      [...paises].map(async (pais) => ({
        servicio,
        pais,
        apertura: await aperturaPais(db, pais),
      })),
    ),
  );
  return c.json({
    paises: lista.map((x) => ({
      servicio: x.servicio,
      pais: x.pais,
      abierto: x.apertura?.servicios.includes(x.servicio) ?? false,
      solicitudMarca: x.apertura?.solicitudMarca ?? null,
      abiertoEn: x.apertura?.abiertoEn ?? null,
    })),
  });
});

/**
 * Abre o cierra un servicio de pasajeros en un país de producción. Solo el superadmin, con su
 * sesión. Abrir exige que el código lo permita (Moto y Carro en Venezuela; EE. UU. y Colombia no) y
 * UNA confirmación de que lo legal y el seguro de pasajeros de ese país están listos.
 *
 * Cambio del 14 nov 2026 (Richard): ya no se escribe el número de la solicitud de la marca (queda
 * guardada la de Estados Unidos, `SOLICITUD_MARCA_EEUU`) ni se repite la contraseña. Sigue quedando
 * quién abrió o cerró y cuándo, en `config` y en la auditoría.
 */
servicios.put('/admin/pasajeros-pais/:pais/:servicio', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const pais = c.req.param('pais').toUpperCase();
  const servicio = c.req.param('servicio');
  const d = await leerCuerpo(
    c,
    z.object({
      abierto: z.boolean(),
      confirmo: z.boolean().default(false),
      nota: z.string().trim().max(300).default(''),
    }),
  );
  const antes = await aperturaPais(db, pais);
  if (d.abierto) {
    if (!abrible(servicio, pais))
      throw new ErrorDatos('Este servicio no se puede abrir en ese país.', 'pais', 409);
    if (!d.confirmo)
      throw new ErrorDatos(
        'Confirma que lo legal y el seguro de pasajeros de ese país están listos.',
        'confirmo',
        422,
      );
  }
  const servicios_ = new Set(antes?.servicios ?? []);
  if (d.abierto) servicios_.add(servicio);
  else servicios_.delete(servicio);
  const despues = {
    servicios: [...servicios_],
    solicitudMarca: d.abierto ? SOLICITUD_MARCA_EEUU : (antes?.solicitudMarca ?? '----'),
    abiertoPor: admin.id,
    abiertoEn: new Date().toISOString().slice(0, 19).replace('T', ' '),
    nota: d.nota,
  };
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(clavePasajerosPais(pais), JSON.stringify(despues)),
    // Abrir declara el servicio como atendido por este código (los disparadores lo exigen); cerrarlo
    // en el último país lo suspende en todas las ciudades de ese país.
    ...(d.abierto
      ? [
          db
            .prepare(
              'INSERT OR IGNORE INTO servicios_implementados (servicio_id, contrato) VALUES (?, 1)',
            )
            .bind(servicio),
        ]
      : [
          db
            .prepare(
              `UPDATE servicios_zona SET estado = 'suspendido', motivo = 'país cerrado para pasajeros', actualizado_por = ?,
                 actualizado_en = datetime('now')
               WHERE servicio_id = ? AND estado = 'disponible' AND zona_id IN (SELECT id FROM zonas WHERE pais = ?)`,
            )
            .bind(admin.id, servicio, pais),
        ]),
  ]);
  // Si ya no queda ningún país abierto para ese servicio, el servicio en general se suspende (en
  // producción; en el sitio de pruebas manda C-MOTO-SOLO-PRUEBAS).
  if (
    !d.abierto &&
    entornoDe(c.req.url) !== 'pruebas' &&
    !(await aperturasVigentes(db)).some(([s]) => s === servicio)
  )
    await db
      .prepare(
        "UPDATE servicios SET estado = 'suspendido', actualizado_en = datetime('now') WHERE id = ? AND estado = 'disponible'",
      )
      .bind(servicio)
      .run();
  await auditar(db, admin.id, 'pasajeros.pais', `pais:${pais}:${servicio}`, antes, despues);
  return c.json({ pais, servicio, abierto: d.abierto });
});

// ---------------------------------------------------------------- salud (canario)

export const DISPARADORES_SERVICIOS = [
  'servicios_exige_implementado',
  'servicios_exige_implementado_alta',
  'servicios_zona_exige_implementado',
  'servicios_zona_exige_implementado_alta',
  'servicios_zona_piso_pasajeros',
  'habilitaciones_exigen_requisitos',
  'habilitaciones_exigen_requisitos_alta',
  'vehiculos_aprobar_exige_documentos',
  'vehiculos_transicion_valida',
];

/**
 * Pieza «servicios» de /datos/salud: «error» si falta un disparador del catálogo, si un servicio
 * de pasajeros quedó encendido en esta fase, o si algo encendido no está implementado.
 */
export async function saludServicios(
  db: D1Database,
  entorno: Entorno | null = null,
  /** C-LECTURAS-SALUD: los disparadores ya leídos por el canario (una sola lectura de sqlite_master). */
  presentes?: Set<string>,
): Promise<'ok' | 'error'> {
  // En pruebas, el servicio de pasajeros en construcción puede estar encendido. En producción, solo
  // en las ciudades de un país abierto por el superadmin (C-MOTO-POR-PAIS; hoy ninguno).
  const enPrueba = entorno === 'pruebas' ? new Set(SERVICIOS_EN_PRUEBA.keys()) : new Set<string>();
  const abiertos = await aperturasVigentes(db);
  const abiertoEn = (servicio: string, pais: string | null) =>
    enPrueba.has(servicio) ||
    abiertos.some(([s, p]) => s === servicio && (pais === null || p === pais));
  const [f, { results: encendidos }] = await Promise.all([
    db
      .prepare(
        `SELECT
           ${presentes ? '?' : `(SELECT COUNT(*) FROM sqlite_master WHERE type = 'trigger' AND name IN (${DISPARADORES_SERVICIOS.map(() => '?').join(',')}))`} AS disparadores,
           (SELECT COUNT(*) FROM servicios s WHERE s.estado = 'disponible'
              AND NOT EXISTS (SELECT 1 FROM servicios_implementados i WHERE i.servicio_id = s.id)) AS sin_codigo`,
      )
      .bind(
        ...(presentes ? [cuantosHay(presentes, DISPARADORES_SERVICIOS)] : DISPARADORES_SERVICIOS),
      )
      .first<{ disparadores: number; sin_codigo: number }>(),
    db
      .prepare(
        `SELECT s.id AS servicio, NULL AS pais FROM servicios s WHERE s.transporta_personas = 1 AND s.estado = 'disponible'
         UNION ALL
         SELECT z.servicio_id, zz.pais FROM servicios_zona z JOIN servicios s ON s.id = z.servicio_id
           JOIN zonas zz ON zz.id = z.zona_id
          WHERE s.transporta_personas = 1 AND z.estado = 'disponible'`,
      )
      .all<{ servicio: string; pais: string | null }>(),
  ]);
  if (Number(f?.disparadores) !== DISPARADORES_SERVICIOS.length) return 'error';
  if (Number(f?.sin_codigo) > 0) return 'error';
  if (encendidos.some((e) => !abiertoEn(e.servicio, e.pais))) return 'error';
  return 'ok';
}

/** Lo encendido (o en piloto) sin tarifa activa (?1 la lista de servicios en JSON): la salud y su causa. */
export const SQL_ENCENDIDOS_SIN_TARIFA = `SELECT e.zona_id AS zona, e.servicio_id AS servicio FROM (
         SELECT z.servicio_id, z.zona_id FROM servicios_zona z JOIN servicios s ON s.id = z.servicio_id
          WHERE z.estado = 'disponible' AND s.estado = 'disponible'
            AND z.servicio_id IN (SELECT value FROM json_each(?1))
         UNION
         SELECT p.servicio_id, p.zona_id FROM servicios_piloto p
          WHERE p.servicio_id IN (SELECT value FROM json_each(?1))
       ) e
       WHERE NOT EXISTS (SELECT 1 FROM tarifas_viaje t
                          WHERE t.servicio_id = e.servicio_id AND t.zona_id = e.zona_id AND t.activa = 1)`;

/**
 * C-SERVICIO-SIN-TARIFA: pieza «tarifas» de /datos/salud. Un servicio con tarifa por ciudad
 * encendido (o en piloto) en una zona sin tarifa activa: el cliente no lo ve (el catálogo lo oculta)
 * pero alguien lo encendió a medias. En producción, «error» (correo al equipo); en pruebas,
 * «pendiente» (avisa sin frenar la publicación). Una sola lectura.
 */
export async function saludTarifas(
  db: D1Database,
  entorno: Entorno | null = null,
): Promise<'ok' | 'error' | 'pendiente'> {
  const f = await db
    .prepare(`SELECT COUNT(*) AS n FROM (${SQL_ENCENDIDOS_SIN_TARIFA})`)
    .bind(JSON.stringify([...SERVICIOS_CON_TARIFA]))
    .first<{ n: number }>();
  if (!Number(f?.n)) return 'ok';
  return entorno === 'produccion' ? 'error' : 'pendiente';
}

// ---------------------------------------------------------------- C-SERVICIOS-CONECTADOS

/**
 * Los servicios «al momento» (Richard, 16 nov 2026): se conectan varios a la vez mientras espera;
 * al aceptar uno, los demás quedan en pausa solos. Divoox Flex va aparte: es exclusivo.
 */
export const SERVICIOS_AL_MOMENTO = [
  'comida',
  'envios',
  'moto',
  'carro',
  'carga',
  'motocarga',
  'motocarro',
] as const;
const AL_MOMENTO = new Set<string>(SERVICIOS_AL_MOMENTO);
export const esServicioAlMomento = (servicioId: string) => AL_MOMENTO.has(servicioId);
export const UPSERT_PREFERENCIA = `INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES (?, ?, ?)
       ON CONFLICT(conductor_id, servicio_id) DO UPDATE SET activa = excluded.activa, actualizado_en = datetime('now')`;

/**
 * C-CONECTAR-TODO (Richard por Gerencia, 17 dic 2026): Envíos no pide una aprobación aparte de una
 * persona. Un conductor con Moto o Carro aprobado y los papeles de ESE vehículo en regla (la regla
 * entera, sin el plazo de papeles) ya puede hacer Envíos con el mismo vehículo: su habilitación se
 * aprueba sola, igual que el robot de vehículos (`aprobarVehiculoSiCumple`, con el primer admin como
 * actor y el motivo escrito). Lo que el equipo decidió (rechazada, suspendida, vencida, o un rechazo que
 * el conductor volvió a pedir) no se toca; una solicitud pendiente sí se aprueba. Solo Envíos: carga, motocarga y motocarro piden su vehículo propio.
 * Devuelve los servicios que habilitó. Se llama al CONECTARSE: no escribe si no hay nada que habilitar.
 */
export const SERVICIOS_SE_HABILITAN_CON_EL_VEHICULO = ['envios'] as const;
export async function habilitarConElVehiculo(db: Db, conductorId: string): Promise<string[]> {
  const { servicios: lista } = await estadoDelConductor(
    db,
    conductorId,
    false,
    Number.MAX_SAFE_INTEGER,
    { sinPlazo: true },
  );
  const listos = lista.filter(
    (s) =>
      (SERVICIOS_SE_HABILITAN_CON_EL_VEHICULO as readonly string[]).includes(s.servicioId) &&
      (s.habilitacion === 'sin_solicitar' || s.habilitacion === 'pendiente') &&
      s.estadoServicio === 'disponible' &&
      s.vehiculoCompatible &&
      s.requisitosFaltantes.length === 0,
  );
  if (!listos.length) return [];
  return aprobarHabilitacionesSolas(
    db,
    conductorId,
    listos.map((s) => s.servicioId),
    'Aprobada sola: mismo vehículo aprobado y papeles en regla',
  );
}

/**
 * C-CONECTAR-TODO (Richard, 17 dic 2026): «Si yo me conecto para trabajar, que me conecte a todos los
 * servicios que tenga la empresa, de un solo golpe… para desconectarse, uno por uno; para conectarse,
 * un solo golpe». Al CONECTARSE (de desconectado a conectado) el conductor entra a TODOS los servicios
 * para los que está habilitado en su zona: los que el servidor da por activables (`puedeActivar`:
 * servicio abierto en su zona, habilitación aprobada, vehículo compatible, papeles al día, versión de
 * la app). Lo que apagó a mano en la conexión anterior no cuenta: el apagado vale solo para esa
 * conexión. Funciona con cualquier Driver ya instalada: es solo servidor. Nunca crea habilitaciones ni
 * toca el despacho: solo la preferencia, y solo escribe las filas que no estaban encendidas.
 * Comida solo entra donde hay restaurantes (`conRestaurantes`), igual que su tarjeta y su conexión.
 */
export async function encenderTodosAlConectar(
  db: Db,
  conductorId: string,
  versionDriver: number,
  conRestaurantes: boolean,
  /**
   * `true` = acaba de conectarse (venía desconectado): entra a todo. `false` = la app repite «conectar»
   * estando ya conectado: se respeta lo que apagó a mano y solo se enciende todo si no quedó ninguno.
   */
  nueva = true,
): Promise<string[]> {
  const { servicios: lista } = await estadoDelConductor(db, conductorId, false, versionDriver);
  // Comida sin restaurantes en su zona no se dibuja ni se conecta: tampoco cuenta como «encendido».
  const posibles = lista.filter(
    (s) =>
      AL_MOMENTO.has(s.servicioId) &&
      s.puedeActivar &&
      (s.servicioId !== 'comida' || conRestaurantes),
  );
  if (!nueva && posibles.some((s) => s.preferencia)) return [];
  const faltan = posibles.filter((s) => !s.preferencia);
  if (!faltan.length) return [];
  await db.batch(
    faltan.map((s) => db.prepare(UPSERT_PREFERENCIA).bind(conductorId, s.servicioId, 1)),
  );
  return faltan.map((s) => s.servicioId);
}

/**
 * C-PLACA-CRUZADA (5 dic 2026): vuelve a leer la placa de una foto que ya estaba subida (las que
 * entraron antes del cambio). Solo el equipo, y solo en la foto de la placa y en el registro.
 */
servicios.post('/admin/vehiculos/:id/documentos/:doc/leer-placa', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const d = await db
    .prepare(
      `SELECT d.tipo, d.clave, v.conductor_id AS conductorId, v.placa FROM vehiculo_documentos d
         JOIN vehiculos v ON v.id = d.vehiculo_id WHERE d.id = ? AND d.vehiculo_id = ?`,
    )
    .bind(c.req.param('doc'), c.req.param('id'))
    .first<{ tipo: string; clave: string; conductorId: string; placa: string | null }>();
  if (!d) throw new ErrorDatos('Ese documento no existe.', undefined, 404);
  // C-LECTURA-SIN-CASILLA: el equipo tampoco la manda a leer si el conductor eligió revisión solo por una persona.
  // C-IPHONE-ESPERA-EL-SI: ni la del conductor de iPhone que todavía no dio su «sí» en el aviso.
  const permisoPlaca = await estadoPermisoIa(db, d.conductorId);
  if (permisoPlaca !== 'vigente')
    throw new ErrorDatos(
      permisoPlaca === 'espera_si'
        ? 'Este conductor usa iPhone y todavía no contestó el aviso de la app: la placa la revisa una persona.'
        : 'Este conductor eligió revisión solo por una persona: la placa la revisa una persona.',
      undefined,
      409,
    );
  if (d.tipo !== 'foto_placa' && d.tipo !== 'registro')
    throw new ErrorDatos(
      'La placa solo se lee en la foto de la placa o en el registro.',
      undefined,
      422,
    );
  const obj = await c.env.BUCKET?.get(d.clave);
  if (!obj) throw new ErrorDatos('No encontramos el archivo.', undefined, 404);
  const bytes = new Uint8Array(await obj.arrayBuffer());
  // C-LECTOR-PAPELES: el archivo original completo, con la placa escrita para volver a mirar.
  const lectura = await leerPlacaDeVehiculo(
    c.env,
    db,
    d.conductorId,
    { bytes, mime: obj.httpMetadata?.contentType ?? 'image/jpeg' },
    d.placa,
  );
  if (!lectura)
    throw new ErrorDatos(
      'La lectura automática no está disponible en este momento; la revisa una persona.',
      undefined,
      503,
    );
  await db
    .prepare(
      'UPDATE vehiculo_documentos SET placa_leida = ?, placa_clase = ?, placa_confianza = ? WHERE id = ?',
    )
    .bind(lectura.placa, lectura.clase, lectura.confianza, c.req.param('doc'))
    .run();
  return c.json({ datos: lectura });
});
