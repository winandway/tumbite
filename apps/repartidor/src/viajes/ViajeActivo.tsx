import { ZoomViaje, useZoomViaje } from './ZoomViaje';
import { cabeElZoom, chatEnFila, hojaEnSuTope, topeDeLaHoja } from './escudoLibre';
import { CuentaTarifa } from './CuentaTarifa';
import { EmergenciaViaje } from './EmergenciaViaje';
import { type TerceroOferta, textosTercero } from './tercero';
import { comoLlegar } from '../comoLlegar';
import {
  AccionFija,
  AccionFijaEnLinea,
  ZonaAccionFija,
  useRegistroAccionFija,
} from '../piezas/AccionFija';
import {
  type CierreViaje,
  cierreConRespuesta,
  empezarCierre,
  efectivoDelRechazo,
  cierreConEfectivoNoPagado,
  hayQueCobrarEfectivo,
  salidaTrasEfectivo,
  esCobroDevuelto,
  sinImporteConfirmado,
} from './cierreViaje';
import { EntregarRecibo } from './EntregarRecibo';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Image, Platform, Pressable, View } from 'react-native';
import {
  ErrorApi,
  conCorte,
  type Idioma,
  type DestinoCambiado,
  type RecogidaCambiada,
  desgloseCancelacion,
  type MontoEnMano as Monto,
  type Referencia,
  enIdioma,
  esPagoACelular,
  formatearMonto,
  nombreFormaPago,
  INTENTOS_CODIGO_SIN_SENAL,
  type LecturaPaso,
  type PasoGuardado,
  RADIO_DESTINO_VIAJE_M,
  codigoCoincide,
  textosSinSenal,
  esPasoGuardable,
  metrosDeLectura,
  radioConPrecision,
  textoPasoGuardado,
  pasoDeParada,
  marcaDeParada,
  seReintenta,
  llego as estaEn,
  METROS_LLEGUE_LEJOS,
  metrosEntre,
  textoDistanciaLlegada,
  umbralInicioLejos,
  textoLocal,
  usaMillas,
} from '@tumbite/compartido';
import {
  type FinPaso,
  completarLectura,
  guardarPaso,
  leerFila,
  pasoConRespaldo,
  anotarDevueltos,
  cuentaDelPaso,
  registrarCobroTerminal,
  fijarViajeEnPantalla,
  quitarPaso,
  revisarGuardado,
} from './pasosSinSenal';
import { lecturaAlInstante } from './lecturaAlInstante';
import { useSinRed } from '../estadoRed';
import { TEXTOS_FUNDADOR } from '../fundador/textos';
import * as ImagePicker from 'expo-image-picker';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import {
  Boton,
  C,
  ChatPedido,
  COLOR,
  Deslizador,
  confirmarConSistema,
  MontoEnMano,
  AnchoDriver,
  BarraPasosDriver,
  BotonDriver,
  HojaDriver,
  Modal,
  Icono,
  TarjetaChatViaje,
  type UltimoMensajeViaje,
  DK,
  EtiquetaServicioDriver,
  TituloPasoDriver,
  achicarFotoEvidencia,
  fotoConCamara,
  Text,
} from '@tumbite/movil';

/** C-ENVIO-FOTO-ENTREGA: la cámara y los archivos para la pieza común de fotos. */
const CAMARA_ENTREGA = {
  pedirPermiso: () => ImagePicker.requestCameraPermissionsAsync(),
  tomar: () => ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.5 }),
};
const deArchivosEntrega = async () => {
  const r = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    quality: 0.5,
  });
  return r.canceled ? null : (r.assets[0] ?? null);
};
import { TEXTOS_VIAJE } from './textos';
import { type SectorDelPunto, rotuloDelPunto } from './sectorPunto';
import {
  DIBUJO_VEHICULO_CARGA,
  detalleCarga,
  esServicioConEnvio,
  etiquetaServicioViaje,
  textosActivoDe,
  textosOfertaDe,
} from './carga';
import { AvisoDestinoCambiado } from './AvisoDestinoCambiado';
import { AvisoRecogidaCambiada } from './AvisoRecogidaCambiada';
import { MapaViaje } from '../piezas/MapaViaje';
import {
  BotonHojaViaje,
  BotonNavegarMapa,
  BotonRedondoMapa,
  HUECO_LOGO_MAPA,
  HojaViaje,
  LetreroViaje,
  PantallaCodigo,
} from './PantallaViajeMapa';
import {
  encuadreDeEtapa,
  faltaParaVolverASeguir,
  metrosDeLinea,
  proximaManiobra,
  VUELTAS_EN_EL_LETRERO,
  recortarRuta,
  textoDistanciaNav,
  textoMinutosNav,
} from './navegacionLogica';
import { textosMapaViaje } from './textosMapa';
import { ViajeSinIniciar } from './ViajeSinIniciar';
import { useRodandoSinIniciar } from './recordatorioInicio';
import { type LlegadaDelViaje, estaSinIniciar, llegoLejosDelPunto } from './recordatorioLogica';
import { TarjetaRecogida } from '../piezas/FotosPuerta';
import { AsiSeVeElLugar, PreguntaPanico } from '@tumbite/movil';
import { LlamadaPorApp } from '@tumbite/movil/src/LlamadaPorApp';
import { type LlamadaAppDelViaje, opcionesDeLlamada } from '@tumbite/movil/src/llamadaApp';
import { textoOfertaConfianza } from './agendaFijos';
import { useRutaMapa } from './useRutaMapa';
// C-VOZ-BIENVENIDA: la voz que saluda y despide al pasajero (todo vive en ../voz/).
import { BotonVozViaje } from '../voz/BotonVozViaje';
import { avisarVozDelPaso } from '../voz/vozDelViaje';

type Api = {
  pedir<T>(
    metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    ruta: string,
    cuerpo?: unknown,
    extra?: { cabeceras?: Record<string, string> },
  ): Promise<T>;
  subirFoto(foto: Blob, ruta?: string): Promise<{ url: string }>;
};

/** Lo que manda GET /datos/conductor/operaciones/actual. */
export type ViajeConductor = {
  id: string;
  estado: 'asignado' | 'conductor_llego' | 'en_curso' | string;
  /** «moto», «carro», «envios», «carga» o «motocarga». */
  servicio_id?: string;
  /** C-CARGA: el vehículo que pidió el cliente (pickup, van, camion_350…) y cuántos ayudantes. */
  categoria?: string | null;
  ayudantes?: number | null;
  /** C-CARGA-REFRIGERADA: temperatura y mercancía de la carga en frío. */
  frio_rango?: string | null;
  frio_mercancia?: string | null;
  /** C-ENVIOS: el paquete de un envío (qué es y para quién) y si ya tiene su foto. */
  paquete_descripcion?: string | null;
  paquete_destinatario?: string | null;
  /** C-ENVIO-A-NOMBRE-DE: a nombre de quién está la compra (lo que se dice en la tienda). */
  paquete_a_nombre_de?: string | null;
  paquete_foto?: number | null;
  origen_direccion: string;
  destino_direccion: string;
  /** C-SECTOR-EN-OFERTA: la ciudad y el sector de cada punto (del punto del mapa, por el servidor). */
  origen_sector?: SectorDelPunto;
  destino_sector?: SectorDelPunto;
  paradas_sector?: SectorDelPunto[];
  origen_lat: number;
  origen_lng: number;
  destino_lat: number;
  destino_lng: number;
  metodo_pago: string;
  segundos_esperando: number | null;
  /** Cuándo llegó el conductor (hora del servidor, UTC). */
  llego_en: string | null;
  espera_gratis_s: number;
  /** C-INICIO-IMPOSIBLE-DE-OLVIDAR: dónde marcó «Llegué» y si fue lejos del punto. */
  acuerdo?: { ausencia: number; asignacion: string; aceptado: number; cierre: number } | null;
  llegada?: LlegadaDelViaje | null;
  intentos_pin_quedan: number;
  /** C-PIN-CON-SALIDA: el pasajero confirmó «Ya estoy con mi conductor»: se empieza sin código. */
  abordaje_confirmado?: boolean;
  /** C-CHAT-VIAJE-LLEGA: lo que no ha visto del chat y el último mensaje. */
  mensajesSinLeer?: number;
  ultimoMensaje?: UltimoMensajeViaje | null;
  /** C-MOTO-CIUDAD: 0 si en esta ciudad (u hora) el viaje empieza sin código. */
  pin_requerido?: number;
  /** C-VIAJE-SIN-SENAL: la huella del código del pasajero y del PIN de entrega (nunca el código). */
  codigo_huella?: string | null;
  entrega_huella?: string | null;
  total: number | null;
  moneda: string | null;
  pasajero: string;
  /** C-VOZ-BIENVENIDA: en qué idioma saluda la voz (el de la app del pasajero). */
  voz_idioma?: 'es' | 'en' | null;
  /** C-CUPON-DIVOOX: lo que cobra en mano y lo que le paga Divoox por el regalo del pasajero. */
  cobrar_en_mano?: number | null;
  regalo_divoox?: number;
  /** C-SALDO-CLIENTE: lo que el pasajero paga con su Saldo Divoox (Divoox te lo paga). */
  saldo_divoox?: number;
  /** C-PROMO-CONDUCTOR-FUNDADOR: lo que invita él en esta carrera (0 si no es invitada). */
  invitada_fundador?: number;
  /** C-QUIEN-PAGA-VIAJES: la tarifa de servicio del pasajero y la comisión entera apartada. */
  tarifa_servicio?: number;
  comision_divoox?: number;
  /** C-BS-REFERENCIA: el equivalente en bolívares (solo informativo). */
  referencia?: Referencia | null;
  /** C-BS-EN-MANO: lo que cobra en mano en dólares y en bolívares con la tasa fijada del viaje. */
  en_mano?: Monto | null;
  /** C-PAGO-DIVIDIDO: cuánto por Pago Móvil y cuánto en efectivo, y si ya confirmó el efectivo. */
  partes?: { pagoMovil: Monto | null; efectivo: Monto | null } | null;
  efectivo_confirmado?: 'recibido' | 'no_recibido' | null;
  /** C-PRECIO-ZONA: 1 = el viaje va con precio de la zona (no se saltan paradas). */
  precio_zona?: number;
  /** C-VIAJE-PARADAS: las paradas del viaje, en orden, con su estado y su espera. */
  paradas?: {
    orden: number;
    lat: number;
    lng: number;
    direccion: string;
    estado: 'pendiente' | 'en_parada' | 'visitada';
    esperaS: number | null;
    /** Cuándo llegó a la parada (hora del servidor, UTC). */
    llegoEn?: string | null;
  }[];
  espera_parada_gratis_s?: number;
  /** C-CAMBIAR-DESTINO: el último cambio de destino que hizo el pasajero (la franja del aviso). */
  destino_cambiado?: DestinoCambiado | null;
  /** C-MOVER-RECOGIDA: el último cambio de recogida del pasajero y si hay «Llamar» (número oculto). */
  recogida_cambiada?: RecogidaCambiada | null;
  llamada_oculta?: boolean;
  /** C-LLAMADA-APP: «Llamar por la app» (por internet, sin números) y la llamada que está sonando. */
  llamada_app?: LlamadaAppDelViaje;
  /** C-VIAJES-FIJOS: el nombre del menor que se recoge (pide su PIN) y si sale de un viaje fijo. */
  menor_nombre?: string | null;
  viaje_fijo?: number | boolean | null;
  /** C-VIAJE-TERCERO: el viaje es para otra persona; quién lo pidió (paga) y si ya se cobró. */
  paraOtro?: TerceroOferta | null;
  pide_nombre?: string | null;
  efectivo_cobrado?: boolean;
  pago_movil_estado?: 'recibido' | 'no_recibido' | null;
};

/** Lo que devuelve el servidor al cerrar un viaje (el cobro final). */
export type RespuestaCierre = {
  /** C-VIAJE-SIN-SENAL: el cierre se guardó sin conexión (todavía no hay respuesta del servidor). */
  sinSenal?: boolean;
  totalFinal?: number | null;
  /** C-AJUSTE-CON-NOMBRE: cuánto del total es una cancelación anterior del pasajero (de Divoox). */
  deudaAnterior?: number;
  cobrarEnMano?: number | null;
  regaloDivoox?: number;
  /** C-PROMO-CONDUCTOR-FUNDADOR: lo que invitó él al terminar. */
  invitadaFundador?: number;
  saldoDivoox?: number;
  /** C-REGALO-VIAJE-REAL: el regalo quedó en revisión del equipo; todavía no se acredita. */
  regaloEnRevision?: boolean;
  saldoEnRevision?: boolean;
  cobroEnRevision?: boolean;
  referencia?: Referencia | null;
  enMano?: Monto | null;
  /** C-CIERRE-REPETIDO-COMPLETO: en un reintento, lo que paga Divoox viene aparte. */
  pagoDivoox?: Omit<RespuestaCierre, 'pagoDivoox' | 'sinSenal'>;
};

/** Una clave nueva por acción: el servidor no repite nada si la app reintenta. */
/**
 * C-CODIGO-A-LA-VISTA: los intentos con los que empieza un código (los mismos que
 * `INTENTOS_PIN_MAXIMOS` del servidor). Con menos, ya hubo un error: el aviso dice cuántos quedan.
 */
const INTENTOS_PIN_DE_FABRICA = 5;

/** Lo que ocupan los botones redondos (48) sobre la hoja mientras espera, con su aire. */
const ALTO_BOTONES_ESPERA = 48 + 24;

const clave = () => `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
/** C-VIAJE-SIN-SENAL: la hora del teléfono al deslizar un paso. */
const ahoraMs = () => Date.now();

const reloj = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

/**
 * C-VIAJE-MAPA-COMPLETO: ¿la pantalla de este viaje es el mapa a pantalla completa? Sí mientras va a
 * recoger, espera o lleva; no en el cierre («Viaje terminado») ni si el viaje ya se cerró sin señal.
 * El inicio la usa para no envolverla en su desplazable y esconder la barra de abajo.
 */
export function viajeEnMapa(
  viaje: Pick<ViajeConductor, 'id' | 'estado'>,
  cierre: { respondido?: boolean; viaje: { id: string } } | null | undefined,
): boolean {
  if (cierre?.respondido && cierre.viaje.id === viaje.id) return false;
  return ['asignado', 'conductor_llego', 'en_curso'].includes(viaje.estado);
}

type CierrePuesto = CierreViaje<ViajeConductor, RespuestaCierre>;

/**
 * El viaje de Moto en curso del conductor (M4), paso a paso como Uber Driver: ir a recoger con
 * navegación y «Llegué»; esperar con la cuenta de la espera gratis y el código
 * del pasajero para iniciar; llevarlo y terminar; y al final cuánto cobra en efectivo. Cada
 * regla la hace cumplir el servidor (C-VIAJE-PASOS-REALES): aquí se muestra su respuesta.
 */
export function ViajeActivo({
  api,
  idioma,
  viaje,
  alCambiar,
  cierre = null,
  alCierre = () => undefined,
  yo = null,
  curso = null,
  abrirChat = 0,
  sinSenal,
  avisos = null,
  avisoBateria = null,
  alModoMapa,
  pais = null,
  paisLlamada = pais,
}: {
  api: Api;
  idioma: Idioma;
  viaje: ViajeConductor;
  /** C-DISTANCIA-POR-PAIS: el país de la zona del conductor decide millas o kilómetros. */
  pais?: string | null;
  /** El país guardado en el teléfono: el número de emergencias se sabe aunque no haya señal. */
  paisLlamada?: string | null;
  alCambiar: () => void;
  /**
   * C-CIERRE-VIAJE-QUEDA: el cierre de este viaje («Viaje terminado» / «Envío entregado»). Vive en
   * el inicio para sobrevivir a que el sondeo deje de ver el viaje o a que esta pantalla se vuelva a
   * montar (ver `cierreViaje.ts`). `alCierre` lo guarda, lo completa o lo suelta (`null`).
   */
  cierre?: CierreViaje<ViajeConductor, RespuestaCierre> | null;
  alCierre?: (c: CierrePuesto | null | ((c: CierrePuesto | null) => CierrePuesto | null)) => void;
  /** C-MAPA-VIAJE-DRIVER: dónde está el conductor (para dibujarlo en el mapa del viaje). */
  yo?: { lat: number; lng: number } | null;
  /** C-MAPA-SIGUE-AL-CONDUCTOR: lo que dice el GPS (hacia dónde va y a qué velocidad). */
  curso?: { rumbo: number | null; velocidad: number | null } | null;
  /** C-CHAT-VIAJE-LLEGA: cada vez que se toca un aviso de mensaje cambia y el chat se abre. */
  abrirChat?: number;
  /** C-SERVICIOS-CONECTADOS: «Estás llevando…» y lo que quedó en pausa; van en los detalles. */
  avisos?: ReactNode;
  avisoBateria?: ReactNode;
  /**
   * C-VIAJE-MAPA-COMPLETO: avisa al inicio si la pantalla está en modo mapa (la hoja corta): ahí la
   * barra de abajo se esconde para que el mapa ocupe todo. Con los detalles abiertos, vuelve.
   */
  alModoMapa?: (enMapa: boolean) => void;
  /**
   * C-VIAJE-SIN-SENAL: cuántos pasos de este viaje esperan señal, la lectura del GPS de ahora (con
   * su hora y su precisión) y el aviso al inicio de que la fila cambió.
   */
  sinSenal?: {
    pendientes: number;
    tomarLectura: () => Promise<LecturaPaso | null>;
    alGuardar: (fila: PasoGuardado[]) => void;
  };
}) {
  const textos = enIdioma(TEXTOS_VIAJE, idioma);
  // C-ENVIO-TEXTOS: en un envío cada botón habla del paquete y de quien envía; C-CARGA: en una
  // carga, de la carga (mismo ciclo del envío: foto al recoger y PIN de quien recibe).
  const t = textosActivoDe(textos, viaje.servicio_id);
  const [enAcuerdo, procesarAcuerdo] = useState(false);
  async function sinRecogida() {
    const a = viaje.acuerdo;
    if (!a || enAcuerdo) return;
    const es = idioma === 'es',
      acepto = !a.aceptado;
    if (
      acepto &&
      !(await confirmarConSistema(
        es
          ? '¿Confirmas que no hubo viaje? Solo se cerrará sin cargo si ambos lo solicitan y se cumplen las condiciones de seguridad.'
          : 'No ride took place? Closing without charge requires both requests and safety checks.',
        es ? 'Solicitar cierre' : 'Request closure',
        es ? 'Volver' : 'Back',
      ))
    )
      return;
    procesarAcuerdo(true);
    try {
      await api.pedir('POST', '/datos/conductor/operaciones/' + viaje.id + '/sin-recogida', {
        acepto,
        asignacion: a.asignacion,
      });
      alCambiar();
    } catch (x) {
      setError(x instanceof Error ? x.message : String(x));
    } finally {
      procesarAcuerdo(false);
    }
  }
  const [pin, setPin] = useState('');
  // C-PANICO-PREGUNTA: el caso abierto por el botón, para preguntarle «¿Estás bien?».
  const [panico, setPanico] = useState<{ id: string; numero: string } | null>(null);
  // C-MOVER-RECOGIDA: lo que respondió «Llamar al pasajero».
  const [avisoLlamada, setAvisoLlamada] = useState('');
  // C-CASCO-POR-HECHO (17 dic 2026, Richard): el casco del pasajero se da por hecho; ya no se confirma.
  const enMoto = viaje.servicio_id === 'moto' || !viaje.servicio_id;
  const esEnvio = esServicioConEnvio(viaje.servicio_id);
  const carga = detalleCarga(
    {
      servicio: viaje.servicio_id,
      categoria: viaje.categoria,
      ayudantes: viaje.ayudantes,
      frio:
        viaje.frio_rango && viaje.frio_mercancia
          ? { rango: viaje.frio_rango, mercancia: viaje.frio_mercancia }
          : null,
    },
    idioma,
  );
  const dibujoCarga = carga ? DIBUJO_VEHICULO_CARGA.get(carga.vehiculo) : undefined;
  const [pinEntrega, setPinEntrega] = useState('');
  const [subiendoFoto, setSubiendoFoto] = useState(false);
  // C-VIAJE-SIN-SENAL: los textos, lo último que se guardó sin conexión, la foto del paquete que
  // espera señal y los intentos del código hechos sin conexión.
  const ts = textosSinSenal(idioma);
  // C-VIAJE-SIN-SENAL-COMPLETO: sin internet ahora mismo (aunque todavía no haya un paso guardado).
  const sinRed = useSinRed();
  const [avisoGuardado, setAvisoGuardado] = useState('');
  const [fotoLocal, setFotoLocal] = useState<string | null>(null);
  const [intentosSinSenal, setIntentosSinSenal] = useState(0);
  /** Un fallo de conexión nunca se le muestra al conductor como un error suyo. */
  const mensajeDe = (x: unknown) =>
    x instanceof ErrorApi ? (x.sinConexion ? ts.sinSenalAhora : x.message) : String(x);
  /** C-ENVIOS: la foto del paquete al recogerlo, antes de salir. */
  async function fotoPaquete() {
    setError('');
    const permiso = await ImagePicker.requestCameraPermissionsAsync();
    if (!permiso.granted) return setError(t.permisoCamara);
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.5 });
    const foto = r.canceled ? null : r.assets[0];
    if (!foto) return;
    setSubiendoFoto(true);
    try {
      // C-FOTO-EVIDENCIA-LIVIANA: achicada en el teléfono antes de subir.
      const achicada = await achicarFotoEvidencia(foto, manipulateAsync, SaveFormat.JPEG);
      try {
        const blob = await (await fetch(achicada)).blob();
        await api.subirFoto(blob, `/datos/conductor/operaciones/${viaje.id}/foto-paquete`);
        alCambiar();
      } catch (x) {
        // C-VIAJE-SIN-SENAL: sin conexión la foto se queda en el teléfono y sale con la recogida.
        if (!(x instanceof ErrorApi && x.sinConexion)) throw x;
        setFotoLocal(achicada);
        setAvisoGuardado(ts.fotoGuardada);
      }
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setSubiendoFoto(false);
    }
  }
  /**
   * C-ENVIO-FOTO-ENTREGA: la foto OPCIONAL al entregar, además del PIN, por la pieza común que pregunta
   * «Tomar foto» o «Subir desde archivos» (C-CAMARA-EN-TODA-SUBIDA).
   */
  const [fotoEntregaLista, setFotoEntregaLista] = useState(false);
  // C-CHAT-VIAJE: mensajes con el pasajero mientras el viaje está activo.
  const [verChat, setVerChat] = useState(abrirChat > 0);
  // Un aviso de mensaje tocado con el viaje ya abierto también abre el chat.
  const [abrirVisto, setAbrirVisto] = useState(abrirChat);
  // C-VIAJE-MAPA-COMPLETO: la hoja de abajo, corta sobre el mapa o abierta con todos los detalles.
  const [hojaAbierta, setHojaAbierta] = useState(abrirChat > 0);
  if (abrirChat !== abrirVisto) {
    setAbrirVisto(abrirChat);
    if (abrirChat > 0) {
      setVerChat(true);
      setHojaAbierta(true);
    }
  }
  const tm = textosMapaViaje(idioma);
  // C-LLAMAR-UN-TOQUE: el teléfono redondo del mapa le pide a la pieza de llamar que abra su lista.
  const [pedirLlamada, setPedirLlamada] = useState(0);
  const formasDeLlamar = opcionesDeLlamada(viaje.llamada_app);
  const accionHoja = useRegistroAccionFija();
  // El mapa sigue al conductor hasta que lo mueve con el dedo. C-MAPA-VUELVE-A-SEGUIR: a los pocos
  // segundos sin tocarlo vuelve solo, y también al regresar a la app (de Google Maps, de una llamada);
  // «Centrar» lo retoma sin esperar.
  const [siguiendo, setSiguiendo] = useState(true);
  const { ajusteZoom, ajustar } = useZoomViaje();
  const [toqueMapa, setToqueMapa] = useState(0);
  useEffect(() => {
    if (siguiendo) return;
    const reloj = setTimeout(
      () => setSiguiendo(true),
      faltaParaVolverASeguir(toqueMapa, Date.now()),
    );
    return () => clearTimeout(reloj);
  }, [siguiendo, toqueMapa]);
  useEffect(() => {
    const alVolver = AppState.addEventListener('change', (e) => {
      if (e === 'active') setSiguiendo(true);
    });
    return () => alVolver.remove();
  }, []);
  const [altoPantalla, setAltoPantalla] = useState<number | null>(null);
  const [altoLetrero, setAltoLetrero] = useState(116);
  const [altoHoja, setAltoHoja] = useState(250);
  const [codigoAbierto, setCodigoAbierto] = useState(false);
  const [verSeguridad, setVerSeguridad] = useState(false);
  const [soltando, setSoltando] = useState<{ base: string; motivo: string | null } | null>(null);
  // Al cambiar de etapa (llegó, empezó, terminó): vuelve el mapa, centrado, y se cierra el código.
  const [estadoVisto, setEstadoVisto] = useState(viaje.estado);
  if (estadoVisto !== viaje.estado) {
    setEstadoVisto(viaje.estado);
    setCodigoAbierto(false);
    setHojaAbierta(false);
    setSiguiendo(true);
  }
  const enMapa = viajeEnMapa(viaje, cierre);
  useEffect(() => {
    alModoMapa?.(enMapa && !hojaAbierta);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `alModoMapa` es estable (un setState).
  }, [enMapa, hojaAbierta]);
  useEffect(
    () => () => alModoMapa?.(false),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al salir de la pantalla.
    [],
  );
  async function fotoEntrega() {
    setError('');
    const foto = await fotoConCamara(idioma, CAMARA_ENTREGA, deArchivosEntrega);
    if (!foto) return;
    setSubiendoFoto(true);
    try {
      // C-FOTO-EVIDENCIA-LIVIANA: achicada en el teléfono antes de subir.
      const blob = await (
        await fetch(await achicarFotoEvidencia(foto, manipulateAsync, SaveFormat.JPEG))
      ).blob();
      await api.subirFoto(
        blob,
        `/datos/conductor/operaciones/${viaje.id}/foto-paquete?momento=entrega`,
      );
      setFotoEntregaLista(true);
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setSubiendoFoto(false);
    }
  }
  // C-VIAJE-SIN-PIN: solo el viaje de un menor lleva código. Para otra persona ya no (26 dic 2026): se
  // pide únicamente si el servidor dice que ESE viaje nació con uno.
  const conCodigo = Number(viaje.pin_requerido) === 1 || Boolean(viaje.menor_nombre);
  // C-PIN-MATA-MAPA (8 dic 2026): lejos del punto (un campus o una residencia que no deja entrar),
  // el PIN del pasajero basta para empezar; el mapa ya no bloquea. Se abre con el botón o cuando el
  // servidor dice que está lejos. Los envíos no: llevan la foto del paquete al recoger.
  const [conPinLejos, setConPinLejos] = useState(false);
  const pinLejos = conCodigo && conPinLejos && !esEnvio;
  // C-PIN-CON-SALIDA (20 dic 2026): si el pasajero confirmó en su app que va con este conductor, el
  // código ya no se pide: se desliza y empieza.
  const abordaje = conCodigo && viaje.abordaje_confirmado === true && !esEnvio;
  const pidePin = (conCodigo || pinLejos) && !abordaje;
  // C-VIAJE-SIN-PIN (21 dic 2026, orden de Richard): sin código, el botón dice lo que el conductor
  // confirma al deslizar: «Ya tengo al pasajero · Iniciar viaje».
  const sinCodigo = !esEnvio && !conCodigo && !pinLejos;
  const [error, setError] = useState('');
  // C-VIAJE-PARADAS: «Saltar parada» pide un segundo toque.
  const [saltar, setSaltar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  // C-VIAJE-DESTINO-TOLERANTE: lejos del destino, el servidor pregunta si el pasajero se bajó antes.
  const [preguntaBajoAntes, setPreguntaBajoAntes] = useState(false);
  // M7 y C-CIERRE-VIAJE-QUEDA: lo que cobra al terminar (precio fijo + espera + lo que el pasajero
  // debía), tal como lo devolvió el servidor al cerrar; vive en el cierre del inicio.
  const respuestaCierre = cierre?.viaje.id === viaje.id ? cierre.respuesta : null;
  const respuesta = respuestaCierre?.pagoDivoox
    ? { ...respuestaCierre, ...respuestaCierre.pagoDivoox }
    : respuestaCierre;
  const totalFinal = respuesta?.cobrarEnMano ?? null;
  const regaloFinal = respuesta?.regaloDivoox ?? null;
  // C-CUPON-DIVOOX: «Cobra X · Divoox te paga Y». Sin regalo, X es el precio de siempre.
  const enMano = viaje.cobrar_en_mano ?? viaje.total;
  // C-SALDO-CLIENTE: lo que Divoox le paga suma el regalo y el Saldo Divoox del pasajero.
  const saldoDivoox = respuesta ? (respuesta.saldoDivoox ?? 0) : (viaje.saldo_divoox ?? 0);
  const regaloDivoox = (regaloFinal ?? (respuesta ? 0 : (viaje.regalo_divoox ?? 0))) + saldoDivoox;
  // Lo que se cobra en mano (o nada, si todo lo pagó Divoox): efectivo, a celular o con saldo.
  const cobraEnManoMetodo =
    viaje.metodo_pago === 'efectivo' ||
    viaje.metodo_pago === 'saldo' ||
    esPagoACelular(viaje.metodo_pago);
  // C-PRECIO-PROTAGONISTA: lo que paga Divoox por el regalo, aparte y en verde (nunca mezclado con
  // lo que cobra en mano).
  // C-REGALO-VIAJE-REAL: si el regalo quedó en revisión, no se promete en verde: se dice que se revisa.
  const pagoEnRevision = respuesta?.saldoEnRevision === true || respuesta?.cobroEnRevision === true;
  const enRevision = respuesta?.regaloEnRevision === true || pagoEnRevision;
  const tituloRevision = respuesta?.saldoEnRevision ? t.pagoEnRevision : t.regaloEnRevision;
  const lineaRegalo = enRevision ? (
    <View
      testID="viaje-regalo-en-revision"
      accessible
      style={{ backgroundColor: COLOR.avisoSuave, borderRadius: 10, padding: 10, gap: 2 }}
    >
      <Text style={{ color: COLOR.aviso, fontWeight: '800', fontSize: 17 }}>
        {respuesta?.cobroEnRevision ? t.pagoEnRevision : tituloRevision}
      </Text>
      <Text style={{ color: COLOR.aviso, fontSize: 13 }}>{t.regaloEnRevisionAyuda}</Text>
    </View>
  ) : regaloDivoox > 0 ? (
    <View
      testID="viaje-divoox-paga"
      accessible
      style={{ backgroundColor: COLOR.exitoSuave, borderRadius: 10, padding: 10, gap: 2 }}
    >
      <Text style={{ color: C.exito, fontWeight: '800', fontSize: 17 }}>
        {t.divooxPagaCorto.replace(
          '{monto}',
          formatearMonto(regaloDivoox, viaje.moneda ?? 'USD', idioma),
        )}
      </Text>
      <Text style={{ color: C.exito, fontSize: 13 }}>
        {saldoDivoox > 0 ? t.divooxPagaSaldoAyuda : t.divooxPagaAyuda}
      </Text>
    </View>
  ) : null;
  // C-PROMO-CONDUCTOR-FUNDADOR: la primera carrera de un cliente nuevo la invita él (no es un pago de
  // Divoox: va aparte, sin verde de ganancia). Solo se sabe después de aceptar.
  const invitada = respuesta?.invitadaFundador ?? viaje.invitada_fundador ?? 0;
  /** Lo que la oferta decía que ponía Divoox. Antes de la respuesta del servidor no se promete. */
  const divooxConocido = (viaje.regalo_divoox ?? 0) + (viaje.saldo_divoox ?? 0);
  // C-CIERRE-REPETIDO-COMPLETO: el servidor confirmó lo de mano y no dijo nada de lo demás.
  const divooxSinDecir =
    respuesta != null &&
    !respuesta.sinSenal &&
    respuesta.saldoDivoox === undefined &&
    respuesta.regaloDivoox === undefined &&
    divooxConocido > 0;
  const tf = enIdioma(TEXTOS_FUNDADOR, idioma);
  const lineaInvitada =
    invitada > 0 ? (
      <View
        testID="viaje-invitada-fundador"
        accessible
        style={{ borderWidth: 1, borderColor: '#2a2a2a', borderRadius: 10, padding: 10, gap: 2 }}
      >
        <Text style={{ color: C.secundario, fontWeight: '800', fontSize: 16 }}>
          {tf.invitasLinea(formatearMonto(invitada, viaje.moneda ?? 'USD', idioma))}
        </Text>
        <Text style={{ color: '#666B73', fontSize: 13 }}>{tf.invitasAyuda}</Text>
      </View>
    ) : null;
  // C-PAGO-A-CELULAR: pago móvil (Venezuela), Yape y Plin (Perú) llegan al celular del conductor y
  // él confirma a mano. `medioCelular` es el nombre que se pinta cuando no es pago móvil.
  const aCelular = esPagoACelular(viaje.metodo_pago);
  const medioCelular =
    aCelular && viaje.metodo_pago !== 'pago_movil'
      ? nombreFormaPago(viaje.metodo_pago, idioma)
      : null;
  /** La etiqueta de lo que cobra en mano: con regalo, «Cobra al pasajero» (la diferencia). */
  const etiquetaCobro =
    regaloDivoox > 0 || invitada > 0
      ? t.cobraAlPasajero
      : medioCelular
        ? t.cobraCelular(medioCelular)
        : viaje.metodo_pago === 'pago_movil'
          ? t.cobraPagoMovil
          : t.cobra;
  const referenciaFinal = respuesta?.referencia ?? null;
  const enManoFinal = respuesta?.enMano ?? null;
  // C-BS-EN-MANO: lo que cobra en mano (con regalo, la diferencia) en dólares y en bolívares. Una app
  // con un servidor viejo (sin `en_mano`) arma el monto en dólares con el equivalente de siempre.
  const idiomaCorto = idioma === 'en' ? 'en' : 'es';
  const enMillas = usaMillas(pais, idioma);
  // Mientras no haya respuesta de cierre vale lo que dice el viaje (el pago móvil se confirma ANTES de
  // cerrar); con la respuesta manda ella, aunque no traiga bolívares: nunca la promesa vieja.
  const cobroEnMano = (alCerrar: boolean): Monto | null => {
    const final = alCerrar && respuesta != null;
    const deServidor = final ? enManoFinal : viaje.en_mano;
    if (deServidor) return deServidor;
    const monto = final ? (totalFinal ?? enMano) : enMano;
    if (monto == null) return null;
    const local = final ? referenciaFinal : viaje.referencia;
    return { monto, moneda: viaje.moneda ?? 'USD', local: local ?? null, sinTasa: false };
  };
  // Con tarjeta no se muestra: la autorización es solo por el viaje y esa deuda no se le cobra ahí.
  const desglose = cobraEnManoMetodo
    ? desgloseCancelacion(respuesta?.totalFinal, respuesta?.deudaAnterior, idiomaCorto)
    : null;
  const estrellas = cierre?.estrellas ?? 0;
  const setEstrellas = (n: number) => {
    if (cierre) alCierre({ ...cierre, estrellas: n });
  };
  /** M8: el conductor califica al pasajero (una vez); después vuelve al inicio. */
  async function calificarYSalir() {
    if (estrellas)
      await api
        .pedir('POST', `/datos/conductor/operaciones/${viaje.id}/calificar`, { estrellas })
        .catch(() => undefined);
    alCierre(null);
    alCambiar();
  }
  // La espera corre en la pantalla desde la hora de llegada que guardó el servidor.
  const [tic, setTic] = useState(() => Date.now());
  useEffect(() => {
    const r = setInterval(() => setTic(Date.now()), 1000);
    return () => clearInterval(r);
  }, []);
  const llegada = viaje.llego_en ? Date.parse(`${viaje.llego_en.replace(' ', 'T')}Z`) : null;
  const esperando =
    llegada == null
      ? (viaje.segundos_esperando ?? 0)
      : Math.max(0, Math.floor((tic - llegada) / 1000));
  const faltaConfirmar = viaje.llegada?.lejos && !viaje.llegada.enPunto;
  const pendienteLlegada =
    viaje.estado === 'conductor_llego' &&
    !esEnvio &&
    (faltaConfirmar || viaje.segundos_esperando === null);
  const avisoPendiente = !faltaConfirmar
    ? idioma === 'es'
      ? 'La espera está pausada por falta de ubicación. Si el pasajero ya subió, inicia el viaje.'
      : 'Waiting is paused while location is unavailable. If the rider is on board, start the trip.'
    : idioma === 'es'
      ? 'Acércate al punto o pide al pasajero que confirme. La espera está pausada.'
      : 'Move closer or ask the rider to confirm. Waiting is paused.';
  const quedaGratis = viaje.espera_gratis_s - esperando;
  const nombre = viaje.pasajero || t.pasajero;

  /** C-VIAJE-SIN-PIN: el mismo paso, para repetirlo con «Ya tengo al pasajero» tras la pregunta. */
  const repetirPaso = useRef<((nombrePaso: string, cuerpo?: unknown) => Promise<void>) | null>(
    null,
  );
  /** El último paso deslizado y el cierre a la vista: una respuesta tardía no pisa lo que vino después. */
  const ultimoPaso = useRef('');
  const cierreAhora = useRef(cierre);
  useEffect(() => {
    cierreAhora.current = cierre;
    return () => {
      cierreAhora.current = null;
    };
  }, [cierre]);
  /** Esta pantalla ya se fue: el conductor cambió de vista o ya lleva otro viaje. */
  const aLaVista = useRef(true);
  useEffect(() => {
    aLaVista.current = true;
    return () => {
      aLaVista.current = false;
    };
  }, []);
  useEffect(() => {
    fijarViajeEnPantalla(viaje.id, idioma);
  }, [viaje.id, idioma]);
  const paso = useCallback(
    async (nombrePaso: string, cuerpo: unknown = {}, final?: 'terminado' | 'no_show') => {
      setEnviando(true);
      setError('');
      setAvisoGuardado('');
      // C-VIAJE-SIN-SENAL: la hora de ESTE momento, por si no hay conexión.
      const titular = cuentaDelPaso();
      const hechoEn = ahoraMs();
      const llave = clave();
      ultimoPaso.current = llave;
      // C-CIERRE-VIAJE-QUEDA: el cierre se guarda en el inicio ANTES de mandar el paso final; si el
      // sondeo deja de ver el viaje antes de la respuesta, el inicio no lo suelta.
      const enCierre = final ? empezarCierre<ViajeConductor, RespuestaCierre>(viaje, final) : null;
      if (enCierre) alCierre(enCierre);
      // C-VIAJE-PARADAS: qué parada es, aunque el servidor las numere de nuevo mientras no hay señal.
      const enLaParada = pasoDeParada(nombrePaso);
      const marca = enLaParada ? marcaDeParada(viaje.paradas, enLaParada.orden) : null;
      const datos: Record<string, unknown> = {
        ...((cuerpo ?? {}) as Record<string, unknown>),
        ...(marca ? { parada: marca } : {}),
      };
      const mandar = () =>
        api.pedir<RespuestaCierre>(
          'POST',
          `/datos/conductor/operaciones/${viaje.id}/${nombrePaso}`,
          datos,
          { cabeceras: { 'idempotency-key': llave } },
        );
      /** La lectura del inicio, con tope: nada antes de guardar el paso puede esperar sin fin. */
      const lecturaDelInicio = async () =>
        sinSenal ? conCorte(() => sinSenal.tomarLectura(), 1_000).catch(() => null) : null;
      const lecturaAntes = await lecturaDelInicio();
      // La lectura es la que se tomó para ESTE paso. Si el GPS todavía no contestó, la última que tiene
      // el teléfono; nunca la del paso anterior, que era en otro sitio.
      const lecturaInicial = sinSenal ? lecturaAlInstante() : Promise.resolve(null);
      const lecturaDeEstePaso = async () => {
        const l = await lecturaDelInicio();
        return l && l !== lecturaAntes ? l : lecturaInicial;
      };

      // C-VIAJE-SIN-SENAL: sin conexión (o sin respuesta a tiempo) el paso no se pierde ni se le
      // devuelve al conductor: queda guardado con su lectura y la pantalla sigue. Sale solo.
      /**
       * Lo que la pantalla comprueba sin servidor. Devuelve qué lo frena: un mensaje, un código mal
       * escrito o la pregunta del destino (null: el paso está bien).
       */
      const revisar = (
        lectura: LecturaPaso | null,
      ): { mensaje: string; codigoMal?: boolean } | 'preguntar' | null => {
        // El código se comprueba aquí mismo con su huella (el servidor lo vuelve a comparar).
        const escrito =
          nombrePaso === 'iniciar' && typeof datos.pin === 'string'
            ? { codigo: datos.pin, huella: viaje.codigo_huella, uso: 'recogida' as const }
            : nombrePaso === 'terminar' && typeof datos.pinEntrega === 'string'
              ? { codigo: datos.pinEntrega, huella: viaje.entrega_huella, uso: 'entrega' as const }
              : null;
        if (escrito) {
          if (intentosSinSenal >= INTENTOS_CODIGO_SIN_SENAL) return { mensaje: ts.codigoTope };
          if (codigoCoincide(escrito.huella, viaje.id, escrito.codigo, escrito.uso) === false)
            return {
              mensaje: escrito.uso === 'entrega' ? ts.codigoEntregaMal : ts.codigoMal,
              codigoMal: true,
            };
        }
        // C-ENVIOS: la foto del paquete se toma igual (la cámara no necesita señal).
        if (nombrePaso === 'iniciar' && esEnvio && !viaje.paquete_foto && !fotoLocal)
          return { mensaje: ts.fotoAntes };
        // C-VIAJE-PARADAS: lejos de la parada, lo mismo que diría el servidor.
        if (enLaParada?.accion === 'llegue' && lectura) {
          const punto = viaje.paradas?.find((q) => q.orden === enLaParada.orden) ?? null;
          if (!estaEn(lectura, punto)) return { mensaje: ts.paradaLejos };
        }
        // C-VIAJE-DESTINO-TOLERANTE: lejos del destino, la misma pregunta de siempre, aquí.
        if (nombrePaso === 'terminar' && datos.fueraDestino === 'preguntar') {
          const metros = metrosDeLectura(lectura, {
            lat: viaje.destino_lat,
            lng: viaje.destino_lng,
          });
          if (
            metros != null &&
            metros > radioConPrecision(RADIO_DESTINO_VIAJE_M, lectura?.precisionM)
          )
            return 'preguntar';
        }
        return null;
      };

      const guardarYSeguir = async () => {
        if (!sinSenal || !esPasoGuardable(nombrePaso)) return;
        const lectura = await lecturaDeEstePaso();
        const freno = revisar(lectura);
        if (freno) {
          await quitarPaso(llave).catch((x: unknown) =>
            console.warn('sin señal: el paso frenado sigue en la fila', x),
          );
          if (final) alCierre(null);
          if (freno === 'preguntar') return setPreguntaBajoAntes(true);
          if (freno.codigoMal) setIntentosSinSenal((n) => n + 1);
          return setError(freno.mensaje);
        }
        const fila = await guardarPaso({
          operacionId: viaje.id,
          paso: nombrePaso,
          cuerpo: datos,
          clave: llave,
          hechoEn,
          lectura,
          ...(nombrePaso === 'iniciar' && fotoLocal ? { fotoUri: fotoLocal } : {}),
        });
        sinSenal.alGuardar(fila);
        avisarVozDelPaso(nombrePaso, final, viaje, idioma);
        setAvisoGuardado(textoPasoGuardado(nombrePaso, idioma === 'en' ? 'en' : 'es'));
        // El cierre se pinta con lo que la app ya sabe; el monto final llega con la señal.
        if (enCierre) alCierre(cierreConRespuesta(enCierre, { sinSenal: true }));
      };

      const seguirSinRespuesta = () =>
        guardarYSeguir().catch((y: unknown) => {
          // El teléfono no dejó guardar: se dice y el deslizador queda listo para repetir.
          console.warn('sin señal: el paso no se pudo guardar', y);
          if (final) alCierre(null);
          setError(ts.sinSenalAhora);
        });

      /**
       * C-RECHAZO-NO-SE-PIERDE: la pantalla de este viaje ya no está. El rechazo se dice igual, por el
       * aviso del inicio, y se suelta el cierre de ESTE viaje (si el puesto es de otro, se queda).
       */
      const rechazadoSinPantalla = (x: unknown) => {
        if (final) alCierre((c) => (c?.viaje.id === viaje.id ? null : c));
        if (esPasoGuardable(nombrePaso))
          void anotarDevueltos([
            { paso: nombrePaso, operacionId: viaje.id, mensaje: mensajeDe(x) },
          ]).catch((y: unknown) => console.warn('sin señal: el rechazo no se pudo anotar', y));
      };

      /** El servidor contestó que no: el paso no se hizo. */
      const rechazado = (x: unknown) => {
        if (!aLaVista.current) {
          rechazadoSinPantalla(x);
          return alCambiar();
        }
        // El cierre se suelta y vuelve el viaje en curso (o el inicio).
        if (final) alCierre(null);
        if (x instanceof ErrorApi && x.campo === 'confirmar_fuera_destino') {
          setPreguntaBajoAntes(true);
          return;
        }
        if (conCodigo && x instanceof ErrorApi && x.datos?.codigo === 'PIN_PARA_INICIAR')
          setConPinLejos(true);
        // C-VIAJE-SIN-PIN: lejos del punto (más de 1 km) y sin código, se pregunta si el pasajero
        // ya va en el vehículo; con el sí, el servidor empieza (y, si el precio cambia, el pasajero
        // lo acepta en su app).
        if (
          x instanceof ErrorApi &&
          x.datos?.codigo === 'CONFIRMAR_LEJOS' &&
          nombrePaso === 'iniciar' &&
          !(cuerpo as { conPasajero?: boolean } | null)?.conPasajero
        ) {
          const q = t.confirmarLejos(umbralInicioLejos(idiomaCorto, pais));
          // La pregunta no deja el deslizador «ocupado»: si nadie la contesta, se puede volver a deslizar.
          void confirmarConSistema(q.pregunta, q.si, q.no).then((si) => {
            if (si)
              return repetirPaso.current?.('iniciar', { ...(cuerpo as object), conPasajero: true });
            setError(mensajeDe(x));
            alCambiar();
          });
          return;
        }
        // C-VIAJE-MAPA-COMPLETO: y se abre la pantalla del código.
        if (conCodigo && x instanceof ErrorApi && x.datos?.codigo === 'PIN_PARA_INICIAR')
          setCodigoAbierto(true);
        setError(mensajeDe(x));
        // C-CODIGO-A-LA-VISTA: tras un código equivocado se relee el viaje (los intentos que quedan).
        if (!final) alCambiar();
      };

      /** C-PASO-GUARDADO-ANTES: la pantalla ya siguió y el envío directo contestó después. */
      const contestoDespues = async (fin: FinPaso<RespuestaCierre>) => {
        if (fin.tipo === 'error' && seReintenta(fin.x)) {
          // Sigue en la fila y sale sola; si el GPS contestó mientras tanto, con su lectura.
          const l = await lecturaDelInicio();
          if (l && l !== lecturaAntes && ultimoPaso.current === llave)
            await completarLectura(llave, l);
          return;
        }
        // Contestó mientras la pantalla lo volvía a guardar: ya no tiene que salir.
        await quitarPaso(llave).catch((x: unknown) =>
          console.warn('sin señal: el paso contestado sigue en la fila', x),
        );
        // C-FILA-DANADA: si el teléfono no deja leer la fila, la respuesta se muestra igual.
        const quedan = await leerFila().catch((x: unknown) => {
          console.warn('sin señal: la fila no se pudo leer tras la respuesta', x);
          return null;
        });
        if (quedan) sinSenal?.alGuardar(quedan);
        if (fin.tipo === 'error' && esCobroDevuelto(nombrePaso, fin.x)) return alCambiar();
        if (!aLaVista.current) {
          if (fin.tipo === 'error') rechazadoSinPantalla(fin.x);
          return alCambiar();
        }
        // Ya deslizó otro paso: igual se le dice que este no valió.
        if (ultimoPaso.current !== llave) {
          if (fin.tipo === 'error') setError(mensajeDe(fin.x));
        } else {
          setAvisoGuardado('');
          if (fin.tipo === 'error') rechazado(fin.x);
          else if (enCierre && cierreAhora.current)
            alCierre({
              ...cierreConRespuesta(enCierre, fin.r ?? {}),
              estrellas: cierreAhora.current.estrellas,
            });
        }
        if (!enCierre || !cierreAhora.current || fin.tipo === 'error') alCambiar();
      };

      try {
        let r: RespuestaCierre;
        if (sinSenal && esPasoGuardable(nombrePaso)) {
          // C-PASO-GUARDADO-ANTES (23 dic 2026, T6): guardado en el teléfono antes de salir a la red.
          // Lo que la pantalla todavía no comprobó (o ya sabe que está mal) queda marcado: si la app se
          // cierra ahí, no sale solo sin la pregunta o sin la foto.
          const faltaLectura =
            enLaParada?.accion === 'llegue' ||
            (nombrePaso === 'terminar' && datos.fueraDestino === 'preguntar');
          const sinRevisar = faltaLectura || revisar(null) !== null;
          const salida = pasoConRespaldo<RespuestaCierre>(
            {
              operacionId: viaje.id,
              paso: nombrePaso,
              cuerpo: datos,
              clave: llave,
              hechoEn,
              lectura: null,
              ...(sinRevisar ? { sinRevisar } : {}),
              ...(nombrePaso === 'iniciar' && fotoLocal ? { fotoUri: fotoLocal } : {}),
            },
            mandar,
          );
          void lecturaInicial
            .then((l) => revisarGuardado(llave, l, revisar(l) === null))
            .catch((x: unknown) => console.warn('sin señal: la lectura no se pudo guardar', x));
          const fin = await salida;
          if (fin.tipo === 'demorado' || fin.tipo === 'enFila') {
            // A los 8 segundos el deslizador se suelta, pase lo que pase con lo que sigue.
            if (fin.tipo === 'demorado') setEnviando(false);
            await seguirSinRespuesta();
            if (fin.tipo === 'demorado')
              void fin.sigue
                .then(contestoDespues)
                .catch((x: unknown) => console.warn('sin señal: la respuesta tardía falló', x));
            return;
          }
          if (fin.tipo === 'error') throw fin.x;
          r = fin.r;
        } else r = await mandar();
        // C-CUPON-DIVOOX: lo que cobra en mano ya descuenta el regalo que paga Divoox.
        if (enCierre) alCierre(cierreConRespuesta(enCierre, r ?? {}));
        else alCambiar();
        avisarVozDelPaso(nombrePaso, final, viaje, idioma);
      } catch (x) {
        if (esCobroDevuelto(nombrePaso, x)) {
          if (!sinSenal)
            await registrarCobroTerminal(viaje.id, mensajeDe(x), titular, efectivoDelRechazo(x));
          return alCambiar();
        }
        if (sinSenal && esPasoGuardable(nombrePaso) && x instanceof ErrorApi && x.sinConexion)
          await seguirSinRespuesta();
        else {
          // El servidor contestó (ocupado, un fallo suyo, la sesión): se le dice y él lo repite. Si el
          // paso se quedara en la fila, los siguientes del viaje esperarían detrás.
          await quitarPaso(llave).catch((y: unknown) =>
            console.warn('sin señal: el paso contestado sigue en la fila', y),
          );
          rechazado(x);
        }
      } finally {
        if (ultimoPaso.current === llave) setEnviando(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `ts` y `mensajeDe` salen del idioma.
    [api, viaje, alCambiar, alCierre, sinSenal, fotoLocal, intentosSinSenal, esEnvio, idioma],
  );
  useEffect(() => {
    repetirPaso.current = paso;
  }, [paso]);

  // C-PAGO-DIVIDIDO: el pasajero paga una parte por Pago Móvil y el resto en efectivo; el
  // conductor ve las dos y confirma cada una.
  const dividido = Boolean(viaje.partes?.pagoMovil && viaje.partes.efectivo);
  // Lo que se confirma por Pago Móvil: dividido, solo su parte; si no, todo lo que va en mano.
  const montoPagoMovil =
    dividido && viaje.partes?.pagoMovil ? viaje.partes.pagoMovil : cobroEnMano(true);
  const [efectivo, setEfectivo] = useState<'recibido' | 'no_recibido' | null>(
    viaje.efectivo_confirmado ?? null,
  );
  async function confirmarEfectivo(recibido: boolean) {
    setError('');
    try {
      const r = await api.pedir<{ estado: 'recibido' | 'no_recibido' }>(
        'POST',
        `/datos/conductor/operaciones/${viaje.id}/efectivo`,
        { recibido },
      );
      setEfectivo(r.estado);
    } catch (x) {
      setError(mensajeDe(x));
    }
  }
  // C-COBRO-EFECTIVO-CLARO: la respuesta a «¿te pagó?» al cerrar un viaje en efectivo.
  const [trasEfectivo, setTrasEfectivo] = useState<'anotado' | 'fallo' | null>(
    cierre?.efectivoNoPagado && cierre.viaje.id === viaje.id ? 'anotado' : null,
  );
  const [anotando, setAnotando] = useState<'si' | 'no' | null>(null);
  async function responderEfectivo(recibido: boolean) {
    if (anotando) return;
    setAnotando(recibido ? 'si' : 'no');
    const envio = api
      .pedir('POST', `/datos/conductor/operaciones/${viaje.id}/efectivo`, { recibido })
      .then(
        () => false,
        (x: unknown) => {
          console.warn('viaje: no se pudo anotar el efectivo', x);
          return true;
        },
      );
    // «Ya me pagó» no espera al internet: se anota por detrás y el conductor sigue.
    const sigue = salidaTrasEfectivo(recibido, recibido ? false : await envio);
    if (sigue === 'salir') await calificarYSalir();
    else {
      setTrasEfectivo(sigue);
      if (sigue === 'anotado') alCierre((c) => cierreConEfectivoNoPagado(c, viaje.id));
    }
    setAnotando(null);
  }
  // C-PAGO-MOVIL-VIAJE: lo que el conductor ya confirmó del pago móvil (en esta pantalla). En un
  // viaje para otra persona se confirma ANTES de que suba (C-VIAJE-TERCERO), así que se recuerda.
  const [pagoMovil, setPagoMovil] = useState<'recibido' | 'no_recibido' | null>(
    viaje.paraOtro ? (viaje.pago_movil_estado ?? null) : null,
  );
  // C-VIAJE-TERCERO: en efectivo, «Cobré en efectivo» (a quien pidió) antes de empezar.
  const tercero = viaje.paraOtro ?? null;
  const tt = textosTercero(idioma);
  const pide = viaje.pide_nombre ?? '';
  const [cobre, setCobre] = useState(Boolean(viaje.efectivo_cobrado));
  const antesDeSubir = viaje.estado === 'asignado' || viaje.estado === 'conductor_llego';
  // C-RUTA-AL-PASAJERO (17 dic 2026): la línea por las calles hasta donde va, lista al aceptar. Va
  // antes de cualquier salida anticipada de este componente (es un gancho).
  // C-INICIO-IMPOSIBLE-DE-OLVIDAR: entre «Llegué» e «Iniciar» no hay mapa de manejo ni ruta (ni se pide).
  const sinIniciar = estaSinIniciar(viaje.estado, esEnvio);
  const rodandoSinIniciar = useRodandoSinIniciar();
  const paradasRuta = viaje.paradas ?? [];
  const rutaCalles = useRutaMapa({
    api,
    viajeId: viaje.id,
    estado: viaje.estado,
    indiceParada:
      viaje.estado === 'en_curso' ? paradasRuta.findIndex((p) => p.estado !== 'visitada') : -1,
    hayParadas: paradasRuta.length > 0,
    yo: sinIniciar ? null : yo,
  });
  const pagoListoTercero = !tercero
    ? true
    : tercero.cobrarEfectivo
      ? cobre
      : !aCelular || pagoMovil === 'recibido';
  async function confirmarPagoMovil(recibido: boolean) {
    setError('');
    try {
      const r = await api.pedir<{ estado: 'recibido' | 'no_recibido' | null }>(
        'POST',
        `/datos/conductor/operaciones/${viaje.id}/pago-movil`,
        { recibido },
      );
      setPagoMovil(r.estado);
    } catch (x) {
      // C-VIAJE-SIN-SENAL: sin conexión, «me llegó» antes de que suba no lo deja atrapado.
      if (x instanceof ErrorApi && x.sinConexion && recibido && antesDeSubir && sinSenal) {
        setPagoMovil('recibido');
        return;
      }
      setError(mensajeDe(x));
    }
  }

  const franjaGuardado = (
    <View
      testID="viaje-guardado-sin-senal"
      accessible
      accessibilityRole="alert"
      style={{ backgroundColor: COLOR.avisoSuave, borderRadius: 10, padding: 12, gap: 2 }}
    >
      <Text style={{ color: COLOR.aviso, fontWeight: '800', fontSize: 16 }}>
        {ts.guardadoTitulo}
      </Text>
      <Text style={{ color: COLOR.aviso, fontSize: 13 }}>{ts.guardadoTexto}</Text>
    </View>
  );
  /**
   * C-CIERRE-SIN-PROMESA: sin señal, el conductor igual tiene que saber cuánto cobrar. Lo que se sabe
   * se enseña «Por confirmar»; lo que depende del servidor (saldo, regalo, invitación) no se promete.
   */
  const parteAjena = divooxConocido > 0 || (viaje.invitada_fundador ?? 0) > 0;
  const montoSinSenal = parteAjena && viaje.cobrar_en_mano == null ? null : cobroEnMano(false);
  // C-VIAJE-TERCERO: ya se lo pagaron antes de que la persona subiera; nunca se pide dos veces.
  const yaCobrado =
    tercero != null && (tercero.cobrarEfectivo ? cobre : aCelular && pagoMovil === 'recibido');
  const cobroPorConfirmar = !cobraEnManoMetodo ? null : yaCobrado ? (
    <Text
      testID="viaje-ya-cobrado"
      accessibilityRole="alert"
      style={{ color: DK.negro, fontWeight: '700', fontSize: 16 }}
    >
      {ts.yaCobraste}
    </Text>
  ) : montoSinSenal || parteAjena ? (
    <View
      testID="viaje-cobro-por-confirmar"
      accessibilityRole="alert"
      style={{ borderWidth: 1, borderColor: '#2a2a2a', borderRadius: 12, padding: 14, gap: 6 }}
    >
      <Text style={{ color: COLOR.aviso, fontWeight: '800', fontSize: 16 }}>{ts.porConfirmar}</Text>
      {montoSinSenal && montoSinSenal.monto > 0 ? (
        <MontoEnMano
          testID="viaje-cobro-por-confirmar-monto"
          monto={montoSinSenal}
          idioma={idiomaCorto}
          quien="conductor"
          etiqueta={parteAjena ? t.cobraAlPasajero : etiquetaCobro}
          color={C.exito}
          tamano="grande"
          copiable={aCelular}
        />
      ) : null}
      <Text style={{ color: DK.negro, fontSize: 15 }}>
        {!parteAjena
          ? ts.cobraEsto
          : !montoSinSenal
            ? ts.buscaSenal
            : montoSinSenal.monto > 0
              ? ts.cobraSoloParte
              : ts.noCobresTodavia}
      </Text>
    </View>
  ) : null;
  // El resumen y los detalles comparten la misma barrera de confirmación.
  const sinImporte = sinImporteConfirmado(cierre, viaje.id);
  if (sinImporte && !cierre?.respondido)
    return (
      <AnchoDriver estilo={{ padding: 18, paddingTop: 34 }}>
        <Text
          testID="cierre-confirmando"
          accessibilityRole="alert"
          style={{ color: DK.negro, fontWeight: '700', fontSize: 18 }}
        >
          {idiomaCorto === 'es'
            ? 'Confirmando el viaje. Espera antes de cobrar.'
            : 'Confirming the trip. Wait before collecting payment.'}
        </Text>
      </AnchoDriver>
    );
  // C-VIAJE-SIN-SENAL: el viaje ya se cerró en el teléfono y espera señal (sin el cierre a la vista).
  if ((viaje.estado === 'terminado' || viaje.estado === 'no_show') && cierre?.viaje.id !== viaje.id)
    return (
      <AnchoDriver estilo={{ padding: 18, paddingTop: 34, gap: 14 }}>
        {franjaGuardado}
        {viaje.estado === 'terminado' ? cobroPorConfirmar : null}
      </AnchoDriver>
    );

  const cobrarAhora = hayQueCobrarEfectivo({
    terminado: cierre?.final === 'terminado',
    conPasajero: !esEnvio,
    paraOtro: tercero !== null,
    enRevision,
    metodo: viaje.metodo_pago,
    monto: cobroEnMano(true)?.monto ?? 0,
    sinImporte,
    dividido,
    sinSenal: respuesta?.sinSenal === true,
  });
  /** Falta que conteste: la orden de cobrar en grande, sin la palomita de «ya está». */
  const pideEfectivo = cobrarAhora && trasEfectivo !== 'anotado';

  // C-CIERRE-VIAJE-QUEDA: con el cierre de este viaje ya respondido, la pantalla arranca en él (aunque
  // se haya vuelto a montar).
  if (cierre?.respondido && cierre.viaje.id === viaje.id)
    return (
      <AnchoDriver estilo={{ padding: 18, paddingTop: 34, gap: 14 }}>
        <View testID="viaje-cerrado" style={{ gap: 14 }}>
          {/* C-VIAJE-SIN-SENAL: cerrado sin conexión; el monto final se confirma al volver la señal. */}
          {respuesta?.sinSenal && (sinSenal?.pendientes ?? 0) > 0 ? (
            <>
              {franjaGuardado}
              {cobroPorConfirmar && cierre.final === 'terminado' ? null : (
                <Text style={{ color: '#666B73', fontSize: 13 }}>{ts.cobroAlVolver}</Text>
              )}
            </>
          ) : respuesta?.sinSenal ? (
            <Text testID="viaje-sin-senal-enviado" style={{ color: C.exito, fontWeight: '700' }}>
              {ts.enviado}
            </Text>
          ) : null}
          {/* C-REDISENO-DRIVER: el círculo verde con la palomita y el título centrado. */}
          {cierre.final === 'terminado' && !pideEfectivo ? (
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 32,
                backgroundColor: DK.verde,
                alignItems: 'center',
                justifyContent: 'center',
                alignSelf: 'center',
              }}
            >
              <Text style={{ color: '#fff', fontSize: 32, fontWeight: '700' }}>✓</Text>
            </View>
          ) : null}
          <Text
            accessibilityRole="header"
            style={{
              fontSize: pideEfectivo ? 16 : 21,
              fontWeight: '700',
              color: pideEfectivo ? '#666B73' : DK.negro,
              textAlign: 'center',
            }}
          >
            {cierre.final === 'terminado' ? t.terminado : t.noShow}
          </Text>
          {/* C-COBRO-EFECTIVO-CLARO: qué hacer ahora, antes que nada más. */}
          {pideEfectivo ? (
            <View testID="viaje-cobra-ahora" style={{ gap: 4 }}>
              <Text
                accessibilityRole="header"
                style={{ fontSize: 27, fontWeight: '800', color: DK.negro, textAlign: 'center' }}
              >
                {t.cobraAhora}
              </Text>
              <Text style={{ fontSize: 16, color: DK.negro, textAlign: 'center' }}>
                {t.cobraAhoraAyuda}
              </Text>
            </View>
          ) : null}
          {trasEfectivo ? (
            <Text
              testID="viaje-efectivo-aviso"
              accessibilityRole="alert"
              style={{ color: COLOR.aviso, fontWeight: '700', fontSize: 16, textAlign: 'center' }}
            >
              {trasEfectivo === 'anotado' ? t.noMePagoAviso : t.noMePagoFallo}
            </Text>
          ) : null}
          {sinImporte && respuesta?.sinSenal ? cobroPorConfirmar : null}
          {sinImporte && !respuesta?.sinSenal ? (
            <Text
              accessibilityRole="alert"
              style={{ color: COLOR.aviso, fontWeight: '700', fontSize: 16 }}
            >
              {enRevision
                ? t.pagoEnRevision
                : idiomaCorto === 'es'
                  ? 'Importe sin confirmar. Consulta a Soporte antes de cobrar.'
                  : 'Amount not confirmed. Contact Support before collecting payment.'}
            </Text>
          ) : null}
          {cierre.final === 'terminado' &&
          !sinImporte &&
          cobraEnManoMetodo &&
          totalFinal != null ? (
            <View
              testID="viaje-cobra-efectivo"
              style={{ borderWidth: 1, borderColor: '#2a2a2a', borderRadius: 12, padding: 14 }}
            >
              {(cobroEnMano(true)?.monto ?? 0) > 0 ? (
                <MontoEnMano
                  testID="viaje-cobra-monto"
                  monto={cobroEnMano(true)}
                  idioma={idiomaCorto}
                  quien="conductor"
                  etiqueta={etiquetaCobro}
                  color={C.exito}
                  tamano="grande"
                  copiable={aCelular}
                />
              ) : (
                // C-OFERTA-SIN-COBRO: el regalo cubrió todo; se dice en palabras, sin un cero grande.
                <Text
                  testID="viaje-cobra-sin-cobro"
                  style={{ fontSize: 16, fontWeight: '800', color: C.exito }}
                >
                  {enRevision || (regaloDivoox === 0 && invitada <= 0)
                    ? idiomaCorto === 'es'
                      ? 'No cobres en mano.'
                      : 'Do not collect cash.'
                    : regaloDivoox > 0
                      ? t.sinCobroEnMano
                      : tf.sinCobroInvitada}
                </Text>
              )}
              {lineaRegalo}
              {divooxSinDecir ? (
                <View
                  testID="viaje-parte-divoox-por-confirmar"
                  accessible
                  style={{
                    backgroundColor: COLOR.avisoSuave,
                    borderRadius: 10,
                    padding: 10,
                    gap: 2,
                  }}
                >
                  <Text style={{ color: COLOR.aviso, fontWeight: '800', fontSize: 16 }}>
                    {ts.parteDivoox.replace(
                      '{monto}',
                      formatearMonto(divooxConocido, viaje.moneda ?? 'USD', idioma),
                    )}
                  </Text>
                  <Text style={{ color: COLOR.aviso, fontSize: 13 }}>{ts.parteDivooxAyuda}</Text>
                </View>
              ) : null}
              {lineaInvitada}
              {!enRevision &&
              !divooxSinDecir &&
              saldoDivoox === 0 &&
              viaje.total != null &&
              totalFinal === viaje.total &&
              (respuesta?.totalFinal == null || respuesta.totalFinal === viaje.total) ? (
                <CuentaTarifa
                  testID="viaje-cierre-cuenta-tarifa"
                  total={viaje.total}
                  deDivoox={viaje.comision_divoox ?? 0}
                  tarifaServicio={viaje.tarifa_servicio ?? 0}
                  conRegalo={(viaje.regalo_divoox ?? 0) > 0}
                  moneda={viaje.moneda ?? 'USD'}
                  idioma={idiomaCorto}
                />
              ) : null}
            </View>
          ) : null}
          {cierre.final === 'terminado' && !sinImporte && !enRevision && desglose ? (
            // C-AJUSTE-CON-NOMBRE: de lo que cobra, qué parte es de Divoox.
            <View
              testID="viaje-cierre-cancelacion"
              style={{
                borderWidth: 1,
                borderColor: '#2a2a2a',
                borderRadius: 12,
                padding: 14,
                gap: 4,
              }}
            >
              <Text style={{ fontWeight: '800', color: DK.negro }}>{desglose.titulo}</Text>
              {desglose.lineas.map((l) => (
                <View
                  key={l.texto}
                  style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}
                >
                  <Text style={{ color: DK.negro, flex: 1 }}>{l.texto}</Text>
                  <Text style={{ color: DK.negro, fontWeight: '700' }}>
                    {formatearMonto(l.monto, viaje.moneda ?? 'USD', idioma)}
                  </Text>
                </View>
              ))}
              <Text style={{ color: '#666B73', fontSize: 13 }}>{desglose.ayuda}</Text>
            </View>
          ) : null}
          {cierre.final === 'terminado' ? (
            <View testID="viaje-calificar-pasajero" style={{ gap: 6, alignItems: 'center' }}>
              <Text style={{ fontWeight: '700', fontSize: 16, color: DK.negro }}>{t.califica}</Text>
              <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable
                    style={{ flexShrink: 1 }}
                    key={n}
                    onPress={() => setEstrellas(n)}
                    accessibilityRole="button"
                    accessibilityLabel={`${n} ${t.estrellas}`}
                    accessibilityState={{ selected: estrellas === n }}
                  >
                    <Text style={{ fontSize: 32, color: n <= estrellas ? DK.negro : '#C4C7CC' }}>
                      ★
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
          {/* C-RECIBO-VIAJE: el pasajero pide su recibo; el conductor se lo entrega con un código QR. */}
          {cierre.final === 'terminado' && !esEnvio && !respuesta?.sinSenal ? (
            <EntregarRecibo viajeId={viaje.id} />
          ) : null}
          {/* C-BOTON-SOBRE-BARRA: la acción principal de cada paso va fija sobre la barra de abajo. */}
          <AccionFija testID="accion-fija-viaje-listo">
            {pideEfectivo ? (
              <View style={{ gap: 8 }}>
                <BotonDriver
                  testID="viaje-efectivo-si"
                  texto={t.yaMePago}
                  alTocar={() => void responderEfectivo(true)}
                  cargando={anotando === 'si'}
                  variante="negro"
                />
                <BotonDriver
                  testID="viaje-efectivo-no"
                  texto={t.efectivoNo}
                  alTocar={() => void responderEfectivo(false)}
                  cargando={anotando === 'no'}
                  variante="borde"
                />
                {trasEfectivo === 'fallo' ? (
                  <BotonDriver
                    texto={t.listo}
                    alTocar={() => void calificarYSalir()}
                    variante="texto"
                  />
                ) : null}
              </View>
            ) : (
              <BotonDriver
                texto={t.listo}
                alTocar={() => void calificarYSalir()}
                variante="negro"
              />
            )}
          </AccionFija>
        </View>
      </AnchoDriver>
    );

  // C-VIAJE-PARADAS: con el viaje en curso, la parada que toca (en la que está o la que sigue).
  const paradas = viaje.paradas ?? [];
  const indiceParada =
    viaje.estado === 'en_curso' ? paradas.findIndex((p) => p.estado !== 'visitada') : -1;
  const parada = indiceParada >= 0 ? paradas.at(indiceParada) : undefined;
  const enParada = parada?.estado === 'en_parada';
  // La espera de la parada corre desde la hora de llegada que guardó el servidor.
  const llegadaParada =
    enParada && parada?.llegoEn ? Date.parse(`${parada.llegoEn.replace(' ', 'T')}Z`) : null;
  const esperaParada = !enParada
    ? 0
    : llegadaParada == null
      ? (parada?.esperaS ?? 0)
      : Math.max(0, Math.floor((tic - llegadaParada) / 1000));
  const quedaParada = (viaje.espera_parada_gratis_s ?? 120) - esperaParada;
  const titulo =
    viaje.estado === 'asignado'
      ? `${t.irARecoger} ${nombre}`
      : viaje.estado === 'conductor_llego'
        ? `${t.esperando} ${nombre}`
        : parada
          ? enParada
            ? t.enParada(indiceParada + 1)
            : t.irAParada(indiceParada + 1, paradas.length)
          : esEnvio
            ? `${t.llevandoPaquete} ${viaje.paquete_destinatario ?? ''}`.trim()
            : `${t.llevando} ${nombre}`;
  const direccion = parada
    ? parada.direccion
    : viaje.estado === 'en_curso'
      ? viaje.destino_direccion
      : viaje.origen_direccion;
  // C-SECTOR-EN-OFERTA: «Recoger: San Félix · El Tubo» / «Llevar: Puerto Ordaz · Alta Vista».
  const tOferta = textosOfertaDe(textos, viaje.servicio_id);
  const zonaDelPaso = parada
    ? rotuloDelPunto(
        `${tOferta.rotuloParada} ${parada.orden}`,
        viaje.paradas_sector?.at(indiceParada),
      )
    : viaje.estado === 'en_curso'
      ? rotuloDelPunto(tOferta.rotuloLlevar, viaje.destino_sector)
      : rotuloDelPunto(tOferta.rotuloRecoger, viaje.origen_sector);
  // Con la zona en grande, la calle va debajo, más pequeña.
  const estiloDireccion = zonaDelPaso
    ? { fontSize: 13, color: '#666B73' }
    : { fontWeight: '800' as const, color: C.secundario };
  const punto = parada
    ? { lat: parada.lat, lng: parada.lng }
    : viaje.estado === 'en_curso'
      ? { lat: viaje.destino_lat, lng: viaje.destino_lng }
      : { lat: viaje.origen_lat, lng: viaje.origen_lng };
  // C-LLEGUE-LEJOS-HONESTO: a cuántos metros está del punto de recogida (solo viajes de pasajeros).
  const metrosAlPunto = yo && !esEnvio ? metrosEntre(yo, punto) : null;
  const llegueLejosM =
    metrosAlPunto != null && metrosAlPunto > METROS_LLEGUE_LEJOS ? metrosAlPunto : null;
  // ───────── C-VIAJE-MAPA-COMPLETO: la pantalla del viaje es el mapa ─────────
  const tipoPunto = encuadreDeEtapa({
    estado: viaje.estado,
    origen: { lat: viaje.origen_lat, lng: viaje.origen_lng },
    destino: { lat: viaje.destino_lat, lng: viaje.destino_lng },
    parada: parada ? { lat: parada.lat, lng: parada.lng } : null,
  }).tipo;
  const enMovimiento = viaje.estado === 'asignado' || (viaje.estado === 'en_curso' && !enParada);
  // Lo que falta: por las calles si ya llegó la línea; si no, en línea recta.
  const restante = rutaCalles.linea ? recortarRuta(rutaCalles.linea, yo) : null;
  const metrosPorCalles = restante ? metrosDeLinea(restante) : null;
  // La línea por calles termina en la calle más cercana al punto, y el punto puede quedar adentro
  // (un aeropuerto, un conjunto): lo que falta nunca es menos que la recta hasta el punto.
  const metrosEnRecta = yo ? metrosEntre(yo, punto) : null;
  const metrosFaltan =
    metrosPorCalles != null && metrosEnRecta != null
      ? Math.max(metrosPorCalles, metrosEnRecta)
      : (metrosPorCalles ?? metrosEnRecta);
  const segundosFaltan =
    metrosPorCalles != null && rutaCalles.segundosPorMetro
      ? metrosPorCalles * rutaCalles.segundosPorMetro
      : null;
  // C-VIAJE-MAPA-COMPLETO: la flecha de «gira a la derecha» está construida y APAGADA
  // (VUELTAS_EN_EL_LETRERO). Apagada, el letrero dice a dónde va y cuánto falta, y solo avisa la llegada.
  const pasoCercano = enMovimiento ? proximaManiobra(restante) : null;
  // «Llegaste» solo dentro del mismo radio con que la app acepta terminar: si no, el letrero diría
  // «Llegaste al destino» y al deslizar saldría «todavía no estás en el destino» (visto el 20 dic).
  const llego =
    pasoCercano?.tipo === 'llegada' &&
    metrosEnRecta != null &&
    metrosEnRecta <= RADIO_DESTINO_VIAJE_M;
  const maniobra =
    pasoCercano?.tipo === 'llegada'
      ? llego
        ? pasoCercano
        : null
      : VUELTAS_EN_EL_LETRERO
        ? pasoCercano
        : null;
  const rotuloPunto =
    tipoPunto === 'recogida' ? tm.recogerEn : tipoPunto === 'parada' ? tm.paradaEn : tm.llevarA;
  // El letrero: con vuelta a la vista, la vuelta y debajo a dónde va; sin ella (iPhone, web o
  // mientras llega la línea), a dónde va en grande y la calle debajo. Nunca repite el título del paso.
  const tituloLetrero = !enMovimiento
    ? enParada
      ? tm.enLaParada
      : tm.enElPunto
    : !maniobra
      ? zonaDelPaso || rotuloPunto
      : maniobra.tipo === 'llegada'
        ? tipoPunto === 'recogida'
          ? tm.llegadaRecogida
          : tipoPunto === 'parada'
            ? tm.llegadaParada
            : tm.llegadaDestino
        : tm[maniobra.tipo];
  const conVuelta = enMovimiento && maniobra != null;
  const distanciaLetrero = !enMovimiento
    ? null
    : maniobra
      ? maniobra.tipo === 'llegada'
        ? null
        : textoDistanciaNav(maniobra.metros, idiomaCorto, enMillas)
      : metrosFaltan != null
        ? textoDistanciaNav(metrosFaltan, idiomaCorto, enMillas)
        : null;
  // El código: del pasajero (al llegar o lejos del punto) o el de entrega de un envío.
  const pideCodigoRecogida =
    (viaje.estado === 'conductor_llego' && pidePin) || (viaje.estado === 'asignado' && pinLejos);
  const pideCodigoEntrega = viaje.estado === 'en_curso' && esEnvio && !parada;
  const codigoALaVista = codigoAbierto && (pideCodigoRecogida || pideCodigoEntrega);
  // Lo que espera una respuesta suya dentro de los detalles: se avisa en la hoja corta.
  const pendiente =
    tercero && antesDeSubir && tercero.cobrarEfectivo && !cobre
      ? tm.pendienteCobro
      : (viaje.estado === 'en_curso' || (tercero && antesDeSubir)) && aCelular && !pagoMovil
        ? tm.pendientePago
        : viaje.estado === 'en_curso' && dividido && viaje.partes?.efectivo && !efectivo
          ? tm.pendientePago
          : null;
  // Lo que cobra en mano, en una línea verde de la hoja corta (el detalle completo va en la hoja).
  const montoEnMano = cobroEnMano(false);
  const localEnMano = montoEnMano?.local ?? null;
  const lineaCobro =
    cobraEnManoMetodo && enMano != null
      ? (montoEnMano?.monto ?? 0) > 0 && montoEnMano
        ? `${etiquetaCobro} ${formatearMonto(montoEnMano.monto, montoEnMano.moneda, idioma)}${
            localEnMano ? ` · ${textoLocal(localEnMano, idiomaCorto)}` : ''
          }`
        : t.sinCobroEnMano
      : viaje.total != null
        ? t.pagaConTarjeta
        : null;
  // C-ESCUDO-LIBRE: si no caben sin tapar el escudo de seguridad, ceden los − y +.
  const zoomCabe = cabeElZoom({
    altoPantalla,
    altoLetrero,
    altoHoja,
    huecoLogo: HUECO_LOGO_MAPA,
  });
  const conNavegar = viaje.estado !== 'conductor_llego' && !enParada;
  const conLlamada = formasDeLlamar.length > 0 || Boolean(viaje.llamada_oculta);
  // Sin mapa, siempre en fila; con mapa, solo si en columna taparían «Navegar».
  const botonesEnFila =
    sinIniciar ||
    chatEnFila({
      altoPantalla,
      altoLetrero,
      altoHoja,
      conNavegar,
      botones: 1 + (conLlamada ? 1 : 0) + (siguiendo ? 0 : 1),
    });
  const topeHoja = topeDeLaHoja({
    altoPantalla,
    altoLetrero: sinIniciar ? null : altoLetrero,
    conNavegar,
    huecoLogo: HUECO_LOGO_MAPA,
  });
  // C-PIN-CON-SALIDA: el pasajero confirmó desde su app; se empieza sin código. Va al final del resumen,
  // pegado al botón; con la hoja en su tope ese final queda escondido, y entonces va arriba.
  const avisoArriba = hojaEnSuTope(altoHoja, topeHoja);
  const avisoAbordaje =
    abordaje && (viaje.estado === 'conductor_llego' || viaje.estado === 'asignado') ? (
      <View
        testID="viaje-abordaje-confirmado"
        accessibilityRole="summary"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          borderWidth: 1.5,
          borderColor: '#1E7F43',
          borderRadius: 14,
          padding: 14,
          marginTop: avisoArriba ? 0 : -8,
          marginBottom: avisoArriba ? 0 : 8,
          backgroundColor: DK.blanco,
        }}
      >
        <Icono nombre="checkmark-circle" tamano={26} color="#1E7F43" />
        <Text style={{ flex: 1, color: '#1E7F43', fontWeight: '700', fontSize: 16 }}>
          {t.abordajeConfirmado}
        </Text>
      </View>
    ) : null;
  const accionDeLaHoja = <AccionFijaEnLinea registro={accionHoja} />;

  return (
    <ZonaAccionFija registro={accionHoja}>
      <View
        testID="viaje-activo"
        style={{ flex: 1, backgroundColor: sinIniciar ? DK.fondo : '#E9EEF5' }}
        onLayout={(ev) => setAltoPantalla(Math.round(ev.nativeEvent.layout.height))}
      >
        {sinIniciar ? (
          <ViajeSinIniciar
            t={tm}
            espera={pendienteLlegada ? '—' : reloj(quedaGratis > 0 ? quedaGratis : esperando)}
            esperaTexto={
              pendienteLlegada
                ? avisoPendiente
                : quedaGratis > 0
                  ? t.esperaGratis
                  : t.esperaTerminada
            }
            pasajero={nombre}
            direccion={direccion}
            zona={zonaDelPaso}
            rodando={rodandoSinIniciar}
            recogida={llegoLejosDelPunto(viaje, yo) ? punto : null}
            yo={yo}
            etiquetas={{ yo: t.mapaYo, punto: t.mapaRecogida }}
            abajo={altoHoja + ALTO_BOTONES_ESPERA}
          />
        ) : (
          <>
            {/* El mapa, de fondo y a pantalla completa: sigue al conductor y gira con él. */}
            <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
              <MapaViaje
                yo={yo}
                punto={punto}
                tipo={tipoPunto}
                ruta={rutaCalles.linea}
                metrosAlPunto={metrosFaltan}
                curso={curso}
                ajusteZoom={ajusteZoom}
                siguiendo={siguiendo}
                alSoltar={() => {
                  setToqueMapa(Date.now());
                  setSiguiendo(false);
                }}
                margen={{ arriba: altoLetrero, abajo: altoHoja }}
                etiquetas={{
                  yo: t.mapaYo,
                  punto: tipoPunto === 'recogida' ? t.mapaRecogida : t.mapaDestino,
                }}
              />
            </View>
            <LetreroViaje
              maniobra={enMovimiento ? (maniobra?.tipo ?? null) : 'llegada'}
              tiempo={
                enMovimiento && !conVuelta && segundosFaltan != null
                  ? textoMinutosNav(segundosFaltan)
                  : null
              }
              distancia={distanciaLetrero}
              titulo={tituloLetrero}
              rotulo={conVuelta && !zonaDelPaso ? rotuloPunto : ''}
              lugar={conVuelta ? zonaDelPaso || direccion || '' : direccion || ''}
              calle={conVuelta && zonaDelPaso ? direccion : null}
              alMedir={setAltoLetrero}
            />
          </>
        )}
        {/* Sobre el mapa: seguridad (pequeño, siempre a la vista), chat, llamada y centrar. */}
        {hojaAbierta ? null : (
          <View
            pointerEvents="box-none"
            style={{
              position: 'absolute',
              left: 12,
              right: 12,
              bottom: altoHoja + 12,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
            }}
          >
            {/* C-LOGO-DEL-MAPA-A-LA-VISTA: sube lo justo para no tapar el logo del mapa. */}
            <View style={{ marginBottom: sinIniciar ? 0 : HUECO_LOGO_MAPA }}>
              <BotonRedondoMapa
                icono="shield-checkmark-outline"
                etiqueta={tm.seguridad}
                alTocar={() => setVerSeguridad(true)}
                testID="viaje-seguridad"
              />
            </View>
            <View
              style={{
                alignItems: 'flex-end',
                gap: 10,
                // Sin mapa, en fila: la pantalla de la espera se queda con el alto.
                flexDirection: botonesEnFila ? 'row' : 'column',
              }}
            >
              {/* C-HOJA-MINIMA: el chat y la llamada flotan sobre el mapa, a la derecha (con la hoja
                  abierta están en la hoja). */}
              <BotonRedondoMapa
                icono="chatbubble-outline"
                etiqueta={tm.mensajes}
                globo={verChat ? 0 : (viaje.mensajesSinLeer ?? 0)}
                testID="viaje-abrir-chat"
                alTocar={() => {
                  setVerChat(true);
                  setHojaAbierta(true);
                }}
              />
              {conLlamada ? (
                <BotonRedondoMapa
                  icono="call-outline"
                  etiqueta={tm.llamar}
                  testID="viaje-abrir-llamada"
                  // C-LLAMAR-UN-TOQUE: un toque y sale la lista de formas de llamar (o llama, si solo
                  // hay la de la app). Solo con el número oculto abre la hoja, donde está ese botón.
                  alTocar={() =>
                    formasDeLlamar.length ? setPedirLlamada((n) => n + 1) : setHojaAbierta(true)
                  }
                />
              ) : null}
              {siguiendo || sinIniciar ? null : (
                <BotonRedondoMapa
                  icono="locate"
                  etiqueta={tm.centrar}
                  alTocar={() => setSiguiendo(true)}
                  testID="viaje-centrar"
                />
              )}
            </View>
          </View>
        )}
        {Platform.OS !== 'web' && !hojaAbierta && !sinIniciar && zoomCabe ? (
          <ZoomViaje
            arriba={altoLetrero}
            acercar={tm.acercar}
            alejar={tm.alejar}
            ajustar={(paso) => {
              setSiguiendo(true);
              ajustar(paso);
            }}
          />
        ) : null}
        {/* C-NAVEGAR-ARRIBA (21 dic 2026, Richard: «arriba le puede poner el botón de navegar»):
            «Navegar» va arriba a la derecha, bajo el letrero; abre Google Maps o Waze con el punto. */}
        {!hojaAbierta && viaje.estado !== 'conductor_llego' && !enParada ? (
          <View
            pointerEvents="box-none"
            style={{ position: 'absolute', right: 12, top: altoLetrero + 4 }}
          >
            <BotonNavegarMapa
              texto={tm.navegar}
              alTocar={() => void comoLlegar({ lat: punto.lat, lng: punto.lng }, idioma)}
            />
          </View>
        ) : null}
        <HojaViaje
          abierta={hojaAbierta}
          altoMaximo={topeHoja}
          alAlternar={() => setHojaAbierta((x) => !x)}
          etiquetaAlternar={
            !hojaAbierta ? tm.verDetalles : sinIniciar ? tm.ocultarDetalles : tm.verMapa
          }
          alMedir={(alto) => {
            if (!hojaAbierta) setAltoHoja(alto);
          }}
          accion={
            codigoALaVista ? null : (
              <View style={{ gap: 8 }}>
                {/* El paquete se fotografía antes de salir: es el paso a la vista, sin abrir nada. */}
                {esEnvio && viaje.estado === 'conductor_llego' ? (
                  <Boton
                    texto={viaje.paquete_foto || fotoLocal ? t.fotoPaqueteLista : t.fotoPaquete}
                    alTocar={() => void fotoPaquete()}
                    cargando={subiendoFoto}
                    secundario={Boolean(viaje.paquete_foto || fotoLocal)}
                  />
                ) : null}
                {accionDeLaHoja}
                {pideCodigoRecogida || pideCodigoEntrega ? (
                  <BotonDriver
                    testID={pideCodigoEntrega ? 'envio-escribir-codigo' : 'viaje-escribir-codigo'}
                    texto={pideCodigoEntrega ? tm.escribirCodigoEntrega : tm.escribirCodigo}
                    variante={
                      (pideCodigoEntrega ? pinEntrega : pin).length === 4 ? 'borde' : 'negro'
                    }
                    icono="keypad-outline"
                    alTocar={() => setCodigoAbierto(true)}
                  />
                ) : null}
              </View>
            )
          }
          resumen={
            <View style={{ gap: 8 }}>
              {avisoArriba ? avisoAbordaje : null}
              {!hojaAbierta ? avisoBateria : null}
              {avisoGuardado || (sinSenal?.pendientes ?? 0) > 0 || sinRed ? (
                <View
                  testID="viaje-sin-senal"
                  accessible
                  accessibilityRole="alert"
                  style={{ backgroundColor: COLOR.avisoSuave, borderRadius: 10, padding: 10 }}
                >
                  <Text style={{ color: COLOR.aviso, fontWeight: '700' }}>
                    {avisoGuardado || ts.franja}
                  </Text>
                </View>
              ) : null}
              {/* En un viaje de pasajeros el reloj va en grande, en «Viaje sin iniciar». */}
              {viaje.estado === 'conductor_llego' && esEnvio ? (
                <View
                  testID="viaje-espera"
                  style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}
                >
                  <Text style={{ fontSize: 26, fontWeight: '800', color: C.secundario }}>
                    {quedaGratis > 0 ? reloj(quedaGratis) : reloj(esperando)}
                  </Text>
                  <Text style={{ color: '#666B73', flex: 1 }} numberOfLines={1}>
                    {quedaGratis > 0 ? t.esperaGratis : t.esperaTerminada}
                  </Text>
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <TituloPasoDriver texto={titulo} testID="viaje-titulo" />
                </View>
                {/* C-VOZ-BIENVENIDA: la bocina va junto al título, sin robarle un renglón al viaje. */}
                <BotonVozViaje viaje={viaje} idioma={idioma} />
                {/* Con la hoja corta, el chat y la llamada flotan sobre el mapa (C-HOJA-MINIMA). */}
                {hojaAbierta ? (
                  <BotonHojaViaje
                    icono="chatbubble-outline"
                    etiqueta={tm.mensajes}
                    globo={verChat ? 0 : (viaje.mensajesSinLeer ?? 0)}
                    testID="viaje-abrir-chat"
                    alTocar={() => setVerChat(true)}
                  />
                ) : null}
              </View>
              {/* Con los detalles abiertos, el cobro completo está justo debajo: no se repite. */}
              {lineaCobro && !hojaAbierta ? (
                <Text
                  testID="viaje-cobro-corto"
                  style={{
                    alignSelf: 'flex-start',
                    backgroundColor: cobraEnManoMetodo ? COLOR.exitoSuave : '#F1F2F4',
                    color: cobraEnManoMetodo ? C.exito : C.secundario,
                    borderRadius: 8,
                    overflow: 'hidden',
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    fontWeight: '800',
                    fontSize: 17,
                  }}
                >
                  {lineaCobro}
                </Text>
              ) : null}
              {/* C-MOVER-RECOGIDA: el pasajero movió la recogida; el mapa, «Navegar» y «Llegué» ya van al
                  punto nuevo. Solo mientras va a buscarlo. */}
              {viaje.estado === 'asignado' ? (
                <AvisoRecogidaCambiada cambio={viaje.recogida_cambiada} idioma={idioma} />
              ) : null}
              {/* C-CAMBIAR-DESTINO: el pasajero cambió el destino; el mapa y «Navegar» ya van al nuevo. */}
              {['asignado', 'conductor_llego', 'en_curso'].includes(viaje.estado) ? (
                <AvisoDestinoCambiado
                  cambio={viaje.destino_cambiado}
                  moneda={viaje.moneda ?? 'USD'}
                  idioma={idioma}
                />
              ) : null}
              {esEnvio && viaje.paquete_descripcion ? (
                <Text numberOfLines={2} style={{ color: C.secundario, fontWeight: '700' }}>
                  {viaje.paquete_descripcion} · {t.para} {viaje.paquete_destinatario}
                </Text>
              ) : null}
              {/* C-CHAT-VIAJE-LLEGA: el mensaje nuevo del pasajero, a la vista sobre el mapa (no solo
                  un globo): tocarlo abre el chat. */}
              {!hojaAbierta && !verChat && (viaje.mensajesSinLeer ?? 0) > 0 ? (
                <TarjetaChatViaje
                  idioma={idioma}
                  sinLeer={viaje.mensajesSinLeer ?? 0}
                  ultimo={viaje.ultimoMensaje ?? null}
                  abierto={false}
                  alTocar={() => {
                    setVerChat(true);
                    setHojaAbierta(true);
                  }}
                />
              ) : null}
              {pendiente && !hojaAbierta ? (
                <Pressable
                  onPress={() => setHojaAbierta(true)}
                  accessibilityRole="button"
                  testID="viaje-pendiente"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    backgroundColor: COLOR.avisoSuave,
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    minHeight: 44,
                  }}
                >
                  <Text style={{ flex: 1, color: COLOR.aviso, fontWeight: '800' }}>
                    {pendiente}
                  </Text>
                  <Text style={{ color: COLOR.aviso, fontWeight: '800' }}>{tm.verDetalles}</Text>
                </Pressable>
              ) : null}
              {avisoArriba ? null : avisoAbordaje}
            </View>
          }
        >
          {hojaAbierta ? avisoBateria : null}
          {/* C-PRECIO-PROTAGONISTA: el precio, grande, en negrita y en verde, arriba en todos los pasos
            del viaje y del envío (ir a recoger, esperando, en curso y en cada parada). */}
          <View
            testID="viaje-precio"
            style={{
              borderWidth: 1,
              borderColor: '#2a2a2a',
              borderRadius: 16,
              padding: 16,
              gap: 10,
            }}
          >
            {dividido && viaje.partes?.pagoMovil && viaje.partes.efectivo ? (
              <View testID="viaje-partes" style={{ gap: 10 }}>
                <MontoEnMano
                  testID="viaje-parte-pago-movil"
                  monto={viaje.partes.pagoMovil}
                  idioma={idiomaCorto}
                  quien="conductor"
                  etiqueta={t.partePagoMovil}
                  color={C.exito}
                  tamano="grande"
                />
                <MontoEnMano
                  testID="viaje-parte-efectivo"
                  monto={viaje.partes.efectivo}
                  idioma={idiomaCorto}
                  quien="conductor"
                  etiqueta={t.parteEfectivo}
                  color={C.exito}
                  tamano="grande"
                />
              </View>
            ) : cobraEnManoMetodo && enMano != null ? (
              (cobroEnMano(false)?.monto ?? 0) > 0 ? (
                <MontoEnMano
                  testID="viaje-bs"
                  monto={cobroEnMano(false)}
                  idioma={idiomaCorto}
                  quien="conductor"
                  etiqueta={etiquetaCobro}
                  color={C.exito}
                  tamano="grande"
                />
              ) : (
                // C-OFERTA-SIN-COBRO: el regalo cubre todo; se dice en palabras, sin un cero grande.
                <Text
                  testID="viaje-sin-cobro"
                  style={{ fontSize: 16, fontWeight: '800', color: C.exito }}
                >
                  {regaloDivoox > 0 || invitada <= 0 ? t.sinCobroEnMano : tf.sinCobroInvitada}
                </Text>
              )
            ) : viaje.total != null ? (
              // Con tarjeta no se cobra nada en mano: el precio va grande pero en el color de texto (el
              // verde es solo para lo que el conductor cobra en mano o gana), con el aviso bien visible.
              <View testID="viaje-tarjeta-bloque" style={{ gap: 2 }}>
                <Text
                  testID="viaje-tarjeta-aviso"
                  style={{ fontSize: 16, fontWeight: '800', color: C.secundario }}
                >
                  {t.pagaConTarjeta}
                </Text>
                <MontoEnMano
                  testID="viaje-tarjeta"
                  monto={{
                    monto: viaje.total,
                    moneda: viaje.moneda ?? 'USD',
                    local: null,
                    sinTasa: false,
                  }}
                  idioma={idiomaCorto}
                  quien="conductor"
                  color={COLOR.texto}
                  tamano="grande"
                />
              </View>
            ) : null}
            {lineaRegalo}
            {lineaInvitada}
            {viaje.total != null ? (
              <CuentaTarifa
                testID="viaje-cuenta-tarifa"
                total={viaje.total}
                deDivoox={viaje.comision_divoox ?? 0}
                tarifaServicio={viaje.tarifa_servicio ?? 0}
                conRegalo={(viaje.regalo_divoox ?? 0) > 0}
                moneda={viaje.moneda ?? 'USD'}
                idioma={idiomaCorto}
              />
            ) : null}
          </View>
          <View
            style={{
              borderWidth: 1,
              borderColor: '#2a2a2a',
              borderRadius: 12,
              padding: 12,
              gap: 2,
            }}
          >
            {zonaDelPaso ? (
              // C-SECTOR-EN-OFERTA: la zona en grande y en un renglón; la calle debajo, más pequeña.
              <Text
                testID="viaje-zona"
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                style={{ fontSize: 19, fontWeight: '900', color: C.secundario }}
              >
                {zonaDelPaso}
              </Text>
            ) : null}
            <Text style={estiloDireccion}>{direccion}</Text>
          </View>
          <BarraPasosDriver
            paso={viaje.estado === 'asignado' ? 0 : viaje.estado === 'conductor_llego' ? 1 : 2}
          />
          {/* C-LLAMADA-APP: «Llamar por la app» (por internet, sin números) y la pantalla de llamada,
              también la entrante. Va siempre montada para que la llamada del pasajero suene. */}
          <LlamadaPorApp
            viajeId={viaje.id}
            llamada={viaje.llamada_app}
            pedirLlamada={pedirLlamada}
            soy="conductor"
            // La llamada va a la cuenta del viaje: en un viaje para otra persona, a quien lo pidió.
            nombreOtro={
              ((viaje.paraOtro ? viaje.pide_nombre : viaje.pasajero) ?? '').split(' ')[0] || null
            }
            idioma={idioma}
            alCambiar={alCambiar}
          />
          {/* C-MOVER-RECOGIDA: «Llamar al pasajero» con número oculto donde no hay llamada por la app. */}
          {viaje.llamada_oculta && !viaje.llamada_app?.disponible ? (
            <View style={{ gap: 4 }}>
              <Boton
                texto={t.llamarPasajero}
                secundario
                testID="viaje-llamar-pasajero"
                alTocar={() => {
                  setAvisoLlamada('');
                  void api
                    .pedir('POST', `/datos/viajes/${viaje.id}/llamar`, {})
                    .then(() => setAvisoLlamada(t.llamando))
                    .catch((x: unknown) =>
                      setAvisoLlamada(x instanceof Error ? x.message : String(x)),
                    );
                }}
              />
              {avisoLlamada ? (
                <Text accessibilityRole="alert" style={{ color: '#666B73', fontWeight: '700' }}>
                  {avisoLlamada}
                </Text>
              ) : null}
            </View>
          ) : null}
          {/* C-CHAT-VIAJE-LLEGA: el último mensaje y lo no leído; tocar abre el chat. Con la hoja
              corta, la misma tarjeta sale arriba, sobre el mapa. */}
          {hojaAbierta && ['asignado', 'conductor_llego', 'en_curso'].includes(viaje.estado) ? (
            <>
              <TarjetaChatViaje
                idioma={idioma}
                sinLeer={viaje.mensajesSinLeer ?? 0}
                ultimo={viaje.ultimoMensaje ?? null}
                abierto={verChat}
                alTocar={() => setVerChat((x) => !x)}
              />
              {verChat ? (
                <ChatPedido pedidoId={viaje.id} ruta={`/datos/viajes/${viaje.id}`} />
              ) : null}
            </>
          ) : null}
          {/* C-FOTOS-PUBLICAS: si el punto al que va es un lugar propio medido, sus fotos aprobadas. */}
          <AsiSeVeElLugar punto={{ lat: punto.lat, lng: punto.lng }} idioma={idioma} />
          {/* C-FOTO-RECOGIDA: la foto de la entrada del pasajero, solo mientras va a recoger. */}
          {!esEnvio ? (
            <TarjetaRecogida operacionId={viaje.id} estado={viaje.estado} idioma={idioma} />
          ) : null}
          {tercero && antesDeSubir ? (
            // C-VIAJE-TERCERO: quién viaja y cómo se paga, antes de que suba.
            <View
              testID="viaje-tercero"
              style={{
                borderWidth: 1,
                borderColor: '#2a2a2a',
                borderRadius: 12,
                padding: 12,
                gap: 8,
              }}
            >
              <Text style={{ fontWeight: '800', color: C.secundario }}>{tt.pedidoPor(pide)}</Text>
              {tercero.cobrarEfectivo ? (
                <>
                  <Text style={{ color: C.secundario }}>{tt.cobrarEfectivo(pide)}</Text>
                  <Pressable
                    onPress={() => setCobre((x) => !x)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: cobre }}
                    testID="viaje-tercero-cobre"
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}
                  >
                    <View
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 6,
                        borderWidth: 2,
                        borderColor: cobre ? C.exito : '#6B7078',
                        backgroundColor: cobre ? C.exito : '#fff',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {cobre ? <Text style={{ color: '#fff', fontWeight: '800' }}>✓</Text> : null}
                    </View>
                    <Text style={{ flex: 1, fontWeight: '800', color: C.secundario }}>
                      {tt.cobre}
                    </Text>
                  </Pressable>
                  {cobre ? null : (
                    <Text style={{ color: '#666B73', fontSize: 13 }}>{tt.cobreAyuda(pide)}</Text>
                  )}
                </>
              ) : aCelular ? (
                <Text style={{ color: C.secundario }}>{tt.pagoMovilAntes(tercero.nombre)}</Text>
              ) : (
                <Text testID="viaje-tercero-pagado" style={{ fontWeight: '800', color: C.exito }}>
                  {tt.yaPagado(tercero.nombre)}
                </Text>
              )}
            </View>
          ) : null}
          {viaje.menor_nombre || viaje.viaje_fijo ? (
            // C-VIAJES-FIJOS: el viaje de un menor se recuerda en todo el viaje (y su PIN, al recogerlo).
            <View
              testID="viaje-menor"
              style={{
                borderWidth: 1,
                borderColor: '#2a2a2a',
                borderRadius: 12,
                padding: 12,
                gap: 4,
              }}
            >
              {textoOfertaConfianza(
                { viajeFijo: Boolean(viaje.viaje_fijo), menor: viaje.menor_nombre ?? null },
                idioma === 'en' ? 'en' : 'es',
              ).map((l) => (
                <Text key={l} style={{ fontWeight: '800', color: C.secundario }}>
                  {l}
                </Text>
              ))}
            </View>
          ) : null}
          {parada ? (
            // C-VIAJE-PARADAS: qué sigue después de esta parada (las demás paradas y el destino).
            <View testID="viaje-paradas" style={{ gap: 2 }}>
              <Text style={{ color: '#666B73', fontSize: 12 }}>{t.despues}</Text>
              {paradas.slice(indiceParada + 1).map((p, i) => (
                <Text key={p.orden} style={{ color: C.secundario }} numberOfLines={1}>
                  {indiceParada + 2 + i}. {p.direccion}
                </Text>
              ))}
              <Text style={{ color: C.secundario }} numberOfLines={1}>
                {t.destinoFinal}: {viaje.destino_direccion}
              </Text>
            </View>
          ) : null}

          {carga ? (
            // C-CARGA: el vehículo pedido y los ayudantes, a la vista durante todo el viaje.
            <View
              testID="viaje-carga"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                borderWidth: 1,
                borderColor: '#2a2a2a',
                borderRadius: 12,
                padding: 12,
              }}
            >
              {dibujoCarga ? (
                <Image
                  source={dibujoCarga}
                  style={{ width: 56, height: 36 }}
                  resizeMode="contain"
                  accessibilityIgnoresInvertColors
                  accessible={false}
                />
              ) : null}
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontWeight: '800', fontSize: 16, color: C.secundario }}>
                  {`${carga.nombre} · ${carga.capacidad}`}
                </Text>
                {carga.ayudantes ? (
                  <Text style={{ fontWeight: '700', color: C.secundario }}>{carga.ayudantes}</Text>
                ) : null}
                {carga.frio ? (
                  // C-CARGA-REFRIGERADA: la temperatura y la mercancía, a la vista todo el viaje.
                  <Text
                    testID="viaje-carga-frio"
                    style={{ fontWeight: '700', color: C.secundario }}
                  >
                    {carga.frio}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : null}
          {esEnvio &&
          viaje.paquete_a_nombre_de &&
          (viaje.estado === 'asignado' || viaje.estado === 'conductor_llego') ? (
            <Text testID="viaje-a-nombre-de" style={{ color: C.secundario, fontWeight: '700' }}>
              {t.aNombreDe}: {viaje.paquete_a_nombre_de}
            </Text>
          ) : null}
          {viaje.estado === 'en_curso' && esEnvio ? (
            <>
              <Text style={{ fontWeight: '700', color: C.secundario }}>
                {fotoEntregaLista ? t.fotoEntregaLista : t.fotoEntrega}
              </Text>
              <Boton
                texto={fotoEntregaLista ? t.fotoEntregaOtra : t.fotoEntregaBoton}
                alTocar={() => void fotoEntrega()}
                cargando={subiendoFoto}
                secundario
              />
            </>
          ) : null}
          {/* C-PAGO-MOVIL-VIAJE: confirmación MANUAL de que el pago móvil llegó (nunca «del banco»). */}
          {(viaje.estado === 'en_curso' || (tercero && antesDeSubir)) && aCelular ? (
            <View
              testID="viaje-pago-movil"
              style={{
                borderWidth: 1,
                borderColor: '#2a2a2a',
                borderRadius: 12,
                padding: 12,
                gap: 8,
              }}
            >
              {pagoMovil ? (
                <>
                  <Text
                    style={{
                      fontWeight: '800',
                      color: pagoMovil === 'recibido' ? C.exito : C.primario,
                    }}
                  >
                    {pagoMovil === 'recibido'
                      ? medioCelular
                        ? t.celularRecibido(medioCelular)
                        : t.pagoMovilRecibido
                      : t.pagoMovilAviso}
                  </Text>
                  {/* C-PAGO-MOVIL-CORREGIR: si marcó «no me llegó» por error, lo corrige una vez. */}
                  {pagoMovil === 'no_recibido' ? (
                    <Boton
                      texto={t.pagoMovilCorregir}
                      secundario
                      alTocar={() => void confirmarPagoMovil(true)}
                    />
                  ) : null}
                </>
              ) : (
                <>
                  <Text style={{ color: C.secundario }}>
                    {medioCelular ? t.celularPregunta(medioCelular) : t.pagoMovilPregunta}
                  </Text>
                  {/* C-BS-EN-MANO: el monto exacto del pago móvil, grande, en dólares y en bolívares. */}
                  <MontoEnMano
                    testID="viaje-pago-movil-monto"
                    monto={montoPagoMovil}
                    idioma={idiomaCorto}
                    quien="conductor"
                    color={C.exito}
                    tamano="grande"
                    copiable
                  />
                  <Boton
                    texto={t.pagoMovilSi}
                    exito
                    cargando={enviando}
                    alTocar={() => void confirmarPagoMovil(true)}
                  />
                  <Boton
                    texto={t.pagoMovilNo}
                    secundario
                    alTocar={() => void confirmarPagoMovil(false)}
                  />
                </>
              )}
            </View>
          ) : null}
          {/* C-PAGO-DIVIDIDO: la parte en efectivo se confirma igual que el Pago Móvil. */}
          {viaje.estado === 'en_curso' && dividido && viaje.partes?.efectivo ? (
            <View
              testID="viaje-efectivo"
              style={{
                borderWidth: 1,
                borderColor: '#2a2a2a',
                borderRadius: 12,
                padding: 12,
                gap: 8,
              }}
            >
              {efectivo ? (
                <Text
                  style={{
                    fontWeight: '800',
                    color: efectivo === 'recibido' ? C.exito : C.primario,
                  }}
                >
                  {efectivo === 'recibido' ? t.efectivoRecibido : t.efectivoAviso}
                </Text>
              ) : (
                <>
                  <Text style={{ color: C.secundario }}>{t.efectivoPregunta}</Text>
                  <MontoEnMano
                    testID="viaje-efectivo-monto"
                    monto={viaje.partes.efectivo}
                    idioma={idiomaCorto}
                    quien="conductor"
                    color={C.exito}
                    tamano="grande"
                  />
                  <Boton texto={t.efectivoSi} exito alTocar={() => void confirmarEfectivo(true)} />
                  <Boton
                    texto={t.efectivoNo}
                    secundario
                    alTocar={() => void confirmarEfectivo(false)}
                  />
                </>
              )}
            </View>
          ) : null}
          {parada && !enParada ? (
            <>
              {/* C-PASOS-DESLIZANDO: llegar a la parada se desliza. */}
              <AccionFija testID="accion-fija-viaje-parada-llegue">
                <Deslizador
                  variante="accion"
                  tono="exito"
                  testID="viaje-parada-llegue"
                  texto={t.deslizarLlegueParada}
                  accionLector={t.llegueParada}
                  ocupado={enviando}
                  confirmar={t.confirmarLlegueParada}
                  alConfirmar={() => paso(`paradas/${parada.orden}/llegue`)}
                />
              </AccionFija>
              {/* C-PRECIO-ZONA: con precio de la zona no se salta la parada (la vuelta de un ida y vuelta). */}
              {viaje.precio_zona ? (
                <Text
                  testID="viaje-parada-sin-cambios"
                  style={{ textAlign: 'center', color: '#666B73', fontSize: 13, padding: 8 }}
                >
                  {t.sinCambiosParadas}
                </Text>
              ) : (
                <Pressable
                  onPress={() => {
                    if (!saltar) return setSaltar(true);
                    setSaltar(false);
                    void paso(`paradas/${parada.orden}/saltar`);
                  }}
                  accessibilityRole="button"
                  testID="viaje-parada-saltar"
                >
                  <Text
                    style={{ textAlign: 'center', color: '#666B73', fontWeight: '700', padding: 8 }}
                  >
                    {saltar ? t.saltarConfirmar : t.saltarParada}
                  </Text>
                </Pressable>
              )}
            </>
          ) : null}
          {parada && enParada ? (
            <>
              <View
                testID="viaje-parada-espera"
                style={{ borderWidth: 1, borderColor: '#2a2a2a', borderRadius: 12, padding: 12 }}
              >
                <Text style={{ color: '#666B73' }}>
                  {quedaParada > 0 ? t.esperaParada : t.esperaParadaTerminada}
                </Text>
                <Text style={{ fontSize: 28, fontWeight: '800', color: C.secundario }}>
                  {reloj(quedaParada > 0 ? quedaParada : esperaParada)}
                </Text>
              </View>
              {/* C-PASOS-DESLIZANDO: seguir después de la parada se desliza. */}
              <AccionFija testID="accion-fija-viaje-parada-seguir">
                <Deslizador
                  variante="accion"
                  tono="exito"
                  testID="viaje-parada-seguir"
                  texto={t.deslizarSeguir}
                  accionLector={t.seguir}
                  ocupado={enviando}
                  confirmar={t.confirmarSeguir}
                  alConfirmar={() => paso(`paradas/${parada.orden}/seguir`)}
                />
              </AccionFija>
            </>
          ) : null}
          {viaje.estado === 'en_curso' && !parada && (!esEnvio || pinEntrega.length === 4) ? (
            // C-CERRAR-DESLIZANDO (robot, 18 nov 2026): entregar un envío o terminar un viaje se
            // desliza, como el cierre de la entrega de comida: un toque accidental no lo cierra.
            // C-INICIO-IMPOSIBLE-DE-OLVIDAR: negro hasta iniciar; verde, el viaje está en curso.
            <AccionFija testID="accion-fija-viaje-terminar">
              <Deslizador
                variante="accion"
                tono={esEnvio ? 'logistica' : 'exito'}
                testID="viaje-terminar"
                texto={esEnvio ? t.entregar : t.terminar}
                accionLector={esEnvio ? t.entregar : t.terminar}
                ocupado={enviando}
                // Revisor (18 nov 2026): con lector de pantalla, cerrar pregunta antes.
                confirmar={esEnvio ? t.confirmarEntregar : t.confirmarTerminar}
                alConfirmar={() =>
                  paso(
                    'terminar',
                    esEnvio ? { pinEntrega } : { fueraDestino: 'preguntar' },
                    'terminado',
                  )
                }
              />
            </AccionFija>
          ) : null}
          {viaje.estado === 'asignado' ? (
            <>
              {/* C-VIAJE-SIN-PIN: «Empieza con su PIN» solo en los viajes que llevan código. */}
              {!esEnvio && conCodigo && !pinLejos && !abordaje ? (
                <Pressable
                  onPress={() => {
                    setConPinLejos(true);
                    setCodigoAbierto(true);
                  }}
                  accessibilityRole="button"
                  testID="viaje-empezar-con-pin"
                >
                  <Text
                    style={{
                      textAlign: 'center',
                      color: C.secundario,
                      fontWeight: '700',
                      padding: 8,
                    }}
                  >
                    {t.pinLejosBoton}
                  </Text>
                </Pressable>
              ) : null}
              {/* C-VIAJE-MAPA-COMPLETO: soltar pide el motivo y se confirma deslizando (nunca un toque). */}
              <Pressable
                onPress={() => setSoltando({ base: 'conductor_suelta', motivo: null })}
                accessibilityRole="button"
                testID="viaje-soltar"
              >
                <Text
                  style={{ textAlign: 'center', color: '#666B73', fontWeight: '700', padding: 8 }}
                >
                  {t.soltar}
                </Text>
              </Pressable>
            </>
          ) : null}

          {viaje.estado === 'conductor_llego' ? (
            <>
              {viaje.acuerdo && viaje.estado === 'conductor_llego' ? (
                <Boton
                  secundario
                  cargando={enAcuerdo}
                  texto={
                    viaje.acuerdo.aceptado
                      ? idioma === 'es'
                        ? 'Retirar solicitud de cierre'
                        : 'Withdraw request'
                      : idioma === 'es'
                        ? 'No hubo viaje · Solicitar cierre'
                        : 'No ride · Request closure'
                  }
                  alTocar={() => void sinRecogida()}
                />
              ) : null}
              {!pendienteLlegada &&
              quedaGratis <= 0 &&
              esperando >= (viaje.acuerdo?.ausencia ?? 0) * 60 ? (
                <Boton
                  texto={t.noSePresento}
                  alTocar={() => void paso('no-se-presento', {}, 'no_show')}
                  cargando={enviando}
                  secundario
                />
              ) : null}
              {/* C-ESPERA-CON-TOPE: pasada la espera gratis, el conductor también puede soltar el viaje
                  (vuelve a buscar otro conductor): nunca queda atrapado en «esperando al pasajero». */}
              {pendienteLlegada || quedaGratis <= 0 ? (
                <Pressable
                  onPress={() => setSoltando({ base: 'conductor_suelta_esperando', motivo: null })}
                  accessibilityRole="button"
                  testID="viaje-soltar-esperando"
                >
                  <Text
                    style={{ textAlign: 'center', color: '#666B73', fontWeight: '700', padding: 8 }}
                  >
                    {t.soltar}
                  </Text>
                </Pressable>
              ) : null}
            </>
          ) : null}

          {error && !codigoALaVista ? (
            <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
              {error}
            </Text>
          ) : null}
          {avisos}
          {/* C-REDISENO-DRIVER: la etiqueta del servicio (envíos en azul petróleo). */}
          <EtiquetaServicioDriver
            tipo={esEnvio ? 'envio' : viaje.viaje_fijo ? 'fijo' : 'viaje'}
            icono={
              enMoto ? 'bicycle-outline' : viaje.servicio_id === 'carga' ? 'bus-outline' : undefined
            }
            texto={etiquetaServicioViaje(
              { servicio: viaje.servicio_id, categoria: viaje.categoria },
              idioma,
            )}
          />
          <Text style={{ color: '#6B7078', fontSize: 12 }}>{t.soporte}</Text>
        </HojaViaje>
        {/* Los deslizadores de cada paso: se pintan en la hoja (o en la pantalla del código). */}
        {viaje.estado === 'asignado' ? (
          <>
            {pinLejos || abordaje ? (
              // C-PIN-MATA-MAPA: con el PIN del pasajero empieza desde donde están (sin «Llegué»).
              // C-PIN-CON-SALIDA: con la confirmación del pasajero, igual y sin código.
              (abordaje || pin.length === 4) && pagoListoTercero ? (
                <AccionFija testID="accion-fija-viaje-iniciar-pin">
                  <Deslizador
                    variante="accion"
                    tono="neutro"
                    testID="viaje-iniciar-pin"
                    texto={t.deslizarIniciar}
                    accionLector={t.iniciar}
                    ocupado={enviando}
                    confirmar={t.confirmarIniciar}
                    alConfirmar={() =>
                      paso('iniciar', {
                        ...(abordaje ? {} : { pin }),
                        ...(tercero?.cobrarEfectivo ? { efectivoCobrado: true } : {}),
                      })
                    }
                  />
                </AccionFija>
              ) : null
            ) : (
              // C-PASOS-DESLIZANDO: «Llegué» se desliza (como Uber Driver): un toque no lo marca.
              <AccionFija testID="accion-fija-viaje-llegue">
                <Deslizador
                  variante="accion"
                  tono={esEnvio ? 'logistica' : 'neutro'}
                  testID="viaje-llegue"
                  texto={t.deslizarLlegue}
                  accionLector={t.llegue}
                  ocupado={enviando}
                  confirmar={
                    // C-LLEGUE-LEJOS-HONESTO: a más de 300 m del punto, antes de avisarle al pasajero
                    // se le pregunta («Estás a 450 m del punto. ¿Llegaste?»). Se acepta igual (C-LLEGUE-LEJOS).
                    llegueLejosM != null
                      ? t.confirmarLlegueLejos(textoDistanciaLlegada(llegueLejosM, idioma, pais))
                      : t.confirmarLlegue
                  }
                  alConfirmar={async () => {
                    // El deslizador solo usa `confirmar` con el lector de pantalla: con el gesto, la
                    // pregunta se hace aquí (C-LLEGUE-LEJOS-HONESTO). Se acepta igual (C-LLEGUE-LEJOS).
                    if (llegueLejosM != null) {
                      const q = t.confirmarLlegueLejos(
                        textoDistanciaLlegada(llegueLejosM, idioma, pais),
                      );
                      if (!(await confirmarConSistema(q.pregunta, q.si, q.no))) return;
                    }
                    await paso('llegue');
                  }}
                />
              </AccionFija>
            )}
          </>
        ) : null}
        {viaje.estado === 'conductor_llego' ? (
          <>
            {(!pidePin || pin.length === 4) && pagoListoTercero ? (
              // C-PASOS-DESLIZANDO: iniciar el viaje (o «recogí el paquete») se desliza.
              <AccionFija testID="accion-fija-viaje-iniciar">
                <Deslizador
                  variante="accion"
                  tono={esEnvio ? 'logistica' : 'neutro'}
                  testID="viaje-iniciar"
                  texto={sinCodigo ? t.deslizarIniciarSinCodigo : t.deslizarIniciar}
                  accionLector={sinCodigo ? t.iniciarSinCodigo : t.iniciar}
                  ocupado={enviando}
                  confirmar={sinCodigo ? t.confirmarIniciarSinCodigo : t.confirmarIniciar}
                  alConfirmar={() =>
                    paso('iniciar', {
                      ...(pidePin ? { pin } : {}),
                      // C-VIAJE-SIN-PIN: esta Driver sabe preguntar «¿Tu pasajero ya va contigo?»;
                      // lo dice mandando la respuesta (false hasta que el conductor la confirme).
                      ...(sinCodigo ? { conPasajero: false } : {}),
                      ...(tercero?.cobrarEfectivo ? { efectivoCobrado: true } : {}),
                    })
                  }
                />
              </AccionFija>
            ) : null}
          </>
        ) : null}
        {/* C-CODIGO-A-LA-VISTA: el código, a pantalla completa y con teclas propias (el teclado del
            teléfono ya no tapa la espera ni el deslizador), con los intentos que quedan. */}
        {codigoALaVista ? (
          pideCodigoRecogida ? (
            <PantallaCodigo
              t={tm}
              titulo={
                pinLejos && (viaje.estado === 'asignado' || !conCodigo)
                  ? t.pinLejosTitulo
                  : tercero
                    ? tt.pideCodigo(tercero.nombre)
                    : t.avisoCodigo
              }
              ayuda={pinLejos ? t.pinLejosAyuda : t.codigoAyuda}
              error={error || null}
              intentos={
                error || viaje.intentos_pin_quedan < INTENTOS_PIN_DE_FABRICA
                  ? t.quedanIntentos(viaje.intentos_pin_quedan)
                  : null
              }
              espera={
                viaje.estado === 'conductor_llego'
                  ? pendienteLlegada
                    ? avisoPendiente
                    : `${quedaGratis > 0 ? t.esperaGratis : t.esperaTerminada} ${reloj(quedaGratis > 0 ? quedaGratis : esperando)}`
                  : null
              }
              valor={pin}
              alCambiar={(nuevo) => {
                // Al corregir el código, el aviso rojo del intento anterior se va: no es del código nuevo.
                setPin(nuevo);
                if (error) setError('');
              }}
              testIDEntrada="viaje-pin"
              etiquetaEntrada={t.codigo}
              alCerrar={() => setCodigoAbierto(false)}
              accion={accionDeLaHoja}
            />
          ) : (
            <PantallaCodigo
              t={tm}
              testID="codigo-entrega-a-la-vista"
              titulo={t.avisoCodigoEntrega}
              ayuda={t.pinEntregaAyuda}
              error={error || null}
              valor={pinEntrega}
              alCambiar={(nuevo) => {
                setPinEntrega(nuevo);
                if (error) setError('');
              }}
              testIDEntrada="envio-pin-entrega"
              etiquetaEntrada={t.pinEntrega}
              alCerrar={() => setCodigoAbierto(false)}
              accion={accionDeLaHoja}
            />
          )
        ) : null}
        <Modal
          visible={preguntaBajoAntes}
          transparent
          animationType="slide"
          onRequestClose={() => setPreguntaBajoAntes(false)}
        >
          <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }}>
            <HojaDriver testID="hoja-bajo-antes">
              <View style={{ padding: 20, gap: 12 }}>
                <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '700' }}>
                  {t.bajoAntes.titulo}
                </Text>
                <Text>{t.bajoAntes.texto}</Text>
                {/* C-CERRAR-DESLIZANDO: también aquí el viaje se termina deslizando, nunca con un toque. */}
                <Deslizador
                  variante="accion"
                  tono="exito"
                  testID="bajo-antes-si"
                  texto={t.bajoAntes.deslizar}
                  accionLector={t.bajoAntes.si}
                  ocupado={enviando}
                  confirmar={{
                    pregunta: t.bajoAntes.titulo,
                    si: t.bajoAntes.si,
                    no: t.bajoAntes.no,
                  }}
                  alConfirmar={() => {
                    setPreguntaBajoAntes(false);
                    void paso('terminar', { fueraDestino: 'confirmado' }, 'terminado');
                  }}
                />
                <BotonDriver
                  testID="bajo-antes-no"
                  variante="borde"
                  texto={t.bajoAntes.no}
                  alTocar={() => setPreguntaBajoAntes(false)}
                />
              </View>
            </HojaDriver>
          </View>
        </Modal>

        {/* C-VIAJE-MAPA-COMPLETO: seguridad en un escudo pequeño sobre el mapa; aquí, la emergencia. */}
        <Modal
          visible={verSeguridad}
          transparent
          animationType="slide"
          onRequestClose={() => setVerSeguridad(false)}
        >
          <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }}>
            <HojaDriver testID="hoja-seguridad">
              <View style={{ padding: 20, gap: 12 }}>
                <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '700' }}>
                  {tm.seguridad}
                </Text>
                <Text>{tm.seguridadTexto}</Text>
                {/* C-EMERGENCIA-LLAMA-PRIMERO: el marcador en este mismo toque; el aviso, a la vez. */}
                <EmergenciaViaje
                  api={api}
                  idioma={idioma}
                  viajeId={viaje.id}
                  pais={paisLlamada}
                  yo={yo}
                  texto={t.emergencia}
                  alCaso={setPanico}
                  alFallar={setError}
                />
                <Text style={{ color: '#6B7078', fontSize: 12 }}>{t.soporte}</Text>
                <BotonDriver
                  testID="seguridad-cerrar"
                  variante="borde"
                  texto={tm.cerrar}
                  alTocar={() => setVerSeguridad(false)}
                />
              </View>
            </HojaDriver>
          </View>
        </Modal>
        {/* C-VIAJE-MAPA-COMPLETO: soltar el viaje pide el motivo y se confirma deslizando. */}
        <Modal
          visible={soltando != null}
          transparent
          animationType="slide"
          onRequestClose={() => setSoltando(null)}
        >
          <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }}>
            <HojaDriver testID="hoja-soltar" altoMaximo="88%">
              <View style={{ padding: 20, gap: 10 }}>
                <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '700' }}>
                  {tm.soltarTitulo}
                </Text>
                <Text style={{ color: '#666B73' }}>{tm.soltarTexto}</Text>
                {tm.soltarMotivos.map((m) => {
                  const elegido = soltando?.motivo === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => setSoltando((s) => (s ? { ...s, motivo: m.id } : s))}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: elegido }}
                      testID={`soltar-motivo-${m.id}`}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        minHeight: 48,
                        borderWidth: elegido ? 2 : 1,
                        borderColor: elegido ? DK.negro : DK.borde,
                        borderRadius: 12,
                        paddingHorizontal: 14,
                      }}
                    >
                      <View
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 10,
                          borderWidth: 2,
                          borderColor: elegido ? DK.negro : '#9A9EA5',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {elegido ? (
                          <View
                            style={{
                              width: 10,
                              height: 10,
                              borderRadius: 5,
                              backgroundColor: DK.negro,
                            }}
                          />
                        ) : null}
                      </View>
                      <Text style={{ flex: 1, fontWeight: '700', color: C.secundario }}>
                        {m.texto}
                      </Text>
                    </Pressable>
                  );
                })}
                {soltando?.motivo ? (
                  <Deslizador
                    variante="accion"
                    tono="marca"
                    testID="soltar-deslizar"
                    texto={tm.soltarDeslizar}
                    accionLector={t.soltar}
                    ocupado={enviando}
                    confirmar={{ pregunta: tm.soltarTitulo, si: t.soltar, no: tm.soltarSeguir }}
                    alConfirmar={() => {
                      const motivo = `${soltando.base}:${soltando.motivo}`;
                      setSoltando(null);
                      void paso('liberar', { motivo });
                    }}
                  />
                ) : null}
                <BotonDriver
                  testID="soltar-seguir"
                  variante="borde"
                  texto={tm.soltarSeguir}
                  alTocar={() => setSoltando(null)}
                />
              </View>
            </HojaDriver>
          </View>
        </Modal>
        {panico ? (
          <PreguntaPanico
            idioma={idioma}
            numero={panico.numero}
            responder={(respuesta) =>
              api.pedir(
                'POST',
                `/datos/conductor/operaciones/${viaje.id}/emergencia/${panico.id}/respuesta`,
                { respuesta },
              )
            }
            alCerrar={() => setPanico(null)}
          />
        ) : null}
      </View>
    </ZonaAccionFija>
  );
}
