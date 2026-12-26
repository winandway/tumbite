import { type ReactNode, useEffect, useState } from 'react';
import { Animated, Easing, Image, Linking, Platform, Pressable, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ErrorApi,
  type LlegadaEnVivo,
  type MontoEnMano as MontoEnManoTipo,
  type Referencia,
  minutosDeLlegada,
  type PerfilConductorPublico,
  TEXTOS_PERFIL_CONDUCTOR,
  textoHoraLlegada,
  enIdioma,
  esPagoACelular,
  formatearMonto,
  nombreFormaPago,
  textoReferencia,
  esServicioDeEnvio,
  textoVehiculoCarga,
  nombreMotocarga,
  nombreMotocarro,
  type ReglaEsperaPuntos,
  TEXTOS_ESPERA_PUNTOS,
} from '@tumbite/compartido';
import {
  Boton,
  C,
  Campo,
  ChatPedido,
  TarjetaChatViaje,
  type UltimoMensajeViaje,
  MontoEnMano,
  useFotoPrivada,
  medirPrimerViaje,
  useSesion,
  Text,
  COLOR,
  Icono,
  Modal,
  margenAbajoEnHoja,
  InicialConductor,
  LETRA,
  MarcaDeAgua,
  PerfilConductor,
  AsiSeVeElLugar,
  PreguntaPanico,
  confirmarConSistema,
} from '@tumbite/movil';
import { LlamadaPorApp } from '@tumbite/movil/src/LlamadaPorApp';
import type { LlamadaAppDelViaje } from '@tumbite/movil/src/llamadaApp';
import { MapaEntrega } from '../MapaEntrega';
import { Tarjeta } from '../comida/piezas';
import { miUbicacion } from '../ubicacion';
import { TEXTOS_MOTO } from './textos';
import { SenalDebilConductor } from './SenalDebilConductor';
import { useLineaDelViaje } from './useLineaDelViaje';
import { type ParadaDelViaje, ParadasDelViaje } from './Paradas';
import { CambiarDestino } from './CambiarDestino';
import { MoverRecogida } from './MoverRecogida';
import { textosElegirCarga } from './ElegirCarga';
import { BuscandoConductor, useReducirMovimiento } from './BuscandoConductor';
import { TIEMPOS, vehiculoDeEspera } from './escenaBuscando';
import { TEXTOS_ESPERA } from './textosEspera';
import { TEXTOS_SIN_CONDUCTORES } from './textosSinConductores';
import { GuardarPuntoDeRecogida } from './FotoEntradaViaje';
import { PrecioCompacto, PrecioDelViaje, type RegaloDelViaje } from './PrecioDelViaje';
import { pila, textosParaOtro } from './paraOtro';
import { conductorLlegando, textoDistancia } from './distanciaConductor';
import {
  CancelarDiscreto,
  RelojDeEspera,
  VentanaNoTeVayas,
  useSegundosEspera,
} from './EsperaConPuntos';
import { PreguntaRecibo } from './ReciboEntrega';

/** Lo que manda GET /datos/viajes/actual y /datos/viajes/:id. */
export type ViajePasajero = {
  id: string;
  /** C-SIN-CONDUCTORES-CERCA: lleva 60 segundos buscando y nadie recibió la oferta todavía. */
  sinConductoresCerca?: boolean;
  /** C-CHAT-VIAJE-LLEGA: lo que no ha visto del chat y el último mensaje (de la ficha del viaje). */
  mensajesSinLeer?: number;
  ultimoMensaje?: UltimoMensajeViaje | null;
  /** C-CARRO-VIAJE-PASAJERO: moto, carro o envios, y en Carro si es XL. */
  servicio?: string;
  categoria?: string;
  /** C-CARGA: cuántos ayudantes pidió (solo en Carga). */
  ayudantes?: number;
  estado: string;
  pin: string | null;
  /** C-VIAJE-SIN-PIN: true = este viaje lleva código (el pasajero lo encendió en su perfil). */
  pinRequerido?: boolean;
  /** C-VIAJE-SIN-PIN: con el viaje en curso, si puede avisar «No estoy en el vehículo» y si ya lo hizo. */
  noAbordo?: { puede: boolean; reportado: boolean } | null;
  /** C-PIN-CON-SALIDA: veces que el código no coincidió y si ya confirmó «Ya estoy con mi conductor». */
  codigoNoCoincide?: number;
  abordajeConfirmado?: boolean;
  /** C-PIN-MATA-MAPA: el precio desde donde está con su conductor, si espera su respuesta. */
  recogidaReal?: { totalActual: number; totalNuevo: number; distanciaM: number } | null;
  /** C-INICIO-IMPOSIBLE-DE-OLVIDAR: empezó lejos de la recogida; falta que confirme que va en el viaje. */
  confirmarViaje?: { distanciaM: number } | null;
  /** C-LLEGUE-LEJOS: con el conductor en el punto, la espera (gratis y lo que cuesta cada minuto). */
  espera?: { segundos: number; gratisS: number; porMinuto: number } | null;
  /**
   * C-LLEGUE-LEJOS-HONESTO: el conductor tocó «Llegué» pero el mapa lo pone lejos del punto: a cuántos
   * metros está (`enVivo` = de ahora; si no, de cuando tocó). Mientras esté, no hay espera ni cobro.
   */
  llegadaLejos?: { metros: number | null; enVivo: boolean } | null;
  metodoPago: string;
  /** C-VIAJE-TERCERO: el viaje es para otra persona (quien pide lo sigue y paga). */
  paraOtro?: { nombre: string; conCelular: boolean } | null;
  origen: { direccion: string; lat: number; lng: number };
  /** C-MOVER-RECOGIDA: si se puede mover la recogida (una vez, dentro del círculo) y el círculo. */
  recogida?: { movible: boolean; centro: { lat: number; lng: number }; radioM: number } | null;
  /** C-MOVER-RECOGIDA: «Llamar» con número oculto (solo donde está encendido). */
  llamadaOculta?: boolean;
  /** C-LLAMADA-APP: «Llamar por la app» (por internet, sin números) y la llamada que está sonando. */
  llamadaApp?: LlamadaAppDelViaje;
  /** C-FOTO-RECOGIDA: false = salió de un punto suelto (no de una dirección guardada). */
  recogidaGuardada?: boolean;
  destino: { direccion: string; lat: number; lng: number };
  total: number | null;
  /** C-QUIEN-PAGA-VIAJES: la tarifa de servicio de Divoox (ya sumada en `total`). */
  tarifaServicio?: number;
  moneda: string | null;
  /** C-CUPON-DIVOOX: lo que paga Divoox con el regalo (el pasajero paga en mano el resto). */
  regalo?: RegaloDelViaje | null;
  /** C-SALDO-CLIENTE: lo que cubre el Saldo Divoox (y lo que volvió si el viaje no se hizo). */
  saldoDivoox?: number;
  saldoDevuelto?: number | null;
  conductor: {
    nombre: string;
    ubicacion: { lat: number; lng: number } | null;
    vehiculo: {
      tipo?: string | null;
      marca: string | null;
      modelo: string | null;
      color: string | null;
      placa: string | null;
      plazas?: number | null;
    };
    /** Minutos estimados hasta la recogida (viene en camino) o hasta el destino (en curso). */
    llegadaMin?: number | null;
    /** C-VOZ-DEL-CLIENTE: metros en línea recta hasta la recogida (viene) o el destino (en curso). */
    distanciaM?: number | null;
    /** Hay foto verificada del conductor (su selfie aprobada). */
    foto?: boolean;
    /** C-UN-VIAJE-UN-CONDUCTOR: «señal débil» después de 2 minutos sin ubicación. */
    senal?: { debil: boolean; minutos: number | null };
    ubicacionEn?: string | null;
  } | null;
  /** C-UN-VIAJE-UN-CONDUCTOR: antes de empezar se puede pedir otro conductor (gratis). */
  puedePedirOtro?: boolean;
  /** C-CANCELACION-JUSTA: el cargo de cancelar ahora, por qué y cuánto recorrió el conductor. */
  cancelacion: {
    cargo: number;
    gratisPorS: number | null;
    motivo?: string | null;
    km?: number;
  } | null;
  /** C-PAGO-MOVIL-VIAJE: a quién pagar y si el conductor ya confirmó que le llegó. */
  pagoMovil?: {
    datos: {
      /** La billetera o cuenta del conductor (yape, plin, pago_movil). */
      tipo?: string | null;
      banco: string | null;
      titular: string | null;
      identificador: string;
    } | null;
    confirmado: 'recibido' | 'no_recibido' | null;
  } | null;
  /** C-BS-REFERENCIA: el equivalente en bolívares (solo informativo). */
  referencia?: Referencia | null;
  /** C-BS-EN-MANO: lo que paga en mano al conductor, en dólares y en bolívares (tasa fijada). */
  enMano?: MontoEnManoTipo | null;
  /** C-PAGO-DIVIDIDO: lo que paga por Pago Móvil y lo que paga en efectivo (cada uno con su Bs). */
  partes?: { pagoMovil: MontoEnManoTipo | null; efectivo: MontoEnManoTipo | null } | null;
  dividido?: boolean;
  /** C-VIAJE-PARADAS: las paradas del viaje, en orden, y cuántas admite la ciudad. */
  paradas?: ParadaDelViaje[];
  /** C-HORA-LLEGADA: la hora calculada con tráfico en el servidor (recogida o destino). */
  llegadaEnVivo?: LlegadaEnVivo | null;
  /** C-MAPA-DEL-PASAJERO: cambia cuando el servidor guardó una línea nueva por las calles. */
  rutaMarca?: number | null;
  paradasMaximas?: number;
  /** C-PRECIO-ZONA: el viaje va con precio de la zona (no admite cambios de paradas). */
  precioZona?: boolean;
  /** C-CARRO-DINAMICA: el multiplicador con que se cotizó (10 000 = precio normal). */
  multiplicadorPb?: number;
  /**
   * C-ESPERA-PUNTOS: si este viaje gana puntos por la espera, cuántos segundos lleva buscando (del
   * servidor), cuántos ganó al terminar y cuánto pagaron sus puntos del servicio.
   */
  esperaPuntos?: {
    aplica: boolean;
    segundos: number;
    ganados: number;
    usados: number;
    /** C-ESPERA-PUNTOS-PROMO: la regla con que nació el viaje (la promoción de su ciudad). */
    regla?: ReglaEsperaPuntos;
  } | null;
};

/** C-ENVIOS: lo que manda el servidor del paquete de un envío. */
export type PaqueteCliente = {
  descripcion: string;
  valorDeclarado: number;
  destinatario: string;
  pinEntrega: string | null;
  recogido: boolean;
  entregado: boolean;
  /** C-ENVIO-PIN-SIN-VENCER: cuándo se entregó (ISO, UTC); el PIN ya no sirve. */
  entregadoEn?: string | null;
  /** C-ESPERA-VEHICULO: sobre, pequeño, mediano o grande (decide el vehículo de la espera). */
  tamano?: string;
};

const FINALES = new Set(['terminado', 'cancelado', 'sin_conductor', 'no_show']);
const BUSCANDO = new Set(['buscando', 'pago_pendiente']);

/** La barra de «buscando»: un tramo rojo del 36 % recorre la barra (quieta con «reducir movimiento»). */
/** m:ss de una cuenta de segundos (nunca negativa). */
const reloj = (s: number) => {
  const n = Math.max(0, Math.floor(s));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
};

/**
 * C-LLEGUE-LEJOS (9 dic 2026, orden de Richard, como Uber y DiDi): con el conductor en el punto, la
 * cuenta regresiva de la espera gratis; al terminar, cuánto lleva la espera que se cobra.
 */
function CuentaEspera({
  espera,
  t,
  monto,
}: {
  espera: { segundos: number; gratisS: number; porMinuto: number };
  t: (typeof TEXTOS_MOTO)['es'];
  monto: (m: number) => string;
}) {
  const [desde] = useState(() => Date.now() - espera.segundos * 1000);
  const [tic, setTic] = useState(() => Date.now());
  useEffect(() => {
    const r = setInterval(() => setTic(Date.now()), 1000);
    return () => clearInterval(r);
  }, []);
  const esperando = Math.max(espera.segundos, Math.floor((tic - desde) / 1000));
  const queda = espera.gratisS - esperando;
  return (
    <Tarjeta>
      <View testID="viaje-espera" style={{ alignItems: 'center', gap: 4 }}>
        <Text style={{ color: '#666B73', fontWeight: '700' }}>
          {queda > 0 ? t.esperaGratisQueda : t.esperaCobrando}
        </Text>
        <Text
          testID="viaje-espera-reloj"
          style={{
            fontSize: 32,
            fontWeight: '700',
            color: queda > 0 ? C.secundario : C.primario,
          }}
        >
          {reloj(queda > 0 ? queda : -queda)}
        </Text>
        <Text style={{ color: '#666B73', textAlign: 'center', fontSize: 12 }}>
          {espera.porMinuto > 0 ? t.esperaAyuda(monto(espera.porMinuto)) : t.esperaAyudaSinCosto}
        </Text>
      </View>
    </Tarjeta>
  );
}

function BarraBuscando() {
  const [ancho, setAncho] = useState(0);
  const [valor] = useState(() => new Animated.Value(0));
  const reducir = useReducirMovimiento();
  useEffect(() => {
    if (reducir) {
      // Quieta y visible: el tramo rojo queda en el medio de la barra.
      valor.setValue(0.5);
      return;
    }
    const anim = Animated.loop(
      Animated.timing(valor, {
        toValue: 1,
        duration: TIEMPOS.barra,
        easing: Easing.bezier(0.4, 0, 0.2, 1),
        // En la web no hay motor nativo y el bucle se cortaría tras la primera vuelta.
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    anim.start();
    return () => anim.stop();
  }, [valor, reducir]);
  const x = valor.interpolate({ inputRange: [0, 1], outputRange: [-0.36 * ancho, ancho] });
  return (
    <View
      onLayout={(ev) => setAncho(ev.nativeEvent.layout.width)}
      style={{
        height: 4,
        borderRadius: 2,
        backgroundColor: COLOR.superficieFuerte,
        overflow: 'hidden',
        marginTop: 14,
      }}
    >
      <Animated.View
        style={{
          width: '36%',
          height: 4,
          borderRadius: 2,
          backgroundColor: COLOR.marca,
          transform: [{ translateX: x }],
        }}
      />
    </View>
  );
}

/**
 * C-ESPERA-FUNDIDO (fase cero): cuando aparece el conductor, la escena se cambia por el mapa con un
 * fundido de 300 ms. Solo si venía de la espera, y nunca con «reducir movimiento».
 */
function Fundido({ activo, children }: { activo: boolean; children: ReactNode }) {
  const reducir = useReducirMovimiento();
  const [opacidad] = useState(() => new Animated.Value(activo ? 0 : 1));
  useEffect(() => {
    if (!activo || reducir) {
      opacidad.setValue(1);
      return;
    }
    const a = Animated.timing(opacidad, {
      toValue: 1,
      duration: 300,
      easing: Easing.out(Easing.ease),
      useNativeDriver: Platform.OS !== 'web',
    });
    a.start();
    return () => a.stop();
  }, [activo, reducir, opacidad]);
  return (
    <Animated.View style={{ opacity: opacidad }} testID="viaje-fundido">
      {children}
    </Animated.View>
  );
}

/**
 * C-CARRO-VIAJE-PASAJERO: la foto del conductor (privada, con la sesión). Sin foto o si no carga, la
 * inicial de su nombre en un círculo, como Uber.
 */
function FotoConductor({
  viajeId,
  nombre,
  hay,
  enPerfil,
}: {
  viajeId: string;
  nombre: string;
  hay: boolean;
  /** C-PERFIL-CONDUCTOR: dentro del perfil oscuro, la foto llena su círculo (lado = alto del aro). */
  enPerfil?: number;
}) {
  // C-FOTO-CONDUCTOR-SE-VE: con la sesión por api.verFoto (nunca <Image headers>, que dejaba la inicial).
  const uri = useFotoPrivada(hay ? `/datos/viajes/${viajeId}/conductor/foto` : null);
  const lado = 56;
  if (enPerfil && !uri) return <InicialConductor nombre={nombre} tamano={enPerfil - 16} />;
  if (!uri)
    return (
      <View
        style={{
          width: lado,
          height: lado,
          borderRadius: lado / 2,
          backgroundColor: '#E6E7EA',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ fontWeight: '700', fontSize: 22, color: C.secundario }}>
          {nombre.slice(0, 1).toUpperCase()}
        </Text>
      </View>
    );
  return (
    <Image
      accessibilityIgnoresInvertColors
      source={{ uri }}
      style={
        enPerfil
          ? { width: '100%', height: '100%' }
          : { width: lado, height: lado, borderRadius: lado / 2 }
      }
    />
  );
}

/** C-PERFIL-CONDUCTOR: alto del aro de la foto en la tarjeta del conductor del viaje. */
const FOTO_PERFIL_VIAJE = 104;

/**
 * C-PERFIL-CONDUCTOR: el perfil del conductor de ESTE viaje (cifras, sellos, línea, idiomas y su
 * dato). Se pide una vez al aparecer el conductor (no en cada refresco del viaje); si no llega, la
 * tarjeta sigue con lo básico del viaje.
 */
function usePerfilConductor(viajeId: string, conConductor: boolean) {
  const { api } = useSesion();
  // El perfil queda atado a su viaje: el de un viaje anterior nunca se muestra en otro.
  const [leido, setLeido] = useState<{ viajeId: string; perfil: PerfilConductorPublico } | null>(
    null,
  );
  useEffect(() => {
    if (!conConductor) return;
    let vivo = true;
    api
      .pedir<{ perfil: PerfilConductorPublico }>('GET', `/datos/viajes/${viajeId}/conductor/perfil`)
      .then((r) => {
        if (vivo) setLeido({ viajeId, perfil: r.perfil });
      })
      .catch((e: unknown) => console.warn('perfil del conductor: no se pudo leer', e));
    return () => {
      vivo = false;
    };
  }, [api, viajeId, conConductor]);
  return conConductor && leido?.viajeId === viajeId ? leido.perfil : null;
}

/**
 * El viaje del pasajero mientras pasa (M5), como Uber Moto: buscando conductor; conductor
 * asignado con su nombre, su moto y su placa; el código para empezar; el mapa con el conductor;
 * en camino; y al llegar, cuánto pagar en efectivo. Cancelar dice antes cuánto cuesta.
 */
export function ViajeEnCurso({
  viaje,
  paquete = null,
  alCambiar,
  alTerminar,
  abrirChat = 0,
}: {
  /** C-CHAT-VIAJE-LLEGA: se abrió desde un aviso de mensaje: el chat empieza abierto. */
  /** Hora del último aviso de mensaje tocado (0 = ninguno): cada valor nuevo abre el chat. */
  abrirChat?: number;
  viaje: ViajePasajero;
  paquete?: PaqueteCliente | null;
  alCambiar: () => void;
  alTerminar: () => void;
}) {
  const { api, idioma, usuario } = useSesion();
  // C-META-MEDICION: el primer viaje o envío terminado de la cuenta se cuenta en Meta (una vez).
  const terminado = viaje.estado === 'terminado';
  useEffect(() => {
    if (terminado && usuario?.id)
      void medirPrimerViaje(usuario.id, {
        id: viaje.id,
        total: viaje.total,
        moneda: viaje.moneda,
        servicio: viaje.servicio,
      });
  }, [terminado, usuario?.id, viaje.id, viaje.total, viaje.moneda, viaje.servicio]);
  // C-MAPA-DEL-PASAJERO: la línea real por las calles y el mapa a pantalla completa.
  const lineaReal = useLineaDelViaje(
    api,
    viaje.id,
    viaje.rutaMarca,
    viaje.estado === 'asignado' ? 'recogida' : viaje.estado === 'en_curso' ? 'destino' : null,
  );
  const [mapaGrande, setMapaGrande] = useState(false);
  const bordes = useSafeAreaInsets();
  const base = enIdioma(TEXTOS_MOTO, idioma);
  // C-ENVIO-TEXTOS: un envío no es un viaje de pasajero; cada pantalla habla del paquete.
  const t = esServicioDeEnvio(viaje.servicio) ? { ...base, ...base.envio } : base;
  // C-PAGO-A-CELULAR (Perú): «Yape» o «Plin»; con pago móvil (Venezuela) siguen sus textos de siempre.
  const medioCelular =
    esPagoACelular(viaje.metodoPago) && viaje.metodoPago !== 'pago_movil'
      ? nombreFormaPago(viaje.metodoPago, idioma)
      : null;
  const [error, setError] = useState('');
  const [cancelando, setCancelando] = useState(false);
  const [cargoCobrado, setCargoCobrado] = useState<number | null>(null);
  const [estrellas, setEstrellas] = useState(0);
  const [comentario, setComentario] = useState('');
  const [calificado, setCalificado] = useState(false);
  // C-CHAT-VIAJE: mensajes con el conductor mientras el viaje está activo (sin teléfonos).
  const [verChat, setVerChat] = useState(abrirChat > 0);
  // Un aviso de mensaje tocado con esta pantalla ya abierta también abre el chat.
  const [abrirVisto, setAbrirVisto] = useState(abrirChat);
  if (abrirChat !== abrirVisto) {
    setAbrirVisto(abrirChat);
    if (abrirChat > 0) setVerChat(true);
  }
  // C-ESPERA-ADELANTE: ancho de la escena animada mientras se busca conductor.
  const [anchoEscena, setAnchoEscena] = useState(0);
  const te = enIdioma(TEXTOS_ESPERA, idioma);
  const tsc = enIdioma(TEXTOS_SIN_CONDUCTORES, idioma);
  const buscando = BUSCANDO.has(viaje.estado);
  // C-CAMBIAR-DESTINO: Moto y Carro, con el viaje activo y sin precio de la zona (C-PRECIO-ZONA).
  const puedeCambiarDestino =
    !esServicioDeEnvio(viaje.servicio) &&
    !viaje.precioZona &&
    ['buscando', 'asignado', 'conductor_llego', 'en_curso'].includes(viaje.estado);
  // C-ESPERA-VEHICULO: cada servicio espera con su vehículo (y el envío, según el tamaño del paquete).
  const vehiculoEspera = vehiculoDeEspera(viaje.servicio, paquete?.tamano);
  const esEnvio = esServicioDeEnvio(viaje.servicio);
  // «Parada» y «Qué envías» abren lo suyo debajo, sin salir de la espera.
  const [abrirParadas, setAbrirParadas] = useState(0);
  const [verPaquete, setVerPaquete] = useState(false);
  // C-ESPERA-FUNDIDO: cuando aparece el conductor, el mapa entra con un fundido de 300 ms.
  const [vioBuscar, setVioBuscar] = useState(buscando);
  if (buscando && !vioBuscar) setVioBuscar(true);
  // C-VIAJE-PROPINA: propina después del viaje, con la tarjeta con la que pagó.
  const [propina, setPropina] = useState<number | null>(null);
  async function darPropina(centavos: number) {
    setError('');
    try {
      await api.pedir('POST', `/datos/viajes/${viaje.id}/propina`, { centavos });
      setPropina(centavos);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  async function calificar() {
    setError('');
    try {
      await api.pedir('POST', `/datos/viajes/${viaje.id}/calificar`, { estrellas, comentario });
      setCalificado(true);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  // C-VIAJE-TERCERO: los títulos hablan de la persona («José va por Rosa»).
  const tercero = viaje.paraOtro ? pila(viaje.paraOtro.nombre) : '';
  const tpo = textosParaOtro(idioma);
  const chofer = pila(viaje.conductor?.nombre ?? '');
  const tituloTercero = !tercero
    ? undefined
    : viaje.estado === 'asignado' && chofer
      ? tpo.vaPor(chofer, tercero)
      : viaje.estado === 'conductor_llego' && chofer
        ? tpo.llegoPor(chofer, tercero)
        : viaje.estado === 'en_curso'
          ? tpo.vaEnCamino(tercero)
          : viaje.estado === 'terminado'
            ? tpo.llegoDestino(tercero)
            : undefined;
  const tituloBase = new Map([
    ['buscando', t.buscando],
    ['pago_pendiente', t.buscando],
    ['asignado', t.asignado],
    ['conductor_llego', t.llego],
    ['en_curso', t.enCurso],
    ['terminado', t.terminado],
    ['cancelado', t.cancelado],
    ['sin_conductor', t.sinConductor],
    ['no_show', t.noShow],
  ]).get(viaje.estado);
  // C-LLEGUE-LEJOS-HONESTO: con «Llegué» lejos, el título NO dice que llegó. C-VOZ-DEL-CLIENTE: a 300 m
  // o menos, «está llegando».
  const llegadaLejos = viaje.estado === 'conductor_llego' ? (viaje.llegadaLejos ?? null) : null;
  const llegando = conductorLlegando(viaje.estado, viaje.conductor?.distanciaM) && !tercero;
  const titulo = llegadaLejos
    ? t.llegoLejos
    : llegando
      ? t.llegando
      : (tituloTercero ?? tituloBase);
  const monto = (m: number) => formatearMonto(m, viaje.moneda ?? 'USD', idioma);
  const moto = viaje.conductor?.vehiculo;
  // C-CARRO-VIAJE-PASAJERO: cada servicio rotula su vehículo (Moto, Carro, Camioneta, Envío).
  const nombreVehiculo =
    viaje.servicio === 'carro'
      ? // C-CARRO-CATEGORIAS: Carro, Carro Comfort, Carro Premium o Camioneta.
        (new Map(Object.entries(t.vehiculoCategoria)).get(viaje.categoria ?? 'estandar') ??
        t.vehiculoCarro)
      : viaje.servicio === 'carga'
        ? // C-CARGA: el vehículo pedido (Pick-up, Van, Camión 350…) y sus ayudantes.
          `${textoVehiculoCarga(viaje.categoria ?? 'pickup', idioma === 'en' ? 'en' : 'es')?.nombre ?? t.vehiculoEnvio}${
            viaje.ayudantes ? ` · ${textosElegirCarga(idioma).cuantos(viaje.ayudantes)}` : ''
          }`
        : viaje.servicio === 'motocarga'
          ? nombreMotocarga(idioma)
          : viaje.servicio === 'motocarro'
            ? nombreMotocarro(idioma)
            : viaje.servicio === 'envios'
              ? t.vehiculoEnvio
              : t.moto;
  const llegada = viaje.conductor?.llegadaMin;

  // C-CANCELACION-JUSTA: con cargo, primero se dice cuánto y por qué; se cancela al confirmar.
  const [confirmarCancelar, setConfirmarCancelar] = useState(false);
  // C-ESPERA-PUNTOS: el reloj de la espera (segundos del servidor) y «¡Ya casi! No te vayas».
  const conPuntos = buscando && viaje.esperaPuntos?.aplica === true;
  const segundosEspera = useSegundosEspera(viaje.esperaPuntos?.segundos ?? 0);
  const [noTeVayas, setNoTeVayas] = useState(false);
  if (noTeVayas && !buscando) setNoTeVayas(false);
  // C-PIN-MATA-MAPA: «Estoy afuera» / «Voy a la entrada» y el precio desde el punto real.
  const [avisoListo, setAvisoListo] = useState(false);
  const [respondiendo, setRespondiendo] = useState(false);
  async function avisarConductor(tipo: 'afuera' | 'voy_a_la_entrada') {
    setError('');
    try {
      await api.pedir('POST', `/datos/viajes/${viaje.id}/aviso-conductor`, { tipo });
      setAvisoListo(true);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  // C-LLEGUE-LEJOS-HONESTO: «Ya lo veo»: desde aquí corre la espera.
  const [confirmando, setConfirmando] = useState(false);
  async function confirmarLlegada() {
    setError('');
    setConfirmando(true);
    try {
      await api.pedir('POST', `/datos/viajes/${viaje.id}/confirmar-llegada`, {});
      alCambiar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
      alCambiar();
    } finally {
      setConfirmando(false);
    }
  }
  // C-VIAJE-SIN-PIN: «No estoy en el vehículo» (con una pregunta antes, para no tocarlo sin querer).
  const [reportandoNoAbordo, setReportandoNoAbordo] = useState(false);
  const [noAbordoListo, setNoAbordoListo] = useState(false);
  // C-INICIO-IMPOSIBLE-DE-OLVIDAR: mientras espera su respuesta, la pregunta ocupa el lugar del aviso.
  const confirmarViaje = noAbordoListo ? null : (viaje.confirmarViaje ?? null);
  async function reportarNoAbordo() {
    const q = tercero ? tpo.noAbordoConfirmar(tercero) : t.noAbordoConfirmar;
    if (!(await confirmarConSistema(q.pregunta, q.si, q.no))) return;
    setError('');
    setReportandoNoAbordo(true);
    try {
      await api.pedir('POST', `/datos/viajes/${viaje.id}/no-estoy-en-el-vehiculo`, {});
      setNoAbordoListo(true);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setReportandoNoAbordo(false);
      alCambiar();
    }
  }
  // C-PIN-CON-SALIDA: «Ya estoy con mi conductor»: el viaje empieza sin código.
  const [confirmandoAbordaje, setConfirmandoAbordaje] = useState(false);
  async function confirmarAbordaje() {
    setError('');
    setConfirmandoAbordaje(true);
    try {
      await api.pedir('POST', `/datos/viajes/${viaje.id}/abordaje`, {});
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setConfirmandoAbordaje(false);
      alCambiar();
    }
  }
  async function responderRecogidaReal(aceptar: boolean) {
    setError('');
    setRespondiendo(true);
    try {
      await api.pedir('POST', `/datos/viajes/${viaje.id}/recogida-real`, {
        aceptar,
        ...(aceptar && viaje.recogidaReal ? { totalVisto: viaje.recogidaReal?.totalNuevo } : {}),
      });
      alCambiar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
      alCambiar();
    } finally {
      setRespondiendo(false);
    }
  }
  const [pagadoConSaldo, setPagadoConSaldo] = useState(false);
  const [strikes, setStrikes] = useState(0);
  async function cancelar() {
    if ((viaje.cancelacion?.cargo ?? 0) > 0 && !confirmarCancelar) {
      setConfirmarCancelar(true);
      return;
    }
    setConfirmarCancelar(false);
    setCancelando(true);
    setError('');
    try {
      const r = await api.pedir<{
        cargo: number;
        pagadaConSaldo?: boolean;
        strikes?: number;
        avisoStrikes?: boolean;
      }>(
        'POST',
        `/datos/viajes/${viaje.id}/cancelar`,
        {},
        {
          cabeceras: {
            'idempotency-key': `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`,
          },
        },
      );
      if (r.cargo > 0) setCargoCobrado(r.cargo);
      setPagadoConSaldo(Boolean(r.pagadaConSaldo));
      // C-CANCELACION-JUSTA: al llegar a los strikes de las reglas, un pedido amable de pagar.
      setStrikes(r.avisoStrikes ? (r.strikes ?? 0) : 0);
      alCambiar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setCancelando(false);
    }
  }

  async function compartir() {
    setError('');
    try {
      const r = await api.pedir<{ url: string }>('POST', `/datos/viajes/${viaje.id}/compartir`);
      await Share.share({ message: `${t.compartirMensaje} ${r.url}` });
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  // C-MOVER-RECOGIDA: «Llamar» con número oculto; Twilio llama primero a esta persona.
  const [avisoLlamada, setAvisoLlamada] = useState('');
  async function llamar() {
    setAvisoLlamada('');
    try {
      await api.pedir('POST', `/datos/viajes/${viaje.id}/llamar`, {});
      setAvisoLlamada(t.llamando);
    } catch (x) {
      setAvisoLlamada(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  // C-PANICO-PREGUNTA: el caso abierto por el botón, para preguntarle «¿Estás bien?».
  const [panico, setPanico] = useState<{ id: string; numero: string } | null>(null);
  /** Emergencia: primero la llamada (aunque falle el aviso), después el aviso al equipo. */
  async function emergencia() {
    const p = await miUbicacion({ aMano: true }).catch(() => null);
    const r = await api
      .pedir<{ numero: string; panicoId?: string }>(
        'POST',
        `/datos/viajes/${viaje.id}/emergencia`,
        p ?? {},
      )
      .catch((): { numero: string; panicoId?: string } => ({ numero: '911' }));
    // La ventana queda lista ANTES de marcar: al volver de la llamada, ahí está la pregunta.
    if (r.panicoId) setPanico({ id: r.panicoId, numero: r.numero });
    void Linking.openURL(`tel:${r.numero}`);
  }
  const conConductor = ['asignado', 'conductor_llego', 'en_curso'].includes(viaje.estado);
  const perfilConductor = usePerfilConductor(viaje.id, conConductor && Boolean(viaje.conductor));
  const tp = enIdioma(TEXTOS_PERFIL_CONDUCTOR, idioma);
  // La hora de llegada, la misma en la tarjeta básica y en el perfil.
  // C-VOZ-DEL-CLIENTE: a cuánto está, con la distancia en línea recta (junto a la hora de llegada).
  const metrosConductor = viaje.conductor?.distanciaM;
  const lineaDistancia = (enOscuro: boolean) =>
    metrosConductor != null && (viaje.estado === 'asignado' || viaje.estado === 'en_curso') ? (
      <Text testID="viaje-distancia" style={{ color: enOscuro ? '#D0D3D8' : '#666B73' }}>
        {(viaje.estado === 'asignado' ? t.aDistanciaRecogida : t.aDistanciaDestino)(
          textoDistancia(metrosConductor, idioma),
        )}
      </Text>
    ) : null;
  // C-MAPA-DEL-PASAJERO: un solo mapa del viaje, en la tarjeta y a pantalla completa.
  const mapaDelViaje = (alto: number | 'lleno') => (
    <MapaEntrega
      alto={alto}
      lineaReal={lineaReal}
      textoRecentrar={t.volverACentrar}
      // C-SEGUIMIENTO-HONESTO: sin señal del conductor, su marca se ve apagada y sin línea.
      sinSenal={viaje.conductor?.senal?.debil === true}
      restaurante={{ lat: viaje.origen.lat, lng: viaje.origen.lng }}
      casa={{ lat: viaje.destino.lat, lng: viaje.destino.lng }}
      repartidor={viaje.conductor?.ubicacion ?? null}
      nombreRepartidor={viaje.conductor?.nombre}
      // C-MAPA-LLEGADA: mientras viene a buscarte el mapa se acerca a la recogida; ya en viaje, al destino.
      meta={
        viaje.estado === 'asignado' || viaje.estado === 'conductor_llego' ? 'restaurante' : 'casa'
      }
      direccion={
        viaje.estado === 'asignado' || viaje.estado === 'conductor_llego'
          ? viaje.origen.direccion
          : viaje.destino.direccion
      }
      etiquetas={{
        restaurante: t.etiquetaRecogida,
        casa: t.etiquetaDestino,
        repartidor: t.etiquetaConductor,
      }}
      // C-VIAJE-PARADAS: las paradas que faltan o en las que está, numeradas en el mapa.
      paradas={(viaje.paradas ?? []).map((p, i) => ({
        lat: p.lat,
        lng: p.lng,
        etiqueta: `${base.parada(i + 1)} · ${p.direccion}`,
      }))}
    />
  );
  const lineaLlegada = (enOscuro: boolean) =>
    viaje.llegadaEnVivo && (viaje.estado === 'asignado' || viaje.estado === 'en_curso') ? (
      <Text
        testID="viaje-llegada"
        style={{ fontWeight: '700', color: enOscuro ? COLOR.enLinea : C.exito }}
      >
        {(viaje.estado === 'asignado' ? t.llegaALas : t.destinoALas)(
          textoHoraLlegada(viaje.llegadaEnVivo.llegaEn, idioma),
          minutosDeLlegada(viaje.llegadaEnVivo.faltanS),
        )}
      </Text>
    ) : llegada && (viaje.estado === 'asignado' || viaje.estado === 'en_curso') ? (
      <Text
        testID="viaje-llegada"
        style={{ fontWeight: '700', color: enOscuro ? COLOR.enLinea : C.exito }}
      >
        {viaje.estado === 'asignado' ? t.llegaEn(llegada) : t.destinoEn(llegada)}
      </Text>
    ) : null;

  return (
    <View testID="viaje-pasajero" style={{ gap: 12 }}>
      {['asignado', 'conductor_llego', 'en_curso'].includes(viaje.estado) ? (
        <>
          {/* C-CHAT-VIAJE-LLEGA: el último mensaje y lo no leído, a la vista; tocar abre el chat. */}
          <TarjetaChatViaje
            idioma={idioma}
            sinLeer={viaje.mensajesSinLeer ?? 0}
            ultimo={viaje.ultimoMensaje ?? null}
            abierto={verChat}
            alTocar={() => setVerChat((x) => !x)}
          />
          {verChat ? <ChatPedido pedidoId={viaje.id} ruta={`/datos/viajes/${viaje.id}`} /> : null}
          {/* C-LLAMADA-APP: «Llamar por la app» (por internet, sin números) y la pantalla de llamada,
              también la entrante. Va montada todo el viaje activo para que la llamada suene. */}
          <LlamadaPorApp
            viajeId={viaje.id}
            llamada={viaje.llamadaApp}
            soy="cliente"
            nombreOtro={(viaje.conductor?.nombre ?? '').split(' ')[0] || null}
            idioma={idioma}
            alCambiar={alCambiar}
          />
          {/* C-MOVER-RECOGIDA: «Llamar» con número oculto donde no hay llamada por la app. */}
          {viaje.llamadaOculta && !viaje.llamadaApp?.disponible ? (
            <Boton
              tipo="terciario"
              icono="call-outline"
              texto={t.llamarConductor}
              alTocar={() => void llamar()}
              testID="viaje-llamar"
            />
          ) : null}
          {avisoLlamada ? (
            <Text accessibilityRole="alert" style={{ color: '#666B73', fontWeight: '700' }}>
              {avisoLlamada}
            </Text>
          ) : null}
        </>
      ) : null}
      {buscando ? (
        // C-ESPERA-ADELANTE (fase cero): la escena animada, el título, la calma y la barra roja.
        <View onLayout={(ev) => setAnchoEscena(ev.nativeEvent.layout.width)}>
          {anchoEscena > 0 ? (
            <BuscandoConductor ancho={anchoEscena} vehiculo={vehiculoEspera} />
          ) : null}
          <Text
            accessibilityRole="header"
            testID={`viaje-estado-${viaje.estado}`}
            style={[LETRA.titulo, { fontSize: 26, lineHeight: 32, marginTop: 16 }]}
          >
            {/* C-SIN-CONDUCTORES-CERCA: a los 60 segundos sin que nadie reciba la oferta, la verdad. */}
            {viaje.sinConductoresCerca && viaje.estado === 'buscando'
              ? tsc.buscandoTitulo
              : new Map(Object.entries(te.titulo)).get(vehiculoEspera)}
          </Text>
          <Text
            testID={viaje.sinConductoresCerca ? 'buscando-sin-conductores' : undefined}
            style={[LETRA.secundario, { marginTop: 6 }]}
          >
            {viaje.sinConductoresCerca && viaje.estado === 'buscando'
              ? tsc.buscandoCuerpo
              : new Map(Object.entries(te.calma)).get(vehiculoEspera)}
          </Text>
          {conPuntos ? (
            <RelojDeEspera
              segundos={segundosEspera}
              regla={viaje.esperaPuntos?.regla}
              idioma={idioma}
            />
          ) : (
            <BarraBuscando />
          )}
          <View testID="buscando-lista" style={es.lista}>
            <View style={es.fila}>
              <View style={es.recogida} />
              <Text style={es.filaTexto} numberOfLines={1}>
                {esEnvio ? `${te.recoger} · ${viaje.origen.direccion}` : viaje.origen.direccion}
              </Text>
            </View>
            <View style={es.fila}>
              <View style={es.destino} />
              <Text style={es.filaTexto} numberOfLines={1}>
                {esEnvio ? `${te.entregar} · ${viaje.destino.direccion}` : viaje.destino.direccion}
              </Text>
            </View>
            <View style={[es.fila, { borderBottomWidth: 0 }]}>
              <Icono nombre="card-outline" tamano={18} />
              <Text style={es.filaTexto} numberOfLines={1}>
                {esEnvio
                  ? `${vehiculoEspera === 'carro-envio' ? te.envioEn.carro : te.envioEn.moto}${
                      paquete?.tamano
                        ? ` · ${(new Map(Object.entries(base.tamanos)).get(paquete.tamano) ?? '').toLowerCase()}`
                        : ''
                    }`
                  : nombreVehiculo}
              </Text>
              {/* C-PRECIO-CON-REGALO: con regalo, el precio tachado y lo que se paga («Gratis»). */}
              <PrecioCompacto
                total={viaje.total}
                regalo={viaje.regalo}
                saldo={viaje.saldoDivoox ?? 0}
                moneda={viaje.moneda ?? 'USD'}
                idioma={idioma}
                estilo={[LETRA.tarjeta, { fontFamily: 'Poppins_700Bold' }]}
              />
            </View>
          </View>
          {viaje.total != null && !esEnvio ? (
            <View
              testID="buscando-precio-fijo"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }}
            >
              <Icono nombre="checkmark" tamano={18} color={C.exito} />
              <Text style={{ color: C.exito, fontWeight: '700', flexShrink: 1 }}>
                {te.precioFijo}
              </Text>
            </View>
          ) : null}
        </View>
      ) : (
        <Text
          accessibilityRole="header"
          testID={`viaje-estado-${viaje.estado}`}
          style={{ fontSize: 24, fontWeight: '700', color: C.secundario }}
        >
          {titulo}
        </Text>
      )}

      {!FINALES.has(viaje.estado) && !buscando ? (
        <Fundido activo={vioBuscar}>
          <View>
            {mapaDelViaje(260)}
            <Pressable
              testID="viaje-ver-mapa"
              accessibilityRole="button"
              accessibilityLabel={t.verMapa}
              onPress={() => setMapaGrande(true)}
              style={{
                position: 'absolute',
                right: 10,
                top: 10,
                minHeight: 44,
                justifyContent: 'center',
                backgroundColor: '#fff',
                borderRadius: 999,
                borderWidth: 1,
                borderColor: '#2a2a2a',
                paddingHorizontal: 14,
              }}
            >
              <Text style={{ fontWeight: '700', color: C.secundario }}>{t.verMapa}</Text>
            </Pressable>
          </View>
          {/* C-MAPA-DEL-PASAJERO: el mismo mapa a pantalla completa, con la llegada abajo. */}
          <Modal
            visible={mapaGrande}
            animationType="slide"
            presentationStyle="pageSheet"
            testID="viaje-mapa-ventana"
            onRequestClose={() => setMapaGrande(false)}
          >
            <View testID="viaje-mapa-grande" style={{ flex: 1, backgroundColor: '#fff' }}>
              {mapaGrande ? mapaDelViaje('lleno') : null}
              <Pressable
                testID="viaje-cerrar-mapa"
                accessibilityRole="button"
                accessibilityLabel={t.cerrarMapa}
                onPress={() => setMapaGrande(false)}
                style={{
                  position: 'absolute',
                  // A la derecha: a la izquierda van los botones de acercar del mapa en la web.
                  right: 12,
                  // En iPhone la hoja ya empieza debajo de la barra de estado; en Android, no.
                  top: 12 + (Platform.OS === 'android' ? bordes.top : 0),
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: '#fff',
                  borderWidth: 1,
                  borderColor: '#2a2a2a',
                }}
              >
                <Icono nombre="close" tamano={22} color={C.secundario} />
              </Pressable>
              <View
                style={{
                  paddingHorizontal: 16,
                  paddingTop: 14,
                  paddingBottom: 14 + margenAbajoEnHoja(bordes.bottom),
                  gap: 4,
                  borderTopWidth: 1,
                  borderTopColor: '#e3e3e3',
                  backgroundColor: '#fff',
                }}
              >
                <Text style={{ fontSize: 18, fontWeight: '700', color: C.secundario }}>
                  {titulo}
                </Text>
                {lineaLlegada(false)}
                {viaje.conductor?.nombre ? (
                  <Text style={{ color: '#666B73' }}>{viaje.conductor.nombre}</Text>
                ) : null}
              </View>
            </View>
          </Modal>
        </Fundido>
      ) : null}

      {/* C-VIAJE-PARADAS: las paradas del viaje y, mientras no termine, cambiarlas viendo el precio. */}
      {!esServicioDeEnvio(viaje.servicio) && !FINALES.has(viaje.estado) ? (
        <ParadasDelViaje
          viajeId={viaje.id}
          paradas={viaje.paradas ?? []}
          maximo={viaje.paradasMaximas ?? 0}
          puedeCambiar={
            (viaje.paradasMaximas ?? 0) > 0 &&
            !viaje.precioZona &&
            ['buscando', 'asignado', 'conductor_llego', 'en_curso'].includes(viaje.estado)
          }
          cerca={{ lat: viaje.origen.lat, lng: viaje.origen.lng }}
          alCambiar={alCambiar}
          // Mientras busca, el «+ Agregar parada» vive en el botón «Parada» de la espera.
          sinBoton={buscando}
          abrirCon={abrirParadas}
        />
      ) : null}
      {/* C-PRECIO-ZONA: en lugar de «Agregar parada», una línea discreta. */}
      {viaje.precioZona && !FINALES.has(viaje.estado) ? (
        <Text testID="viaje-sin-cambios-paradas" style={{ color: '#666B73', fontSize: 13 }}>
          {base.sinCambiosParadas}
        </Text>
      ) : null}

      {/* C-UN-VIAJE-UN-CONDUCTOR: el conductor sin señal sigue siendo el conductor; el pasajero lo ve
          y, si prefiere no esperar, pide otro. */}
      {viaje.conductor ? (
        <SenalDebilConductor
          senal={viaje.conductor.senal}
          puedePedirOtro={Boolean(viaje.puedePedirOtro)}
          idioma={idioma}
          pedirOtro={async () => {
            await api.pedir(
              'POST',
              `/datos/viajes/${viaje.id}/otro-conductor`,
              {},
              {
                cabeceras: {
                  'idempotency-key': `o${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`,
                },
              },
            );
            alCambiar();
          }}
        />
      ) : null}
      {/* C-PERFIL-CONDUCTOR: la tarjeta del conductor ampliada con su perfil (variante oscura del
          borrador aprobado): foto, nombre de pila, vehículo y placa, cifras o «Nuevo en Divoox»,
          sellos solo si está verificado, línea, idiomas y su dato. Mientras llega, lo básico. */}
      {viaje.conductor && perfilConductor ? (
        <View
          testID="viaje-conductor"
          style={{
            borderRadius: 16,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: COLOR.borde,
          }}
        >
          <PerfilConductor
            testID="viaje-perfil-conductor"
            perfil={perfilConductor}
            idioma={idioma}
            propio={false}
            cabecera={tp.tuConductor}
            tamanoFoto={FOTO_PERFIL_VIAJE}
            foto={
              <FotoConductor
                viajeId={viaje.id}
                nombre={perfilConductor.nombre || viaje.conductor.nombre}
                hay={Boolean(viaje.conductor.foto)}
                enPerfil={FOTO_PERFIL_VIAJE}
              />
            }
            debajoDelNombre={
              <View style={{ alignItems: 'center', marginTop: 2 }}>
                {lineaLlegada(true)}
                {lineaDistancia(true)}
                {(viaje.servicio === 'carro' || viaje.servicio === 'motocarro') && moto?.plazas ? (
                  <Text style={{ color: '#FFFFFF', opacity: 0.78, fontSize: 13 }}>
                    {nombreVehiculo} · {t.plazas(moto.plazas)}
                  </Text>
                ) : null}
              </View>
            }
          />
        </View>
      ) : viaje.conductor ? (
        <Tarjeta>
          <View testID="viaje-conductor" style={{ gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <FotoConductor
                viajeId={viaje.id}
                nombre={viaje.conductor.nombre}
                hay={Boolean(viaje.conductor.foto)}
              />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', fontSize: 18, color: C.secundario }}>
                  {viaje.conductor.nombre}
                </Text>
                {lineaLlegada(false)}
                {lineaDistancia(false)}
              </View>
            </View>
            <Text style={{ color: '#666B73' }}>
              {nombreVehiculo}:{' '}
              {[moto?.marca, moto?.modelo, moto?.color].filter(Boolean).join(' · ')}
              {(viaje.servicio === 'carro' || viaje.servicio === 'motocarro') && moto?.plazas
                ? ` · ${t.plazas(moto.plazas)}`
                : ''}
            </Text>
            {moto?.placa ? (
              <Text style={{ fontWeight: '700', color: C.secundario, letterSpacing: 1 }}>
                {t.placa}: {moto.placa}
              </Text>
            ) : null}
          </View>
        </Tarjeta>
      ) : null}

      {/* C-ENVIOS: la tarjeta del paquete con el PIN para quien recibe se ve SIEMPRE, también mientras
          busca (quien envía se lo pasa a quien recibe). «Qué envías» le suma el tamaño y el valor. */}
      {paquete ? (
        <Tarjeta>
          <Text style={{ fontWeight: '700', color: C.secundario }}>
            {paquete.descripcion} · {t.paraQuien} {paquete.destinatario}
          </Text>
          {verPaquete ? (
            <View testID="envio-detalle" style={{ marginTop: 6, gap: 2 }}>
              {paquete.tamano ? (
                <Text style={{ color: '#666B73' }}>
                  {base.paqueteTamano}:{' '}
                  {new Map(Object.entries(base.tamanos)).get(paquete.tamano) ?? paquete.tamano}
                </Text>
              ) : null}
              <Text style={{ color: '#666B73' }}>
                {base.paqueteValor}: {monto(paquete.valorDeclarado)}
              </Text>
            </View>
          ) : null}
          {paquete.pinEntrega ? (
            <>
              <Text style={{ marginTop: 6, color: '#666B73' }}>{t.pinEntrega}</Text>
              <Text
                testID="envio-pin"
                style={{ fontSize: 30, fontWeight: '700', letterSpacing: 8, color: C.secundario }}
              >
                {paquete.pinEntrega}
              </Text>
              <Text style={{ color: '#666B73', fontSize: 12 }}>{t.pinEntregaAyuda}</Text>
              <Boton
                texto={t.compartirPin}
                tipo="borde"
                testID="envio-compartir-pin"
                alTocar={() =>
                  void Share.share({ message: t.mensajePin(paquete.pinEntrega ?? '') }).catch(
                    () => undefined,
                  )
                }
              />
            </>
          ) : paquete.entregadoEn ? (
            <Text testID="envio-entregado" style={{ marginTop: 6, color: '#666B73' }}>
              {t.entregadoEl(
                new Date(paquete.entregadoEn).toLocaleString(idioma === 'en' ? 'en-US' : 'es', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }),
              )}
            </Text>
          ) : null}
        </Tarjeta>
      ) : null}
      {viaje.espera && viaje.estado === 'conductor_llego' && !llegadaLejos ? (
        <CuentaEspera espera={viaje.espera} t={t} monto={monto} />
      ) : null}
      {llegadaLejos ? (
        // C-LLEGUE-LEJOS-HONESTO: ni «llegó» ni «se está cobrando la espera» con el conductor lejos.
        <Tarjeta>
          <View testID="viaje-llegada-lejos" style={{ gap: 8, alignItems: 'center' }}>
            <Text style={{ fontWeight: '700', fontSize: 16, color: C.secundario }}>
              {llegadaLejos.metros != null
                ? t.llegoLejosDistancia(textoDistancia(llegadaLejos.metros, idioma))
                : t.llegoLejosSinDato}
            </Text>
            <Text style={{ color: '#666B73', textAlign: 'center' }}>{t.llegoLejosAyuda}</Text>
            <Boton
              texto={t.yaLoVeo}
              alTocar={() => void confirmarLlegada()}
              cargando={confirmando}
              testID="viaje-ya-lo-veo"
            />
          </View>
        </Tarjeta>
      ) : null}
      {viaje.recogidaReal && ['asignado', 'conductor_llego'].includes(viaje.estado) ? (
        // C-PIN-MATA-MAPA: el conductor está con el pasajero a más de 1 km del punto: el precio
        // desde aquí (con la misma tarifa) se acepta antes de empezar, como en Uber y DiDi.
        <Tarjeta>
          <View testID="viaje-recogida-real" style={{ gap: 8 }}>
            <Text style={{ fontWeight: '700', fontSize: 16, color: C.secundario }}>
              {t.recogidaRealTitulo}
            </Text>
            <Text style={{ color: '#666B73' }}>
              {t.recogidaRealTexto(
                `${(viaje.recogidaReal.distanciaM / 1000).toLocaleString(idioma === 'en' ? 'en-US' : 'es', { maximumFractionDigits: 1 })} km`,
                monto(viaje.recogidaReal.totalActual),
                monto(viaje.recogidaReal.totalNuevo),
              )}
            </Text>
            <Boton
              texto={t.aceptarPrecio}
              alTocar={() => void responderRecogidaReal(true)}
              cargando={respondiendo}
              testID="viaje-recogida-real-aceptar"
            />
            <Boton
              tipo="terciario"
              texto={t.rechazarPrecio}
              alTocar={() => void responderRecogidaReal(false)}
              testID="viaje-recogida-real-rechazar"
            />
          </View>
        </Tarjeta>
      ) : null}
      {viaje.pin && viaje.estado !== 'buscando' ? (
        <Tarjeta>
          <View testID="viaje-codigo" style={{ alignItems: 'center', gap: 4 }}>
            <Text style={{ color: '#666B73', fontWeight: '700' }}>
              {tercero ? tpo.codigoDe(tercero) : t.pinTitulo}
            </Text>
            <Text
              style={{ fontSize: 40, fontWeight: '700', letterSpacing: 10, color: C.secundario }}
            >
              {viaje.pin}
            </Text>
            <Text style={{ color: '#666B73', textAlign: 'center' }}>
              {!tercero
                ? t.codigoAyuda
                : viaje.paraOtro?.conCelular
                  ? tpo.codigoAyudaConCel(tercero)
                  : tpo.codigoAyudaSinCel(tercero)}
            </Text>
            {/* C-PIN-CON-SALIDA: si el código no coincidió, el pasajero confirma con un toque. */}
            {viaje.abordajeConfirmado ? (
              <Text
                testID="viaje-abordaje-confirmado"
                style={{ color: '#1E7F43', textAlign: 'center', fontWeight: '700', marginTop: 6 }}
              >
                {t.abordajeConfirmado}
              </Text>
            ) : (viaje.codigoNoCoincide ?? 0) > 0 ? (
              <View
                testID="viaje-codigo-no-coincide"
                style={{ alignSelf: 'stretch', gap: 8, marginTop: 8 }}
              >
                <Text style={{ color: C.texto, textAlign: 'center', fontWeight: '700' }}>
                  {t.codigoNoCoincide}
                </Text>
                <Boton
                  texto={t.yaEstoyConMiConductor}
                  icono="checkmark-circle-outline"
                  cargando={confirmandoAbordaje}
                  alTocar={() => void confirmarAbordaje()}
                  testID="viaje-confirmar-abordaje"
                />
              </View>
            ) : null}
            {!tercero && ['asignado', 'conductor_llego'].includes(viaje.estado) ? (
              <>
                <Text
                  testID="viaje-pin-lejos"
                  style={{ color: '#666B73', textAlign: 'center', fontSize: 12, marginTop: 4 }}
                >
                  {t.pinLejosAyuda}
                </Text>
              </>
            ) : null}
          </View>
        </Tarjeta>
      ) : null}
      {/* C-PIN-MATA-MAPA: un toque avisa al conductor (aviso de la app, sin SMS). C-VIAJE-SIN-PIN:
          va aparte del código, porque la mayoría de los viajes ya no lleva código. */}
      {!tercero && ['asignado', 'conductor_llego'].includes(viaje.estado) ? (
        <Tarjeta>
          <View testID="viaje-avisar-conductor" style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
              <View style={{ flex: 1 }}>
                <Boton
                  tipo="terciario"
                  icono="walk-outline"
                  texto={t.voyEntrada}
                  alTocar={() => void avisarConductor('voy_a_la_entrada')}
                  testID="viaje-voy-entrada"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Boton
                  tipo="terciario"
                  icono="location-outline"
                  texto={t.estoyAfuera}
                  alTocar={() => void avisarConductor('afuera')}
                  testID="viaje-estoy-afuera"
                />
              </View>
            </View>
            {avisoListo ? (
              <Text
                testID="viaje-aviso-enviado"
                style={{ color: '#1E7F43', fontSize: 12, textAlign: 'center' }}
              >
                {t.avisoEnviado}
              </Text>
            ) : null}
          </View>
        </Tarjeta>
      ) : null}
      {/* C-VIAJE-SIN-PIN (21 dic 2026): el viaje empezó sin código; si el pasajero no va en el
          vehículo, lo avisa con un toque y el viaje va a revisión del equipo. En un viaje para otra
          persona lo avisa quien lo pidió (26 dic 2026). */}
      {confirmarViaje ? (
        // C-INICIO-IMPOSIBLE-DE-OLVIDAR: el conductor inició a más de 1 km. Sin el «sí» del pasajero, el
        // cobro del viaje espera la revisión del equipo.
        <Tarjeta>
          <View testID="viaje-confirmar-viaje" style={{ gap: 8 }}>
            <Text style={{ fontWeight: '700', fontSize: 16, color: C.secundario }}>
              {tercero ? tpo.vaEnElViaje(tercero) : t.vasEnElViaje}
            </Text>
            <Text style={{ color: '#666B73' }}>
              {tercero
                ? tpo.vaEnElViajeTexto(tercero, textoDistancia(confirmarViaje.distanciaM, idioma))
                : t.vasEnElViajeTexto(textoDistancia(confirmarViaje.distanciaM, idioma))}
            </Text>
            <Boton
              texto={tercero ? tpo.vaEnElViajeSi(tercero) : t.vasEnElViajeSi}
              alTocar={() => void responderRecogidaReal(true)}
              cargando={respondiendo}
              testID="viaje-confirmar-viaje-si"
            />
            <Boton
              tipo="terciario"
              icono="alert-circle-outline"
              texto={tercero ? tpo.noAbordoBoton : t.noAbordoBoton}
              alTocar={() => void reportarNoAbordo()}
              cargando={reportandoNoAbordo}
              testID="viaje-confirmar-viaje-no"
            />
          </View>
        </Tarjeta>
      ) : ['en_curso', 'terminado'].includes(viaje.estado) && viaje.noAbordo?.puede ? (
        <Tarjeta>
          {viaje.noAbordo.reportado || noAbordoListo ? (
            <Text testID="viaje-no-abordo-listo" style={{ color: C.secundario, fontWeight: '700' }}>
              {t.noAbordoListo}
            </Text>
          ) : (
            <View testID="viaje-no-abordo" style={{ gap: 6 }}>
              <Text style={{ color: C.secundario, fontWeight: '700' }}>
                {tercero ? tpo.noAbordoTitulo(tercero) : t.noAbordoTitulo}
              </Text>
              <Text style={{ color: '#666B73' }}>{t.noAbordoAyuda}</Text>
              <Boton
                tipo="terciario"
                icono="alert-circle-outline"
                texto={tercero ? tpo.noAbordoBoton : t.noAbordoBoton}
                cargando={reportandoNoAbordo}
                alTocar={() => void reportarNoAbordo()}
                testID="viaje-no-abordo-boton"
              />
            </View>
          )}
        </Tarjeta>
      ) : null}

      {viaje.pagoMovil?.datos ? (
        <Tarjeta>
          <View testID="viaje-pago-movil" style={{ gap: 2 }}>
            <Text style={{ color: '#666B73', fontWeight: '700' }}>
              {medioCelular ? t.celularDatos(medioCelular) : t.pagoMovilDatos}
            </Text>
            {viaje.pagoMovil.datos.banco ? (
              <Text style={{ color: C.secundario }}>{viaje.pagoMovil.datos.banco}</Text>
            ) : null}
            {viaje.pagoMovil.datos.titular ? (
              <Text style={{ color: C.secundario }}>{viaje.pagoMovil.datos.titular}</Text>
            ) : null}
            <Text selectable style={{ fontWeight: '700', color: C.secundario }}>
              {viaje.pagoMovil.datos.identificador}
            </Text>
            {medioCelular &&
            viaje.pagoMovil.datos.tipo &&
            viaje.pagoMovil.datos.tipo !== viaje.metodoPago ? (
              <Text testID="viaje-otra-billetera" style={{ color: '#666B73', fontSize: 12 }}>
                {t.celularOtraBilletera(
                  nombreFormaPago(viaje.pagoMovil.datos.tipo, idioma),
                  medioCelular,
                )}
              </Text>
            ) : null}
            {viaje.pagoMovil.confirmado === 'recibido' ? (
              <Text style={{ color: '#0D7A3A', fontWeight: '700' }}>{t.pagoMovilConfirmado}</Text>
            ) : viaje.pagoMovil.confirmado === 'no_recibido' ? (
              <Text style={{ color: C.primario }}>{t.pagoMovilNoLlego}</Text>
            ) : (
              <Text style={{ color: '#666B73', fontSize: 12 }}>
                {medioCelular ? t.celularEnviar : t.pagoMovilEnviar}
              </Text>
            )}
          </View>
        </Tarjeta>
      ) : null}

      {/* C-MOVER-RECOGIDA: mientras busca conductor también se puede mover la recogida. */}
      {buscando && viaje.recogida?.movible ? (
        <Tarjeta>
          <Text style={{ color: '#666B73', fontSize: 12 }}>{t.etiquetaRecogida}</Text>
          <Text style={{ fontWeight: '700', color: C.secundario }}>{viaje.origen.direccion}</Text>
          <MoverRecogida
            viajeId={viaje.id}
            recogida={viaje.origen}
            permitido={viaje.recogida}
            alMover={alCambiar}
          />
        </Tarjeta>
      ) : null}
      {/* C-CAMBIAR-DESTINO: mientras busca conductor, el destino y «Cambiar destino» en su tarjeta. */}
      {buscando && !esServicioDeEnvio(viaje.servicio) ? (
        <CambiarDestino
          viajeId={viaje.id}
          destino={viaje.destino}
          puedeCambiar={puedeCambiarDestino}
          conParadas={(viaje.paradas ?? []).some((p) => p.estado !== 'visitada')}
          cerca={{ lat: viaje.destino.lat, lng: viaje.destino.lng }}
          alCambiar={alCambiar}
        />
      ) : null}
      {buscando ? (
        // Fase cero: «Parada» (o «Qué envías» en un envío) y «Compartir», lado a lado.
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {esEnvio ? (
            <View style={{ flex: 1 }}>
              <Boton
                tipo="terciario"
                icono="cube-outline"
                texto={te.queEnvias}
                alTocar={() => setVerPaquete((x) => !x)}
                testID="buscando-que-envias"
              />
            </View>
          ) : viaje.estado === 'buscando' &&
            (viaje.paradasMaximas ?? 0) > 0 &&
            !viaje.precioZona ? (
            <View style={{ flex: 1 }}>
              <Boton
                tipo="terciario"
                icono="add"
                texto={te.parada}
                alTocar={() => setAbrirParadas((n) => n + 1)}
                testID="buscando-parada"
              />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <Boton
              tipo="terciario"
              icono="share-social-outline"
              texto={te.compartir}
              alTocar={() => void compartir()}
              testID="buscando-compartir"
            />
          </View>
        </View>
      ) : (
        <Tarjeta>
          <Text style={{ color: '#666B73', fontSize: 12 }}>{t.etiquetaRecogida}</Text>
          <Text style={{ fontWeight: '700', color: C.secundario }}>{viaje.origen.direccion}</Text>
          {/* C-MOVER-RECOGIDA: «Mover el punto de recogida», como «Edit pickup» de Uber. */}
          <MoverRecogida
            viajeId={viaje.id}
            recogida={viaje.origen}
            permitido={viaje.recogida ?? null}
            alMover={alCambiar}
          />
          {/* C-FOTOS-PUBLICAS: «Así se ve el lugar» si la recogida o el destino es un lugar propio medido. */}
          {viaje.estado === 'asignado' || viaje.estado === 'conductor_llego' ? (
            <AsiSeVeElLugar punto={viaje.origen} idioma={idioma} testID="asi-se-ve-recogida" />
          ) : null}
          <Text style={{ color: '#666B73', fontSize: 12, marginTop: 8 }}>{t.etiquetaDestino}</Text>
          <Text style={{ fontWeight: '700', color: C.secundario }}>{viaje.destino.direccion}</Text>
          {viaje.estado !== 'terminado' ? (
            <AsiSeVeElLugar punto={viaje.destino} idioma={idioma} testID="asi-se-ve-destino" />
          ) : null}
          {/* C-CAMBIAR-DESTINO: «Cambiar destino» junto al destino, como «Edit» en Uber. */}
          {!FINALES.has(viaje.estado) && !esServicioDeEnvio(viaje.servicio) ? (
            <CambiarDestino
              viajeId={viaje.id}
              destino={viaje.destino}
              puedeCambiar={puedeCambiarDestino}
              conParadas={(viaje.paradas ?? []).some((p) => p.estado !== 'visitada')}
              cerca={{ lat: viaje.destino.lat, lng: viaje.destino.lng }}
              alCambiar={alCambiar}
              enLinea
            />
          ) : null}
          {/* C-PRECIO-CON-REGALO: el precio tachado, el regalo en verde y lo que se paga de verdad. */}
          <PrecioDelViaje
            etiqueta={
              viaje.estado === 'terminado'
                ? viaje.metodoPago === 'tarjeta'
                  ? t.pagadoTarjeta
                  : viaje.metodoPago === 'pago_movil'
                    ? t.pagoMovil
                    : medioCelular
                      ? t.celularPagado(medioCelular)
                      : t.pagaEfectivo
                : t.precioFijo
            }
            total={viaje.total}
            regalo={viaje.regalo}
            saldo={viaje.saldoDivoox ?? 0}
            saldoDevuelto={viaje.saldoDevuelto ?? null}
            moneda={viaje.moneda ?? 'USD'}
            idioma={idioma}
          />
          {(viaje.tarifaServicio ?? 0) > 0 ? (
            // C-QUIEN-PAGA-VIAJES: la tarifa de servicio de Divoox, a la vista (ya va en el total).
            <Text testID="viaje-tarifa-servicio" style={{ color: '#666B73', fontSize: 13 }}>
              {t.tarifaServicio}: {monto(viaje.tarifaServicio ?? 0)}
            </Text>
          ) : null}
          {viaje.dividido && viaje.partes?.pagoMovil && viaje.partes.efectivo ? (
            // C-PAGO-DIVIDIDO: las dos partes, cada una con sus bolívares; la de Pago Móvil se copia.
            <View testID="viaje-pago-dividido" style={{ gap: 8 }}>
              <MontoEnMano
                testID="viaje-parte-pago-movil"
                monto={viaje.partes.pagoMovil}
                idioma={idioma === 'en' ? 'en' : 'es'}
                quien="pasajero"
                etiqueta={t.pagasPorPagoMovil}
                copiable={viaje.estado !== 'terminado'}
              />
              <MontoEnMano
                testID="viaje-parte-efectivo"
                monto={viaje.partes.efectivo}
                idioma={idioma === 'en' ? 'en' : 'es'}
                quien="pasajero"
                etiqueta={t.pagasEnEfectivo}
              />
            </View>
          ) : viaje.enMano ? (
            <MontoEnMano
              testID="viaje-precio-bs"
              monto={viaje.enMano}
              idioma={idioma === 'en' ? 'en' : 'es'}
              quien="pasajero"
              etiqueta={viaje.estado === 'terminado' ? t.pagasteEnMano : t.pagasEnMano}
              copiable={esPagoACelular(viaje.metodoPago) && viaje.estado !== 'terminado'}
            />
          ) : viaje.referencia ? (
            <Text testID="viaje-precio-bs" style={{ color: '#666B73' }}>
              {textoReferencia(viaje.referencia, idioma)}
            </Text>
          ) : null}
        </Tarjeta>
      )}

      {conConductor ? (
        <View style={{ gap: 8 }}>
          <Boton texto={t.compartir} alTocar={() => void compartir()} secundario />
          <Boton texto={t.emergencia} alTocar={() => void emergencia()} />
          <Text style={{ color: '#666B73', fontSize: 12, textAlign: 'center' }}>
            {t.emergenciaAyuda}
          </Text>
          {panico ? (
            <PreguntaPanico
              idioma={idioma}
              numero={panico.numero}
              responder={(respuesta) =>
                api.pedir('POST', `/datos/viajes/${viaje.id}/emergencia/${panico.id}/respuesta`, {
                  respuesta,
                })
              }
              alCerrar={() => setPanico(null)}
            />
          ) : null}
        </View>
      ) : null}
      {cargoCobrado ? (
        <Text style={{ color: '#666B73' }} testID="viaje-cargo-cobrado">
          {pagadoConSaldo
            ? t.cargoConSaldo(monto(cargoCobrado))
            : t.cargoPendiente(monto(cargoCobrado))}
        </Text>
      ) : null}
      {strikes > 0 ? (
        <Text style={{ color: C.secundario, fontWeight: '700' }} testID="viaje-aviso-strikes">
          {t.avisoStrikes(strikes)}
        </Text>
      ) : null}
      {viaje.cancelacion ? (
        <>
          {/* C-ESPERA-PUNTOS: mientras busca (sin cargo), «Cancelar» es discreto y antes de cancelar
              pregunta «¡Ya casi! No te vayas». Con conductor asignado, el botón de siempre. */}
          {buscando && viaje.cancelacion.cargo === 0 ? (
            <>
              <CancelarDiscreto
                idioma={idioma}
                texto={paquete ? t.cancelarEnvio : t.cancelar}
                alTocar={() => setNoTeVayas(true)}
              />
              <VentanaNoTeVayas
                visible={noTeVayas}
                segundos={segundosEspera}
                regla={viaje.esperaPuntos?.regla}
                conPuntos={conPuntos}
                idioma={idioma}
                cancelando={cancelando}
                alSeguir={() => setNoTeVayas(false)}
                alCancelar={() => {
                  void cancelar().finally(() => setNoTeVayas(false));
                }}
              />
            </>
          ) : (
            <Boton
              texto={paquete ? t.cancelarEnvio : t.cancelar}
              alTocar={() => void cancelar()}
              cargando={cancelando}
              tipo="borde"
            />
          )}
          {/* Fase cero: la nota va debajo del botón, chica y en gris. */}
          <Text style={[LETRA.pequeno, { textAlign: 'center', marginTop: -4 }]}>
            {viaje.cancelacion.cargo === 0
              ? buscando
                ? te.cancelarNota
                : t.cancelarGratis
              : t.cancelarCargoKm(monto(viaje.cancelacion.cargo), viaje.cancelacion.km ?? 0)}
          </Text>
          {confirmarCancelar && viaje.cancelacion.cargo > 0 ? (
            <Tarjeta>
              <View style={{ gap: 8 }} testID="viaje-confirmar-cancelar">
                <Text style={{ fontWeight: '700', color: C.secundario }}>
                  {t.cancelarCargoKm(monto(viaje.cancelacion.cargo), viaje.cancelacion.km ?? 0)}
                </Text>
                <Text style={{ color: '#666B73' }}>{t.cancelarParaQuien}</Text>
                <Boton
                  texto={t.cancelarConfirmar(monto(viaje.cancelacion.cargo))}
                  alTocar={() => void cancelar()}
                  cargando={cancelando}
                />
                <Boton
                  texto={t.cancelarSeguir}
                  secundario
                  alTocar={() => setConfirmarCancelar(false)}
                />
              </View>
            </Tarjeta>
          ) : null}
        </>
      ) : null}
      {viaje.estado === 'terminado' && !calificado ? (
        <Tarjeta>
          <View testID="viaje-calificar" style={{ gap: 8 }}>
            <Text style={{ fontWeight: '700', fontSize: 18, color: C.secundario }}>
              {tercero && chofer ? tpo.calificar(tercero, chofer) : t.calificar}
            </Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable
                  style={{ flexShrink: 1 }}
                  key={n}
                  onPress={() => setEstrellas(n)}
                  accessibilityRole="button"
                  accessibilityLabel={`${n} ${t.estrella}`}
                  accessibilityState={{ selected: estrellas === n }}
                  testID={`estrella-${n}`}
                >
                  <Text style={{ fontSize: 34, color: n <= estrellas ? C.exito : '#C9CED6' }}>
                    ★
                  </Text>
                </Pressable>
              ))}
            </View>
            <Campo etiqueta={t.comentario} value={comentario} onChangeText={setComentario} />
            {estrellas ? (
              <Boton texto={t.enviarCalificacion} alTocar={() => void calificar()} exito />
            ) : null}
          </View>
        </Tarjeta>
      ) : null}
      {calificado ? <Text style={{ color: C.exito, fontWeight: '700' }}>{t.gracias}</Text> : null}
      {/* C-RECIBO-VIAJE: «¿Quieres tu recibo?» (por correo o no, gracias; se puede recordar). */}
      {viaje.estado === 'terminado' ? <PreguntaRecibo viajeId={viaje.id} /> : null}
      {/* C-ESPERA-PUNTOS: al terminar, los puntos que ganó por esperar. */}
      {viaje.estado === 'terminado' && (viaje.esperaPuntos?.ganados ?? 0) > 0 ? (
        <Text testID="viaje-puntos-ganados" style={{ color: C.exito, fontWeight: '700' }}>
          {enIdioma(TEXTOS_ESPERA_PUNTOS, idioma).ganaste(viaje.esperaPuntos?.ganados ?? 0)}
        </Text>
      ) : null}
      {viaje.estado === 'terminado' && viaje.metodoPago === 'tarjeta' ? (
        <Tarjeta>
          {propina ? (
            <Text style={{ color: C.exito, fontWeight: '700' }}>
              {t.propinaGracias} {monto(propina)}
            </Text>
          ) : (
            <View testID="viaje-propina" style={{ gap: 8 }}>
              <Text style={{ fontWeight: '700', color: C.secundario }}>{t.propinaTitulo}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {[100, 200, 500].map((c) => (
                  <View key={c} style={{ flex: 1 }}>
                    <Boton texto={monto(c)} alTocar={() => void darPropina(c)} secundario />
                  </View>
                ))}
              </View>
            </View>
          )}
        </Tarjeta>
      ) : null}
      {/* C-VIAJE-PROPINA-MANO: con efectivo o pago móvil la propina se da en mano (inDrive, Ridery);
          la app no la cobra, pero lo dice en vez de callarse. */}
      {viaje.estado === 'terminado' && viaje.metodoPago !== 'tarjeta' ? (
        <Text testID="viaje-propina-mano" style={{ color: '#666B73' }}>
          {t.propinaEnMano}
        </Text>
      ) : null}
      {/* C-FOTO-RECOGIDA: salió de un punto suelto; se le ofrece guardarlo como dirección. */}
      <GuardarPuntoDeRecogida viaje={viaje} />
      {FINALES.has(viaje.estado) ? (
        <Boton texto={t.otraVez} alTocar={alTerminar} exito={viaje.estado === 'terminado'} />
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
          {error}
        </Text>
      ) : null}
      {/* C-MARCA-DE-AGUA: esta pantalla se captura y se pasa; toda captura lleva el isotipo. */}
      <MarcaDeAgua testID="viaje-marca-de-agua" />
    </View>
  );
}

const es = {
  lista: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: COLOR.borde,
    borderRadius: 12,
  },
  fila: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 12,
    paddingHorizontal: 14,
    minHeight: 50,
    borderBottomWidth: 1,
    borderBottomColor: COLOR.borde,
  },
  filaTexto: { flex: 1, fontSize: 14.5, fontFamily: 'Montserrat_500Medium', color: COLOR.texto },
  recogida: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 3,
    borderColor: COLOR.negro,
    backgroundColor: COLOR.blanco,
  },
  destino: { width: 14, height: 14, borderRadius: 3, backgroundColor: COLOR.marca },
};
