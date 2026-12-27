import { camisaDelPerfil } from './fotoCamisa';
import {
  QUE_MUESTRA,
  type QueMuestra,
  colorDeVehiculo,
  colorGuardadoConFecha,
  esperadoDeFoto,
  lecturaGuardadaConFecha,
  sinCamisaDe,
} from './verificacionIa';
import { agrupador } from './agrupador';
import { cruceDePlacas, normalizarPlaca } from './placaCruzada';
import {
  type PasoVerificacion,
  claseDePaso,
  faltaParaAprobarSinEnviar,
  fotosParaAprobar,
  papelesDeCarroceria,
} from '@tumbite/compartido';
import { type Activacion, type ClavePaso, type Quien, barraActivacion } from './activacion';
import type { Env } from './env';
import { graciaDe, papelesParaAprobar } from './plazoPapeles';
import { estadoVerificacion, fotosDeOtrosCaminos, otraFotoDe } from './rutas/verificacionConductor';
import { PASOS_DE_PEDIDO, pedidosAbiertos } from './pedidosReemplazo';
import { fotosPedidasDe } from './fotosPedidas';
import type { FotoAuto } from './kycAutoRegla';
import { type SegundaVigente, sqlSegundaVigente } from './verificacionSegundaMirada';
import {
  type LecturaPapel,
  type TitularCoincide,
  fotoAutoDePapel,
  lecturasDePapeles,
} from './lecturaPapeles';

/**
 * C-KYC-SIMPLE (28 nov 2026, Richard con la ficha de un conductor de Venezuela: «para saber qué falta
 * hay que subir y bajar… arriba dice en revisión y abajo la cara sale verde… la licencia y el seguro
 * salen a mano sin botón… el vehículo está en otra sección… no hay ninguna señal de si ya puede
 * trabajar») — todos los países.
 *
 * UNA sola ficha por conductor, armada en el servidor:
 * - `luz`: verde «Puede trabajar» o roja «Le falta: …» con quién lo hace. Sale de `barraActivacion`,
 *   la MISMA pieza que decide si el reparto lo toma (`listo`). Nunca otro cálculo.
 * - `documentos`: la lista en orden (cédula, cara, licencia, seguro, vehículo, sus fotos y su título),
 *   cada uno con su foto, lo que leyó la IA, su estado, de quién depende y la acción que lo decide.
 *   Lo que le toca al equipo SIEMPRE trae su acción (candado C-KYC-SIN-BOTON).
 * - El estado de cada documento y la luz dicen lo mismo: lo que la luz nombra como «le toca al
 *   equipo» es justo lo que abajo está «en revisión» (candado C-KYC-IGUAL-ARRIBA-Y-ABAJO).
 *
 * Solo LEE (mirar no escribe). Lo deja listo para el robot que aprueba solo (0.5): `luz.puede` y
 * `documentos[].ia` son lo que ese robot necesita, sin volver a llamar a la IA.
 */

export type ClaveDoc =
  | 'cedula'
  | 'cara'
  | 'licencia'
  | 'seguro'
  | 'vehiculo'
  | 'foto_frente'
  | 'foto_placa'
  | 'foto_interior'
  // C-CARGA-REFRIGERADA: los dos papeles propios del camión refrigerado.
  | 'foto_equipo_frio'
  | 'permiso_sanitario'
  | 'registro'
  /**
   * C-FICHA-VE-LO-QUE-LA-COLA (17 dic 2026): cualquier otro documento del vehículo que alguien subió y
   * nadie ha revisado (la inspección, la foto del lado, un duplicado, el papel de un segundo vehículo).
   * Su tipo real va en `papel`.
   */
  | 'papel_vehiculo';

/** `revision` = le toca al equipo; `falta` y `pedido` = le toca al conductor. */
export type EstadoDoc = 'aprobado' | 'revision' | 'falta' | 'pedido';

export type AccionDoc =
  /** La identidad (cédula y cara se aprueban juntas: es UNA verificación). */
  | { tipo: 'identidad'; paso: PasoVerificacion }
  /** Un papel del conductor (la licencia). */
  | { tipo: 'papel'; id: string }
  /** Un papel o una foto de su vehículo (el seguro, el frente, la placa, el título). */
  | { tipo: 'vehiculo_doc'; vehiculoId: string; docId: string }
  /** El vehículo entero. */
  /** C-CAMIONES-ROTC: un permiso opcional del camión. El ROTC pide hasta cuándo vale. */
  | {
      tipo: 'permiso_camion';
      vehiculoId: string;
      docId: string;
      vence: string | null;
      pideFecha: boolean;
      /** Una foto de su aviso: se publica o se pide otra (C-CAMIONES-GALERIA). */
      esFoto?: boolean;
    }
  | { tipo: 'vehiculo'; vehiculoId: string }
  /** La foto ya está tomada y todavía no llegó a revisión: el equipo la envía y la aprueba. */
  | { tipo: 'foto'; paso: PasoVerificacion };

export type LecturaDoc = {
  color: string;
  clase: string | null;
  nombre: string | null;
  numero: string | null;
  vence: string | null;
  vencido: boolean;
  confianza: number | null;
  /** C-FOTO-CON-CAMISA: en la cara, si la lectura vio a la persona sin camisa (`si`) o con duda. */
  sinCamisa?: 'si' | 'duda';
  /** C-SEGURO-NO-CERTIFICADO: en la casilla del seguro, la lectura vio el certificado médico vial. */
  certificadoMedico?: boolean;
  /**
   * C-SIN-LECTURA-CON-MOTIVO: en una foto sin lectura, por qué (para decirlo en la ficha en vez de
   * «sin lectura automática»): `aviso_anterior`, `sin_permiso`, `espera_si`, `tope_dia` o `proveedor`.
   */
  motivo?: MotivoFicha;
};

export type MotivoFicha = 'aviso_anterior' | 'sin_permiso' | 'espera_si' | 'tope_dia' | 'proveedor';

/** El motivo guardado de la foto, agrupado en lo que el equipo necesita leer. Pura. */
export function motivoParaFicha(guardado: string | null | undefined): MotivoFicha | null {
  const m = String(guardado ?? '');
  if (m === 'aviso_anterior' || m === 'sin_permiso' || m === 'espera_si' || m === 'tope_dia')
    return m;
  // Lo demás que es un fallo de la lectura (tiempo, red, error del proveedor, respuesta cortada…).
  if (['sin_llave', 'intentos', 'tiempo', 'red', 'cortada', 'json', 'forma'].includes(m))
    return 'proveedor';
  return m.startsWith('proveedor_') ? 'proveedor' : null;
}

export type DocKyc = {
  clave: ClaveDoc;
  /** Solo en la licencia: cuál aprueba (licencia_moto o licencia_conducir). */
  tipoLicencia?: string;
  /** Solo en `papel_vehiculo`: qué papel es y de qué vehículo (para nombrarlo en la tarjeta). */
  papel?: { tipo: string; vehiculo: string; placa: string | null };
  /**
   * C-FECHA-EN-CADA-DOCUMENTO (17 dic 2026, Richard): cuándo se subió (el `creado_en` de su fila) y, si
   * reemplazó a otro, cuándo se subió el anterior. Sin fila (todavía falta) no hay fecha.
   */
  subido?: { en: string; anterior: string | null };
  estado: EstadoDoc;
  quien: 'conductor' | 'equipo' | null;
  /** No se pide en su país o no frena (el reverso opcional de Venezuela). */
  opcional: boolean;
  /** Hoy le impide trabajar. Lo que no frena va dentro de su plazo. */
  frena: boolean;
  fotos: { url: string; paso?: string }[];
  ia: LecturaDoc | null;
  /**
   * C-KYC-AUTO: la lectura guardada de cada foto del asistente de ese documento (cédula, cara,
   * licencia, seguro), para la verificación automática. Solo lo que ya está guardado.
   */
  lecturas?: FotoAuto[];
  /** C-SEGUNDA-MIRADA: solo en la cara, lo que vio la segunda comparación de estas mismas fotos. */
  segunda?: SegundaVigente;
  motivo: string;
  accion: AccionDoc | null;
  /**
   * C-PEDIDO-A-LA-VISTA: el equipo lo pidió de nuevo y el conductor todavía no lo manda. Hasta cuándo
   * tiene y si ya lo frena (con «bloquear» o al vencer el plazo).
   */
  /** `aprobable`: lo de antes seguía aprobado, así que el equipo puede darlo por bueno sin foto nueva. */
  pedido?: { venceEn: string; bloquea: boolean; aprobable: boolean; porRevisar: boolean };
  /**
   * C-PEDIDO-SE-SUBE: la foto que se pidió de nuevo ya llegó y nadie la ha mirado, con lo de antes todavía
   * aprobado. Va aparte: `estado` sigue diciendo lo que vale hoy (lo leen la luz y el robot).
   */
  llego?: { en: string; fotos: { url: string; paso?: string }[]; ia: LecturaDoc | null };
  /**
   * C-PLACA-CRUZADA: en la foto de la placa y en el registro, la matrícula que leyó la IA cruzada con
   * la del otro papel y con la escrita. null = todavía sin leer (el equipo puede pedir la lectura).
   */
  placa?: {
    estado: 'igual' | 'dudosa' | 'distinta' | 'unica';
    placa: string;
    contra: string;
  } | null;
  /**
   * C-LECTURA-PAPELES: en el título del vehículo, el dueño que leyó la IA y si es el mismo conductor.
   * `no` = «dueño distinto»: lo decide el equipo (puede ser un familiar), nunca el robot.
   */
  titular?: { nombre: string; coincide: TitularCoincide } | null;
  /** C-LECTURA-PAPELES: el registro, la placa leída en él contra la escrita y la de la foto de la placa. */
  placaTitulo?: { escrita: boolean; foto: boolean } | null;
  /** El vehículo: placa, marca y lo que le falta para aprobarlo. */
  vehiculo?: {
    id: string;
    tipo: string;
    estado: string;
    placa: string | null;
    marca: string;
    modelo: string;
    falta: string[];
  };
};

export type FichaKyc = {
  /** Su país (dos letras), para nombrar su documento como se llama allá. */
  pais: string;
  luz: {
    puede: boolean;
    recibiendo: boolean;
    servicios: string[];
    /** C-CARA-PARA-TRABAJAR: puede trabajar, pero sin saldo hoy no recibe estos servicios. */
    noRecibe?: string[];
    /** Lo que le falta para trabajar, en orden, con quién lo hace. Vacío si puede. */
    faltan: { reemplazo?: string; clave: ClavePaso; quien: Quien }[];
    enEspera: boolean;
    /**
     * C-KYC-UN-SOLO-LUGAR: puede trabajar DENTRO del plazo de papeles. Lo que le falta y cuándo vence:
     * la lista dice «Faltan papeles · quedan N días» y qué.
     */
    plazo?: {
      venceEn: string | null;
      faltan: { reemplazo?: string; clave: ClavePaso; quien: Quien }[];
    };
    /**
     * C-GERENTE-ZONA: es Gerente de Zona. `faltan` solo trae identidad; con la identidad completa y sin
     * recibir viajes, `puede` es false y `faltan` vacío: el panel dice «Gerente de Zona» en vez de «Le falta».
     */
    gerente?: boolean;
  };
  plazo: { estado: string; venceEn: string | null };
  documentos: DocKyc[];
  /** C-CAMIONES-ROTC: el ROTC y los otros permisos de su camión. No cambian la luz ni los lee el robot. */
  permisosCamion: DocKyc[];
  /**
   * C-DOS-VEHICULOS (1 dic 2026, Richard: «hay que darle protagonismo a los dos tipos de vehículos»).
   * Moto y carro, siempre los dos: el activo con el que puede trabajar va en verde; el otro, en gris
   * con lo que le falta para ese vehículo (como lo ve el conductor en su perfil de Driver).
   */
  vehiculos: VehiculoFicha[];
};

export type FaltaVehiculo =
  'registrar' | 'enviar' | 'revision' | 'rechazado' | 'elegir' | 'licencia' | 'licencia_revision';

export type VehiculoFicha = {
  tipo: 'moto' | 'carro';
  /** `activo`: es su vehículo activo y con él puede trabajar. */
  activo: boolean;
  placa: string | null;
  faltan: FaltaVehiculo[];
};

/** La licencia de cada vehículo: el papel del conductor y el requisito que aprueba. */
const LICENCIA_DE: Record<'moto' | 'carro', { doc: string; requisito: string }> = {
  moto: { doc: 'licencia_moto', requisito: 'licencia_moto' },
  carro: { doc: 'licencia_conducir', requisito: 'licencia' },
};

/** C-DOS-VEHICULOS: el resumen de moto y carro para la cabecera de la ficha. Tres lecturas chicas. */
export async function vehiculosDeFicha(
  db: D1Database,
  id: string,
  puede: boolean,
): Promise<VehiculoFicha[]> {
  const [veh, docs, cumple] = await Promise.all([
    db
      .prepare(
        `SELECT v.id, v.tipo, v.estado, v.placa, (r.vehiculo_activo_id = v.id) AS activo
           FROM vehiculos v LEFT JOIN repartidores r ON r.usuario_id = v.conductor_id
          WHERE v.conductor_id = ? AND v.tipo IN ('moto', 'carro') AND v.estado NOT IN ('retirado')
          ORDER BY v.creado_en DESC`,
      )
      .bind(id)
      .all<{
        id: string;
        tipo: string;
        estado: string;
        placa: string | null;
        activo: number | null;
      }>(),
    db
      .prepare(
        `SELECT tipo, estado FROM conductor_documentos
          WHERE conductor_id = ? AND tipo IN ('licencia_moto', 'licencia_conducir') AND estado != 'reemplazado'
          ORDER BY creado_en DESC`,
      )
      .bind(id)
      .all<{ tipo: string; estado: string }>(),
    db
      .prepare(
        `SELECT requisito FROM cumplimientos WHERE conductor_id = ? AND vehiculo_id = ''
            AND requisito IN ('licencia_moto', 'licencia') AND estado = 'aprobado'
            AND (vence_en IS NULL OR vence_en > datetime('now'))`,
      )
      .bind(id)
      .all<{ requisito: string }>(),
  ]);
  const aprobadas = new Set(cumple.results.map((c) => c.requisito));
  return (['moto', 'carro'] as const).map((tipo) => {
    // El activo si es de este tipo; si no, el más nuevo que no esté rechazado (o el rechazado).
    const deTipo = veh.results.filter((v) => v.tipo === tipo);
    const v =
      deTipo.find((x) => Number(x.activo) === 1) ??
      deTipo.find((x) => x.estado !== 'rechazado') ??
      deTipo.at(0);
    const lic = tipo === 'moto' ? LICENCIA_DE.moto : LICENCIA_DE.carro;
    const doc = docs.results.find((d) => d.tipo === lic.doc);
    const faltan: FaltaVehiculo[] = [];
    if (!v) faltan.push('registrar');
    else if (v.estado === 'registrado') faltan.push('enviar');
    else if (v.estado === 'en_revision') faltan.push('revision');
    else if (v.estado === 'rechazado' || v.estado === 'suspendido' || v.estado === 'vencido')
      faltan.push('rechazado');
    else if (v.estado === 'aprobado' && Number(v.activo) !== 1) faltan.push('elegir');
    if (!aprobadas.has(lic.requisito) && doc?.estado !== 'aprobado')
      faltan.push(doc?.estado === 'pendiente' ? 'licencia_revision' : 'licencia');
    const activo = Boolean(v && Number(v.activo) === 1 && v.estado === 'aprobado' && puede);
    return { tipo, activo, placa: v?.placa ?? null, faltan: activo ? [] : faltan };
  });
}

type Lectura = {
  nombre?: string;
  numero?: string;
  vence?: string;
  vencido?: string;
  /** C-SEGURO-NO-CERTIFICADO: en la casilla del seguro, la lectura vio el certificado médico vial. */
  certificadoMedico?: boolean;
};

function leer(texto: string | undefined): Lectura | null {
  if (!texto) return null;
  try {
    const v = JSON.parse(texto) as unknown;
    return v && typeof v === 'object' ? (v as Lectura) : null;
  } catch {
    return null;
  }
}

/** Los pasos de la barra que frenan cada documento. */
const FRENA: Record<ClaveDoc, readonly ClavePaso[]> = {
  cedula: ['documento', 'identidad'],
  cara: ['cara', 'identidad'],
  licencia: ['papeles', 'requisitos'],
  seguro: ['papeles', 'requisitos'],
  registro: ['papeles', 'requisitos'],
  vehiculo: ['vehiculo', 'vehiculo_aprobado', 'vehiculo_activo'],
  foto_frente: ['vehiculo', 'vehiculo_aprobado'],
  foto_placa: ['vehiculo', 'vehiculo_aprobado'],
  foto_interior: ['vehiculo', 'vehiculo_aprobado'],
  foto_equipo_frio: ['vehiculo', 'vehiculo_aprobado'],
  permiso_sanitario: ['vehiculo', 'vehiculo_aprobado'],
  papel_vehiculo: ['vehiculo', 'vehiculo_aprobado'],
};

/** Lo que le falta para trabajar (la luz): los pasos de la barra que de verdad lo frenan. */
const PASOS_VEHICULO: ReadonlySet<string> = new Set([
  'vehiculo',
  'vehiculo_aprobado',
  'vehiculo_activo',
]);

/**
 * C-LUZ-VEHICULO-CLARA (30 nov 2026): de los tres pasos del vehículo (registrarlo, que lo aprueben,
 * que quede en uso) la luz nombra solo el PRIMERO que falta. Antes salían juntos («enviar su vehículo,
 * enviar su vehículo a revisión +1») aunque los de después llegan solos.
 */
export function faltanDeBarra(b: Activacion): FichaKyc['luz']['faltan'] {
  if (b.listo) return [];
  let vehiculoNombrado = false;
  const pendientes = b.pasos.filter(
    (p) => p.estado !== 'hecho' && !p.opcional && p.clave !== 'conectado',
  );
  return (
    pendientes
      // C-REGALO-AL-APROBAR: mientras le falte otra cosa, el saldo que su regalo va a cubrir no se le
      // pide a él ni a su Gerente («Mi equipo» decía «Recargar saldo» y lo cargaban a mano).
      .filter((p) => !(p.regalo && pendientes.length > 1))
      .filter((p) => {
        if (!PASOS_VEHICULO.has(p.clave)) return true;
        if (vehiculoNombrado) return false;
        vehiculoNombrado = true;
        return true;
      })
      .map((p) => ({
        clave: p.clave,
        quien: p.quien,
        ...(p.reemplazo ? { reemplazo: p.reemplazo } : {}),
      }))
  );
}

/** C-KYC-UN-SOLO-LUGAR: lo que todavía le falta a quien ya trabaja dentro del plazo de papeles. */
export function faltanEnPlazo(b: Activacion): FichaKyc['luz']['faltan'] {
  if (!b.listo) return [];
  let vehiculoNombrado = false;
  return b.pasos
    .filter((p) => p.enPlazo && p.estado !== 'hecho')
    .filter((p) => {
      if (!PASOS_VEHICULO.has(p.clave)) return true;
      if (vehiculoNombrado) return false;
      vehiculoNombrado = true;
      return true;
    })
    .map((p) => ({
      clave: p.clave,
      quien: p.quien,
      ...(p.reemplazo ? { reemplazo: p.reemplazo } : {}),
    }));
}

export function luzDeBarra(b: Activacion, venceEn: string | null = null): FichaKyc['luz'] {
  const enPlazo = faltanEnPlazo(b);
  return {
    puede: b.listo,
    recibiendo: b.recibiendo,
    servicios: b.servicios,
    ...(b.listo && b.noRecibe.length ? { noRecibe: b.noRecibe } : {}),
    // C-AVISO-SIN-SERVICIO: la tarea del equipo no se pierde porque su ciudad aún no abra.
    faltan:
      b.porHabilitar && !b.listo
        ? [...faltanDeBarra(b), { clave: 'servicio', quien: 'equipo' }]
        : faltanDeBarra(b),
    enEspera: Boolean(b.enEspera),
    ...(enPlazo.length ? { plazo: { venceEn, faltan: enPlazo } } : {}),
    ...(b.gerente && !b.vehiculo && !b.listo ? { gerente: true } : {}),
  };
}

const MOTOR = new Set(['moto', 'carro']);

export async function fichaKyc(db: D1Database, id: string, env?: Env): Promise<FichaKyc> {
  const [barra, e, kyc, cara, otras, g, camisa, lps] = await Promise.all([
    barraActivacion(db, id, env),
    estadoVerificacion(db, id),
    db
      .prepare('SELECT estado, motivo, enviado_en AS enviadoEn FROM kyc WHERE usuario_id = ?')
      .bind(id)
      .first<{ estado: string; motivo: string; enviadoEn: string | null }>(),
    db
      .prepare(
        `SELECT vc.resultado, vc.confianza, vc.color, ${sqlSegundaVigente('vc')} AS segunda
           FROM verificacion_caras vc WHERE vc.conductor_id = ?`,
      )
      .bind(id)
      .first<{
        resultado: string;
        confianza: number | null;
        color: string;
        segunda: string | null;
      }>(),
    fotosDeOtrosCaminos(db, id),
    graciaDe(db, id),
    // C-FOTO-CON-CAMISA: lo que vio la lectura en su foto de perfil ya aprobada.
    camisaDelPerfil(db, id),
    // C-LECTURA-PAPELES: lo que la IA leyó de lo subido por «Tus papeles» y del título.
    lecturasDePapeles(db, id),
  ]);
  const vId = barra.vehiculo?.id ?? e.vehiculo?.id ?? null;
  const [veh, docsV, lic] = await Promise.all([
    vId
      ? db
          .prepare(
            'SELECT id, tipo, estado, placa, placa_estado, marca, modelo, carroceria FROM vehiculos WHERE id = ?',
          )
          .bind(vId)
          .first<{
            id: string;
            tipo: string;
            carroceria: string | null;
            estado: string;
            placa: string | null;
            placa_estado: string | null;
            marca: string;
            modelo: string;
          }>()
      : null,
    vId
      ? db
          .prepare(
            `SELECT id, clave, tipo, estado, motivo, placa_leida AS placaLeida, ia_que AS iaQue,
                    ia_confianza AS iaConfianza FROM vehiculo_documentos
              WHERE vehiculo_id = ? AND estado != 'reemplazado' ORDER BY creado_en DESC`,
          )
          .bind(vId)
          .all<{
            id: string;
            tipo: string;
            estado: string;
            motivo: string;
            clave: string;
            placaLeida: string | null;
            iaQue: string | null;
            iaConfianza: number | null;
          }>()
      : null,
    db
      .prepare(
        `SELECT id, clave, estado, motivo FROM conductor_documentos WHERE conductor_id = ? AND tipo = ?
            AND estado != 'reemplazado' ORDER BY creado_en DESC LIMIT 1`,
      )
      .bind(id, e.tipoLicencia)
      .first<{ id: string; clave: string; estado: string; motivo: string }>(),
  ]);
  const docV = new Map<
    string,
    {
      id: string;
      tipo: string;
      estado: string;
      motivo: string;
      clave: string;
      placaLeida?: string | null;
      iaQue?: string | null;
      iaConfianza?: number | null;
    }
  >();
  for (const d of docsV?.results ?? []) if (!docV.has(d.tipo)) docV.set(d.tipo, d);
  // C-PLACA-CRUZADA: la placa de la foto y la del registro, cruzadas también con la escrita.
  const cruces = cruceDePlacas([...docV.values()], veh?.placa ?? null);

  const pendienteEnBarra = (pasos: readonly ClavePaso[]) =>
    !barra.listo &&
    barra.pasos.some((p) => pasos.includes(p.clave) && p.estado !== 'hecho' && !p.opcional);

  /** Las fotos de un paso del asistente (o, si no, la que llegó por otro camino). */
  const fotosDe = (pasos: readonly PasoVerificacion[]) =>
    pasos.flatMap((paso) => {
      const f = e.fotos.get(paso);
      if (f)
        return [
          {
            url: `/datos/admin/verificacion/${encodeURIComponent(id)}/foto/${encodeURIComponent(f.id)}`,
            paso,
          },
        ];
      const o = otraFotoDe(paso, e.tipoLicencia, otras, e.vehiculo?.id ?? null, id).otraFoto;
      return o ? [{ url: o.url, paso }] : [];
    });
  const iaDe = (paso: PasoVerificacion): LecturaDoc | null => {
    const f = e.fotos.get(paso);
    if (!f) return null;
    const cruda = leer(f.ia_json);
    // C-VENCIDO-POR-FECHA: un «vencido» que contradice su propia fecha se corrige al mostrarlo, y el
    // color que solo venía de ese error se vuelve a calcular.
    const l = lecturaGuardadaConFecha(cruda as Record<string, unknown> | null) as typeof cruda;
    const motivo = (f.ia_color || 'sin_ia') === 'sin_ia' ? motivoParaFicha(f.ia_motivo) : null;
    return {
      ...(motivo ? { motivo } : {}),
      color: colorGuardadoConFecha(
        paso,
        f.ia_color || 'sin_ia',
        cruda as Record<string, unknown> | null,
      ),
      clase: f.ia_clase || null,
      nombre: l?.nombre ?? null,
      numero: l?.numero ?? null,
      vence: l?.vence ?? null,
      vencido: l?.vencido === 'si',
      confianza: f.ia_confianza,
      ...(paso === 'cara' && sinCamisaDe(cruda as Record<string, unknown> | null) !== 'no'
        ? { sinCamisa: sinCamisaDe(cruda as Record<string, unknown> | null) as 'si' | 'duda' }
        : paso === 'cara' && camisa
          ? { sinCamisa: camisa.sinCamisa }
          : {}),
      ...(paso === 'seguro' && cruda?.certificadoMedico === true
        ? { certificadoMedico: true }
        : {}),
    };
  };
  const pedidaDe = (pasos: readonly PasoVerificacion[]) =>
    pasos.map((p) => e.fotos.get(p)).find((f) => f?.estado === 'repetir');
  const todosPasos = [...e.pasos, ...e.opcionales];
  /** C-KYC-AUTO: lo que la IA dejó guardado de cada foto de esos pasos (sin volver a llamarla). */
  const lecturasDe = (pasos: readonly PasoVerificacion[]): FotoAuto[] =>
    pasos.flatMap((paso) => {
      const f = e.fotos.get(paso);
      if (!f || f.estado !== 'vigente') return [];
      const cruda = leer(f.ia_json) as Record<string, unknown> | null;
      return [
        {
          paso,
          color: colorGuardadoConFecha(paso, f.ia_color || 'sin_ia', cruda),
          confianza: f.ia_confianza,
          legible: typeof cruda?.legible === 'boolean' ? cruda.legible : null,
          otraClase: Boolean(f.ia_clase) && f.ia_clase !== claseDePaso(paso),
          opcional: e.opcionales.includes(paso),
          certificadoMedico: cruda?.certificadoMedico === true,
          conMarcaCertificado: typeof cruda?.certificadoMedico === 'boolean',
        },
      ];
    });
  const enPais = (...pasos: PasoVerificacion[]) => pasos.filter((p) => todosPasos.includes(p));

  const docs: DocKyc[] = [];
  const poner = (d: Omit<DocKyc, 'frena'>) =>
    docs.push({
      ...d,
      frena: d.estado !== 'aprobado' && !d.opcional && pendienteEnBarra(FRENA[d.clave]),
    });

  // 1 y 2. La cédula y la cara: UNA verificación (la tabla kyc). Su estado es el de la barra.
  const estadoKyc = kyc?.estado ?? 'sin_enviar';
  for (const [clave, pasos] of [
    ['cedula', enPais('doc_frente', 'doc_reverso')],
    ['cara', enPais('cara')],
  ] as const) {
    const fotos = fotosDe(pasos);
    const pedida = pedidaDe(pasos);
    const estado: EstadoDoc =
      estadoKyc === 'aprobado'
        ? 'aprobado'
        : estadoKyc === 'pendiente'
          ? 'revision'
          : estadoKyc === 'rechazado' || pedida
            ? 'pedido'
            : 'falta';
    const principal = pasos[0] ?? (clave === 'cara' ? 'cara' : 'doc_frente');
    poner({
      clave,
      estado,
      quien: estado === 'aprobado' ? null : estado === 'revision' ? 'equipo' : 'conductor',
      opcional: false,
      fotos,
      ia:
        clave === 'cara'
          ? cara
            ? {
                color: cara.color || 'sin_ia',
                clase: cara.resultado || null,
                nombre: null,
                numero: null,
                vence: null,
                vencido: false,
                confianza: cara.confianza,
              }
            : iaDe('cara')
          : iaDe('doc_frente'),
      lecturas: lecturasDe(pasos),
      ...(clave === 'cara' && cara?.segunda
        ? { segunda: JSON.parse(cara.segunda) as SegundaVigente }
        : {}),
      motivo: pedida?.motivo || (estadoKyc === 'rechazado' ? kyc?.motivo || '' : ''),
      accion: estado === 'revision' || fotos.length ? { tipo: 'identidad', paso: principal } : null,
    });
  }

  // 3 y 4. La licencia y el seguro (solo con moto o carro).
  const papel = (p: 'licencia' | 'seguro') => e.papeles.find((x) => x.papel === p);
  const conMotor = e.pasos.includes('licencia_frente');
  if (conMotor) {
    const pasosLic = enPais('licencia_frente', 'licencia_reverso');
    const pl = papel('licencia');
    const fotosLic = lic
      ? [{ url: `/datos/admin/papeles-conductor/${encodeURIComponent(lic.id)}/archivo` }]
      : fotosDe(pasosLic);
    // La foto del asistente se ve aunque la licencia ya haya llegado por «Tus papeles».
    for (const f of fotosDe(pasosLic)) if (!fotosLic.some((x) => x.url === f.url)) fotosLic.push(f);
    // C-LECTURA-PAPELES: sin lectura del asistente, la de lo subido por «Tus papeles».
    const lpLic = lic ? lps.get(lic.id) : undefined;
    const mismaLic = !lic || lic.clave === e.fotos.get('licencia_frente')?.clave;
    const delAsistenteLic = mismaLic ? lecturasDe(pasosLic) : [];
    docs.push({
      ...docDePapel(
        'licencia',
        pl?.estado,
        pl?.motivo ?? '',
        fotosLic,
        (mismaLic ? iaDe('licencia_frente') : null) ?? (lpLic ? lecturaDocDePapel(lpLic) : null),
        {
          fila: lic ? { tipo: 'papel', id: lic.id } : null,
          paso: 'licencia_frente',
          frena: pendienteEnBarra(FRENA.licencia),
        },
      ),
      lecturas: delAsistenteLic.length
        ? delAsistenteLic
        : lpLic
          ? [fotoAutoDePapel(lpLic, 'licencia_frente', claseDePaso('licencia_frente'))]
          : [],
      // C-LICENCIA-CON-SU-NOMBRE (1 dic 2026): la tarjeta dice qué licencia aprueba (la de moto no se
      // llama «licencia de conducir», que es otro papel: el del servicio Carro).
      tipoLicencia: e.tipoLicencia,
    });
    const ps = papel('seguro');
    const seg = docV.get('seguro');
    const lpSeg = seg ? lps.get(seg.id) : undefined;
    const mismaSeg = !seg || seg.clave === e.fotos.get('seguro')?.clave;
    const delAsistenteSeg = mismaSeg ? lecturasDe(enPais('seguro')) : [];
    const fotosSeg = seg
      ? [
          {
            url: `/datos/admin/vehiculos/${encodeURIComponent(vId ?? '')}/documentos/${encodeURIComponent(seg.id)}/archivo`,
          },
        ]
      : fotosDe(enPais('seguro'));
    docs.push({
      ...docDePapel(
        'seguro',
        ps?.estado,
        ps?.motivo ?? seg?.motivo ?? '',
        fotosSeg,
        (mismaSeg ? iaDe('seguro') : null) ?? (lpSeg ? lecturaDocDePapel(lpSeg) : null),
        {
          fila: seg && vId ? { tipo: 'vehiculo_doc', vehiculoId: vId, docId: seg.id } : null,
          paso: 'seguro',
          frena: pendienteEnBarra(FRENA.seguro),
          // Sin vehículo el seguro no tiene dónde quedar: llega con su moto (le toca al conductor).
          sinDonde: !vId,
        },
      ),
      lecturas: delAsistenteSeg.length
        ? delAsistenteSeg
        : lpSeg
          ? [fotoAutoDePapel(lpSeg, 'seguro', claseDePaso('seguro'))]
          : [],
    });
  }

  // 5. El vehículo, dentro de la misma lista. Su estado es el de la barra.
  const docsLista = [...docV.values()];
  const faltaVeh = veh ? faltaParaAprobarSinEnviar(veh, docsLista, papelesParaAprobar(g)) : [];
  const estadoVeh: EstadoDoc = !veh
    ? 'falta'
    : veh.estado === 'aprobado'
      ? 'aprobado'
      : veh.estado === 'en_revision'
        ? 'revision'
        : veh.estado === 'registrado'
          ? !faltaVeh.length
            ? 'revision'
            : 'falta'
          : 'pedido';
  const fotosVeh = veh ? fotosParaAprobar(veh.tipo) : [];
  poner({
    clave: 'vehiculo',
    estado: estadoVeh,
    quien: estadoVeh === 'aprobado' ? null : estadoVeh === 'revision' ? 'equipo' : 'conductor',
    opcional: false,
    fotos: [],
    ia: null,
    motivo: veh && estadoVeh === 'pedido' ? await motivoVehiculo(db, veh.id) : '',
    // Aprobar la moto entera solo cuando ya tiene sus fotos y su placa (el servidor lo vuelve a
    // comprobar al aprobar); pedirla de nuevo siempre que exista.
    accion: veh && veh.estado !== 'aprobado' ? { tipo: 'vehiculo', vehiculoId: veh.id } : null,
    ...(veh
      ? {
          vehiculo: {
            id: veh.id,
            tipo: veh.tipo,
            estado: veh.estado,
            placa: veh.placa,
            marca: veh.marca,
            modelo: veh.modelo,
            falta: faltaVeh,
          },
        }
      : {}),
  });
  // 6. Las fotos del vehículo y su título (registro).
  const conTitulo = veh ? MOTOR.has(veh.tipo) : conMotor;
  // C-CARGA-REFRIGERADA: el camión refrigerado suma la foto del equipo de frío y el permiso sanitario.
  const clavesFoto = [
    ...(veh ? fotosVeh : conMotor ? ['foto_frente', 'foto_placa'] : []),
    ...papelesDeCarroceria(veh?.carroceria),
  ] as ClaveDoc[];
  for (const clave of [...clavesFoto, ...(conTitulo ? (['registro'] as const) : [])]) {
    const d = docV.get(clave);
    const estado: EstadoDoc = !d
      ? 'falta'
      : d.estado === 'aprobado'
        ? 'aprobado'
        : d.estado === 'rechazado'
          ? 'pedido'
          : 'revision';
    poner({
      clave,
      estado,
      quien: estado === 'aprobado' ? null : estado === 'revision' ? 'equipo' : 'conductor',
      // El título va dentro de su plazo: no frena mientras el plazo corra.
      opcional: false,
      fotos:
        d && vId
          ? [
              {
                url: `/datos/admin/vehiculos/${encodeURIComponent(vId)}/documentos/${encodeURIComponent(d.id)}/archivo`,
              },
            ]
          : [],
      // C-FOTO-ES-VEHICULO: lo que la IA vio en el frente, el lado y el interior.
      ia: lecturaDeVehiculo(clave, veh?.tipo ?? '', d, veh?.carroceria),
      // C-PLACA-CRUZADA: lo leído en la foto de la placa y en el registro, ya cruzado.
      placa: (d && cruces.get(d.id)) || null,
      ...(clave === 'registro' ? datosDelTitulo(d ? lps.get(d.id) : undefined, d, docV, veh) : {}),
      motivo: d?.estado === 'rechazado' ? d.motivo : '',
      accion: d && vId ? { tipo: 'vehiculo_doc', vehiculoId: vId, docId: d.id } : null,
    });
  }
  // C-KYC-UN-SOLO-LUGAR: la licencia del OTRO vehículo que subió y nadie revisa (la de carro de quien
  // trabaja en moto, el caso de Kriss y Jeferson). Lo que está «Por revisar» tiene que poder decidirse
  // aquí: antes no tenía tarjeta y la persona se quedaba para siempre en la lista. No frena: es para el
  // otro servicio.
  const { results: otrasLic } = await db
    .prepare(
      `SELECT id, tipo FROM conductor_documentos
        WHERE conductor_id = ? AND estado = 'pendiente'
          AND tipo IN ('licencia_moto', 'licencia_conducir') AND tipo != ?
        ORDER BY creado_en DESC LIMIT 1`,
    )
    // C-LECTURA-PAPELES (16 dic 2026, el caso de Gustavo Torres): sin moto ni carro, la licencia que
    // subió por «Tus papeles» no tenía tarjeta (no es «la otra»: es la de su tipo) y se quedaba en «Por
    // revisar» sin nada que decidir a la vista. Sin vehículo con motor, se muestra cualquier licencia.
    .bind(id, conMotor ? (e.tipoLicencia ?? '') : '')
    .all<{ id: string; tipo: string }>();
  for (const o of otrasLic)
    docs.push({
      clave: 'licencia',
      tipoLicencia: o.tipo,
      estado: 'revision',
      quien: 'equipo',
      opcional: true,
      frena: false,
      fotos: [{ url: `/datos/admin/papeles-conductor/${encodeURIComponent(o.id)}/archivo` }],
      ...lecturaDeOtraLicencia(lps.get(o.id)),
      motivo: '',
      accion: { tipo: 'papel', id: o.id },
    });
  // C-FICHA-VE-LO-QUE-LA-COLA (17 dic 2026, el caso de Modesto Farfán): la cola «Documentos por revisar»
  // cuenta TODO documento de vehículo pendiente, pero la ficha solo dibujaba el seguro, el registro y las
  // fotos del vehículo activo. La inspección del carro, la foto del lado, el segundo documento del mismo
  // tipo o el papel del otro vehículo no tenían tarjeta: Richard aprobaba «todo» y la persona seguía
  // saliendo. Ahora todo pendiente que no tenga ya su tarjeta sale aquí, con sus dos botones.
  const dibujados = new Set(
    docs.flatMap((d) => (d.accion?.tipo === 'vehiculo_doc' ? [d.accion.docId] : [])),
  );
  const { results: sueltos } = await db
    .prepare(
      `SELECT d.id, d.vehiculo_id AS vehiculoId, d.tipo, v.tipo AS vehiculo, v.placa
         FROM vehiculo_documentos d JOIN vehiculos v ON v.id = d.vehiculo_id
        WHERE v.conductor_id = ? AND d.estado = 'pendiente' AND v.estado NOT IN ('retirado', 'suspendido')
        ORDER BY d.creado_en`,
    )
    .bind(id)
    .all<{
      id: string;
      vehiculoId: string;
      tipo: string;
      vehiculo: string;
      placa: string | null;
    }>();
  for (const o of sueltos)
    if (!dibujados.has(o.id))
      docs.push({
        clave: 'papel_vehiculo',
        papel: { tipo: o.tipo, vehiculo: o.vehiculo, placa: o.placa },
        estado: 'revision',
        quien: 'equipo',
        opcional: true,
        frena: false,
        fotos: [
          {
            url: `/datos/admin/vehiculos/${encodeURIComponent(o.vehiculoId)}/documentos/${encodeURIComponent(o.id)}/archivo`,
          },
        ],
        ia: null,
        motivo: '',
        accion: { tipo: 'vehiculo_doc', vehiculoId: o.vehiculoId, docId: o.id },
      });
  const permisos = await permisosDeCamion(db, id);
  await ponerFechas(db, id, docs, kyc?.enviadoEn ?? null);
  // C-PEDIDO-A-LA-VISTA (7 dic 2026, Richard): lo que el equipo pidió de nuevo se ve como «Pedido de
  // nuevo» (le toca al conductor), aunque lo de antes siguiera aprobado. Antes el pedido se guardaba y
  // la tarjeta seguía en verde. Solo frena si el pedido ya bloquea (C-PEDIR-NO-QUITA-VERDE).
  marcarPedidos(docs, await pedidosAbiertos(db, id));
  // C-PEDIDO-SE-SUBE: lo pedido que ya llegó y espera que una persona lo mire (la misma cuenta de la cola).
  const pasosDePedido = new Map(Object.entries(PASOS_DE_PEDIDO));
  for (const x of await fotosPedidasDe(db, id)) {
    const pasos = (pasosDePedido.get(x.clave) ?? []) as PasoVerificacion[];
    const llego = {
      en: x.en,
      fotos: fotosDe(pasos.filter((p) => e.fotos.get(p)?.estado === 'vigente')),
      ia: pasos[0] ? iaDe(pasos[0]) : null,
    };
    const d = docs.find((y) => y.clave === x.clave && !y.opcional);
    // Con algo suyo por revisar, su tarjeta ya trae los botones de siempre.
    if (d) {
      if (d.estado !== 'revision') d.llego = llego;
    }
    // Lo que la cola cuenta siempre tiene su tarjeta (C-FICHA-VE-LO-QUE-LA-COLA).
    else
      docs.push({
        ...{ clave: x.clave as ClaveDoc, estado: 'aprobado', quien: null, opcional: true },
        ...{ frena: false, fotos: [], ia: null, motivo: '', accion: null, llego },
      });
  }
  // El cargo simplifica los requisitos, pero nunca oculta el expediente de quien también conduce.
  const soloGerencia =
    barra.gerente &&
    !veh &&
    !sueltos.length &&
    !permisos.length &&
    !docs.some((d) => d.clave !== 'cedula' && d.clave !== 'cara' && d.fotos.length);
  return {
    pais: e.pais,
    luz: luzDeBarra(barra, g.estado === 'en_plazo' ? (g.venceEn ?? null) : null),
    plazo: { estado: g.estado, venceEn: g.venceEn ?? null },
    vehiculos: soloGerencia ? [] : await vehiculosDeFicha(db, id, barra.listo),
    // C-GERENTE-ZONA: al Gerente de Zona solo se le piden la cédula y la cara.
    permisosCamion: permisos,
    documentos: soloGerencia
      ? docs.filter((d) => d.clave === 'cedula' || d.clave === 'cara')
      : docs,
  };
}

/**
 * C-CAMIONES-ROTC (26 dic 2026) — Venezuela. El ROTC y los otros permisos de sus camiones, cada uno con su
 * tarjeta: los que esperan (la cola los cuenta) y los aprobados. Son opcionales y no cambian la luz. Las
 * fotos de su aviso, solo mientras esperan: las aprobadas se ven en la galería de la ficha del vehículo.
 */
async function permisosDeCamion(db: D1Database, id: string): Promise<DocKyc[]> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.vehiculo_id AS vehiculoId, p.tipo, p.estado, p.vence_en AS vence, p.creado_en AS en, v.placa
         FROM camiones_permisos p JOIN vehiculos v ON v.id = p.vehiculo_id
        WHERE p.conductor_id = ? AND p.estado != 'rechazado' AND NOT (p.tipo = 'foto' AND p.estado = 'aprobado') AND v.estado NOT IN ('retirado', 'suspendido')
        ORDER BY p.creado_en, p.rowid LIMIT 120`,
    )
    .bind(id)
    .all<{
      id: string;
      vehiculoId: string;
      tipo: string;
      estado: string;
      vence: string | null;
      en: string;
      placa: string | null;
    }>();
  return results.map((p) => ({
    clave: 'papel_vehiculo' as const,
    papel: {
      tipo: p.tipo === 'rotc' ? 'rotc' : p.tipo === 'foto' ? 'foto_aviso' : 'permiso_camion',
      vehiculo: 'camion',
      placa: p.placa,
    },
    subido: { en: p.en, anterior: null },
    estado: p.estado === 'aprobado' ? ('aprobado' as const) : ('revision' as const),
    quien: p.estado === 'aprobado' ? null : ('equipo' as const),
    opcional: true,
    frena: false,
    fotos: [
      {
        url: `/datos/admin/vehiculos/${encodeURIComponent(p.vehiculoId)}/permisos-camion/${encodeURIComponent(p.id)}/archivo`,
      },
    ],
    ia: null,
    motivo: '',
    accion: {
      tipo: 'permiso_camion' as const,
      vehiculoId: p.vehiculoId,
      docId: p.id,
      vence: p.vence,
      pideFecha: p.tipo === 'rotc',
      ...(p.tipo === 'foto' ? { esFoto: true } : {}),
    },
  }));
}

/**
 * C-FECHA-EN-CADA-DOCUMENTO: a cada tarjeta que tiene su fila le pone cuándo se subió y, si reemplazó a
 * otro del mismo tipo, cuándo se subió el anterior. La cédula y la cara llevan la fecha en que se envió
 * la verificación. Lee solo (tres consultas por persona).
 */
async function ponerFechas(
  db: D1Database,
  id: string,
  docs: DocKyc[],
  enviadoKyc: string | null,
): Promise<void> {
  const [veh, per] = await Promise.all([
    db
      .prepare(
        `SELECT d.id, d.vehiculo_id AS dueno, d.tipo, d.estado, d.creado_en AS en
           FROM vehiculo_documentos d JOIN vehiculos v ON v.id = d.vehiculo_id
          WHERE v.conductor_id = ?`,
      )
      .bind(id)
      .all<{ id: string; dueno: string; tipo: string; estado: string; en: string }>(),
    db
      .prepare(
        'SELECT id, conductor_id AS dueno, tipo, estado, creado_en AS en FROM conductor_documentos WHERE conductor_id = ?',
      )
      .bind(id)
      .all<{ id: string; dueno: string; tipo: string; estado: string; en: string }>(),
  ]);
  type Fila = { id: string; dueno: string; tipo: string; estado: string; en: string };
  const de = (filas: Fila[], docId: string): DocKyc['subido'] | undefined => {
    const f = filas.find((x) => x.id === docId);
    if (!f) return undefined;
    const antes = filas
      .filter(
        (x) =>
          x.dueno === f.dueno && x.tipo === f.tipo && x.estado === 'reemplazado' && x.en < f.en,
      )
      .map((x) => x.en)
      .sort()
      .pop();
    return { en: f.en, anterior: antes ?? null };
  };
  for (const d of docs) {
    const a = d.accion;
    const subido =
      a?.tipo === 'vehiculo_doc'
        ? de(veh.results, a.docId)
        : a?.tipo === 'papel'
          ? de(per.results, a.id)
          : (d.clave === 'cedula' || d.clave === 'cara') && enviadoKyc && d.fotos.length
            ? { en: enviadoKyc, anterior: null }
            : undefined;
    if (subido) d.subido = subido;
  }
}

/** C-LECTURA-PAPELES: la lectura de un papel de «Tus papeles» como la ve el equipo. Pura. */
export function lecturaDocDePapel(
  l: LecturaPapel,
  hoy = new Date().toISOString().slice(0, 10),
): LecturaDoc {
  return {
    color: l.color,
    clase: l.clase || null,
    nombre: l.nombre,
    numero: l.numero,
    vence: l.vence,
    vencido: Boolean(l.vence && l.vence <= hoy),
    confianza: l.confianza,
    ...(l.tipo === 'seguro' && l.certificadoMedico ? { certificadoMedico: true } : {}),
  };
}

/** C-LECTURA-PAPELES: la licencia del otro vehículo, con su lectura si ya la tiene. */
function lecturaDeOtraLicencia(l: LecturaPapel | undefined): Pick<DocKyc, 'ia' | 'lecturas'> {
  if (!l) return { ia: null };
  return {
    ia: lecturaDocDePapel(l),
    lecturas: [fotoAutoDePapel(l, 'licencia_frente', claseDePaso('licencia_frente'))],
  };
}

/**
 * C-LECTURA-PAPELES: el título del vehículo con su lectura: el dueño (y si es el conductor) y si la
 * placa leída en él es igual a la escrita y a la de la foto de la placa. Pura.
 */
export function datosDelTitulo(
  l: LecturaPapel | undefined,
  d: { id: string; placaLeida?: string | null } | undefined,
  docV: ReadonlyMap<string, { placaLeida?: string | null }>,
  veh: { placa: string | null } | null,
): Partial<Pick<DocKyc, 'titular' | 'placaTitulo' | 'lecturas' | 'ia'>> {
  if (!l || !d) return {};
  const enTitulo = normalizarPlaca(d.placaLeida);
  const escrita = normalizarPlaca(veh?.placa);
  const foto = normalizarPlaca(docV.get('foto_placa')?.placaLeida);
  return {
    titular: { nombre: l.titular, coincide: l.coincide },
    placaTitulo: {
      escrita: Boolean(enTitulo && escrita && enTitulo === escrita),
      foto: Boolean(enTitulo && foto && enTitulo === foto),
    },
    ia: lecturaDocDePapel(l),
    lecturas: [fotoAutoDePapel(l, 'registro', 'registro')],
  };
}

/** C-PEDIDO-A-LA-VISTA: cada documento con un pedido abierto pasa a «pedido» con su motivo y plazo. */
export function marcarPedidos(
  docs: DocKyc[],
  pedidos: readonly {
    clave: string;
    motivo: string;
    venceEn: string;
    bloquea: boolean;
    fondo?: string;
  }[],
) {
  for (const p of pedidos)
    for (const d of docs) {
      if (d.clave !== p.clave || d.opcional) continue;
      // C-PEDIDO-LO-RESUELVE-EL-EQUIPO: solo se puede «Aprobar esta foto» si lo de antes seguía aprobado.
      // Sale de lo de fondo (no de la tarjeta, que ya puede venir «pedido» por la foto a repetir).
      const aprobable = p.fondo === 'aprobado';
      // Lo que está esperando al equipo conserva su «Aprobar» de siempre: aprobarlo cierra el pedido.
      const porRevisar = p.fondo === 'revision';
      d.estado = 'pedido';
      d.quien = 'conductor';
      d.motivo = p.motivo;
      d.frena = p.bloquea;
      d.pedido = { venceEn: p.venceEn, bloquea: p.bloquea, aprobable, porRevisar };
    }
}

async function motivoVehiculo(db: D1Database, id: string) {
  const f = await db
    .prepare('SELECT motivo FROM vehiculos WHERE id = ?')
    .bind(id)
    .first<{ motivo: string | null }>();
  return f?.motivo ?? '';
}

/** La licencia o el seguro, con el estado de su papel (el mismo que lee la barra). */
function docDePapel(
  clave: 'licencia' | 'seguro',
  estadoPapel: string | undefined,
  motivo: string,
  fotos: DocKyc['fotos'],
  ia: LecturaDoc | null,
  o: { fila: AccionDoc | null; paso: PasoVerificacion; frena: boolean; sinDonde?: boolean },
): DocKyc {
  const estado: EstadoDoc =
    estadoPapel === 'aprobado'
      ? 'aprobado'
      : estadoPapel === 'en_revision'
        ? 'revision'
        : estadoPapel === 'por_enviar'
          ? o.sinDonde
            ? 'falta'
            : 'revision'
          : estadoPapel === 'repetir'
            ? 'pedido'
            : 'falta';
  // C-KYC-SIN-BOTON: en revisión siempre hay con qué decidir. Si la foto se tomó y todavía no llegó a
  // revisión, el equipo la envía y la aprueba en el mismo toque.
  const accion: AccionDoc | null =
    o.fila ??
    (estado === 'revision' || (fotos.length && !o.sinDonde)
      ? { tipo: 'foto', paso: o.paso }
      : null);
  return {
    clave,
    estado,
    quien: estado === 'aprobado' ? null : estado === 'revision' ? 'equipo' : 'conductor',
    opcional: false,
    frena: estado !== 'aprobado' && o.frena,
    fotos,
    ia,
    motivo: estado === 'pedido' ? motivo : '',
    accion,
  };
}

/** La luz de varios (las listas de Verificaciones y Repartidores): la MISMA barra de cada uno. */
export async function lucesDeVarios(
  db: D1Database,
  ids: readonly string[],
  env?: Env,
): Promise<Record<string, FichaKyc['luz']>> {
  const lista = [...new Set(ids)].slice(0, 50);
  const r = new Map<string, FichaKyc['luz']>();
  // C-KYC-UN-SOLO-LUGAR: cuándo vence el plazo de papeles de cada uno (una lectura para la página).
  const vence = new Map<string, string>();
  if (lista.length) {
    const { results } = await db
      .prepare(
        `SELECT conductor_id AS id, vence_en FROM plazo_papeles
          WHERE estado = 'en_plazo' AND conductor_id IN (SELECT value FROM json_each(?))`,
      )
      .bind(JSON.stringify(lista))
      .all<{ id: string; vence_en: string | null }>();
    for (const x of results) if (x.vence_en) vence.set(x.id, x.vence_en);
  }
  // C-EQUIPO-SIN-N-MAS-1: todas a la vez sobre una base que junta cada paso de las barras en una tanda
  // (antes, de a diez, con unas trece lecturas sueltas por persona).
  const juntas = agrupador(db);
  const barras = await Promise.all(lista.map((id) => barraActivacion(juntas, id, env)));
  lista.forEach((id, j) => r.set(id, luzDeBarra(barras.at(j)!, vence.get(id) ?? null)));
  return Object.fromEntries(r);
}

/**
 * C-FOTO-ES-VEHICULO (7 dic 2026): lo que la IA vio en una foto del vehículo, como lectura de la ficha.
 * `clase` es «veh_<lo que vio>» para que el panel diga «Ve una moto» o «Ve una captura o una pantalla».
 * null = esa foto no se miró (foto vieja, PDF, sin permiso de la IA o un papel).
 */
export function lecturaDeVehiculo(
  clave: string,
  tipoVehiculo: string,
  d: { iaQue?: string | null; iaConfianza?: number | null } | undefined,
  /** C-MOTOCARGA: con la carrocería, una motocarga vista como moto o como carro sale en verde. */
  carroceria?: string | null,
): LecturaDoc | null {
  const esperado = esperadoDeFoto(clave, tipoVehiculo, carroceria);
  const que = (QUE_MUESTRA as readonly string[]).includes(d?.iaQue ?? '')
    ? (d?.iaQue as QueMuestra)
    : null;
  if (!esperado || !que) return null;
  const confianza = Number(d?.iaConfianza ?? 0);
  return {
    color: colorDeVehiculo(esperado, { que, confianza }),
    clase: `veh_${que}`,
    nombre: null,
    numero: null,
    vence: null,
    vencido: false,
    confianza,
  };
}
