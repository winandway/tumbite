import { ConfirmarCancelar } from './ConfirmarCancelar';
import { PedirCancelacion } from './PedirCancelacion';
import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  Switch,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import sonidoAlarma from '../assets/sonidos/alarma.wav';
import { useKeepAwake } from 'expo-keep-awake';
import { FaltaTienda } from './FaltaTienda';
import { imprimirComanda, useComandaAlAceptar } from './comanda';
import { PesoReal } from './PesoReal';
import { CuentaCobroRestaurante, PagoComidaPedido, SaldoRestaurante } from './PagoComidaRest';
import {
  ErrorApi,
  type Idioma,
  type Restaurante,
  TEXTOS_PAGO_COMIDA_RESTAURANTE,
  textosPagoParaComercio,
  enIdioma,
  formatearMonto,
  type RepartidorEnPedido,
  avisoLlegada,
  fotoSinConfirmar,
  lineaRepartidor,
  notaSustitucion,
  deSqlUtc,
  puedeMarcarFalta,
  textoFranja,
  textoLinea,
  type OpcionElegida,
  type Plato,
  pendientesActivacion,
  textoActivacion,
  OPCIONES_COCINA_OCUPADA,
  type OpcionMas,
  ESPERA_MAXIMA_CRITICA_MS,
  type AlcanceCarga,
  type RespuestaPreguntaCorta,
  crearPreguntaCorta,
  type VistaPagoComida,
  conMenu,
  palabrasComercio,
  textosRecarga,
} from '@tumbite/compartido';
import {
  C,
  CodigoQR,
  FotoPedido,
  FotosDelPedido,
  ParadasRecarga,
  OpcionesCuenta,
  Pantalla,
  TarjetaAvisosWeb,
  AvisoActivarAvisos,
  e,
  urlFoto,
  useSesion,
  Text,
  useSondeo,
} from '@tumbite/movil';
import { Estadisticas } from './Estadisticas';
import { MiMenu } from './MiMenu';
import { Catalogo } from './Catalogo';
import { AltaRapida } from './AltaRapida';
import { RegaloComercio } from './RegaloComercio';
import { Asistente } from './Asistente';
import { type PasoAsistente, pasoDeFalta, primerPasoPendiente } from './asistenteLogica';
import { Mas } from './Mas';
import { PantallaMas } from './MasPantallas';
import { Promociones } from './Promociones';
import { Resenas } from './Resenas';
import { Horario } from './Horario';
import type { Pestana } from './piezas/recursos';
import { textosRest } from './piezas/textos';
import {
  BarraInferior,
  BotonGrande,
  Cabecera,
  CabeceraInterna,
  Insignia,
  Pasos,
  Pildora,
  Tarjeta,
} from './piezas/ui';
import { COLOR_TEXTO_DE_FONDO } from '@tumbite/movil';

type Pedido = {
  /** C-AGUA-RECARGA: recarga de agua (los vacíos llegan con el repartidor y se devuelven llenos). */
  recarga?: {
    botellones: number;
    etapa: string;
    fotoVacios: boolean;
    vaciosEn: string | null;
  } | null;
  /** C-CANCELAR-LISTO: estado de la última solicitud de cancelación a soporte, si hubo. */
  cancelacion?: 'pendiente' | 'aprobada' | 'rechazada' | null;
  /** C-PEDIDO-PRUEBA: pedido ficticio para practicar (sin cobro ni repartidor). */
  prueba?: boolean;
  /** C-PEDIDO-PROGRAMADO: inicio de la franja (UTC) o null. */
  programadoPara?: string | null;
  id: string;
  estado: string;
  entrega?: 'puerta' | 'mano' | 'recoger';
  requiereEdad?: boolean;
  /** Fase 2 · cobro directo: el cliente le paga al repartidor y él paga en el local. */
  metodoPago?: 'tarjeta' | 'efectivo' | 'transferencia_repartidor';
  /** C-COMIDA-PAGO-RESTAURANTE: el cliente le paga la comida directo al restaurante. */
  pagoComida?: VistaPagoComida | null;
  total: number;
  subtotal: number;
  /** C-MONEDA-RECORRIDO: la moneda del pedido. */
  moneda?: string;
  notas: string;
  /** C-ALERGIAS: pedido de alergias del cliente (se muestra resaltado). */
  alergias?: string;
  creadoEn: string;
  aceptadoEn?: string | null;
  tiempoPrepMin: number | null;
  fotoRecogida?: { tomadaEn: string; confirmadaEn: string | null } | null;
  fotoEntrega?: { tomadaEn: string } | null;
  entregadoComo?: string | null;
  repartidor?: RepartidorEnPedido | null;
  ajuste?: {
    platoId: string;
    nombreEs: string;
    nombreEn: string;
    estado: 'pendiente' | 'quitado' | 'cancelado';
    devolucion: number | null;
    creadoEn: string;
  } | null;
  lineas: {
    platoId: string;
    nombreEs: string;
    nombreEn: string;
    cantidad: number;
    precioCentavos?: number;
    opciones?: OpcionElegida[];
    sustitucion?: string;
    reemplazo?: { nombreEs?: string; nombreEn?: string } | null;
    pesable?: boolean;
    unidadPeso?: string | null;
    pesoEstimado?: number | null;
    pesoReal?: number;
  }[];
};

const T = {
  es: {
    programado: 'Programado',
    titulo: 'Pedidos',
    nuevos: 'Nuevos',
    preparando: 'Preparando',
    listos: 'Listos para recoger',
    camino: 'En camino',
    esperandoFoto: 'Esperando que el repartidor tome la foto del pedido en su app.',
    sinConfirmar: 'La foto lleva más de 2 minutos sin confirmar. El repartidor te está esperando.',
    faltaPlato: '¿Te falta un plato? Tócalo:',
    esperandoCliente:
      'Avisamos al cliente que no tienes «{plato}». Esperando su respuesta (máximo 5 minutos)…',
    quitado: 'El cliente quitó «{plato}». Prepara el resto.',
    masTiempo: '+5 min',
    qrAyuda:
      'Muéstrale este código al repartidor: lo escanea desde su app y así confirma que es su pedido.',
    verificado:
      'Código verificado por el repartidor. Cuando tome la foto de la bolsa, el pedido sale solo.',
    confirmarRecogida: 'Confirmar: se lo entregué al repartidor',
    ayudaConfirmar:
      'Foto que tomó el repartidor. Revisa que sea tu pedido y confirma: recién ahí sale en camino.',
    hechos: 'Hoy',
    aceptar: 'Aceptar',
    listo: '¡Listo!',
    minutos: 'min',
    rechazar: 'Cancelar pedido',
    pedirCancelacion: 'Pedir cancelación a soporte',
    cancelacionPendiente: 'Cancelación pedida: soporte la está revisando.',
    mas: 'Más opciones',
    abierto: 'Recibiendo pedidos',
    asistenteTitulo: 'Termina de preparar tu negocio',
    asistenteTexto:
      'Sube tus productos, tu foto de portada y tu horario, y enciende tu negocio. Son pocos minutos.',
    asistenteBoton: 'Seguir paso a paso',
    fueraHorario: 'Abierto, fuera de horario',
    cerrado: 'Cerrado',
    activacion: 'Para abrir te falta:',
    recoge: 'El cliente lo recoge en el local (sin repartidor)',
    pagoDirecto:
      'El repartidor paga este pedido en el mostrador (el cliente le paga a él al recibir). Entrégale el ticket.',
    pinCliente: 'PIN del cliente (4 dígitos, está en su app)',
    mayorEdad: 'Revisé el documento: mayor de 21',
    entregadoLocal: 'Entregado al cliente',
    abrir: 'Abrir',
    pausar: 'Pausar',
    vacio: 'Sin pedidos por ahora. La alarma sonará cuando entre uno.',
    pruebaBoton: 'Enviar un pedido de prueba',
    pruebaAyuda:
      'Te llega un pedido ficticio con platos de tu menú para practicar. No se cobra, no sale repartidor y no cuenta en tus ventas.',
    pruebaInsignia: 'PRUEBA',
    pruebaListo:
      'Así se ve un pedido listo. En uno real, aquí llega el repartidor a recogerlo; en la prueba no sale nadie.',
    pruebaTerminar: 'Terminar la prueba',
    notas: 'Notas',
    alergias: 'ALERGIA',
    pedido: 'Pedido',
    estados: { entregado: 'Entregado', cancelado: 'Cancelado' } as Record<string, string>,
    altaTitulo: 'Tu negocio en un minuto',
    tiempo: '¿En cuánto estará listo?',
    sugerido: 'sugerido',
    cocina: 'Cocina ocupada',
    cocinaAyuda: 'Suma minutos al tiempo sugerido de los pedidos nuevos.',
    imprimir: 'Imprimir comanda',
    imprimirAlAceptar: 'Imprimir la comanda al aceptar',
    imprimirAyuda:
      'Cada pedido que aceptes (también los que se aceptan solos) sale por la impresora de este equipo. Se guarda en este equipo.',
    aceptarSolo: 'Aceptar pedidos automáticamente',
    aceptarSoloAyuda:
      'Los pedidos nuevos se aceptan solos con el tiempo sugerido y el repartidor sale enseguida. Igual suena la alarma.',
    normal: 'Normal',
  },
  en: {
    programado: 'Scheduled',
    titulo: 'Orders',
    nuevos: 'New',
    preparando: 'Preparing',
    listos: 'Ready for pickup',
    camino: 'On the way',
    esperandoFoto: 'Waiting for the driver to take a photo of the order in their app.',
    sinConfirmar: 'The photo has been waiting over 2 minutes. The driver is waiting on you.',
    faltaPlato: 'Out of an item? Tap it:',
    esperandoCliente:
      'We told the customer you’re out of “{plato}”. Waiting for their answer (up to 5 minutes)…',
    quitado: 'The customer removed “{plato}”. Prepare the rest.',
    masTiempo: '+5 min',
    qrAyuda:
      'Show this code to the driver: they scan it from their app to confirm it’s their order.',
    verificado:
      'Code verified by the driver. Once they photograph the bag, the order goes out on its own.',
    confirmarRecogida: 'Confirm: I handed it to the driver',
    ayudaConfirmar:
      'Photo taken by the driver. Check that it’s your order and confirm: only then does it go out.',
    hechos: 'Today',
    aceptar: 'Accept',
    listo: 'Ready!',
    minutos: 'min',
    rechazar: 'Cancel order',
    pedirCancelacion: 'Ask support to cancel',
    cancelacionPendiente: 'Cancellation requested: support is reviewing it.',
    mas: 'More options',
    abierto: 'Taking orders',
    asistenteTitulo: 'Finish setting up your business',
    asistenteTexto:
      'Add your items, your cover photo and your hours, then turn on your business. It takes a few minutes.',
    asistenteBoton: 'Continue step by step',
    fueraHorario: 'Open, outside hours',
    cerrado: 'Closed',
    activacion: 'To open, you still need:',
    recoge: 'Customer picks up in store (no driver)',
    pagoDirecto:
      'The driver pays this order at the counter (the customer pays them on delivery). Hand them the receipt.',
    pinCliente: 'Customer PIN (4 digits, in their app)',
    mayorEdad: 'I checked the ID: 21 or older',
    entregadoLocal: 'Handed to the customer',
    abrir: 'Open',
    pausar: 'Pause',
    vacio: 'No orders right now. The alarm will ring when one comes in.',
    pruebaBoton: 'Send a test order',
    pruebaAyuda:
      'You get a pretend order with items from your menu to practice. Nothing is charged, no driver is sent, and it doesn’t count in your sales.',
    pruebaInsignia: 'TEST',
    pruebaListo:
      'This is what a ready order looks like. On a real one, the driver comes to pick it up here; on a test order nobody is sent.',
    pruebaTerminar: 'Finish the test',
    notas: 'Notes',
    alergias: 'ALLERGY',
    pedido: 'Order',
    estados: { entregado: 'Delivered', cancelado: 'Canceled' } as Record<string, string>,
    altaTitulo: 'Your business in a minute',
    tiempo: 'Ready in how long?',
    sugerido: 'suggested',
    cocina: 'Busy kitchen',
    cocinaAyuda: 'Adds minutes to the suggested time for new orders.',
    imprimir: 'Print ticket',
    imprimirAlAceptar: 'Print the ticket when accepting',
    imprimirAyuda:
      'Every order you accept (including the ones accepted automatically) prints on this device’s printer. Saved on this device.',
    aceptarSolo: 'Accept orders automatically',
    aceptarSoloAyuda:
      'New orders are accepted with the suggested time and a driver is sent right away. The alarm still rings.',
    normal: 'Normal',
  },
};

const TIEMPOS = [10, 15, 20, 30, 45];

/**
 * Cobro directo (C-COBRO-DIRECTO-LOCAL): cuánto le cobra el restaurante al repartidor en el mostrador
 * y si el repartidor ya registró el pago. El restaurante lo confirma al entregarle la bolsa.
 */
function CobroAlRepartidor({
  api,
  idioma,
  pedidoId,
}: {
  api: ReturnType<typeof useSesion>['api'];
  idioma: Idioma;
  pedidoId: string;
}) {
  const t = enIdioma(TEXTOS_LOCAL, idioma);
  const [d, setD] = useState<{
    montoEsperado: number;
    moneda?: string;
    registrado: { montoPagado: number; importeTicket: number; metodo: string } | null;
  } | null>(null);
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const r = await api.pedir<NonNullable<typeof d>>(
          'GET',
          `/datos/restaurante/pedidos/${pedidoId}/pago-local`,
        );
        if (vivo) setD(r);
      } catch {
        // Sin dato no se inventa nada: queda el aviso general del pedido directo.
      }
    })();
    return () => {
      vivo = false;
    };
  }, [api, pedidoId]);
  if (!d) return null;
  return (
    <Text style={{ marginTop: 4, color: C.secundario, fontSize: 13 }} testID="cobro-al-repartidor">
      {t.cobra}{' '}
      <Text style={{ fontWeight: '800' }}>{formatearMonto(d.montoEsperado, d.moneda, idioma)}</Text>
      {' · '}
      {d.registrado
        ? t.registrado.replace(
            '{monto}',
            formatearMonto(d.registrado.montoPagado, d.moneda, idioma),
          )
        : t.sinRegistrar}
    </Text>
  );
}

const TEXTOS_LOCAL = {
  es: {
    cobra: 'Cobra al repartidor:',
    registrado: 'el repartidor registró que pagó {monto}',
    sinRegistrar: 'el repartidor todavía no registra el pago',
  },
  en: {
    cobra: 'Charge the driver:',
    registrado: 'the driver recorded paying {monto}',
    sinRegistrar: 'the driver hasn’t recorded the payment yet',
  },
};

export function Inicio() {
  useKeepAwake(); // La tablet del mostrador no se apaga mientras la app está abierta.
  const { api, idioma, cambiarIdioma } = useSesion();
  // C-COMIDA-PAGO-RESTAURANTE: en su país el cliente le paga la comida directo (lo dice su cuenta de cobro).
  const [pagoDirecto, setPagoDirecto] = useState(false);
  const t = enIdioma(T, idioma);
  const tr = textosRest(idioma);
  const ta = textosRecarga(idioma);
  const { width } = useWindowDimensions();
  const ancha = width >= 768;
  const [vista, setVista] = useState<Pestana>('inicio');
  // C-ASISTENTE-COMERCIO: el asistente paso a paso (productos, portada, horario y encender).
  const [asistente, setAsistente] = useState(false);
  const [pasoAsistente, setPasoAsistente] = useState<PasoAsistente>('productos');
  // C-APP-RESTAURANTE-PAR: pantalla abierta desde «Más» (reseñas u horario).
  const [pantallaMas, setPantallaMas] = useState<NonNullable<OpcionMas['pantalla']> | null>(null);
  const [detalleId, setDetalleId] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<'todos' | 'preparando' | 'listos' | 'completados'>('todos');
  const [platos, setPlatos] = useState<Plato[]>([]);
  // Minutos elegidos para aceptar cada pedido nuevo (por defecto, el sugerido).
  const [elegido, setElegido] = useState<Record<string, number>>({});
  const [faltaDe, setFaltaDe] = useState<string | null>(null);
  // Reloj de la pantalla: los tiempos de espera y de cocina avanzan cada segundo.
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const r = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(r);
  }, []);
  const alarma = useAudioPlayer(sonidoAlarma);
  const estadoAlarma = useAudioPlayerStatus(alarma);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [cocina, setCocina] = useState({ prepSugerida: 20, cocinaOcupada: 0 });
  const [rest, setRest] = useState<Restaurante | null | undefined>(undefined);
  const [error, setError] = useState('');
  // C-TOQUE-ESTABLE: el error de la consulta de fondo va aparte; si no, cada consulta (cada pocos
  // segundos) borraba el de la acción («El PIN no es correcto») antes de que se pudiera leer.
  const [errorCarga, setErrorCarga] = useState('');
  const [menuDe, setMenuDe] = useState<string | null>(null);
  // C-CANCELAR-LISTO: el pedido listo cuya cancelación se está pidiendo a soporte.
  const [cancelando, setCancelando] = useState<string | null>(null);
  // C-CANCELAR-CON-SEGUNDA-PANTALLA: el pedido que espera el «¿seguro?» antes de cancelarse.
  const [porCancelar, setPorCancelar] = useState<string | null>(null);
  const [pinLocal, setPinLocal] = useState('');
  // C-AGUA-RECARGA: el motivo cuando la recargadora no pudo llenar los botellones.
  const [motivoSinRecarga, setMotivoSinRecarga] = useState('');
  const [pidiendoMotivo, setPidiendoMotivo] = useState(false);
  // C-COMANDA-APP: imprimir la comanda al aceptar (preferencia de este equipo).
  const [comandaAlAceptar, setComandaAlAceptar] = useComandaAlAceptar();
  const imprimir = useCallback(
    (p: Pedido) =>
      imprimirComanda(p, rest?.nombre ?? '', idioma === 'en' ? 'en' : 'es').catch((x: unknown) =>
        setError(x instanceof Error ? x.message : String(x)),
      ),
    [rest?.nombre, idioma],
  );
  const [edadLocal, setEdadLocal] = useState(false);

  // C-PREGUNTA-CORTA (F0-8, 16 dic 2026): cada 5 s va solo la pregunta corta («¿hay algo nuevo para
  // mí?», una llamada a la base). Los pedidos se cargan cuando algo cambió y cada minuto (esa carga
  // anota la señal del local); el local y su menú, cada cinco minutos o cuando algo cambió. Con la
  // pregunta apagada en el servidor (Configuración → «Pregunta corta de las apps» → Merchant), la
  // vuelta es la de siempre: todo cada 5 s, sin actualizar la app.
  const [preguntaCorta] = useState(() => crearPreguntaCorta());
  const cargar = useCallback(
    async (alcance: AlcanceCarga = 'todo') => {
      try {
        const [p, r] = await Promise.all([
          api.pedir<{ pedidos: Pedido[]; prepSugerida: number; cocinaOcupada: number }>(
            'GET',
            '/datos/restaurante/pedidos',
          ),
          alcance === 'todo'
            ? api.pedir<{ restaurante: Restaurante | null; platos?: Plato[] }>(
                'GET',
                '/datos/mi-restaurante',
              )
            : null,
        ]);
        if (r) {
          setPlatos(r.platos ?? []);
          setRest(r.restaurante);
        }
        setPedidos(p.pedidos);
        setCocina({ prepSugerida: p.prepSugerida, cocinaOcupada: p.cocinaOcupada });
        setErrorCarga('');
        // Una carga hecha por una acción o al volver al frente cuenta como la última.
        preguntaCorta.cargado(alcance);
      } catch (x) {
        if (x instanceof ErrorApi && x.estado === 404) setRest(null);
        else {
          setErrorCarga(x instanceof ErrorApi ? x.message : String(x));
          return false;
        }
      }
    },
    [api, preguntaCorta],
  );
  const preguntar = useCallback(
    () => api.pedir<RespuestaPreguntaCorta>('GET', '/datos/pregunta-corta?app=restaurante'),
    [api],
  );
  const vuelta = useCallback(
    () => preguntaCorta.vuelta({ preguntar, cargar }),
    [preguntaCorta, preguntar, cargar],
  );

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true });
  }, []);
  // C-SESION-TERMINADA: los pedidos nuevos cada 5 s con la red bien (no se retrasan); si falla,
  // cada vez más espaciado con tope de 20 s (un pedido nuevo no espera más); con la sesión vencida,
  // la app sale sola y el sondeo se detiene.
  // C-PREGUNTA-CORTA: cada vuelta pregunta primero si hay algo nuevo (o carga todo, como antes, si
  // el servidor la tiene apagada).
  useSondeo(vuelta, 5000, true, true, { topeMs: ESPERA_MAXIMA_CRITICA_MS });

  const nuevos = pedidos.filter((p) => p.estado === 'pagado');
  // La alarma suena sin parar mientras haya un pedido sin aceptar.
  // …y también mientras una foto del repartidor lleve más de 2 minutos sin confirmar (amarillo).
  const hayNuevos =
    nuevos.some((p) => p.ajuste?.estado !== 'pendiente') ||
    pedidos.some((p) => fotoSinConfirmar(p));
  useEffect(() => {
    if (hayNuevos) alarma.play();
    else alarma.pause();
  }, [hayNuevos, alarma]);
  useEffect(() => {
    // Al terminar el sonido, vuelve a empezar mientras siga habiendo pedidos sin aceptar.
    if (estadoAlarma.didJustFinish && hayNuevos) {
      void alarma.seekTo(0).then(() => alarma.play());
    }
  }, [estadoAlarma.didJustFinish, hayNuevos, alarma]);
  // C-PEDIDO-NUEVO-ARRIBA: cuando llega un pedido que no se había visto, la app vuelve a Inicio y
  // sube al principio, donde está el pedido. Quien tiene las manos ocupadas lo ve sin tocar nada.
  const subir = useRef<ScrollView>(null);
  const nuevosVistos = useRef<Set<string> | null>(null);
  const idsNuevos = nuevos.map((p) => p.id).join(',');
  useEffect(() => {
    const ids = idsNuevos ? idsNuevos.split(',') : [];
    const vistos = nuevosVistos.current;
    nuevosVistos.current = new Set(ids);
    if (!ids.some((id) => !vistos?.has(id))) return;
    setDetalleId(null);
    setVista('inicio');
    subir.current?.scrollTo({ y: 0, animated: true });
  }, [idsNuevos]);
  // Un toque de alarma, una sola vez por pedido, cuando el repartidor está a 5 minutos y al llegar.
  const avisados = useRef(new Set<string>());
  useEffect(() => {
    for (const p of pedidos) {
      const aviso = avisoLlegada(p.repartidor);
      if (!aviso) continue;
      const clave = `${p.id}:${aviso}`;
      if (avisados.current.has(clave)) continue;
      avisados.current.add(clave);
      if (!hayNuevos) void alarma.seekTo(0).then(() => alarma.play());
    }
  }, [pedidos, hayNuevos, alarma]);

  // Cada pedido se imprime UNA vez, la primera vez que se ve aceptado (a mano o solo). Los que ya
  // estaban aceptados al abrir la app no se vuelven a imprimir.
  const aceptadosVistos = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (rest === undefined) return;
    const aceptados = pedidos.filter((p) => p.estado === 'aceptado').map((p) => p.id);
    if (!aceptadosVistos.current) {
      aceptadosVistos.current = new Set(aceptados);
      return;
    }
    for (const id of aceptados) {
      if (aceptadosVistos.current.has(id)) continue;
      aceptadosVistos.current.add(id);
      const p = pedidos.find((x) => x.id === id);
      if (p && comandaAlAceptar) void imprimir(p);
    }
  }, [pedidos, rest, comandaAlAceptar, imprimir]);

  // C-BOTON-RESPONDE: la misma orden no sale dos veces mientras la primera sigue en camino.
  const enCamino = useRef(new Set<string>());
  async function accion(ruta: string, cuerpo: unknown = {}) {
    if (enCamino.current.has(ruta)) return;
    enCamino.current.add(ruta);
    setError('');
    try {
      await api.pedir('POST', ruta, cuerpo);
      await cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      enCamino.current.delete(ruta);
    }
  }

  async function alternarAbierto() {
    if (!rest) return;
    try {
      await api.pedir('PATCH', '/datos/mi-restaurante/abierto', { abierto: !rest.abierto });
      await cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  function rechazar(p: Pedido) {
    // C-CANCELAR-CON-SEGUNDA-PANTALLA: nunca se cancela con un solo toque.
    setMenuDe(null);
    setPorCancelar(p.id);
  }

  if (rest === null) {
    return (
      <Pantalla titulo={t.altaTitulo}>
        {/* C-ALTA-NATIVA (14 dic 2026): el alta del negocio se hace aquí, con tres datos y sin abrir
            el panel web. Al guardar, la app lleva directo a subir la carta o los productos. */}
        <AltaRapida
          sinTitulo
          listo={() => {
            void cargar();
            setAsistente(true);
          }}
        />
        <View style={{ height: 16 }} />
        {/* Quien creó su cuenta aquí la puede cerrar y BORRAR desde aquí mismo, aunque todavía no
            haya completado el restaurante (Apple 5.1.1 v; hallazgo del auditor de tiendas, 20 nov 2026). */}
        <OpcionesCuenta />
      </Pantalla>
    );
  }

  // ---------- Ayudas de presentación (los datos y las acciones son los de siempre) ----------
  // C-PEDIDO-PRUEBA: el de prueba se ve marcado en todas partes.
  const numero = (p: Pedido) =>
    p.prueba
      ? `${t.pruebaInsignia} · #${p.id.slice(7, 11).toUpperCase()}`
      : `#${p.id.slice(0, 4).toUpperCase()}`;
  const fotoDe = (p: Pedido) => {
    const id = p.lineas[0]?.platoId;
    return urlFoto(platos.find((x) => x.id === id)?.imagen ?? null, 'miniatura');
  };
  const reloj = (seg: number) => {
    const s = Math.max(0, Math.floor(Math.abs(seg)));
    return `${seg < 0 ? '-' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  const segundosDesde = (iso?: string | null) =>
    iso ? (ahora - new Date(`${iso.endsWith('Z') ? iso : `${iso}Z`}`).getTime()) / 1000 : 0;
  const nombreAjuste = (p: Pedido) =>
    idioma === 'en' ? p.ajuste?.nombreEn || p.ajuste?.nombreEs || '' : (p.ajuste?.nombreEs ?? '');
  const PASO = new Map([
    ['pagado', 0],
    ['aceptado', 1],
    ['listo', 2],
    ['en_camino', 3],
    ['entregado', 3],
  ]);
  const enCocina = pedidos.filter((p) => ['aceptado', 'listo', 'en_camino'].includes(p.estado));
  const hoyHechos = pedidos.filter((p) => p.estado === 'entregado').length;
  const detalle = detalleId ? pedidos.find((p) => p.id === detalleId) : undefined;

  const foto = (p: Pedido, lado = 64) => {
    const f = fotoDe(p);
    return f ? (
      <Image
        source={{ uri: f }}
        style={{ width: lado, height: lado, borderRadius: 12, backgroundColor: '#EEEFF1' }}
        accessibilityIgnoresInvertColors
      />
    ) : null;
  };

  /** Líneas, notas, faltantes y repartidor: lo mismo que antes, con el diseño nuevo. */
  const cuerpoPedido = (p: Pedido) => (
    <>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {foto(p)}
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ fontWeight: '800', fontSize: 18, color: C.secundario, flexShrink: 1 }}>
              {numero(p)}
            </Text>
            <Text style={{ fontWeight: '800', fontSize: 18, color: C.secundario }}>
              {formatearMonto(p.subtotal, p.moneda ?? 'USD', idioma)}
            </Text>
          </View>
          {p.programadoPara && !['entregado', 'cancelado'].includes(p.estado) ? (
            <Text
              style={{
                alignSelf: 'flex-start',
                marginTop: 4,
                paddingVertical: 2,
                paddingHorizontal: 8,
                borderRadius: 999,
                backgroundColor: '#101010',
                color: '#fff',
                fontWeight: '800',
                fontSize: 13,
              }}
            >
              {t.programado} ·{' '}
              {textoFranja(
                deSqlUtc(p.programadoPara),
                Intl.DateTimeFormat().resolvedOptions().timeZone,
                idioma,
              )}
            </Text>
          ) : null}
          {p.lineas.map((l) => (
            <Text
              key={`${l.platoId}-${textoLinea(l, idioma)}`}
              style={{ fontSize: 16, marginTop: 3, color: C.secundario }}
            >
              {l.cantidad} × {textoLinea(l, idioma)}
              {/* C-TIENDAS-COMPRA: en una tienda, qué hacer si falta este producto. */}
              {notaSustitucion(l, idioma) ? (
                <Text style={{ fontSize: 13, color: '#666B73' }}>
                  {`\n${notaSustitucion(l, idioma)}`}
                </Text>
              ) : null}
            </Text>
          ))}
          {/* C-TIENDAS-PESO-REAL: la tienda escribe el peso real de lo que se vende por peso. */}
          {/* SIG-3x: por línea (el mismo producto puede ir en dos líneas con notas distintas). */}
          {p.lineas
            .map((l, i) => ({ l, i }))
            .filter(({ l }) => l.pesable)
            .map(({ l, i }) => (
              <View key={`peso-${i}-${l.platoId}`}>
                <Text
                  style={{ fontSize: 13, fontWeight: '700', color: C.secundario, marginTop: 6 }}
                >
                  {textoLinea(l, idioma)}
                </Text>
                <PesoReal
                  idioma={idioma}
                  linea={l}
                  editable={['pagado', 'aceptado'].includes(p.estado)}
                  guardar={(peso) =>
                    void accion(`/datos/restaurante/pedidos/${p.id}/pesos`, {
                      pesos: [{ platoId: l.platoId, linea: i, peso }],
                    })
                  }
                />
              </View>
            ))}
          {/* C-COMIDA-PAGO-RESTAURANTE: si el cliente le paga la comida al restaurante, el conductor
              no paga nada en el mostrador: ese aviso y su cobro no van. */}
          {p.metodoPago && p.metodoPago !== 'tarjeta' && !p.pagoComida ? (
            <>
              <Text style={{ marginTop: 6, color: C.primario, fontWeight: '800', fontSize: 13 }}>
                {t.pagoDirecto}
              </Text>
              {p.estado === 'aceptado' || p.estado === 'listo' ? (
                <CobroAlRepartidor api={api} idioma={idioma} pedidoId={p.id} />
              ) : null}
            </>
          ) : null}
        </View>
      </View>
      {p.notas ? (
        <Text style={{ marginTop: 8, color: '#666B73' }}>
          {t.notas}: {p.notas}
        </Text>
      ) : null}
      {p.alergias ? (
        // C-ALERGIAS: resaltado en rojo (es un problema posible, no un éxito).
        <Text
          accessibilityRole="alert"
          style={{
            marginTop: 8,
            padding: 8,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: C.primario,
            color: C.primario,
            fontWeight: '800',
          }}
        >
          {t.alergias}: {p.alergias}
        </Text>
      ) : null}
      {p.ajuste?.estado === 'pendiente' ? (
        <Text
          style={{ marginTop: 8, color: '#8A5300', fontWeight: '800' }}
          accessibilityRole="alert"
        >
          {t.esperandoCliente.replace('{plato}', nombreAjuste(p))}
        </Text>
      ) : null}
      {p.ajuste?.estado === 'quitado' && p.estado === 'pagado' ? (
        <Text style={{ marginTop: 8, color: C.exito, fontWeight: '800' }}>
          {t.quitado.replace('{plato}', nombreAjuste(p))}
        </Text>
      ) : null}
      {(p.estado === 'pagado' || p.estado === 'aceptado') &&
      !p.repartidor &&
      !p.prueba &&
      puedeMarcarFalta(p.ajuste, p.lineas) ? (
        <View style={{ marginTop: 10 }}>
          <Pressable
            onPress={() => setFaltaDe(faltaDe === p.id ? null : p.id)}
            accessibilityRole="button"
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              backgroundColor: '#F6F6F6',
              borderRadius: 10,
              paddingHorizontal: 12,
              paddingVertical: 9,
              gap: 8,
            }}
          >
            <Text style={{ color: '#666B73', fontSize: 13, flexShrink: 1 }}>
              {tr.faltaProducto}
            </Text>
            <Text style={{ color: '#666B73' }}>{faltaDe === p.id ? '▾' : '›'}</Text>
          </Pressable>
          {faltaDe === p.id && p.lineas.some((l) => l.sustitucion) ? (
            <FaltaTienda
              api={api}
              idioma={idioma}
              lineas={p.lineas}
              avisar={(platoId, propuestas) =>
                void accion(`/datos/restaurante/pedidos/${p.id}/falta`, { platoId, propuestas })
              }
            />
          ) : faltaDe === p.id ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              {p.lineas.map((l) => (
                <Pressable
                  key={l.platoId}
                  onPress={() =>
                    void accion(`/datos/restaurante/pedidos/${p.id}/falta`, { platoId: l.platoId })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${t.faltaPlato} ${textoLinea(l, idioma)}`}
                  style={{
                    borderWidth: 1,
                    borderColor: '#D6D8DC',
                    borderRadius: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                  }}
                >
                  <Text style={{ fontSize: 13 }}>{textoLinea(l, idioma)}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
      {lineaRepartidor(p.repartidor, idioma) ? (
        <Text style={{ marginTop: 8, color: C.exito, fontWeight: '800' }}>
          {lineaRepartidor(p.repartidor, idioma)}
        </Text>
      ) : null}
      {fotoSinConfirmar(p) ? (
        <Text
          style={{ marginTop: 6, color: '#8A5300', fontWeight: '800' }}
          accessibilityRole="alert"
        >
          {t.sinConfirmar}
        </Text>
      ) : null}
    </>
  );

  /** Tres puntos con «Rechazar pedido», solo mientras se puede (como antes). */
  const tresPuntos = (p: Pedido) =>
    p.estado === 'pagado' ||
    p.estado === 'aceptado' ||
    // C-CANCELAR-LISTO: ya listo, lo que se ofrece es pedirle la cancelación a soporte.
    (p.estado === 'listo' && !p.prueba && p.cancelacion !== 'pendiente') ? (
      <View>
        <Pressable
          onPress={() => setMenuDe(menuDe === p.id ? null : p.id)}
          accessibilityRole="button"
          accessibilityLabel={t.mas}
          hitSlop={8}
          style={{ padding: 8 }}
        >
          <Text style={{ fontSize: 22, color: C.secundario }}>⋮</Text>
        </Pressable>
        {menuDe === p.id && (
          <Pressable
            onPress={() => {
              if (p.estado !== 'listo') return void rechazar(p);
              setMenuDe(null);
              setCancelando(p.id);
            }}
            accessibilityRole="button"
            style={{
              position: 'absolute',
              right: 0,
              top: 40,
              backgroundColor: '#fff',
              borderRadius: 12,
              borderWidth: 1,
              borderColor: '#E6E7EA',
              paddingHorizontal: 16,
              paddingVertical: 12,
              zIndex: 10,
              minWidth: 170,
            }}
          >
            <Text style={{ color: '#B3261E', fontWeight: '700' }}>
              {p.estado === 'listo' ? t.pedirCancelacion : t.rechazar}
            </Text>
          </Pressable>
        )}
      </View>
    ) : p.estado === 'listo' && p.cancelacion === 'pendiente' ? (
      <Text
        testID="cancelacion-pendiente"
        style={{ color: '#666B73', fontSize: 12, maxWidth: 150, textAlign: 'right' }}
      >
        {t.cancelacionPendiente}
      </Text>
    ) : null;

  /** Elegir el tiempo y aceptar: el sugerido viene marcado en verde. */
  const aceptarBloque = (p: Pedido) => {
    if (p.ajuste?.estado === 'pendiente') return null;
    const opciones = [
      cocina.prepSugerida,
      ...TIEMPOS.filter((m) => m !== cocina.prepSugerida),
    ].sort((a, b) => a - b);
    const m = elegido[p.id] ?? cocina.prepSugerida;
    return (
      <View style={{ marginTop: 12 }}>
        <Text style={{ fontWeight: '800', color: C.secundario, marginBottom: 8 }}>
          {tr.tiempoPrep}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {opciones.map((x) => (
            <Pildora
              key={x}
              texto={`${x} ${t.minutos}`}
              activa={x === m}
              verde
              etiqueta={`${tr.tiempoPrep}: ${x} ${t.minutos}${x === cocina.prepSugerida ? ` · ${t.sugerido}` : ''}`}
              alTocar={() => setElegido((v) => ({ ...v, [p.id]: x }))}
            />
          ))}
        </View>
        <BotonGrande
          texto={`${tr.aceptarPedido} · ${m} ${t.minutos}`}
          etiqueta={`${t.aceptar} · ${m} ${t.minutos}${m === cocina.prepSugerida ? ` · ${t.sugerido}` : ''}`}
          alTocar={() => accion(`/datos/restaurante/pedidos/${p.id}/aceptar`, { minutos: m })}
        />
        {/* C-CANCELAR-CON-SEGUNDA-PANTALLA: pequeño y gris, para que nadie lo toque sin querer. */}
        <Pressable
          testID="pedido-cancelar"
          onPress={() => rechazar(p)}
          accessibilityRole="button"
          hitSlop={8}
          style={{ alignSelf: 'center', paddingVertical: 10, marginTop: 4 }}
        >
          <Text style={{ color: '#666B73', fontSize: 13, textDecorationLine: 'underline' }}>
            {t.rechazar}
          </Text>
        </Pressable>
      </View>
    );
  };

  // ---------- Inicio ----------
  const tarjetaRestaurante = rest ? (
    <View
      style={{
        backgroundColor: C.secundario,
        borderRadius: 18,
        padding: 14,
        marginBottom: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      }}
    >
      {urlFoto(rest.imagen) ? (
        <Image
          source={{ uri: urlFoto(rest.imagen) ?? undefined }}
          style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: '#333' }}
          accessibilityIgnoresInvertColors
        />
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={{ color: '#fff', fontSize: 22, fontWeight: '800' }} numberOfLines={1}>
          {rest.nombre}
        </Text>
        {rest.categoria ? (
          <Text style={{ color: '#CFCFCF', marginTop: 2 }}>{rest.categoria}</Text>
        ) : null}
        <View
          style={{
            alignSelf: 'flex-start',
            marginTop: 6,
            // F13: verde solo si DE VERDAD recibe pedidos (abierto, en horario y con señal).
            backgroundColor: rest.abierto && rest.abiertoAhora ? C.exito : '#666B73',
            borderRadius: 8,
            paddingHorizontal: 8,
            paddingVertical: 3,
          }}
        >
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>
            {rest.abierto ? (rest.abiertoAhora ? t.abierto : t.fueraHorario) : t.cerrado}
          </Text>
        </View>
      </View>
      <Pressable
        onPress={() => void alternarAbierto()}
        accessibilityRole="button"
        style={{
          backgroundColor: rest.abierto ? '#fff' : C.primario,
          borderRadius: 999,
          paddingHorizontal: 18,
          paddingVertical: 10,
        }}
      >
        <Text style={{ fontWeight: '800', color: rest.abierto ? C.secundario : '#fff' }}>
          {rest.abierto ? t.pausar : t.abrir}
        </Text>
      </Pressable>
    </View>
  ) : null;

  const contadores = (
    <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
      {(
        [
          [nuevos.length, tr.contadores.nuevos, C.primario],
          [
            pedidos.filter((p) => p.estado === 'aceptado').length,
            tr.contadores.preparando,
            C.secundario,
          ],
          [hoyHechos, tr.contadores.hoy, C.exito],
        ] as const
      ).map(([n, nombre, color]) => (
        <Tarjeta
          key={nombre}
          style={{ flex: 1, marginBottom: 0, alignItems: 'center', paddingVertical: 12 }}
        >
          <Text style={{ fontSize: 28, fontWeight: '800', color }}>{n}</Text>
          <Text style={{ color: '#666B73', fontSize: 12, textAlign: 'center' }}>{nombre}</Text>
        </Tarjeta>
      ))}
    </View>
  );

  const avisosRest = (
    <>
      {rest ? (
        <Tarjeta>
          <Text style={{ fontWeight: '800' }}>{t.cocina}</Text>
          <Text style={{ color: '#666B73', fontSize: 13 }}>{t.cocinaAyuda}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            {OPCIONES_COCINA_OCUPADA.map((min) => (
              <Pildora
                key={min}
                texto={min ? `+${min} ${t.minutos}` : t.normal}
                etiqueta={`${t.cocina}: ${min ? `+${min} ${t.minutos}` : t.normal}`}
                activa={cocina.cocinaOcupada === min}
                // «Normal» es el estado bueno: verde. Los minutos extra quedan en rojo (aviso).
                verde={min === 0}
                alTocar={() =>
                  void api
                    .pedir<{ prepSugerida: number; cocinaOcupada: number }>(
                      'PATCH',
                      '/datos/restaurante/cocina',
                      {
                        extraMin: min,
                      },
                    )
                    .then(setCocina)
                    .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)))
                }
              />
            ))}
          </View>
        </Tarjeta>
      ) : null}
      {rest ? (
        <Tarjeta>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800' }}>{t.aceptarSolo}</Text>
              <Text style={{ color: '#666B73', fontSize: 13 }}>{t.aceptarSoloAyuda}</Text>
            </View>
            <Switch
              testID="aceptar-solo"
              accessibilityLabel={t.aceptarSolo}
              value={Boolean(rest.aceptarSolo)}
              trackColor={{ true: C.exito, false: '#d0d0d0' }}
              onValueChange={(activo) => {
                setRest({ ...rest, aceptarSolo: activo });
                void api
                  .pedir('PATCH', '/datos/mi-restaurante/aceptar-solo', { activo })
                  .catch((x: unknown) => {
                    setRest({ ...rest, aceptarSolo: !activo });
                    setError(x instanceof ErrorApi ? x.message : String(x));
                  });
              }}
            />
          </View>
        </Tarjeta>
      ) : null}
      {rest ? (
        <Tarjeta>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800' }}>{t.imprimirAlAceptar}</Text>
              <Text style={{ color: '#666B73', fontSize: 13 }}>{t.imprimirAyuda}</Text>
            </View>
            <Switch
              testID="comanda-al-aceptar"
              accessibilityLabel={t.imprimirAlAceptar}
              value={comandaAlAceptar}
              trackColor={{ true: C.exito, false: '#d0d0d0' }}
              onValueChange={setComandaAlAceptar}
            />
          </View>
        </Tarjeta>
      ) : null}
    </>
  );

  const porHacer = pendientesActivacion(rest?.activacion);
  const abrirAsistente = (p: PasoAsistente) => {
    setPasoAsistente(p);
    setAsistente(true);
  };
  // C-ASISTENTE-COMERCIO: mientras no esté encendido, el inicio lleva al asistente (arriba de todo).
  const tarjetaAsistente =
    rest && (rest.estado !== 'aprobado' || rest.activacion?.lista === false) ? (
      <Tarjeta>
        <Text style={{ fontWeight: '800', fontSize: 16, color: C.secundario }}>
          {t.asistenteTitulo}
        </Text>
        <Text style={{ color: '#666B73', marginVertical: 6 }}>{t.asistenteTexto}</Text>
        {/* C-COMERCIO-LISTA-UNICA: lo que falta va AQUÍ, arriba, y cada punto se toca y lleva a su
            paso. Sin nada pendiente no sale ni el título. */}
        {porHacer.length ? (
          <View testID="lista-que-falta" style={{ marginBottom: 8 }}>
            <Text style={{ fontWeight: '800', color: C.secundario, marginBottom: 6 }}>
              {t.activacion}
            </Text>
            {porHacer.map((i) => (
              <Pressable
                key={i.clave}
                testID={`falta-${i.clave}`}
                accessibilityRole="button"
                onPress={() => abrirAsistente(pasoDeFalta(i.clave))}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  minHeight: 44,
                  paddingHorizontal: 12,
                  marginBottom: 6,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: '#D5D8DC',
                }}
              >
                <Text style={{ color: C.secundario, fontWeight: '700', flex: 1 }}>
                  ○ {textoActivacion(i.clave, idioma)}
                </Text>
                <Text style={{ color: C.secundario, fontSize: 18 }}>›</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <BotonGrande
          testID="abrir-asistente"
          texto={t.asistenteBoton}
          alTocar={() => abrirAsistente(primerPasoPendiente(rest.activacion))}
        />
      </Tarjeta>
    ) : null;

  // BRF-4b: «flex: 1» solo en la tableta (columnas lado a lado). En el celular las columnas van una
  // debajo de otra dentro del scroll, y con flex la web les aplasta la altura y se enciman.
  const columna = ancha ? { flex: 1 } : null;
  // C-PEDIDO-NUEVO-ARRIBA (24 dic 2026, Richard, prueba en teléfono real): el pedido nuevo va
  // PRIMERO en la pantalla. Antes quedaba debajo de la tarjeta del local, la cuenta de cobro, el
  // saldo y los contadores: sonaba la alarma y había que deslizar para verlo.
  const bloqueNuevos = (
    <>
      {nuevos.length ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginVertical: 6,
            gap: 8,
          }}
        >
          <Text style={{ fontSize: 22, fontWeight: '800', color: C.secundario, flexShrink: 1 }}>
            {tr.nuevoPedido} ({nuevos.length})
          </Text>
          <View
            style={{
              backgroundColor: C.primario,
              borderRadius: 999,
              paddingHorizontal: 12,
              paddingVertical: 5,
            }}
          >
            <Text style={{ color: '#fff', fontWeight: '800' }}>
              {reloj(segundosDesde(nuevos[nuevos.length - 1]?.creadoEn))}
            </Text>
          </View>
        </View>
      ) : null}
      {nuevos.map((p) => (
        <Tarjeta key={p.id} style={{ borderWidth: 2, borderColor: C.primario }}>
          <View style={{ flexDirection: 'row' }}>
            <View style={{ flex: 1 }}>{cuerpoPedido(p)}</View>
            {tresPuntos(p)}
          </View>
          {aceptarBloque(p)}
        </Tarjeta>
      ))}
    </>
  );
  const columnaNuevos = (
    <View style={columna}>
      {bloqueNuevos}
      {tarjetaRestaurante}
      {tarjetaAsistente}
      <CuentaCobroRestaurante alSaber={setPagoDirecto} tienda={!conMenu(rest?.tipoComercio)} />
      <SaldoRestaurante visible={pagoDirecto} tienda={!conMenu(rest?.tipoComercio)} />
      {contadores}
      {pedidos.length === 0 ? (
        <Tarjeta>
          <Text>{t.vacio}</Text>
        </Tarjeta>
      ) : null}
      {/* C-PEDIDO-PRUEBA: como «Create test order» de DoorDash, para practicar sin cobrar. */}
      {pedidos.some(
        (p) => p.prueba && ['pagado', 'aceptado', 'listo'].includes(p.estado),
      ) ? null : (
        <Tarjeta>
          <Text style={{ color: '#666B73', marginBottom: 8 }}>{t.pruebaAyuda}</Text>
          <BotonGrande
            texto={t.pruebaBoton}
            tipo="claro"
            alTocar={() => accion('/datos/restaurante/pedido-prueba')}
          />
        </Tarjeta>
      )}
      {/* En la tableta, los avisos y la cocina ocupada van en la columna derecha. */}
      {ancha ? null : avisosRest}
    </View>
  );

  // C-COMIDA-PAGO-RESTAURANTE: la fila dice si hay un pago por confirmar, sin tener que abrirla.
  const avisoPagoFila = (p: Pedido) => {
    const e = p.pagoComida?.estado;
    if (e !== 'reportado' && e !== 'por_pagar' && e !== 'esperando_conductor') return null;
    const tp = textosPagoParaComercio(
      enIdioma(TEXTOS_PAGO_COMIDA_RESTAURANTE, idioma === 'en' ? 'en' : 'es'),
      idioma === 'en' ? 'en' : 'es',
      Boolean(p.pagoComida?.tienda),
    );
    return (
      <Text
        testID={e === 'reportado' ? 'fila-pago-por-confirmar' : 'fila-pago-espera'}
        accessibilityRole={e === 'reportado' ? 'alert' : undefined}
        style={{
          marginTop: 6,
          fontWeight: '800',
          color: e === 'reportado' ? '#8A5300' : '#666B73',
        }}
      >
        {e === 'reportado' ? tp.filaConfirma : tp.filaEspera}
      </Text>
    );
  };

  const filaPedido = (p: Pedido) => (
    <Pressable
      key={p.id}
      onPress={() => setDetalleId(p.id)}
      accessibilityRole="button"
      accessibilityLabel={`${tr.pedido} ${numero(p)}`}
    >
      <Tarjeta
        style={[
          { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 10 },
          (fotoSinConfirmar(p) || p.pagoComida?.estado === 'reportado') && {
            borderWidth: 3,
            borderColor: '#E0A000',
            backgroundColor: '#FFF8E1',
          },
        ]}
      >
        {foto(p, 56)}
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ fontWeight: '800', fontSize: 16, color: C.secundario, flexShrink: 1 }}>
              {numero(p)}
            </Text>
            <Text style={{ fontWeight: '800', color: C.secundario }}>
              {formatearMonto(p.subtotal, p.moneda ?? 'USD', idioma)}
            </Text>
          </View>
          <Text style={{ color: '#666B73', fontSize: 12 }}>
            {new Date(p.creadoEn.endsWith('Z') ? p.creadoEn : `${p.creadoEn}Z`).toLocaleTimeString(
              idioma === 'en' ? 'en-US' : 'es-US',
              { hour: 'numeric', minute: '2-digit' },
            )}
          </Text>
          <Text style={{ color: C.secundario, fontSize: 13 }} numberOfLines={2}>
            {p.lineas.map((l) => `${l.cantidad} × ${textoLinea(l, idioma)}`).join(', ')}
          </Text>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: 4,
            }}
          >
            <Insignia estado={p.estado} texto={tr.insignia[p.estado] ?? p.estado} />
            {p.estado === 'aceptado' && p.tiempoPrepMin ? (
              <Text style={{ fontWeight: '800', color: C.secundario, flexShrink: 1 }}>
                {reloj(p.tiempoPrepMin * 60 - segundosDesde(p.aceptadoEn ?? p.creadoEn))}
              </Text>
            ) : null}
          </View>
          {avisoPagoFila(p)}
        </View>
      </Tarjeta>
    </Pressable>
  );

  const columnaCocina = enCocina.length ? (
    <View style={columna}>
      <Text style={{ fontSize: 20, fontWeight: '800', color: C.secundario, marginVertical: 8 }}>
        {tr.enCocina} ({enCocina.length})
      </Text>
      {enCocina.map(filaPedido)}
    </View>
  ) : null;

  // ---------- Detalle del pedido (en preparación, listo, recogido) ----------
  const vistaDetalle = (p: Pedido) => {
    const paso = PASO.get(p.estado) ?? -1;
    const total = (p.tiempoPrepMin ?? 0) * 60;
    const pasado = segundosDesde(p.aceptadoEn ?? p.creadoEn);
    const resta = total - pasado;
    return (
      <View>
        {p.estado !== 'cancelado' ? <Pasos nombres={tr.pasos} paso={paso} /> : null}
        {p.estado === 'aceptado' && total > 0 ? (
          <Tarjeta>
            <View style={{ flexDirection: 'row' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#666B73' }}>{tr.transcurrido}</Text>
                <Text style={{ fontSize: 34, fontWeight: '800', color: C.secundario }}>
                  {reloj(pasado)}{' '}
                  <Text style={{ fontSize: 13, fontWeight: '500', color: '#666B73' }}>
                    {tr.de} {p.tiempoPrepMin} {t.minutos}
                  </Text>
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: '#666B73' }}>{tr.restante}</Text>
                <Text
                  style={{
                    fontSize: 34,
                    fontWeight: '800',
                    color: resta < 0 ? '#B3261E' : C.exito,
                  }}
                >
                  {reloj(resta)}
                </Text>
              </View>
            </View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: '#F6F6F6', marginTop: 10 }}>
              <View
                style={{
                  width: `${Math.min(100, Math.round((pasado / total) * 100))}%`,
                  height: 8,
                  borderRadius: 4,
                  // Avance en verde; si se pasó del tiempo prometido, en rojo (es un problema).
                  backgroundColor: resta < 0 ? '#B3261E' : C.exito,
                }}
              />
            </View>
          </Tarjeta>
        ) : null}
        {p.estado === 'listo' ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              backgroundColor: '#E8F5EE',
              borderRadius: 16,
              padding: 14,
              marginBottom: 12,
            }}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: C.exito,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800' }}>✓</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.exito, fontWeight: '800', fontSize: 17 }}>
                {p.entrega === 'recoger' ? t.recoge : tr.listoParaRecoger}
              </Text>
              {/* BRF-4: el de prueba no lleva QR ni repartidor: no se habla de un código. */}
              {p.entrega !== 'recoger' && !p.prueba ? (
                <Text style={{ color: '#3E5E4A', marginTop: 2 }}>
                  {p.repartidor?.verificado ? t.verificado : t.qrAyuda}
                </Text>
              ) : null}
            </View>
          </View>
        ) : null}
        {/* BRE-R (3): el de prueba no tiene repartidor que escanee: sin QR de recogida. */}
        {p.estado === 'listo' && p.entrega !== 'recoger' && !p.prueba ? (
          <Tarjeta style={{ alignItems: 'center' }}>
            <CodigoQR texto={`tumbite:pedido:${p.id}`} numero={p.id.slice(0, 4).toUpperCase()} />
          </Tarjeta>
        ) : null}
        <Tarjeta>{cuerpoPedido(p)}</Tarjeta>
        {p.estado === 'aceptado' || p.estado === 'listo' ? (
          <BotonGrande
            testID="imprimir-comanda"
            texto={t.imprimir}
            tipo="claro"
            alTocar={() => void imprimir(p)}
          />
        ) : null}
        {p.pagoComida ? (
          <PagoComidaPedido pedidoId={p.id} pago={p.pagoComida} alCambiar={() => void cargar()} />
        ) : null}
        {p.estado === 'pagado' ? <Tarjeta>{aceptarBloque(p)}</Tarjeta> : null}
        {p.recarga ? (
          // C-AGUA-RECARGA: en qué parada va la recarga; «Ya están llenos» solo con los vacíos aquí.
          <Tarjeta>
            <Text
              testID="recarga-titulo"
              style={{ fontWeight: '800', fontSize: 17, marginBottom: 8 }}
            >
              {ta.titulo} · {ta.etapa(p.recarga.etapa, p.estado) || ''}
            </Text>
            <ParadasRecarga
              etapa={p.recarga.etapa}
              estadoPedido={p.estado}
              idioma={idioma}
              comercio={rest?.nombre ?? ''}
              botellones={p.recarga.botellones}
            />
            {p.recarga.fotoVacios && p.recarga.vaciosEn ? (
              <FotoPedido
                pedidoId={p.id}
                tipo="vacios"
                version={p.recarga.vaciosEn}
                pie={ta.fotoVacios}
              />
            ) : null}
            {p.estado === 'aceptado' &&
            (p.recarga.etapa === 'ir_cliente' || p.recarga.etapa === 'vacios_recogidos') ? (
              <Text style={{ color: '#666B73', marginTop: 10 }}>{ta.vaciosEnCamino}</Text>
            ) : null}
            {p.estado === 'aceptado' && p.recarga.etapa === 'en_recargadora' ? (
              <View style={{ gap: 8, marginTop: 10 }}>
                <Text style={{ fontWeight: '700' }}>{ta.vaciosAqui}</Text>
                {pidiendoMotivo ? (
                  <>
                    <TextInput
                      placeholderTextColor={COLOR_TEXTO_DE_FONDO}
                      value={motivoSinRecarga}
                      onChangeText={setMotivoSinRecarga}
                      placeholder={ta.noPudeMotivo}
                      accessibilityLabel={ta.noPudeMotivo}
                      maxLength={200}
                      style={e.input}
                    />
                    <BotonGrande
                      texto={ta.noPude}
                      tipo="borde"
                      alTocar={() =>
                        void accion(`/datos/restaurante/pedidos/${p.id}/recarga/sin-recarga`, {
                          motivo: motivoSinRecarga.trim(),
                        }).then(() => {
                          setPidiendoMotivo(false);
                          setMotivoSinRecarga('');
                        })
                      }
                    />
                  </>
                ) : (
                  <BotonGrande
                    testID="recarga-no-pude"
                    texto={ta.noPude}
                    tipo="borde"
                    alTocar={() => setPidiendoMotivo(true)}
                  />
                )}
              </View>
            ) : null}
          </Tarjeta>
        ) : null}
        {p.estado === 'aceptado' ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {!p.repartidor && !p.prueba && !p.recarga ? (
              <BotonGrande
                texto={t.masTiempo}
                tipo="borde"
                flex={1}
                alTocar={() =>
                  void api
                    .pedir('PATCH', `/datos/restaurante/pedidos/${p.id}/tiempo`, {
                      minutos: Math.min(120, (p.tiempoPrepMin ?? 20) + 5),
                    })
                    .then(() => cargar())
                    .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)))
                }
              />
            ) : null}
            {/* C-LISTO-SIN-AJUSTE: mientras el cliente decide el plato que falta, no hay «Listo»;
                el aviso de la espera se ve arriba, en la tarjeta del pedido. */}
            {p.ajuste?.estado !== 'pendiente' &&
            (!p.pagoComida || p.pagoComida.estado === 'confirmado') &&
            (!p.recarga || p.recarga.etapa === 'en_recargadora') ? (
              <BotonGrande
                texto={p.recarga ? ta.marcarLlenos : tr.marcarListo}
                etiqueta={t.listo}
                flex={2}
                alTocar={() => accion(`/datos/restaurante/pedidos/${p.id}/listo`)}
              />
            ) : null}
          </View>
        ) : null}
        {p.estado === 'listo' && p.entrega === 'recoger' ? (
          <Tarjeta>
            <TextInput
              placeholderTextColor={COLOR_TEXTO_DE_FONDO}
              value={pinLocal}
              onChangeText={(x) => setPinLocal(x.replace(/\D/g, '').slice(0, 4))}
              placeholder={t.pinCliente}
              accessibilityLabel={t.pinCliente}
              keyboardType="number-pad"
              style={[e.input, { letterSpacing: 6, fontSize: 20 }]}
            />
            {p.requiereEdad ? (
              <Pressable
                onPress={() => setEdadLocal((v) => !v)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: edadLocal }}
                accessibilityLabel={t.mayorEdad}
                style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 8 }}
              >
                <Switch
                  value={edadLocal}
                  onValueChange={setEdadLocal}
                  accessibilityLabel={t.mayorEdad}
                />
                <Text style={{ fontWeight: '700', flexShrink: 1 }}>{t.mayorEdad}</Text>
              </Pressable>
            ) : null}
            <BotonGrande
              texto={t.entregadoLocal}
              tipo="verde"
              alTocar={() =>
                void accion(`/datos/restaurante/pedidos/${p.id}/entregado-local`, {
                  pin: pinLocal,
                  mayorEdad: edadLocal,
                }).then(() => setPinLocal(''))
              }
            />
          </Tarjeta>
        ) : null}
        {p.estado === 'listo' && p.entrega !== 'recoger' && p.fotoRecogida ? (
          <Tarjeta>
            <FotoPedido
              pedidoId={p.id}
              tipo="recogida"
              version={p.fotoRecogida.tomadaEn}
              pie={t.ayudaConfirmar}
            />
            <BotonGrande
              texto={tr.marcarRecogido}
              etiqueta={t.confirmarRecogida}
              tipo="verde"
              alTocar={() => accion(`/datos/restaurante/pedidos/${p.id}/confirmar-recogida`)}
            />
          </Tarjeta>
        ) : null}
        {p.estado === 'listo' && p.entrega !== 'recoger' && !p.fotoRecogida && !p.prueba ? (
          <Text style={{ color: '#666B73', textAlign: 'center', marginBottom: 8 }}>
            {t.esperandoFoto}
          </Text>
        ) : null}
        {p.prueba && p.estado === 'listo' ? (
          <Tarjeta>
            <Text style={{ color: C.secundario, marginBottom: 10 }}>{t.pruebaListo}</Text>
            <BotonGrande
              texto={t.pruebaTerminar}
              tipo="verde"
              alTocar={() => accion(`/datos/restaurante/pedidos/${p.id}/terminar-prueba`)}
            />
          </Tarjeta>
        ) : null}
        {p.estado === 'en_camino' ? (
          <Text
            style={{ color: C.exito, fontWeight: '800', textAlign: 'center', marginVertical: 8 }}
          >
            {t.camino}
          </Text>
        ) : null}
        {/* C-FOTOS-AL-COMERCIO: las dos fotos de prueba (al recoger y al entregar), para reclamos. */}
        {(p.estado === 'en_camino' || p.estado === 'entregado') && p.entrega !== 'recoger' ? (
          <Tarjeta>
            {p.estado === 'entregado' ? (
              <Text
                testID="pedido-entregado"
                style={{ color: C.exito, fontWeight: '800', fontSize: 17, marginBottom: 10 }}
              >
                {tr.entregadoCliente}
              </Text>
            ) : null}
            <FotosDelPedido
              pedidoId={p.id}
              recogida={p.fotoRecogida}
              entrega={p.fotoEntrega}
              entregadoSinFoto={p.estado === 'entregado' && !p.fotoEntrega}
            />
          </Tarjeta>
        ) : null}
        {t.estados[p.estado] && !(p.estado === 'entregado' && p.entrega !== 'recoger') ? (
          <Text style={{ color: '#666B73', textAlign: 'center', marginVertical: 8 }}>
            {t.estados[p.estado]}
          </Text>
        ) : null}
        <BotonGrande texto={tr.volver} tipo="claro" alTocar={() => setDetalleId(null)} />
      </View>
    );
  };

  // ---------- Pedidos (historial de las últimas 24 horas) ----------
  const GRUPO = new Map<typeof filtro, (p: Pedido) => boolean>([
    ['todos', () => true],
    ['preparando', (p) => p.estado === 'pagado' || p.estado === 'aceptado'],
    ['listos', (p) => p.estado === 'listo' || p.estado === 'en_camino'],
    ['completados', (p) => p.estado === 'entregado' || p.estado === 'cancelado'],
  ]);
  const vistaPedidos = (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
        {(
          [
            ['todos', tr.filtros.todos],
            ['preparando', tr.filtros.preparando],
            ['listos', tr.filtros.listos],
            ['completados', tr.filtros.completados],
          ] as const
        ).map(([f, nombre]) => (
          <Pildora key={f} texto={nombre} activa={filtro === f} alTocar={() => setFiltro(f)} />
        ))}
      </View>
      <Text style={{ color: '#666B73', fontSize: 12, marginBottom: 10 }}>{tr.historialAyuda}</Text>
      {pedidos.filter(GRUPO.get(filtro) ?? (() => true)).map(filaPedido)}
      {pedidos.length === 0 ? <Text style={{ color: '#666B73' }}>{tr.sinPedidos}</Text> : null}
    </View>
  );

  // ---------- Más ----------
  const vistaMas =
    pantallaMas === 'resenas' ? (
      <Resenas alVolver={() => setPantallaMas(null)} />
    ) : pantallaMas === 'horario' ? (
      <Horario alVolver={() => setPantallaMas(null)} />
    ) : pantallaMas === 'promociones' ? (
      <Promociones alVolver={() => setPantallaMas(null)} />
    ) : pantallaMas ? (
      <PantallaMas pantalla={pantallaMas} alVolver={() => setPantallaMas(null)} />
    ) : (
      <Mas
        titulo={tr.mas}
        abrirPantalla={setPantallaMas}
        tienda={Boolean(rest?.tipoComercio && rest.tipoComercio !== 'restaurante')}
      />
    );

  const cuerpo = asistente ? (
    <Asistente
      pasoInicial={pasoAsistente}
      cerrar={() => {
        setAsistente(false);
        setVista('inicio');
        void cargar();
      }}
    />
  ) : detalle ? (
    vistaDetalle(detalle)
  ) : vista === 'pedidos' ? (
    vistaPedidos
  ) : vista === 'menu' ? (
    // C-MERCHANT-CATALOGO: el restaurante ve su menú de platos; los demás comercios, su catálogo.
    conMenu(rest?.tipoComercio) ? (
      <MiMenu platos={platos} recargar={cargar} moneda={rest?.moneda ?? 'USD'} />
    ) : (
      <Catalogo moneda={rest?.moneda ?? 'USD'} />
    )
  ) : vista === 'estadisticas' ? (
    <Estadisticas />
  ) : vista === 'mas' ? (
    vistaMas
  ) : ancha ? (
    <View style={{ flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
      {columnaNuevos}
      <View style={{ flex: 1 }}>
        {columnaCocina}
        {avisosRest}
      </View>
    </View>
  ) : (
    <>
      {columnaNuevos}
      {columnaCocina}
    </>
  );

  const pedidoPorCancelar = porCancelar ? pedidos.find((p) => p.id === porCancelar) : undefined;
  // C-PEDIDO-NUEVO-ARRIBA: con un pedido esperando, nada va por encima de él.
  const conPedidoNuevo = !detalle && vista === 'inicio' && nuevos.length > 0;
  const avisosDeArriba = (
    <>
      {/* C-AVISOS-WEB: en la versión web, la explicación del permiso al abrir sesión. */}
      <TarjetaAvisosWeb visible={!detalle && vista === 'inicio'} />
      {/* C-AVISOS-PARA-TODOS: en el celular, sin avisos no suenan los pedidos nuevos. */}
      {!detalle && vista === 'inicio' ? (
        <AvisoActivarAvisos app="restaurante" estilo={{ marginBottom: 16 }} />
      ) : null}
      {/* C-TARJETA-VIRTUAL: la tarjeta regalo del comercio, en Inicio. En iPhone no va
            (C-MERCHANT-SIN-DORMIDOS: RegaloComercio.ios.tsx no dibuja nada). */}
      {!detalle && vista === 'inicio' ? <RegaloComercio /> : null}
    </>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#F6F6F6' }} edges={['top', 'left', 'right']}>
      {cancelando ? (
        <PedirCancelacion
          pedidoId={cancelando}
          idioma={idioma}
          alCerrar={() => setCancelando(null)}
          alEnviar={() => void cargar()}
        />
      ) : null}
      {pedidoPorCancelar ? (
        <ConfirmarCancelar
          idioma={idioma}
          numero={numero(pedidoPorCancelar)}
          textoAceptar={
            pedidoPorCancelar.estado === 'pagado' &&
            pedidoPorCancelar.ajuste?.estado !== 'pendiente'
              ? `${tr.aceptarPedido} · ${elegido[pedidoPorCancelar.id] ?? cocina.prepSugerida} ${t.minutos}`
              : undefined
          }
          alCerrar={() => setPorCancelar(null)}
          alAceptar={() => {
            const p = pedidoPorCancelar;
            setPorCancelar(null);
            if (p.estado === 'pagado' && p.ajuste?.estado !== 'pendiente')
              void accion(`/datos/restaurante/pedidos/${p.id}/aceptar`, {
                minutos: elegido[p.id] ?? cocina.prepSugerida,
              });
          }}
          alCancelar={() => {
            const id = pedidoPorCancelar.id;
            setPorCancelar(null);
            void accion(`/datos/restaurante/pedidos/${id}/rechazar`);
          }}
        />
      ) : null}
      {detalle ? (
        <CabeceraInterna
          titulo={`${tr.pedido} ${numero(detalle)}`}
          alVolver={() => setDetalleId(null)}
          etiquetaVolver={tr.volver}
          derecha={tresPuntos(detalle)}
        />
      ) : (
        <Cabecera idioma={idioma} cambiarIdioma={cambiarIdioma} />
      )}
      <ScrollView
        ref={subir}
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 32,
          width: '100%',
          maxWidth: ancha && !detalle && vista === 'inicio' ? 1200 : 720,
          alignSelf: 'center',
        }}
        keyboardShouldPersistTaps="handled"
      >
        {error ? (
          <Text style={[e.error, { marginBottom: 8 }]} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        {errorCarga && errorCarga !== error ? (
          <Text style={[e.error, { marginBottom: 8 }]} accessibilityRole="alert">
            {errorCarga}
          </Text>
        ) : null}
        {conPedidoNuevo ? null : avisosDeArriba}
        {cuerpo}
        {conPedidoNuevo ? avisosDeArriba : null}
      </ScrollView>
      <BarraInferior
        idioma={idioma}
        etiquetaMenu={palabrasComercio(rest?.tipoComercio, idioma).menu}
        activa={vista}
        aviso={nuevos.length}
        alTocar={(p) => {
          setDetalleId(null);
          setPantallaMas(null);
          setVista(p);
        }}
      />
    </SafeAreaView>
  );
}
