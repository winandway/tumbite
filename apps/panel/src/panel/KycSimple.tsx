import { useCallback, useEffect, useState } from 'react';
import { Bike, Car, Check, X } from 'lucide-react';
import {
  MOTIVOS_FOTO_CAMION,
  type BonoBienvenida,
  ErrorApi,
  type Idioma,
  enIdioma,
} from '@tumbite/compartido';
import { pedir } from './api';
import { BonoBienvenidaLinea } from './BonoBienvenida';
import { type TimbreConductor, TimbreBienvenidaLinea } from './TimbreBienvenida';
import { Insignia } from './diseno/Insignia';
import { palabra } from './diseno/palabras';
import { fechaSuper } from './horario';
import { FotoGrande, type ResumenCara, T_VERIFICACIONES, deTabla } from './KycPiezas';
import { avisarDecision } from './sonarEvento';
import { rutaAdmin, useModoKycZona } from './puenteAdmin';
import { FotoMiniDoc } from './FotoMiniDoc';
import './kycSimple.css';

/**
 * C-KYC-SIMPLE (28 nov 2026, Richard: «para saber qué falta hay que subir y bajar… la licencia y el
 * seguro salen a mano sin botón… no hay ninguna señal de si ya puede trabajar») — todos los países.
 *
 * Una sola pantalla por conductor:
 * 1. Arriba, UNA luz: verde «Puede trabajar» o roja con X «Le falta: …», con quién lo hace.
 * 2. Debajo, UNA lista de documentos en orden (cédula, cara, licencia, seguro, vehículo, sus fotos y su
 *    título), cada uno con su foto grande, lo que leyó la IA, su estado y «Aprobar» / «Pedir de nuevo».
 * Todo sale del servidor (`/datos/admin/conductores/:id/kyc`), del MISMO cálculo que decide si el
 * reparto lo toma: la pantalla no decide nada por su cuenta.
 */

export type ClavePasoLuz =
  | 'telefono'
  | 'cara'
  | 'documento'
  | 'identidad'
  | 'vehiculo'
  | 'vehiculo_aprobado'
  | 'vehiculo_activo'
  | 'servicio'
  | 'zona'
  | 'saldo'
  | 'papeles'
  | 'papeles_pais'
  | 'requisitos'
  | 'conectado'
  | 'pago_movil';

export type Luz = {
  puede: boolean;
  recibiendo: boolean;
  servicios: string[];
  /** C-CARA-PARA-TRABAJAR: puede trabajar, pero sin saldo hoy no recibe estos servicios. */
  noRecibe?: string[];
  faltan: { reemplazo?: string; clave: ClavePasoLuz; quien: 'conductor' | 'equipo' | 'sistema' }[];
  enEspera: boolean;
  /**
   * C-KYC-UN-SOLO-LUGAR: puede trabajar DENTRO del plazo de papeles; lo que todavía le falta y cuándo
   * vence («Faltan papeles · quedan N días»).
   */
  plazo?: { venceEn: string | null; faltan: Luz['faltan'] };
  /** C-GERENTE-ZONA: cargo activo; solo se le pide identidad y no recibe viajes por el cargo. */
  gerente?: boolean;
};

/** Días que le quedan al plazo (redondeado hacia arriba; nunca negativo). */
export function diasQuedan(venceEn: string | null | undefined, ahora = Date.now()): number | null {
  if (!venceEn) return null;
  const t = Date.parse(/T/.test(venceEn) ? venceEn : `${venceEn.replace(' ', 'T')}Z`);
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.ceil((t - ahora) / 86_400_000));
}

export type ClaveDoc =
  | 'cedula'
  | 'cara'
  | 'licencia'
  | 'seguro'
  | 'vehiculo'
  | 'foto_frente'
  | 'foto_placa'
  | 'foto_interior'
  | 'foto_equipo_frio'
  | 'permiso_sanitario'
  | 'registro'
  | 'papel_vehiculo';

export type AccionDoc =
  | { tipo: 'identidad'; paso: string }
  | { tipo: 'papel'; id: string }
  | { tipo: 'vehiculo_doc'; vehiculoId: string; docId: string }
  /** C-CAMIONES-ROTC: un permiso opcional del camión; el ROTC pide hasta cuándo vale. */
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
  | { tipo: 'foto'; paso: string };

export type DocKyc = {
  clave: ClaveDoc;
  /** C-LICENCIA-CON-SU-NOMBRE: cuál licencia aprueba esta tarjeta. */
  tipoLicencia?: string;
  /** C-FICHA-VE-LO-QUE-LA-COLA: solo en `papel_vehiculo`, qué papel es y de qué vehículo. */
  papel?: { tipo: string; vehiculo: string; placa: string | null };
  /** C-FECHA-EN-CADA-DOCUMENTO: cuándo se subió y, si reemplazó a otro, cuándo se subió el anterior. */
  subido?: { en: string; anterior: string | null };
  estado: 'aprobado' | 'revision' | 'falta' | 'pedido';
  quien: 'conductor' | 'equipo' | null;
  opcional: boolean;
  frena: boolean;
  fotos: { url: string; paso?: string }[];
  ia: {
    color: string;
    clase: string | null;
    nombre: string | null;
    numero: string | null;
    vence: string | null;
    vencido: boolean;
    /** C-SIN-LECTURA-CON-MOTIVO: por qué no tuvo lectura automática. */
    motivo?: string;
    confianza: number | null;
    /** C-FOTO-CON-CAMISA: la lectura vio a la persona sin camisa o tiene la duda. */
    sinCamisa?: 'si' | 'duda';
    /** C-SEGURO-NO-CERTIFICADO: en la casilla del seguro subió su certificado médico vial. */
    certificadoMedico?: boolean;
  } | null;
  /** C-SEGUNDA-MIRADA: solo en la cara, lo que vio la segunda comparación de estas mismas fotos. */
  segunda?: { resultado: string; confianza: number | null; color: string };
  motivo: string;
  accion: AccionDoc | null;
  /** C-PEDIDO-A-LA-VISTA: pedido de nuevo y todavía sin mandar; hasta cuándo y si ya lo frena. */
  pedido?: { venceEn: string; bloquea: boolean; aprobable?: boolean; porRevisar?: boolean };
  /** C-PEDIDO-SE-SUBE: lo pedido ya llegó y falta mirarlo; lo de antes sigue aprobado (`estado`). */
  llego?: { en: string; fotos: { url: string; paso?: string }[]; ia: DocKyc['ia'] };
  /** C-PLACA-CRUZADA: la placa leída en la foto de la placa o en el registro, ya cruzada. */
  placa?: {
    estado: 'igual' | 'dudosa' | 'distinta' | 'unica';
    placa: string;
    contra: string;
  } | null;
  /** C-LECTURA-PAPELES: en el título, el dueño leído y si es el mismo conductor. */
  titular?: { nombre: string; coincide: 'si' | 'no' | 'sin_titular' } | null;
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
  pais?: string;
  luz: Luz;
  /** C-BONO-VISIBLE: el bono de bienvenida de su ciudad. */
  bono?: BonoBienvenida | null;
  /** C-TIMBRE-BIENVENIDA: si el timbre de su teléfono ya se probó. */
  timbre?: TimbreConductor | null;
  plazo: { estado: string; venceEn: string | null };
  documentos: DocKyc[];
  /** C-CAMIONES-ROTC: el ROTC y los otros permisos de su camión. No cambian la luz. */
  permisosCamion?: DocKyc[];
  /** C-DOS-VEHICULOS: moto y carro, con el activo en verde y lo que le falta al otro. */
  vehiculos?: VehiculoFicha[];
};

export type FaltaVehiculo =
  'registrar' | 'enviar' | 'revision' | 'rechazado' | 'elegir' | 'licencia' | 'licencia_revision';
export type VehiculoFicha = {
  tipo: 'moto' | 'carro';
  activo: boolean;
  placa: string | null;
  faltan: FaltaVehiculo[];
};

/**
 * C-DOS-VEHICULOS (1 dic 2026, Richard: «hay que darle protagonismo a los dos tipos de vehículos»).
 * Junto a «Puede trabajar», un ícono de moto y uno de carro: el activo en verde; el otro en gris, y al
 * tocarlo dice qué le falta para ese vehículo.
 */
const T_VEH = {
  es: {
    moto: 'Moto',
    carro: 'Carro',
    activo: 'activo',
    sinActivar: 'sin activar',
    titulo: 'Vehículos',
    faltaTitulo: (v: string) => `Para trabajar en ${v} le falta:`,
    deVehiculo: { moto: 'la moto', carro: 'el carro' } as Record<string, string>,
    falta: {
      registrar: (v: string) => `registrar ${v} en Driver`,
      enviar: (v: string) => `enviar ${v} a revisión`,
      revision: (v: string) => `que el equipo revise ${v}`,
      rechazado: (v: string) => `volver a enviar ${v} (se rechazó o venció)`,
      elegir: (v: string) => `elegir ${v} como vehículo activo en Driver`,
      licencia: (v: string) =>
        v === 'el carro' ? 'subir su licencia de conducir' : 'subir su licencia de moto',
      licencia_revision: (v: string) =>
        v === 'el carro'
          ? 'que el equipo revise su licencia de conducir'
          : 'que el equipo revise su licencia de moto',
    } as Record<FaltaVehiculo, (v: string) => string>,
    nadaMas: 'Es su vehículo activo: lo que le falta para trabajar está arriba.',
  },
  en: {
    moto: 'Motorcycle',
    carro: 'Car',
    activo: 'active',
    sinActivar: 'not active',
    titulo: 'Vehicles',
    faltaTitulo: (v: string) => `To work with ${v}, they still need to:`,
    deVehiculo: { moto: 'the motorcycle', carro: 'the car' } as Record<string, string>,
    falta: {
      registrar: (v: string) => `add ${v} in Driver`,
      enviar: (v: string) => `send ${v} for review`,
      revision: (v: string) => `get ${v} reviewed by the team`,
      rechazado: (v: string) => `send ${v} again (it was rejected or expired)`,
      elegir: (v: string) => `choose ${v} as their active vehicle in Driver`,
      licencia: (v: string) =>
        v === 'the car' ? 'upload their driver’s license' : 'upload their motorcycle license',
      licencia_revision: (v: string) =>
        v === 'the car'
          ? 'get their driver’s license reviewed by the team'
          : 'get their motorcycle license reviewed by the team',
    } as Record<FaltaVehiculo, (v: string) => string>,
    nadaMas: 'It’s their active vehicle: what they still need to work is shown above.',
  },
};

export function VehiculosFicha({
  vehiculos,
  idioma,
}: {
  vehiculos: VehiculoFicha[] | undefined;
  idioma: Idioma;
}) {
  const t = enIdioma(T_VEH, idioma);
  const [abierto, setAbierto] = useState<'moto' | 'carro' | null>(null);
  if (!vehiculos?.length) return null;
  const elegido = vehiculos.find((v) => v.tipo === abierto && !v.activo) ?? null;
  const de = (tipo: string) => new Map(Object.entries(t.deVehiculo)).get(tipo) ?? tipo;
  return (
    <div className="kyc-vehiculos" data-testid="kyc-vehiculos">
      <div className="kyc-vehiculos-fila" role="group" aria-label={t.titulo}>
        {vehiculos.map((v) => {
          const nombre = v.tipo === 'moto' ? t.moto : t.carro;
          const Icono = v.tipo === 'moto' ? Bike : Car;
          return (
            <button
              key={v.tipo}
              type="button"
              className={`kyc-vehiculo ${v.activo ? 'kyc-vehiculo-activo' : 'kyc-vehiculo-gris'}`}
              data-testid={`vehiculo-${v.tipo}`}
              data-activo={v.activo ? 'si' : 'no'}
              aria-expanded={v.activo ? undefined : abierto === v.tipo}
              aria-label={`${nombre}: ${v.activo ? t.activo : t.sinActivar}`}
              onClick={() => setAbierto((a) => (a === v.tipo || v.activo ? null : v.tipo))}
            >
              <Icono size={18} aria-hidden="true" />
              <span>{nombre}</span>
              {v.placa ? <span className="kyc-vehiculo-placa">{v.placa}</span> : null}
            </button>
          );
        })}
      </div>
      {elegido ? (
        <div className="kyc-vehiculo-falta" data-testid={`falta-${elegido.tipo}`} role="status">
          {elegido.faltan.length ? (
            <>
              <strong>{t.faltaTitulo(de(elegido.tipo))}</strong>
              <ul>
                {elegido.faltan.map((f) => (
                  <li key={f}>
                    {new Map(Object.entries(t.falta)).get(f)?.(de(elegido.tipo)) ?? f}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <span>{t.nadaMas}</span>
          )}
        </div>
      ) : null}
    </div>
  );
}

export const T_KYC = {
  es: {
    puede: 'Puede trabajar',
    faltanPapeles: (dias: number | null) =>
      dias === null
        ? 'Faltan papeles'
        : dias === 1
          ? 'Faltan papeles · queda 1 día'
          : `Faltan papeles · quedan ${dias} días`,
    gerente: 'Gerente de Zona · identidad verificada',
    gerenteNota: 'No trabaja de conductor: solo se le pide su identidad.',
    recibiendo: 'Puede trabajar · conectado ahora',
    noPuede: 'Todavía no puede trabajar',
    leFalta: 'Le falta',
    conServicios: (s: string) => `Hoy recibe: ${s}`,
    sinSaldoNoRecibe: (s: string) => `Sin saldo no recibe: ${s}. Le falta recargar saldo.`,
    enEspera: 'Su ciudad todavía no abre: recibirá viajes en cuanto abra.',
    quien: { conductor: 'el conductor', equipo: 'el equipo', sistema: 'se hace solo' } as Record<
      string,
      string
    >,
    leToca: { conductor: 'Le toca al conductor', equipo: 'Le toca al equipo' } as Record<
      string,
      string
    >,
    falta: {
      telefono: 'confirmar su celular',
      cara: 'tomarse la foto de la cara',
      documento: 'subir su documento de identidad',
      identidad: 'aprobar su identidad',
      vehiculo: 'registrar su vehículo',
      foto_vehiculo: 'subir la foto de su vehículo',
      vehiculo_aprobado: 'aprobar su vehículo',
      vehiculo_activo: 'elegir su vehículo en la app',
      servicio: 'habilitarlo para su servicio',
      zona: 'abrir el servicio en su ciudad',
      saldo: 'recargar saldo',
      papeles: 'enviar sus papeles',
      papeles_pais: 'subir los papeles de su país',
      requisitos: 'aprobar un requisito de su servicio',
      conectado: 'conectarse en la app',
      pago_movil: 'agregar su pago móvil',
    } as Record<string, string>,
    faltaConductor: {
      identidad: 'enviar su identidad',
      vehiculo_aprobado: 'terminar su vehículo (fotos del frente y la placa)',
    } as Record<string, string>,
    titulo: {
      cedula: 'Documento de identidad',
      cedulaVe: 'Cédula',
      cara: 'Foto de la cara',
      licencia: 'Licencia de conducir',
      licenciaMoto: 'Licencia de moto',
      licenciaCarro: 'Licencia de conducir (carro)',
      foto_frente_moto: 'Foto de la moto',
      foto_frente_carro: 'Foto del carro',
      foto_placa_moto: 'Placa de la moto',
      foto_placa_carro: 'Placa del carro',
      seguro: 'Seguro',
      vehiculo: 'Vehículo',
      foto_vehiculo: 'Foto del vehículo',
      moto: 'Moto',
      carro: 'Carro',
      foto_frente: 'Foto del frente',
      foto_placa: 'Foto de la placa',
      foto_interior: 'Foto del interior',
      // C-CARGA-REFRIGERADA
      foto_equipo_frio: 'Foto del equipo de frío',
      permiso_sanitario: 'Permiso sanitario del vehículo',
      registro: 'Título o registro',
      // C-FICHA-VE-LO-QUE-LA-COLA: los papeles del vehículo que no tenían tarjeta propia.
      papel_registro: 'Título o registro',
      papel_seguro: 'Seguro',
      papel_inspeccion: 'Inspección del vehículo',
      papel_foto_frente: 'Foto del frente',
      papel_foto_lado: 'Foto del lado',
      papel_foto_placa: 'Foto de la placa',
      papel_foto_interior: 'Foto del interior',
      papel_seguro_pasajeros: 'Seguro',
      papel_permiso_sanitario: 'Permiso sanitario del vehículo',
      papel_foto_equipo_frio: 'Foto del equipo de frío',
      papel_de_moto: 'moto',
      papel_de_carro: 'carro',
      papel_de_camion: 'camión',
      papel_rotc: 'ROTC',
      papel_permiso_camion: 'Otro permiso',
      papel_foto_aviso: 'Foto de su aviso en Camiones',
    } as Record<string, string>,
    estados: {
      aprobado: 'Aprobado',
      revision: 'Por revisar',
      falta: 'Falta',
      pedido: 'Pedido de nuevo',
    } as Record<string, string>,
    subir: {
      cedula: 'subir su documento',
      cara: 'tomarse la foto de la cara',
      licencia: 'subir su licencia',
      seguro: 'subir su seguro',
      vehiculo: 'registrar su vehículo',
      foto_vehiculo: 'subir la foto de su vehículo',
      foto_frente: 'tomar la foto del frente',
      foto_placa: 'tomar la foto de la placa',
      foto_interior: 'tomar la foto del interior',
      // C-CARGA-REFRIGERADA
      foto_equipo_frio: 'tomar la foto del equipo de frío',
      permiso_sanitario: 'subir el permiso sanitario',
      registro: 'subir el título o registro',
    } as Record<string, string>,
    enPlazo: (f: string) => `No lo frena: tiene plazo hasta el ${f}`,
    noFrena: 'No lo frena para trabajar',
    pedidoPlazo: (f: string) => `Sigue trabajando: tiene hasta el ${f} para mandarlo`,
    pedidoPausa: 'En pausa hasta que lo mande',
    aprobarPedida: 'Aprobar esta foto',
    aprobarPedidaConfirmar:
      '¿La foto que ya está sirve? Se cierra el pedido y, si estaba en pausa, vuelve a trabajar.',
    pedidaAprobada: 'Listo: la foto quedó aprobada y el pedido cerrado.',
    quitarPausa: 'Quitar la pausa',
    quitarPausaMotivo: 'Por qué se la quitas',
    quitarPausaEnviar: 'Quitar la pausa ahora',
    pausaQuitada: 'Listo: ya puede trabajar. El pedido sigue abierto.',
    pedidosArriba: 'Le pedimos de nuevo',
    llego:
      'Llegó la foto que le pedimos de nuevo. Lo que ya tenía aprobado sigue valiendo mientras la miras.',
    llegoAprobada: 'Listo: la foto nueva quedó revisada.',
    juntas: 'La cédula y la cara se aprueban juntas: son una sola verificación de identidad.',
    ia: 'Lo que vio la comprobación automática',
    comparoCara: 'Comparó la cara con el documento',
    colores: {
      verde: 'Lo ve bien',
      amarillo: 'Tiene dudas: míralo con cuidado',
      rojo: 'No cuadra',
      sin_ia: 'Sin lectura automática: decide mirando la foto',
    } as Record<string, string>,
    // C-SIN-LECTURA-CON-MOTIVO: por qué esta foto no tuvo lectura automática.
    sinLectura: {
      // C-LECTURA-SIN-CASILLA: la casilla ya no frena; lo atrasado se lee solo, de a poco.
      aviso_anterior:
        'Sin lectura todavía: esta foto es de antes y se está leyendo sola. Si no quieres esperar, decide mirando la foto',
      sin_permiso:
        'Sin lectura: eligió en la app que lo revise solo una persona. Decide mirando la foto',
      // C-IPHONE-ESPERA-EL-SI: en iPhone la lectura espera el «sí» del conductor en el aviso.
      espera_si:
        'Sin lectura todavía: usa iPhone y aún no contestó el aviso de la app. Se lee sola cuando lo acepte; si no quieres esperar, decide mirando la foto',
      tope_dia: 'Sin lectura: hoy se alcanzó el tope de lecturas. Decide mirando la foto',
      proveedor: 'Sin lectura: la lectura automática falló en esta foto. Decide mirando la foto',
    } as Record<string, string>,
    clases: {
      coincide: 'Es la misma persona del documento',
      no_coincide: 'No parece la misma persona del documento',
      // C-FOTO-ES-VEHICULO: lo que la IA vio en una foto del vehículo.
      veh_moto: 'Ve una moto',
      veh_carro: 'Ve un carro',
      veh_interior: 'Ve el interior de un vehículo',
      veh_placa: 'Ve solo una placa',
      veh_documento: 'Ve un papel, no el vehículo',
      veh_pantalla: 'Ve una captura o una pantalla, no el vehículo',
      veh_otra_cosa: 'No ve un vehículo',
    } as Record<string, string>,
    // C-SEGUNDA-MIRADA: las dos comparaciones de la cara, una junto a la otra.
    primeraMirada: 'Primera mirada',
    segundaMirada: 'Segunda mirada',
    caras: {
      misma: 'la misma persona',
      distinta: 'otra persona',
      dudoso: 'con dudas',
      sin_ia: 'no se pudo leer',
    } as Record<string, string>,
    nombre: 'Nombre',
    numero: 'Número',
    vence: 'Vence',
    subidoEl: (fecha: string, hace: string) => `Subido el ${fecha} · ${hace}`,
    subidoAntes: (fecha: string) => `Antes: subido el ${fecha}`,
    vencido: 'Parece vencido',
    sinCamisa: 'Sin camisa: el pasajero ve esta foto',
    certificadoMedico: 'Es su certificado médico vial, no la póliza de seguro',
    posibleSinCamisa: 'Posible sin camisa: míralo antes de aprobar',
    sinFoto: 'Todavía no hay foto',
    ampliar: (n: string) => `Ver en grande: ${n}`,
    aprobar: 'Aprobar',
    pedir: 'Pedir de nuevo',
    publicarFoto: 'Publicar',
    otraFoto: 'Pedir otra foto',
    fotoPista: 'El cliente la ve cuando la publiques. Mira que no se vea la placa ni un teléfono.',
    motivo: 'Motivo (le llega al conductor)',
    motivos: [
      'La foto salió borrosa',
      'No se ve completo',
      'Está vencido',
      'No es el documento que pedimos',
    ],
    enviarPedido: 'Pedírselo',
    bloquearHasta: 'Bloquear hasta que lo mande',
    bloquearAyuda:
      'Solo si no puede seguir trabajando (por ejemplo, un documento falso). Si no, sigue trabajando y tiene su plazo para mandarlo.',
    cancelar: 'Cancelar',
    faltaMotivo: 'Escribe el motivo para que sepa qué corregir.',
    aprobado: 'Aprobado.',
    pedido: 'Listo: se lo pedimos de nuevo.',
    activado: 'Listo: su cuenta quedó activa y le avisamos que ya puede trabajar.',
    confirmarIdentidad: 'Esto aprueba su identidad: la cédula y la cara juntas. ¿Seguro?',
    vehiculoFalta: 'Le falta para aprobarlo',
    piezasVehiculo: {
      placa: 'la placa',
      placa_estado: 'dónde está registrada la placa',
      foto_frente: 'la foto del frente',
      foto_placa: 'la foto de la placa',
      foto_interior: 'la foto del interior',
      // C-CARGA-REFRIGERADA
      foto_equipo_frio: 'la foto del equipo de frío',
      permiso_sanitario: 'el permiso sanitario',
      registro: 'el título o registro',
      seguro: 'el seguro',
    } as Record<string, string>,
    sinEnviar: 'Lo registró y todavía no lo envía.',
    cargando: 'Cargando…',
    error: 'No pudimos cargar sus documentos.',
    reintentar: 'Reintentar',
    documentos: 'Sus documentos',
    hacerlo: 'Hacerlo aquí',
    noLlego:
      'Esa foto todavía no pudo llegar a revisión: le falta algo de su verificación. Pídesela de nuevo o espera a que la envíe.',
  },
  en: {
    puede: 'Can work',
    faltanPapeles: (dias: number | null) =>
      dias === null
        ? 'Documents missing'
        : dias === 1
          ? 'Documents missing · 1 day left'
          : `Documents missing · ${dias} days left`,
    gerente: 'Zone Manager · identity verified',
    gerenteNota: 'Does not drive: only their identity is required.',
    recibiendo: 'Can work · online now',
    noPuede: 'Cannot work yet',
    leFalta: 'Still needs to',
    conServicios: (s: string) => `Gets today: ${s}`,
    sinSaldoNoRecibe: (s: string) =>
      `With no balance they don’t get: ${s}. They need to add balance.`,
    enEspera: 'Their city is not open yet: they will get trips as soon as it opens.',
    quien: { conductor: 'the driver', equipo: 'the team', sistema: 'automatic' } as Record<
      string,
      string
    >,
    leToca: { conductor: 'The driver’s turn', equipo: 'The team’s turn' } as Record<string, string>,
    falta: {
      telefono: 'confirm their phone',
      cara: 'take their face photo',
      documento: 'upload their ID',
      identidad: 'approve their identity',
      vehiculo: 'register their vehicle',
      foto_vehiculo: 'upload the photo of their vehicle',
      vehiculo_aprobado: 'approve their vehicle',
      vehiculo_activo: 'choose their vehicle in the app',
      servicio: 'be approved for their service',
      zona: 'have the service open in their city',
      saldo: 'add balance',
      papeles: 'send their documents',
      papeles_pais: 'upload their country’s documents',
      requisitos: 'have a service requirement approved',
      conectado: 'go online in the app',
      pago_movil: 'add their mobile payment account',
    } as Record<string, string>,
    faltaConductor: {
      identidad: 'send their identity',
      vehiculo_aprobado: 'finish their vehicle (front and plate photos)',
    } as Record<string, string>,
    titulo: {
      cedula: 'ID document',
      cedulaVe: 'ID card (cédula)',
      cara: 'Face photo',
      licencia: 'Driver’s license',
      licenciaMoto: 'Motorcycle license',
      licenciaCarro: 'Driver’s license (car)',
      foto_frente_moto: 'Motorcycle photo',
      foto_frente_carro: 'Car photo',
      foto_placa_moto: 'Motorcycle plate',
      foto_placa_carro: 'Car plate',
      seguro: 'Insurance',
      vehiculo: 'Vehicle',
      foto_vehiculo: 'Vehicle photo',
      moto: 'Motorcycle',
      carro: 'Car',
      foto_frente: 'Front photo',
      foto_placa: 'License plate photo',
      foto_interior: 'Interior photo',
      // C-CARGA-REFRIGERADA
      foto_equipo_frio: 'Cooling unit photo',
      permiso_sanitario: 'Vehicle health permit',
      registro: 'Title or registration',
      // C-FICHA-VE-LO-QUE-LA-COLA: vehicle papers that had no card of their own.
      papel_registro: 'Title or registration',
      papel_seguro: 'Insurance',
      papel_inspeccion: 'Vehicle inspection',
      papel_foto_frente: 'Front photo',
      papel_foto_lado: 'Side photo',
      papel_foto_placa: 'License plate photo',
      papel_foto_interior: 'Interior photo',
      papel_seguro_pasajeros: 'Insurance',
      papel_permiso_sanitario: 'Vehicle health permit',
      papel_foto_equipo_frio: 'Cooling unit photo',
      papel_de_moto: 'motorcycle',
      papel_de_carro: 'car',
      papel_de_camion: 'truck',
      papel_rotc: 'ROTC',
      papel_permiso_camion: 'Other permit',
      papel_foto_aviso: 'Trucks listing photo',
    } as Record<string, string>,
    estados: {
      aprobado: 'Approved',
      revision: 'To review',
      falta: 'Missing',
      pedido: 'Requested again',
    } as Record<string, string>,
    subir: {
      cedula: 'upload their ID',
      cara: 'take their face photo',
      licencia: 'upload their license',
      seguro: 'upload their insurance',
      vehiculo: 'register their vehicle',
      foto_vehiculo: 'upload the photo of their vehicle',
      foto_frente: 'take the front photo',
      foto_placa: 'take the plate photo',
      foto_interior: 'take the interior photo',
      // C-CARGA-REFRIGERADA
      foto_equipo_frio: 'take the cooling unit photo',
      permiso_sanitario: 'upload the health permit',
      registro: 'upload the title or registration',
    } as Record<string, string>,
    enPlazo: (f: string) => `Not blocking: they have until ${f}`,
    noFrena: 'Not blocking them from working',
    pedidoPlazo: (f: string) => `Still working: they have until ${f} to send it`,
    pedidoPausa: 'Paused until they send it',
    aprobarPedida: 'Approve this photo',
    aprobarPedidaConfirmar:
      'Is the photo already on file good? The request closes and, if they were paused, they can work again.',
    pedidaAprobada: 'Done: the photo is approved and the request is closed.',
    quitarPausa: 'Lift the pause',
    quitarPausaMotivo: 'Why you are lifting it',
    quitarPausaEnviar: 'Lift the pause now',
    pausaQuitada: 'Done: they can work now. The request stays open.',
    pedidosArriba: 'Requested again',
    llego:
      'The photo we asked for again is here. What was already approved stays valid while you check it.',
    llegoAprobada: 'Done: the new photo has been reviewed.',
    juntas: 'The ID and the face are approved together: it is one identity check.',
    ia: 'What the automatic check saw',
    comparoCara: 'Compared the face with the ID',
    colores: {
      verde: 'Looks good',
      amarillo: 'Unsure: look carefully',
      rojo: 'Does not match',
      sin_ia: 'No automatic reading: decide by looking at the photo',
    } as Record<string, string>,
    sinLectura: {
      aviso_anterior:
        'No reading yet: this photo is from before and is being read on its own. If you’d rather not wait, decide by looking at the photo',
      sin_permiso:
        'No reading: in the app they chose review by a person only. Decide by looking at the photo',
      espera_si:
        'No reading yet: they use iPhone and haven’t answered the in-app notice. It is read on its own once they accept; if you’d rather not wait, decide by looking at the photo',
      tope_dia: 'No reading: today’s reading limit was reached. Decide by looking at the photo',
      proveedor:
        'No reading: automatic reading failed on this photo. Decide by looking at the photo',
    } as Record<string, string>,
    clases: {
      coincide: 'Same person as the ID',
      no_coincide: 'Does not look like the person on the ID',
      veh_moto: 'Sees a motorcycle',
      veh_carro: 'Sees a car',
      veh_interior: 'Sees the inside of a vehicle',
      veh_placa: 'Sees only a license plate',
      veh_documento: 'Sees a paper, not the vehicle',
      veh_pantalla: 'Sees a screenshot or a screen, not the vehicle',
      veh_otra_cosa: 'Does not see a vehicle',
    } as Record<string, string>,
    primeraMirada: 'First look',
    segundaMirada: 'Second look',
    caras: {
      misma: 'the same person',
      distinta: 'another person',
      dudoso: 'unsure',
      sin_ia: 'couldn’t be read',
    } as Record<string, string>,
    nombre: 'Name',
    numero: 'Number',
    vence: 'Expires',
    subidoEl: (fecha: string, hace: string) => `Uploaded ${fecha} · ${hace}`,
    subidoAntes: (fecha: string) => `Before: uploaded ${fecha}`,
    vencido: 'Looks expired',
    sinCamisa: 'No shirt: riders see this photo',
    certificadoMedico: 'This is their medical certificate, not the insurance policy',
    posibleSinCamisa: 'Possibly no shirt: check before approving',
    sinFoto: 'No photo yet',
    ampliar: (n: string) => `View larger: ${n}`,
    aprobar: 'Approve',
    pedir: 'Ask again',
    publicarFoto: 'Publish',
    otraFoto: 'Ask for another photo',
    fotoPista: 'Customers see it once you publish it. Check that no plate or phone number shows.',
    motivo: 'Reason (the driver gets it)',
    motivos: [
      'The photo is blurry',
      'It is not fully visible',
      'It is expired',
      'Not the document we asked for',
    ],
    enviarPedido: 'Ask for it',
    bloquearHasta: 'Pause until they send it',
    bloquearAyuda:
      'Only if they cannot keep working (for example, a fake document). Otherwise they keep working and have their deadline to send it.',
    cancelar: 'Cancel',
    faltaMotivo: 'Write the reason so they know what to fix.',
    aprobado: 'Approved.',
    pedido: 'Done: we asked them for it again.',
    activado: 'Done: their account is active and we told them they can start working.',
    confirmarIdentidad: 'This approves their identity: the ID and the face together. Are you sure?',
    vehiculoFalta: 'Still missing to approve it',
    piezasVehiculo: {
      placa: 'the plate',
      placa_estado: 'where the plate is registered',
      foto_frente: 'the front photo',
      foto_placa: 'the plate photo',
      foto_interior: 'the interior photo',
      // C-CARGA-REFRIGERADA
      foto_equipo_frio: 'the cooling unit photo',
      permiso_sanitario: 'the health permit',
      registro: 'the title or registration',
      seguro: 'the insurance',
    } as Record<string, string>,
    sinEnviar: 'They registered it and have not sent it yet.',
    cargando: 'Loading…',
    error: 'We could not load their documents.',
    reintentar: 'Retry',
    documentos: 'Their documents',
    hacerlo: 'Do it here',
    noLlego:
      'That photo could not reach review yet: something in their verification is missing. Ask for it again or wait for them to send it.',
  },
};

type TKyc = (typeof T_KYC)['es'];

/** Lo que le falta, en palabras («aprobar su vehículo»), según quién lo hace. */
export function textoFalta(t: TKyc, f: Luz['faltan'][number]): string {
  if (f.reemplazo)
    return (
      t.estados.pedido +
      ' · ' +
      (new Map(Object.entries(t.titulo)).get(f.reemplazo) ?? t.titulo.vehiculo)
    );
  if (f.quien === 'conductor') {
    const propio = new Map(Object.entries(t.faltaConductor)).get(f.clave);
    if (propio) return propio;
  }
  return palabra(t.falta, f.clave);
}

/**
 * La luz: verde «Puede trabajar» o roja con X «Le falta: …». `chica` = la de las listas (debajo de
 * la foto); la grande va arriba de la ficha con quién hace cada cosa.
 */
export function LuzTrabajo({
  luz,
  idioma,
  chica = false,
}: {
  luz: Luz | null | undefined;
  idioma: Idioma;
  chica?: boolean;
}) {
  const t = enIdioma(T_KYC, idioma);
  if (!luz) return null;
  if (luz.puede)
    return (
      <div
        className={`luz-trabajo luz-verde${chica ? ' luz-chica' : ''}`}
        data-testid="luz-trabajo"
        data-puede="si"
        role="status"
      >
        <span className="luz-icono" aria-hidden="true">
          <Check size={16} strokeWidth={3} />
        </span>
        <div>
          <strong>{luz.recibiendo ? t.recibiendo : t.puede}</strong>
          {!chica && luz.servicios.length ? (
            <p className="suave" data-testid="luz-recibe">
              {t.conServicios(luz.servicios.map(nombreServicio).join(', '))}
            </p>
          ) : null}
          {luz.noRecibe?.length ? (
            <p className="luz-falta" data-testid="luz-no-recibe">
              {t.sinSaldoNoRecibe(luz.noRecibe.map(nombreServicio).join(', '))}
            </p>
          ) : null}
          {luz.plazo?.faltan.length ? (
            <p className="luz-falta" data-testid="luz-plazo">
              <Insignia tono="pendiente">{t.faltanPapeles(diasQuedan(luz.plazo.venceEn))}</Insignia>{' '}
              {t.leFalta}: {luz.plazo.faltan.map((f) => textoFalta(t, f)).join(', ')}
            </p>
          ) : null}
        </div>
      </div>
    );
  if (luz.gerente && !luz.faltan.length)
    return (
      <div
        className={`luz-trabajo luz-verde${chica ? ' luz-chica' : ''}`}
        data-testid="luz-trabajo"
        data-puede="gerente"
        role="status"
      >
        <span className="luz-icono" aria-hidden="true">
          <Check size={16} strokeWidth={3} />
        </span>
        <div>
          <strong>{t.gerente}</strong>
          {!chica ? <p className="suave">{t.gerenteNota}</p> : null}
        </div>
      </div>
    );
  // C-LUZ-LISTA-COMPLETA (30 nov 2026, Richard): nunca «+5»; la lista entera de lo que le falta.
  const visibles = luz.faltan;
  return (
    <div
      className={`luz-trabajo luz-roja${chica ? ' luz-chica' : ''}`}
      data-testid="luz-trabajo"
      data-puede="no"
      role="status"
    >
      <span className="luz-icono" aria-hidden="true">
        <X size={16} strokeWidth={3} />
      </span>
      <div>
        <strong>{chica ? t.noPuede : t.noPuede}</strong>
        {visibles.length ? (
          chica ? (
            <p className="luz-falta">
              {t.leFalta}: {visibles.map((f) => textoFalta(t, f)).join(', ')}
            </p>
          ) : (
            <>
              <p className="luz-falta">{t.leFalta}:</p>
              <ul className="luz-lista">
                {luz.faltan.map((f) => (
                  <li key={f.clave} data-testid={`falta-${f.clave}`}>
                    <span>{textoFalta(t, f)}</span>{' '}
                    <Insignia tono={f.quien === 'equipo' ? 'problema' : 'pendiente'}>
                      {palabra(t.quien, f.quien)}
                    </Insignia>
                    {f.quien === 'equipo' && EN_SERVICIOS.has(f.clave) ? (
                      <a className="boton secundario chico" href="#revision-servicios">
                        {t.hacerlo}
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          )
        ) : null}
        {!chica && luz.enEspera ? <p className="suave">{t.enEspera}</p> : null}
      </div>
    </div>
  );
}

/** Lo que le toca al equipo y no es un documento: se hace en «Servicios», debajo de la lista. */
const EN_SERVICIOS = new Set<string>(['servicio', 'requisitos', 'zona']);

const SERVICIOS: Record<string, string> = {
  moto: 'Moto',
  carro: 'Carro',
  comida: 'Comida',
  envios: 'Envíos',
  flex: 'Flex',
};
/** «con dudas (50 %)»: lo que vio una comparación de la cara, con su confianza si la hubo. */
const conConfianza = (texto: string, confianza: number | null) =>
  confianza === null ? texto : `${texto} (${Math.round(confianza)} %)`;
const nombreServicio = (s: string) => palabra(SERVICIOS, s);

/** Las luces de una página de una lista (Verificaciones, Repartidores): una sola petición. */
export function useLuces(ids: readonly string[]): Map<string, Luz> {
  const clave = [...ids].sort().join(',');
  const [luces, setLuces] = useState<Map<string, Luz>>(new Map());
  useEffect(() => {
    const lista = clave ? clave.split(',') : [];
    if (!lista.length) return;
    let vivo = true;
    const vuelta = () =>
      pedir<{ luces?: Record<string, Luz> }>(
        'GET',
        `/datos/admin/conductores/luces?ids=${encodeURIComponent(lista.slice(0, 50).join(','))}`,
      )
        .then((r) => {
          if (vivo && r?.luces && typeof r.luces === 'object')
            setLuces(new Map(Object.entries(r.luces)));
        })
        .catch((e: unknown) => console.error('luces de la lista', e));
    void vuelta();
    return () => {
      vivo = false;
    };
  }, [clave]);
  return luces;
}

/** C-PLACA-CRUZADA: lee la placa de una foto ya subida y recarga la ficha. */
async function leerPlacaKyc(m: { vehiculoId: string; docId: string }) {
  try {
    await pedir(
      'POST',
      `/datos/admin/vehiculos/${encodeURIComponent(m.vehiculoId)}/documentos/${encodeURIComponent(m.docId)}/leer-placa`,
      {},
    );
    window.location.reload();
  } catch (e) {
    // Si la lectura no se puede hacer, se dice: antes el botón se quedaba mudo.
    window.alert(e instanceof Error ? e.message : String(e));
  }
}

/** Aprobar la identidad (con la miniatura de la cara que verá el pasajero). */
async function aprobarIdentidad(id: string) {
  const { aprobarIdentidad: aprobar } = await import('./SuperKycFicha');
  await aprobar(id);
}

const rutaPermiso = (a: { vehiculoId: string; docId: string }) =>
  `/datos/admin/vehiculos/${a.vehiculoId}/permisos-camion/${a.docId}`;

async function aprobarAccion(id: string, a: AccionDoc) {
  switch (a.tipo) {
    case 'identidad':
      return aprobarIdentidad(id);
    case 'papel':
      return pedir('PUT', `/datos/admin/papeles-conductor/${a.id}`, { estado: 'aprobado' });
    case 'vehiculo_doc':
      return pedir('PUT', `/datos/admin/vehiculos/${a.vehiculoId}/documentos/${a.docId}`, {
        estado: 'aprobado',
        venceEn: null,
      });
    case 'permiso_camion':
      return pedir('PUT', rutaPermiso(a), { estado: 'aprobado', vence: a.vence });
    case 'vehiculo':
      return pedir('PUT', `/datos/admin/vehiculos/${a.vehiculoId}`, { estado: 'aprobado' });
    case 'foto':
      return pedir('POST', `/datos/admin/conductores/${id}/kyc/enviar`, {});
  }
}

const FOTOS_VEHICULO = new Set(['foto_frente', 'foto_placa', 'foto_interior', 'registro']);

/** Cuánto se queda resaltado el documento al que llevó el botón «Revisar». */
export const RESALTE_DOC_MS = 6_000;

/** La tarjeta de una foto pedida que ya llegó: la foto nueva, su lectura y sus dos botones. */
const conLoQueLlego = (d: DocKyc, llego: NonNullable<DocKyc['llego']>): DocKyc => ({
  ...d,
  ...{ estado: 'revision', quien: 'equipo', frena: false, motivo: '' },
  ...{ fotos: llego.fotos, ia: llego.ia, subido: { en: llego.en, anterior: null } },
});

/** El ancla de cada tarjeta: la licencia lleva su tipo (puede haber la de moto y la de carro). */
export const anclaDoc = (d: {
  clave: string;
  tipoLicencia?: string;
  accion?: { tipo: string; docId?: string } | null;
}) =>
  d.clave === 'papel_vehiculo' && d.accion?.docId
    ? `doc-${d.accion.docId}`
    : d.clave === 'licencia' && d.tipoLicencia
      ? `doc-${d.tipoLicencia}`
      : `doc-${d.clave}`;

/** La ficha: la luz grande y la lista de documentos con sus dos botones. */
export function FichaKycSimple({
  id,
  idioma,
  alCambiar,
  pais,
  sinBono,
  alLeer,
  cara,
}: {
  id: string;
  idioma: Idioma;
  alCambiar?: () => void;
  /** El país del conductor (dos letras), para nombrar su documento como se llama allá. */
  pais?: string | null;
  /** C-BONO-VISIBLE: la cabecera fija ya muestra el bono (Verificaciones): aquí no se repite. */
  sinBono?: boolean;
  /** C-FICHA-CABECERA: la ficha le pasa la luz a la cabecera fija de arriba. */
  alLeer?: (f: FichaKyc) => void;
  /** C-FICHA-CABECERA: lo que vio la comprobación al comparar la cara con el documento. */
  cara?: ResumenCara;
}) {
  const t = enIdioma(T_KYC, idioma);
  const [f, setF] = useState<FichaKyc | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [vuelta, setVuelta] = useState(0);
  const zona = useModoKycZona();
  const leer = useCallback(
    () =>
      pedir<FichaKyc>('GET', `/datos/admin/conductores/${id}/kyc`).then((r) => {
        if (!r?.luz || !Array.isArray(r.documentos)) throw new Error(t.error);
        return r;
      }),
    [id, t.error],
  );
  useEffect(() => {
    let vivo = true;
    leer()
      .then((r) => {
        if (!vivo) return;
        setF(r);
        setError('');
        alLeer?.(r);
      })
      .catch(() => vivo && setError(t.error));
    return () => {
      vivo = false;
    };
    // alLeer va fuera: si la ficha lo vuelve a crear en cada pintada, no se relee en bucle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leer, vuelta, t.error]);
  // C-KYC-UN-SOLO-LUGAR: el botón «Revisar» del timbre abre la ficha en el documento que subió
  // (`#doc-licencia_conducir`, `#doc-vehiculo`…): se trae a la vista y se resalta unos segundos.
  const cargada = f !== null;
  useEffect(() => {
    if (!cargada) return;
    const ancla = decodeURIComponent(window.location.hash.slice(1));
    if (!ancla.startsWith('doc-')) return;
    const el = document.getElementById(ancla);
    if (!el) return;
    el.scrollIntoView?.({ block: 'center' });
    el.classList.add('kyc-doc-resaltado');
    const reloj = setTimeout(() => el.classList.remove('kyc-doc-resaltado'), RESALTE_DOC_MS);
    return () => clearTimeout(reloj);
  }, [cargada]);
  const cambio = useCallback(() => {
    setVuelta((v) => v + 1);
    avisarDecision();
    alCambiar?.();
  }, [alCambiar]);

  async function aprobar(d: DocKyc) {
    // C-PEDIDO-SE-SUBE: la foto pedida que ya llegó se da por buena sin tocar lo aprobado.
    if (d.llego) return resolverPedido(d, 'aprobar');
    if (!d.accion) return;
    if (d.accion.tipo === 'identidad' && !window.confirm(t.confirmarIdentidad)) return;
    setAviso('');
    const antes = f?.luz.puede ?? false;
    await aprobarAccion(id, d.accion);
    let ahora = await leer();
    // Un permiso opcional del camión no cambia nada más de la ficha.
    if (d.accion.tipo === 'permiso_camion') {
      setF(ahora);
      cambio();
      setAviso(t.aprobado);
      return;
    }
    // La foto tomada que no había llegado a revisión: ya se envió; se aprueba con su fila nueva.
    if (d.accion.tipo === 'foto') {
      const nuevo = ahora.documentos.find((x) => x.clave === d.clave);
      if (nuevo?.accion && nuevo.accion.tipo !== 'foto' && nuevo.estado !== 'aprobado') {
        await aprobarAccion(id, nuevo.accion);
        ahora = await leer();
      }
    }
    // Aprobada la última foto de su vehículo: el vehículo entero queda aprobado en el mismo toque.
    if (FOTOS_VEHICULO.has(d.clave)) {
      const v = ahora.documentos.find((x) => x.clave === 'vehiculo');
      const fotos = ahora.documentos.filter(
        (x) => FOTOS_VEHICULO.has(x.clave) && x.clave !== 'registro',
      );
      if (
        v?.accion?.tipo === 'vehiculo' &&
        v.estado === 'revision' &&
        !v.vehiculo?.falta.length &&
        fotos.every((x) => x.estado === 'aprobado')
      ) {
        await aprobarAccion(id, v.accion);
        ahora = await leer();
      }
    }
    setF(ahora);
    cambio();
    // Nunca «Aprobado» si no quedó aprobado de verdad (la foto que no pudo llegar a revisión).
    if (
      ahora.documentos.find((x) => x.clave === d.clave && x.tipoLicencia === d.tipoLicencia)
        ?.estado !== 'aprobado'
    )
      throw new Error(t.noLlego);
    setAviso(!antes && ahora.luz.puede ? t.activado : t.aprobado);
  }

  async function pedirDeNuevo(d: DocKyc, motivo: string, bloquear = false) {
    setAviso('');
    if (d.accion?.tipo === 'permiso_camion') {
      await pedir('PUT', rutaPermiso(d.accion), { estado: 'rechazado', motivo });
      setAviso(t.pedido);
      cambio();
      return;
    }
    try {
      // C-PEDIR-NO-QUITA-VERDE: lo ya aprobado no se rechaza (seguiría frenando el reparto); queda
      // aprobado y el pedido con su plazo dice qué mandar. Lo que estaba en revisión sí se marca.
      if (d.estado !== 'aprobado' && !d.llego) await rechazarFila(d, motivo);
    } catch (x) {
      // Ya estaba decidido (409) o se guardó a medias: se vuelve a leer y el aviso sale igual.
      if (!(x instanceof ErrorApi && x.estado === 409)) {
        cambio();
        throw x;
      }
    }
    await pedir('POST', `/datos/admin/conductores/${id}/kyc/pedido`, {
      clave: d.clave,
      motivo,
      ...(bloquear ? { bloquear: true } : {}),
    });
    setAviso(t.pedido);
    cambio();
  }

  // C-PEDIDO-LO-RESUELVE-EL-EQUIPO: el equipo cierra un «Pedido de nuevo» sin esperar al conductor.
  async function resolverPedido(d: DocKyc, accion: 'aprobar' | 'quitar-pausa', motivo?: string) {
    setAviso('');
    // Las dos direcciones van escritas enteras: el candado de la ficha del Gerente las lee del código.
    const ruta =
      accion === 'aprobar'
        ? `/datos/admin/conductores/${id}/kyc/pedido/aprobar`
        : `/datos/admin/conductores/${id}/kyc/pedido/quitar-pausa`;
    await pedir('POST', ruta, {
      clave: d.clave,
      ...(motivo ? { motivo } : {}),
    });
    setAviso(accion !== 'aprobar' ? t.pausaQuitada : d.llego ? t.llegoAprobada : t.pedidaAprobada);
    cambio();
  }

  async function rechazarFila(d: DocKyc, motivo: string) {
    const a = d.accion;
    if (a?.tipo === 'identidad' && d.estado === 'revision')
      await pedir('PATCH', `/datos/admin/kyc/${id}`, { estado: 'rechazado', motivo });
    else if (a?.tipo === 'papel')
      await pedir('PUT', `/datos/admin/papeles-conductor/${a.id}`, { estado: 'rechazado', motivo });
    else if (a?.tipo === 'vehiculo_doc') {
      await pedir('PUT', `/datos/admin/vehiculos/${a.vehiculoId}/documentos/${a.docId}`, {
        estado: 'rechazado',
        motivo,
        venceEn: null,
      });
      // C-PEDIR-NO-QUITA-VERDE (30 nov 2026, caso Victor VE-TUC-000008): pedir UNA foto de nuevo solo
      // marca esa foto. El vehículo sigue como estaba (en revisión o aprobado) y el conductor no pierde
      // el verde; la foto nueva entra sola a la misma revisión. Rechazar el vehículo entero es otro botón.
    } else if (a?.tipo === 'vehiculo')
      await pedir('PUT', `/datos/admin/vehiculos/${a.vehiculoId}`, { estado: 'rechazado', motivo });
  }

  if (error)
    return (
      <p className="error-general" role="alert">
        {error}{' '}
        <button type="button" className="enlace" onClick={() => setVuelta((v) => v + 1)}>
          {t.reintentar}
        </button>
      </p>
    );
  if (!f) return <p role="status">{t.cargando}</p>;
  // C-CAMIONES-ROTC: esos papeles los ve y los decide el equipo de Divoox. El Gerente solo ve cómo van.
  const permisosALaVista = (f.permisosCamion ?? []).map((d) =>
    zona ? { ...d, fotos: [], accion: null } : d,
  );
  const venceEn = f.plazo.estado === 'en_plazo' ? f.plazo.venceEn : null;
  const tipoVehiculo = f.documentos.find((x) => x.clave === 'vehiculo')?.vehiculo?.tipo ?? null;
  const pedidos = f.documentos.filter((x) => x.estado === 'pedido');
  return (
    <section className="kyc-simple" data-testid="kyc-simple">
      <LuzTrabajo luz={f.luz} idioma={idioma} />
      <VehiculosFicha vehiculos={f.vehiculos} idioma={idioma} />
      {sinBono ? null : <BonoBienvenidaLinea bono={f.bono} idioma={idioma} />}
      <TimbreBienvenidaLinea timbre={f.timbre} idioma={idioma} />
      {aviso ? (
        <p className="texto-exito" role="status">
          {aviso}
        </p>
      ) : null}
      {/* C-PEDIDO-A-LA-VISTA: lo que se le pidió de nuevo, arriba y en ámbar, con un salto a su tarjeta. */}
      {pedidos.length ? (
        <p className="kyc-pedidos-arriba" data-testid="kyc-pedidos-arriba" role="status">
          <Insignia tono="pendiente">{t.pedidosArriba}</Insignia>{' '}
          {pedidos.map((d, i) => (
            <span key={`${d.clave}-${d.tipoLicencia ?? ''}-${anclaDoc(d)}`}>
              {i ? ', ' : ''}
              <a href={`#${anclaDoc(d)}`}>{tituloDoc(d, t, f.pais ?? pais, tipoVehiculo)}</a>
            </span>
          ))}
        </p>
      ) : null}
      <h2>{t.documentos}</h2>
      <ol className="kyc-docs">
        {[...f.documentos, ...permisosALaVista].map((d) => (
          <TarjetaDoc
            key={`${d.clave}-${d.estado}-${d.accion ? JSON.stringify(d.accion) : ''}-${d.llego?.en ?? ''}`}
            d={d.llego ? conLoQueLlego(d, d.llego) : d}
            t={t}
            idioma={idioma}
            pais={f.pais ?? pais}
            venceEn={venceEn}
            cara={d.clave === 'cara' && !d.llego ? (cara ?? null) : null}
            aprobar={(vence) =>
              aprobar(
                d.accion?.tipo === 'permiso_camion' && vence !== undefined
                  ? { ...d, accion: { ...d.accion, vence: vence || null } }
                  : d,
              )
            }
            pedirDeNuevo={(m, b) => pedirDeNuevo(d, m, b)}
            resolverPedido={(a, m) => resolverPedido(d, a, m)}
            tipoVehiculo={tipoVehiculo}
          />
        ))}
      </ol>
    </section>
  );
}

/** «hace 3 min», «hace 2 días»: siempre en la unidad más grande que cabe (nunca la fecha). */
export function haceDesde(en: string, idioma: Idioma, ahora = Date.now()): string {
  const ms = Date.parse(`${en.replace(' ', 'T')}Z`);
  if (Number.isNaN(ms)) return '';
  const seg = Math.max(0, Math.round((ahora - ms) / 1000));
  if (seg < 60) return idioma === 'en' ? 'just now' : 'ahora';
  // «hace 2 días» (nunca «anteayer»): la cuenta exacta es lo que Richard lee.
  const rtf = new Intl.RelativeTimeFormat(idioma === 'en' ? 'en-US' : 'es-US', {
    numeric: 'always',
  });
  if (seg < 3600) return rtf.format(-Math.round(seg / 60), 'minute');
  if (seg < 86_400) return rtf.format(-Math.round(seg / 3600), 'hour');
  return rtf.format(-Math.floor(seg / 86_400), 'day');
}

function tituloDoc(d: DocKyc, t: TKyc, pais?: string | null, tipoVehiculo?: string | null) {
  // C-DOS-VEHICULOS: cada papel dice de qué vehículo es.
  if (d.clave === 'licencia' && d.tipoLicencia === 'licencia_conducir')
    return palabra(t.titulo, 'licenciaCarro');
  if (
    (d.clave === 'foto_frente' || d.clave === 'foto_placa') &&
    (tipoVehiculo === 'moto' || tipoVehiculo === 'carro')
  )
    return palabra(t.titulo, `${d.clave}_${tipoVehiculo}`);
  if (d.clave === 'cedula') return palabra(t.titulo, pais === 'VE' ? 'cedulaVe' : 'cedula');
  if (d.clave === 'vehiculo') {
    const tipo = d.vehiculo?.tipo ?? 'vehiculo';
    const base = palabra(t.titulo, tipo === 'moto' || tipo === 'carro' ? tipo : 'vehiculo');
    return d.vehiculo?.placa ? `${base} · ${d.vehiculo.placa}` : base;
  }
  // C-FICHA-VE-LO-QUE-LA-COLA: un papel suelto del vehículo dice cuál es y de qué vehículo.
  if (d.clave === 'papel_vehiculo' && d.papel) {
    const base = palabra(t.titulo, `papel_${d.papel.tipo}`);
    const de = ['moto', 'carro', 'camion'].includes(d.papel.vehiculo)
      ? palabra(t.titulo, `papel_de_${d.papel.vehiculo}`)
      : '';
    return [base, [de, d.papel.placa].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  }
  // C-LICENCIA-CON-SU-NOMBRE: la de moto se llama así (la «licencia de conducir» es la del carro).
  if (d.clave === 'licencia' && d.tipoLicencia === 'licencia_moto')
    return palabra(t.titulo, 'licenciaMoto');
  return palabra(t.titulo, d.clave);
}

function TarjetaDoc({
  d,
  t,
  idioma,
  pais,
  venceEn,
  cara,
  aprobar,
  pedirDeNuevo,
  resolverPedido,
  tipoVehiculo,
}: {
  d: DocKyc;
  t: TKyc;
  idioma: Idioma;
  pais?: string | null;
  /** C-DOS-VEHICULOS: el tipo de su vehículo, para nombrar sus fotos. */
  tipoVehiculo?: string | null;
  venceEn: string | null;
  cara?: ResumenCara;
  aprobar: (vence?: string) => Promise<void>;
  pedirDeNuevo: (motivo: string, bloquear: boolean) => Promise<void>;
  resolverPedido: (accion: 'aprobar' | 'quitar-pausa', motivo?: string) => Promise<void>;
}) {
  const [grande, setGrande] = useState<{ src: string; titulo: string } | null>(null);
  // C-KYC-ZONA: leer la placa con la IA es del superadmin (cuesta y no hace falta para decidir).
  const zona = useModoKycZona();
  const [pidiendo, setPidiendo] = useState(false);
  const [quitando, setQuitando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [bloquear, setBloquear] = useState(false);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const titulo = tituloDoc(d, t, pais, tipoVehiculo);
  // C-PEDIDO-A-LA-VISTA: lo pedido de nuevo va SIEMPRE en ámbar (nunca en verde ni en gris).
  const tono =
    d.estado === 'aprobado'
      ? 'hecho'
      : d.estado === 'revision'
        ? 'problema'
        : d.frena || d.estado === 'pedido'
          ? 'pendiente'
          : 'apagado';
  // C-KYC-SIN-BOTON: lo que le toca al equipo siempre trae «Aprobar»; todo lo que tiene foto o ya se
  // decidió puede pedirse de nuevo.
  // C-PEDIDO-LO-RESUELVE-EL-EQUIPO: lo pedido de nuevo que ya está esperando al equipo (una foto en
  // revisión) conserva su «Aprobar»: aprobarlo cierra el pedido y levanta la pausa.
  const puedeAprobar =
    Boolean(d.llego) ||
    (Boolean(d.accion) && (d.estado === 'revision' || Boolean(d.pedido?.porRevisar)));
  // La identidad ya aprobada no se reabre desde aquí (se suspende desde la ficha, con su motivo).
  const puedePedir =
    Boolean(d.accion ?? d.llego) &&
    (d.fotos.length > 0 || d.estado !== 'falta') &&
    !(d.accion?.tipo === 'identidad' && d.estado === 'aprobado');
  // C-PEDIDO-LO-RESUELVE-EL-EQUIPO: lo pedido de nuevo se puede dar por bueno con la foto que ya
  // está, y su pausa se puede quitar con un motivo. Nunca queda un pedido sin salida para el equipo.
  // Solo si lo de antes seguía aprobado (lo dice el servidor): lo rechazado no se da por bueno aquí.
  const puedeAprobarPedida = Boolean(d.pedido?.aprobable);
  const puedeQuitarPausa = Boolean(d.pedido?.bloquea);
  // El `key` de la tarjeta lleva la acción: si la fecha guardada cambia, la casilla nace con la nueva.
  const permiso = d.accion?.tipo === 'permiso_camion' ? d.accion : null;
  const [vence, setVence] = useState(permiso?.vence ?? '');
  const motivos = permiso?.esFoto
    ? MOTIVOS_FOTO_CAMION.map((m) => (idioma === 'en' ? m.en : m.es))
    : t.motivos;
  async function hacer(fn: () => Promise<void>) {
    setError('');
    setOcupado(true);
    try {
      await fn();
    } catch (x) {
      setError(x instanceof Error ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <li className="kyc-doc" id={anclaDoc(d)} data-testid={`doc-${d.clave}`} data-estado={d.estado}>
      <div className="kyc-doc-cabeza">
        <h3>{titulo}</h3>
        <Insignia tono={tono} testId={`doc-estado-${d.clave}`}>
          {palabra(t.estados, d.estado)}
        </Insignia>
        {d.quien && d.estado !== 'aprobado' ? (
          <span className="kyc-doc-quien">{palabra(t.leToca, d.quien)}</span>
        ) : null}
      </div>
      {/* C-FECHA-EN-CADA-DOCUMENTO: cuándo se subió (y el anterior, si lo reemplazó). */}
      {d.subido ? (
        <p className="suave kyc-doc-subido" data-testid={`doc-subido-${d.clave}`}>
          {t.subidoEl(
            fechaSuper(d.subido.en, idioma, { estilo: 'fecha' }),
            haceDesde(d.subido.en, idioma),
          )}
          {d.subido.anterior
            ? ` · ${t.subidoAntes(fechaSuper(d.subido.anterior, idioma, { estilo: 'fecha' }))}`
            : ''}
        </p>
      ) : null}
      {d.pedido ? (
        <p className="kyc-doc-pedido" data-testid={`doc-pedido-${d.clave}`}>
          {d.pedido.bloquea
            ? t.pedidoPausa
            : t.pedidoPlazo(fechaSuper(d.pedido.venceEn, idioma, { estilo: 'fecha' }))}
        </p>
      ) : d.llego ? (
        <p className="suave" data-testid={`doc-llego-${d.clave}`}>
          {t.llego}
        </p>
      ) : d.estado !== 'aprobado' && !d.frena ? (
        <p className="suave">
          {permiso?.esFoto
            ? t.fotoPista
            : venceEn
              ? t.enPlazo(fechaSuper(venceEn, idioma, { estilo: 'fecha' }))
              : t.noFrena}
        </p>
      ) : null}
      {d.quien === 'conductor' && d.estado === 'falta' ? (
        <p className="kyc-doc-falta">
          {palabra(t.leToca, 'conductor')}: {palabra(t.subir, d.clave)}
        </p>
      ) : null}
      {d.motivo ? <p className="kyc-doc-motivo">{d.motivo}</p> : null}
      {d.vehiculo ? (
        <p className="suave">
          {[d.vehiculo.marca, d.vehiculo.modelo].filter(Boolean).join(' ')}
          {d.vehiculo.estado === 'registrado' ? ` · ${t.sinEnviar}` : ''}
          {d.vehiculo.falta.length && d.estado !== 'aprobado'
            ? ` · ${t.vehiculoFalta}: ${d.vehiculo.falta.map((x) => palabra(t.piezasVehiculo, x)).join(', ')}`
            : ''}
        </p>
      ) : null}
      {d.clave === 'cedula' || d.clave === 'cara' ? (
        d.estado === 'revision' && !d.llego ? (
          <p className="suave">{t.juntas}</p>
        ) : null
      ) : null}
      {d.fotos.length ? (
        <div className="kyc-doc-fotos">
          {d.fotos.map((foto) => (
            <button
              key={foto.url}
              type="button"
              className="kyc-doc-foto"
              aria-label={t.ampliar(titulo)}
              onClick={() => setGrande({ src: rutaAdmin(foto.url), titulo })}
            >
              <FotoMiniDoc
                url={rutaAdmin(foto.url)}
                alt={titulo}
                className={d.clave === 'cara' ? 'redonda' : undefined}
              />
            </button>
          ))}
        </div>
      ) : d.clave !== 'vehiculo' ? (
        <p className="suave">{t.sinFoto}</p>
      ) : null}
      {d.ia ? (
        <div className="kyc-doc-ia" data-color={d.ia.color}>
          <span className="suave">{t.ia}:</span>{' '}
          <strong data-testid="kyc-doc-lectura">
            {d.ia.motivo && d.ia.color === 'sin_ia'
              ? palabra(t.sinLectura, d.ia.motivo)
              : palabra(t.colores, d.ia.color)}
          </strong>
          {d.ia.clase && new Map(Object.entries(t.clases)).has(d.ia.clase) ? (
            <span> · {palabra(t.clases, d.ia.clase)}</span>
          ) : null}
          {d.ia.nombre ? (
            <span>
              {' '}
              · {t.nombre}: {d.ia.nombre}
            </span>
          ) : null}
          {d.ia.numero ? (
            <span>
              {' '}
              · {t.numero}: {d.ia.numero}
            </span>
          ) : null}
          {d.ia.vence ? (
            <span>
              {' '}
              · {t.vence}: {d.ia.vence}
            </span>
          ) : null}
          {d.ia.vencido ? <span className="kyc-doc-motivo"> · {t.vencido}</span> : null}
          {/* C-FOTO-CON-CAMISA: a la vista antes de aprobar la foto que verá el pasajero. */}
          {d.ia.sinCamisa ? (
            <span className="kyc-doc-motivo" role="alert" data-testid="kyc-sin-camisa">
              {' '}
              · {d.ia.sinCamisa === 'si' ? t.sinCamisa : t.posibleSinCamisa}
            </span>
          ) : null}
          {/* C-SEGURO-NO-CERTIFICADO: el certificado médico subido como seguro, a la vista. */}
          {d.ia.certificadoMedico ? (
            <span className="kyc-doc-motivo" data-testid="kyc-certificado-medico">
              {' '}
              · {t.certificadoMedico}
            </span>
          ) : null}
        </div>
      ) : null}
      {/* C-SEGUNDA-MIRADA: la segunda comparación junto a la primera. La decisión sigue siendo del equipo. */}
      {/* C-PEDIDO-SE-SUBE: con la foto nueva no se enseña: se hizo con la anterior. */}
      {d.segunda && d.ia && !d.llego ? (
        <p className="kyc-doc-ia" data-color={d.segunda.color} data-testid="kyc-segunda-mirada">
          <span className="suave">{t.primeraMirada}:</span>{' '}
          {conConfianza(palabra(t.caras, d.ia.clase ?? 'sin_ia'), d.ia.confianza)} ·{' '}
          <span className="suave">{t.segundaMirada}:</span>{' '}
          <strong>
            {conConfianza(palabra(t.caras, d.segunda.resultado), d.segunda.confianza)}
          </strong>
        </p>
      ) : null}
      {/* C-LECTURA-PAPELES: el dueño que dice el título. Si no es el conductor, lo decide el equipo. */}
      {d.titular && d.titular.nombre ? (
        <p className="kyc-doc-ia" data-color={d.titular.coincide === 'no' ? 'amarillo' : 'verde'}>
          <span className="suave">
            {idioma === 'es' ? 'Dueño en el título' : 'Owner on the title'}:
          </span>{' '}
          <strong data-testid="kyc-titular">{d.titular.nombre}</strong>
          {d.titular.coincide === 'no' ? (
            <span className="kyc-doc-motivo" data-testid="kyc-dueno-distinto">
              {idioma === 'es'
                ? ' · dueño distinto: puede ser un familiar, lo decides tú'
                : ' · different owner: it may be a relative, you decide'}
            </span>
          ) : idioma === 'es' ? (
            ' · es el conductor'
          ) : (
            ' · is the driver'
          )}
        </p>
      ) : null}
      {/* C-PLACA-CRUZADA: la matrícula que leyó la IA en la foto de la placa y en el registro. */}
      {d.placa ? (
        <p
          className="kyc-doc-ia"
          data-color={
            d.placa.estado === 'distinta' ? 'rojo' : d.placa.estado === 'dudosa' ? 'ambar' : 'verde'
          }
        >
          <span className="suave">{idioma === 'es' ? 'Placa leída' : 'Plate read'}:</span>{' '}
          <strong data-testid={`placa-${d.clave}`}>{d.placa.placa}</strong>
          {d.placa.estado === 'igual'
            ? idioma === 'es'
              ? ' · coincide'
              : ' · matches'
            : d.placa.estado === 'distinta'
              ? idioma === 'es'
                ? ` · no coincide con ${d.placa.contra}`
                : ` · does not match ${d.placa.contra}`
              : d.placa.estado === 'dudosa'
                ? idioma === 'es'
                  ? ` · lectura dudosa: compárala con ${d.placa.contra}`
                  : ` · unclear reading: compare it with ${d.placa.contra}`
                : ''}
        </p>
      ) : d.clave === 'foto_placa' || d.clave === 'registro' ? (
        <p className="kyc-doc-ia">
          <span className="suave">
            {idioma === 'es'
              ? 'La placa todavía no se ha leído en esta foto.'
              : 'The plate has not been read in this photo yet.'}
          </span>
          {d.accion?.tipo === 'vehiculo_doc' && !zona ? (
            <>
              {' '}
              <button
                type="button"
                className="boton secundario chico"
                onClick={() => void leerPlacaKyc(d.accion as { vehiculoId: string; docId: string })}
              >
                {idioma === 'es' ? 'Leer la placa' : 'Read the plate'}
              </button>
            </>
          ) : null}
        </p>
      ) : null}
      {cara ? (
        // C-FICHA-CABECERA: lo que hizo la comprobación con la cara, como antes: «Comparó la cara con
        // el documento: misma persona».
        <p className="kyc-doc-ia" data-color={cara.tono === 'hecho' ? 'verde' : 'ambar'}>
          <span className="suave">{t.comparoCara}:</span>{' '}
          <strong data-testid="doc-cara-comparacion">
            {deTabla(enIdioma(T_VERIFICACIONES, idioma).caras, cara.resultado)}
          </strong>
        </p>
      ) : null}
      {pidiendo ? (
        <div className="kyc-doc-pedir" role="group" aria-label={t.pedir}>
          <div className="kyc-motivos">
            {motivos.map((m) => (
              <button
                key={m}
                type="button"
                className={`kyc-motivo${motivo === m ? ' activo' : ''}`}
                aria-pressed={motivo === m}
                onClick={() => setMotivo(m)}
              >
                {m}
              </button>
            ))}
          </div>
          <label className="campo">
            <span>{t.motivo}</span>
            <textarea
              rows={2}
              maxLength={200}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
          </label>
          {/* Un permiso opcional del camión nunca para su trabajo: no se ofrece «no trabajar hasta». */}
          {permiso ? null : (
            <label className="kyc-bloquear">
              <input
                type="checkbox"
                checked={bloquear}
                onChange={(e) => setBloquear(e.target.checked)}
                data-testid={`pedir-bloquear-${d.clave}`}
              />{' '}
              <span>
                <strong>{t.bloquearHasta}</strong> <span className="suave">{t.bloquearAyuda}</span>
              </span>
            </label>
          )}
          <div className="fila-botones">
            <button
              type="button"
              className="boton"
              disabled={ocupado}
              onClick={() => {
                if (motivo.trim().length < 3) {
                  setError(t.faltaMotivo);
                  return;
                }
                void hacer(async () => {
                  await pedirDeNuevo(motivo.trim(), bloquear);
                  setPidiendo(false);
                  setMotivo('');
                  setBloquear(false);
                });
              }}
              data-testid={`pedir-enviar-${d.clave}`}
            >
              {t.enviarPedido}
            </button>
            <button
              type="button"
              className="boton terciario"
              onClick={() => {
                setPidiendo(false);
                setError('');
              }}
            >
              {t.cancelar}
            </button>
          </div>
        </div>
      ) : quitando ? (
        <div className="kyc-doc-pedir" role="group" aria-label={t.quitarPausa}>
          <label className="campo">
            <span>{t.quitarPausaMotivo}</span>
            <textarea
              rows={2}
              maxLength={200}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              data-testid={`quitar-pausa-motivo-${d.clave}`}
            />
          </label>
          <div className="fila-botones">
            <button
              type="button"
              className="boton"
              disabled={ocupado}
              onClick={() => {
                if (motivo.trim().length < 3) {
                  setError(t.faltaMotivo);
                  return;
                }
                void hacer(async () => {
                  await resolverPedido('quitar-pausa', motivo.trim());
                  setQuitando(false);
                  setMotivo('');
                });
              }}
              data-testid={`quitar-pausa-enviar-${d.clave}`}
            >
              {t.quitarPausaEnviar}
            </button>
            <button
              type="button"
              className="boton terciario"
              onClick={() => {
                setQuitando(false);
                setError('');
              }}
            >
              {t.cancelar}
            </button>
          </div>
        </div>
      ) : puedeAprobar || puedePedir || puedeAprobarPedida || puedeQuitarPausa ? (
        <div className="fila-botones">
          {puedeAprobarPedida ? (
            <button
              type="button"
              className="boton exito"
              disabled={ocupado}
              onClick={() => {
                if (!window.confirm(t.aprobarPedidaConfirmar)) return;
                void hacer(() => resolverPedido('aprobar'));
              }}
              data-testid={`aprobar-pedida-${d.clave}`}
            >
              {t.aprobarPedida}
            </button>
          ) : null}
          {puedeQuitarPausa ? (
            <button
              type="button"
              className="boton secundario"
              disabled={ocupado}
              onClick={() => setQuitando(true)}
              data-testid={`quitar-pausa-${d.clave}`}
            >
              {t.quitarPausa}
            </button>
          ) : null}
          {puedeAprobar && permiso?.pideFecha ? (
            <label className="campo">
              <span>
                {idioma === 'es'
                  ? 'Vence el (como dice el documento)'
                  : 'Expires on (as the document says)'}
              </span>
              <input
                type="date"
                value={vence}
                onChange={(e) => setVence(e.target.value)}
                data-testid={`permiso-vence-${permiso.docId}`}
              />
            </label>
          ) : null}
          {puedeAprobar ? (
            <button
              type="button"
              className="boton exito"
              disabled={ocupado}
              onClick={() => void hacer(() => aprobar(permiso?.pideFecha ? vence : undefined))}
              data-testid={`aprobar-${d.clave}`}
            >
              {permiso?.esFoto ? t.publicarFoto : t.aprobar}
            </button>
          ) : null}
          {puedePedir ? (
            <button
              type="button"
              className="boton secundario"
              disabled={ocupado}
              onClick={() => setPidiendo(true)}
              data-testid={`pedir-${d.clave}`}
            >
              {permiso?.esFoto ? t.otraFoto : t.pedir}
            </button>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <FotoGrande foto={grande} cerrar={() => setGrande(null)} idioma={idioma} />
    </li>
  );
}
