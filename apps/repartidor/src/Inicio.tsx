import { MarcoViaje } from './viajes/MarcoViaje';
import { ZoomViaje, useZoomViaje } from './viajes/ZoomViaje';
import { textosMapaViaje } from './viajes/textosMapa';
import { avisoSigueValiendo } from './avisoLlegada';
import { type Consulta, recuperarLectura, unaLectura } from './billetera/recuperarLectura';
import { alCambiarDivulgacion, divulgacionAbierta } from './divulgacionFondo';
import { useSinRed } from './estadoRed';
import { AjusteIaChat } from './soporte/AjusteIaChat';
import { AjusteNavegacion } from './AjusteNavegacion';
import { AjusteVoz } from './voz/AjusteVoz';
import { TarjetaBurbuja } from './burbuja/TarjetaBurbuja';
import { TarjetaMapaSinSenal } from './mapaSinSenal/TarjetaMapaSinSenal';
import { CuentaCobro } from './cobros/CuentaCobro';
import { RecargaTarjeta } from './cobros/RecargaTarjeta';
import { ubicacionParaConectar, ubicacionPuntual } from './ubicacionParaConectar';
import { comoLlegar } from './comoLlegar';
import { esperaSuCiudad } from './esperaSuCiudad';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import {
  alPerderViaje,
  detenerUbicacionFondo,
  enviarUbicacionConCola,
  fijarModoRastreo,
  fijarViajeRastreado,
  iniciarUbicacionFondo,
  marcarLectura,
  observarRestriccionBateria,
  vaciarColaGps,
} from './ubicacionFondo';
import * as ImagePicker from 'expo-image-picker';
import {
  type Punto as PuntoApertura,
  type PuntoGuardado,
  centroAlAbrir,
  guardarUltimaPosicion,
  leerUltimaPosicion,
} from './mapaAlAbrir';
import { AsistentePapeles } from './papeles/AsistentePapeles';
import { QueTeFalta } from './piezas/QueTeFalta';
import { BajarApp } from './piezas/BajarApp';
import { AvisoRestriccion, PedirBateria, usePedirBateria } from './piezas/PedirBateria';
import { faltaParaConectar, type FaltaTelefono } from './piezas/bateriaLogica';
import { asegurarUbicacionFondo, informarEstadoTelefono } from './permisosDeTrabajo';
import { PedirPantallaCompleta, usePedirPantallaCompleta } from './piezas/PedirPantallaCompleta';
import {
  limpiarAvisosAlAbrir,
  pedirDesbloqueo,
  sobreBloqueo,
  soltarBloqueo,
} from './ofertaBloqueo';
import { cargaDiceQueOfertasHay, crearGuardiaBloqueo } from './ofertaBloqueoLogica';
import { enPantalla } from './tapaBloqueoLogica';
import {
  HojaTimbreBienvenida,
  TarjetaTimbreBienvenida,
  useTimbreBienvenida,
} from './timbreBienvenida/TimbreBienvenida';
import {
  AvisoDesconectado,
  AvisoWebSegundoPlano,
  usePantallaEncendidaWeb,
} from './piezas/AvisoDesconectado';
import { AvisoServicioUbicacion } from './piezas/AvisoServicioUbicacion';
import {
  MS_CERRAR_DUDA,
  MS_REPREGUNTAR_AVISO,
  aceptarTrabajo,
  avisoTrasLectura,
  cerrarAviso,
  conRespuesta,
  envioTerminado,
  type AceptarEnCurso,
  type AvisoAceptar as AvisoDeAceptar,
  esDuda,
} from './viajes/aceptarOferta';
import { AvisoAceptar } from './viajes/AvisoAceptar';
import { useTrabajoPorAbrir } from './viajes/useTrabajoPorAbrir';
import { conTiempo, enviarTiempos } from './viajes/tiempoRespuesta';
import { AvisoSinUbicacion, useSinUbicacion } from './piezas/AvisoSinUbicacion';
import { tituloReconectando, tituloSinUbicacion } from './piezas/sinUbicacionLogica';
import {
  avisoWebSegundoPlano,
  desconexionPorMostrar,
  type DesconexionAjena,
} from './piezas/desconexionLogica';
import { estadoSinConectar, tituloActivacion } from './piezas/esperaCiudadTextos';
import {
  type AccionFalta,
  type FaltaServidor,
  avisoDeFalta,
  franjaSoloEfectivo,
} from './piezas/queTeFaltaLogica';
import { AltaPasajeros } from './viajes/AltaPasajeros';
import { AgregarVehiculo } from './vehiculo/AgregarVehiculo';
import { useFotosSolas } from './vehiculo/useFotosSolas';
import type { VehiculoDeFotos } from './vehiculo/vehiculoSinFotoLogica';
import { accionDeMotivo, avanceDeFotos, faltaCaraParaEmpezar } from './papeles/logica';
import { AvisoIa } from './papeles/AvisoIa';
import { hayQueMostrarAvisoIa } from './papeles/textosAvisoIa';
import { PapelesSinCargar, TusPapeles, usePapeles } from './papeles/TusPapeles';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useKeepAwake } from 'expo-keep-awake';
import {
  ErrorApi,
  type LecturaPaso,
  viajeConPasosGuardados,
  esViajeNoEsTuyo,
  MARCA,
  type Idioma,
  type Nivel,
  enIdioma,
  formatearMonto,
  textoLocal,
  paisDelCodigoZona,
  textoAMonto,
  PRECISION_MAXIMA_M,
  llego,
  metrosEntre,
  textoLinea,
  type OpcionElegida,
  type Pendiente,
  crearCola,
  sePuedeReintentar,
  usaMillas,
  LATIDO_UBICACION_MS,
  cuerpoUbicacion,
  apagarRastreoAlSalir,
  modoRastreoSiSeSabe,
  tocaMandarSegunModo,
  type MontoEnMano as MontoEnManoTipo,
  type Referencia,
  ESPERA_MAXIMA_CRITICA_MS,
  type AlcanceCarga,
  type RespuestaPreguntaCorta,
  crearPreguntaCorta,
  type VistaPagoComida,
  errorCasilla,
  tecladoDe,
  LINEAS_CON_JEFE_ACTIVAS,
  conMenu,
  APP_STORE,
  playDeApp,
  type DestinoBotonAviso,
  diaDelTelefono,
  diaDelTelefonoDeServidor,
} from '@tumbite/compartido';
import { CabeceraBilletera, TarjetaFondos, Accion, Nota } from './billetera/Portada';
import { BilleteraRepartidor, type DatosBilletera } from './Billetera';
import { Turnos } from './grandes/Turnos';
import { ResumenAnual } from './grandes/ResumenAnual';
import { MiNivel } from './grandes/MiNivel';
import { Seguridad } from './grandes/Seguridad';
import { cargarAccesibilidad } from './grandes/accesibilidad';
import { Camiones } from './camiones/Camiones';
import { type DestinoCamiones, destinoDelAviso, esperaAlViaje } from './camiones/logica';
import { camionesEnEstaCompilacion } from './camiones/enEstaCompilacion';
import { FilaCamiones } from './camiones/FilaCamiones';
import { useEntradaCamiones } from './camiones/useEntradaCamiones';
import { HojaCargas } from './camiones/HojaCargas';
import { useHojaCargas } from './camiones/useHojaCargas';
import { CalificarCliente } from './grandes/CalificarCliente';
import { MisViajesConductor } from './viajes/MisViajesConductor';
import { ESPERA_FILAS_CUENTA_MS, filasDeCuenta } from './piezas/filasDeCuenta';
import {
  type CierreViaje,
  cierreTrasRechazo,
  cierreConRespuesta,
  cierreVigente,
  pantallaViaje,
} from './viajes/cierreViaje';
import { useAvisoPasoDevuelto } from './viajes/avisoPasoDevuelto';
import { ClientesFijos } from './viajes/ClientesFijos';
import { faltaParaVolverASeguir, ritmoGpsAlFrente } from './viajes/navegacionLogica';
import { ConfirmarTelefono } from './ConfirmarTelefono';
import { InvitacionesEmpresa } from './flex/InvitacionesEmpresa';
import { InvitacionesFlota } from './InvitacionesFlota';
import { TarjetaFundador } from './fundador/TarjetaFundador';
import { UnidadDistancia, useUnidadDistancia } from './piezas/UnidadDistancia';
import { ModoPago } from './piezas/ModoPago';
import { ModoDestino } from './piezas/ModoDestino';
import { RegresoACasa } from './piezas/RegresoACasa';
import { DeslizarParaCompletar } from './piezas/DeslizarParaCompletar';
import { BarraInferior, type Pestana } from './piezas/BarraInferior';
import { FranjaBanners } from './banners/FranjaBanners';
import {
  AccionFija,
  AnclaAccionFija,
  EspacioAccionFija,
  ZonaAccionFija,
  useRegistroAccionFija,
} from './piezas/AccionFija';
import { accionDelPedido } from './piezas/accionFijaLogica';
import { BotonRedondo } from './piezas/BotonRedondo';
import { CuentaDriver } from './rediseno/CuentaDriver';
import { ZonaYSoporteDriver } from './rediseno/ZonaYSoporte';
import { tituloDeVista } from './rediseno/titulos';
import { Mapa } from './piezas/Mapa';
import type { ZonaDemanda } from './piezas/mapaWeb';
import { Progreso } from './piezas/Progreso';
import { MiniaturaPuerta } from './piezas/FotosPuerta';
import { ResumenDia } from './piezas/ResumenDia';
import { palabraDeHoy } from './piezas/resumenDiaLogica';
import { useBorradorRecarga } from './grandes/borradorRecarga';
import { RecargaPagoMovil } from './grandes/RecargaPagoMovil';
import { muestraRecarga } from './grandes/recargaVisible';
import { type RespuestaLoNuevo, nombreApp, usaPagoMovil } from '@tumbite/compartido';
import * as Device from 'expo-device';
import { redDelTelefono } from './motorNativo';
import { tarjetaSaldoInicio } from './piezas/saldoInicioLogica';
import { SaldoInicio } from './piezas/SaldoInicio';
import { PasarASaldo } from './pasarASaldo/PasarASaldo';
import { BannerCredito } from './credito/BannerCredito';
import type { Credito } from './credito/logica';
import { IMG } from './piezas/recursos';
import { textosDriver } from './piezas/textos';
import { Oferta } from './grandes/Oferta';
import { Calificaciones } from './grandes/Calificaciones';
import { MiEquipo } from './grandes/MiEquipo';
import { InvitaClientes, useInvitaClientesActivo } from './grandes/InvitaClientes';
import { MiCodigoPasajeros } from './grandes/MiCodigoPasajeros';
import { TuGerente, useMiGerente } from './grandes/TuGerente';
import { AyudaRecarga } from './piezas/AyudaRecarga';
import { esAvisoDeSaldo, leFaltaDelRegistro } from './piezas/ayudaRecargaLogica';
import {
  InterruptorUbicacionLider,
  PreguntaUbicacionLider,
  useUbicacionLider,
} from './grandes/PermisoUbicacion';
import { MetasBono } from './grandes/MetasBono';
import { PuntosPorMedir, porMedir } from './mediciones/PuntosPorMedir';
import { MiLinea } from './grandes/MiLinea';
import { AsiTeVen } from './grandes/AsiTeVen';
import { CobrarEfectivo } from './grandes/CobrarEfectivo';
import { RetiroPagoMovil } from './retiroPagoMovil/RetiroPagoMovil';
import { AgentesCerca } from './grandes/AgentesCerca';
import { Ganancias, type DatosGanancias } from './grandes/Ganancias';
import {
  type CobroEnMano,
  cobrosDelPeriodo,
  desgloseCobrado,
  periodoIncompleto,
  avisoParcial,
  textoBruto,
  resumenConEnMano,
  textoTrabajos,
} from './grandes/resumenPeriodo';
import { Avisos } from './grandes/Avisos';
import { AyudaPedido } from './grandes/Ayuda';
import { AyudaDriver } from './soporte/AyudaDriver';
import { CHAT_FIJO } from './soporte/chatFijo';
import { textosSoporte } from './soporte/textos';
import { PagoEnLocal } from './grandes/PagoEnLocal';
import { PanelRecarga, type RecargaActiva } from './grandes/PanelRecarga';
import { etapaAntesDeLlenos } from './piezas/accionFijaLogica';
import { SalidaPagoComida } from './grandes/SalidaPagoComida';
import { Alta } from './grandes/Alta';
import { textosGrandes } from './grandes/textos';
import {
  AvisoLlevando,
  FranjaPausa,
  PanelServiciosInicio,
  ServiciosBloqueados,
  usePanelServicios,
} from './servicios/PanelServicios';
import { nombreServicio, textoBloque, type ServicioPanel } from './servicios/logica';
import { textosServicios } from './servicios/textos';
import { AgregarServicio } from './servicios/AgregarServicio';
import { PerfilAcordeon } from './servicios/PerfilAcordeon';
import { MiRuta } from './flex/MiRuta';
import { FONDO as FONDO_FLEX } from './flex/piezas';

/** Lo mínimo de una ruta Flex para la tarjeta del inicio. */
type RutaFlexInicio = {
  id: string;
  nombre: string;
  estado: string;
  paradas: number;
  bloqueDesde?: string | null;
  bloqueHasta?: string | null;
};
const RUTA_FLEX_ACTIVA = ['ofrecida', 'asignada', 'aceptada', 'en_carga', 'en_curso'];
import { type OfertaViaje, OfertaViajeModal } from './viajes/OfertaViaje';
import {
  claveOferta,
  claveOfertaComida,
  comidaALaVista,
  soltarAlVencer,
  viajeALaVista,
} from './viajes/ofertaTiempo';
import { perdidoALaVista, perdidoTrasLectura } from './viajes/viajePerdidoLogica';
import { envioConTope } from './viajes/envioConTope';
import { cargaViva, crearNumeroDeCarga } from './cargaViva';
import { callarAvisosDeOfertaVieja, pararAlarmaOferta } from './sonidoOferta';
import { type SaldoEnRevision, textoSaldoEnRevision } from './billetera/saldoEnRevision';
import {
  type RespuestaCierre,
  type ViajeConductor,
  ViajeActivo,
  viajeEnMapa,
} from './viajes/ViajeActivo';
import {
  falloConsultaViaje,
  guardarViajeLocal,
  lecturaDe,
  leerViajeLocal,
  useFilaSinSenal,
} from './viajes/pasosSinSenal';
import { fijarViajeSinIniciar, lecturaParaRecordatorio } from './viajes/recordatorioInicio';
import { type ViajeSinIniciar, loQueSeVigila } from './viajes/recordatorioLogica';
import { esServicioConEnvio } from './viajes/carga';
import {
  ViajePerdidoConOfertas,
  perdidoLeido,
  type ViajePerdido,
  useViajePerdidoPorMostrar,
} from './viajes/AvisoViajePerdido';
import {
  abrirPagina,
  abrirPanel,
  AvisoCorreo,
  AvisoDeshacer,
  Boton,
  CASILLA_EN_FILA,
  FilaConBoton,
  C,
  ChatPedido,
  MenuCuenta,
  OpcionesCuenta,
  PersonasBloqueadas,
  AjusteMapa,
  VersionInstalada,
  MisCasos,
  selectorDeCapturas,
  ReportarProblema,
  TarjetaAvisosWeb,
  e,
  medirConductorActivo,
  useSesion,
  useSondeo,
  useToqueAviso,
  ofertaDelToque,
  esAvisoDePapeles,
  useAvisosPrimerPlano,
  URL_SERVIDOR,
  capturasConCamara,
  achicarFotoEvidencia,
  Text,
  Modal,
  Deslizador,
  MontoEnMano,
  AnchoDriver,
  FilaDriver,
  ListaDriver,
  BarraActivacionDriver,
  BotonDriver,
  BotonRedondoDriver,
  CabeceraDriverPantalla,
  CodigoALaVistaDriver,
  EstadoConexionDriver,
  FlotanteDriver,
  HojaDriver,
  PildoraGanancias,
  AvisoLugarCuenta,
  AvisoActivarAvisos,
  LoNuevoEnTuApp,
  TarjetaActualizar,
  VERSION_APP,
  lineaDelTelefono,
  useLoNuevo,
  fijarCierreAbierto,
  revisarActualizacion,
  TarjetaInvitacionGerente,
  HojaAvisosApagados,
  useHojaSinAvisos,
  useAvisoActivarVisible,
  useHojaLugar,
  BienvenidaGrupoZona,
  leerTokenGuardado,
  abrirOtraApp,
  almacenTelefono,
  conVentanaPrecision,
  usePaisEmergencia,
} from '@tumbite/movil';
import {
  AnuncioInterno,
  COLOR,
  COLOR_TEXTO_DE_FONDO,
  FilaMonto,
  Icono,
  TarjetaRegalo,
  useEnlaceEntrante,
  useRegaloCuenta,
} from '@tumbite/movil';
import { cargaDeEnlace, desdeGananciasInicio, pantallaDeEnlaceDriver } from '@tumbite/compartido';
import { ActualizarPlay } from '@tumbite/actualizar-play';

/** C-CAMARA-EN-TODA-SUBIDA: la cámara del teléfono, para la pieza común «Tomar foto». */
const CAMARA = {
  pedirPermiso: () => ImagePicker.requestCameraPermissionsAsync(),
  tomar: () => ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 }),
};

/** Pregunta sí/no al repartidor (en el celular con la ventana del sistema; en la web con la del navegador). */
function confirmar(texto: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(texto));
  return new Promise((resolver) =>
    Alert.alert(
      'Divoox',
      texto,
      [
        { text: 'No', style: 'cancel', onPress: () => resolver(false) },
        { text: 'OK', onPress: () => resolver(true) },
      ],
      // C-PASO-GUARDADO-ANTES: en Android otro aviso puede cerrar este sin respuesta: es «no».
      { onDismiss: () => resolver(false) },
    ),
  );
}

type Lugar = {
  nombre: string;
  direccion: string;
  telefono: string;
  lat: number | null;
  lng: number | null;
  /** C-AGUA-RECARGA: el tipo del comercio («restaurante», «agua», «mercado»…). */
  tipo?: string;
};
type Pedido = {
  /** C-DISTANCIA-POR-PAIS: país del pedido (millas en EE. UU.). */
  pais?: string | null;
  id: string;
  estado: string;
  direccion: string;
  notas: string;
  lat: number | null;
  lng: number | null;
  propina: number;
  pagoRepartidor: number;
  bono?: number;
  distanciaKm: number | null;
  restaurante: Lugar;
  segundos?: number;
  ofertaEn?: string;
  fotoRecogida?: { tomadaEn: string; confirmadaEn: string | null } | null;
  minutosParaListo?: number;
  verificado?: boolean;
  llegoRestaurante?: boolean;
  llegoCliente?: boolean;
  /** C-AGUA-RECARGA: recarga de agua (ida y vuelta) con sus paradas. */
  recarga?: RecargaActiva | null;
  /** C-DESLIZAR-ENTREGA: la foto de la puerta ya está en el servidor; falta deslizar. */
  fotoEntregaLista?: boolean;
  distanciaAlLocalKm?: number | null;
  distanciaTotalKm?: number | null;
  minutosEstimados?: number | null;
  articulos?: number;
  noApareceEn?: string | null;
  /** C-CLIENTE-AUSENTE: minutos de espera en la puerta tras avisar (configuración del servidor). */
  esperaAusenteMin?: number;
  excepcionUbicacion?: 'pedida' | 'autorizada' | null;
  entrega?: 'puerta' | 'mano';
  pinRequerido?: boolean;
  requiereEdad?: boolean;
  grupoId?: string | null;
  /** Fase 2 · cobro directo. */
  metodoPago?: 'tarjeta' | 'efectivo' | 'transferencia_repartidor';
  /** Moneda del pedido (C-TARIFAS-PAIS): USD, COP, VES… */
  moneda?: string;
  cobroEstado?: string;
  total?: number;
  /** C-COMIDA-VENEZUELA: lo que cobra en mano, en bolívares de referencia (tasa del día). */
  referenciaCobro?: Referencia | null;
  /** C-BS-EN-MANO: lo que cobra en mano (sin propina), con «sinTasa»; igual al que ve el cliente. */
  enManoCobro?: MontoEnManoTipo | null;
  /** C-PAGO-DIVIDIDO: lo que cubre el Saldo Divoox, cada parte del cobro y si ya confirmó el Pago Móvil. */
  saldoDivoox?: number;
  partesCobro?: { pagoMovil: MontoEnManoTipo | null; efectivo: MontoEnManoTipo | null } | null;
  pagoMovilEstado?: 'recibido' | 'no_recibido' | null;
  /** C-COMIDA-PAGO-RESTAURANTE: la comida la paga el cliente directo al restaurante. */
  pagoComida?: VistaPagoComida | null;
  /** C-CUPON-DIVOOX: lo que paga Divoox por el regalo del cliente (0 sin regalo). */
  regaloDivoox?: number;
  lineas: {
    platoId: string;
    nombreEs: string;
    nombreEn: string;
    cantidad: number;
    opciones?: OpcionElegida[];
  }[];
};
/** Miles con su separador: 2.000 en español, 2,000 en inglés (sin depender de Intl en el celular). */
const miles = (n: number, idioma: string) => {
  const cifras = String(Math.max(0, Math.floor(n)));
  const grupos: string[] = [];
  for (let fin = cifras.length; fin > 0; fin -= 3)
    grupos.unshift(cifras.slice(Math.max(0, fin - 3), fin));
  return grupos.join(idioma === 'en' ? ',' : '.');
};

type Estado = {
  conectado: boolean;
  /** C-CONEXION-CON-PERMISOS: `false` apaga la puerta de permisos. Un servidor viejo no lo manda. */
  exigirPermisos?: boolean;
  /** C-SENAL-NO-DESCONECTA: lo desconectó el sistema (motivo real). Un servidor viejo no lo manda. */
  desconexion?: DesconexionAjena | null;
  /** C-MI-EQUIPO-A-LA-VISTA: es Gerente (lidera un equipo activo). Un servidor viejo no lo manda. */
  lideraEquipo?: boolean;
  pausado?: boolean;
  puntos: number;
  nivel: Nivel;
  /** C-REWARDS-PILOTO: el nivel de reputación (0 a 100), si Rewards está activo para este repartidor. */
  reputacion?: {
    puntaje: number;
    nivel: 'inicial' | 'plata' | 'oro' | 'diamante';
    provisional: boolean;
    siguiente: { nivel: 'inicial' | 'plata' | 'oro' | 'diamante'; faltan: number } | null;
  };
  activo: Pedido | null;
  selfieControlPendiente?: boolean;
  zonaId?: string | null;
  ganarPorTiempo?: { activo: boolean; centavosHora: number; modo: 'oferta' | 'tiempo' };
  /** C-TELEFONO-VUELTA: últimos 4 del teléfono a confirmar por SMS al volver. */
  telefonoPorVerificar?: string | null;
  /** C-TERMINOS-ACTUALIZADOS: versión de los términos que le falta aceptar. */
  terminosPorAceptar?: string | null;
  /** Días sin conectarse cuando son 14 o más (bienvenida de vuelta). */
  vuelveTrasDias?: number | null;
  /** C-PRUEBA-DE-VIDA: cuál de las dos fotos falta. */
  selfieControlFalta?: 'frente' | 'giro' | null;
  /** Otros pedidos del mismo restaurante que lleva en este viaje. */
  agrupados?: Pedido[];
  /** C-OCUPADO-VISIBLE (BRF-1): una ruta Flex o un viaje lo ocupa; no le llegan pedidos de comida. */
  ocupadoEn?: 'ruta_flex' | 'operacion' | null;
  /** C-FLEX-EXCLUSIVO: el bloque de Flex que lo ocupa; todo lo demás está desconectado. */
  bloqueFlex?: {
    rutaId: string;
    nombre: string;
    estado: string;
    empresa: string;
    bloqueDesde: string | null;
    bloqueHasta: string | null;
  } | null;
};
type Billetera = DatosBilletera;

/** Los pedidos de comida que el servidor dice que lleva (el principal y los agrupados). */
const pedidosDe = (e: Estado) =>
  [e.activo, ...(e.agrupados ?? [])].flatMap((p) => (p ? [p.id] : []));

/**
 * La ubicación con un tope de 15 segundos. Si la precisión alta falla (en Android, cuando la
 * persona no activa la «precisión de ubicación» de Google), se pide con precisión normal; si el
 * GPS no responde, se usa la última conocida.
 */
async function ubicacionConLimite(): Promise<Location.LocationObject | null> {
  const tope = new Promise<null>((r) => setTimeout(() => r(null), 15000));
  const actual = Location.getCurrentPositionAsync(
    conVentanaPrecision({ accuracy: Location.Accuracy.High }),
  )
    .catch(() =>
      Location.getCurrentPositionAsync(
        conVentanaPrecision({ accuracy: Location.Accuracy.Balanced }),
      ),
    )
    .catch(() => null);
  const p = await Promise.race([actual, tope]);
  if (p) return p;
  // C-UBICACION-AL-CONECTAR: la última conocida también con tope (en Android puede colgarse).
  return Promise.race([
    Location.getLastKnownPositionAsync({ maxAge: 60000, requiredAccuracy: 100 }).catch(() => null),
    new Promise<null>((r) => setTimeout(() => r(null), 3000)),
  ]);
}

const T = {
  es: {
    vistaMiRuta: 'Mi ruta (paquetes)',
    miRutaAyuda:
      'Rutas de paquetes de las empresas con las que trabajas: carga, entregas y devoluciones.',
    conectado: 'Conectado: recibiendo pedidos',
    desconectado: 'Desconectado',
    conectar: 'Conectarme',
    desconectar: 'Desconectarme',
    sinUbicacion: 'Para recibir pedidos necesitamos tu ubicación mientras usas la app.',
    sinUbicacionFondo:
      'Para conectarte, la ubicación tiene que estar en «Permitir todo el tiempo». Sin eso tu teléfono deja de enviarla con la pantalla apagada y no te llegan viajes.',
    sinBateria:
      'Para conectarte, quita el ahorro de batería de Divoox Driver. Con el ahorro, tu teléfono cierra la app con la pantalla apagada y no te llegan viajes.',
    permisosListos: 'Listo. Ahora desliza para conectarte.',
    darPermiso: 'Dar el permiso',
    quitarAhorro: 'Quitar el ahorro de batería',
    buscandoUbicacion: 'Buscando tu ubicación…',
    ubicacionTarda:
      'No pudimos leer tu ubicación. Revisa que el GPS esté encendido y que Divoox tenga permiso de ubicación, y vuelve a intentar.',
    buscando: 'Buscando pedidos cerca de ti…',
    buscandoAyuda:
      'Es más probable que recibas ofertas en las zonas en rojo del mapa, sobre todo a la hora del almuerzo y de la cena.',
    rutaEnCurso: 'Tienes una ruta de paquetes en curso',
    ocupadoRuta:
      'Mientras tengas la ruta de paquetes no te llegan pedidos de comida. Termínala para volver a recibirlos.',
    ocupadoViaje:
      'Mientras tengas un viaje en curso no te llegan pedidos de comida. Termínalo para volver a recibirlos.',
    rutaPorAceptar: 'Tienes una ruta de paquetes por aceptar',
    rutaParadas: (n: number) => `${n} ${n === 1 ? 'parada' : 'paradas'}`,
    continuarRuta: 'Continuar ruta',
    verRuta: 'Ver la ruta',
    bienvenida: (n: string) => `¡Qué bueno verte de nuevo, ${n}!`,
    bienvenidaNivel: 'El tiempo que estuviste fuera no cambió tu nivel. Conéctate cuando quieras.',
    oferta: 'Nueva oferta',
    ganas: 'Ganas',
    propinaIncluida: 'incluye propina de',
    aceptar: 'Aceptar',
    rechazar: 'No, gracias',
    sinCastigo: 'Rechazar no te baja de nivel.',
    recoger: 'Recoge en',
    entregar: 'Entrega en',
    comoLlegar: 'Cómo llegar',
    fotoRecogida: 'Tomar foto del pedido',
    fotoRecogidaAyuda:
      'Toma la foto de la bolsa cerrada, con el sello o el ticket a la vista. El restaurante la confirma en su pantalla y ahí empieza tu entrega.',
    esperaConfirmacion: 'Foto enviada. Espera que el restaurante confirme en su pantalla.',
    repetirFoto: 'Repetir la foto',
    teFaltan: 'Te faltan',
    alLlegar: 'El botón para entregar aparece cuando llegues a la puerta.',
    confirmandoGps:
      'Estás en la puerta. Confirmando tu ubicación con el GPS (unos segundos, con el celular quieto).',
    gpsImpreciso: 'Tu GPS está impreciso aquí',
    gpsSimulado:
      'Tu celular está usando una ubicación simulada. Apaga la app que la cambia para poder entregar.',
    sinGps: '¿El GPS no te marca en la puerta?',
    sinGpsAyuda:
      'Cuéntanos qué pasa (edificio, garaje, celular sin señal). Soporte lo revisa y te autoriza entregar.',
    pedirExcepcion: 'No puedo confirmar mi ubicación',
    esperandoSoporte:
      'Soporte está revisando tu caso. Mientras tanto, si el GPS te confirma, el botón aparece solo.',
    autorizado: 'Soporte autorizó la entrega sin la confirmación del GPS.',
    fotoEntrega: 'Tomar foto de la entrega',
    fotoLista: 'Foto de la entrega lista',
    otraFoto: 'Tomar otra foto',
    bono: 'Incluye un bono de',
    llamarCliente: 'Llamar al cliente (número oculto)',
    selfieControl: 'Foto de control: confirma que eres tú',
    selfieCasco: 'Selfie con el casco puesto',
    selfieCascoAyuda:
      'En esta ciudad, antes de aceptar viajes en moto, te tomas una foto con el casco puesto. Vale 12 horas.',
    selfieCascoLista: 'Foto enviada. Ya puedes aceptar el viaje.',
    agrupado: 'Pedido agrupado (mismo restaurante, mismo viaje)',
    agrupadoAyuda: 'Lo recoges junto con el principal y lo entregas en su propia dirección.',
    mayorEdad: 'Revisé el documento: quien recibe es mayor de 21',
    mayorEdadAyuda: 'Este pedido tiene productos para mayores de 21: solo en mano y con documento.',
    selfieControlAyuda:
      'De vez en cuando, antes de conectarte, te pedimos una foto de tu cara. Nuestro equipo la compara con la de tu registro. De frente y con buena luz.',
    tomarSelfie: 'Tomarme la foto ahora',
    selfieLista: 'Foto enviada. Ya puedes conectarte.',
    pasoFrente: 'Paso 1 de 2: mira de frente a la cámara.',
    terminosTitulo: 'Actualizamos los términos para conductores',
    terminosAyuda:
      'Antes de conectarte, léelos y acéptalos. Explican cómo funcionan tus ganancias, la seguridad y cómo se resuelven los desacuerdos.',
    terminosLeer: 'Leer los términos',
    terminosAcepto: 'He leído, comprendo y acepto los términos para conductores',
    terminosDeAcuerdo: 'De acuerdo',
    pasoGiro: 'Paso 2 de 2: gira la cabeza ligeramente a la derecha y toma la foto.',
    tomarGiro: 'Tomar la foto mirando a la derecha',
    llamandoCliente:
      'Te estamos llamando. Contesta y te conectamos con el cliente; ninguno ve el número del otro.',
    bonoPorque: 'por tomar un pedido que otros dejaron pasar.',
    pendienteConfirmar:
      'Sin señal: guardamos tu entrega en el celular. Pendiente de confirmar: se envía sola cuando vuelva la señal. No la repitas.',
    pendientes: 'Pendiente de confirmar',
    pendienteEnviado: 'Entrega enviada: ya quedó confirmada.',
    sinCaras:
      'No le tomes foto a la cara de nadie. Deja la comida en la puerta o en las manos del cliente y toma la foto de lado: que se vean solo las manos, la comida y la entrada de la casa.',
    subiendo: 'Enviando la foto…',
    conPinSinFoto:
      'Este pedido se entrega en mano con el PIN del cliente: pídeselo y escríbelo. No se puede dejar con foto.',
    escanear: 'Escanear el código del restaurante',
    escribirCodigo: 'O escribe el número del pedido (4 letras o números)',
    verificar: 'Verificar',
    verificadoOk:
      'Código verificado: es tu pedido. Ahora toma la foto de la bolsa y sales de una, sin esperar al restaurante.',
    cerrar: 'Cerrar',
    noPuedo: 'No puedo seguir con este pedido',
    motivo: 'Cuéntanos por qué. Se le ofrece a otro conductor y no te baja de nivel.',
    soltar: 'Soltar el pedido',
    pidio: {
      puerta: 'El cliente pidió: dejar en la puerta',
      mano: 'El cliente pidió: entregar en mano',
    } as Record<string, string>,
    enMano: 'Entregado en mano',
    deslizarEnMano: 'Desliza: entregado en mano',
    confirmarEnMano: {
      pregunta: '¿Entregaste el pedido en mano?',
      si: 'Entregado',
      no: 'Cancelar',
    },
    pinPedir: 'PIN de 4 dígitos (lo tiene quien recibe, en su app)',
    pinAviso: 'Pídele el código de entrega',
    noAparece: 'El cliente no aparece',
    esperando5: 'Avisamos al cliente. Escríbele por el chat y espera',
    dejarSeguro: 'Dejar en lugar seguro (con foto)',
    clienteAusente: 'Cliente no apareció: cerrar con foto',
    clienteAusenteAyuda:
      'Con PIN la comida no se deja. Toma una foto de la puerta o del lugar como constancia: el pedido se cierra, tú cobras lo tuyo y soporte queda avisado.',
    dondeLoDejas: 'Escribe dónde lo dejas (con el portero, detrás de la maceta…)',
    permisoCamara: 'Para tomar la foto necesitamos permiso para usar la cámara.',
    esperando: 'El restaurante lo está terminando…',
    listoEn: 'Listo en',
    listoYa: 'Ya está listo para recoger.',
    nivel: 'Tu nivel',
    puntos: 'puntos',
    tusPuntos: 'Tus puntos',
    premioDe: 'premio de',
    nivelMaximo: 'Llegaste al nivel más alto: Corona.',
    unPunto: 'Cada punto son 0,10 USD de comisión pagada con tu saldo.',
    faltan: 'Te faltan',
    deCien: 'de 100',
    provisional: 'Provisional: se afina con tus próximas entregas.',
    niveles: { inicial: 'Inicial', plata: 'Plata', oro: 'Oro', diamante: 'Diamante' },
    para: 'para',
    saldo: 'Mis ganancias',
    menu: 'Menú',
    vistaInicio: 'Inicio',
    vistaBilletera: 'Mi billetera',
    vistaDatos: 'Mis datos y vehículo',
    verBilletera: 'Ver mi billetera y movimientos →',
    volverInicio: '← Volver al inicio',
    conectarBanco: 'Conectar mi cuenta bancaria',
    retirarPanel: 'Retirar todo',
    llamar: 'Llamar al restaurante',
    notas: 'Indicaciones',
    retirado: 'Retiro en camino a tu banco.',
    retiroEnProceso: 'Retiro en proceso: Stripe lo está confirmando. Ya salió de tu saldo.',
    pedido: 'Pedido',
  },
  en: {
    vistaMiRuta: 'My route (packages)',
    miRutaAyuda:
      'Package routes from the companies you work with: loading, deliveries and returns.',
    conectado: 'Online: receiving orders',
    desconectado: 'Offline',
    conectar: 'Go online',
    desconectar: 'Go offline',
    sinUbicacion: 'To receive orders we need your location while you use the app.',
    sinUbicacionFondo:
      'To go online, location has to be set to “Allow all the time.” Without it your phone stops sending it when the screen is off and you don’t get requests.',
    sinBateria:
      'To go online, turn off battery saving for Divoox Driver. With it on, your phone closes the app when the screen is off and you don’t get requests.',
    permisosListos: 'Done. Now slide to go online.',
    darPermiso: 'Give permission',
    quitarAhorro: 'Turn off battery saving',
    buscandoUbicacion: 'Finding your location…',
    ubicacionTarda:
      'We couldn’t read your location. Make sure GPS is on and Divoox has location permission, then try again.',
    buscando: 'Looking for orders near you…',
    buscandoAyuda:
      'You’re more likely to get offers in the red areas on the map, especially around lunch and dinner.',
    rutaEnCurso: 'You have a package route in progress',
    ocupadoRuta:
      'While you have a package route, you won’t get food orders. Finish it to start getting them again.',
    ocupadoViaje:
      'While you have a trip in progress, you won’t get food orders. Finish it to start getting them again.',
    rutaPorAceptar: 'You have a package route to accept',
    rutaParadas: (n: number) => `${n} ${n === 1 ? 'stop' : 'stops'}`,
    continuarRuta: 'Continue route',
    verRuta: 'View route',
    bienvenida: (n: string) => `Good to see you again, ${n}!`,
    bienvenidaNivel: 'Your time away didn’t change your level. Go online whenever you like.',
    oferta: 'New offer',
    ganas: 'You earn',
    propinaIncluida: 'includes a tip of',
    aceptar: 'Accept',
    rechazar: 'No, thanks',
    sinCastigo: 'Declining never lowers your level.',
    recoger: 'Pick up at',
    entregar: 'Deliver to',
    comoLlegar: 'Directions',
    fotoRecogida: 'Take a photo of the order',
    fotoRecogidaAyuda:
      'Take a photo of the closed bag with the seal or receipt showing. The restaurant confirms it on their screen, and then your delivery starts.',
    esperaConfirmacion: 'Photo sent. Wait for the restaurant to confirm it on their screen.',
    repetirFoto: 'Retake the photo',
    teFaltan: 'Still',
    alLlegar: 'The button to deliver appears when you reach the door.',
    confirmandoGps:
      'You’re at the door. Confirming your location with GPS (a few seconds, keep the phone still).',
    gpsImpreciso: 'Your GPS is imprecise here',
    gpsSimulado:
      'Your phone is using a mock location. Turn off the app that changes it so you can deliver.',
    sinGps: 'GPS not placing you at the door?',
    sinGpsAyuda:
      'Tell us what’s going on (tall building, garage, no signal). Support reviews it and authorizes the delivery.',
    pedirExcepcion: 'I can’t confirm my location',
    esperandoSoporte:
      'Support is reviewing your case. Meanwhile, if GPS confirms you, the button appears on its own.',
    autorizado: 'Support authorized the delivery without GPS confirmation.',
    fotoEntrega: 'Take the delivery photo',
    fotoLista: 'Delivery photo ready',
    otraFoto: 'Retake photo',
    bono: 'Includes a bonus of',
    llamarCliente: 'Call the customer (masked number)',
    selfieControl: 'Identity check photo: confirm it’s you',
    selfieCasco: 'Selfie with your helmet on',
    selfieCascoAyuda:
      'In this city, before accepting motorcycle rides, you take a photo with your helmet on. It’s valid for 12 hours.',
    selfieCascoLista: 'Photo sent. You can accept the ride now.',
    agrupado: 'Grouped order (same restaurant, same trip)',
    agrupadoAyuda: 'You pick it up with the main one and deliver it to its own address.',
    mayorEdad: 'I checked the ID: the recipient is 21 or older',
    mayorEdadAyuda: 'This order has 21+ items: hand delivery only, with an ID check.',
    selfieControlAyuda:
      'Every so often, before you go online, we ask for a photo of your face. Our team compares it with the one on file. Face the camera in good light.',
    tomarSelfie: 'Take my photo now',
    selfieLista: 'Photo sent. You can go online now.',
    pasoFrente: 'Step 1 of 2: look straight at the camera.',
    terminosTitulo: 'We updated the terms for drivers',
    terminosAyuda:
      'Before you go online, read and accept them. They explain how your earnings work, safety, and how disagreements are resolved.',
    terminosLeer: 'Read the terms',
    terminosAcepto: 'I have read, understand, and accept the driver terms',
    terminosDeAcuerdo: 'I agree',
    pasoGiro: 'Step 2 of 2: turn your head slightly to the right and take the photo.',
    tomarGiro: 'Take the photo looking right',
    llamandoCliente:
      'We’re calling you now. Answer and we’ll connect you with the customer; neither of you sees the other’s number.',
    bonoPorque: 'for taking an order others passed on.',
    pendienteConfirmar:
      'No signal: we saved your delivery on the phone. Pending confirmation: it’s sent on its own when the signal is back. Don’t redo it.',
    pendientes: 'Pending confirmation',
    pendienteEnviado: 'Delivery sent: it’s now confirmed.',
    sinCaras:
      'Never take a photo of anyone’s face. Leave the food at the door or in the customer’s hands and take the photo from the side: only the hands, the food, and the home’s entrance should show.',
    subiendo: 'Sending the photo…',
    conPinSinFoto:
      'This order is handed over in person with the PIN: ask the customer for it and enter it. It can’t be left with a photo.',
    escanear: 'Scan the restaurant’s code',
    escribirCodigo: 'Or type the order number (4 characters)',
    verificar: 'Verify',
    verificadoOk:
      'Code verified: it’s your order. Now photograph the bag and you’re on your way, no need to wait for the restaurant.',
    cerrar: 'Close',
    noPuedo: 'I can’t continue with this order',
    motivo: 'Tell us why. It’s offered to another driver and your level isn’t affected.',
    soltar: 'Release the order',
    pidio: {
      puerta: 'Customer chose: leave at the door',
      mano: 'Customer chose: hand it to them',
    } as Record<string, string>,
    enMano: 'Handed to the customer',
    deslizarEnMano: 'Slide: handed to the customer',
    confirmarEnMano: { pregunta: 'Did you hand the order over?', si: 'Delivered', no: 'Cancel' },
    pinPedir: '4-digit PIN (the person receiving has it in their app)',
    pinAviso: 'Ask for the delivery code',
    noAparece: 'Customer isn’t here',
    esperando5: 'We told the customer. Message them in the chat and wait',
    dejarSeguro: 'Leave in a safe spot (with photo)',
    clienteAusente: 'Customer didn’t show: close with photo',
    clienteAusenteAyuda:
      'With a PIN the food isn’t left behind. Take a photo of the door or the spot as proof: the order is closed, you get paid and support is notified.',
    dondeLoDejas: 'Where are you leaving it (with the doorman, behind the planter…)',
    permisoCamara: 'To take the photo, we need permission to use the camera.',
    esperando: 'The restaurant is finishing it…',
    listoEn: 'Ready in',
    listoYa: 'Ready for pickup now.',
    nivel: 'Your level',
    puntos: 'points',
    tusPuntos: 'Your points',
    premioDe: 'reward of',
    nivelMaximo: 'You reached the top level: Crown.',
    unPunto: 'Each point is USD 0.10 of commission paid from your balance.',
    faltan: 'You need',
    deCien: 'out of 100',
    provisional: 'Provisional: it gets sharper with your next deliveries.',
    niveles: { inicial: 'Starter', plata: 'Silver', oro: 'Gold', diamante: 'Diamond' },
    para: 'to reach',
    saldo: 'My earnings',
    menu: 'Menu',
    vistaInicio: 'Home',
    vistaBilletera: 'My wallet',
    vistaDatos: 'My details and vehicle',
    verBilletera: 'See my wallet and activity →',
    volverInicio: '← Back to home',
    conectarBanco: 'Connect my bank account',
    retirarPanel: 'Cash out all',
    llamar: 'Call the restaurant',
    notas: 'Instructions',
    retirado: 'Cash-out on its way to your bank.',
    retiroEnProceso:
      'Withdrawal in progress: Stripe is confirming it. It already left your balance.',
    pedido: 'Order',
  },
};

/** En el aviso de abajo: se desconectó de todo, no de un servicio. */
const TODO = 'todo';

/** C-CAMIONES-FUERA-DE-TIENDA: el paquete de tienda sin Camiones no abre ni pinta nada de esa sección. */
const CON_CAMIONES = camionesEnEstaCompilacion();

export function Inicio() {
  // C-UNIDAD-ELEGIDA: millas o kilómetros, lo que el repartidor eligió (vale para toda la app).
  const unidadDistancia = useUnidadDistancia();
  useKeepAwake();
  const {
    api,
    idioma,
    cambiarIdioma: cambiarIdiomaSesion,
    usuario,
    permisosPorExplicar,
  } = useSesion();
  // C-ELEGIR-MAPAS: «Cómo llegar» deja elegir la app de mapas, igual que en Flex.
  const abrirMapa = (lat: number | null, lng: number | null, direccion: string) =>
    void comoLlegar({ lat, lng, direccion }, idioma);
  // El idioma de los avisos al celular sigue al de la app (antes se quedaba el del registro).
  const cambiarIdioma = useCallback(
    (i: Idioma) => {
      cambiarIdiomaSesion(i);
      void api.pedir('PUT', '/datos/cuentas/idioma', { idioma: i }).catch(() => undefined);
    },
    [api, cambiarIdiomaSesion],
  );
  const td = textosDriver(idioma);
  // El mapa ocupa lo que queda de pantalla: la mitad en celulares normales.
  const altoVentana = useWindowDimensions().height;
  const alturaMapa = Math.max(240, Math.round(altoVentana * 0.42));
  // C-FOTO-CARA-A-LA-VISTA: cuánto se deslizó el inicio, para llevar el motivo de «no te puedes
  // conectar» a la vista si quedó tapado por la barra de abajo o por la cabecera.
  const desplazado = useRef(0);
  const motivoRef = useRef<View>(null);
  const t = enIdioma(T, idioma);
  const [estado, setEstado] = useState<Estado | null>(null);
  // C-EMERGENCIA-LLAMA-PRIMERO: el número de emergencias se sabe aunque la app se abra sin señal.
  const paisEmergencia = usePaisEmergencia(usuario?.id, paisDelCodigoZona(estado?.zonaId));
  const [ofertas, setOfertas] = useState<Pedido[]>([]);
  // Divoox Moto (M4): la oferta de un viaje y el viaje en curso (otra operación, no un pedido).
  const [ofertasViaje, setOfertasViaje] = useState<OfertaViaje[]>([]);
  const [viajeActivo, setViajeActivo] = useState<ViajeConductor | null>(null);
  // C-UN-VIAJE-UN-CONDUCTOR: el viaje que dejó de ser suyo (el pasajero canceló o pidió otro): la
  // pantalla roja «Esta carrera ya no es tuya, no vayas», por encima de todo hasta «Entendido».
  const [viajePerdido, setViajePerdido] = useState<ViajePerdido | null>(null);
  const perdidoVista = useViajePerdidoPorMostrar(viajePerdido);
  // C-CIERRE-VIAJE-QUEDA: el cierre del viaje («Viaje terminado» / «Envío entregado»: cobro y
  // calificación). Se guarda ANTES de mandar el paso final y se sigue pintando hasta «Listo» aunque el
  // sondeo ya no vea el viaje; vive solo en memoria (si la app se reinicia, nadie queda atrapado).
  const [cierreViaje, setCierreViaje] = useState<CierreViaje<
    ViajeConductor,
    RespuestaCierre
  > | null>(null);
  // C-ACTUALIZAR-COMO-LOS-GRANDES: con el cierre abierto no sale nada de actualizar ni se reinicia.
  const cierreAbierto = cierreViaje !== null;
  useEffect(() => {
    fijarCierreAbierto('viaje', cierreAbierto);
    return () => fijarCierreAbierto('viaje', false);
  }, [cierreAbierto]);
  // C-VIAJE-SIN-SENAL: los pasos guardados sin conexión se ven encima de lo último que dijo el
  // servidor (la pantalla avanza) y salen solos cuando vuelve la señal.
  const recargarTrasEnvio = useRef<() => void>(() => undefined);
  const confirmarCierreEnFila = useCallback((id: string, r: RespuestaCierre) => {
    setCierreViaje((c) =>
      c?.viaje.id === id && c.respuesta?.sinSenal ? cierreConRespuesta(c, r) : c,
    );
  }, []);
  const sinSenal = useFilaSinSenal(
    api,
    usuario?.id,
    () => recargarTrasEnvio.current(),
    confirmarCierreEnFila,
  );
  const servidorRespondio = useRef(false);
  useEffect(() => {
    // La app se abrió sin conexión con un viaje en curso: el viaje sigue en pantalla.
    void leerViajeLocal<ViajeConductor>().then((guardado) => {
      if (guardado && !servidorRespondio.current) setViajeActivo((v) => v ?? guardado);
    });
  }, []);
  const viajeActivoRef = useRef(viajeActivo);
  viajeActivoRef.current = viajeActivo;
  const viajeConFila = useMemo(
    () => (viajeActivo ? viajeConPasosGuardados(viajeActivo, sinSenal.fila) : null),
    [viajeActivo, sinSenal.fila],
  );
  /** La última lectura del GPS tomada para un paso (la del momento en que deslizó). */
  const lecturaDelPaso = useRef<LecturaPaso | null>(null);
  // C-CIERRE-SIN-PROMESA. «Entendido» consume el aviso, nunca habilita
  // repetir terminar sobre la última foto local si el refresco se quedó sin red.
  const candidata = pantallaViaje(viajeConFila, cierreViaje);
  const pantallaDelViaje =
    candidata && sinSenal.cobroTerminal(candidata.viaje.id) ? null : candidata;
  const viajeMostrado = pantallaDelViaje?.viaje ?? null;
  // Mientras se ve el cierre (el servidor ya no lo cuenta ocupado), las ofertas nuevas van encima.
  const ofertasSobreCierre = pantallaDelViaje?.modo === 'cierre';
  const scrollLienzo = useRef<ScrollView>(null);
  // C-VEHICULO-DIRECTO: el pedido de abrir el alta del vehículo y dónde está el perfil en «Mis datos».
  const [pedirAgregar, setPedirAgregar] = useState(0);
  const yPerfil = useRef(0);
  const alAbrirAgregar = useCallback(() => {
    setPedirAgregar(0);
    setTimeout(
      () =>
        scrollLienzo.current?.scrollTo({ y: Math.max(0, yPerfil.current - 120), animated: true }),
      150,
    );
  }, []);
  // El cierre (cobro en efectivo y calificación) aparece desde arriba, no donde quedó el deslizador.
  const cierreRespondido = Boolean(cierreViaje?.respondido);
  useEffect(() => {
    if (cierreRespondido) scrollLienzo.current?.scrollTo({ y: 0, animated: false });
  }, [cierreRespondido]);
  const [billetera, setBilletera] = useState<Billetera | null>(null);
  const [error, setError] = useState('');
  // C-MOTO-CIUDAD: la ciudad pide la selfie con casco antes de aceptar viajes en moto.
  const [pideCasco, setPideCasco] = useState(false);
  const [cambiando, setCambiando] = useState(false);
  // C-CADA-BARRA-SU-ORDEN: una sola orden a la vez, también si llegan dos en el mismo instante.
  const ordenEnCurso = useRef(false);
  const [rutaFlex, setRutaFlex] = useState<RutaFlexInicio | null>(null);
  // C-FLEX-PARADA-ACTUAL: el botón fijo «Parada actual» de «Mi ruta», fuera de lo que se desplaza.
  const [pieFlex, setPieFlex] = useState<ReactNode>(null);
  // C-BOTON-SOBRE-BARRA: la acción principal de la hoja va fija sobre la barra de abajo.
  const accionFija = useRegistroAccionFija();
  const [altoBarra, setAltoBarra] = useState(0);
  // C-VIAJE-MAPA-COMPLETO: el viaje está en modo mapa (hoja corta): sin la barra de abajo.
  const [viajeModoMapa, setViajeModoMapa] = useState(false);
  // C-UNA-HOJA-A-LA-VEZ: el aviso de IA espera a que «¿Dónde vives?» esté cerrada.
  const hojaLugar = useHojaLugar();
  // C-AVISOS-PARA-TODOS: la tarjeta «Activa los avisos» arriba del inicio y, al conectarse sin
  // avisos, la hoja que lo dice claro (sin avisos no llegan carreras con la app cerrada).
  const verAvisoAvisos = useAvisoActivarVisible();
  // C-REFERIDOS-CLIENTES-CONDUCTOR: «Invita a tus clientes» solo si su ciudad tiene el programa encendido.
  const invitaClientesActivo = useInvitaClientesActivo(api);
  const [vista, setVista] = useState<
    | 'inicio'
    | 'billetera'
    | 'datos'
    | 'pedidos'
    | 'calificaciones'
    | 'avisos'
    | 'alta'
    | 'miRuta'
    | 'camiones'
    | 'turnos'
    | 'seguridad'
    | 'agregar'
    | 'clientesFijos'
    | 'miEquipo'
    | 'invitaClientes'
    | 'miCodigo'
    | 'miLinea'
    | 'puntosPorMedir'
    | 'asiTeVen'
    | 'ayuda'
    | 'papeles'
    | 'vehiculo'
    | 'fotosVehiculo'
    | 'agregarCarga'
    | 'cuenta'
  >('inicio');
  // C-ESTOY-AQUI: cuántas tareas de medición tiene asignadas (el renglón solo sale si tiene alguna).
  const [medicion, setMedicion] = useState<{ tareas: number; faltan: number }>({
    tareas: 0,
    faltan: 0,
  });
  useEffect(() => {
    if (vista !== 'inicio' && vista !== 'cuenta') return;
    let vivo = true;
    api
      .pedir<{ tareas: Parameters<typeof porMedir>[0] }>('GET', '/datos/conductor/mediciones')
      .then((r) => {
        const lista = Array.isArray(r?.tareas) ? r.tareas : [];
        if (vivo) setMedicion({ tareas: lista.length, faltan: porMedir(lista) });
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api, vista]);
  // C-CAMIONES-CLASIFICADOS: la entrada solo sale con un camión aprobado y Camiones abierto en su
  // ciudad. `vez` rehace la pantalla cuando un aviso nuevo lleva a otra carga u otro flete.
  const entradaCamiones = useEntradaCamiones(api, vista);
  const [destinoCamiones, setDestinoCamiones] = useState<{
    vez: number;
    destino: DestinoCamiones | null;
  }>({ vez: 0, destino: null });
  const abrirCamiones = () => {
    setDestinoCamiones((d) => ({ vez: d.vez + 1, destino: null }));
    setVista('camiones');
  };
  // C-REDISENO-DRIVER: la pestaña de abajo desde la que se abrió una pantalla (a dónde vuelve «‹»).
  const [ultimaPestana, setUltimaPestana] = useState<Pestana>('inicio');
  // C-ENLACE-MI-EQUIPO: divoox.com/driver/equipo (WhatsApp al Gerente de Zona) abre «Mi equipo» de una
  // vez, en la app instalada o en la web, ya con la sesión puesta.
  const enlaceEntrante = useEnlaceEntrante();
  const [enlaceAtendido, setEnlaceAtendido] = useState<string | null>(null);
  if (enlaceEntrante !== enlaceAtendido) {
    setEnlaceAtendido(enlaceEntrante);
    if (pantallaDeEnlaceDriver(enlaceEntrante) === 'miEquipo') {
      setUltimaPestana('cuenta');
      setVista('miEquipo');
    }
    // C-ANUNCIO-FLOTA-PESADA: divoox.com/driver/camion abre el registro con el camión ya elegido.
    if (pantallaDeEnlaceDriver(enlaceEntrante) === 'agregarCarga') setVista('agregarCarga');
    // C-CAMIONES-AVISO-DICE-DONDE: el correo de una carga (divoox.com/carga/<id>) abre ESA carga, y
    // divoox.com/cargas, la lista.
    const deCarga = CON_CAMIONES && cargaDeEnlace(enlaceEntrante);
    if (deCarga) {
      setDestinoCamiones((x) => ({ vez: x.vez + 1, destino: { seccion: 'cargas', ...deCarga } }));
      setVista('camiones');
    }
  }
  // C-VEHICULO-SIN-FOTOS: el vehículo guardado al que le faltan las fotos, y si en esta apertura ya se
  // abrieron solas (una sola vez).
  const [fotosDe, setFotosDe] = useState<VehiculoDeFotos | null>(null);
  const fotosSolasVistas = useRef(false);
  const abrirFotosDe = (v: VehiculoDeFotos) => {
    setFotosDe(v);
    setVista('fotosVehiculo');
  };
  const [hojaDestino, setHojaDestino] = useState(false);
  const [oculto, ocultar] = useState(false);
  const [intentoFondos, releerFondos] = useState(0);
  const [falloPrepago, marcarFalloPrepago] = useState(false);
  const [falloFondos, marcarFalloFondos] = useState(false);
  const [todasCargas, verTodasCargas] = useState(false);
  const [pestanaGan, setPestanaGan] = useState<'ganancias' | 'billetera'>('ganancias');
  // C-RETIRO-PAGO-MOVIL: «Prefiero cobrar en la oficina de mi Gerente» abre el cobro con clave.
  const borradorRecarga = useBorradorRecarga(usuario?.id);
  const [revisionOficina, actualizarOficina] = useState(0);
  const [revisionRetiro, actualizarRetiro] = useState(0);
  const [abrirOficina, setAbrirOficina] = useState(0);
  const [oficinaDisponible, setOficinaDisponible] = useState(false);
  // La billetera (saldo, recargas, retiros) con los informes en su propia pestaña.
  const [viajes, setViajes] = useState(false);
  const [comprando, setComprando] = useState(false);
  const verBilletera = (saldo = false) => {
    setViajes(saldo);
    verTodasCargas(false);
    setComprando(saldo && borradorRecarga.abierto);
    scrollLienzo.current?.scrollTo({ y: 0, animated: false });
    setPestanaGan('billetera');
    setUltimaPestana('ganancias');
    setVista('billetera');
  };
  const verSaldoViajes = () => verBilletera(true);
  // El toque de un aviso llega por una función fija (useCallback): lee siempre la última versión.
  const verBilleteraRef = useRef(verBilletera);
  verBilleteraRef.current = verBilletera;
  const [altoInicio, setAltoInicio] = useState(0);
  // Cada pantalla nueva arranca arriba (antes heredaba lo deslizado de la anterior).
  useEffect(() => {
    scrollLienzo.current?.scrollTo({ y: 0, animated: false });
  }, [vista]);
  // Lo que flota arriba del mapa (escudo, ganancias, barra de activación): la hoja empieza debajo.
  const [altoArriba, setAltoArriba] = useState(72);
  // C-ESPERA-EN-MAPA (Richard, 20 dic 2026): conectado y esperando, la hoja va recogida y manda el
  // mapa. `era` recuerda si ya estaba esperando: cada espera nueva arranca recogida.
  const [espera, setEspera] = useState({ era: false, abierta: false });
  const [sigueInicio, setSigueInicio] = useState(true);
  const [toqueMapaInicio, setToqueMapaInicio] = useState(0);
  const { ajusteZoom: ajusteZoomInicio, ajustar: ajustarZoomInicio } = useZoomViaje();
  const margenAbajoInicio = useSafeAreaInsets().bottom;
  // C-MAPA-VUELVE-A-SEGUIR: en la espera el mapa también vuelve solo a seguirlo (a los segundos de
  // soltarlo y al regresar a la app).
  useEffect(() => {
    if (sigueInicio) return;
    const reloj = setTimeout(
      () => setSigueInicio(true),
      faltaParaVolverASeguir(toqueMapaInicio, Date.now()),
    );
    return () => clearTimeout(reloj);
  }, [sigueInicio, toqueMapaInicio]);
  useEffect(() => {
    const alVolver = AppState.addEventListener('change', (e) => {
      if (e === 'active') setSigueInicio(true);
    });
    return () => alVolver.remove();
  }, []);
  const [altoHoja, setAltoHoja] = useState(0);
  // C-CAMPANA-SE-VACIA (23 nov 2026): el punto de la campana es lo que todavía no vio (lo cuenta el
  // servidor por cuenta); abrir «Avisos» lo deja en cero. Se lee al volver al inicio, nada más.
  const [campanaSinLeer, setCampanaSinLeer] = useState(0);
  useEffect(() => {
    if (vista !== 'inicio' || !usuario) return;
    let vivo = true;
    void api
      .pedir<{ sinLeer?: number }>('GET', '/datos/repartidor/avisos')
      .then((r) => {
        if (vivo) setCampanaSinLeer(Number(r.sinLeer ?? 0));
      })
      .catch((x: unknown) => console.warn('campana: no se pudo leer', x));
    return () => {
      vivo = false;
    };
  }, [api, vista, usuario]);
  // C-ASISTENTE-DRIVER: los papeles del conductor (asistente de verificación y «Tus papeles»).
  const papeles = usePapeles(api);
  const recargarPapeles = papeles.recargar;
  // A dónde vuelve el asistente al salir: al inicio o al perfil, según desde dónde se abrió.
  const [vueltaPapeles, setVueltaPapeles] = useState<'inicio' | 'datos'>('inicio');
  const abrirPapeles = (desde: 'inicio' | 'datos') => {
    setVueltaPapeles(desde);
    // C-PEDIDO-CON-BOTON: se leen SIEMPRE de nuevo al abrir. Con los de cuando se abrió la app, lo que
    // el equipo pidió después no salía: el paso decía «ya está aprobado», sin botón para la foto.
    void recargarPapeles();
    setVista('papeles');
  };
  // C-PEDIDO-CON-BOTON: al volver a la app se releen (como mucho cada dos minutos), para que la
  // tarjeta «Hay que repetir una foto» salga sin tener que cerrar Driver.
  const papelesLeidosEn = useRef(Date.now());
  useEffect(() => {
    const alVolver = AppState.addEventListener('change', (e) => {
      if (e !== 'active' || Date.now() - papelesLeidosEn.current < 120_000) return;
      papelesLeidosEn.current = Date.now();
      void recargarPapeles();
    });
    return () => alVolver.remove();
  }, [recargarPapeles]);
  // C-AVISOS-GENERALES: el botón de un aviso de Divoox abre su pantalla (o la tienda para actualizar).
  const irDesdeAviso = (destino: DestinoBotonAviso) => {
    setAvisoGeneralDelToque(null);
    if (destino === 'billetera') return verBilletera();
    if (destino === 'tienda') {
      if (Platform.OS === 'web') return window.location.reload();
      // C-IOS-SIN-PLAY: en iPhone, solo el App Store (si Driver ya tiene su ficha); nunca Google Play.
      const tienda = Platform.OS === 'ios' ? APP_STORE.driver : playDeApp('repartidor');
      if (tienda) abrirOtraApp(tienda);
      return;
    }
    if (destino === 'papeles') return abrirPapeles('inicio');
    if (destino === 'datos' || destino === 'miEquipo' || destino === 'vehiculo')
      setUltimaPestana('cuenta');
    setVista(destino);
  };
  // C-QUE-TE-FALTA: lo que le falta para recibir carreras, calculado por el servidor con la regla
  // del reparto. Se lee al entrar al inicio, al volver a él y después de conectarse o de un «no».
  const [faltas, setFaltas] = useState<FaltaServidor[] | null>(null);
  // C-REGISTRO-TODO-EL-PAIS: su ciudad todavía no abre. Los pasos son para dejar la cuenta lista y el
  // bloque de conectarse dice que no hay viajes en su ciudad (`piezas/esperaCiudadTextos`).
  const [enEspera, setEnEspera] = useState(false);
  const cargarFaltas = useCallback(async () => {
    try {
      const r = await api.pedir<{ faltas: FaltaServidor[]; enEspera?: boolean }>(
        'GET',
        '/datos/conductor/que-te-falta',
      );
      setFaltas(r.faltas);
      setEnEspera(r.enEspera === true);
    } catch (x) {
      // Sin señal se queda lo último que se vio; la próxima vuelta al inicio lo vuelve a pedir.
      console.warn('que te falta', x);
    }
  }, [api]);
  useEffect(() => {
    if (vista !== 'inicio' && vista !== 'datos' && vista !== 'cuenta') return;
    const primero = setTimeout(() => void cargarFaltas(), 0);
    return () => clearTimeout(primero);
  }, [vista, cargarFaltas]);
  const [masPerfil, setMasPerfil] = useState(false);
  // C-CUENTA-SIN-SALTO: sin señal, las filas de Cuenta salen igual pasada una espera corta, que
  // cuenta desde que ENTRA a Cuenta. Si salieron por la espera, se quedan abiertas aunque la
  // respuesta llegue después (plegarlas entonces sería el mismo salto bajo el dedo).
  const [esperaFaltasVencida, setEsperaFaltasVencida] = useState(false);
  useEffect(() => {
    if (vista !== 'cuenta' || faltas !== null || esperaFaltasVencida) return;
    const t = setTimeout(() => {
      setEsperaFaltasVencida(true);
      setMasPerfil(true);
    }, ESPERA_FILAS_CUENTA_MS);
    return () => clearTimeout(t);
  }, [vista, faltas, esperaFaltasVencida]);
  // C-QUE-TE-FALTA: el vehículo que se completa o corrige desde el bloque de arriba.
  const [tipoVehiculo, setTipoVehiculo] = useState<'moto' | 'carro'>('moto');
  // C-FOTO-CARA-A-LA-VISTA: por qué el servidor no lo dejó conectarse; va pegado a la barra.
  const [motivoConexion, setMotivoConexion] = useState<{
    texto: string;
    campo?: string;
    servicio?: string;
    /** C-REGISTRO-TODO-EL-PAIS: su ciudad todavía no abre. No es un fallo: se dice con calma. */
    calma?: boolean;
  } | null>(null);
  useEffect(() => {
    if (!motivoConexion) return;
    const reloj = setTimeout(() => {
      motivoRef.current?.measureInWindow((_x, y, _ancho, alto) => {
        // Lo visible: debajo de la cabecera y encima de la barra de pestañas.
        const arriba = 96;
        const abajo = altoVentana - 96;
        const sobra = y + alto - abajo;
        const falta = arriba - y;
        if (sobra > 0)
          scrollLienzo.current?.scrollTo({ y: desplazado.current + sobra + 12, animated: true });
        else if (falta > 0)
          scrollLienzo.current?.scrollTo({
            y: Math.max(0, desplazado.current - falta - 12),
            animated: true,
          });
      });
    }, 80);
    return () => clearTimeout(reloj);
  }, [motivoConexion, altoVentana]);
  // C-SERVICIOS-CONECTADOS: el panel de servicios (varios conectados a la vez, pausa al llevar uno).
  const servicios = usePanelServicios(api, 0);
  const ts = textosServicios(idioma);
  const [cambiandoServicio, setCambiandoServicio] = useState<string | null>(null);
  const [desconectado, setDesconectado] = useState<{
    id: string;
    nombre: string;
    texto: string;
  } | null>(null);
  const [servicioAgregar, setServicioAgregar] = useState<ServicioPanel | null>(null);
  const [cuentaArriba, setCuentaArriba] = useState(false);
  // Flex · Fase 3: tocar un aviso de ruta abre «Mi ruta» directamente en esa ruta.
  const [rutaDelAviso, setRutaDelAviso] = useState<string | null>(null);
  // C-CHAT-VIAJE-LLEGA: tocar el aviso de un mensaje abre el viaje con el chat abierto.
  const [chatDelAviso, setChatDelAviso] = useState(0);
  // C-AVISOS-GENERALES: tocar en el celular un aviso de Divoox abre «Avisos» con ese aviso abierto.
  const [avisoGeneralDelToque, setAvisoGeneralDelToque] = useState<string | null>(null);
  const alTocarAviso = useCallback(
    (d: Record<string, unknown>) => {
      // C-VEHICULO-SIN-FOTOS: vino por un aviso; en esta apertura no se le abren las fotos solas.
      fotosSolasVistas.current = true;
      // C-OFERTA-NO-DISPONIBLE (8 dic 2026, Guayana): la oferta tocada que ya no se puede aceptar dice
      // «Este viaje ya no está disponible» y por qué, en vez de abrir una pantalla vacía. Si sigue,
      // la hoja de la oferta ya la muestra (el sondeo la trae).
      const oferta = ofertaDelToque(d);
      if (oferta) {
        void api
          .pedir<{ disponible: boolean; titulo?: string; cuerpo?: string }>(
            'GET',
            `/datos/conductor/ofertas/${encodeURIComponent(oferta.id)}/estado?tipo=${oferta.tipo}`,
          )
          .then((r) => {
            if (r.disponible || !r.titulo) return;
            if (Platform.OS === 'web') window.alert(`${r.titulo}\n\n${r.cuerpo ?? ''}`);
            else Alert.alert(r.titulo, r.cuerpo ?? '');
          })
          .catch((e: unknown) => console.warn('oferta: no se pudo saber si sigue disponible', e));
        return;
      }
      // C-AVISO-DE-PAPELES-ABRE-PAPELES: el aviso de un papel (pedido, aprobado, por vencer) abre
      // «Tus papeles», leídos de nuevo para que salga lo que el equipo acaba de pedir.
      if (esAvisoDePapeles(d)) {
        setVueltaPapeles('inicio');
        void recargarPapeles();
        setVista('papeles');
        return;
      }
      // C-AYUDA-PARA-RECARGAR: «te quedaste sin saldo» abre el saldo, donde se recarga.
      if (esAvisoDeSaldo(d)) {
        verBilleteraRef.current(true);
        return;
      }
      if (d.tipo === 'aviso_general' && typeof d.avisoId === 'string') {
        setAvisoGeneralDelToque(d.avisoId);
        setVista('avisos');
        return;
      }
      if (d.tipo === 'viaje' && d.mensaje === '1') {
        setVista('inicio');
        setChatDelAviso(Date.now());
        return;
      }
      // C-EQUIPO-LIDER-AVISO: «alguien entró con tu código» abre «Mi equipo» del líder.
      if (d.tipo === 'equipo_nuevo' || d.tipo === 'linea_solicitud') {
        setUltimaPestana('cuenta');
        setVista('miEquipo');
        return;
      }
      // C-CAMIONES-CLASIFICADOS: una carga nueva, un mensaje o un flete abre Camiones en ese caso.
      const camiones = CON_CAMIONES && destinoDelAviso(d);
      if (camiones) {
        // En medio de un viaje, una carga nueva espera: le salta en la hoja al terminar.
        if (viajeActivoRef.current && esperaAlViaje(camiones)) return;
        setDestinoCamiones((x) => ({ vez: x.vez + 1, destino: camiones }));
        setVista('camiones');
        return;
      }
      if (d.tipo === 'flex' && typeof d.rutaId === 'string') {
        setRutaDelAviso(d.rutaId);
        setVista('miRuta');
        return;
      }
      // C-GERENTE-CONTACTO: «Completa los datos para tu equipo» abre «Datos para mi equipo» en su panel.
      if (d.tipo === 'gerente_completar_datos' && typeof d.ruta === 'string')
        void abrirPanel(api, URL_SERVIDOR, d.ruta, idioma).catch(() => {});
    },
    [api, idioma, recargarPapeles],
  );
  useToqueAviso(alTocarAviso);
  // C-GERENTE-CONTACTO: «Tu Gerente de Zona» (o Soporte Divoox), para el inicio y «Mi equipo».
  const miGerente = useMiGerente(api);
  // C-GERENTE-VE-CON-PERMISO: su líder no lo ve en el mapa hasta que lo acepte aquí.
  const ubicacionLider = useUbicacionLider(api, miGerente?.ubicacionLider);
  const [ayudaAbierta, setAyudaAbierta] = useState(false);
  // C-CAMILA-CHAT: «Habla con soporte» del perfil abre Ayuda directo en el chat.
  const [ayudaEnChat, setAyudaEnChat] = useState(false);
  const tg = textosGrandes(idioma);
  const [periodo, setPeriodo] = useState<'hoy' | 'semana' | 'mes'>('hoy');
  const [seccionPerfil, setSeccionPerfil] = useState<
    'vehiculo' | 'documentos' | 'moto' | 'carro' | 'viajes' | 'soporte' | null
  >(null);
  const [mostrarChat, setMostrarChat] = useState(true);
  // 0.5b-2: si recibe los llamados de «hay mucha demanda en tu zona» (lo apaga aquí).
  const [llamados, setLlamados] = useState<boolean | null>(null);
  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ recibir: boolean }>('GET', '/datos/repartidor/llamados')
      .then((r) => {
        if (vivo) setLlamados(r.recibir);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api]);
  const cambiarLlamados = useCallback(() => {
    if (llamados === null) return;
    const nuevo = !llamados;
    setLlamados(nuevo);
    void api
      .pedir('PUT', '/datos/repartidor/llamados', { recibir: nuevo })
      .catch(() => setLlamados(!nuevo));
  }, [api, llamados]);
  // Desde cuándo está conectado en esta sesión (el servidor no lo guarda).
  const [conectadoDesde, setConectadoDesde] = useState<number | null>(null);
  // El error de la recarga automática va aparte: si no, cada recarga borraba el aviso de un botón.
  const sinRedUbicacion = useSinRed();
  const [sinRedOfertas, indicarSinRed] = useState(false);
  const consultaFondos = useRef<Consulta<Billetera>>(null);
  const [errorCarga, setErrorCarga] = useState('');
  const [aviso, setAviso] = useState('');
  // C-BATERIA-AL-CONECTAR: la hoja que pide dejar Driver sin ahorro de batería (Android).
  const bateria = usePedirBateria(!!viajeActivo);
  const actualizarBateria = bateria.actualizar;
  const avisoBateria = bateria.mostrar ? (
    <AvisoRestriccion idioma={idioma} alPosponer={bateria.posponer} />
  ) : null;
  // C-SENAL-NO-DESCONECTA: el aviso grande de «te desconectamos» que el conductor ya cerró.
  const [desconexionDescartada, setDesconexionDescartada] = useState<string | null>(null);
  const desconexionVisible = desconexionPorMostrar({
    cargado: estado !== null,
    conectado: !!estado?.conectado,
    desconexion: estado?.desconexion,
    descartada: desconexionDescartada,
  });
  usePantallaEncendidaWeb(!!estado?.conectado);
  // C-BATERIA-AL-CONECTAR: también quien ya venía conectado al abrir la app (antes solo al tocar
  // «Conectarse»): si el ahorro de batería sigue encendido para Driver, se le pide quitarlo.
  const yaConectado = !!estado?.conectado;
  const conectadoAhora = useRef(yaConectado);
  conectadoAhora.current = yaConectado;
  // C-ACTUALIZAR-COMO-LOS-GRANDES: al conectarse o desconectarse cambia lo que le toca (tarjeta o
  // pantalla de actualizar): se vuelve a mirar en el momento, no a los 30 segundos.
  useEffect(() => revisarActualizacion(), [yaConectado]);
  const situacionActual = useCallback(() => api.trabajoEnCurso(), [api]);
  const revisarBateria = bateria.revisar;
  useEffect(() => {
    if (yaConectado) void revisarBateria();
  }, [yaConectado, revisarBateria]);
  // Cola sin señal: lo que no se pudo mandar se guarda en el celular y se reintenta solo.
  const cola = useMemo(
    () =>
      crearCola({
        leer: () => AsyncStorage.getItem('tumbite.cola-entregas'),
        escribir: (v) => AsyncStorage.setItem('tumbite.cola-entregas', v),
      }),
    [],
  );
  const [pendientes, setPendientes] = useState<Pendiente[]>([]);
  const vigilante = useRef<Location.LocationSubscription | null>(null);
  // C-LATIDO-UBICACION: la última lectura del GPS, para el latido de cada 2 minutos.
  const ultimaLectura = useRef<Location.LocationObject | null>(null);
  // Dónde está ahora (para saber si ya llegó a la puerta y mostrar el botón de entregar).
  const [aqui, setAqui] = useState<{ lat: number; lng: number } | null>(null);
  // C-MAPA-SIGUE-AL-CONDUCTOR: hacia dónde va y a qué velocidad, según el GPS (para girar el mapa).
  const [curso, setCurso] = useState<{ rumbo: number | null; velocidad: number | null } | null>(
    null,
  );
  // C-MAPA-AL-ABRIR (17 dic 2026): el mapa del inicio abre en el acto con la última posición conocida
  // (la que guardó la app y, al instante, la del sistema) mientras el GPS da la lectura de verdad. SOLO
  // para dibujar el mapa: `aqui` sigue siendo lo que dio el GPS y nada que decida usa estos puntos.
  const [posGuardada, setPosGuardada] = useState<PuntoApertura | null>(null);
  const [posSistema, setPosSistema] = useState<PuntoApertura | null>(null);
  const ultimaGuardada = useRef<PuntoGuardado | null>(null);
  useEffect(() => {
    let vivo = true;
    void (async () => {
      const g = await leerUltimaPosicion(almacenTelefono);
      ultimaGuardada.current = g;
      if (vivo && g) setPosGuardada({ lat: g.lat, lng: g.lng });
      const permiso = await Location.getForegroundPermissionsAsync().catch(() => null);
      if (!permiso?.granted) return;
      const s = await Promise.race([
        Location.getLastKnownPositionAsync({ maxAge: 60000, requiredAccuracy: 100 }).catch(
          () => null,
        ),
        new Promise<null>((r) => setTimeout(() => r(null), 1500)),
      ]);
      if (vivo && s) setPosSistema({ lat: s.coords.latitude, lng: s.coords.longitude });
    })();
    return () => {
      vivo = false;
    };
  }, []);
  useEffect(() => {
    if (!aqui) return;
    void guardarUltimaPosicion(almacenTelefono, aqui, ultimaGuardada.current).then((n) => {
      ultimaGuardada.current = n;
    });
  }, [aqui]);
  const centroApertura = centroAlAbrir({ aqui, sistema: posSistema, guardada: posGuardada });
  const [aceptoTerminos, setAceptoTerminos] = useState(false);
  // Precisión del GPS en metros (la reporta el celular); se manda con cada ubicación.
  const [precision, setPrecision] = useState<number | null>(null);
  // G2: el celular dice que la ubicación es simulada (Android); no cuenta para llegar.
  const [gpsSimulado, setGpsSimulado] = useState(false);
  const [motivoGps, setMotivoGps] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  // C-DESLIZAR-ENTREGA: la foto de la puerta tomada en este celular (aunque espere señal para subir).
  const [fotoTomada, setFotoTomada] = useState<Record<string, string>>({});
  // Verificar el pedido en el restaurante (QR o número), soltarlo, y la entrega en la puerta.
  const [escaneando, setEscaneando] = useState(false);
  // C-QR-UNA-VEZ: la cámara dispara la lectura varias veces seguidas; se verifica una sola.
  const qrLeido = useRef(false);
  // C-FOTO-PUERTA: la fila de la tarjeta del pedido (la hoja de las fotos se abre debajo de ella).
  const filaPedido = useRef<View>(null);
  const [permisoCamara, pedirCamara] = useCameraPermissions();
  const [codigo, setCodigo] = useState('');
  const [motivo, setMotivo] = useState('');
  const [nota, setNota] = useState('');
  const [pinEntrega, setPinEntrega] = useState('');
  const [mayorEdad, setMayorEdad] = useState(false);
  const [tic, setTic] = useState(() => Date.now());
  // C-SESION-TERMINADA (18 nov 2026): este reloj vuelve a pintar TODO el inicio. Cada segundo solo
  // cuando hay una cuenta atrás en segundos («el cliente no aparece»); si no, cada 30 s (el tiempo
  // conectado se muestra en horas y minutos). Antes pintaba la pantalla entera cada segundo siempre.
  const relojSegundos = Boolean(estado?.activo?.noApareceEn);
  useEffect(() => {
    const reloj = setInterval(() => setTic(Date.now()), relojSegundos ? 1000 : 30_000);
    return () => clearInterval(reloj);
  }, [relojSegundos]);
  // C-AUDITIVA-REPARTIDOR: la oferta vibra más fuerte si lo marcó en Seguridad.
  useEffect(() => {
    cargarAccesibilidad(api).catch((x: unknown) => console.warn('accesibilidad', x));
  }, [api]);

  const recargarPanel = servicios.cargar;
  // C-PREGUNTA-CORTA (F0-7, 16 dic 2026): cada 5 s va solo la pregunta corta («¿hay algo nuevo para
  // mí?», una llamada a la base). El estado y las ofertas, cada minuto o cuando hay algo nuevo; los
  // servicios, la billetera y Flex, cada cinco minutos, cuando hay algo nuevo o al abrir su
  // pantalla. Con la pregunta apagada en el servidor (Configuración → «Pregunta corta de las
  // apps»), la vuelta es la de siempre: todo cada 5 s, sin actualizar la app.
  const cargarUltima = useRef<((alcance: AlcanceCarga) => Promise<unknown>) | null>(null);
  const apiUltima = useRef(api);
  const [preguntaCorta] = useState(() =>
    crearPreguntaCorta({
      preguntar: async () => {
        try {
          const r = await apiUltima.current.pedir<RespuestaPreguntaCorta>(
            'GET',
            '/datos/pregunta-corta?app=driver',
          );
          indicarSinRed(false);
          return r;
        } catch (x) {
          if (x instanceof ErrorApi) indicarSinRed(x.sinConexion);
          throw x;
        }
      },
      cargar: (alcance) => cargarUltima.current?.(alcance) ?? false,
      // C-DRIVER-POCOS-MEGAS: con la pregunta apagada, servicios, billetera y Flex una vez por minuto
      // (no en cada vuelta de 5 s); estado, ofertas y viaje siguen en cada vuelta.
      comoAntesTodoCadaMs: 60_000,
    }),
  );
  // C-OFERTA-SOBRE-BLOQUEO: cuántas cargas hechas con la app a la vista dijeron qué ofertas hay.
  const [ofertasSabidas, setOfertasSabidas] = useState(0);
  const vecesAlFrente = useRef(0);
  // C-OFERTA-PRIMERO: ¿en la carga anterior estaba conectado y libre para un viaje?
  // C-OFERTA-SOBRE-BLOQUEO: si la abrió una oferta encima del bloqueo, la primera carga también las pide a
  // la vez que el estado (si resulta que no puede recibirlas, la carga las vacía, como siempre).
  const [abiertaPorOferta] = useState(sobreBloqueo);
  const libreAntes = useRef(abiertaPorOferta);
  // C-ACEPTAR-NO-SE-PEGA: cada carga lleva su número; lo que llega tarde no pisa lo nuevo.
  const [numeros] = useState(crearNumeroDeCarga);
  const [avisoAceptar, setAvisoAceptar] = useState<AvisoDeAceptar | null>(null);
  const avisoAceptarRef = useRef(avisoAceptar);
  avisoAceptarRef.current = avisoAceptar;
  const irAlInicio = useCallback(() => {
    setAyudaEnChat(false);
    setUltimaPestana('inicio');
    setVista('inicio');
  }, []);
  const pintarEstado = useCallback(
    (e: Estado, pedidaEn = Date.now()) => {
      // La duda se resolvió a su favor: se le lleva a su pedido.
      if (pedidosDe(e).some((id) => id === avisoAceptarRef.current?.id)) irAlInicio();
      setEstado(e);
      // C-FLEX-EXCLUSIVO: con un bloque de Flex, el inicio y «Pedidos» pasan a la ruta y se quedan
      // ahí también al cerrarlo, hasta que el conductor toque «Volver al inicio» (así ve su pago).
      if (e.bloqueFlex) setVista((x) => (x === 'inicio' || x === 'pedidos' ? 'miRuta' : x));
      if (e.conectado) setConectadoDesde((d) => d ?? Date.now());
      else setConectadoDesde(null);
      setAvisoAceptar((a) =>
        avisoTrasLectura(a, { de: 'pedido', suyos: pedidosDe(e), ahora: pedidaEn }),
      );
    },
    [irAlInicio],
  );
  const cargar = useCallback(
    async (alcance: AlcanceCarga = 'todo') => {
      const todo = alcance === 'todo';
      const aLaVista = AppState.currentState === 'active';
      const vuelta = vecesAlFrente.current;
      const n = numeros.nueva();
      const pedidaEn = Date.now();
      let viajeLeido = true;
      // C-DRIVER-POCOS-MEGAS: en la vuelta de siempre, servicios y Flex van cada vuelta (el conductor
      // los ve cambiar: «llevando…», el bloque que se cierra); solo la billetera, lo más pesado, va
      // una vez por minuto.
      const vivo = todo || alcance === 'vivo';
      // C-SERVICIOS-CONECTADOS: el panel de servicios se lee junto con el estado (al cargar todo y
      // tras conectar, aceptar o terminar algo).
      if (vivo) void recargarPanel();
      try {
        // C-FLEX-RUTA-EN-INICIO: la ruta de paquetes activa se ve en el inicio, como en Amazon Flex.
        if (vivo)
          api
            .pedir<{ rutas: RutaFlexInicio[] }>('GET', '/datos/v1/flex/conductor/rutas')
            .then((r) =>
              setRutaFlex(r.rutas.find((x) => RUTA_FLEX_ACTIVA.includes(x.estado)) ?? null),
            )
            .catch(() => undefined);
        // C-OFERTA-PRIMERO: si en la carga anterior estaba libre, las ofertas de viaje salen a la vez
        // que el estado y se ven apenas llegan (antes, al final de la fila: 2 a 4 s más en Venezuela).
        await cargaViva({
          libreAntes: libreAntes.current,
          estado: () => api.pedir<Estado>('GET', '/datos/repartidor/estado'),
          comida: async () =>
            (await api.pedir<{ ofertas: Pedido[] }>('GET', '/datos/repartidor/ofertas')).ofertas,
          // Viajes de Moto: el viaje en curso manda; si no hay, las ofertas (el servidor nunca da las dos).
          viaje: () =>
            api
              .pedir<{
                operacion: ViajeConductor | null;
                perdido?: ViajePerdido | null;
              }>('GET', '/datos/conductor/operaciones/actual')
              .catch((x: unknown) => {
                // C-VIAJE-SIN-SENAL: sin conexión el viaje NO desaparece de la pantalla (antes un corte
                // de señal justo aquí lo borraba); se queda lo último que dijo el servidor.
                if (x instanceof ErrorApi && x.sinConexion) throw x;
                viajeLeido = false;
                return falloConsultaViaje(x);
              }),
          ofertasViaje: async () =>
            (
              await api.pedir<{ ofertas: OfertaViaje[] }>(
                'GET',
                '/datos/conductor/operaciones/ofertas',
              )
            ).ofertas,
          alEstado: (e) => {
            if (!numeros.vale(n, 'estado')) return;
            pintarEstado(e, pedidaEn);
            setAvisoAceptar((a) => conRespuesta(a, Date.now()));
          },
          alComida: (o) => {
            if (numeros.vale(n, 'comida')) setOfertas(o);
          },
          alViaje: (v) => {
            if (!numeros.vale(n, 'viaje')) return;
            servidorRespondio.current = true;
            void guardarViajeLocal(v.operacion);
            setViajeActivo(v.operacion);
            // C-UN-VIAJE-UN-CONDUCTOR: lo que diga el servidor; sin viaje en curso, la pantalla roja que
            // ya estaba se queda hasta «Entendido».
            setViajePerdido((antes) => perdidoTrasLectura(antes, v, perdidoLeido));
            if (v.operacion && v.operacion.id === avisoAceptarRef.current?.id) irAlInicio();
            // C-ABRIENDO-SIN-DESCONECTAR: un error no es un «no tienes viaje».
            if (!viajeLeido) return;
            setAvisoAceptar((a) =>
              avisoTrasLectura(a, {
                de: 'viaje',
                suyos: v.operacion ? [v.operacion.id] : [],
                ahora: pedidaEn,
                perdidoId: v.perdido?.id,
              }),
            );
          },
          alOfertasViaje: (o) => {
            if (numeros.vale(n, 'ofertasViaje')) setOfertasViaje(o);
          },
        }).then((r) => {
          if (numeros.vieja(n)) return;
          const { estado: s, viaje: v } = r;
          indicarSinRed(false);
          libreAntes.current = r.libre;
          if (
            cargaDiceQueOfertasHay({
              aLaVista,
              mismaVuelta: vuelta === vecesAlFrente.current,
              ofertasLeidas: r.ofertasLeidas,
            })
          )
            setOfertasSabidas((n) => n + 1);
          // C-CIERRE-VIAJE-QUEDA: un viaje NUEVO en curso, o un pedido de comida aceptado, suelta el
          // cierre del anterior.
          setCierreViaje((c) => cierreVigente(c, v.operacion, Boolean(s.activo)));
        });
        // Contestó un «Aceptar» mientras viajaba: esta carga cuenta lo de antes. No es una lectura buena.
        if (numeros.vieja(n)) return false;
        if (todo) {
          setBilletera(
            await unaLectura(
              consultaFondos,
              () => api.pedir<Billetera>('GET', '/datos/billetera'),
              api,
            ),
          );
          marcarFalloFondos(false);
        }
        setErrorCarga('');
        // Una carga hecha por una acción, un aviso o al volver al frente cuenta como la última.
        preguntaCorta.cargado(alcance);
      } catch (x) {
        if (numeros.vieja(n)) return false;
        if (x instanceof ErrorApi) indicarSinRed(x.sinConexion);
        setErrorCarga(x instanceof ErrorApi ? x.message : String(x));
        return false;
      }
    },
    [api, recargarPanel, preguntaCorta, numeros, pintarEstado, irAlInicio],
  );
  // C-ACEPTAR-NO-SE-CUELGA: volvió la red con un «Aceptar» en duda. Una sola pregunta por vuelta.
  useEffect(() => {
    if (!sinRedOfertas && avisoAceptarRef.current?.tipo === 'duda') void cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sinRedOfertas]);
  useEffect(() => {
    cargarUltima.current = cargar;
    apiUltima.current = api;
  }, [cargar, api]);

  // C-VIAJE-SIN-SENAL: cuando la fila guardada sale, se relee el estado; si el servidor devolvió un
  // paso, se le dice al conductor con las palabras del servidor. C-RECHAZO-NO-SE-PIERDE: solo
  // «Entendido» lo da por leído, y si hay otro sale después; el «Viaje terminado» que se pintó sin
  // conexión y el servidor no aceptó se suelta.
  useEffect(() => {
    recargarTrasEnvio.current = () => void cargar();
  }, [cargar]);
  useAvisoPasoDevuelto(sinSenal.devuelto, sinSenal.cerrarAviso, idioma);
  // Al llegar el rechazo, no al leerlo: un aviso viejo no quita el cierre bueno de un segundo intento.
  const rechazosVistos = useRef(new WeakSet<object>());
  useEffect(() => {
    for (const d of sinSenal.porLeer) {
      if (rechazosVistos.current.has(d)) continue;
      rechazosVistos.current.add(d);
      setCierreViaje((c) => cierreTrasRechazo(c, d.operacionId));
    }
  }, [sinSenal.porLeer]);
  // C-SESION-TERMINADA: el estado cada 5 s; si falla, cada vez más espaciado (antes cada 5 s pasara
  // lo que pasara, también con la sesión vencida).
  // Estado y ofertas no pueden llegar tarde: con fallos, como mucho cada 20 s.
  // C-PREGUNTA-CORTA: cada vuelta pregunta primero si hay algo nuevo (o carga todo, como antes, si
  // el servidor la tiene apagada).
  useSondeo(preguntaCorta.vuelta, 5000, true, true, { topeMs: ESPERA_MAXIMA_CRITICA_MS });
  // C-OFERTA-SOBRE-BLOQUEO: abierta por una oferta, la carga sale ya, sin esperar la pregunta corta. Una
  // sola vez y solo en esa apertura.
  const cargaDeOferta = useRef(abiertaPorOferta);
  useEffect(() => {
    if (!cargaDeOferta.current) return;
    cargaDeOferta.current = false;
    void cargar('critico');
  }, [cargar]);
  // C-AVISOS-PRIMER-PLANO: con la app abierta ningún aviso se descarta en silencio; el de una oferta
  // trae la oferta YA (su hoja y su alarma salen en cualquier pantalla), sin esperar el sondeo.
  useAvisosPrimerPlano('repartidor', () => void cargar());
  // C-TIEMPO-RESPUESTA-OFERTA: lo que quedó sin mandar sale al abrir y al volver. Sin nada, no pregunta.
  const mandarTiempos = useCallback(
    () =>
      enviarTiempos((tiempos) =>
        api.pedir('POST', '/datos/conductor/ofertas/tiempos', { tiempos }),
      ),
    [api],
  );
  useEffect(() => {
    void mandarTiempos();
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active') void mandarTiempos();
    });
    return () => sub.remove();
  }, [mandarTiempos]);
  // C-OFERTA-VENCIDA-SE-CIERRA (robot, 18 nov 2026): al volver la app al frente (el conductor estaba
  // en otra app) se pregunta YA: una oferta no puede aparecer con la cuenta atrás ya gastada.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active') void cargar();
    });
    return () => sub.remove();
  }, [cargar]);
  // Las ofertas que este teléfono vio llegar a 0 s: la tarjeta se cierra sola y no vuelve a salir
  // (la reoferta del mismo viaje trae otro vencimiento: es otra tarjeta).
  // C-ZONA-CONDUCTOR-NUEVO (robot, 18 nov 2026): el conductor nuevo que todavía no se conectó ni
  // eligió ciudad quedaba en Miami; su primera ubicación del mapa fija su ciudad (una vez por sesión).
  const zonaPedida = useRef(false);
  // C-OFERTA-SUENA-EN-BUCLE: al cerrar sesión (el inicio se desmonta) nunca queda sonando.
  useEffect(() => () => pararAlarmaOferta('sesion'), []);
  useEffect(() => {
    if (!aqui || zonaPedida.current) return;
    zonaPedida.current = true;
    void api
      .pedir<{ cambio: boolean }>('POST', '/datos/conductor/zona-por-ubicacion', aqui)
      .then((r) => {
        if (r.cambio) {
          void recargarPanel();
          void cargar();
          // C-PAPELES-TRAS-CIUDAD: con la ciudad ya real, sus papeles son los de su país.
          void recargarPapeles();
        }
      })
      .catch((e: unknown) => console.warn('zona por ubicación', e));
  }, [aqui, api, cargar, recargarPanel, recargarPapeles]);
  const [vencidasAqui, setVencidasAqui] = useState<ReadonlySet<string>>(() => new Set());
  const vencer = (clave: string) =>
    setVencidasAqui((v) => (v.has(clave) ? v : new Set([...v, clave].slice(-50))));
  // C-ACEPTAR-NO-SE-PEGA: la oferta que se está aceptando se queda a la vista, la misma hoja, aunque una
  // carga ya no la traiga o llegue otra: si se quitara, la espera se quedaría muda.
  const [aceptando, setAceptando] = useState<
    | { de: 'viaje'; oferta: OfertaViaje; confirmada: boolean }
    | { de: 'pedido'; oferta: Pedido; confirmada: boolean }
    | null
  >(null);
  // C-ABRIENDO-SIN-DESCONECTAR: del toque en Aceptar a la respuesta, aunque la hoja ya se haya ido.
  const [aceptarEnCurso, setAceptarEnCurso] = useState<AceptarEnCurso | null>(null);
  const abriendoTrabajo = useTrabajoPorAbrir({
    enCurso: aceptarEnCurso,
    aviso: avisoAceptar,
    confirmada: Boolean(aceptando?.confirmada),
    sinRed: sinRedOfertas,
    idioma,
  });
  // C-ACEPTAR-NO-SE-CUELGA: al vencer, la que se estaba aceptando también suelta la pantalla. Si el servidor
  // dijo que sí, el viaje sale al preguntar.
  const vencerHoja = (clave: string) => {
    vencer(clave);
    setAceptando((a) => soltarAlVencer(a, clave));
  };
  const ofertaViaje = viajeALaVista(aceptando, ofertasViaje, vencidasAqui);
  // Revisor (18 nov 2026): si la primera venció aquí, pasa a la siguiente.
  // C-OFERTA-VENCIDA-SE-CIERRA en comida: la clave lleva la hora de la oferta (la reoferta sí sale).
  const ofertaComida = comidaALaVista(
    aceptando,
    ofertas,
    vencidasAqui,
    estado ? pedidosDe(estado) : [],
  );
  // C-OFERTA-SOBRE-BLOQUEO: Driver abierto encima del bloqueo por una oferta. Al cerrarse la oferta,
  // si aceptó se pide desbloquear para seguir con el viaje; si no, vuelve el bloqueo. Al arrancar todavía
  // no hay oferta: se espera a que cargue (antes se soltaba ahí mismo y la oferta salía muda).
  const hayOfertaAVista = Boolean(ofertaViaje || ofertaComida);
  const conViajeAhora = Boolean(viajeActivo);
  const [guardiaBloqueo] = useState(() =>
    crearGuardiaBloqueo({ sobreBloqueo, soltar: soltarBloqueo, pedirDesbloqueo }),
  );
  // La tapa (TapaBloqueo.tsx) cubre la app encima del bloqueo mientras no haya oferta a la vista.
  useLayoutEffect(() => {
    const tapaElViaje = Boolean(viajeMostrado) && !ofertasSobreCierre;
    enPantalla.poner({ hayOferta: hayOfertaAVista && !tapaElViaje, conViaje: conViajeAhora });
  }, [hayOfertaAVista, conViajeAhora, viajeMostrado, ofertasSobreCierre]);
  useEffect(() => () => enPantalla.poner({ hayOferta: false, conViaje: false }), []);
  useEffect(() => {
    guardiaBloqueo.revisar({ hayOferta: hayOfertaAVista, conViaje: conViajeAhora });
  }, [guardiaBloqueo, hayOfertaAVista, conViajeAhora]);
  // El aviso de la oferta suena hasta que suena la alarma propia, o hasta que el servidor dice que ya no
  // hay ninguna (venció o la tomó otro).
  useEffect(() => {
    if (!ofertasSabidas || hayOfertaAVista) return;
    callarAvisosDeOfertaVieja();
    guardiaBloqueo.sinOferta();
  }, [guardiaBloqueo, ofertasSabidas, hayOfertaAVista]);
  // Con la app a la vista, los avisos viejos de «ya no es tuya» se van de la bandeja.
  useEffect(() => {
    void limpiarAvisosAlAbrir();
    const sub = AppState.addEventListener('change', (e) => {
      if (e !== 'active') return;
      vecesAlFrente.current += 1;
      void limpiarAvisosAlAbrir();
      guardiaBloqueo.alVolver();
    });
    return () => {
      sub.remove();
      guardiaBloqueo.fin();
    };
  }, [guardiaBloqueo]);
  const pantallaCompleta = usePedirPantallaCompleta(!!estado?.conectado);
  // C-AVISOS-PARA-TODOS: conectado sin avisos, la hoja que lo dice (con descanso; la oferta va primero).
  const hojaSinAvisos = useHojaSinAvisos(Boolean(ofertaViaje || ofertaComida));
  // C-TIMBRE-BIENVENIDA (18 dic 2026, Richard): «Vamos a probar que te lleguen los viajes». La tarjeta sale
  // con la cuenta aprobada y estando conectado; la oferta de prueba manda sobre la hoja (la oferta va primero).
  const timbre = useTimbreBienvenida({
    api,
    idioma,
    conectado: !!estado?.conectado,
    ocupado: Boolean(ofertaViaje || ofertaComida || viajeActivo),
  });

  // C-FLEX-EXCLUSIVO (Richard, 16 nov 2026): con un bloque de Flex, el inicio cambia entero al modo
  // bloque (la ruta, con la banda «todo lo demás está desconectado»). Comida, envíos y viajes no se
  // ven ni se pueden conectar hasta terminar el bloque.
  const enBloque = Boolean(estado?.bloqueFlex);

  // C-VEHICULO-SIN-FOTOS (26 dic 2026): quien cerró la app antes de las fotos vuelve directo a ellas.
  useFotosSolas({
    api,
    vistasRef: fotosSolasVistas,
    interrumpido:
      vista !== 'inicio' ||
      Boolean(enlaceEntrante) ||
      Boolean(viajeActivo || viajePerdido || estado?.activo) ||
      hayOfertaAVista ||
      enBloque ||
      cierreAbierto,
    hojaEncima:
      hojaSinAvisos.abierta ||
      bateria.ver ||
      pantallaCompleta.ver ||
      hojaLugar !== 'cerrada' ||
      hayQueMostrarAvisoIa(papeles.v),
    cargado: estado !== null,
    faltas,
    abrir: abrirFotosDe,
  });
  // C-CAMIONES-CLASIFICADOS: «Cargas para tu camión» salta sola, nunca encima de un viaje, una oferta
  // ni otra hoja; si algo la frena, espera.
  const hojaCargas = useHojaCargas({
    api,
    vista,
    conCamion: entradaCamiones !== null,
    conectado: !!estado?.conectado,
    ocupado:
      estado === null ||
      Boolean(viajeActivo || viajePerdido || estado?.activo) ||
      hayOfertaAVista ||
      enBloque ||
      cierreAbierto,
    otraHoja:
      hojaSinAvisos.abierta ||
      bateria.ver ||
      pantallaCompleta.ver ||
      timbre.fase !== 'cerrada' ||
      hojaLugar !== 'cerrada' ||
      hayQueMostrarAvisoIa(papeles.v) ||
      ubicacionLider.preguntar ||
      hojaDestino ||
      escaneando,
  });

  // C-LO-NUEVO-EN-TU-APP: después de actualizar, qué cambió. En el Inicio, sin nada en curso y sin otra hoja.
  const pedirLoNuevo = useCallback(
    (desde: string | null) =>
      api.pedir<RespuestaLoNuevo>(
        'GET',
        `/datos/conductor/lo-nuevo${desde ? `?desde=${encodeURIComponent(desde)}` : ''}`,
      ),
    [api],
  );
  // La ventana de «ubicación todo el tiempo» vive en la raíz y se abre sola: nunca una encima de otra.
  const [divulgando, setDivulgando] = useState(divulgacionAbierta());
  useEffect(() => alCambiarDivulgacion(setDivulgando), []);
  const loNuevo = useLoNuevo({
    app: 'repartidor',
    pedir: pedirLoNuevo,
    libre:
      vista === 'inicio' &&
      estado !== null &&
      !(viajeActivo || viajePerdido || estado.activo || estado.ocupadoEn) &&
      !hayOfertaAVista &&
      !enBloque &&
      !cierreAbierto &&
      !hojaSinAvisos.abierta &&
      !bateria.ver &&
      !pantallaCompleta.ver &&
      timbre.fase === 'cerrada' &&
      hojaLugar === 'cerrada' &&
      !divulgando &&
      !ubicacionLider.preguntar &&
      !hojaDestino &&
      !escaneando &&
      !hojaCargas.visible &&
      !hayQueMostrarAvisoIa(papeles.v),
  });
  // Los datos del teléfono son solo para quien llegó al chat desde ahí: al salir, se olvidan.
  const [datosParaSoporte, setDatosParaSoporte] = useState<string | null>(null);
  const enElChat = vista === 'ayuda' && ayudaEnChat;
  if (!enElChat && datosParaSoporte !== null) setDatosParaSoporte(null);

  // C-MAPA-DEMANDA: las zonas con más pedidos de la última hora, cada minuto (como el «Dash Now»).
  const [zonasDemanda, setZonasDemanda] = useState<ZonaDemanda[]>([]);
  const [monedaDemanda, setMonedaDemanda] = useState('USD');
  const latAqui = aqui ? Math.round(aqui.lat * 100) / 100 : null;
  const lngAqui = aqui ? Math.round(aqui.lng * 100) / 100 : null;
  const leerDemanda = useCallback(async () => {
    if (latAqui == null || lngAqui == null) return;
    const r = await api.pedir<{ zonas: ZonaDemanda[]; moneda?: string }>(
      'GET',
      `/datos/repartidor/demanda?lat=${latAqui}&lng=${lngAqui}`,
    );
    setZonasDemanda(r.zonas);
    if (r.moneda) setMonedaDemanda(r.moneda);
  }, [api, latAqui, lngAqui]);
  useSondeo(leerDemanda, 60_000, latAqui != null && lngAqui != null);

  // Lo pendiente se reintenta cada 10 segundos; lo que el servidor rechaza se muestra y se descarta.
  const textoEnviado = t.pendienteEnviado;
  const reintentarCola = useCallback(async () => {
    {
      const r = await cola.reintentar(async (p) => {
        if (p.tipo === 'foto') {
          const blob = await (await fetch(p.cuerpo)).blob();
          await api.subirFoto(blob, p.ruta);
        } else await api.pedir('POST', p.ruta, JSON.parse(p.cuerpo) as unknown);
      });
      setPendientes(await cola.listar());
      if (r.enviados.length) {
        setAviso(textoEnviado);
        await cargar();
      }
      if (r.rechazados.length) setError(r.rechazados.map((x) => x.error).join(' '));
      // Quedan pendientes sin poder mandarse: la próxima vuelta espera más.
      return r.enviados.length > 0 || (await cola.listar()).length === 0;
    }
  }, [api, cargar, cola, textoEnviado]);
  useEffect(() => {
    void cola.listar().then(setPendientes);
  }, [cola]);
  useSondeo(reintentarCola, 10_000, true, false);

  /** La foto como «data:» para guardarla en el celular si no hay señal. */
  const comoDataUrl = (blob: Blob) =>
    new Promise<string>((ok, mal) => {
      type Lector = {
        result: unknown;
        onload: (() => void) | null;
        onerror: (() => void) | null;
        readAsDataURL: (b: Blob) => void;
      };
      const lector = new (globalThis as unknown as { FileReader: new () => Lector }).FileReader();
      lector.onload = () => ok(String(lector.result));
      lector.onerror = () => mal(new Error('foto'));
      lector.readAsDataURL(blob);
    });

  /**
   * Sin señal o con un error pasajero del servidor, la entrega se guarda en la cola y se reintenta
   * sola (C-COLA-ERROR-PASAJERO); si el servidor la rechaza de verdad, se muestra el motivo.
   */
  async function guardarSiSinSenal(x: unknown, p: Omit<Pendiente, 'id' | 'creadoEn'>) {
    if (!sePuedeReintentar(x)) return false;
    await cola.agregar(p);
    setPendientes(await cola.listar()); // la tarjeta «Pendiente de confirmar» lo explica
    return true;
  }

  // Al salir de la pantalla (cerrar sesión, cambiar de cuenta) el GPS de fondo se apaga.
  // C-SESION-TERMINADA: también cuando la sesión vence (la app vuelve a entrar y el inicio se
  // desmonta): el modo queda «apagado» para que la tarea no se vuelva a armar sola.
  // C-APP-NO-APAGA-EL-RASTREO (12 dic 2026): Android destruye esta pantalla cuando el conductor pasa a
  // otra app en un celular con poca memoria; ahí NO se apaga nada (sigue conectado). Solo sin sesión.
  useEffect(
    () => () => {
      void leerTokenGuardado()
        .catch(() => null)
        .then((token) => {
          if (!apagarRastreoAlSalir(Boolean(token))) return;
          fijarModoRastreo('apagado');
          void detenerUbicacionFondo();
        });
    },
    [],
  );

  // C-UN-VIAJE-UN-CONDUCTOR: el viaje que lleva viaja con su ubicación (el servidor rechaza la de un
  // viaje que ya no es suyo). Si al volver la señal resulta que ya no lo es, la pantalla roja al
  // instante y el inicio se vuelve a leer.
  useEffect(() => {
    fijarViajeRastreado(viajeActivo?.id ?? null);
  }, [viajeActivo?.id]);
  const viajeRastreadoId = viajeActivo?.id ?? null;
  // C-INICIO-IMPOSIBLE-DE-OLVIDAR: con «Llegué» y sin iniciar (también guardado sin señal), se vigila si
  // rueda. Sin respuesta del servidor todavía no se sabe si hay viaje: no se borra lo vigilado.
  const seVigila = JSON.stringify(
    loQueSeVigila(viajeConFila, esServicioConEnvio(viajeConFila?.servicio_id), {
      titulo: textosMapaViaje(idioma).recordatorioTitulo,
      cuerpo: textosMapaViaje(idioma).recordatorioTexto,
    }),
  );
  const sinViajeSeguro = estado !== null;
  useEffect(() => {
    const v = JSON.parse(seVigila) as ViajeSinIniciar | null;
    if (v || sinViajeSeguro) void fijarViajeSinIniciar(v);
  }, [seVigila, sinViajeSeguro]);
  useEffect(
    () =>
      alPerderViaje((p) => {
        setViajePerdido(
          p ?? (viajeRastreadoId ? { id: viajeRastreadoId, envio: false, motivo: 'otro' } : null),
        );
        void cargar();
      }),
    [cargar, viajeRastreadoId],
  );

  // C-GPS-PANTALLA-APAGADA: se rastrea conectado o con un pedido, viaje o ruta en curso; nunca
  // desconectado sin trabajo. Activo manda cada 25 m; libre cada 250 m; quieto, el latido de 2 min.
  // C-APP-NO-APAGA-EL-RASTREO: sin el estado del servidor todavía (app recién abierta, sin señal), el
  // rastreo no se toca (null): antes contaba como «desconectado» y apagaba el servicio.
  const modoGps = modoRastreoSiSeSabe(estado !== null, {
    conectado: !!estado?.conectado,
    pedidoActivo: !!estado?.activo,
    viajeActivo: !!viajeActivo,
    // Ruta de paquetes ya en marcha (cargando o repartiendo), no solo ofrecida.
    rutaFlexActiva: rutaFlex?.estado === 'en_carga' || rutaFlex?.estado === 'en_curso',
  });
  useEffect(() => {
    if (modoGps === null) return;
    fijarModoRastreo(modoGps);
    if (modoGps === 'apagado') {
      vigilante.current?.remove();
      vigilante.current = null;
      void detenerUbicacionFondo();
      return;
    }
    let vivo = true;
    let ultimoEnvio: { lat: number; lng: number; en: number } | null = null;
    // C-BATERIA-EN-VIAJE. Lectura local del estado de Android, sin pedir GPS ni consultar la red.
    const mirarBateria = observarRestriccionBateria(
      tg.fondo,
      (viaje) => vivo && conectadoAhora.current && (viajeActivoRef.current?.id ?? null) === viaje,
      actualizarBateria,
    );
    let revisionBateria: ReturnType<typeof setInterval> | undefined;
    const vigilarBateria = () => {
      if (Platform.OS !== 'android' || AppState.currentState !== 'active') return false;
      if (modoGps === 'activo') revisionBateria ??= setInterval(mirarBateria, 15_000);
      return mirarBateria();
    };
    vigilarBateria();
    const mandar = (p: Location.LocationObject, forzar = false) => {
      const cuerpo = cuerpoUbicacion(p);
      if (!forzar && !tocaMandarSegunModo(modoGps, ultimoEnvio, cuerpo)) return;
      ultimoEnvio = { lat: cuerpo.lat, lng: cuerpo.lng, en: Date.now() };
      // C-LATIDO-UBICACION: viaja con la hora de la lectura y la del envío; el servidor no cuenta
      // como señal nueva una lectura vieja. C-UN-VIAJE-UN-CONDUCTOR: sin señal, a la cola del
      // teléfono (la misma de la tarea de fondo) y todo junto al volver.
      return enviarUbicacionConCola(cuerpo, modoGps, true).catch(() => undefined);
    };
    // GPS en segundo plano (punto 23): sigue mandando posición con la pantalla apagada o detrás del
    // mapa. La primera vez, una explicación antes del cuadro del sistema (como Dasher).
    void iniciarUbicacionFondo({
      titulo: tg.fondo.titulo,
      cuerpo: tg.fondo.cuerpo,
      explicacion: tg.fondo.explicacion,
    });
    // C-MAPA-SIGUE-AL-CONDUCTOR: con trabajo en curso la app abierta lee la posición cada segundo
    // (el mapa se mueve con el carro); esperando, cada pocos segundos. Lo que se manda al servidor
    // lo sigue decidiendo `tocaMandarSegunModo` (no escribe más por leer más seguido).
    const ritmo = ritmoGpsAlFrente(modoGps === 'activo');
    void Location.watchPositionAsync(
      conVentanaPrecision({
        accuracy: ritmo.navegacion ? Location.Accuracy.BestForNavigation : Location.Accuracy.High,
        distanceInterval: ritmo.cadaMetros,
        timeInterval: ritmo.cadaMs,
      }),
      (p) => {
        if (!vivo) return;
        // Descontar también el tiempo en caché del sistema.
        ultimaLectura.current = marcarLectura(p);
        setAqui({ lat: p.coords.latitude, lng: p.coords.longitude });
        setCurso({ rumbo: p.coords.heading ?? null, velocidad: p.coords.speed ?? null });
        setPrecision(p.coords.accuracy ?? null);
        // C-INICIO-IMPOSIBLE-DE-OLVIDAR: rodando con «Llegué» y sin iniciar, avisa.
        lecturaParaRecordatorio(p);
        setGpsSimulado(p.mocked === true);
        void mandar(ultimaLectura.current);
      },
    ).then((s) => {
      if (vivo) vigilante.current = s;
      else s.remove();
    });
    // C-LATIDO-UBICACION: quieto, el GPS no avisa nada (solo cada 30 m). Cada 2 minutos se manda
    // la última posición conocida para que el servidor lo siga contando como disponible y no le
    // quite un pedido aceptado. El servidor escribe como mucho una vez por latido.
    const latido = setInterval(() => {
      void (async () => {
        // Si falla el GPS, conservar la hora de captura.
        const p =
          (await ubicacionConLimite().then((x) => x && marcarLectura(x))) ??
          ultimaLectura.current ??
          (await Location.getLastKnownPositionAsync({ maxAge: 60000, requiredAccuracy: 100 }).catch(
            () => null,
          ));
        if (!vivo || !p) return;
        ultimaLectura.current = p;
        await mandar(p, true);
      })();
    }, LATIDO_UBICACION_MS);
    // C-APP-NO-APAGA-EL-RASTREO: al volver a la app (estaba en WhatsApp, en el mapa o con la pantalla
    // apagada) se vuelve a armar el servicio si Android lo apagó y se manda la posición YA, sin
    // esperar el latido: el servidor lo vuelve a contar como disponible en el momento.
    const alVolver = AppState.addEventListener('change', (e) => {
      if (e !== 'active' || !vivo) {
        clearInterval(revisionBateria);
        revisionBateria = undefined;
        return;
      }
      if (vigilarBateria()) return;
      void iniciarUbicacionFondo({ titulo: tg.fondo.titulo, cuerpo: tg.fondo.cuerpo });
      void (async () => {
        const p =
          (await ubicacionConLimite().then((x) => x && marcarLectura(x))) ?? ultimaLectura.current;
        if (!vivo || !p) return;
        ultimaLectura.current = p;
        // C-MAPA-VUELVE-A-SEGUIR: el mapa también recibe la posición de ahora (no la de cuando salió).
        setAqui({ lat: p.coords.latitude, lng: p.coords.longitude });
        await mandar(p, true);
      })();
    });
    return () => {
      vivo = false;
      alVolver.remove();
      clearInterval(revisionBateria);
      clearInterval(latido);
      vigilante.current?.remove();
      vigilante.current = null;
    };
  }, [modoGps, api, tg.fondo, actualizarBateria]);

  // C-CONECTADO-DE-VERDAD: esperando viajes, ¿el servidor está recibiendo su ubicación?
  const ubicacionPerdida = useSinUbicacion(
    Boolean(estado?.conectado) &&
      !estado?.activo &&
      !estado?.ocupadoEn &&
      !estado?.pausado &&
      !viajeActivo,
  );
  async function mandarUbicacionYa() {
    const ultima = ultimaLectura.current as
      (Location.LocationObject & { recibidaEn?: number }) | null;
    const reciente = ultima && Date.now() - (ultima.recibidaEn ?? 0) < 30_000 ? ultima : null;
    const p = reciente ?? (await ubicacionConLimite().then((x) => x && marcarLectura(x)));
    if (!p) return 'sin_lectura' as const;
    ultimaLectura.current = p;
    try {
      // Lo guardado sale primero: con lecturas en la cola, la nueva se quedaría esperando detrás.
      await vaciarColaGps();
    } catch (e) {
      console.warn('ubicación: lo guardado no salió', e);
      return 'sin_red' as const;
    }
    await enviarUbicacionConCola(cuerpoUbicacion(p), modoGps ?? 'libre', true);
    return 'mandada' as const;
  }
  const franjaSinUbicacion = ubicacionPerdida.sin ? (
    <AvisoSinUbicacion
      idioma={idioma}
      sinRed={sinRedUbicacion}
      causa={ubicacionPerdida.causa}
      soloServicio={ubicacionPerdida.soloServicio}
      mandar={mandarUbicacionYa}
      alLlegar={ubicacionPerdida.llego}
      alRevisar={ubicacionPerdida.revisar}
    />
  ) : null;

  // C-ZONAS-ANTES-DE-CONECTAR: desconectado también se ve el mapa de zonas con más pedidos (como
  // Dasher): es cuando el repartidor decide adónde ir. Se lee la ubicación UNA vez y solo si ya dio
  // el permiso (aquí nunca se le vuelve a pedir).
  // C-ZONA-TRAS-PERMISO (ensayo general, 24 nov 2026): el Inicio se monta DEBAJO de «Otorga
  // permisos»; esta lectura corría antes del sí del teléfono, salía sin permiso y no volvía a correr:
  // el conductor nuevo quedaba en Miami (papeles de EE. UU.) hasta cerrar la app. Se repite al
  // cerrarse esa pantalla y cada vez que la app vuelve al frente (p. ej. desde Ajustes).
  const [vueltaUbicacion, setVueltaUbicacion] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active') setVueltaUbicacion((v) => v + 1);
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (estado?.conectado || aqui || permisosPorExplicar) return;
    let vivo = true;
    void (async () => {
      const permiso = await Location.getForegroundPermissionsAsync().catch(() => null);
      if (!permiso?.granted) return;
      const p = await ubicacionConLimite();
      if (vivo && p) setAqui({ lat: p.coords.latitude, lng: p.coords.longitude });
    })();
    return () => {
      vivo = false;
    };
  }, [estado?.conectado, aqui, permisosPorExplicar, vueltaUbicacion]);

  // En camino: la ubicación se revisa cada 5 segundos para saber si ya llegó a la puerta.
  const enCamino = estado?.activo?.estado === 'en_camino';
  const leerEnCamino = useCallback(async () => {
    const p = await ubicacionConLimite();
    // Pedido de comida. Su identificador no es el de una operación de viaje.
    const ubicacion = ubicacionPuntual(p, null);
    if (!p || !ubicacion || viajeActivoRef.current) return false;
    setAqui({ lat: p.coords.latitude, lng: p.coords.longitude });
    setPrecision(p.coords.accuracy ?? null);
    setGpsSimulado(p.mocked === true);
    // C-SESION-TERMINADA: si el envío falla, la próxima lectura espera más.
    return api
      .pedir('POST', '/datos/repartidor/ubicacion', ubicacion)
      .then(() => true)
      .catch(() => false);
  }, [api]);
  useSondeo(leerEnCamino, 5000, enCamino);

  /** C-CHAT-FOTOS: foto para el chat del pedido (mostrar un reemplazo o dónde dejar el pedido). */
  async function fotoParaChat(): Promise<Blob | null> {
    const permiso = await ImagePicker.requestCameraPermissionsAsync();
    if (!permiso.granted) {
      setError(t.permisoCamara);
      return null;
    }
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.5 });
    const a = r.canceled ? null : r.assets[0];
    // C-FOTO-EVIDENCIA-LIVIANA: achicada en el teléfono antes de subir.
    return a
      ? (await fetch(await achicarFotoEvidencia(a, manipulateAsync, SaveFormat.JPEG))).blob()
      : null;
  }

  /**
   * Foto con la cámara + la ubicación de ese momento: así se prueba dónde y qué se entregó.
   * Devuelve la foto si quedó subida (o guardada para subir apenas haya señal).
   */
  async function tomarFoto(ruta: string, frontal = false): Promise<string | null> {
    if (subiendo) return null;
    setError('');
    try {
      const permiso = await ImagePicker.requestCameraPermissionsAsync();
      if (!permiso.granted) {
        setError(t.permisoCamara);
        return null;
      }
      // C-FOTO-EVIDENCIA-LIVIANA: la ubicación se pide mientras la cámara está abierta (no después),
      // y la foto se achica en el teléfono (1280 px, JPEG 0,6) antes de subir.
      const ubicacion = ubicacionConLimite();
      const r = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.5,
        ...(frontal ? { cameraType: ImagePicker.CameraType.front } : {}),
      });
      const foto = r.canceled ? null : r.assets[0];
      if (!foto) return null;
      setSubiendo(true);
      const [p, uriChica] = await Promise.all([
        ubicacion,
        achicarFotoEvidencia(foto, manipulateAsync, SaveFormat.JPEG),
      ]);
      if (!p) {
        setError(t.ubicacionTarda);
        return null;
      }
      setAqui({ lat: p.coords.latitude, lng: p.coords.longitude });
      const blob = await (await fetch(uriChica)).blob();
      const rutaCompleta = `${ruta}${ruta.includes('?') ? '&' : '?'}lat=${p.coords.latitude}&lng=${p.coords.longitude}`;
      try {
        await api.subirFoto(blob, rutaCompleta);
      } catch (x) {
        // Sin señal (o con un error pasajero) la foto de la recogida y la de la entrega se guardan
        // en el celular y se reintentan solas cada 10 segundos (C-FOTO-EVIDENCIA-LIVIANA).
        const seReintenta =
          ruta.includes('/entregado') ||
          ruta.includes('/foto-entrega') ||
          ruta.includes('/foto-recogida');
        if (
          !seReintenta ||
          !(await guardarSiSinSenal(x, {
            ruta: rutaCompleta,
            tipo: 'foto',
            cuerpo: await comoDataUrl(blob),
          }))
        )
          throw x;
      }
      await cargar();
      return foto.uri;
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
      await cargar();
      return null;
    } finally {
      setSubiendo(false);
    }
  }

  /** C-DESLIZAR-ENTREGA: la foto de la puerta se sube sola, como evidencia; no cierra el pedido. */
  async function tomarFotoEntrega(pedidoId: string) {
    const uri = await tomarFoto(`/datos/repartidor/pedidos/${pedidoId}/foto-entrega`);
    if (uri) setFotoTomada((m) => ({ ...m, [pedidoId]: uri }));
  }

  /**
   * C-DESLIZAR-ENTREGA: el deslizador cierra la entrega en la puerta con la foto ya tomada. El
   * servidor confirma la foto y que el GPS esté en la dirección. Sin señal, queda en la cola
   * detrás de la foto (la cola manda en orden) y se reintenta sola.
   */
  async function completarEnPuerta(pedidoId: string) {
    setError('');
    try {
      const p = await ubicacionConLimite();
      if (!p) return setError(t.ubicacionTarda);
      setAqui({ lat: p.coords.latitude, lng: p.coords.longitude });
      const ruta = `/datos/repartidor/pedidos/${pedidoId}/entregado`;
      const cuerpo = { lat: p.coords.latitude, lng: p.coords.longitude, modo: 'puerta' };
      try {
        await api.pedir('POST', ruta, cuerpo);
      } catch (x) {
        if (!(await guardarSiSinSenal(x, { ruta, tipo: 'json', cuerpo: JSON.stringify(cuerpo) })))
          throw x;
      }
      setFotoTomada((m) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== pedidoId)));
      await cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  /** La foto de la puerta y el deslizador (el pedido principal y los agrupados). */
  function cierrePuerta(p: Pedido, conFotoPrincipal: boolean, fijar = false) {
    const local = fotoTomada[p.id];
    const lista = Boolean(p.fotoEntregaLista) || Boolean(local);
    // C-BOTON-SOBRE-BARRA: en el pedido principal, el paso que toca (la foto o «Desliza para
    // completar») va fijo sobre la barra de abajo.
    const fijo = (nodo: ReactNode, testID: string) =>
      fijar ? <AccionFija testID={testID}>{nodo}</AccionFija> : nodo;
    return (
      <View style={{ gap: 6 }} testID="cierre-puerta">
        {lista ? (
          <View
            testID="foto-entrega-lista"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              borderWidth: 1,
              borderColor: '#2a2a2a',
              borderRadius: 12,
              padding: 10,
              backgroundColor: '#fff',
            }}
          >
            {local ? (
              <Image
                source={{ uri: local }}
                style={{ width: 64, height: 64, borderRadius: 8 }}
                accessibilityLabel={t.fotoLista}
              />
            ) : null}
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ fontWeight: '800', color: C.exito }}>{t.fotoLista}</Text>
              <Pressable
                onPress={() => void tomarFotoEntrega(p.id)}
                accessibilityRole="button"
                accessibilityLabel={t.otraFoto}
                hitSlop={8}
              >
                <Text style={{ fontWeight: '700', textDecorationLine: 'underline' }}>
                  {subiendo ? t.subiendo : t.otraFoto}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : (
          fijo(
            <Boton
              texto={subiendo ? t.subiendo : t.fotoEntrega}
              alTocar={() => void tomarFotoEntrega(p.id)}
              cargando={subiendo}
              exito={conFotoPrincipal}
              secundario={!conFotoPrincipal}
            />,
            'accion-fija-foto-entrega',
          )
        )}
        <Text style={{ color: '#666B73', fontSize: 12 }}>{t.sinCaras}</Text>
        {lista ? (
          fijo(
            <DeslizarParaCompletar
              idioma={idioma}
              listo={lista}
              ocupado={subiendo}
              alCompletar={() => completarEnPuerta(p.id)}
            />,
            'accion-fija-completar',
          )
        ) : conFotoPrincipal ? (
          <DeslizarParaCompletar
            idioma={idioma}
            listo={lista}
            ocupado={subiendo}
            alCompletar={() => completarEnPuerta(p.id)}
          />
        ) : null}
      </View>
    );
  }

  // Nunca en silencio: mientras busca la ubicación lo dice, y si algo falla se ve en pantalla.
  // C-UBICACION-AL-CONECTAR: conectar usa la lectura reciente si la hay y nunca espera al GPS más de
  // unos segundos (después, la última conocida). El permiso se mira antes de pedirlo.
  async function ubicacionAlConectar() {
    const p = await ubicacionParaConectar({
      reciente: ultimaLectura.current,
      ahora: Date.now(),
      leer: () =>
        Location.getCurrentPositionAsync(
          conVentanaPrecision({ accuracy: Location.Accuracy.High }, true),
        ).catch(() =>
          Location.getCurrentPositionAsync(
            conVentanaPrecision({ accuracy: Location.Accuracy.Balanced }),
          ),
        ),
      ultimaConocida: () =>
        Location.getLastKnownPositionAsync({ maxAge: 60000, requiredAccuracy: 100 }),
    });
    if (p) setAqui({ lat: p.lat, lng: p.lng });
    return p;
  }
  async function permisoUbicacion() {
    const ya = await Location.getForegroundPermissionsAsync().catch(() => null);
    if (ya?.granted) return true;
    const { status } = await Location.requestForegroundPermissionsAsync();
    return status === 'granted';
  }

  /**
   * C-CONEXION-CON-PERMISOS (25 dic 2026; todos los países, Android): no se conecta sin «Permitir todo
   * el tiempo» ni con el ahorro de batería. Lo pide ahí mismo y devuelve lo que sigue faltando.
   */
  async function faltaDelTelefono(): Promise<FaltaTelefono | null> {
    if (Platform.OS !== 'android' || estado?.exigirPermisos === false) return null;
    const ubicFondo = await asegurarUbicacionFondo();
    const bateriaLista = ubicFondo ? await bateria.exigir() : false;
    return faltaParaConectar({
      plataforma: Platform.OS,
      exigir: estado?.exigirPermisos,
      ubicFondo,
      bateriaLista,
    });
  }
  /**
   * El botón del motivo («Dar el permiso», «Quitar el ahorro de batería») solo resuelve lo que falta.
   * C-CONECTAR-DESLIZANDO: ningún toque conecta; con el permiso listo, el conductor desliza.
   */
  async function resolverFaltaDelTelefono() {
    const servicio = motivoConexion?.servicio;
    const falta = await faltaDelTelefono();
    if (falta) return setMotivoConexion({ texto: textoDeFalta(falta), campo: falta, servicio });
    setMotivoConexion(null);
    setAviso(t.permisosListos);
    void informarEstadoTelefono();
  }
  const textoDeFalta = (f: FaltaTelefono) => (f === 'bateria' ? t.sinBateria : t.sinUbicacionFondo);

  /**
   * C-CADA-BARRA-SU-ORDEN (27 dic 2026): cada barra manda SU orden, nunca «lo contrario de lo que haya».
   * La barra que se dibuja sale del panel de servicios y `estado` es otra consulta: si una se queda
   * atrás, «Desliza para conectarte» desconectaba. Repetir una orden ya cumplida no hace daño: el
   * servidor deja lo mismo que había.
   */
  async function mandarConexion(orden: 'conectar' | 'desconectar') {
    if (cambiando || ordenEnCurso.current) return;
    ordenEnCurso.current = true;
    setError('');
    setAviso('');
    setMotivoConexion(null);
    setDesconectado(null);
    setCambiando(true);
    const conectando = orden === 'conectar';
    // C-FOTO-CARA-A-LA-VISTA: el motivo de no poder conectarse va pegado a la barra, a la vista.
    const motivo = (texto: string, campo?: string, calma?: boolean) =>
      conectando ? setMotivoConexion({ texto, campo, calma }) : setError(texto);
    try {
      if (!conectando) {
        await api.pedir('POST', '/datos/repartidor/conectar', { conectado: false });
        // C-DESCONECTARSE-SECUNDARIO: se dice, para que quien no quería lo note y vuelva.
        setDesconectado({ id: TODO, nombre: '', texto: '' });
        return await cargar();
      }
      if (!(await permisoUbicacion())) return motivo(t.sinUbicacion, 'ubicacion');
      const falta = await faltaDelTelefono();
      if (falta) return motivo(textoDeFalta(falta), falta);
      const p = await ubicacionAlConectar();
      if (!p) return motivo(t.ubicacionTarda, 'ubicacion');
      const r = await api.pedir<{ conectado: boolean; cobertura?: string; avisoComida?: string }>(
        'POST',
        '/datos/repartidor/conectar',
        { conectado: true, lat: p.lat, lng: p.lng, edadMs: p.edadMs },
      );
      if (r.cobertura && r.cobertura !== 'dentro') setAviso(tg.pausa.fueraZona);
      // C-DESPACHO-CATALOGO (NXT-6y): conectado para otros servicios, pero sin Comida: el porqué.
      else if (r.avisoComida) setAviso(r.avisoComida);
      // C-BATERIA-AL-CONECTAR: ya conectado, se revisa el ahorro de batería de Android.
      void bateria.revisar();
      // C-ESTADO-DEL-TELEFONO: con qué permisos quedó trabajando (solo viaja si cambió).
      void informarEstadoTelefono();
      // C-AVISOS-PARA-TODOS: conectado, pero sin avisos no le llegan carreras con la app cerrada.
      hojaSinAvisos.intentar();
      await cargar();
    } catch (x) {
      if (x instanceof ErrorApi && x.campo === 'version') revisarActualizacion();
      if (x instanceof ErrorApi) motivo(x.message, x.campo, esperaSuCiudad(x));
      else motivo(t.ubicacionTarda);
    } finally {
      ordenEnCurso.current = false;
      setCambiando(false);
      void cargarFaltas();
      void recargarPapeles();
    }
  }

  // C-SERVICIOS-CONECTADOS: conectar UN servicio (se desliza, C-CONECTAR-DESLIZANDO; pide la ubicación, como el encendido
  // general, y pasa por las mismas puertas: identidad, papeles, términos, teléfono, foto de control).
  async function conectarServicio(id: string): Promise<boolean> {
    if (cambiandoServicio || cambiando) return false;
    setError('');
    setAviso('');
    setMotivoConexion(null);
    setCambiandoServicio(id);
    try {
      if (!(await permisoUbicacion())) {
        setMotivoConexion({ texto: t.sinUbicacion, campo: 'ubicacion', servicio: id });
        return false;
      }
      const falta = await faltaDelTelefono();
      if (falta) {
        setMotivoConexion({ texto: textoDeFalta(falta), campo: falta, servicio: id });
        return false;
      }
      const p = await ubicacionAlConectar();
      if (!p) {
        setMotivoConexion({ texto: t.ubicacionTarda, campo: 'ubicacion', servicio: id });
        return false;
      }
      const r = await api.pedir<{ cobertura?: string; avisoComida?: string }>(
        'POST',
        `/datos/conductor/servicios/${id}/conexion`,
        { conectado: true, lat: p.lat, lng: p.lng, edadMs: p.edadMs },
      );
      if (r.cobertura && r.cobertura !== 'dentro') setAviso(tg.pausa.fueraZona);
      void bateria.revisar();
      void informarEstadoTelefono();
      // C-AVISOS-PARA-TODOS: conectado, pero sin avisos no le llegan carreras con la app cerrada.
      hojaSinAvisos.intentar();
      return true;
    } catch (x) {
      if (x instanceof ErrorApi && x.campo === 'version') revisarActualizacion();
      setMotivoConexion({
        texto: x instanceof ErrorApi ? x.message : t.ubicacionTarda,
        campo: x instanceof ErrorApi ? x.campo : undefined,
        servicio: id,
        calma: x instanceof ErrorApi && esperaSuCiudad(x),
      });
      return false;
    } finally {
      setCambiandoServicio(null);
      await cargar();
      void cargarFaltas();
    }
  }

  // Desconectar UN servicio (después de deslizar). Los demás siguen conectados.
  async function desconectarServicio(id: string): Promise<boolean> {
    setError('');
    try {
      await api.pedir('POST', `/datos/conductor/servicios/${id}/conexion`, { conectado: false });
      return true;
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
      return false;
    } finally {
      await cargar();
    }
  }

  /**
   * C-QUE-TE-FALTA: el botón de lo que le falta lleva DIRECTO a hacerlo. Devuelve el error, si lo
   * hubo, para decirlo junto al botón.
   */
  async function accionFalta(accion: AccionFalta, f: FaltaServidor): Promise<string | void> {
    const fallo = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
    switch (accion) {
      case 'cara':
      case 'papeles':
        return abrirPapeles('inicio');
      case 'vehiculo_nuevo':
        // C-VEHICULO-DIRECTO: directo al alta del vehículo, no solo a la sección plegada.
        setSeccionPerfil('vehiculo');
        setPedirAgregar((n) => n + 1);
        return setVista('datos');
      case 'vehiculo':
        // C-VEHICULO-SIN-FOTOS: «Tomar la foto» va a las fotos de ESE vehículo.
        if (f.clave === 'foto_vehiculo' && f.vehiculoId)
          return abrirFotosDe({ id: f.vehiculoId, tipo: f.vehiculoTipo ?? 'moto' });
        if (f.vehiculoTipo === 'moto' || f.vehiculoTipo === 'carro') {
          setTipoVehiculo(f.vehiculoTipo);
          return setVista('vehiculo');
        }
        setSeccionPerfil('vehiculo');
        return setVista('datos');
      case 'activar_vehiculo':
        try {
          await api.pedir('PUT', '/datos/conductor/vehiculo-activo', { vehiculoId: f.vehiculoId });
          await Promise.all([cargarFaltas(), recargarPanel()]);
          return;
        } catch (x) {
          return fallo(x);
        }
      case 'encender': {
        const s = servicios.panel?.servicios.find((x) => x.estado === 'desconectado');
        if (!s)
          return idioma === 'en'
            ? 'No approved service yet.'
            : 'Todavía no tienes un servicio aprobado.';
        await conectarServicio(s.servicioId);
        return;
      }
      case 'recargar':
        return verSaldoViajes();
      case 'pago_movil':
        return verSaldoViajes();
      case 'ubicacion': {
        if (!(await permisoUbicacion())) return t.sinUbicacion;
        // C-CARTEL-CON-LA-CAUSA: antes de culpar al GPS, lo que de verdad corta la ubicación.
        const falta = await faltaDelTelefono();
        if (falta) return textoDeFalta(falta);
        const p = await ubicacionAlConectar();
        const ubicacion = ubicacionPuntual(p?.lectura ?? null, viajeRastreadoId);
        if (!ubicacion || (viajeActivoRef.current?.id ?? null) !== viajeRastreadoId)
          return t.ubicacionTarda;
        try {
          await api.pedir('POST', '/datos/repartidor/ubicacion', ubicacion);
          await cargarFaltas();
          return;
        } catch (x) {
          return fallo(x);
        }
      }
      default:
        return;
    }
  }

  async function verificar(texto: string) {
    if (!estado?.activo) return;
    setError('');
    try {
      await api.pedir('POST', `/datos/repartidor/pedidos/${estado.activo.id}/verificar`, {
        codigo: texto.trim(),
      });
      setCodigo('');
      await cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  async function escanear() {
    if (!permisoCamara?.granted) {
      const r = await pedirCamara();
      if (!r.granted) return setError(t.permisoCamara);
    }
    qrLeido.current = false;
    setEscaneando(true);
  }

  /** Entregado en mano: el cliente lo recibió; sin foto, pero solo en la puerta. */
  async function entregarEnMano() {
    if (!estado?.activo || subiendo) return;
    // C-CASILLA-CON-SU-TIPO: el nombre de quien recibe (alcohol o tabaco) sin números ni @.
    if (estado.activo.requiereEdad) {
      const malNombre = errorCasilla('nombre', nombreRecibe, { idioma });
      if (malNombre) return setError(malNombre);
    }
    setError('');
    setSubiendo(true);
    try {
      const p = await ubicacionConLimite();
      if (!p) return setError(t.ubicacionTarda);
      const ruta = `/datos/repartidor/pedidos/${estado.activo.id}/entregado`;
      const cuerpo = {
        lat: p.coords.latitude,
        lng: p.coords.longitude,
        modo: 'mano',
        ...(estado.activo.pinRequerido ? { pin: pinEntrega.trim() } : {}),
        ...(estado.activo.requiereEdad
          ? {
              mayorEdad,
              documento,
              documentoUltimos4: ultimos4.trim(),
              nombreRecibe: nombreRecibe.trim(),
            }
          : {}),
      };
      try {
        await api.pedir('POST', ruta, cuerpo);
      } catch (x) {
        if (!(await guardarSiSinSenal(x, { ruta, tipo: 'json', cuerpo: JSON.stringify(cuerpo) })))
          throw x;
      }
      setPinEntrega('');
      await cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setSubiendo(false);
    }
  }

  // Fase 2 · cobro directo: lo que recibió del cliente, el saldo prepago y el código de recarga.
  const [montoCobro, setMontoCobro] = useState('');
  // Mayoría de edad (punto 24): documento revisado y quién recibió (queda en la evidencia de la entrega).
  const [documento, setDocumento] = useState<'licencia' | 'pasaporte' | 'otro'>('licencia');
  const [ultimos4, setUltimos4] = useState('');
  const [nombreRecibe, setNombreRecibe] = useState('');
  const [codigoRecarga, setCodigoRecarga] = useState('');
  const [prepago, setPrepago] = useState<{
    ciudadElegida?: boolean;
    paisCobro?: string | null;
    pais: string;
    /** Moneda del país del repartidor (el saldo va en su unidad menor). */
    moneda?: string;
    disponible: number;
    reservado: number;
    efectivoActivo: boolean;
    transferenciaActiva: boolean;
    recargasPuntoVenta: boolean;
    /** C-RECARGA-TARJETA-ALOJADA: la recarga con tarjeta del país, con su mínimo y su máximo. */
    recargasStripe?: boolean;
    recargaTarjetaMin?: number;
    recargaTarjetaMax?: number;
    /** C-CUENTA-COBRO-CONDUCTOR: billeteras a celular del país (pago móvil; Yape y Plin). */
    cuentasACelular?: string[];
    /** C-SALDO-CARRERAS: comisión de un viaje típico y carreras que alcanzan (aproximado). */
    comisionTipica?: number;
    carrerasAlcanzan?: number | null;
    saldoBajo?: boolean;
    sinSaldo?: boolean;
    /** C-COMIDA-VE-CIRCUITO: comisión de un pedido típico de comida y pedidos que alcanzan. */
    comisionTipicaComida?: number;
    /** C-COMIDA-VE-QUIEN-PAGA: en la comida con pago directo cobra el envío entero. */
    comidaEnvioEntero?: boolean;
    pedidosAlcanzan?: number | null;
    sinSaldoComida?: boolean;
    /** C-SALDO-CONDUCTOR: lo que Divoox le debe por regalos y las cargas de saldo. */
    regalosPorCobrar?: number;
    /** C-REGALO-VIAJE-REAL: regalos de viajes que Divoox todavía está revisando. */
    regalosEnRevision?: { monto: number; viajes: number };
    /** C-CREDITO-CONDUCTOR: lo que debe a Divoox por comisiones, su límite y lo que le queda. */
    credito?: Credito;
    /** C-REGALO-EN-REVISION-VISIBLE: el Saldo Divoox de sus pasajeros en revisión, carrera por carrera. */
    saldoDivooxEnRevision?: (SaldoEnRevision & { operacionId: string })[];
    actividad?: { id: string; monto: number; tipo: string; creadoEn: string }[];
    cargas?: { id: string; monto: number; tipo: string; motivo: string; creadoEn: string }[];
  } | null>(null);
  // C-REGALO-TODAS: la tarjeta regalo (se vuelve a leer cuando cambia el saldo).
  const tieneViajes =
    prepago &&
    prepago.pais !== 'US' &&
    Boolean(
      prepago.pais === 'VE' ||
      tarjetaSaldoInicio(prepago) ||
      prepago.recargasStripe ||
      prepago.cargas?.length ||
      prepago.regalosPorCobrar ||
      prepago.regalosEnRevision?.monto ||
      usaPagoMovil(prepago.pais),
    );
  const regaloCuenta = useRegaloCuenta(prepago?.disponible ?? -1);
  // C-GANANCIAS-EN-MANO: pedidos y viajes cobrados en mano del mes (y de la semana en curso). No pasan
  // por la billetera, así que «Hoy» y el total de Ganancias los suman desde aquí. Se pide siempre:
  // un viaje en efectivo existe también donde el saldo prepago no rige (una lectura, ninguna escritura).
  const [ganancias, setGanancias] = useState<DatosGanancias | null>(null);
  const [falloGanancias, marcarFalloGanancias] = useState(false);
  const sinLectura = Boolean(errorCarga);
  const cobrosEnMano = useMemo<CobroEnMano[]>(() => {
    if (!ganancias) return [];
    const g = ganancias;
    return [
      ...g.pedidos
        .filter((p) => p.cobradoEnMano)
        .map((p) => ({
          id: `p:${p.pedidoId}`,
          tipo: 'entrega' as const,
          fecha: p.entregadoEn,
          monto: p.total,
          moneda: p.moneda ?? 'USD',
        })),
      ...(g.viajesEnMano ?? []).map((v) => ({
        id: `v:${v.viajeId}`,
        tipo: 'carrera' as const,
        fecha: v.terminadoEn,
        monto: v.monto,
        moneda: v.moneda,
        montoLocal: v.montoLocal,
      })),
    ];
  }, [ganancias]);
  const movimientosVistos = billetera?.movimientos?.length ?? 0;
  const entregaActiva = estado?.activo?.id ?? null;
  const viajeActivoId = viajeActivo?.id ?? null;
  useEffect(() => {
    let vivo = true;
    // C-BASE-CARGA: la misma fecha que pide el arranque (así sale de lo que ya trajo).
    const desde = desdeGananciasInicio();
    // Si falla solo esta lectura, el sondeo general puede seguir verde. Reintentar
    // únicamente ganancias, con espera creciente y sin consultas simultáneas.
    let espera = 5000;
    let proximo: ReturnType<typeof setTimeout> | undefined;
    const leer = () => {
      if (!vivo) return;
      void api
        .pedir<DatosGanancias>('GET', `/datos/repartidor/ganancias?desde=${desde}`)
        .then((g) => {
          if (!vivo) return;
          setGanancias(g);
          marcarFalloGanancias(false);
        })
        .catch((x: unknown) => {
          if (!vivo) return;
          marcarFalloGanancias(true);
          console.warn('cobros en mano', x);
          if (!sinLectura) {
            proximo = setTimeout(leer, espera);
            espera = Math.min(espera * 2, 60000);
          }
        });
    };
    leer();
    return () => {
      vivo = false;
      clearTimeout(proximo);
    };
  }, [api, movimientosVistos, entregaActiva, viajeActivoId, intentoFondos, sinLectura]);
  const consultaPrepago = useRef<Consulta<typeof prepago>>(null);
  const [revisionPrepago, pedirPrepago] = useState(0);
  const cargarPrepago = useCallback(async () => {
    // Dentro de Billetera los cambios de bolsillo y las actualizaciones tras una operación
    // usan la misma lectura recuperable que la apertura. No dejar un GET suelto en paralelo.
    if (vista === 'billetera') {
      // Si la lectura empezó antes de una operación, esperar su cierre y pedir datos nuevos.
      const anterior = consultaPrepago.current?.promesa;
      if (anterior) await Promise.allSettled([anterior]);
      pedirPrepago((n) => n + 1);
      return;
    }
    try {
      setPrepago(await api.pedir('GET', '/datos/repartidor/saldo-prepago?actividad=1'));
      marcarFalloPrepago(false);
    } catch {
      marcarFalloPrepago(true);
    }
  }, [api, vista]);
  // C-SALDO-EN-INICIO: el saldo a la vista en el inicio (solo LEE: mirar el inicio no escribe en la
  // base). Se vuelve a leer al volver al inicio y cuando termina o empieza un trabajo.
  // Tras abrir la billetera, revalidar la ciudad al volver incluso si sigue en el mismo país.
  // El primer inicio conserva la precarga ligera. No heredar el permiso de la ciudad anterior.
  const verificarAlVolver = useRef(false);
  useEffect(() => {
    if (vista !== 'inicio') return;
    let vivo = true;
    void (async () => {
      try {
        const s = !verificarAlVolver.current
          ? await api.pedir<typeof prepago>('GET', '/datos/repartidor/saldo-prepago')
          : await api.pedir<typeof prepago>('GET', '/datos/repartidor/saldo-prepago?actividad=1');
        if (vivo) {
          verificarAlVolver.current = false;
          setPrepago(s);
          marcarFalloPrepago(false);
        }
      } catch {
        if (vivo) marcarFalloPrepago(true);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [api, vista, entregaActiva, hojaLugar]);
  useEffect(() => {
    if (vista !== 'billetera') return;
    verificarAlVolver.current = true;
    return recuperarLectura(
      () => unaLectura(consultaFondos, () => api.pedir<Billetera>('GET', '/datos/billetera'), api),
      (b) => {
        setBilletera(b);
        marcarFalloFondos(false);
      },
      () => marcarFalloFondos(true),
    );
  }, [vista, api, intentoFondos, estado?.zonaId, hojaLugar]);
  useEffect(() => {
    if (vista !== 'billetera') return;
    return recuperarLectura(
      () =>
        unaLectura(
          consultaPrepago,
          () => api.pedir<typeof prepago>('GET', '/datos/repartidor/saldo-prepago?actividad=1'),
          api,
          estado?.zonaId,
          hojaLugar,
        ),
      (s) => {
        setPrepago(s);
        marcarFalloPrepago(s?.pais === 'US' && s.ciudadElegida === undefined);
      },
      () => marcarFalloPrepago(true),
    );
  }, [vista, api, intentoFondos, estado?.zonaId, hojaLugar, revisionPrepago]);
  async function cobre(pedidoId: string) {
    const monto = textoAMonto(montoCobro, activo?.moneda);
    if (!Number.isFinite(monto) || monto < 0) return setError(tg.prepago.codigo);
    setError('');
    try {
      await api.pedir('POST', `/datos/repartidor/pedidos/${pedidoId}/cobre`, {
        montoRecibido: monto,
        nota: '',
      });
      setAviso(tg.pedido.cobroOk);
      setMontoCobro('');
      await cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  async function noPago(pedidoId: string) {
    if (!(await confirmar(tg.pedido.noPagoConfirmar))) return;
    await accion(`/datos/repartidor/pedidos/${pedidoId}/no-pago`, { motivo: tg.pedido.noPago });
  }
  async function canjear() {
    setError('');
    // C-ERROR-EN-PALABRAS: un código incompleto se dice aquí, claro, sin ir al servidor.
    if (codigoRecarga.trim().length < 6) return setError(tg.prepago.codigoCorto);
    try {
      await api.pedir('POST', '/datos/repartidor/recargar', { codigo: codigoRecarga.trim() });
      setAviso(tg.prepago.canjeado);
      setCodigoRecarga('');
      await cargarPrepago();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  /** Acciones de viajes: llevan su clave de idempotencia (el servidor la exige). */
  /** Rechazar una oferta (viaje, envío o comida), con su tiempo anotado (C-TIEMPO-RESPUESTA-OFERTA). */
  /**
   * `false` = no salió (C-OFERTA-NO-SE-QUEDA-MUDA: si sigue en pantalla, vuelve a sonar). Lo demás se carga
   * detrás: esperarlo dejaba el botón girando con la red muerta (C-ACEPTAR-NO-SE-CUELGA).
   */
  async function rechazarOferta(
    de: 'viaje' | 'pedido',
    id: string,
    vuelta: string,
    topeMs: number,
  ) {
    setError('');
    let salio = true;
    try {
      await conTiempo(
        { de, id, vuelta, accion: 'rechazar' },
        () =>
          envioConTope(topeMs, idioma, () =>
            de === 'viaje'
              ? api.pedir(
                  'POST',
                  `/datos/conductor/operaciones/${id}/rechazar`,
                  {},
                  {
                    cabeceras: {
                      'idempotency-key': `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`,
                    },
                  },
                )
              : api.pedir('POST', `/datos/repartidor/ofertas/${id}/rechazar`, {}),
          ),
        topeMs,
      );
    } catch (x) {
      salio = !esDuda(x);
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
    void mandarTiempos();
    // El servidor contestó, sí o no: esta vuelta ya no se ofrece.
    if (salio)
      vencer(
        de === 'viaje'
          ? claveOferta({ operacionId: id, expiraEn: vuelta })
          : claveOfertaComida({ id, ofertaEn: vuelta }),
      );
    void cargar();
    return salio;
  }

  /**
   * C-ACEPTAR-NO-SE-PEGA: con el «sí» del servidor se pide solo el trabajo, se pinta y lo demás se carga
   * detrás. Sin respuesta o con un «no», se dice; nunca se pinta un trabajo que el servidor no dio.
   */
  async function aceptarOferta(
    cual: { de: 'viaje'; oferta: OfertaViaje } | { de: 'pedido'; oferta: Pedido },
    topeMs: number,
  ) {
    // C-OFERTA-SOBRE-BLOQUEO: encima del bloqueo, aceptar pide desbloquear en el mismo toque.
    if (sobreBloqueo()) pedirDesbloqueo();
    const id = cual.de === 'viaje' ? cual.oferta.operacionId : cual.oferta.id;
    const vuelta = (cual.de === 'viaje' ? cual.oferta.expiraEn : cual.oferta.ofertaEn) ?? '';
    const clave = cual.de === 'viaje' ? claveOferta(cual.oferta) : claveOfertaComida(cual.oferta);
    setError('');
    const enDuda = avisoAceptarRef.current?.id === id;
    setAvisoAceptar(null);
    setAceptando({ ...cual, confirmada: false });
    setAceptarEnCurso({ de: cual.de, id });
    // El envío de verdad: sigue vivo aunque se deje de esperar a su tope.
    let terminado: () => void = () => undefined;
    const envio = new Promise<void>((ok) => {
      terminado = ok;
    });
    const esEsta = (a: NonNullable<typeof aceptando>) =>
      (a.de === 'viaje' ? a.oferta.operacionId : a.oferta.id) === id;
    const comunes = {
      id,
      enDuda,
      alResolver: numeros.cortar,
      alConfirmar: () => {
        setAceptando((a) => (a && esEsta(a) ? { ...a, confirmada: true } : a));
        // C-META-MEDICION: el primer viaje aceptado = conductor activo (una vez por cuenta).
        if (cual.de === 'viaje' && usuario?.id) void medirConductorActivo(usuario.id);
      },
    };
    /** Todo en el mismo cuadro: la hoja se va, el trabajo sale y la alarma no vuelve a sonar. */
    const alTrabajo = () => {
      // Si llega tarde y ya está aceptando otra, la hoja de la otra no se toca.
      setAceptando((a) => (a && esEsta(a) ? null : a));
      setAvisoAceptar((a) => (a?.id === id ? null : a));
      vencer(clave);
      irAlInicio();
    };
    const r =
      cual.de === 'viaje'
        ? await aceptarTrabajo({
            ...comunes,
            mandar: () =>
              conTiempo(
                { de: 'viaje', id, vuelta, accion: 'aceptar' },
                () =>
                  envioConTope(
                    topeMs,
                    idioma,
                    () =>
                      api.pedir(
                        'POST',
                        `/datos/conductor/operaciones/${id}/aceptar`,
                        {},
                        {
                          cabeceras: {
                            'idempotency-key': `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`,
                          },
                        },
                      ),
                    terminado,
                  ),
                topeMs,
              ),
            leer: async () => {
              const n = numeros.nueva();
              const { operacion } = await api.pedir<{ operacion: ViajeConductor | null }>(
                'GET',
                '/datos/conductor/operaciones/actual',
              );
              return operacion && { trabajo: { n, operacion }, suyos: [operacion.id] };
            },
            pintar: ({ n, operacion }) => {
              if (numeros.vale(n, 'viaje')) {
                servidorRespondio.current = true;
                void guardarViajeLocal(operacion);
                setViajeActivo(operacion);
                setViajePerdido((antes) => perdidoTrasLectura(antes, { operacion }, perdidoLeido));
                setCierreViaje((c) => cierreVigente(c, operacion));
              }
              alTrabajo();
            },
          })
        : await aceptarTrabajo({
            ...comunes,
            mandar: () =>
              conTiempo(
                { de: 'pedido', id, vuelta, accion: 'aceptar' },
                () =>
                  envioConTope(
                    topeMs,
                    idioma,
                    () => api.pedir('POST', `/datos/repartidor/ofertas/${id}/aceptar`, {}),
                    terminado,
                  ),
                topeMs,
              ),
            leer: async () => {
              const n = numeros.nueva();
              const e = await api.pedir<Estado>('GET', '/datos/repartidor/estado');
              return { trabajo: { n, e }, suyos: pedidosDe(e) };
            },
            pintar: ({ n, e }) => {
              if (numeros.vale(n, 'estado')) {
                pintarEstado(e);
                setCierreViaje((c) => cierreVigente(c, null, true));
              }
              alTrabajo();
            },
          });
    setAceptarEnCurso((a) => (a?.id === id ? null : a));
    void mandarTiempos();
    if (r.tipo === 'listo') return void cargar();
    setAceptando((a) => (a && esEsta(a) ? null : a));
    // Sin respuesta y con tiempo todavía, la oferta sigue ahí para tocar otra vez (el servidor no la da
    // dos veces: si ya era suya, contesta que sí). Al llegar a cero se cierra sola.
    if (r.tipo !== 'duda') {
      vencer(clave);
      irAlInicio();
    }
    // Una carga de por medio ya lo pudo pintar: no hay nada que avisar.
    if (r.tipo === 'prueba' || viajeActivoRef.current?.id === id) return void cargar();
    const x = r.tipo === 'rechazado' ? r.error : null;
    const cortado = Date.now();
    setAvisoAceptar({
      tipo: r.tipo,
      de: cual.de,
      id,
      en: cortado,
      ...(r.tipo === 'duda' ? { enviando: true } : {}),
      ...(x ? { motivo: x instanceof ErrorApi ? x.message : String(x) } : {}),
    });
    if (x) {
      if (x instanceof ErrorApi && x.campo === 'selfie_casco') {
        setPideCasco(true);
        // Lo que le piden está dentro de la hoja: se abre.
        setEspera({ era: true, abierta: true });
      }
      return void cargar();
    }
    if (r.tipo === 'duda') {
      // C-ACEPTAR-NO-SE-CUELGA: ya se preguntó al cortarse. Queda una al volver la red (el efecto de
      // abajo de `cargar`), una al volver al frente y esta, que cierra la duda.
      if (r.error instanceof ErrorApi && r.error.sinConexion) indicarSinRed(true);
      // C-ABRIENDO-SIN-DESCONECTAR: se cuenta desde que el envío terminó, no desde que se dejó de esperar.
      const alTerminar = () => {
        const en = Date.now();
        setAvisoAceptar((a) => envioTerminado(a, { id, cortado, en }));
        setTimeout(() => {
          const a = avisoAceptarRef.current;
          if (a?.id === id && a.en === en && a.tipo === 'duda') void cargar();
        }, MS_CERRAR_DUDA);
      };
      void envio.then(alTerminar);
      return;
    }
    // C-VIAJE-AL-ACEPTAR: mientras no se sepa, se vuelve a preguntar enseguida.
    MS_REPREGUNTAR_AVISO.forEach((ms) =>
      setTimeout(() => {
        const a = avisoAceptarRef.current;
        if (a?.id === id && a.tipo === 'confirmado') void cargar();
      }, ms),
    );
  }

  /**
   * C-OFERTA-EN-CUALQUIER-PANTALLA: la oferta sale sobre todas las pantallas; al aceptarla desde Avisos,
   * Billetera o Cuenta, el conductor va a su viaje (o ve por qué no se pudo). Siempre en el mismo
   * cuadro en que la hoja se quita: con ella abierta, cambiar de pantalla haría sonar la alarma otra vez.
   */

  async function accion(ruta: string, cuerpo: unknown = {}): Promise<boolean> {
    setError('');
    try {
      await api.pedir('POST', ruta, cuerpo);
      await cargar();
      return true;
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
      await cargar();
      return false;
    }
  }

  /** «Llegué al restaurante»: manda la posición de ahora; si está lejos, dice a cuántos metros. */
  async function llegue(pedidoId: string) {
    setError('');
    try {
      const p = await ubicacionConLimite();
      if (!p) return setError(t.ubicacionTarda);
      const r = await api.pedir<{ llegue: boolean; metros: number }>(
        'POST',
        `/datos/repartidor/pedidos/${pedidoId}/llegue`,
        { lat: p.coords.latitude, lng: p.coords.longitude },
      );
      if (r.llegue) setAviso(tg.pedido.llegueOk);
      else setError(tg.pedido.llegueLejos.replace('{m}', String(r.metros)));
      await cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  async function banco() {
    try {
      // C-ALTA-COBROS-DENTRO: el alta se hace dentro de Divoox, en el panel con la sesión iniciada.
      await abrirPanel(api, URL_SERVIDOR, '/panel/earnings?banco=1', idioma);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  // Un GET en curso puede traer el saldo de antes del retiro o traspaso.
  // Esperar incluso si falla. La nueva carga solo consulta, nunca repite el envío.
  async function cargarTrasMovimiento() {
    const anterior = consultaFondos.current?.promesa;
    if (anterior) await Promise.allSettled([anterior]);
    if ((await cargar()) === false) {
      marcarFalloFondos(true);
      releerFondos((n) => n + 1);
    }
  }

  async function retirar() {
    if (!billetera) return;
    try {
      const r = await api.pedir<{ retiro?: { estado?: string } }>(
        'POST',
        '/datos/billetera/retirar',
        {
          montoCentavos: billetera.saldo,
        },
      );
      // Fase 0: si Stripe todavía no confirmó, se dice «en proceso», no «retirado».
      const mensaje = r.retiro?.estado === 'en_proceso' ? t.retiroEnProceso : t.retirado;
      await cargarTrasMovimiento();
      return mensaje;
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  const activo = estado?.activo;
  // C-BOTON-SOBRE-BARRA: la única acción del pedido que va fija sobre la barra de abajo (las demás
  // siguen en la hoja). Así el conductor siempre la ve y la puede tocar, en cualquier teléfono.
  const accionPedido = activo ? accionDelPedido(activo, Platform.OS !== 'web') : null;
  const fija = (clave: NonNullable<typeof accionPedido>, nodo: ReactNode) =>
    accionPedido === clave ? <AccionFija testID={`accion-fija-${clave}`}>{nodo}</AccionFija> : nodo;
  // Verificar el pedido en el restaurante: escanear el QR de su pantalla o escribir el número.
  const bloqueCodigo =
    activo && activo.estado === 'listo' ? (
      activo.verificado ? (
        <Text
          style={{ marginTop: 10, color: C.exito, fontWeight: '700' }}
          accessibilityRole="alert"
        >
          {t.verificadoOk}
        </Text>
      ) : (
        <>
          {Platform.OS !== 'web'
            ? fija('escanear', <Boton texto={t.escanear} alTocar={() => void escanear()} exito />)
            : null}
          <Text style={{ color: '#666B73', fontSize: 13, marginTop: 6 }}>{t.escribirCodigo}</Text>
          <FilaConBoton>
            <TextInput
              placeholderTextColor={COLOR_TEXTO_DE_FONDO}
              value={codigo}
              autoCorrect={false}
              onChangeText={(x) => setCodigo(x.toUpperCase().slice(0, 4))}
              placeholder="A1B2"
              accessibilityLabel={t.escribirCodigo}
              autoCapitalize="characters"
              style={[e.input, CASILLA_EN_FILA, { letterSpacing: 4 }]}
            />
            {/* C-BOTON-EN-FILA: sin caja de ancho fijo; la palabra nunca se parte. */}
            <Boton texto={t.verificar} alTocar={() => void verificar(codigo)} secundario enFila />
          </FilaConBoton>
        </>
      )
    ) : null;
  // C-FOTO-CARA-A-LA-VISTA: las «puertas» para conectarse (foto con casco, términos, celular y foto
  // de control). En el inicio van ARRIBA, junto a lo que le falta; en las demás pantallas, como siempre.
  const lineaError =
    error || errorCarga ? (
      <Text style={[e.error, { marginBottom: 8 }]} accessibilityRole="alert">
        {error || errorCarga}
      </Text>
    ) : null;
  const tarjetaTelefono = estado?.telefonoPorVerificar ? (
    <ConfirmarTelefono
      ultimos={estado.telefonoPorVerificar}
      alListo={(texto) => {
        setAviso(texto);
        void cargar();
        void cargarFaltas();
      }}
    />
  ) : null;
  const puertas = (sinTelefono = false) => (
    <>
      {pideCasco ? (
        <View style={[e.tarjeta, { borderWidth: 2, borderColor: C.secundario }]}>
          <Text style={{ fontWeight: '800', fontSize: 16 }}>{t.selfieCasco}</Text>
          <Text style={{ color: '#666B73', fontSize: 13, marginBottom: 6 }}>
            {t.selfieCascoAyuda}
          </Text>
          <Boton
            texto={subiendo ? t.subiendo : t.tomarSelfie}
            alTocar={() =>
              void tomarFoto('/datos/conductor/selfie-casco', true).then(() => {
                setPideCasco(false);
                setError('');
                setAviso(t.selfieCascoLista);
              })
            }
            cargando={subiendo}
          />
        </View>
      ) : null}
      {estado?.terminosPorAceptar ? (
        // C-TERMINOS-ACTUALIZADOS (31 oct 2026, como DoorDash): leer, marcar y aceptar.
        <View style={[e.tarjeta, { borderWidth: 2, borderColor: C.secundario }]} testID="terminos">
          <Text style={{ fontWeight: '800', fontSize: 16 }}>{t.terminosTitulo}</Text>
          <Text style={{ color: '#666B73', fontSize: 13, marginBottom: 6 }}>{t.terminosAyuda}</Text>
          <Text
            accessibilityRole="link"
            style={{ color: C.secundario, textDecorationLine: 'underline', marginBottom: 10 }}
            onPress={() =>
              abrirPagina(`https://divoox.com${idioma === 'es' ? '/es' : ''}/driver-terms`)
            }
          >
            {t.terminosLeer}
          </Text>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: aceptoTerminos }}
            onPress={() => setAceptoTerminos((x) => !x)}
            style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 10 }}
          >
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 4,
                borderWidth: 2,
                borderColor: aceptoTerminos ? C.primario : '#6B7078',
                backgroundColor: aceptoTerminos ? C.primario : '#fff',
              }}
            />
            <Text style={{ flex: 1 }}>{t.terminosAcepto}</Text>
          </Pressable>
          <Boton
            texto={t.terminosDeAcuerdo}
            alTocar={() => {
              if (!aceptoTerminos || !estado?.terminosPorAceptar) return;
              void api
                .pedir('POST', '/datos/repartidor/terminos', { version: estado.terminosPorAceptar })
                .then(() => cargar())
                .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)));
            }}
            secundario={!aceptoTerminos}
          />
        </View>
      ) : null}
      {sinTelefono ? null : tarjetaTelefono}
      {estado?.selfieControlPendiente ? (
        <View style={[e.tarjeta, { borderWidth: 2, borderColor: C.secundario }]}>
          <Text style={{ fontWeight: '800', fontSize: 16 }}>{t.selfieControl}</Text>
          <Text style={{ color: '#666B73', fontSize: 13, marginBottom: 6 }}>
            {t.selfieControlAyuda}
          </Text>
          {/* C-PRUEBA-DE-VIDA (como DoorDash): de frente y después mirando a la derecha. */}
          <Text style={{ fontWeight: '700', marginBottom: 6 }}>
            {estado.selfieControlFalta === 'giro' ? t.pasoGiro : t.pasoFrente}
          </Text>
          <Boton
            texto={
              subiendo
                ? t.subiendo
                : estado.selfieControlFalta === 'giro'
                  ? t.tomarGiro
                  : t.tomarSelfie
            }
            alTocar={() =>
              estado.selfieControlFalta === 'giro'
                ? void tomarFoto('/datos/kyc/selfie-control?pose=giro', true).then(() =>
                    setAviso(t.selfieLista),
                  )
                : void tomarFoto('/datos/kyc/selfie-control?pose=frente', true)
            }
            cargando={subiendo}
          />
        </View>
      ) : null}
    </>
  );
  const confirmacion = avisoSigueValiendo(aviso, tg.pedido.llegueOk, estado?.activo, vista) ? (
    <Text
      style={{ color: '#0d7a3a', fontWeight: '700', marginBottom: 8 }}
      accessibilityRole="alert"
    >
      {aviso}
    </Text>
  ) : null;
  const mensajesResto = (
    <>
      {estado?.ganarPorTiempo ? (
        <ModoPago
          datos={estado.ganarPorTiempo}
          conectado={Boolean(estado.conectado)}
          alCambiar={() => void cargar()}
        />
      ) : null}
      {/* C-FLOTA-PROPIA: el restaurante que lo invitó a su equipo, y para quién reparte. */}
      <InvitacionesFlota
        alAceptar={(texto) => {
          setAviso(texto);
          void cargar();
        }}
      />
      {/* C-FLEX-INVITAR-CONDUCTOR: la empresa que lo invitó, para aceptar ahí mismo. */}
      <InvitacionesEmpresa
        alAceptar={(texto) => {
          setAviso(texto);
          void cargar();
        }}
      />
      {/* C-CORREO-NO-FRENA: el correo se confirma en segundo plano, con una franja que no frena nada. */}
      <AvisoCorreo margenLateral={0} />
      {pendientes.length ? (
        <View style={[e.tarjeta, { borderColor: '#8A5300' }]}>
          <Text style={{ color: '#8A5300', fontWeight: '800' }}>
            {t.pendientes}: {pendientes.length}
          </Text>
          <Text style={{ color: '#666B73', fontSize: 13 }}>{t.pendienteConfirmar}</Text>
        </View>
      ) : null}
      {confirmacion}
    </>
  );
  const mensajes = (
    <>
      {lineaError}
      {puertas()}
      {vista === 'billetera' && pestanaGan === 'billetera' ? confirmacion : mensajesResto}
    </>
  );

  // ───────── Diseño nuevo (14 oct 2026): datos reales de hoy, tiempo conectado en esta sesión ─────────
  // C-SIN-FORMATEADOR-POR-SEGUNDO: este bloque corre cada segundo (contador de tiempo conectado);
  // el día se saca sin Intl y la lista de hoy solo se recalcula si cambian la billetera o el día.
  const hoyLocal = diaDelTelefono(new Date(tic));
  const deHoy = useMemo(
    () =>
      (billetera?.movimientos ?? []).filter((m) => diaDelTelefonoDeServidor(m.fecha) === hoyLocal),
    [billetera?.movimientos, hoyLocal],
  );
  // C-GANANCIAS-CARRERAS y C-GANANCIAS-EN-MANO: billetera y cobrado en mano, cada moneda aparte.
  const hoyConEnMano = resumenConEnMano(deHoy, cobrosDelPeriodo(cobrosEnMano, 'hoy', new Date()));
  const hoyDisponible = Boolean(
    billetera && ganancias && !falloGanancias && !falloFondos && !sinLectura,
  );
  const parcialHoy =
    hoyDisponible &&
    periodoIncompleto(
      billetera?.movimientos ?? [],
      (m) => diaDelTelefonoDeServidor(m.fecha) === hoyLocal,
    );
  const brutoHoy = hoyDisponible && prepago?.pais === 'VE' && hoyConEnMano.enMano.length > 0;
  const entregasHoy = hoyConEnMano.entregas + hoyConEnMano.carreras;
  const palabraHoy = palabraDeHoy(hoyConEnMano.entregas, hoyConEnMano.carreras);
  const segundosConectado =
    estado?.conectado && conectadoDesde
      ? Math.max(0, Math.floor((tic - conectadoDesde) / 1000))
      : 0;
  const objetivo =
    activo?.estado === 'en_camino'
      ? activo.lat != null && activo.lng != null
        ? { lat: activo.lat, lng: activo.lng }
        : null
      : activo?.restaurante.lat != null && activo?.restaurante.lng != null
        ? { lat: activo.restaurante.lat, lng: activo.restaurante.lng }
        : null;
  const metrosObjetivo = aqui && objetivo ? metrosEntre(aqui, objetivo) : null;
  const distanciaTexto =
    metrosObjetivo == null
      ? ''
      : usaMillas(activo?.pais, idioma)
        ? `${(metrosObjetivo / 1609.34).toFixed(1)} mi`
        : metrosObjetivo < 1000
          ? `${metrosObjetivo} ${td.metros}`
          : `${(metrosObjetivo / 1000).toFixed(1)} ${td.km}`;
  const pasoActivo: 0 | 1 | 2 = activo?.estado === 'en_camino' ? (activo.llegoCliente ? 2 : 1) : 0;
  const marcadoresOfertas = ofertas
    .filter((o) => o.restaurante.lat != null && o.restaurante.lng != null)
    .map((o) => ({
      id: o.id,
      punto: { lat: o.restaurante.lat as number, lng: o.restaurante.lng as number },
      nombre: o.restaurante.nombre,
    }));
  const etiquetasMapa = { yo: td.tuUbicacion, restaurante: t.recoger, casa: t.entregar };
  // Las hojas de oferta (viaje, envío y comida). C-OFERTA-EN-CUALQUIER-PANTALLA (24 nov 2026, primera
  // carrera real): salen sobre TODAS las pantallas de Driver (Clientes fijos, Avisos, Ganancias,
  // Perfil, Ayuda…), no solo en el Inicio: antes la oferta de un cliente fijo llegaba con el conductor
  // en otra pantalla y el minuto exclusivo pasaba sin verse ni sonar (la alarma vive en la hoja).
  // Con un viaje en curso no salen; sobre «Viaje terminado» sí (C-CIERRE-VIAJE-QUEDA).
  // Aceptar NO suelta el cierre al tocar (la hoja se mudaría de sitio y la alarma volvería a sonar):
  // lo suelta el trabajo nuevo cuando el sondeo lo trae (`cierreVigente`).
  const hojasDeOferta = (
    <>
      {avisoAceptar && !ofertaViaje && !ofertaComida ? (
        <AvisoAceptar
          aviso={avisoAceptar}
          idioma={idioma}
          alCerrar={() => setAvisoAceptar(cerrarAviso)}
        />
      ) : null}
      {ofertaViaje && !ofertaComida ? (
        <OfertaViajeModal
          // Una oferta nueva (o la reoferta del mismo viaje, con otro vencimiento) arranca su
          // cuenta atrás y su sonido desde cero (C-OFERTA-TIEMPO-REAL, C-OFERTA-VENCIDA-SE-CIERRA).
          key={claveOferta(ofertaViaje)}
          oferta={ofertaViaje}
          idioma={idioma}
          yo={aqui}
          pais={paisDelCodigoZona(estado?.zonaId)}
          alAceptar={(tope) => aceptarOferta({ de: 'viaje', oferta: ofertaViaje }, tope)}
          sinRespuesta={avisoAceptar?.id === ofertaViaje.operacionId}
          confirmada={Boolean(aceptando?.confirmada)}
          alRechazar={(tope) =>
            rechazarOferta('viaje', ofertaViaje.operacionId, ofertaViaje.expiraEn, tope)
          }
          alVencer={() => vencerHoja(claveOferta(ofertaViaje))}
        />
      ) : null}
      {ofertaComida ? (
        <Oferta
          key={claveOfertaComida(ofertaComida)}
          oferta={ofertaComida}
          idioma={idioma}
          alAceptar={(tope) => aceptarOferta({ de: 'pedido', oferta: ofertaComida }, tope)}
          sinRespuesta={avisoAceptar?.id === ofertaComida.id}
          confirmada={Boolean(aceptando?.confirmada)}
          alRechazar={(tope) =>
            rechazarOferta('pedido', ofertaComida.id, ofertaComida.ofertaEn ?? '', tope)
          }
          alVencer={() => vencerHoja(claveOfertaComida(ofertaComida))}
        />
      ) : null}
    </>
  );
  const hojasVisibles = viajeMostrado && !ofertasSobreCierre ? null : hojasDeOferta;

  // Fase cero (C-SERVICIOS-CONECTADOS): el inicio, el perfil y «Agregar un servicio» van en fondo
  // blanco, como el diseño aprobado; las demás pantallas siguen en el gris de siempre.
  // C-REDISENO-DRIVER: las cuatro pestañas de abajo y a qué pantalla lleva cada una. Abrir «Avisos»
  // deja la campana en cero (C-CAMPANA-SE-VACIA).
  const irAPestana = (p: Pestana) => {
    setAyudaEnChat(false);
    if (p === 'ganancias') return verBilletera();
    setUltimaPestana(p);
    if (p === 'avisos') setCampanaSinLeer(0);
    setVista(p);
  };
  const pestanaDeVista = (): Pestana =>
    vista === 'inicio' || vista === 'agregar'
      ? 'inicio'
      : vista === 'billetera'
        ? 'ganancias'
        : vista === 'avisos'
          ? 'avisos'
          : vista === 'cuenta'
            ? 'cuenta'
            : ultimaPestana;
  // Las pantallas de las pestañas no llevan «‹»; las demás vuelven a la pestaña de donde salieron.
  const titulo = tituloDeVista(vista, idioma);
  // «Agregar un servicio» y «Vehículo» traen su propio «Volver» (no van dos).
  const esRaiz =
    vista === 'inicio' ||
    vista === 'billetera' ||
    vista === 'avisos' ||
    vista === 'agregar' ||
    vista === 'agregarCarga' ||
    vista === 'vehiculo';
  const lienzo = (
    _pestana: string,
    cuerpo: ReactNode,
    sinScroll = false,
    blanco = false,
    // C-VIAJE-MAPA-COMPLETO: con el viaje en el mapa, la barra de abajo se esconde.
    sinBarra = false,
  ) => {
    const contenido = (
      <>
        {titulo && vista !== 'billetera' ? (
          <CabeceraDriverPantalla
            titulo={titulo}
            volver={
              esRaiz
                ? undefined
                : () => setVista(ultimaPestana === 'ganancias' ? 'billetera' : ultimaPestana)
            }
            textoVolver={idioma === 'en' ? 'Back' : 'Volver'}
          />
        ) : null}
        {/* C-INSTALADOR-VIEJO: en el navegador de Android, el aviso para bajar la app de Google Play.
            C-CAMIONES-AVISO-DICE-DONDE: nunca en Camiones, que la app de Google Play todavía no trae. */}
        {vista === 'camiones' || cargaDeEnlace(enlaceEntrante) ? null : (
          <BajarApp idioma={idioma} />
        )}
        {/* La hoja de avisos va primero; la de batería sale cuando esa se cierra (nunca dos a la vez). */}
        <PedirBateria
          visible={bateria.ver && !hojaSinAvisos.abierta}
          idioma={idioma}
          alCerrar={bateria.cerrar}
          falta={bateria.falta}
          restringida={bateria.restringida}
          obligatorio={bateria.obligatorio}
          alIrAAjustes={bateria.alIrAAjustes}
          alListo={bateria.comprobar}
        />
        {/* C-OFERTA-SOBRE-BLOQUEO: el permiso de pantalla completa, después de las otras hojas. */}
        <PedirPantallaCompleta
          visible={
            pantallaCompleta.ver &&
            !bateria.ver &&
            !hojaSinAvisos.abierta &&
            !ofertaViaje &&
            !ofertaComida
          }
          idioma={idioma}
          alActivar={pantallaCompleta.activar}
          alAhoraNo={pantallaCompleta.ahoraNo}
        />
        <HojaTimbreBienvenida timbre={timbre} idioma={idioma} conectado={!!estado?.conectado} />
        <View style={{ flex: 1 }}>
          {sinScroll ? (
            <View style={{ flex: 1 }}>{cuerpo}</View>
          ) : (
            <ScrollView
              ref={scrollLienzo}
              onScroll={(ev) => {
                desplazado.current = ev.nativeEvent.contentOffset.y;
              }}
              scrollEventThrottle={64}
              keyboardDismissMode="interactive"
              automaticallyAdjustKeyboardInsets
              contentContainerStyle={{ paddingBottom: 16, flexGrow: 1 }}
              keyboardShouldPersistTaps="handled"
            >
              {/* C-REDISENO-DRIVER: en tableta el contenido no se estira (una columna de 600). */}
              <AnchoDriver estilo={{ flexGrow: 1 }}>{cuerpo}</AnchoDriver>
              {/* C-BOTON-SOBRE-BARRA: lo último del contenido se lee por encima de la acción fija. */}
              <EspacioAccionFija registro={accionFija} />
            </ScrollView>
          )}
          {/* C-SERVICIOS-CONECTADOS y C-CONECTAR-DESLIZANDO: el aviso solo informa; ningún toque
            reconecta (para volver, se desliza la tarjeta). */}
          <AvisoDeshacer
            visible={Boolean(desconectado)}
            titulo={
              desconectado?.id === TODO
                ? ts.avisoTodoTitulo
                : desconectado
                  ? ts.avisoTitulo(desconectado.nombre, desconectado.id)
                  : ''
            }
            texto={
              desconectado?.id === TODO
                ? ts.avisoTodoTexto
                : `${desconectado?.texto ?? ts.avisoTexto} ${ts.avisoVolver}`
            }
            alCerrar={() => setDesconectado(null)}
          />
          {/* C-AVISOS-PARA-TODOS: conectado sin avisos. Una hoja a la vez: la oferta va primero. */}
          <HojaAvisosApagados visible={hojaSinAvisos.abierta} alCerrar={hojaSinAvisos.cerrar} />
          {/* C-CAMIONES-CLASIFICADOS: las cargas para su camión, cuando nada más ocupa la pantalla. */}
          {CON_CAMIONES ? (
            <HojaCargas
              hoja={hojaCargas}
              alRecargar={() => {
                hojaCargas.cerrar();
                verSaldoViajes();
              }}
            />
          ) : null}
          {/* C-LO-NUEVO-EN-TU-APP: una sola vez por versión, cuando nada más ocupa la pantalla. */}
          <LoNuevoEnTuApp
            hoja={loNuevo}
            alContar={() => {
              setDatosParaSoporte(
                lineaDelTelefono({
                  app: nombreApp('repartidor'),
                  version: VERSION_APP.version,
                  marca: Device.brand,
                  modelo: Device.modelName,
                }),
              );
              setAyudaEnChat(true);
              setVista('ayuda');
            }}
          />
          {/* C-BIENVENIDA-GRUPO-ZONA: después del registro, una sola vez, el grupo de su zona.
            C-WHATSAPP-EN-CUENTA (16 dic 2026, Richard: «quiero quitar de la pantalla principal… eso se
            iba para cuenta»): sale al abrir Cuenta, nunca encima del inicio. Una hoja a la vez. */}
          <BienvenidaGrupoZona
            rol="repartidor"
            visible={
              vista === 'cuenta' &&
              !estado?.activo &&
              !viajeActivo &&
              !ofertaViaje &&
              !ofertaComida &&
              !hojaSinAvisos.abierta &&
              !bateria.ver
            }
          />
          {/* C-GERENTE-VE-CON-PERMISO: en el inicio, sin viaje ni oferta, y una hoja a la vez. */}
          <PreguntaUbicacionLider
            estado={ubicacionLider}
            idioma={idioma}
            visible={
              vista === 'inicio' &&
              !estado?.activo &&
              !viajeActivo &&
              !ofertaViaje &&
              !ofertaComida &&
              !hojaSinAvisos.abierta &&
              !bateria.ver
            }
          />
          {/* C-OFERTA-EN-CUALQUIER-PANTALLA: la oferta (hoja con su alarma) sobre cualquier pantalla. */}
          {hojasVisibles}
        </View>
        {/* C-BOTON-SOBRE-BARRA: la acción principal de la hoja, fija arriba de la barra de abajo. */}
        <AnclaAccionFija registro={accionFija} altoBarra={sinBarra ? 0 : altoBarra} />
        {sinBarra ? null : (
          <BarraInferior
            idioma={idioma}
            activa={pestanaDeVista()}
            alTocar={irAPestana}
            sinLeer={campanaSinLeer}
            alMedir={setAltoBarra}
          />
        )}
        <Modal
          colorBarra="#000"
          presentationStyle="pageSheet"
          visible={escaneando}
          animationType="slide"
          onRequestClose={() => setEscaneando(false)}
        >
          <View style={{ flex: 1, backgroundColor: '#000' }}>
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => {
                if (qrLeido.current) return;
                qrLeido.current = true;
                setEscaneando(false);
                void verificar(data);
              }}
            />
            <View style={{ padding: 16 }}>
              <Boton texto={t.cerrar} alTocar={() => setEscaneando(false)} secundario oscuro />
            </View>
          </View>
        </Modal>
      </>
    );
    const estilo = [e.fondo, { backgroundColor: blanco ? '#FFFFFF' : '#F6F6F6' }];
    const edges = ['top', 'left', 'right'] as const;
    return (
      <ZonaAccionFija registro={accionFija}>
        {viajeMostrado && vista === 'inicio' ? (
          <MarcoViaje
            enMapa={viajeEnMapa(viajeMostrado, cierreViaje)}
            punto={aqui ?? { lat: viajeMostrado.origen_lat, lng: viajeMostrado.origen_lng }}
            style={estilo}
            edges={edges}
          >
            {contenido}
          </MarcoViaje>
        ) : (
          <SafeAreaView style={estilo} edges={edges}>
            {contenido}
          </SafeAreaView>
        )}
      </ZonaAccionFija>
    );
  };

  // C-UN-VIAJE-UN-CONDUCTOR: «Esta carrera ya no es tuya, no vayas», a pantalla completa y por encima
  // de todo, hasta que toca «Entendido» (también lo primero que ve al volver la señal).
  // C-OFERTA-SOBRE-PERDIDA: la oferta viva sale y suena encima.
  if (
    viajePerdido &&
    perdidoALaVista({
      sinLeer: perdidoVista.mostrar,
      perdidoId: viajePerdido.id,
      viajeId: viajeMostrado?.id ?? null,
      conOtroTrabajo:
        Boolean(estado?.activo) || (avisoAceptar?.tipo === 'confirmado' && !hayOfertaAVista),
    })
  )
    return (
      <ViajePerdidoConOfertas
        ofertas={hojasVisibles}
        perdido={viajePerdido}
        idioma={idioma}
        alEntendido={() => {
          perdidoVista.entendido();
          void cargar();
        }}
      />
    );

  // C-AVISO-IA-UNICO: la cuenta que no contestó el aviso de IA lo ve una vez al entrar, en su propia
  // pantalla. Nunca en medio de un pedido o de un viaje, ni encima de la ayuda.
  if (
    hayQueMostrarAvisoIa(papeles.v) &&
    hojaLugar === 'cerrada' &&
    !estado?.activo &&
    !viajeActivo &&
    // C-COBRO-EFECTIVO-CLARO: tampoco tapa el cierre; ahí dice cuánto cobrar en mano.
    !cierreAbierto &&
    vista !== 'ayuda' &&
    vista !== 'papeles'
  )
    return (
      <>
        <AvisoIa
          api={api}
          idioma={idioma}
          alListo={async (acepto) => {
            // C-FOTO-CARA-A-LA-VISTA: la respuesta ya quedó guardada; el aviso no vuelve a salir aunque
            // la relectura falle (si falla, el inicio lo dice con «Reintentar»).
            papeles.marcar({ avisoIaPendiente: false, permisoIa: acepto });
            await papeles.recargar();
            return true;
          }}
        />
        {/* C-OFERTA-SOBRE-PERDIDA: la oferta viva sale y suena encima; el aviso sigue debajo. */}
        {hojasVisibles}
      </>
    );

  // ───────── Ganancias: Hoy / Semana / Mes con los movimientos reales, y la billetera ─────────
  if (
    vista === 'billetera' &&
    (!billetera ||
      !prepago?.pais ||
      (prepago.pais === 'US' && prepago.ciudadElegida === undefined && !falloPrepago))
  ) {
    return lienzo(
      'ganancias',
      <View style={{ padding: 20, gap: 16 }}>
        <Text style={{ fontSize: 24, fontWeight: '800' }}>{td.nav.billetera}</Text>
        <Text>
          {falloPrepago || falloFondos
            ? idioma === 'en'
              ? 'Unable to load your balance. Please try again.'
              : 'No pudimos cargar tu saldo. Vuelve a intentarlo.'
            : idioma === 'en'
              ? 'Checking your balance and payment methods. If this takes too long, try again.'
              : 'Consultando tu saldo y tus métodos de pago. Si tarda, vuelve a intentarlo.'}
        </Text>
        <Boton
          texto={idioma === 'en' ? 'Retry loading balance' : 'Volver a cargar saldo'}
          alTocar={() => releerFondos((n) => n + 1)}
        />
      </View>,
    );
  }
  if (vista === 'billetera' && billetera && prepago) {
    const ciudadPendiente =
      prepago.ciudadElegida === false ||
      (prepago.ciudadElegida === true && prepago.paisCobro !== prepago.pais);
    const ve = prepago.pais === 'VE',
      us = prepago.pais === 'US' && prepago.paisCobro === 'US' && prepago.ciudadElegida === true;
    const en = idioma === 'en';
    const actividad = prepago.actividad ?? prepago.cargas ?? [];
    const etiquetaSaldo = (tipo: string) => {
      const nombre = tipo === 'recarga_agente' ? 'agente' : tipo.replace(/^carga_/, '');
      const carga = new Map(Object.entries(tg.prepago.tipoCarga)).get(nombre);
      if (nombre === 'regalo_a_saldo') return en ? 'From earnings' : 'Desde mis ganancias';
      if (carga) return carga;
      if (tipo === 'comision_viaje') return en ? 'Ride fee' : 'Comisión de carrera';
      if (tipo === 'comision_flete') return en ? 'Haul fee' : 'Comisión de flete';
      if (tipo === 'tarifa_servicio_viaje')
        return en ? 'Rider service fee' : 'Tarifa de servicio del pasajero';
      if (tipo.startsWith('reserva_')) return en ? 'Amount held' : 'Saldo apartado';
      if (tipo.startsWith('liber') || tipo.startsWith('devolucion_viaje:'))
        return en ? 'Amount released' : 'Saldo liberado';
      if (tipo === 'recarga_agente_anulada') return en ? 'Top-up reversed' : 'Recarga anulada';
      if (tipo.startsWith('recarga_')) return en ? 'Balance purchase' : 'Compra de saldo';
      return en ? 'Balance movement' : 'Movimiento de saldo';
    };
    const informe = pestanaGan === 'ganancias';
    const seleccionar = (v: boolean) => {
      if (v !== viajes) {
        setViajes(v);
        setComprando(v && borradorRecarga.abierto);
        void cargarPrepago();
        scrollLienzo.current?.scrollTo({ y: 0, animated: false });
      }
    };
    const alPasado = () => {
      actualizarOficina((x) => x + 1);
      actualizarRetiro((x) => x + 1);
      void cargarPrepago();
      void cargarTrasMovimiento();
    };

    const g = miGerente?.gerente;
    const pagoLocal =
      prepago && usaPagoMovil(prepago.pais) && (!g || muestraRecarga(g, Boolean(api)));
    const ahora = new Date();
    const inicioSemana = new Date(ahora);
    inicioSemana.setDate(ahora.getDate() - ((ahora.getDay() + 6) % 7));
    inicioSemana.setHours(0, 0, 0, 0);
    const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
    const movs = (billetera.movimientos ?? []).filter(
      (m) => m.concepto !== 'retiro' && m.monto > 0,
    );
    const fechaDe = (m: { fecha: string }) => new Date(`${m.fecha.replace(' ', 'T')}Z`);
    const enFecha = (m: { fecha: string }) =>
      periodo === 'hoy'
        ? diaDelTelefono(fechaDe(m)) === hoyLocal
        : periodo === 'semana'
          ? fechaDe(m) >= inicioSemana
          : fechaDe(m) >= inicioMes;
    const parcial = periodoIncompleto(billetera.movimientos ?? [], enFecha);
    const enPeriodo = movs.filter(enFecha);
    const enManoPeriodo = cobrosDelPeriodo(cobrosEnMano, periodo, ahora);
    // C-GANANCIAS-COHERENTES: un regalo de Divoox suma al total, no es una entrega.
    const { partes, enMano, bolivares, entregas, carreras, regalos, cupones } = resumenConEnMano(
      enPeriodo,
      enManoPeriodo,
    );
    return lienzo(
      'ganancias',
      <View style={{ padding: 16, gap: 12 }}>
        <CabeceraBilletera
          en={en}
          ve={ve}
          us={us}
          oculto={oculto}
          alternar={() => ocultar((x) => !x)}
          informe={informe}
          volver={() => verBilletera()}
        />
        {mensajes}
        {falloFondos || falloPrepago ? (
          <View testID="fondos-reintentar">
            <Text accessibilityRole="alert">
              {en
                ? 'Could not refresh. Showing the last known balance.'
                : 'No pudimos actualizar. Estás viendo el último saldo recibido.'}
            </Text>
            <Boton texto={en ? 'Retry' : 'Reintentar'} alTocar={() => releerFondos((n) => n + 1)} />
          </View>
        ) : null}
        {informe && (!ganancias || falloGanancias) ? (
          <View>
            <Text>
              {falloGanancias
                ? en
                  ? 'Could not load your earnings.'
                  : 'No pudimos cargar tus ganancias.'
                : en
                  ? 'Loading earnings…'
                  : 'Cargando ganancias…'}
            </Text>
            {falloGanancias ? (
              <Boton
                texto={en ? 'Retry' : 'Reintentar'}
                alTocar={() => releerFondos((n) => n + 1)}
              />
            ) : null}
          </View>
        ) : ciudadPendiente && !informe ? (
          <View testID="billetera-sin-ciudad">
            <Text>
              {en
                ? 'Choose your city to use your wallet.'
                : 'Elige tu ciudad para usar tu billetera.'}
            </Text>
            <Boton
              texto={en ? 'Help' : 'Ayuda'}
              alTocar={() => {
                setAyudaEnChat(true);
                setVista('ayuda');
              }}
            />
            <Boton
              secundario
              testID="segmento-ganancias"
              texto={en ? 'Earnings reports' : 'Informes de ganancias'}
              alTocar={() => setPestanaGan('ganancias')}
            />
          </View>
        ) : pestanaGan === 'ganancias' ? (
          <>
            {/* 0.5b-3: las metas con bono de su ciudad, con su avance. */}
            <MetasBono api={api} idioma={idioma} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['hoy', 'semana', 'mes'] as const).map((pz) => (
                <Pressable
                  key={pz}
                  onPress={() => setPeriodo(pz)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: periodo === pz }}
                  style={{
                    paddingHorizontal: 18,
                    paddingVertical: 8,
                    borderRadius: 999,
                    backgroundColor: periodo === pz ? C.secundario : '#fff',
                    flexShrink: 1,
                  }}
                >
                  <Text
                    style={{ fontWeight: '700', color: periodo === pz ? '#fff' : C.secundario }}
                  >
                    {pz === 'hoy' ? td.hoy : pz === 'semana' ? td.semana : td.mes}
                  </Text>
                </Pressable>
              ))}
            </View>
            {/* C-GANANCIA-EN-VERDE (Richard, 15 dic 2026): lo que gana va en verde, sobre su tarjeta
                verde suave, como una billetera; nunca en negro ni en rojo. */}
            <View
              testID="ganancias-tarjeta-total"
              style={[
                e.tarjeta,
                { backgroundColor: COLOR.exitoSuave, borderColor: COLOR.exitoBorde },
              ]}
            >
              <Text style={{ color: '#666B73', fontWeight: '600' }}>
                {periodo === 'hoy'
                  ? td.totalDe.hoy
                  : periodo === 'semana'
                    ? td.totalDe.semana
                    : td.totalDe.mes}
              </Text>
              <Text
                testID="ganancias-total"
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{ fontSize: 34, fontWeight: '800', color: C.exito }}
              >
                {/* C-GANANCIAS-EN-MANO: billetera (dólares) y cobrado en mano, cada moneda aparte. */}
                {partes.map((x) => formatearMonto(x.monto, x.moneda, idioma)).join(' + ')}
              </Text>
              {parcial ? (
                <Text
                  testID="ganancias-parcial"
                  accessibilityRole="alert"
                  style={{ color: '#664300' }}
                >
                  {avisoParcial(idioma)}
                </Text>
              ) : null}
              {ve && enMano.length ? (
                <Text style={{ color: '#555' }}>{textoBruto(idioma)}</Text>
              ) : null}
              {enMano.length ? (
                <Text style={{ color: '#666B73' }} testID="ganancias-incluye-en-mano">
                  {td.incluyeEnMano.replace(
                    '{monto}',
                    enMano.map((x) => formatearMonto(x.monto, x.moneda, idioma)).join(' + '),
                  )}
                  {bolivares > 0
                    ? ` ${td.enBolivares.replace('{monto}', textoLocal({ moneda: 'VES', monto: bolivares, tasa: 0, fecha: '' }, idioma))}`
                    : ''}
                </Text>
              ) : null}
              <Text style={{ color: '#666B73' }}>
                {/* C-PLURAL y C-GANANCIAS-CARRERAS: «1 entrega», «2 carreras» o las dos. */}
                {textoTrabajos(entregas, carreras, idioma)}
                {periodo === 'hoy' && segundosConectado
                  ? ` · ${Math.floor(segundosConectado / 3600)}h ${Math.floor((segundosConectado % 3600) / 60)}m`
                  : ''}
              </Text>
              {regalos > 0 ? (
                <Text style={{ color: '#666B73' }} testID="ganancias-incluye-regalos">
                  {td.incluyeRegalos.replace('{monto}', formatearMonto(regalos, 'USD', idioma))}
                </Text>
              ) : null}
              {cupones > 0 ? (
                <Text style={{ color: '#666B73' }} testID="ganancias-incluye-cupones">
                  {td.incluyeCupones.replace('{monto}', formatearMonto(cupones, 'USD', idioma))}
                </Text>
              ) : null}
              {/* C-REGALO-EN-REVISION-VISIBLE: lo que el equipo revisa no se esconde: cuánto y por qué. */}
              {(prepago?.saldoDivooxEnRevision ?? []).map((s) => (
                <Text
                  key={s.operacionId}
                  testID="ganancias-saldo-en-revision"
                  style={{ color: '#8A5300', fontWeight: '600' }}
                >
                  {textoSaldoEnRevision(s, idioma)}
                </Text>
              ))}
            </View>
            {/* C-GANANCIAS-A-SALDO: en Ganancias, el mismo botón principal. */}
            {!ciudadPendiente && tieneViajes && prepago ? (
              <PasarASaldo
                cuenta={usuario?.id}
                api={api}
                idioma={idioma}
                porCobrar={prepago.regalosPorCobrar ?? 0}
                moneda={prepago.moneda ?? 'USD'}
                alPasado={() => {
                  actualizarRetiro((x) => x + 1);
                  void cargarPrepago();
                  void cargarTrasMovimiento();
                }}
              />
            ) : null}
            {ganancias ? (
              <Ganancias
                datos={{
                  pedidos: ganancias.pedidos.filter((p) => enFecha({ fecha: p.entregadoEn })),
                  viajesEnMano: ganancias.viajesEnMano?.filter((v) =>
                    enFecha({ fecha: v.terminadoEn }),
                  ),
                }}
                idioma={idioma}
                trabajos={{ entregas, carreras }}
                filas={desgloseCobrado(enPeriodo, enManoPeriodo)}
              />
            ) : null}
            <ResumenAnual
              api={api}
              idioma={idioma}
              millas={usaMillas(paisDelCodigoZona(estado?.zonaId), idioma)}
            />
          </>
        ) : (
          <>
            {tieneViajes ? (
              <View
                style={{
                  flexDirection: 'row',
                  borderBottomWidth: 1,
                  borderColor: '#eee',
                  marginBottom: 6,
                }}
              >
                {([false, true] as const).map((v) => (
                  <Pressable
                    key={String(v)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: viajes === v }}
                    testID={v ? 'bolsillo-viajes' : 'bolsillo-ganancias'}
                    onPress={() => seleccionar(v)}
                    style={{
                      flex: 1,
                      paddingVertical: 14,
                      borderBottomWidth: 3,
                      borderColor: viajes === v ? (v ? '#FF3008' : '#087442') : 'transparent',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: '700',
                        textAlign: 'center',
                        color: viajes === v ? (v ? '#EB1700' : '#087442') : '#666',
                      }}
                    >
                      {v ? tg.prepago.titulo : en ? 'My earnings' : 'Mis ganancias'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {brutoHoy && ve && !oculto ? (
              <Text style={{ color: '#555' }}>
                {parcialHoy ? (en ? 'Partial today' : 'Hoy parcial') : td.hoy} ·{' '}
                {hoyConEnMano.partes
                  .map((x) => formatearMonto(x.monto, x.moneda, idioma))
                  .join(' + ')}{' '}
                · {textoBruto(idioma)}
              </Text>
            ) : null}
            {viajes && tieneViajes && prepago ? (
              <>
                <View style={{ gap: 12 }} testID="saldo-prepago">
                  <TarjetaFondos
                    titulo={en ? 'Balance for fees' : 'Saldo para comisiones'}
                    importe={formatearMonto(prepago.disponible, prepago.moneda, idioma)}
                    moneda={prepago.moneda ?? 'USD'}
                    pie={
                      oculto
                        ? en
                          ? 'Estimate hidden'
                          : 'Estimación oculta'
                        : prepago.carrerasAlcanzan != null && prepago.comisionTipica
                          ? tg.prepago.carreras(prepago.carrerasAlcanzan)
                          : tg.prepago.titulo
                    }
                    carro={IMG.flotaCarro}
                    oscura
                    oculto={oculto}
                    id="saldo-fila-disponible"
                  />
                  <Accion
                    id="comprar-saldo"
                    accion={() => {
                      ocultar(false);
                      setComprando(!comprando);
                    }}
                    tono={comprando ? 'gris' : 'rojo'}
                    icono={comprando ? 'close' : 'add'}
                    texto={
                      comprando
                        ? en
                          ? 'Close purchase'
                          : 'Cerrar compra'
                        : en
                          ? 'Buy balance'
                          : 'Comprar saldo'
                    }
                  />
                  {!comprando ? (
                    <Nota viajes>
                      {en
                        ? 'This balance only covers trip fees. It cannot be withdrawn.'
                        : 'Este saldo solo paga las comisiones de tus carreras. No se puede retirar.'}
                    </Nota>
                  ) : null}
                  {!oculto ? (
                    <View style={{ gap: 12 }}>
                      {comprando ? (
                        <>
                          {pagoLocal ? (
                            <RecargaPagoMovil
                              alAyuda={() => {
                                setAyudaEnChat(true);
                                setVista('ayuda');
                              }}
                              borradorRecarga={borradorRecarga}
                              api={api}
                              idioma={idioma}
                              alActualizar={cargarPrepago}
                            />
                          ) : null}
                          {prepago.recargasPuntoVenta ? (
                            <>
                              <TextInput
                                placeholderTextColor={COLOR_TEXTO_DE_FONDO}
                                value={codigoRecarga}
                                autoCorrect={false}
                                onChangeText={setCodigoRecarga}
                                placeholder={tg.prepago.codigo}
                                accessibilityLabel={tg.prepago.codigo}
                                autoCapitalize="characters"
                                style={e.input}
                              />
                              <Boton texto={tg.prepago.canjear} alTocar={() => void canjear()} />
                            </>
                          ) : null}
                          {prepago.recargasStripe && (prepago.recargaTarjetaMin ?? 0) > 0 ? (
                            <RecargaTarjeta
                              moneda={prepago.moneda ?? 'USD'}
                              min={prepago.recargaTarjetaMin ?? 0}
                              max={prepago.recargaTarjetaMax ?? 0}
                              idioma={idioma}
                              alVolver={cargarPrepago}
                            />
                          ) : null}
                          {g?.venta ? (
                            <View style={{ gap: 4 }}>
                              <Text style={{ fontWeight: '800' }}>
                                {en ? 'Buy in person' : 'Comprar en persona'}
                              </Text>
                              <Text>{g.venta.direccion}</Text>
                              <Text>{g.venta.horario}</Text>
                            </View>
                          ) : null}
                          {!g?.venta ? (
                            <Boton
                              secundario
                              texto={
                                en
                                  ? 'Ask support where to buy in person'
                                  : 'Consultar dónde comprar en persona'
                              }
                              alTocar={() => {
                                setAyudaEnChat(true);
                                setVista('ayuda');
                              }}
                            />
                          ) : null}
                        </>
                      ) : null}
                      {actividad.length ? (
                        <View testID="cargas-saldo" style={{ gap: 16, paddingVertical: 12 }}>
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                            }}
                          >
                            <Text style={{ flexShrink: 1, fontSize: 18, fontWeight: '800' }}>
                              {en ? 'Transactions' : 'Movimientos'}
                            </Text>
                            {actividad.length > 4 ? (
                              <Pressable
                                accessibilityRole="button"
                                onPress={() => verTodasCargas((x) => !x)}
                              >
                                <Text style={{ fontWeight: '700', color: '#EB1700' }}>
                                  {todasCargas
                                    ? en
                                      ? 'Show less'
                                      : 'Ver menos'
                                    : en
                                      ? 'View all'
                                      : 'Ver todos'}
                                </Text>
                              </Pressable>
                            ) : null}
                          </View>
                          {actividad.slice(0, todasCargas ? undefined : 4).map((k) => (
                            <View
                              key={k.id}
                              style={{
                                flexDirection: 'row',
                                gap: 10,
                                alignItems: 'center',
                                borderBottomWidth: 1,
                                borderColor: '#eee',
                                paddingBottom: 12,
                              }}
                            >
                              <View
                                style={{
                                  padding: 10,
                                  borderRadius: 24,
                                  backgroundColor: k.monto > 0 ? '#E6F6EE' : '#F5F5F5',
                                }}
                              >
                                <Icono
                                  nombre={k.monto > 0 ? 'add' : 'car-outline'}
                                  tamano={19}
                                  color={k.monto > 0 ? '#087442' : '#191919'}
                                />
                              </View>
                              <View style={{ flex: 1, gap: 3 }}>
                                <Text style={{ fontWeight: '700' }}>{etiquetaSaldo(k.tipo)}</Text>
                                <Text style={{ color: '#666', fontSize: 12 }}>
                                  {new Date(k.creadoEn.replace(' ', 'T') + 'Z').toLocaleString(
                                    idioma,
                                    {
                                      month: 'short',
                                      day: 'numeric',
                                      hour: 'numeric',
                                      minute: '2-digit',
                                    },
                                  )}
                                </Text>
                              </View>
                              <Text
                                style={{
                                  fontWeight: '700',
                                  color: k.monto > 0 ? '#087442' : '#EB1700',
                                }}
                              >
                                {k.monto > 0 ? '+' : '−'}
                                {formatearMonto(Math.abs(k.monto), prepago.moneda, idioma)}
                              </Text>
                            </View>
                          ))}
                        </View>
                      ) : null}
                      {comprando ? (
                        <Text style={{ color: '#666B73', fontSize: 12 }}>{tg.prepago.ayuda}</Text>
                      ) : null}
                      {(prepago.credito?.limite ?? 0) > 0 ? (
                        <Text testID="credito-ayuda" style={{ color: '#666B73', fontSize: 12 }}>
                          {tg.prepago.creditoAyuda(
                            formatearMonto(prepago.credito?.limite ?? 0, prepago.moneda, idioma),
                          )}
                        </Text>
                      ) : null}
                      <FilaMonto
                        testID="saldo-fila-apartado"
                        etiqueta={tg.prepago.reservado}
                        monto={formatearMonto(prepago.reservado, prepago.moneda, idioma)}
                        estiloEtiqueta={{ color: C.secundario }}
                        estiloMonto={{ fontWeight: '800', color: C.secundario }}
                      />
                      {prepago.carrerasAlcanzan != null && prepago.comisionTipica ? (
                        <View testID="carreras-alcanzan">
                          <Text style={{ color: '#666B73', fontSize: 12 }}>
                            {tg.prepago.carrerasAyuda(
                              formatearMonto(prepago.comisionTipica, prepago.moneda, idioma),
                            )}
                          </Text>
                        </View>
                      ) : null}
                      {prepago.pedidosAlcanzan != null && prepago.comisionTipicaComida ? (
                        <View testID="pedidos-alcanzan">
                          <Text
                            style={{
                              fontWeight: '800',
                              color: prepago.pedidosAlcanzan < 3 ? C.primario : '#0D7A3A',
                            }}
                          >
                            {tg.prepago.pedidos(prepago.pedidosAlcanzan)}
                          </Text>
                          <Text style={{ color: '#666B73', fontSize: 12 }}>
                            {tg.prepago.pedidosAyuda(
                              formatearMonto(prepago.comisionTipicaComida, prepago.moneda, idioma),
                            )}
                          </Text>
                        </View>
                      ) : null}
                      {prepago.comidaEnvioEntero ? (
                        <Text
                          testID="comida-envio-entero"
                          style={{ color: '#0D7A3A', fontSize: 12 }}
                        >
                          {tg.prepago.comidaEnvioEntero}
                        </Text>
                      ) : null}
                      {prepago.sinSaldoComida ? (
                        <Text style={{ color: C.primario, fontSize: 12 }}>
                          {tg.prepago.sinSaldoPedidos}
                        </Text>
                      ) : null}
                      {prepago.sinSaldo ? (
                        <Text style={{ color: C.primario, fontSize: 12 }}>
                          {tg.prepago.sinSaldoViajes}
                        </Text>
                      ) : prepago.saldoBajo ? (
                        <Text style={{ color: C.primario, fontSize: 12 }}>
                          {tg.prepago.saldoBajo}
                        </Text>
                      ) : prepago.disponible <= 0 &&
                        (prepago.comisionTipica ?? 0) + (prepago.comisionTipicaComida ?? 0) > 0 ? (
                        <Text style={{ color: C.primario, fontSize: 12 }}>
                          {tg.prepago.sinSaldo}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                </View>
                {/* C-CREDITO-CONDUCTOR: con deuda, lo que debe y cómo pagarlo. */}
                {prepago ? (
                  <BannerCredito
                    mostrarImportes={oculto ? () => ocultar(false) : undefined}
                    api={api}
                    idioma={idioma}
                    credito={prepago.credito}
                    moneda={prepago.moneda ?? 'USD'}
                    comisionTipica={prepago.comisionTipica ?? 0}
                    alPagado={() => {
                      void cargarPrepago();
                      void cargar();
                    }}
                  />
                ) : null}
              </>
            ) : (
              <>
                <BilleteraRepartidor
                  ve={ve}
                  us={us}
                  oculto={oculto}
                  mostrarImportes={() => ocultar(false)}
                  refrescar={() => releerFondos((n) => n + 1)}
                  datos={billetera}
                  idioma={idioma}
                  retirar={retirar}
                  conectar={() => void banco()}
                  retiroGerente={
                    <RetiroPagoMovil
                      mostrarImportes={oculto ? () => ocultar(false) : undefined}
                      alAyuda={() => {
                        setAyudaEnChat(true);
                        setVista('ayuda');
                      }}
                      revision={revisionRetiro}
                      pareja={
                        ve
                          ? (retiro) => (
                              <PasarASaldo
                                cuenta={usuario?.id}
                                key="pasar-saldo"
                                retiro={retiro}
                                mostrarImportes={oculto ? () => ocultar(false) : undefined}
                                api={api}
                                idioma={idioma}
                                porCobrar={prepago.regalosPorCobrar ?? 0}
                                moneda={prepago.moneda ?? 'USD'}
                                alPasado={alPasado}
                              />
                            )
                          : undefined
                      }
                      api={api}
                      idioma={idioma}
                      cuenta={usuario?.id}
                      alCambiar={() => {
                        actualizarOficina((x) => x + 1);
                        void cargarTrasMovimiento();
                        void cargarPrepago();
                      }}
                      enRojo={billetera.saldo < 0}
                      alPreferirOficina={
                        oficinaDisponible
                          ? () => {
                              // El cobro con clave está arriba, en esta misma pestaña: se abre y se sube.
                              setAbrirOficina((n) => n + 1);
                              scrollLienzo.current?.scrollTo({ y: 0, animated: true });
                            }
                          : undefined
                      }
                    />
                  }
                  pasarSaldo={
                    !ve && tieneViajes && prepago ? (
                      <PasarASaldo
                        cuenta={usuario?.id}
                        api={api}
                        idioma={idioma}
                        porCobrar={prepago.regalosPorCobrar ?? 0}
                        moneda={prepago.moneda ?? 'USD'}
                        alPasado={() => {
                          actualizarOficina((x) => x + 1);
                          actualizarRetiro((x) => x + 1);
                          void cargarPrepago();
                          void cargarTrasMovimiento();
                        }}
                      />
                    ) : null
                  }
                />
                {!oculto && prepago && (prepago.regalosEnRevision?.monto ?? 0) > 0 ? (
                  <View testID="regalos-en-revision" style={{ gap: 4 }}>
                    <FilaMonto
                      etiqueta={tg.prepago.regalosEnRevision}
                      monto={formatearMonto(
                        prepago.regalosEnRevision?.monto ?? 0,
                        prepago.moneda,
                        idioma,
                      )}
                      estiloEtiqueta={{ color: C.secundario }}
                      estiloMonto={{ fontWeight: '800', color: '#666B73' }}
                    />
                    <Text style={{ color: '#666B73', fontSize: 12 }}>
                      {tg.prepago.regalosEnRevisionAyuda}
                    </Text>
                  </View>
                ) : null}
                {/* C-AGENTE-DIVOOX: cobrar las ganancias en efectivo con un Agente Divoox (si la ciudad lo tiene). */}
                {
                  <>
                    <CobrarEfectivo
                      mostrarImportes={oculto ? () => ocultar(false) : undefined}
                      revision={revisionOficina}
                      api={api}
                      idioma={idioma}
                      cuenta={usuario?.id}
                      alCambiar={() => {
                        void cargarPrepago();
                        void cargarTrasMovimiento();
                        actualizarRetiro((x) => x + 1);
                      }}
                      abrir={abrirOficina}
                      alDisponible={setOficinaDisponible}
                    />
                    {prepago?.cuentasACelular?.length ? (
                      <CuentaCobro tipos={prepago.cuentasACelular} idioma={idioma} />
                    ) : null}
                  </>
                }
              </>
            )}
            <Pressable
              accessibilityRole="button"
              testID="segmento-ganancias"
              onPress={() => {
                setPestanaGan('ganancias');
                scrollLienzo.current?.scrollTo({ y: 0, animated: false });
              }}
              style={{ paddingVertical: 14 }}
            >
              <Text style={{ fontWeight: '700', textAlign: 'center' }}>
                {en ? 'Earnings reports' : 'Reportes de ganancias'} ›
              </Text>
            </Pressable>
            {/* C-AGENTES-CERCA: los Agentes Divoox de su ciudad, con su WhatsApp. */}
            <AgentesCerca api={api} idioma={idioma} />
          </>
        )}
      </View>,
      false,
      true,
    );
  }

  // ───────── Como los grandes (18 oct 2026): calificaciones, avisos y alta guiada ─────────
  if (vista === 'calificaciones')
    return lienzo('perfil', <Calificaciones api={api} idioma={idioma} />);
  if (vista === 'avisos')
    return lienzo(
      'inicio',
      <Avisos
        // Otra llave por aviso tocado: la bandeja se vuelve a leer y abre ese aviso.
        key={avisoGeneralDelToque ?? 'avisos'}
        api={api}
        idioma={idioma}
        abrir={avisoGeneralDelToque}
        alBoton={irDesdeAviso}
      />,
    );
  // C-REFERIDOS-EQUIPOS: su código, sus invitados y, si es líder, su equipo.
  if (vista === 'miEquipo')
    return lienzo(
      'perfil',
      <View>
        {/* C-GERENTE-CONTACTO: arriba, su Gerente de Zona (o Soporte Divoox). */}
        <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
          <TuGerente
            borradorRecarga={borradorRecarga}
            datos={miGerente}
            idioma={idioma}
            api={api}
            alEscribirSoporte={() => {
              setAyudaEnChat(true);
              setVista('ayuda');
            }}
            alRecargar={verSaldoViajes}
            alEditar={() =>
              void abrirPanel(api, URL_SERVIDOR, '/panel/team-details', idioma).catch(() => {})
            }
          />
        </View>
        <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
          <InterruptorUbicacionLider estado={ubicacionLider} idioma={idioma} />
        </View>
        <MiEquipo api={api} idioma={idioma} moneda={prepago?.moneda ?? 'USD'} />
      </View>,
    );
  // C-VIAJE-DIRECTO: el número que dicta al pasajero que ya está con él, y su QR.
  if (vista === 'miCodigo')
    return lienzo(
      'perfil',
      <MiCodigoPasajeros api={api} idioma={idioma} pais={paisDelCodigoZona(estado?.zonaId)} />,
    );
  // C-REFERIDOS-CLIENTES-CONDUCTOR: su enlace y su QR para los pasajeros, y lo que lleva ganado.
  if (vista === 'invitaClientes')
    return lienzo('perfil', <InvitaClientes api={api} idioma={idioma} />);
  // C-LINEAS-TAXI: su línea de taxi o mototaxi, las solicitudes y su equipo.
  if (vista === 'miLinea' && LINEAS_CON_JEFE_ACTIVAS)
    return lienzo('perfil', <MiLinea api={api} idioma={idioma} />);
  // C-ESTOY-AQUI: los lugares que el equipo le pidió medir en la calle.
  if (vista === 'puntosPorMedir')
    return lienzo('cuenta', <PuntosPorMedir api={api} idioma={idioma} />);
  // C-PERFIL-CONDUCTOR: «Así te ven los pasajeros» y «Completar mi perfil».
  if (vista === 'asiTeVen')
    return lienzo('perfil', <AsiTeVen api={api} idioma={idioma} />, false, true);
  // C-CAMIONES-CLASIFICADOS: trae su propia cabecera (vuelve un nivel) y su propio desplazamiento.
  if (CON_CAMIONES && vista === 'camiones')
    return lienzo(
      'cuenta',
      <Camiones
        key={destinoCamiones.vez}
        destino={destinoCamiones.destino}
        alSalir={() => setVista(ultimaPestana === 'ganancias' ? 'billetera' : ultimaPestana)}
        alRecargar={verSaldoViajes}
      />,
      true,
    );
  // C-TURNOS-REPARTIDOR: reservar horas, como el «Schedule» de DoorDash.
  if (vista === 'turnos') return lienzo('inicio', <Turnos api={api} idioma={idioma} />);
  // C-CONDUCTOR-CONFIANZA y C-VIAJES-FIJOS: la agenda de sus clientes fijos y «No puedo».
  if (vista === 'clientesFijos')
    return lienzo('inicio', <ClientesFijos api={api} idioma={idioma} />);
  // C-SEGURIDAD-REPARTIDOR: emergencia, recorrido compartido e incidentes.
  if (vista === 'seguridad')
    return lienzo('inicio', <Seguridad api={api} idioma={idioma} pais={paisEmergencia} />);
  if (vista === 'ayuda')
    return lienzo(
      'inicio',
      <AyudaDriver
        enChat={ayudaEnChat}
        acompana={datosParaSoporte}
        altoBarra={altoBarra}
        alChat={setAyudaEnChat}
        alCasos={() => {
          setSeccionPerfil('soporte');
          setVista('datos');
        }}
      />,
      // El chat no desliza la pantalla: la casilla y «Enviar» quedan fijos abajo y desliza la conversación.
      ayudaEnChat && CHAT_FIJO,
    );
  // Divoox Flex: las rutas de paquetes de las empresas (una ruta = un solo trabajo activo).
  // C-FLEX-PANTALLA-COMPLETA (como Amazon Flex): dentro de la ruta no va la cabecera con el logo; la
  // pantalla entera es para el trabajo, en fondo oscuro, con la franja de Divoox Flex arriba.
  if (vista === 'miRuta')
    return (
      <ZonaAccionFija registro={accionFija}>
        <SafeAreaView
          style={[e.fondo, { backgroundColor: C.logistica }]}
          edges={['top', 'left', 'right']}
          testID="mi-ruta-completa"
        >
          <ScrollView
            keyboardDismissMode="interactive"
            automaticallyAdjustKeyboardInsets
            style={{ backgroundColor: FONDO_FLEX }}
            contentContainerStyle={{ paddingBottom: 16, flexGrow: 1 }}
            keyboardShouldPersistTaps="handled"
          >
            <MiRuta
              key={rutaDelAviso ?? 'lista'}
              api={api}
              idioma={idioma}
              abrirRutaId={rutaDelAviso ?? estado?.bloqueFlex?.rutaId ?? null}
              alSeguridad={() => setVista('seguridad')}
              alVolver={enBloque ? undefined : () => setVista('inicio')}
              alInicio={() => setVista('inicio')}
              bloque={estado?.bloqueFlex ?? null}
              bloqueados={<ServiciosBloqueados panel={servicios.panel} idioma={idioma} oscuro />}
              ponerPie={setPieFlex}
            />
            {/* C-BOTON-SOBRE-BARRA: «Parada actual» (y la acción de cada parada) fija sobre la barra. */}
            {pieFlex ? <AccionFija testID="parada-actual">{pieFlex}</AccionFija> : null}
            <EspacioAccionFija registro={accionFija} />
          </ScrollView>
          <AnclaAccionFija registro={accionFija} altoBarra={altoBarra} fondo={FONDO_FLEX} />
          <BarraInferior
            idioma={idioma}
            activa="cuenta"
            alTocar={irAPestana}
            sinLeer={campanaSinLeer}
            alMedir={setAltoBarra}
          />
          {/* C-OFERTA-EN-CUALQUIER-PANTALLA (en un bloque de Flex el servidor no ofrece nada más). */}
          {hojasVisibles}
        </SafeAreaView>
      </ZonaAccionFija>
    );
  // C-ASISTENTE-DRIVER: el asistente ocupa toda la pantalla (un paso por foto, como el borrador).
  if (vista === 'papeles' && papeles.v)
    return (
      <>
        <AsistentePapeles
          v={papeles.v}
          recargar={papeles.recargar}
          alSalir={() => {
            void papeles.recargar();
            void cargarFaltas();
            setVista(vueltaPapeles);
          }}
          alAyuda={() => {
            setAyudaEnChat(false);
            setVista('ayuda');
          }}
          alSubida={papeles.fotoSubida}
          alConsentir={() => papeles.marcar({ consentimiento: true })}
        />
        {hojasVisibles}
      </>
    );
  if (vista === 'alta')
    return lienzo(
      'perfil',
      <Alta
        api={api}
        idioma={idioma}
        abrir={(paso) => {
          if (paso === 'banco') {
            verBilletera();
            return;
          }
          setVista('datos');
          setSeccionPerfil(paso === 'datos' ? 'vehiculo' : 'documentos');
        }}
      />,
    );

  // C-QUE-TE-FALTA: completar o corregir la moto o el carro directo desde lo que le falta.
  if (vista === 'vehiculo')
    return lienzo(
      'perfil',
      <View style={{ padding: 16, gap: 8 }}>
        <Pressable
          onPress={() => setVista('inicio')}
          accessibilityRole="button"
          testID="vehiculo-volver"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 }}
        >
          <Text style={{ fontSize: 18 }}>‹</Text>
          <Text style={{ fontWeight: '700', fontSize: 16, flexShrink: 1 }}>
            {idioma === 'en' ? 'Home' : 'Inicio'}
          </Text>
        </Pressable>
        <AltaPasajeros servicio={tipoVehiculo} />
      </View>,
    );
  // C-VEHICULO-SIN-FOTOS: el paso de fotos del vehículo que ya está guardado.
  if (vista === 'fotosVehiculo' && fotosDe)
    return lienzo(
      'perfil',
      <View style={{ padding: 16 }} testID="driver-fotos-vehiculo">
        <AgregarVehiculo
          key={fotosDe.id}
          vehiculoInicial={fotosDe}
          alSalir={() => {
            setVista('inicio');
            void cargar();
          }}
        />
      </View>,
      false,
      true,
    );
  // C-ANUNCIO-FLOTA-PESADA (9 dic 2026): «Registrar mi camión» (el anuncio o el enlace
  // divoox.com/driver/camion) abre el registro del vehículo con «Carro» y el camión de mudanza ya
  // elegidos; la persona cambia a pick-up u otro camión si el suyo es otro.
  if (vista === 'agregarCarga')
    return lienzo(
      'inicio',
      <View style={{ padding: 16 }} testID="driver-agregar-carga">
        <AgregarVehiculo
          servicios={(servicios.panel?.servicios ?? [])
            .filter((x) => x.estado !== 'agregar')
            .map((x) => x.servicioId)}
          carroceriaInicial="camion_mudanza"
          alSalir={() => {
            setVista('inicio');
            void cargar();
          }}
        />
      </View>,
      false,
      true,
    );
  // C-SERVICIOS-CONECTADOS (pantalla 05): agregar un servicio sin repetir lo ya verificado.
  if (vista === 'agregar' && servicioAgregar)
    return lienzo(
      'inicio',
      <AgregarServicio
        key={servicioAgregar.servicioId}
        servicio={
          servicios.panel?.servicios.find((x) => x.servicioId === servicioAgregar.servicioId) ??
          servicioAgregar
        }
        aprobados={(servicios.panel?.servicios ?? [])
          .filter((x) => ['conectado', 'desconectado', 'en_pausa', 'haciendo'].includes(x.estado))
          .map((x) => nombreServicio(x, idioma))}
        alVolver={() => setVista('inicio')}
        alCambiar={() => void cargar()}
      />,
      false,
      true,
    );

  // ───────── Pedidos: el historial real de entregas ─────────
  if (vista === 'pedidos') {
    const entregas = (billetera?.movimientos ?? []).filter((m) => m.concepto === 'entrega');
    return lienzo(
      'pedidos',
      <View style={{ padding: 16, gap: 12 }}>
        {mensajes}
        <CalificarCliente api={api} idioma={idioma} />
        <Pressable
          onPress={() => setVista('miRuta')}
          accessibilityRole="button"
          style={[e.tarjeta, { borderWidth: 1, borderColor: '#2a2a2a' }]}
        >
          <Text style={{ fontWeight: '800', color: C.secundario }}>{t.vistaMiRuta}</Text>
          <Text style={{ color: '#666B73' }}>{t.miRutaAyuda}</Text>
        </Pressable>
        {entregas.length === 0 ? (
          <Text style={{ color: '#666B73' }}>{td.sinPedidos}</Text>
        ) : (
          entregas.map((m) => (
            <View
              key={m.id}
              style={[e.tarjeta, { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }]}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontWeight: '800', color: C.secundario }}>
                  #{(m.pedidoId ?? m.id).slice(0, 4).toUpperCase()}
                </Text>
                <Text style={{ color: '#666B73', fontSize: 12 }}>
                  {new Date(`${m.fecha.replace(' ', 'T')}Z`).toLocaleString(
                    idioma === 'en' ? 'en-US' : 'es-US',
                    { dateStyle: 'medium', timeStyle: 'short' },
                  )}
                </Text>
              </View>
              <Text style={{ fontWeight: '800', color: C.secundario, flexShrink: 0 }}>
                {formatearMonto(m.monto, 'USD', idioma)}
              </Text>
            </View>
          ))
        )}
      </View>,
    );
  }

  // ───────── Perfil: datos, vehículo, documentos, idioma, soporte, salir ─────────
  // Tramo 1: ¿le falta algo del registro? (lo que hace él, no lo que hacemos nosotros).
  // C-AYUDA-PARA-RECARGAR: la falta de saldo no es un papel pendiente (su ayuda va con el saldo).
  const registroIncompleto = leFaltaDelRegistro(faltas);
  // C-CUENTA-SIN-SALTO: hasta saber qué le falta, las filas de abajo guardan su lugar (no saltan).
  const filasCuenta = filasDeCuenta({
    registroIncompleto: faltas === null ? null : registroIncompleto,
    abrioMas: masPerfil,
    esperaVencida: esperaFaltasVencida,
  });
  // C-REDISENO-DRIVER: la pestaña «Cuenta» (cabecera de perfil y todo en filas).
  if (vista === 'cuenta') {
    const niveles = new Map(Object.entries(t.niveles));
    const nivelCuenta = estado?.reputacion
      ? (niveles.get(estado.reputacion.nivel) ?? null)
      : estado
        ? enIdioma({ es: estado.nivel.es, en: estado.nivel.en }, idioma)
        : null;
    return lienzo(
      'cuenta',
      <CuentaDriver
        idioma={idioma}
        cambiarIdioma={cambiarIdioma}
        nombre={usuario?.nombre ?? ''}
        nivel={nivelCuenta}
        puntaje={estado?.reputacion ? `${estado.reputacion.puntaje.toFixed(1)} ${t.deCien}` : null}
        papelesPendientes={
          (faltas ?? []).filter((f) => f.quien === 'conductor' && f.clave !== 'desconectado').length
        }
        alPapeles={() => abrirPapeles('datos')}
        puntosPorMedir={medicion.tareas > 0 ? medicion.faltan : null}
        gerente={Boolean(estado?.lideraEquipo)}
        invitaClientes={invitaClientesActivo}
        camiones={
          entradaCamiones ? (
            <FilaCamiones
              entrada={entradaCamiones}
              idioma={idioma}
              alAbrir={abrirCamiones}
              testID="camiones-entrada-cuenta"
            />
          ) : null
        }
        zonaYSoporte={
          <ZonaYSoporteDriver
            api={api}
            idioma={idioma}
            miGerente={miGerente}
            alVerEquipo={() => setVista('miEquipo')}
          />
        }
        timbre={
          timbre.estado?.puede || timbre.estado?.motivoNo === 'desconectado'
            ? { conectado: !!estado?.conectado, alTocar: timbre.abrir }
            : null
        }
        alIr={(v) => {
          if (v === 'ayuda') setAyudaEnChat(false);
          setVista(v);
        }}
      />,
      false,
      false,
    );
  }
  if (vista === 'datos') {
    const fila = (nombre: string, alTocar: () => void, abierto = false, detalle?: string) => (
      <Pressable
        onPress={alTocar}
        accessibilityRole="button"
        accessibilityLabel={nombre}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingVertical: 14,
          borderBottomWidth: 1,
          borderBottomColor: '#E6E7EA',
          gap: 8,
        }}
      >
        {/* C-FILA-PERFIL-CABE: el texto se parte en renglones; la flecha queda siempre adentro. */}
        <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
          <Text style={{ fontWeight: '700', color: C.secundario }}>{nombre}</Text>
          {detalle ? <Text style={{ color: '#666B73', fontSize: 12 }}>{detalle}</Text> : null}
        </View>
        <Text style={{ color: '#6B7078', fontSize: 18, flexShrink: 0 }}>{abierto ? '˅' : '›'}</Text>
      </Pressable>
    );
    return lienzo(
      'perfil',
      <View style={{ padding: 16, gap: 12 }}>
        {/* Tramo 1: mientras falte algo del registro, arriba SOLO lo que falta, con su botón. */}
        {registroIncompleto ? (
          <QueTeFalta
            api={api}
            idioma={idioma}
            faltas={faltas}
            alAccion={accionFalta}
            enEspera={enEspera}
          />
        ) : null}
        {mensajes}
        {/* C-ASISTENTE-DRIVER: «Tus papeles» también en el perfil (donde el país usa el asistente). */}
        <TusPapeles
          api={api}
          v={papeles.v}
          idioma={idioma}
          alAbrir={() => abrirPapeles('datos')}
          enEspera={enEspera}
        />
        {/* C-SERVICIOS-CONECTADOS (pantallas 06 y 07): el perfil en acordeón (Mi vehículo y
            Documentos); los tres puntos de la cabecera abren cerrar sesión y borrar la cuenta. */}
        <View onLayout={(ev) => (yPerfil.current = ev.nativeEvent.layout.y)}>
          <PerfilAcordeon
            abrirAgregar={pedirAgregar}
            alAbrirAgregar={alAbrirAgregar}
            servicios={servicios.panel?.servicios ?? []}
            alAbrirAsistente={papeles.v?.asistente ? () => abrirPapeles('datos') : undefined}
            alCambiarVehiculo={() => void recargarPanel()}
            menuCuenta={cuentaArriba ? <OpcionesCuenta /> : null}
            alMenu={() => setCuentaArriba((x) => !x)}
            inicial={
              seccionPerfil === 'vehiculo' || seccionPerfil === 'documentos' ? seccionPerfil : null
            }
          />
        </View>
        <View style={[e.tarjeta, { paddingVertical: 2 }]}>
          {/* Tramo 1: con el registro sin terminar, lo de después va plegado en «Más opciones». */}
          {filasCuenta === 'reservadas' ? (
            <View
              style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
              testID="cuenta-filas-reservadas"
            >
              <ActivityIndicator color="#101010" />
            </View>
          ) : null}
          {filasCuenta === 'plegadas'
            ? fila(idioma === 'en' ? 'More options' : 'Más opciones', () => setMasPerfil(true))
            : null}
          {filasCuenta === 'abiertas' ? (
            <>
              {/* C-PERFIL-CONDUCTOR: su perfil tal como lo ven los pasajeros. */}
              {fila(
                idioma === 'en' ? 'How riders see you' : 'Así te ven los pasajeros',
                () => setVista('asiTeVen'),
                false,
                idioma === 'en'
                  ? 'Your profile, languages and something about you'
                  : 'Tu perfil, los idiomas que hablas y un dato tuyo',
              )}
              {fila(
                td.misViajes,
                () => setSeccionPerfil((x) => (x === 'viajes' ? null : 'viajes')),
                seccionPerfil === 'viajes',
                td.misViajesDetalle,
              )}
              {seccionPerfil === 'viajes' ? (
                <MisViajesConductor pais={paisDelCodigoZona(estado?.zonaId)} />
              ) : null}
              {fila(
                idioma === 'en' ? 'Regular riders' : 'Clientes fijos',
                () => setVista('clientesFijos'),
                false,
                idioma === 'en'
                  ? 'Riders who picked you and your next regular rides'
                  : 'Quién te eligió de confianza y tus próximos viajes fijos',
              )}
              {fila(
                idioma === 'en' ? 'My team and invitations' : 'Mi equipo e invitaciones',
                () => setVista('miEquipo'),
                false,
                idioma === 'en'
                  ? 'Your Zone Manager, your code and your people'
                  : 'Tu Gerente de Zona, tu código y tu gente',
              )}
              {/* C-MODELO-GERENTE-ZONA: «Equipo de taxi o mototaxi» era del modelo viejo de líneas con jefe; queda
                  apagado. Se entra al equipo del Gerente de Zona con su código desde «Mi equipo e invitaciones». */}
              {LINEAS_CON_JEFE_ACTIVAS
                ? fila(
                    idioma === 'en' ? 'Taxi or mototaxi team' : 'Equipo de taxi o mototaxi',
                    () => setVista('miLinea'),
                    false,
                    idioma === 'en'
                      ? 'Ask to join your city’s taxi or mototaxi team'
                      : 'Pide entrar al equipo de taxi o mototaxi de tu ciudad',
                  )
                : null}
            </>
          ) : null}
          {fila(tg.calif.titulo, () => setVista('calificaciones'))}
          {fila(tg.alta.titulo, () => setVista('alta'))}
          {fila(
            td.idioma,
            () => cambiarIdioma(idioma === 'es' ? 'en' : 'es'),
            false,
            idioma === 'es' ? 'Español' : 'English',
          )}
          {llamados === null
            ? null
            : fila(
                idioma === 'en' ? 'High-demand alerts' : 'Avisos de mucha demanda',
                cambiarLlamados,
                false,
                // Corto: un detalle largo desbordaba la tarjeta del perfil a 375 px.
                llamados
                  ? idioma === 'en'
                    ? 'On'
                    : 'Encendidos'
                  : idioma === 'en'
                    ? 'Off'
                    : 'Apagados',
              )}
          {fila(
            td.soporte,
            () => setSeccionPerfil((x) => (x === 'soporte' ? null : 'soporte')),
            seccionPerfil === 'soporte',
          )}
          {seccionPerfil === 'soporte' ? (
            <View style={{ paddingVertical: 8, gap: 8 }}>
              {/* C-CAMILA-CHAT: el chat con soporte también desde aquí. */}
              <Boton
                texto={textosSoporte(idioma).hablar}
                alTocar={() => {
                  setAyudaEnChat(true);
                  setVista('ayuda');
                }}
                secundario
              />
              <ReportarProblema pedidoId={estado?.activo?.id} />
              <MisCasos
                elegirCapturas={capturasConCamara(
                  selectorDeCapturas(
                    ImagePicker.launchImageLibraryAsync,
                    ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
                  ),
                  CAMARA,
                  idioma,
                )}
              />
              <MenuCuenta />
            </View>
          ) : null}
        </View>
        <UnidadDistancia
          unidad={unidadDistancia.unidad}
          porPais={usaMillas(paisDelCodigoZona(estado?.zonaId), idioma) ? 'mi' : 'km'}
          cambiar={unidadDistancia.cambiar}
        />
        {/* C-MAPA-DIA-NOCHE: colores del mapa (automático, claro u oscuro). */}
        <AjusteMapa manejo />
        {/* C-NAVEGAR-CON-SU-APP: con qué app abre «Cómo llegar». */}
        <AjusteNavegacion />
        {/* C-VOZ-BIENVENIDA: la voz que saluda y despide al pasajero (encendida de fábrica). */}
        <AjusteVoz />
        {/* C-AVISO-IA-UNICO: dar o retirar el permiso de IA (las fotos; en iPhone, también el chat de ayuda). */}
        <AjusteIaChat />
        {/* C-MODERACION: a quién bloqueó y «Desbloquear». */}
        <PersonasBloqueadas />
        {/* C-CUENTA-EN-LA-APP: cerrar sesión y borrar la cuenta dentro de la app, a la vista (si
            ya se abrió arriba con los tres puntos, no se repite aquí). */}
        {cuentaArriba ? null : <OpcionesCuenta />}
        {/* C-VERSION-VISIBLE: versión y compilación instaladas, para soporte. */}
        <VersionInstalada />
      </View>,
      false,
      true,
    );
  }

  // ───────── Divoox Moto (M4): el viaje en curso ocupa el inicio, como Uber Driver ─────────
  if (viajeMostrado && vista === 'inicio') {
    // C-VIAJE-MAPA-COMPLETO: mientras va a recoger, espera o lleva, la pantalla es el mapa (sin el
    // desplazable del inicio); el cierre («Viaje terminado») sigue siendo una pantalla que se desplaza.
    const enMapa = viajeEnMapa(viajeMostrado, cierreViaje);
    return lienzo(
      'inicio',
      <View style={enMapa ? { flex: 1 } : undefined}>
        <ViajeActivo
          key={viajeMostrado.id}
          pais={paisDelCodigoZona(estado?.zonaId)}
          paisLlamada={paisEmergencia}
          abrirChat={chatDelAviso}
          api={{
            // C-ENVIOS: la foto del paquete al recogerlo.
            subirFoto: (foto, ruta) => api.subirFoto(foto, ruta),
            pedir: async (metodo, ruta, cuerpo, extra) => {
              // C-VIAJE-DESTINO: antes de «Llegué», «Empezar» y «Terminar», la posición de AHORA. El
              // servidor exige la recogida al llegar y al arrancar, y el destino (100 m) al terminar;
              // una lectura de hace unos segundos podía quedar fuera del radio sin culpa del conductor.
              if (
                metodo === 'POST' &&
                ruta.startsWith(`/datos/conductor/operaciones/${viajeMostrado.id}/`) &&
                (ruta.endsWith('/llegue') ||
                  ruta.endsWith('/iniciar') ||
                  ruta.endsWith('/terminar') ||
                  ruta.endsWith('/no-se-presento'))
              ) {
                const lectura = await ubicacionConLimite();
                const ubicacion = ubicacionPuntual(lectura, viajeMostrado.id);
                const p = ubicacion ? lectura : null;
                // C-VIAJE-SIN-SENAL: esta misma lectura (con su hora) es la que se guarda si no hay señal.
                if (viajeActivoRef.current?.id === viajeMostrado.id) {
                  lecturaDelPaso.current = p ? lecturaDe(p) : null;
                  if (ubicacion)
                    await api
                      .pedir('POST', '/datos/repartidor/ubicacion', ubicacion)
                      .catch(() => undefined);
                }
              }
              try {
                return await api.pedir(metodo, ruta, cuerpo, extra);
              } catch (x) {
                // C-UN-VIAJE-UN-CONDUCTOR: «llegué» o «inicié» de un viaje que ya no es suyo: la
                // pantalla roja y el inicio se vuelve a leer (el servidor dice por qué).
                if (esViajeNoEsTuyo(x)) {
                  setViajePerdido({ id: viajeMostrado.id, envio: false, motivo: 'otro' });
                  void cargar();
                }
                throw x;
              }
            },
          }}
          idioma={idioma}
          viaje={viajeMostrado}
          yo={aqui}
          curso={curso}
          alModoMapa={setViajeModoMapa}
          avisoBateria={avisoBateria}
          avisos={
            // C-SERVICIOS-CONECTADOS (pantalla 02): lleva un envío o un pasajero; lo demás en pausa.
            // El aviso de «llevando» solo cuando ya lo lleva (antes decía «llevando» yendo a recoger).
            servicios.panel?.lleva ? (
              <View style={{ gap: 10 }}>
                {viajeMostrado.estado === 'en_curso' ? (
                  <AvisoLlevando
                    tipo={servicios.panel.lleva.tipo}
                    servicioId={servicios.panel.lleva.servicioId}
                    idioma={idioma}
                  />
                ) : null}
                <FranjaPausa panel={servicios.panel} idioma={idioma} />
              </View>
            ) : null
          }
          alCambiar={() => void cargar()}
          cierre={cierreViaje}
          alCierre={setCierreViaje}
          sinSenal={{
            pendientes: sinSenal.fila.filter((p) => p.operacionId === viajeMostrado.id).length,
            tomarLectura: async () => lecturaDelPaso.current,
            alGuardar: sinSenal.alGuardar,
          }}
        />
        {/* C-CIERRE-VIAJE-QUEDA: sobre «Viaje terminado», la oferta nueva con su sonido (como Uber):
            la pinta el lienzo (hojasVisibles). */}
      </View>,
      enMapa,
      false,
      enMapa && viajeModoMapa,
    );
  }

  // ───────── Inicio: pedido activo (cabecera roja con distancia, mapa, progreso) o mapa con ofertas ─────────
  if (activo) {
    const casaActivo =
      activo.lat != null && activo.lng != null ? { lat: activo.lat, lng: activo.lng } : null;
    // C-AGUA-RECARGA: en la parada 1 (y al devolver los vacíos) el destino es la casa del cliente;
    // hasta tener los botellones llenos no hay «Llegué al restaurante» ni pago en el local.
    const rc = activo.recarga ?? null;
    const recargaAntes = rc ? etapaAntesDeLlenos(rc.etapa) : false;
    const haciaCliente =
      activo.estado === 'en_camino' || rc?.etapa === 'ir_cliente' || rc?.etapa === 'sin_recarga';
    const restActivo =
      activo.restaurante.lat != null && activo.restaurante.lng != null
        ? { lat: activo.restaurante.lat, lng: activo.restaurante.lng }
        : null;
    return lienzo(
      'inicio',
      <View>
        <View style={{ backgroundColor: C.secundario, paddingHorizontal: 16, paddingVertical: 14 }}>
          <Text style={{ color: '#fff', fontSize: 30, fontWeight: '800' }}>
            {distanciaTexto || (haciaCliente ? td.entregaEn : td.recogeEn)}
          </Text>
          <Text style={{ color: '#fff', fontWeight: '700' }} numberOfLines={1}>
            {haciaCliente ? activo.direccion : activo.restaurante.direccion}
          </Text>
        </View>
        {/* C-SERVICIOS-CONECTADOS (pantalla 02): sobre el mapa, «Estás llevando una comida». */}
        <View>
          <Mapa
            yo={aqui}
            restaurante={restActivo}
            casa={haciaCliente ? casaActivo : null}
            direccionDestino={haciaCliente ? activo.direccion : activo.restaurante.direccion}
            alto={220}
            etiquetas={etiquetasMapa}
          />
          <AvisoLlevando tipo="comida" servicioId="comida" idioma={idioma} flotante />
        </View>
        <View
          style={{
            backgroundColor: '#fff',
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            marginTop: -18,
          }}
        >
          <View
            ref={filaPedido}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}
          >
            {/* C-FOTO-PUERTA: en camino y con fotos, la miniatura de la puerta reemplaza la comida. */}
            <MiniaturaPuerta
              tarjeta={filaPedido}
              pedidoId={activo.id}
              estado={activo.estado}
              notas={activo.notas || ''}
              idioma={idioma}
              respaldo={
                conMenu(activo.restaurante.tipo) ? (
                  <Image
                    source={IMG.comida}
                    style={{ width: 54, height: 54, borderRadius: 12, backgroundColor: '#F6F6F6' }}
                    resizeMode="contain"
                    accessibilityIgnoresInvertColors
                  />
                ) : (
                  // C-AGUA-RECARGA: una tienda no lleva el dibujo de la comida.
                  <View
                    style={{
                      width: 54,
                      height: 54,
                      borderRadius: 12,
                      backgroundColor: '#F6F6F6',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icono
                      nombre={
                        activo.restaurante.tipo === 'agua' ? 'water-outline' : 'basket-outline'
                      }
                      tamano={28}
                      color={C.secundario}
                    />
                  </View>
                )
              }
            />
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#666B73', fontSize: 12 }}>
                {activo.estado === 'en_camino' ? td.entregaEn : td.recogeEn}
              </Text>
              <Text
                style={{ fontWeight: '800', fontSize: 17, color: C.secundario }}
                numberOfLines={1}
              >
                {activo.estado === 'en_camino' ? activo.direccion : activo.restaurante.nombre}
              </Text>
              {/* C-FOTO-PUERTA: las notas de entrega ya no se cortan a una línea (hasta tres). */}
              <Text
                style={{ color: '#666B73', fontSize: 12 }}
                numberOfLines={activo.estado === 'en_camino' ? 3 : 1}
              >
                {activo.estado === 'en_camino' ? activo.notas || '' : activo.restaurante.direccion}
              </Text>
            </View>
          </View>
          {servicios.panel ? (
            <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
              <FranjaPausa panel={servicios.panel} idioma={idioma} />
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', justifyContent: 'space-around', paddingBottom: 8 }}>
            <BotonRedondo
              glifo="mapa"
              nombre={td.abrirMapas}
              alTocar={() =>
                activo.estado === 'en_camino'
                  ? abrirMapa(activo.lat, activo.lng, activo.direccion)
                  : abrirMapa(
                      activo.restaurante.lat,
                      activo.restaurante.lng,
                      activo.restaurante.direccion,
                    )
              }
            />
            <BotonRedondo
              glifo="llamar"
              nombre={td.llamar}
              alTocar={() =>
                activo.estado === 'en_camino' || activo.estado === 'listo'
                  ? void api
                      .pedir('POST', `/datos/pedidos/${activo.id}/llamar`, {})
                      .then(() => setAviso(t.llamandoCliente))
                      .catch((x: unknown) =>
                        setError(x instanceof ErrorApi ? x.message : String(x)),
                      )
                  : activo.restaurante.telefono
                    ? void Linking.openURL(`tel:${activo.restaurante.telefono}`)
                    : undefined
              }
            />
            <BotonRedondo
              glifo="mensaje"
              nombre={td.mensaje}
              alTocar={() => setMostrarChat((x) => !x)}
            />
          </View>
          <Progreso idioma={idioma} paso={pasoActivo} tipoComercio={activo.restaurante.tipo} />
        </View>
        <View style={{ padding: 16 }}>
          {/* C-CODIGO-A-LA-VISTA: al entregar con PIN, el aviso y la casilla arriba de todo. */}
          {activo.estado === 'en_camino' && activo.pinRequerido ? (
            <View style={{ marginBottom: 12 }}>
              <CodigoALaVistaDriver
                titulo={t.pinAviso}
                ayuda={t.pinPedir}
                error={error || null}
                testID="codigo-comida-a-la-vista"
              >
                <TextInput
                  placeholderTextColor={COLOR_TEXTO_DE_FONDO}
                  testID="pedido-pin-entrega"
                  value={pinEntrega}
                  onChangeText={(x) => setPinEntrega(x.replace(/\D/g, '').slice(0, 4))}
                  accessibilityLabel={t.pinPedir}
                  keyboardType="number-pad"
                  maxLength={4}
                  style={[
                    e.input,
                    {
                      minHeight: 56,
                      fontSize: 24,
                      letterSpacing: 14,
                      textAlign: 'center',
                      fontFamily: 'Poppins_600SemiBold',
                    },
                  ]}
                />
              </CodigoALaVistaDriver>
            </View>
          ) : null}
          {mensajes}
          <>
            <View style={e.tarjeta}>
              <Text style={{ fontWeight: '800', fontSize: 18 }}>
                {t.pedido} #{activo.id.slice(0, 4).toUpperCase()} ·{' '}
                {formatearMonto(activo.pagoRepartidor, activo.moneda, idioma)}
              </Text>
              {activo.lineas.map((l) => (
                <Text key={l.platoId}>
                  {l.cantidad} × {textoLinea(l, idioma)}
                </Text>
              ))}
              {rc ? (
                <PanelRecarga
                  api={api}
                  idioma={idioma}
                  pedidoId={activo.id}
                  estadoPedido={activo.estado}
                  recarga={rc}
                  comercio={activo.restaurante.nombre}
                  ubicar={async () => {
                    const p = await ubicacionConLimite();
                    return p ? { lat: p.coords.latitude, lng: p.coords.longitude } : null;
                  }}
                  tomarFoto={(ruta) => tomarFoto(ruta)}
                  comoLlegarCliente={() => abrirMapa(activo.lat, activo.lng, activo.direccion)}
                  comoLlegarComercio={() =>
                    abrirMapa(
                      activo.restaurante.lat,
                      activo.restaurante.lng,
                      activo.restaurante.direccion,
                    )
                  }
                  alCambio={() => void cargar()}
                  alError={setError}
                  subiendo={subiendo}
                />
              ) : null}
              {activo.estado !== 'en_camino' && !activo.llegoRestaurante && !recargaAntes
                ? // C-PASOS-DESLIZANDO: llegar al restaurante se desliza (como DoorDash Dasher).
                  fija(
                    'llegue',
                    <Deslizador
                      variante="accion"
                      tono="exito"
                      testID="pedido-llegue"
                      texto={tg.pedido.deslizarLlegue}
                      accionLector={tg.pedido.llegue}
                      confirmar={tg.pedido.confirmarLlegue}
                      alConfirmar={() => llegue(activo.id)}
                    />,
                  )
                : null}
              {activo.estado === 'aceptado' && activo.llegoRestaurante && !rc ? (
                <Boton
                  texto={tg.pedido.noListo}
                  alTocar={() =>
                    void api
                      .pedir('POST', `/datos/repartidor/pedidos/${activo.id}/no-esta-listo`, {})
                      .then(() => setAviso(tg.pedido.noListoOk))
                      .catch((x: unknown) =>
                        setError(x instanceof ErrorApi ? x.message : String(x)),
                      )
                  }
                  secundario
                />
              ) : null}
              {ayudaAbierta ? (
                <AyudaPedido
                  api={api}
                  idioma={idioma}
                  pedidoId={activo.id}
                  pais={paisEmergencia}
                  alCerrar={() => setAyudaAbierta(false)}
                />
              ) : (
                <Boton texto={tg.pedido.ayuda} alTocar={() => setAyudaAbierta(true)} secundario />
              )}
              {/* C-AGUA-RECARGA: con los vacíos (o al devolverlos) manda el panel de la recarga: ni la
                  recogida en el local ni la entrega de siempre se muestran todavía. */}
              {rc &&
              ['ir_cliente', 'vacios_recogidos', 'sin_recarga'].includes(
                rc.etapa,
              ) ? null : activo.estado !== 'en_camino' ? (
                <>
                  <Text style={{ marginTop: 10, fontWeight: '700' }}>
                    {t.recoger}: {activo.restaurante.nombre}
                  </Text>
                  <Text>{activo.restaurante.direccion}</Text>
                  <Boton
                    texto={t.comoLlegar}
                    alTocar={() =>
                      abrirMapa(
                        activo.restaurante.lat,
                        activo.restaurante.lng,
                        activo.restaurante.direccion,
                      )
                    }
                    secundario
                  />
                  {activo.restaurante.telefono ? (
                    <Boton
                      texto={t.llamar}
                      alTocar={() => void Linking.openURL(`tel:${activo.restaurante.telefono}`)}
                      secundario
                    />
                  ) : null}
                  {/* C-AGUA-RECARGA: mientras busca los vacíos no espera el pago: va a la casa. */}
                  {activo.pagoComida &&
                  !recargaAntes &&
                  (activo.estado === 'aceptado' || activo.estado === 'listo') ? (
                    <SalidaPagoComida pago={activo.pagoComida} idioma={idioma} />
                  ) : null}
                  {!activo.pagoComida &&
                  activo.metodoPago &&
                  activo.metodoPago !== 'tarjeta' &&
                  (activo.estado === 'aceptado' || activo.estado === 'listo') ? (
                    <PagoEnLocal
                      api={api}
                      idioma={idioma}
                      pedidoId={activo.id}
                      alRegistrar={() => void cargar()}
                      fotoTicket={async () => {
                        await tomarFoto(`/datos/repartidor/pedidos/${activo.id}/foto-ticket`);
                      }}
                    />
                  ) : null}
                  {activo.estado === 'listo' && activo.fotoRecogida ? (
                    <>
                      {bloqueCodigo}
                      <Text
                        style={{ marginTop: 10, color: C.exito, fontWeight: '700' }}
                        accessibilityRole="alert"
                      >
                        {activo.verificado ? t.verificadoOk : t.esperaConfirmacion}
                      </Text>
                      <Boton
                        texto={subiendo ? t.subiendo : t.repetirFoto}
                        alTocar={() =>
                          void tomarFoto(`/datos/repartidor/pedidos/${activo.id}/foto-recogida`)
                        }
                        cargando={subiendo}
                        secundario
                      />
                    </>
                  ) : activo.estado === 'listo' ? (
                    <>
                      {bloqueCodigo}
                      {fija(
                        'fotoRecogida',
                        <Boton
                          texto={subiendo ? t.subiendo : t.fotoRecogida}
                          alTocar={() =>
                            void tomarFoto(`/datos/repartidor/pedidos/${activo.id}/foto-recogida`)
                          }
                          cargando={subiendo}
                          exito={!!activo.verificado}
                          secundario={!activo.verificado}
                        />,
                      )}
                      <Text style={{ color: '#666B73', fontSize: 13 }}>{t.fotoRecogidaAyuda}</Text>
                    </>
                  ) : (
                    <Text style={{ marginTop: 8, color: '#666B73' }}>
                      {t.esperando}
                      {activo.minutosParaListo
                        ? ` ${t.listoEn} ${activo.minutosParaListo} min.`
                        : ''}
                    </Text>
                  )}
                  {/* Soltar antes de recoger: vuelve a la fila de ofertas, sin castigo. */}
                  <View
                    style={{
                      marginTop: 14,
                      borderTopWidth: 1,
                      borderTopColor: '#E6E7EA',
                      paddingTop: 8,
                    }}
                  >
                    <Text style={{ fontWeight: '700' }}>{t.noPuedo}</Text>
                    <Text style={{ color: '#666B73', fontSize: 13 }}>{t.motivo}</Text>
                    <TextInput
                      placeholderTextColor={COLOR_TEXTO_DE_FONDO}
                      value={motivo}
                      onChangeText={setMotivo}
                      placeholder={t.motivo}
                      accessibilityLabel={t.motivo}
                      style={[e.input, { marginTop: 6 }]}
                    />
                    {motivo.trim() ? (
                      <Boton
                        texto={t.soltar}
                        alTocar={() =>
                          void accion(`/datos/repartidor/pedidos/${activo.id}/soltar`, {
                            motivo: motivo.trim(),
                          }).then(() => setMotivo(''))
                        }
                        secundario
                      />
                    ) : null}
                  </View>
                </>
              ) : (
                <>
                  <Text style={{ marginTop: 10, fontWeight: '700' }}>{t.entregar}:</Text>
                  <Text>{activo.direccion}</Text>
                  {activo.notas ? (
                    <Text style={{ color: '#666B73' }}>
                      {t.notas}: {activo.notas}
                    </Text>
                  ) : null}
                  <Text style={{ fontWeight: '700', marginTop: 4 }}>
                    {t.pidio[activo.entrega ?? 'puerta']}
                  </Text>
                  {(() => {
                    const casa =
                      activo.lat != null && activo.lng != null
                        ? { lat: activo.lat, lng: activo.lng }
                        : null;
                    // Al llegar a la puerta se quita «Cómo llegar» y aparece la foto de la entrega.
                    // Lo decide el servidor (dos lecturas precisas del GPS) o soporte con la excepción.
                    const enPuerta =
                      Boolean(activo.llegoCliente) || activo.excepcionUbicacion === 'autorizada';
                    if (!enPuerta) {
                      const m = aqui && casa ? metrosEntre(aqui, casa) : null;
                      const cerca = llego(aqui, casa);
                      const falta =
                        m == null
                          ? ''
                          : usaMillas(activo?.pais, idioma)
                            ? `${(m / 1609.34).toFixed(1)} mi`
                            : m < 1000
                              ? `${m} m`
                              : `${(m / 1000).toFixed(1)} km`;
                      return (
                        <>
                          {fija(
                            'comoLlegar',
                            <Boton
                              texto={t.comoLlegar}
                              alTocar={() => abrirMapa(activo.lat, activo.lng, activo.direccion)}
                              exito
                            />,
                          )}
                          {cerca ? (
                            <Text style={{ color: '#0D7A3A', fontWeight: '700', fontSize: 13 }}>
                              {gpsSimulado ? t.gpsSimulado : t.confirmandoGps}
                              {!gpsSimulado && precision != null && precision > PRECISION_MAXIMA_M
                                ? ` ${t.gpsImpreciso} (±${Math.round(precision)} m).`
                                : ''}
                            </Text>
                          ) : (
                            <Text style={{ color: '#666B73', fontSize: 13 }}>
                              {falta ? `${t.teFaltan} ${falta}. ` : ''}
                              {t.alLlegar}
                            </Text>
                          )}
                          {activo.excepcionUbicacion === 'pedida' ? (
                            <Text style={{ color: '#8A5300', fontWeight: '700', marginTop: 8 }}>
                              {t.esperandoSoporte}
                            </Text>
                          ) : (
                            <View style={{ marginTop: 10 }}>
                              <Text style={{ fontWeight: '700' }}>{t.sinGps}</Text>
                              <Text style={{ color: '#666B73', fontSize: 13 }}>
                                {t.sinGpsAyuda}
                              </Text>
                              <TextInput
                                placeholderTextColor={COLOR_TEXTO_DE_FONDO}
                                value={motivoGps}
                                onChangeText={setMotivoGps}
                                placeholder={t.sinGpsAyuda}
                                accessibilityLabel={t.sinGpsAyuda}
                                style={[e.input, { marginTop: 6 }]}
                              />
                              {motivoGps.trim().length >= 5 ? (
                                <Boton
                                  texto={t.pedirExcepcion}
                                  alTocar={() =>
                                    void accion(
                                      `/datos/repartidor/pedidos/${activo.id}/no-puedo-confirmar`,
                                      { motivo: motivoGps.trim() },
                                    ).then(() => setMotivoGps(''))
                                  }
                                  secundario
                                />
                              ) : null}
                            </View>
                          )}
                        </>
                      );
                    }
                    // En la puerta. En mano: el cliente lo recibe (sin foto). En la puerta: foto.
                    const enMano = activo.entrega === 'mano';
                    // C-PAGO-DIVIDIDO: una parte por Pago Móvil y el resto en efectivo. Primero se
                    // confirma el Pago Móvil y después se escribe lo recibido en efectivo.
                    const divide = Boolean(
                      activo.partesCobro?.pagoMovil && activo.partesCobro.efectivo,
                    );
                    const pagoMovilActivo =
                      activo.metodoPago === 'transferencia_repartidor' &&
                      Boolean(activo.pais) &&
                      activo.pais !== 'US' &&
                      !(divide && activo.pagoMovilEstado);
                    const avisoMs = activo.noApareceEn
                      ? Date.parse(`${activo.noApareceEn.replace(' ', 'T')}Z`)
                      : null;
                    const faltanSeg =
                      avisoMs == null
                        ? null
                        : Math.max(
                            0,
                            Math.ceil(
                              (avisoMs + (activo.esperaAusenteMin ?? 5) * 60_000 - tic) / 1000,
                            ),
                          );
                    return (
                      <>
                        {activo.excepcionUbicacion === 'autorizada' && !activo.llegoCliente ? (
                          <Text style={{ color: '#0D7A3A', fontWeight: '700', fontSize: 13 }}>
                            {t.autorizado}
                          </Text>
                        ) : null}
                        {activo.metodoPago && activo.metodoPago !== 'tarjeta' ? (
                          <View
                            style={{
                              borderWidth: 1,
                              borderColor: '#2a2a2a',
                              borderRadius: 12,
                              padding: 12,
                              gap: 8,
                              backgroundColor: '#fff',
                            }}
                            testID="cobro-directo"
                          >
                            <Text style={{ fontWeight: '800', color: C.secundario }}>
                              {tg.pedido.cobrar}
                            </Text>
                            {activo.cobroEstado && activo.cobroEstado !== 'pendiente' ? (
                              <Text style={{ color: '#0D7A3A', fontWeight: '700' }}>
                                {tg.pedido.cobroOk}
                              </Text>
                            ) : (
                              <>
                                {/* C-PRECIO-PROTAGONISTA y C-BS-EN-MANO: lo que cobra en mano,
                                    grande, en negrita y en verde, con los bolívares (donde aplica)
                                    con la tasa fijada con el pedido. */}
                                {divide &&
                                activo.partesCobro?.pagoMovil &&
                                activo.partesCobro.efectivo ? (
                                  <View testID="cobro-partes" style={{ gap: 8 }}>
                                    <MontoEnMano
                                      testID="cobro-parte-pago-movil"
                                      monto={activo.partesCobro.pagoMovil}
                                      idioma={idioma === 'en' ? 'en' : 'es'}
                                      quien="conductor"
                                      etiqueta={
                                        activo.pagoMovilEstado === 'recibido'
                                          ? tg.pedido.parteMovilOk
                                          : activo.pagoMovilEstado === 'no_recibido'
                                            ? tg.pedido.parteMovilNo
                                            : tg.pedido.partePagoMovil
                                      }
                                      color={C.exito}
                                      tamano="grande"
                                    />
                                    <MontoEnMano
                                      testID="cobro-parte-efectivo"
                                      monto={activo.partesCobro.efectivo}
                                      idioma={idioma === 'en' ? 'en' : 'es'}
                                      quien="conductor"
                                      etiqueta={tg.pedido.parteEfectivo}
                                      color={C.exito}
                                      tamano="grande"
                                    />
                                  </View>
                                ) : (
                                  <MontoEnMano
                                    testID="cobro-directo-bs"
                                    monto={
                                      activo.enManoCobro ?? {
                                        monto: (activo.total ?? 0) - activo.propina,
                                        moneda: activo.moneda ?? 'USD',
                                        local: activo.referenciaCobro ?? null,
                                        sinTasa: false,
                                      }
                                    }
                                    idioma={idioma === 'en' ? 'en' : 'es'}
                                    quien="conductor"
                                    etiqueta={
                                      activo.metodoPago === 'efectivo'
                                        ? tg.pedido.cobrarEfectivo
                                        : tg.pedido.cobrarTransfer
                                    }
                                    color={C.exito}
                                    tamano="grande"
                                  />
                                )}
                                {(activo.saldoDivoox ?? 0) > 0 ? (
                                  <Text
                                    testID="cobro-saldo-divoox"
                                    style={{ color: C.exito, fontWeight: '700' }}
                                  >
                                    {tg.pedido.saldoTePaga.replace(
                                      '{monto}',
                                      formatearMonto(
                                        activo.saldoDivoox ?? 0,
                                        activo.moneda,
                                        idioma,
                                      ),
                                    )}
                                  </Text>
                                ) : null}
                                {(activo.regaloDivoox ?? 0) > 0 ? (
                                  <Text
                                    testID="cobro-divoox-paga"
                                    style={{ color: C.exito, fontWeight: '700' }}
                                  >
                                    {tg.pedido.divooxTePaga.replace(
                                      '{monto}',
                                      formatearMonto(
                                        activo.regaloDivoox ?? 0,
                                        activo.moneda,
                                        idioma,
                                      ),
                                    )}
                                  </Text>
                                ) : null}
                                <Text style={{ color: '#666B73', fontSize: 12 }}>
                                  {tg.pedido.propinaAparte}
                                </Text>
                                {/* C-PAGO-MOVIL-UNA-CORRECCION: con pago móvil solo va su
                                    confirmación (sí o no); «Cobré» y el monto son del efectivo. */}
                                {!pagoMovilActivo ? (
                                  <>
                                    <TextInput
                                      placeholderTextColor={COLOR_TEXTO_DE_FONDO}
                                      value={montoCobro}
                                      onChangeText={setMontoCobro}
                                      placeholder={tg.pedido.recibi}
                                      accessibilityLabel={tg.pedido.recibi}
                                      keyboardType="decimal-pad"
                                      style={e.input}
                                    />
                                    <Boton
                                      texto={tg.pedido.cobre}
                                      alTocar={() => void cobre(activo.id)}
                                      exito
                                    />
                                  </>
                                ) : null}
                                {pagoMovilActivo ? (
                                  <>
                                    <Boton
                                      texto={tg.pedido.pagoMovilSi}
                                      alTocar={() =>
                                        void accion(
                                          `/datos/repartidor/pedidos/${activo.id}/pago-movil`,
                                          { recibido: true },
                                        ).then(
                                          (ok) =>
                                            ok &&
                                            setAviso(
                                              divide ? tg.pedido.parteMovilOk : tg.pedido.cobroOk,
                                            ),
                                        )
                                      }
                                      exito
                                    />
                                    <Boton
                                      texto={tg.pedido.pagoMovilNo}
                                      alTocar={() =>
                                        void accion(
                                          `/datos/repartidor/pedidos/${activo.id}/pago-movil`,
                                          { recibido: false },
                                        ).then((ok) => ok && setAviso(tg.pedido.pagoMovilNoOk))
                                      }
                                      secundario
                                    />
                                  </>
                                ) : null}
                                {activo.metodoPago === 'transferencia_repartidor' &&
                                !pagoMovilActivo &&
                                !divide ? (
                                  <Boton
                                    texto={tg.pedido.transferPendiente}
                                    alTocar={() =>
                                      void accion(
                                        `/datos/repartidor/pedidos/${activo.id}/transferencia-pendiente`,
                                        { nota: '' },
                                      ).then(() => setAviso(tg.pedido.transferPendienteOk))
                                    }
                                    secundario
                                  />
                                ) : null}
                                <Boton
                                  texto={tg.pedido.noPago}
                                  alTocar={() => void noPago(activo.id)}
                                  secundario
                                />
                              </>
                            )}
                          </View>
                        ) : null}
                        {/* C-PIN-SIN-FOTO: con PIN, la foto no salta el PIN; se entrega en mano. */}
                        {!activo.pinRequerido && !activo.requiereEdad ? (
                          cierrePuerta(activo, !enMano, accionPedido === 'puerta')
                        ) : activo.pinRequerido ? (
                          <Text
                            style={{ color: '#666B73', fontSize: 12 }}
                            testID="con-pin-sin-foto"
                          >
                            {t.conPinSinFoto}
                          </Text>
                        ) : null}
                        {activo.requiereEdad ? (
                          <Pressable
                            onPress={() => setMayorEdad((v) => !v)}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: mayorEdad }}
                            accessibilityLabel={t.mayorEdad}
                            style={{
                              flexDirection: 'row',
                              gap: 8,
                              alignItems: 'center',
                              marginTop: 8,
                            }}
                          >
                            <Switch
                              value={mayorEdad}
                              onValueChange={setMayorEdad}
                              accessibilityLabel={t.mayorEdad}
                            />
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontWeight: '700' }}>{t.mayorEdad}</Text>
                              <Text style={{ color: '#666B73', fontSize: 12 }}>
                                {t.mayorEdadAyuda}
                              </Text>
                            </View>
                          </Pressable>
                        ) : null}
                        {activo.requiereEdad && mayorEdad ? (
                          <View style={{ gap: 6, marginTop: 6 }} testID="documento-edad">
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              {(['licencia', 'pasaporte', 'otro'] as const).map((d) => (
                                <Pressable
                                  key={d}
                                  onPress={() => setDocumento(d)}
                                  accessibilityRole="radio"
                                  accessibilityState={{ checked: documento === d }}
                                  style={{
                                    paddingHorizontal: 12,
                                    paddingVertical: 8,
                                    borderRadius: 999,
                                    borderWidth: 1,
                                    borderColor: documento === d ? C.secundario : '#D6D8DC',
                                    backgroundColor: documento === d ? C.secundario : '#fff',
                                    flexShrink: 1,
                                  }}
                                >
                                  <Text
                                    style={{
                                      color: documento === d ? '#fff' : C.secundario,
                                      fontWeight: '700',
                                    }}
                                  >
                                    {new Map(Object.entries(tg.edad.documentos)).get(d)}
                                  </Text>
                                </Pressable>
                              ))}
                            </View>
                            <TextInput
                              placeholderTextColor={COLOR_TEXTO_DE_FONDO}
                              value={ultimos4}
                              onChangeText={(x) => setUltimos4(x.replace(/\D/g, '').slice(0, 4))}
                              placeholder={tg.edad.ultimos4}
                              accessibilityLabel={tg.edad.ultimos4}
                              keyboardType="number-pad"
                              style={e.input}
                            />
                            <TextInput
                              {...tecladoDe('nombre')}
                              placeholderTextColor={COLOR_TEXTO_DE_FONDO}
                              value={nombreRecibe}
                              autoCorrect={false}
                              onChangeText={(x) => setNombreRecibe(x.slice(0, 80))}
                              placeholder={tg.edad.nombre}
                              accessibilityLabel={tg.edad.nombre}
                              style={e.input}
                            />
                            <Text style={{ color: '#666B73', fontSize: 12 }}>{tg.edad.ayuda}</Text>
                          </View>
                        ) : null}
                        {/* C-PASOS-DESLIZANDO: entregar en mano cierra el pedido: se desliza. */}
                        {fija(
                          'enMano',
                          <Deslizador
                            variante="accion"
                            tono="exito"
                            testID="entregar-en-mano"
                            texto={t.deslizarEnMano}
                            accionLector={t.enMano}
                            ocupado={subiendo}
                            confirmar={t.confirmarEnMano}
                            alConfirmar={() => entregarEnMano()}
                          />,
                        )}
                        {faltanSeg == null ? (
                          <Boton
                            texto={t.noAparece}
                            alTocar={() =>
                              void accion(`/datos/repartidor/pedidos/${activo.id}/no-aparece`)
                            }
                            secundario
                          />
                        ) : faltanSeg > 0 ? (
                          <Text style={{ color: '#8A5300', fontWeight: '700', marginTop: 6 }}>
                            {t.esperando5} {Math.floor(faltanSeg / 60)}:
                            {String(faltanSeg % 60).padStart(2, '0')}
                          </Text>
                        ) : activo.metodoPago && activo.metodoPago !== 'tarjeta' ? (
                          // C-COBRO-DIRECTO: se cobra en mano; no hay «lugar seguro».
                          <Text
                            style={{ color: '#666B73', marginTop: 6 }}
                            testID="sin-lugar-seguro"
                          >
                            {tg.pedido.sinLugarSeguro}
                          </Text>
                        ) : activo.pinRequerido || activo.requiereEdad ? (
                          // C-CLIENTE-AUSENTE: con PIN (o con edad) no hay «lugar seguro»: pasada la
                          // espera se cierra como «cliente no apareció» con foto del lugar.
                          <View style={{ gap: 6, marginTop: 6 }} testID="cliente-ausente">
                            <Text style={{ color: '#666B73', fontSize: 12 }}>
                              {t.clienteAusenteAyuda}
                            </Text>
                            <Boton
                              texto={subiendo ? t.subiendo : t.clienteAusente}
                              alTocar={() =>
                                void tomarFoto(
                                  `/datos/repartidor/pedidos/${activo.id}/entregado?modo=ausente`,
                                )
                              }
                              cargando={subiendo}
                              secundario
                            />
                          </View>
                        ) : (
                          <>
                            <TextInput
                              placeholderTextColor={COLOR_TEXTO_DE_FONDO}
                              value={nota}
                              onChangeText={setNota}
                              placeholder={t.dondeLoDejas}
                              accessibilityLabel={t.dondeLoDejas}
                              style={[e.input, { marginTop: 6 }]}
                            />
                            {nota.trim() ? (
                              <Boton
                                texto={subiendo ? t.subiendo : t.dejarSeguro}
                                alTocar={() =>
                                  void tomarFoto(
                                    `/datos/repartidor/pedidos/${activo.id}/entregado?modo=seguro&nota=${encodeURIComponent(nota.trim())}`,
                                  )
                                }
                                cargando={subiendo}
                                exito
                              />
                            ) : null}
                          </>
                        )}
                      </>
                    );
                  })()}
                </>
              )}
              {activo.estado === 'en_camino' || activo.estado === 'listo' ? (
                <Boton
                  texto={t.llamarCliente}
                  alTocar={() =>
                    void api
                      .pedir('POST', `/datos/pedidos/${activo.id}/llamar`, {})
                      .then(() => setAviso(t.llamandoCliente))
                      .catch((x: unknown) =>
                        setError(x instanceof ErrorApi ? x.message : String(x)),
                      )
                  }
                  secundario
                />
              ) : null}
              {mostrarChat ? <ChatPedido pedidoId={activo.id} elegirFoto={fotoParaChat} /> : null}
            </View>
            {(estado?.agrupados ?? []).map((g) => {
              const casaG = g.lat != null && g.lng != null ? { lat: g.lat, lng: g.lng } : null;
              const enPuertaG = Boolean(g.llegoCliente) || g.excepcionUbicacion === 'autorizada';
              return (
                <View key={g.id} style={[e.tarjeta, { borderWidth: 1, borderColor: '#2A2A2A' }]}>
                  <Text style={{ fontWeight: '800', color: C.primario }}>{t.agrupado}</Text>
                  <Text style={{ color: '#666B73', fontSize: 12 }}>{t.agrupadoAyuda}</Text>
                  <Text style={{ fontWeight: '800', fontSize: 16, marginTop: 4 }}>
                    {t.pedido} #{g.id.slice(0, 4).toUpperCase()} ·{' '}
                    {formatearMonto(g.pagoRepartidor, g.moneda, idioma)}
                  </Text>
                  {g.lineas.map((l) => (
                    <Text key={l.platoId}>
                      {l.cantidad} × {textoLinea(l, idioma)}
                    </Text>
                  ))}
                  <Text style={{ marginTop: 6, fontWeight: '700' }}>{t.entregar}:</Text>
                  <Text>{g.direccion}</Text>
                  {g.estado === 'en_camino' ? (
                    enPuertaG ? (
                      cierrePuerta(g, true)
                    ) : (
                      <>
                        <Boton
                          texto={t.comoLlegar}
                          alTocar={() => abrirMapa(g.lat, g.lng, g.direccion)}
                          exito
                        />
                        <Text style={{ color: '#666B73', fontSize: 13 }}>
                          {aqui && casaG ? `${t.teFaltan} ${metrosEntre(aqui, casaG)} m. ` : ''}
                          {t.alLlegar}
                        </Text>
                      </>
                    )
                  ) : (
                    <Text style={{ color: '#666B73', fontSize: 13 }}>{t.esperando}</Text>
                  )}
                  <ChatPedido pedidoId={g.id} elegirFoto={fotoParaChat} />
                </View>
              );
            })}
          </>
        </View>
      </View>,
    );
  }

  // C-SERVICIOS-CONECTADOS (pantallas 01 y 04 de DRIVER.md): arriba la tarjeta tinta con el radar,
  // el resumen de hoy y la lista de servicios al momento; debajo, Divoox Flex y el mapa de demanda.
  // C-MODO-DESTINO (BRE-6): solo pedidos que lo acercan a su destino, con límite diario por país. Va SOLO en
  // el inicio, como el «destino» de Uber Driver y DoorDash (robot, 18 nov: salía también en Perfil y
  // en Ganancias, porque iba dentro de `mensajes`). Con un pedido en curso no se muestra
  // (C-DESLIZAR-ENTREGA): como Uber, se elige entre pedidos.
  // C-QUE-TE-FALTA y C-FOTO-CARA-A-LA-VISTA: arriba de todo, UN bloque con lo primero que le falta
  // (la foto de la cara es una de esas cosas) y debajo las puertas para conectarse. Si el servidor no
  // contestó todavía, la cara se decide con «Tus papeles» (lo mismo que pide el servidor).
  const caraLocal = faltaCaraParaEmpezar(papeles.v);
  const faltasVista: FaltaServidor[] | null =
    caraLocal && !faltas?.some((f) => f.clave === 'cara')
      ? [{ clave: 'cara', quien: 'conductor' }, ...(faltas ?? [])]
      : faltas;
  const primeraClave = faltasVista?.find((f) => f.clave !== 'desconectado')?.clave;
  const telefonoEnBloque = primeraClave === 'telefono' && Boolean(tarjetaTelefono);
  const caraArriba = primeraClave === 'cara' || (!faltas && caraLocal);
  // C-SOLO-EFECTIVO: franja fija (no una ventana) mientras no tenga su pago móvil: solo le llegan
  // carreras en efectivo. Sale conectado o no, y se va sola al cargar la cuenta.
  const efectivo = franjaSoloEfectivo(faltas, idioma);
  const franjaEfectivo = efectivo ? (
    <View
      testID="franja-solo-efectivo"
      accessibilityRole="summary"
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E3E6EB',
        padding: 12,
        gap: 10,
      }}
    >
      <Text style={{ fontSize: 15, lineHeight: 21, fontWeight: '600' }}>{efectivo.texto}</Text>
      {efectivo.boton ? (
        <Boton
          texto={efectivo.boton}
          secundario
          alTocar={() => void accionFalta('pago_movil', efectivo.falta)}
        />
      ) : null}
    </View>
  ) : null;
  const avisoNormal = estado?.conectado ? <AvisoServicioUbicacion idioma={idioma} /> : null;
  const avisoServicio = estado?.conectado && bateria.restringida ? avisoBateria : avisoNormal;
  const arribaSinFranja = !estado?.activo ? (
    <View style={{ gap: 10 }}>
      {/* C-SENAL-NO-DESCONECTA: si lo desconectó el sistema, grande, con el motivo y el botón. */}
      {desconexionVisible ? (
        <AvisoDesconectado
          desconexion={desconexionVisible}
          idioma={idioma}
          cargando={cambiando}
          alVolver={() => void mandarConexion('conectar')}
          alCerrar={() => setDesconexionDescartada(desconexionVisible.en)}
        />
      ) : null}
      {/* C-SERVICIO-NO-TUMBA: Android no deja el servicio de ubicación; el motivo y su botón. */}
      {/* C-CONECTADO-DE-VERDAD: si además no está llegando su ubicación, solo esa franja. */}
      {franjaSinUbicacion ?? avisoServicio}
      {avisoWebSegundoPlano({ plataforma: Platform.OS, conectado: !!estado?.conectado }) ? (
        <AvisoWebSegundoPlano idioma={idioma} />
      ) : null}
      {/* C-WHATSAPP-EN-CUENTA (16 dic 2026, Richard): la tarjeta de quien lo atiende ya no va aquí
          (antes, los primeros días): está en Cuenta › «Tu zona y soporte». */}
      {/* C-REGISTRO-TODO-EL-PAIS: su ciudad, y si espera que abramos ahí, dicho con claridad. */}
      <AvisoLugarCuenta rol="repartidor" />
      <TarjetaTimbreBienvenida timbre={timbre} idioma={idioma} />
      <QueTeFalta
        api={api}
        idioma={idioma}
        faltas={faltasVista}
        alAccion={accionFalta}
        enEspera={enEspera}
        cuerpos={{
          telefono: tarjetaTelefono,
          sin_pago_movil: prepago?.cuentasACelular?.length ? (
            <CuentaCobro tipos={prepago.cuentasACelular} idioma={idioma} />
          ) : undefined,
        }}
      />
      {puertas(telefonoEnBloque)}
      {papeles.error && !papeles.v ? (
        <PapelesSinCargar
          idioma={idioma}
          cargando={papeles.cargando}
          alReintentar={() => void recargarPapeles()}
        />
      ) : null}
    </View>
  ) : null;
  const arribaInicio =
    verAvisoAvisos || franjaEfectivo || arribaSinFranja ? (
      <View style={{ gap: 10 }}>
        {/* C-AVISOS-PARA-TODOS: sin avisos no llegan carreras ni pedidos; va primero. */}
        {verAvisoAvisos ? <AvisoActivarAvisos app="repartidor" /> : null}
        {franjaEfectivo}
        {arribaSinFranja}
      </View>
    ) : null;
  // C-FOTO-CARA-A-LA-VISTA: el motivo de no poder conectarse, pegado a la barra, con su botón.
  const accionMotivo = accionDeMotivo(motivoConexion?.campo);
  const motivoInicio = motivoConexion ? (
    <View
      ref={motivoRef}
      testID="motivo-conectar"
      accessibilityRole="alert"
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E3E6EB',
        padding: 12,
        gap: 10,
      }}
    >
      <Text
        testID={motivoConexion.calma ? 'motivo-espera-ciudad' : undefined}
        style={
          motivoConexion.calma
            ? { color: MARCA.colores.texto, fontSize: 15, lineHeight: 21, marginBottom: 0 }
            : [e.error, { marginBottom: 0 }]
        }
      >
        {motivoConexion.texto}
      </Text>
      {accionMotivo === 'cara' ? (
        <Boton
          texto={idioma === 'en' ? 'Take my photo' : 'Tomar mi foto'}
          icono="camera-outline"
          alTocar={() => abrirPapeles('inicio')}
          testID="motivo-tomar-foto"
        />
      ) : accionMotivo === 'datos' ? (
        <Boton
          texto={idioma === 'en' ? 'Go to My info and vehicle' : 'Ir a Mis datos y vehículo'}
          alTocar={() => {
            setSeccionPerfil('vehiculo');
            setVista('datos');
          }}
          secundario
          testID="motivo-mis-datos"
        />
      ) : accionMotivo === 'permiso' || accionMotivo === 'bateria' ? (
        <Boton
          texto={accionMotivo === 'permiso' ? t.darPermiso : t.quitarAhorro}
          alTocar={() => void resolverFaltaDelTelefono()}
          testID={accionMotivo === 'permiso' ? 'motivo-dar-permiso' : 'motivo-quitar-ahorro'}
        />
      ) : accionMotivo === 'actualizar' && Platform.OS === 'android' ? (
        <Boton
          texto={idioma === 'en' ? 'Update' : 'Actualizar'}
          icono="download-outline"
          alTocar={() => abrirOtraApp(playDeApp('repartidor'))}
          exito
          testID="motivo-actualizar"
        />
      ) : null}
    </View>
  ) : null;
  const mensajesInicio = (
    <>
      {parcialHoy ? (
        <Text accessibilityRole="alert" style={{ color: '#664300' }}>
          {avisoParcial(idioma)}
        </Text>
      ) : null}
      {brutoHoy ? <Text style={{ color: '#555' }}>{textoBruto(idioma)}</Text> : null}
      {estado?.activo ? lineaError : null}
      {estado?.activo ? puertas() : lineaError}
      {/* C-ASISTENTE-DRIVER: «Tus papeles», con los días que le quedan. Con la cara pendiente va
          arriba (en el bloque de lo que le falta); con un pedido en curso no estorba. */}
      {!estado?.activo && !caraArriba ? (
        <TusPapeles
          api={api}
          v={papeles.v}
          idioma={idioma}
          alAbrir={() => abrirPapeles('inicio')}
          enEspera={enEspera}
        />
      ) : null}
      {/* C-CAMIONES-CLASIFICADOS: debajo del deslizador, sin mover el mapa ni lo de arriba. */}
      {entradaCamiones && !estado?.activo ? (
        <ListaDriver testID="inicio-camiones">
          <FilaCamiones
            primera
            entrada={entradaCamiones}
            idioma={idioma}
            alAbrir={abrirCamiones}
            testID="camiones-entrada-inicio"
          />
        </ListaDriver>
      ) : null}
      {/* C-MI-EQUIPO-A-LA-VISTA (2 dic 2026): el Gerente llega a su equipo desde el Inicio, de un toque. */}
      {estado?.lideraEquipo ? (
        <ListaDriver testID="inicio-mi-equipo">
          <FilaDriver
            primera
            icono="people-outline"
            titulo={idioma === 'en' ? 'My team' : 'Mi equipo'}
            detalle={
              idioma === 'en'
                ? 'Your people: who’s online and what each one is missing'
                : 'Tu gente: quién está conectado y qué le falta a cada uno'
            }
            alTocar={() => setVista('miEquipo')}
            testID="inicio-mi-equipo-abrir"
          />
        </ListaDriver>
      ) : null}
      {/* C-REGALO-TODAS (Richard, 1 dic 2026): la tarjeta regalo, siempre que tenga o le toque regalo. */}
      <TarjetaRegalo regalo={regaloCuenta} quien="conductor" />
      {/* C-PROMO-CONDUCTOR-FUNDADOR: «El Aguinaldo Divoox» (se apunta él; sin salida). */}
      {!estado?.activo ? <TarjetaFundador api={api} idioma={idioma} /> : null}
      {/* C-BURBUJA-DRIVER: solo al grupo del experimento que no ha dado el permiso. */}
      <TarjetaBurbuja
        conectado={Boolean(estado?.conectado) && !estado?.activo && !ubicacionPerdida.sin}
        tapada={ofertas.length > 0 || ofertasViaje.length > 0}
      />
      {/* C-MAPA-SIN-SENAL: al conectarse, una sola vez, cómo descargar el mapa de su zona. */}
      <TarjetaMapaSinSenal conectado={Boolean(estado?.conectado) && !estado?.activo} />
      {/* C-SALDO-EN-INICIO: el saldo prepago (donde el país lo usa), con aviso si se acaba. */}
      {/* C-CREDITO-CONDUCTOR: con deuda, lo que debe y cómo pagarlo, arriba de todo. */}
      {!estado?.activo && tieneViajes && prepago ? (
        <BannerCredito
          api={api}
          idioma={idioma}
          credito={prepago.credito}
          moneda={prepago.moneda ?? 'USD'}
          comisionTipica={prepago.comisionTipica ?? 0}
          alRecargar={verSaldoViajes}
          alPagado={() => void cargarPrepago()}
        />
      ) : null}
      {/* C-GANANCIAS-A-SALDO: con ganancias por pasar, la tarjeta arriba del saldo. */}
      {!estado?.activo && tieneViajes && prepago ? (
        <PasarASaldo
          cuenta={usuario?.id}
          api={api}
          idioma={idioma}
          porCobrar={prepago.regalosPorCobrar ?? 0}
          moneda={prepago.moneda ?? 'USD'}
          enInicio
          alPasado={() => {
            void cargarPrepago();
            void cargarTrasMovimiento();
          }}
        />
      ) : null}
      {!estado?.activo ? (
        <SaldoInicio
          saldo={tieneViajes ? prepago : null}
          idioma={idioma}
          alRecargar={verSaldoViajes}
        />
      ) : null}
      {/* C-AYUDA-PARA-RECARGAR: sin saldo, quién es su Gerente, si hay pago móvil y cómo comprar. */}
      {!estado?.activo ? (
        <AyudaRecarga
          api={api}
          saldo={tieneViajes ? prepago : null}
          miGerente={miGerente}
          idioma={idioma}
          alComprar={() => {
            verBilletera(true);
            // Con los montos ocultos (el ojo), la compra no se dibuja: se muestran, como «Comprar saldo».
            ocultar(false);
            setComprando(true);
          }}
          alVerGerente={() => {
            setUltimaPestana('cuenta');
            setVista('miEquipo');
          }}
          alEscribirSoporte={() => {
            setAyudaEnChat(true);
            setVista('ayuda');
          }}
        />
      ) : null}
      {/* C-CANDIDATO-GERENTE: ciudad sin servicio o sin Gerente: gracias e invitación. Va DEBAJO de
          lo que el conductor usa para trabajar: llega un momento después (lee su ciudad) y arriba
          empujaba el deslizador de conectarse justo cuando lo tocaba (C-INVITACION-SIN-EMPUJAR). */}
      {!estado?.activo ? <TarjetaInvitacionGerente /> : null}
      {mensajesResto}
    </>
  );
  // C-REGISTRO-TODO-EL-PAIS: el bloque de conectarse sin poder (registro incompleto o ciudad en
  // espera), con los textos de una sola pieza.
  const sinConectar = estadoSinConectar(idioma, { enEspera, registroIncompleto });
  // C-ESPERA-EN-MAPA: «mientras que aparece una carrera… que se vea el mapa y que esto sea como una
  // solapa ocultable». Solo en plena espera: en pausa, ocupado o llevando algo, la hoja de siempre.
  const esperandoCarreras = Boolean(
    servicios.panel &&
    !servicios.panel.lleva &&
    estado?.conectado &&
    !estado.ocupadoEn &&
    !estado.pausado &&
    !activo,
  );
  if (espera.era !== esperandoCarreras) setEspera({ era: esperandoCarreras, abierta: false });
  // Cada espera nueva vuelve a seguir al conductor (aunque antes hubiera movido el mapa con el dedo).
  if (espera.era !== esperandoCarreras && !sigueInicio) setSigueInicio(true);
  const hojaRecogida = esperandoCarreras && !espera.abierta;
  // La pérdida de señal cambia el aviso, nunca el estado del servicio ni su deslizador.
  const avisoRed =
    (sinRedUbicacion || sinRedOfertas) && !activo && !estado?.ocupadoEn && !estado?.pausado
      ? idioma === 'en'
        ? { titulo: 'No connection', detalle: 'You’re not receiving offers.' }
        : { titulo: 'Sin conexión', detalle: 'No estás recibiendo ofertas.' }
      : ubicacionPerdida.sin
        ? tituloSinUbicacion(idioma, ubicacionPerdida.causa, ubicacionPerdida.soloServicio)
        : ubicacionPerdida.reconectando
          ? // C-SERVICIO-REVIVE: el servicio se está rearmando; se dice corto, sin franja ni botón.
            tituloReconectando(idioma)
          : undefined;
  const panelInicio = servicios.panel ? (
    <PanelServiciosInicio
      panel={servicios.panel}
      avisoRed={avisoRed}
      idioma={idioma}
      compacto={hojaRecogida}
      abriendo={abriendoTrabajo}
      alAbrir={() => setEspera({ era: true, abierta: true })}
      resumen={
        <ResumenDia
          idioma={idioma}
          disponible={hoyDisponible}
          bruto={brutoHoy}
          partes={hoyConEnMano.partes}
          entregas={entregasHoy}
          palabra={palabraHoy}
          segundosConectado={segundosConectado}
        />
      }
      rutaFlex={rutaFlex}
      textoBloqueFlex={
        rutaFlex?.bloqueDesde && rutaFlex.bloqueHasta ? textoBloque(rutaFlex, idioma) : null
      }
      pausado={Boolean(estado?.pausado)}
      textoPausado={tg.pausa.enPausa}
      cambiando={cambiando ? 'todo' : cambiandoServicio}
      alConectarServicio={conectarServicio}
      alDesconectarServicio={desconectarServicio}
      alConectarTodo={() => mandarConexion('conectar')}
      alDesconectarTodo={() => mandarConexion('desconectar')}
      alVerServicio={(sv) => {
        setServicioAgregar(sv);
        setVista('agregar');
      }}
      alAbrirFlex={() => setVista('miRuta')}
      alDesconectado={(id, nombre, texto) => setDesconectado({ id, nombre, texto })}
      debajo={mensajesInicio}
      // Recogida, de «arriba» solo lo que le impide recibir carreras (los avisos apagados) y, una sola
      // vez al conectarse, cómo bajar el mapa de su zona (C-MAPA-SIN-SENAL: plegada, la hoja no pinta
      // lo de abajo y la tarjeta quedaba escondida justo cuando toca verla).
      arriba={
        hojaRecogida ? (
          <>
            {/* C-CONECTADO-DE-VERDAD: sin su ubicación no le llega nada; va lo primero. */}
            {franjaSinUbicacion}
            {verAvisoAvisos ? <AvisoActivarAvisos app="repartidor" /> : null}
            <TarjetaBurbuja
              conectado={!ubicacionPerdida.sin}
              tapada={ofertas.length > 0 || ofertasViaje.length > 0}
            />
            <TarjetaMapaSinSenal conectado />
          </>
        ) : (
          arribaInicio
        )
      }
      motivo={motivoInicio}
      motivoServicio={motivoConexion?.servicio}
      tituloEstado={sinConectar?.titulo}
      detalleEstado={sinConectar?.detalle}
    />
  ) : (
    <>
      {arribaInicio}
      {motivoInicio}
      <ResumenDia
        idioma={idioma}
        disponible={hoyDisponible}
        bruto={brutoHoy}
        partes={hoyConEnMano.partes}
        entregas={entregasHoy}
        palabra={palabraHoy}
        segundosConectado={segundosConectado}
      />
      {mensajesInicio}
    </>
  );

  // ───────── C-REDISENO-DRIVER: el inicio del borrador aprobado ─────────
  // El mapa ocupa toda la pantalla; arriba flotan el escudo de seguridad, lo ganado hoy (un toque
  // lleva a Ganancias) y el modo destino; la barra de activación del registro va sobre el mapa; abajo,
  // la hoja blanca con el estado («Estás desconectado» / «Conectado · buscando ofertas») y, dentro,
  // lo de siempre: los servicios para conectarse deslizando, lo que le falta, sus papeles y su saldo.
  const avanceFotos = papeles.v ? avanceDeFotos(papeles.v) : null;
  const faltasConductor = (faltasVista ?? []).filter(
    (f) => f.quien === 'conductor' && f.clave !== 'desconectado' && f.clave !== 'sin_saldo',
  );
  const barraActivacion =
    registroIncompleto && !estado?.activo ? (
      <BarraActivacionDriver
        titulo={tituloActivacion(idioma, enEspera)}
        cuenta={
          avanceFotos && avanceFotos.total > 0
            ? idioma === 'en'
              ? `${avanceFotos.listas} of ${avanceFotos.total} done`
              : `${avanceFotos.listas} de ${avanceFotos.total} listos`
            : undefined
        }
        avance={avanceFotos && avanceFotos.total > 0 ? avanceFotos.listas / avanceFotos.total : 0.1}
        falta={
          (idioma === 'en' ? 'Still needed: ' : 'Te falta: ') +
          faltasConductor
            .map((f) => avisoDeFalta(f, idioma, enEspera)?.titulo)
            .filter(Boolean)
            .slice(0, 2)
            .join(' · ')
        }
        alTocar={() => abrirPapeles('inicio')}
      />
    ) : null;
  const tituloEstado = estado?.conectado
    ? estado.ocupadoEn
      ? estado.ocupadoEn === 'ruta_flex'
        ? t.ocupadoRuta
        : t.ocupadoViaje
      : estado.pausado
        ? tg.pausa.enPausa
        : idioma === 'en'
          ? 'Online · finding offers'
          : 'Conectado · buscando ofertas'
    : (sinConectar?.titulo ?? (idioma === 'en' ? 'You’re offline' : 'Estás desconectado'));
  const detalleEstado = estado?.conectado
    ? estado.ocupadoEn || estado.pausado
      ? undefined
      : zonasDemanda.length
        ? idioma === 'en'
          ? 'You’re more likely to get offers near the shaded areas.'
          : 'Es más probable recibir ofertas cerca de las zonas marcadas.'
        : undefined
    : sinConectar
      ? sinConectar.detalle
      : zonasDemanda.length
        ? idioma === 'en'
          ? 'Shaded areas are busier right now.'
          : 'Las zonas marcadas tienen más pedidos ahora.'
        : undefined;
  const ganadoHoy = hoyConEnMano.partes[0] ?? { monto: 0, moneda: 'USD' };

  return lienzo(
    'inicio',
    <View
      style={{ flex: 1, backgroundColor: '#ECEEF1' }}
      testID="inicio-driver"
      onLayout={(ev) => setAltoInicio(Math.round(ev.nativeEvent.layout.height))}
    >
      {/* C-ANUNCIO-INTERNO: el anuncio del día (una vez al día como máximo, se cierra con un toque). */}
      <AnuncioInterno publico="conductores" alTocar={() => setVista('agregarCarga')} />
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0 }}>
        <Mapa
          yo={aqui}
          marcadores={marcadoresOfertas}
          zonasDemanda={zonasDemanda}
          etiquetaZona={(n, pico) =>
            pico
              ? td.pagoPico.replace('{monto}', formatearMonto(pico, monedaDemanda, idioma))
              : td.zonaOcupada.replace('{n}', String(n))
          }
          alto={Math.max(alturaMapa, altoInicio)}
          etiquetas={etiquetasMapa}
          centroInicial={centroApertura}
          ajusteZoom={ajusteZoomInicio}
          manejando={
            hojaRecogida
              ? {
                  arriba: altoArriba,
                  abajo: altoHoja,
                  siguiendo: sigueInicio,
                  alSoltar: () => {
                    setToqueMapaInicio(Date.now());
                    setSigueInicio(false);
                  },
                }
              : null
          }
        />
      </View>
      <View
        pointerEvents="box-none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, gap: 12 }}
        onLayout={(ev) => setAltoArriba(Math.round(ev.nativeEvent.layout.height))}
      >
        <FlotanteDriver
          izquierda={
            // C-SEGURIDAD-A-LA-VISTA: el escudo, siempre a un toque (como SafeDash de DoorDash).
            <BotonRedondoDriver
              icono="shield-outline"
              etiqueta={idioma === 'en' ? 'Safety' : 'Seguridad'}
              alTocar={() => setVista('seguridad')}
              testID="escudo-seguridad"
            />
          }
          centro={
            <PildoraGanancias
              monto={
                hoyDisponible ? formatearMonto(ganadoHoy.monto, ganadoHoy.moneda, idioma) : '—'
              }
              hoy={
                parcialHoy
                  ? idioma === 'en'
                    ? 'partial today'
                    : 'hoy parcial'
                  : brutoHoy
                    ? idioma === 'en'
                      ? 'gross today'
                      : 'bruto hoy'
                    : idioma === 'en'
                      ? 'today'
                      : 'hoy'
              }
              alTocar={() => {
                irAPestana('ganancias');
                setPestanaGan('ganancias');
              }}
            />
          }
          derecha={
            // Con un pedido en curso no hay modo destino (C-MODO-DESTINO-UN-LUGAR).
            estado?.activo ? null : (
              <BotonRedondoDriver
                icono="flag-outline"
                etiqueta={idioma === 'en' ? 'Destination mode' : 'Modo destino'}
                alTocar={() => setHojaDestino(true)}
                testID="boton-modo-destino"
              />
            )
          }
        />
        {barraActivacion ? (
          <AnchoDriver estilo={{ paddingHorizontal: 12 }}>{barraActivacion}</AnchoDriver>
        ) : null}
        {/* C-ACTUALIZAR-COMO-LOS-GRANDES: hay versión nueva. Nunca con un viaje ni una oferta. */}
        <TarjetaActualizar
          app="repartidor"
          play={ActualizarPlay}
          red={redDelTelefono}
          situacion={situacionActual}
          ocupado={Boolean(
            activo ||
            cierreAbierto ||
            estado?.ocupadoEn ||
            ofertas.length > 0 ||
            ofertasViaje.length > 0,
          )}
        />
      </View>
      {/* C-MAPA-COMO-GOOGLE: los mismos − y + del viaje. La hoja, que va después, queda encima. */}
      {hojaRecogida && Platform.OS !== 'web' ? (
        <ZoomViaje
          marca="inicio"
          arriba={altoArriba}
          acercar={textosMapaViaje(idioma).acercar}
          alejar={textosMapaViaje(idioma).alejar}
          ajustar={(paso) => {
            setSigueInicio(true);
            ajustarZoomInicio(paso);
          }}
        />
      ) : null}
      <View
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: altoArriba + 10 }}
        pointerEvents="box-none"
      >
        <View style={{ flex: 1 }} pointerEvents="none" />
        {/* C-ESPERA-EN-MAPA: movió el mapa con el dedo; un toque lo vuelve a centrar en él. */}
        {hojaRecogida && !sigueInicio ? (
          <AnchoDriver
            estilo={{ alignItems: 'flex-end', paddingHorizontal: 12, paddingBottom: 12 }}
          >
            <BotonRedondoDriver
              icono="locate"
              etiqueta={ts.centrarMapa}
              alTocar={() => setSigueInicio(true)}
              testID="inicio-centrar"
            />
          </AnchoDriver>
        ) : null}
        <HojaDriver
          testID="hoja-inicio"
          altoMaximo="100%"
          alMedir={setAltoHoja}
          margenAbajo={hojaRecogida ? margenAbajoInicio : 0}
          asa={
            esperandoCarreras && espera.abierta ? (
              <Pressable
                onPress={() => {
                  setEspera({ era: true, abierta: false });
                  setSigueInicio(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={ts.verElMapa}
                testID="hoja-inicio-cerrar"
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  minHeight: 48,
                }}
              >
                <Icono nombre="chevron-down" tamano={20} color="#101010" />
                <Text style={{ fontWeight: '700', fontSize: 15, color: '#101010', flexShrink: 1 }}>
                  {ts.verElMapa}
                </Text>
              </Pressable>
            ) : undefined
          }
        >
          {servicios.panel ? null : (
            <EstadoConexionDriver
              conectado={Boolean(estado?.conectado) && !avisoRed}
              buscando={Boolean(
                estado?.conectado && !estado.ocupadoEn && !estado.pausado && !activo,
              )}
              titulo={estado?.conectado && avisoRed ? avisoRed.titulo : tituloEstado}
              detalle={estado?.conectado && avisoRed ? avisoRed.detalle : detalleEstado}
            />
          )}
          {panelInicio}
          {/* C-TUTORIALES-VIDEO: los banners del conductor (video, pantalla o guía); sin banners, nada. */}
          {hojaRecogida ? null : (
            <FranjaBanners
              api={api}
              idioma={idioma}
              ciudad={estado?.zonaId ?? null}
              alPantalla={(p) => (p === 'billetera' ? verBilletera() : irAPestana('ganancias'))}
            />
          )}
          {/* C-INICIO-CUENTA-CARGADA (2 dic 2026): marca sin tamaño que aparece cuando ya llegó todo lo
              que mueve la hoja (el estado, lo que le falta y sus papeles). Las pruebas la esperan antes
              de deslizar: si se desliza antes, la barra de activación empuja la hoja y el gesto cae en
              el vacío. No se ve ni se lee en voz alta. */}
          {estado && faltas !== null && papeles.v ? (
            <View
              testID="inicio-cuenta-cargada"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              // Fuera del flujo: un hijo más de la hoja sumaba su separación y bajaba todo 12 px
              // (el candado visual de Driver lo vio). En absoluto no ocupa lugar ni suma separación.
              style={{ position: 'absolute', width: 0, height: 0 }}
            />
          ) : null}
          {/* C-AVISOS-WEB: en la versión web, la explicación del permiso al conectarse. */}
          <TarjetaAvisosWeb visible={Boolean(estado?.conectado)} />
          {/* C-REGRESO-PASAJERO: es del momento (solo sale lejos de su ciudad): también recogida. */}
          {hojaRecogida ? <RegresoACasa /> : null}
          {hojaRecogida ? null : (
            <>
              {estado?.conectado && estado.ocupadoEn ? (
                // C-OCUPADO-VISIBLE (BRF-1): ocupado en una ruta o un viaje, nunca «Buscando pedidos».
                <View style={e.tarjeta} testID="ocupado-en-otra">
                  <Text style={{ color: '#666B73' }}>
                    {estado.ocupadoEn === 'ruta_flex' ? t.ocupadoRuta : t.ocupadoViaje}
                  </Text>
                </View>
              ) : estado?.vuelveTrasDias ? (
                // Como «¡Qué bueno verte de nuevo!» de DoorDash al volver después de un tiempo.
                <View style={e.tarjeta} testID="bienvenida">
                  <Text style={{ fontWeight: '800', fontSize: 16 }}>
                    {t.bienvenida(usuario?.nombre.split(' ')[0] ?? '')}
                  </Text>
                  <Text style={{ color: '#666B73', marginTop: 4 }}>{t.bienvenidaNivel}</Text>
                </View>
              ) : null}
              {/* C-CONECTAR-DESLIZANDO: volver de la pausa trae ofertas: se desliza, nunca se toca.
            Pausar (dejar de recibir) sigue siendo un botón. */}
              {estado?.conectado && !activo && estado.pausado ? (
                <Deslizador
                  variante="accion"
                  tono="exito"
                  texto={tg.pausa.deslizarReanudar}
                  accionLector={tg.pausa.reanudar}
                  confirmar={{
                    pregunta: tg.pausa.confirmarReanudar,
                    si: tg.pausa.reanudar,
                    no: ts.no,
                  }}
                  alConfirmar={() => accion('/datos/repartidor/pausar', { pausado: false })}
                  testID="reanudar-ofertas"
                />
              ) : estado?.conectado && !activo && !abriendoTrabajo ? (
                <Boton
                  texto={tg.pausa.pausar}
                  alTocar={() => void accion('/datos/repartidor/pausar', { pausado: true })}
                  secundario
                />
              ) : null}
              {/* C-REGRESO-PASAJERO: tras un viaje largo, «Voy de regreso a <ciudad base>». */}
              {estado?.conectado && !activo && !estado.ocupadoEn ? <RegresoACasa /> : null}
              {estado?.reputacion ? (
                <View style={e.tarjeta} testID="nivel-reputacion">
                  <Text style={{ fontWeight: '800' }}>
                    {t.nivel}: {new Map(Object.entries(t.niveles)).get(estado.reputacion.nivel)} ·{' '}
                    {estado.reputacion.puntaje.toFixed(1)} {t.deCien}
                  </Text>
                  {estado.reputacion.siguiente ? (
                    <Text style={{ color: '#666B73' }}>
                      {t.faltan} {estado.reputacion.siguiente.faltan} {t.puntos} {t.para}{' '}
                      {new Map(Object.entries(t.niveles)).get(estado.reputacion.siguiente.nivel)}
                    </Text>
                  ) : null}
                  {estado.reputacion.provisional ? (
                    <Text style={{ color: '#666B73' }}>{t.provisional}</Text>
                  ) : null}
                  <View
                    accessibilityRole="progressbar"
                    accessibilityValue={{
                      min: 0,
                      max: 100,
                      now: Math.round(estado.reputacion.puntaje),
                    }}
                    style={{
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: '#E6E7EA',
                      marginTop: 8,
                      overflow: 'hidden',
                    }}
                  >
                    <View
                      style={{
                        width: `${Math.max(2, Math.round(estado.reputacion.puntaje))}%`,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor: C.exito,
                      }}
                    />
                  </View>
                </View>
              ) : null}
              {estado?.reputacion ? <MiNivel api={api} idioma={idioma} /> : null}
              {/* C-PUNTOS-POR-COMISION: los puntos (0,10 USD de comisión cada uno), el nivel, cuánto falta
              y el premio del siguiente hito. Siempre a la vista, también con el puntaje de calidad. */}
              {estado && (
                <View style={e.tarjeta} testID="tus-puntos">
                  <Text style={{ color: '#666B73', fontWeight: '600' }}>{t.tusPuntos}</Text>
                  <Text style={{ fontSize: 28, fontWeight: '800' }}>
                    {miles(estado.puntos, idioma)} {t.puntos}
                  </Text>
                  <Text style={{ fontWeight: '800' }}>
                    {t.nivel}: {enIdioma({ es: estado.nivel.es, en: estado.nivel.en }, idioma)}
                  </Text>
                  {estado.nivel.siguiente ? (
                    <Text style={{ color: '#666B73' }}>
                      {t.faltan} {miles(estado.nivel.siguiente.faltan, idioma)} {t.puntos} {t.para}{' '}
                      {enIdioma(
                        { es: estado.nivel.siguiente.es, en: estado.nivel.siguiente.en },
                        idioma,
                      )}
                      {estado.nivel.siguiente.premioCentavos
                        ? ` · ${t.premioDe} ${formatearMonto(estado.nivel.siguiente.premioCentavos, 'USD', idioma)}`
                        : ''}
                    </Text>
                  ) : (
                    <Text style={{ color: '#666B73' }}>{t.nivelMaximo}</Text>
                  )}
                  {/* Barra de avance al siguiente nivel, en verde: cada carrera es un paso hacia adelante. */}
                  <View
                    accessibilityRole="progressbar"
                    accessibilityValue={{
                      min: 0,
                      max: 100,
                      now: Math.round(estado.nivel.avance * 100),
                    }}
                    style={{
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: '#E6E7EA',
                      marginTop: 8,
                      overflow: 'hidden',
                    }}
                  >
                    <View
                      style={{
                        width: `${Math.max(2, Math.round(estado.nivel.avance * 100))}%`,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor: C.exito,
                      }}
                    />
                  </View>
                  <Text style={{ color: '#666B73', fontSize: 12, marginTop: 6 }}>{t.unPunto}</Text>
                </View>
              )}
              {billetera && (
                <Pressable
                  onPress={() => verBilletera()}
                  accessibilityRole="link"
                  style={[
                    e.tarjeta,
                    { backgroundColor: billetera.saldo < 0 ? C.secundario : '#087442' },
                  ]}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>{t.saldo}</Text>
                  <Text style={{ color: '#FFFFFF', fontSize: 28, fontWeight: '800' }}>
                    {formatearMonto(billetera.saldo, 'USD', idioma)}
                  </Text>
                  <Text style={{ color: '#FFFFFF', textDecorationLine: 'underline', marginTop: 4 }}>
                    {t.verBilletera}
                  </Text>
                </Pressable>
              )}
            </>
          )}
        </HojaDriver>
      </View>
      <Modal
        visible={hojaDestino}
        transparent
        animationType="slide"
        onRequestClose={() => setHojaDestino(false)}
      >
        <View
          style={{ flex: 1, backgroundColor: 'rgba(16,16,16,0.25)', justifyContent: 'flex-end' }}
        >
          <HojaDriver testID="hoja-modo-destino" altoMaximo="86%">
            <Text accessibilityRole="header" style={{ fontSize: 19, fontWeight: '600' }}>
              {idioma === 'en' ? 'Destination mode' : 'Modo destino'}
            </Text>
            {!estado?.activo ? <ModoDestino cerca={aqui} /> : null}
            <BotonDriver texto={t.cerrar} variante="texto" alTocar={() => setHojaDestino(false)} />
          </HojaDriver>
        </View>
      </Modal>
    </View>,
    true,
    true,
    // C-MENU-SE-ESCONDE-EN-ESPERA (21 dic 2026, Richard: «entre más espacio quede, mucho mejor»):
    // conectado y esperando, con la hoja recogida, el menú de abajo se esconde y el mapa gana ese
    // espacio. La flecha de la hoja lo abre todo: la hoja completa y el menú.
    hojaRecogida,
  );
}
