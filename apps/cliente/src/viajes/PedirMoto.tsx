import { avisoCarro } from './avisoCarro';
import { estadoBotonPedir } from './botonPedir';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type ReactNode } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  type CategoriaViaje,
  type CotizacionViaje,
  TEXTOS_PROMO_FUNDADOR,
  ErrorApi,
  PAQUETE_MAX_KG,
  TAMANOS_PAQUETE,
  type TamanoPaquete,
  type Idioma,
  AYUDANTES_MAXIMOS,
  type VehiculoCarga,
  enIdioma,
  esVehiculoCarga,
  formatearMonto,
  pagaEnMano,
  textoReferencia,
  textoAMonto,
  textoFijarEnMapa,
  textoMultiplicador,
  textosPuntoExacto,
  textosPasos,
  pasoAnterior,
  pasoSiguiente,
  pasoVigente,
  indiceDePaso,
  useBorrador,
  type PasoDeFormulario,
  errorCasilla,
  llaveBorrador,
  seMovio,
  nombreMotocarga,
  nombreMotocarro,
  paraQueMotocarro,
  paraQueMotocarga,
  cercaDe,
  otroServicioCerca,
  type ServicioCerca,
  textosCerca,
  paisDelCodigoZona,
  textoDistancia,
  MS_CERCA_ELIGIENDO,
  MS_CERCA_PORTADA,
} from '@tumbite/compartido';
import { MapaEntrega } from '../MapaEntrega';
import {
  AvisoBorrador,
  C,
  Campo,
  Modal,
  MontoEnMano,
  alSalirTelefono,
  almacenTelefono,
  medirViajePedido,
  useSesion,
  Text,
  COLOR,
  Icono,
  BarraDePasos,
  BotonesDePasos,
} from '@tumbite/movil';
import { PuntoExacto } from '../PuntoExacto';
import { Pildora, Tarjeta } from '../comida/piezas';
import { PagoTarjeta } from '../PagoTarjeta';
import type { Cobro } from '../pagoTipos';
import { recogidaDebeRefrescarse, recogidaEsAutomatica } from './recogidaGps';
import { type Punto, calleDelPunto, miUbicacion, ultimaUbicacionConocida } from '../ubicacion';
import { TEXTOS_MOTO } from './textos';
import { SOLO_VIAJES } from '../variante';
import { AgregarCodigoRegalo, LineaRegalo, TEXTOS_REGALO } from '../RegaloDivoox';
import { PedirDirecto } from './PedirDirecto';
import { PedirPrimeroA } from './ConductoresConfianza';
import { escritoParaOtro, marcarRelleno, rellenoConVuelta, tomarRelleno } from './relleno';
import { AvisoSinConductores } from './AvisoSinConductores';
import { CabeceraCerca, LibresCerca } from '../cerca/CabeceraCerca';
import { BotonAvisame, ElegirComoIr } from '../cerca/ElegirComoIr';
import { aPagar, claveTrayecto } from '../cerca/logicaCerca';
import { useCerca } from '../cerca/useCerca';
import { guardarPrecio, precioGuardado, useOtroPrecio } from '../cerca/useOtroPrecio';
import { ElegirCuando, MisProgramados, Segmentos, horaCorta } from './Programar';
import { IMG_VIAJE } from './recursosViaje';
import { BotonGrande } from './BotonGrande';
import { CargaYMudanzas } from './cargaOpcional';
import { DIBUJO_CARGA, ElegirCarga, textosElegirCarga } from './ElegirCarga';
import dibujoMotocarga from '../../assets/inicio-nuevo/carga-motocarga.png';
import dibujoMotocarro from '../../assets/inicio-nuevo/flota-motocarro.webp';
import { OpcionMotocarro } from './motocarroOpcional';
import { BuscarDestino } from './BuscarDestino';
import { LugaresFila } from './LugaresFila';
import { useLugares } from './useLugares';
import { InvitacionFotoEntrada } from './FotoEntradaViaje';
import { MetodoPago } from './MetodoPago';
import { AvisoCarreraActiva, type CarreraActiva, carreraActivaDe } from './AvisoCarreraActiva';
import { ChipParaQuien, HojaParaQuien } from './ParaQuien';
import { claveDePrecio, precioVigente } from './precioVigente';
import { DesgloseConPuntos } from './EsperaConPuntos';
import { cuerpoParaOtro, personaDelBorrador, pila, textosParaOtro } from './paraOtro';
import {
  EditorParadas,
  PARADAS_SIN_SABER,
  type ParadaEscrita,
  leerParadasEscritas,
  paradasListas,
} from './Paradas';

/** Una reserva a menos de 30 minutos ya no se puede hacer (se elige otra hora). */
const reservaMuyCerca = (iso: string) => Date.parse(iso) < Date.now() + 30 * 60_000;

/**
 * Pedir Moto como en Uber Moto (M5): recogida en tu ubicación, «¿A dónde vas?», precio fijo antes de
 * pedir, nota del casco y un pasajero. El precio lo calcula y lo guarda el servidor; la app solo
 * manda el id de la cotización. Antes de que venza, se vuelve a cotizar sola (visto con REA en
 * Locomotion). Lo escrito no se pierde (borrador).
 */
export function PedirMoto({
  deudaPendiente,
  alPedir,
  servicio = 'moto',
  vehiculoInicial,
  extras,
  arriba,
  conductorInicial,
  buscarAlAbrir = false,
  alElegirComoIr,
}: {
  /** C-CERCA-ANTES-DE-PEDIR: viene de «¿A dónde vas?» en la portada: abre el buscador de una vez. */
  buscarAlAbrir?: boolean;
  /** C-CERCA-ANTES-DE-PEDIR: con destino puesto, la pantalla pasa a llamarse «Elige cómo ir». */
  alElegirComoIr?: (si: boolean) => void;
  /** C-VIAJE-DIRECTO: el código del conductor que trajo su QR (se busca al llegar a pagar). */
  conductorInicial?: string;
  /** Lo que va debajo del formulario (viajes anteriores…), dentro del mismo scroll. */
  extras?: ReactNode;
  /** C-DIVOOX-ONE: lo que va arriba de la ruta, debajo del dibujo del servicio (la entrada de Divoox One). */
  arriba?: ReactNode;
  /** C-CARRO-PRUEBAS / C-ENVIOS: el mismo formulario pide Moto, Carro o un Envío. */
  servicio?: 'moto' | 'carro' | 'envios' | 'carga' | 'motocarga' | 'motocarro';
  /** C-CARGA: el vehículo que tocó en la fila «Carga y mudanzas» (si vino de ahí). */
  vehiculoInicial?: VehiculoCarga;
  deudaPendiente: { monto: number; moneda: string | null } | null;
  alPedir: (viajeId: string) => void;
}) {
  const { api, idioma, usuario } = useSesion();
  const t = enIdioma(TEXTOS_MOTO, idioma);
  // C-CARGA: Carga va por el MISMO formulario por pasos de Envíos, con vehículo y ayudantes.
  // C-PAQUETE-SIN-PIEZAS-AJENAS: en la app de iPhone (`SOLO_VIAJES`) nada de esto viaja: al compilar,
  // cada una de estas cuentas queda en «no» y sus ramas, textos y dibujos se borran del paquete.
  const esCarga = !SOLO_VIAJES && servicio === 'carga';
  // C-MOTOCARGA (13 dic 2026): Motocarga va por el mismo formulario, con los textos de la carga y su
  // propio precio (sin vehículo que elegir ni ayudantes).
  const esMotocarga = !SOLO_VIAJES && servicio === 'motocarga';
  const comoCarga = esCarga || esMotocarga;
  const esEnvios = !SOLO_VIAJES && servicio === 'envios';
  const esEnvio = esEnvios || comoCarga;
  const tc = SOLO_VIAJES ? SIN_CARGA : textosCargaPedir(idioma, esMotocarga);
  // C-UN-VIAJE-UN-CONDUCTOR: la carrera activa que devolvió el servidor al no crear una repetida.
  const [carreraActiva, setCarreraActiva] = useState<CarreraActiva | null>(null);
  const textosRegalo = enIdioma(TEXTOS_REGALO, idioma);
  const b = useBorrador({
    formulario: servicio,
    cuenta: usuario?.id,
    inicial: {
      recogida: '',
      destino: '',
      destinoLat: '',
      destinoLng: '',
      recogidaLat: '',
      recogidaLng: '',
      // C-RECOGIDA-GPS-FRESCA: «gps» si la recogida salió sola del teléfono; «manual» si la eligió la persona.
      recogidaOrigen: '',
      // C-PUNTO-EXACTO: punto de referencia del punto de encuentro y del destino (opcionales).
      recogidaRef: '',
      destinoRef: '',
      destinoApto: '',
      // C-VIAJE-TARJETA: cómo paga el viaje.
      metodo: 'efectivo',
      // C-SALDO-CLIENTE: usar el Saldo Divoox si hay (encendido por defecto, como las billeteras).
      usarSaldo: true,
      // C-CARRO-CATEGORIAS: en Carro, económico, Comfort, Premium o XL (lo que ofrezca la ciudad).
      categoria: 'estandar',
      // C-VIAJE-PARADAS: las paradas intermedias escritas (lista en texto, para el borrador).
      paradas: '[]',
      // C-ENVIOS y C-CARGA: lo de un envío (no viaja en la app de iPhone).
      ...((SOLO_VIAJES ? {} : casillasDeEnvio(vehiculoInicial)) as ReturnType<
        typeof casillasDeEnvio
      >),
      // C-VIAJE-PROGRAMADO: '' = ahora; si no, la hora reservada (ISO).
      cuando: '',
      // C-CONDUCTOR-CONFIANZA: '' = que elija el servidor; 'ninguno' = cualquier conductor; o un id.
      confianza: '',
      // C-VIAJE-TERCERO: '' = para mí; si no, la persona para quien se pide (JSON {nombre, telefono}).
      tercero: '',
    },
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const { valores: v, cambiar } = b;
  // C-CARGA: lo elegido (lo del borrador que ya no exista vuelve a la pick-up y a 0 ayudantes).
  const vehiculoCarga: VehiculoCarga =
    !SOLO_VIAJES && esVehiculoCarga(v.vehiculoCarga) ? v.vehiculoCarga : 'pickup';
  const nAyudantes = SOLO_VIAJES
    ? 0
    : Math.max(0, Math.min(AYUDANTES_MAXIMOS, Number(v.ayudantes) || 0));
  // Si llegó tocando un vehículo de la fila, ese queda elegido (aunque hubiera un borrador).
  const vehiculoPuesto = useRef(false);
  useEffect(() => {
    if (!esCarga || !vehiculoInicial || vehiculoPuesto.current) return;
    vehiculoPuesto.current = true;
    if (v.vehiculoCarga !== vehiculoInicial) cambiar('vehiculoCarga', vehiculoInicial);
  }, [esCarga, vehiculoInicial, v.vehiculoCarga, cambiar]);
  // C-VIAJE-TERCERO (borrador aprobado por Richard, 6 dic 2026): «Para mí ▾» arriba a la derecha, como
  // Uber. Solo en Moto y Carro; un envío ya tiene su «quién recibe».
  const persona = esEnvio ? null : personaDelBorrador(v.tercero);
  const quien = persona ? pila(persona.nombre) : '';
  const tpo = textosParaOtro(idioma);
  const [verParaQuien, setVerParaQuien] = useState(false);
  // C-FORMULARIO-POR-PASOS (24 nov 2026): Envíos va por pasos, como Uber Courier y Rappi: la ruta, el
  // paquete, quién lo recibe y el precio con el pago. Moto y Carro siguen en una sola pantalla (tres
  // toques: servicio, destino, pedir), que es su estándar.
  const enPasos = esEnvio;
  const tp = SOLO_VIAJES
    ? SIN_PASOS
    : comoCarga
      ? textosPasosCarga(idioma)
      : enIdioma(TEXTOS_PASOS_ENVIO, idioma);
  const pasoEnv = SOLO_VIAJES ? '' : pasoVigente(PASOS_ENVIO, v.pasoEnvio);
  const ver = (clave: string) => !enPasos || pasoEnv === clave;
  const pasoAntesEnvio = SOLO_VIAJES ? null : pasoAnterior(PASOS_ENVIO, pasoEnv);
  // El error de cada casilla del envío, a su lado; y junto al botón, por qué no avanza.
  const [fallosEnvio, setFallosEnvio] = useState<Map<string, string>>(new Map());
  const [porQue, setPorQue] = useState('');
  const scrollRef = useRef<ScrollView>(null);
  const irAlPasoEnvio = (clave: string) => {
    setPorQue('');
    setFallosEnvio(new Map());
    cambiar('pasoEnvio', clave);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  /** Cambia una casilla del envío y borra su error en cuanto se corrige. */
  const cambiarEnvio = <K extends keyof typeof v>(campo: K, valor: (typeof v)[K]) => {
    cambiar(campo, valor);
    setFallosEnvio((f) => {
      if (!f.has(campo as string)) return f;
      const n = new Map(f);
      n.delete(campo as string);
      if (!n.size) setPorQue('');
      return n;
    });
  };
  // C-PUNTO-EXACTO: qué punto se está marcando en el mapa con el pin fijo.
  const [marcando, setMarcando] = useState<'recogida' | 'destino' | null>(null);
  // C-MISMA-RUTA: lo escrito vino de «Cambiar algo» en un viaje anterior (no es un borrador perdido).
  const [rellenado] = useState(() => tomarRelleno(servicio));
  // C-ENVIO-TAMANO: «Mediano · 15 kg» (en libras en inglés).
  const textoTamano = (x: TamanoPaquete) => {
    const kg = new Map(Object.entries(PAQUETE_MAX_KG)).get(x) ?? 0;
    const nombre = new Map(Object.entries(t.tamanos)).get(x) ?? x;
    return `${nombre} · ${idioma === 'en' ? `${Math.round(kg * 2.2)} lb` : `${kg} kg`}`;
  };
  // C-CARRO-VIAJE-PASAJERO: cada servicio dice lo suyo en el botón.
  const categoria = (
    ['comfort', 'premium', 'xl'].includes(v.categoria) ? v.categoria : 'estandar'
  ) as CategoriaViaje;
  const esMotocarro = !SOLO_VIAJES && servicio === 'motocarro';
  const textoPedirViaje =
    servicio === 'carro'
      ? (new Map(Object.entries(t.pedirCategoria)).get(categoria) ?? t.pedirCarro)
      : esMotocarro
        ? textosPedirNuevo(idioma, servicio).solicitar('estandar')
        : t.pedirMoto;
  // C-VIAJE-PARADAS: las paradas escritas (Moto y Carro; un envío va de un punto a otro).
  const paradas = useMemo(() => leerParadasEscritas(v.paradas), [v.paradas]);
  const ponerParadas = (nuevas: ParadaEscrita[]) => {
    cambiar('paradas', JSON.stringify(nuevas));
    setCotizacion(null);
  };
  const [cotizacion, setCotizacion] = useState<CotizacionViaje | null>(null);
  /**
   * C-SIN-CONDUCTORES-CERCA: «Prueba con Moto» (o Carro) abre el otro servicio con la MISMA recogida,
   * destino, paradas y pago ya escritos (como «Cambiar algo» de Mis viajes).
   */
  async function probarOtroServicio(otro: 'moto' | 'carro' | 'motocarro') {
    // C-CERCA-ANTES-DE-PEDIR: TODO lo escrito (apartamento, referencias, para quién es, la hora…).
    const escrito = escritoParaOtro(v);
    await Promise.resolve(
      almacenTelefono.guardar(llaveBorrador(otro, usuario?.id), JSON.stringify(escrito)),
    ).catch((e: unknown) => console.warn('probar otro servicio: no se pudo dejar escrito', e));
    marcarRelleno(otro, undefined, conVuelta);
    // C-CERCA-ANTES-DE-PEDIR: entre Moto y Carro se cambia en la misma pantalla, sin animación.
    if (otro !== 'motocarro') return router.setParams({ servicio: otro, buscar: '' });
    router.replace({ pathname: '/ride', params: { servicio: otro } });
  }
  // C-PRECIO-ZONA: el trayecto (clave de la ruta) para el que el pasajero eligió ida y vuelta. Si
  // cambia la recogida, el destino o las paradas, vuelve solo a «Solo ida».
  const [idaVueltaEn, setIdaVueltaEn] = useState('');
  // Venía de ida y vuelta en el otro servicio: el primer precio de este también se pide así.
  const vieneConVuelta = useRef(false);
  useEffect(() => {
    vieneConVuelta.current = rellenoConVuelta(servicio);
    // Solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [error, setError] = useState('');
  // C-SERVICIO-SIN-TARIFA: la ruta para la que el servidor dijo «no está / no tiene precio aquí».
  const [sinServicioEn, setSinServicioEn] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  // C-VIAJE-TARJETA: con tarjeta, el cobro abierto y la hoja de pago de siempre (la de Comida).
  const [cobro, setCobro] = useState<(Cobro & { viajeId: string }) | null>(null);
  // C-METODOS-PAGO-POR-ZONA: una tarjeta guardada en el borrador no cuenta si esta ciudad no la ofrece.
  const tarjeta =
    v.metodo === 'tarjeta' && (cotizacion?.metodosPago ?? ['tarjeta']).some((m) => m === 'tarjeta');
  // C-METODO-PAGO-PANTALLA: la pantalla «Método de pago» (entre el precio y la solicitud) y su error.
  const [verPago, setVerPago] = useState(false);
  const [errorPago, setErrorPago] = useState('');
  // C-VIAJE-DIRECTO: el código del conductor con quien ya está ('' = como siempre). Fuera del
  // borrador a propósito: un código de anoche no se queda puesto para el viaje de mañana.
  const [directo, setDirecto] = useState('');
  const [errorDirecto, setErrorDirecto] = useState('');
  // C-VIAJE-PROGRAMADO: la reserva hecha (para el aviso verde) y la lista que se refresca.
  const [reservado, setReservado] = useState<string | null>(null);
  const [vueltaLista, setVueltaLista] = useState(0);
  const cuando = v.cuando;

  // La recogida arranca en la ubicación de ahora (se puede mover en el mapa de recogida).
  useEffect(() => {
    // Con un viaje anterior escrito, la recogida es la de ese viaje: no se pisa con la de ahora.
    if (v.recogidaLat || rellenado) return;
    // C-PEDIR-OTRA-VEZ: al instante la última ubicación conocida; después, la lectura nueva.
    let afinada = false;
    void ultimaUbicacionConocida().then((p) => {
      if (!p || afinada) return;
      cambiar('recogidaLat', String(p.lat));
      cambiar('recogidaLng', String(p.lng));
      cambiar('recogidaOrigen', 'gps');
    });
    void miUbicacion().then((p) => {
      if (!p) return;
      afinada = true;
      cambiar('recogidaLat', String(p.lat));
      cambiar('recogidaLng', String(p.lng));
      cambiar('recogidaOrigen', 'gps');
    });
    // Solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recogida = useMemo<Punto | null>(
    () => (v.recogidaLat ? { lat: Number(v.recogidaLat), lng: Number(v.recogidaLng) } : null),
    [v.recogidaLat, v.recogidaLng],
  );
  const destino = useMemo<Punto | null>(
    () => (v.destinoLat ? { lat: Number(v.destinoLat), lng: Number(v.destinoLng) } : null),
    [v.destinoLat, v.destinoLng],
  );
  // C-AVISO-BORRADOR-JUSTO (18 nov 2026): el aviso «Recuperamos lo que estabas escribiendo» mira
  // si AL ABRIR había un destino guardado; un destino elegido ahora no lo hace aparecer.
  const [destinoRecuperado, setDestinoRecuperado] = useState<boolean | null>(null);
  const [recuperadoAntes, setRecuperadoAntes] = useState(b.recuperado);
  if (b.recuperado !== recuperadoAntes) {
    // Se ajusta al cambiar «recuperado» (al abrir o al empezar de nuevo), no con cada letra.
    setRecuperadoAntes(b.recuperado);
    setDestinoRecuperado(b.recuperado ? v.destino.trim().length > 0 : null);
  }

  // C-RECOGIDA-REAL (18 nov 2026): la recogida con el GPS no tiene texto; se lee su calle para que el
  // viaje la lleve (el conductor, «Buscando tu moto» y «Mis viajes» ven la calle, no «Punto de
  // recogida»). Mientras se lee, no se cotiza; si no se puede leer, viaja «Tu ubicación actual».
  const claveRecogida = recogida && !v.recogida.trim() ? `${recogida.lat},${recogida.lng}` : '';
  const [calleActual, setCalleActual] = useState<{ clave: string; calle: string } | null>(null);
  useEffect(() => {
    if (!claveRecogida || !recogida) return;
    let vigente = true;
    // C-CALLE-CON-LIMITE: con tope de tiempo; si no llega, viaja «Tu ubicación actual».
    void calleDelPunto(recogida).then((calle) => {
      if (vigente) setCalleActual({ clave: claveRecogida, calle });
    });
    return () => {
      vigente = false;
    };
    // Solo cuando cambia el punto de la recogida.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveRecogida]);
  const calleRecogida = calleActual && calleActual.clave === claveRecogida ? calleActual.calle : '';
  const leyendoCalle = Boolean(claveRecogida) && calleActual?.clave !== claveRecogida;
  const textoRecogida =
    v.recogida.trim() || calleRecogida || textosPedirNuevo(idioma, servicio).ubicacionActual;

  // C-FIJAR-EN-MAPA: la casilla ya tiene su punto en el mapa y su dirección.
  const recogidaFijada = recogida != null && v.recogida.trim().length > 0;
  // C-MOVER-RECOGIDA, punto 4 (9 dic 2026): como «Confirm pickup» de Uber y DiDi, antes de pagar el
  // pasajero confirma en el mapa el pin de la recogida (en una universidad o un centro comercial la
  // calle sola no basta). Se recuerda el punto confirmado; si cambia, se vuelve a pedir.
  const [recogidaConfirmada, setRecogidaConfirmada] = useState('');
  const puntoRecogidaClave = recogida ? `${recogida.lat},${recogida.lng}` : '';
  const [pagarAlConfirmar, setPagarAlConfirmar] = useState(false);
  const destinoFijado = destino != null && v.destino.trim().length > 0;

  // C-CARGA-PRECIO-VIGENTE: todo lo que cambia el precio, en una sola clave.
  const claveCotizacion = useCallback(
    (cat: CategoriaViaje) =>
      claveDePrecio({
        ruta: `${v.recogidaLat},${v.recogidaLng}>${v.destinoLat},${v.destinoLng}`,
        paradas: v.paradas,
        categoria: cat,
        carga: esCarga ? { vehiculo: vehiculoCarga, ayudantes: nAyudantes } : null,
      }),
    [
      v.recogidaLat,
      v.recogidaLng,
      v.destinoLat,
      v.destinoLng,
      v.paradas,
      esCarga,
      vehiculoCarga,
      nAyudantes,
    ],
  );
  const claveRutaRef = useRef('');
  /** Lo que se manda a cotizar de este trayecto, para el servicio que sea (el elegido o el otro). */
  const cuerpoCotizar = useCallback(
    (
      deServicio: string,
      deCategoria: CategoriaViaje,
      intermedias: NonNullable<ReturnType<typeof paradasListas>>,
    ) => ({
      servicio: deServicio,
      categoria: deCategoria,
      origen: { ...recogida, direccion: textoRecogida, referencia: v.recogidaRef },
      ...(intermedias.length ? { paradas: intermedias } : {}),
      destino: {
        ...destino,
        direccion: v.destino.trim(),
        referencia: [v.destinoApto, v.destinoRef].filter((x) => x.trim()).join(' · '),
      },
      // C-QUIEN-PAGA-VIAJES: esta app muestra la tarifa de servicio de Divoox en su línea.
      tarifaServicio: true,
      // C-ESPERA-PUNTOS: esta app muestra «Tus puntos pagan el servicio».
      puntosEspera: true,
    }),
    [recogida, destino, textoRecogida, v.recogidaRef, v.destino, v.destinoApto, v.destinoRef],
  );
  const cotizar = useCallback(
    async (otraCategoria?: CategoriaViaje, conVuelta?: boolean) => {
      setError('');
      const vuelta =
        (conVuelta ?? (idaVueltaEn !== '' && idaVueltaEn === claveRutaRef.current)) && !esEnvio;
      if (!recogida) return setError(t.faltaOrigen);
      if (!destino || v.destino.trim().length < 3) return setError(t.faltaDestino);
      const intermedias = esEnvio ? [] : paradasListas(paradas);
      if (!intermedias) return setError(t.faltaParada);
      setTrabajando(true);
      // C-CARGA-PRECIO-VIGENTE: con qué ruta, categoría, vehículo y ayudantes se pidió este precio.
      const pedidoCon = claveCotizacion(otraCategoria ?? categoria);
      try {
        const r = await api.pedir<{ cotizacion: CotizacionViaje }>(
          'POST',
          '/datos/viajes/cotizar',
          {
            ...cuerpoCotizar(
              servicio,
              servicio === 'carro' ? (otraCategoria ?? categoria) : 'estandar',
              intermedias,
            ),
            ...(vuelta ? { idaVuelta: true } : {}),
            // C-RECARGO-NOCHE: una reserva se cotiza con SU hora (la tarifa nocturna depende de ella).
            ...(cuando ? { programadoPara: cuando } : {}),
            // C-CARGA: el vehículo y los ayudantes.
            ...(esCarga ? { vehiculo: vehiculoCarga, ayudantes: nAyudantes } : {}),
          },
        );
        // Si mientras llegaba la persona cambió algo (otro ayudante, otro vehículo, otro destino), ese
        // precio ya no es el suyo: se descarta y se pide el de lo que eligió ahora.
        if (!precioVigente(pedidoCon, claveRutaRef.current)) {
          setCotizacion(null);
          return;
        }
        setCotizacion(r.cotizacion);
        setIdaVueltaEn(r.cotizacion.idaVuelta === true ? claveRutaRef.current : '');
      } catch (x) {
        setCotizacion(null);
        // Una categoría recuperada del borrador que esta ciudad no ofrece vuelve al carro de siempre.
        if (x instanceof ErrorApi && x.campo === 'categoria') cambiar('categoria', 'estandar');
        if (x instanceof ErrorApi && x.campo === 'servicio') setSinServicioEn(claveRutaRef.current);
        // C-PRECIO-ZONA: este trayecto ya no tiene ida y vuelta: vuelve a solo ida.
        if (x instanceof ErrorApi && x.campo === 'idaVuelta') setIdaVueltaEn('');
        setError(x instanceof ErrorApi ? x.message : String(x));
      } finally {
        setTrabajando(false);
      }
    },
    [
      api,
      recogida,
      destino,
      cuerpoCotizar,
      v.destino,
      t,
      servicio,
      categoria,
      paradas,
      cambiar,
      idaVueltaEn,
      cuando,
      esCarga,
      esEnvio,
      vehiculoCarga,
      nAyudantes,
      claveCotizacion,
    ],
  );

  // Volver a cotizar sola 20 segundos antes de que venza el precio.
  const cotizarRef = useRef(cotizar);
  useEffect(() => {
    cotizarRef.current = cotizar;
  }, [cotizar]);
  useEffect(() => {
    if (!cotizacion) return;
    const vence = Date.parse(`${cotizacion.venceEn.replace(' ', 'T')}Z`);
    const espera = Math.max(5_000, vence - Date.now() - 20_000);
    const r = setTimeout(() => void cotizarRef.current(), espera);
    return () => clearTimeout(r);
  }, [cotizacion]);

  /**
   * C-FORMULARIO-POR-PASOS: «Siguiente» de un paso del envío. Pone el error al lado de cada casilla
   * que falla y, junto al botón, por qué no avanza. Devuelve si se puede seguir.
   */
  function validarPasoEnvio(clave: string): boolean {
    const f = new Map<string, string>();
    let motivo = '';
    if (clave === 'ruta') {
      if (!recogida) motivo = t.faltaOrigen;
      else if (!destinoFijado) motivo = t.faltaDestino;
    } else if (clave === 'paquete') {
      if (!v.paqueteDescripcion.trim()) f.set('paqueteDescripcion', tp.faltaQue);
      // C-ENVIO-A-NOMBRE-DE: el conductor dice este nombre en la tienda (nombre y apellido).
      if (!comoCarga && v.aNombreDe.trim().split(/\s+/).filter(Boolean).length < 2)
        f.set('aNombreDe', tp.faltaANombreDe);
      if (!v.sinProhibidos) f.set('sinProhibidos', t.faltaProhibidos);
      // C-CARGA-REFRIGERADA: la carga en frío dice a qué temperatura va y qué es.
      if (esCarga && vehiculoCarga === 'camion_refrigerado' && (!v.frioRango || !v.frioMercancia))
        f.set('frio', textosElegirCarga(idioma).faltaFrio);
    } else if (clave === 'recibe') {
      // C-CASILLA-CON-SU-TIPO: el nombre y el celular de quien recibe, con la pieza única.
      const malNombre = errorCasilla('nombre', v.destinatarioNombre, { idioma });
      if (malNombre)
        f.set('destinatarioNombre', v.destinatarioNombre.trim() ? malNombre : tp.faltaNombre);
      const malCel = errorCasilla('celular', v.destinatarioTelefono, { idioma });
      if (malCel)
        f.set('destinatarioTelefono', v.destinatarioTelefono.trim() ? malCel : tp.faltaCelular);
    }
    setFallosEnvio(f);
    setPorQue(motivo || (f.size ? textosPasos(idioma).falta : ''));
    return !motivo && !f.size;
  }

  async function pedir(pago: {
    metodoPago: string;
    usarSaldo?: boolean;
    pagoMovilParte?: number;
    conQuienPide?: boolean;
  }) {
    if (!cotizacion) return;
    setError('');
    setErrorPago('');
    // C-VIAJE-TERCERO: en efectivo, quien pide tiene que estar en el punto (se manda su ubicación).
    let paraOtro: ReturnType<typeof cuerpoParaOtro> | null = null;
    if (persona) {
      if (cuando) return setErrorPago(tpo.soloAhora);
      const ubicacion = pago.conQuienPide ? await miUbicacion({ aMano: true }) : null;
      if (pago.conQuienPide && !ubicacion) return setErrorPago(tpo.sinUbicacion);
      paraOtro = cuerpoParaOtro(persona, {
        conQuienPide: Boolean(pago.conQuienPide),
        ubicacion: ubicacion ? { lat: ubicacion.lat, lng: ubicacion.lng } : null,
      });
    }
    // C-ENVIO-SIN-SILENCIO (31 oct 2026, Richard en TestFlight): «Enviar» no hacía nada porque la
    // casilla de prohibidos no estaba marcada y el aviso salía arriba, fuera de la vista. Se avisa
    // aquí, junto al botón, antes de mandar nada.
    // C-METODO-PAGO-PANTALLA: todo lo que frena el pedido se dice DENTRO de «Método de pago», en
    // palabras; el pedido no sale hasta que se corrige.
    if (esEnvio) {
      // C-FORMULARIO-POR-PASOS: si algo de un paso anterior quedó mal, ese paso queda listo para
      // corregirlo al volver (con su error al lado de cada casilla).
      for (const clave of ['paquete', 'recibe'] as const)
        if (!validarPasoEnvio(clave)) {
          cambiar('pasoEnvio', clave);
          return setErrorPago(
            tn.faltaPaso(
              new Map(
                Object.entries(TEXTOS_PASOS_ENVIO[idioma === 'en' ? 'en' : 'es'].titulos),
              ).get(clave) ?? '',
            ),
          );
        }
    }
    // Una hora reservada que ya quedó muy cerca: se pide otra. NUNCA se cambia en silencio una
    // reserva por un viaje de ahora (la hora se queda como está hasta que la persona la cambie).
    if (cuando && reservaMuyCerca(cuando)) return setErrorPago(tn.horaCerca);
    setTrabajando(true);
    try {
      const r = await api.pedir<{
        viaje: { id: string; programadoPara?: string };
        pago?: Omit<Cobro, 'pedidoId'>;
        programado?: boolean;
      }>('POST', '/datos/viajes', {
        cotizacionId: cotizacion.id,
        // C-METODO-PAGO-PANTALLA: lo elegido en «Método de pago» (un método recuperado del borrador
        // que esta ciudad no tiene vuelve a la primera que sí ofrece; con todo pagado con saldo, «saldo»).
        metodoPago:
          pago.metodoPago === 'saldo' ||
          (cotizacion.metodosPago ?? ['efectivo', 'tarjeta']).some((m) => m === pago.metodoPago)
            ? pago.metodoPago
            : (cotizacion.metodosPago?.[0] ?? 'efectivo'),
        ...(pago.usarSaldo ? { usarSaldo: true } : {}),
        // C-PAGO-DIVIDIDO: la parte por Pago Móvil (el resto en efectivo).
        ...(pago.pagoMovilParte ? { pagoMovilParte: pago.pagoMovilParte } : {}),
        ...(esEnvio
          ? {
              paquete: {
                descripcion: v.paqueteDescripcion,
                tamano: comoCarga ? 'grande' : v.paqueteTamano || 'pequeno',
                valorDeclarado: textoAMonto(v.paqueteValor || '0', cotizacion.moneda),
                destinatario: { nombre: v.destinatarioNombre, telefono: v.destinatarioTelefono },
                ...(!comoCarga && v.aNombreDe.trim() ? { aNombreDe: v.aNombreDe.trim() } : {}),
                sinProhibidos: v.sinProhibidos,
                ...(esCarga &&
                vehiculoCarga === 'camion_refrigerado' &&
                v.frioRango &&
                v.frioMercancia
                  ? { frio: { rango: v.frioRango, mercancia: v.frioMercancia } }
                  : {}),
              },
            }
          : {}),
        ...(cuando ? { programadoPara: cuando } : {}),
        ...(paraOtro ? { paraOtro } : {}),
        // C-VIAJE-DIRECTO: con el código de su conductor, el viaje va solo a él (nunca en reserva).
        ...(directo && !cuando ? { directo } : {}),
        // C-CONDUCTOR-CONFIANZA: solo si la persona eligió («Pedir primero a»).
        ...(v.confianza && !(directo && !cuando) ? { confianza: v.confianza } : {}),
        // C-CUPON-DIVOOX: el regalo que vio; si ya no está, el servidor avisa en vez de pedir a ciegas.
        ...(cotizacion.regalo && pago.metodoPago !== 'tarjeta'
          ? { regalo: cotizacion.regalo.codigo }
          : {}),
      });
      // C-META-MEDICION: cada viaje o envío pedido (el servidor ya lo aceptó).
      medirViajePedido(servicio);
      setVerPago(false);
      if (r.programado) {
        await b.limpiar();
        setCotizacion(null);
        setReservado(r.viaje.programadoPara ?? cuando);
        setVueltaLista((n) => n + 1);
        return;
      }
      if (r.pago) {
        setCobro({ ...r.pago, pedidoId: r.viaje.id, viajeId: r.viaje.id });
        return;
      }
      await b.limpiar();
      alPedir(r.viaje.id);
    } catch (x) {
      // C-UN-VIAJE-UN-CONDUCTOR: ya tenía una carrera activa; el servidor no creó otra. Se dice
      // primero, con su conductor y su placa, y «Ver mi carrera».
      const activa = carreraActivaDe(x);
      if (activa) {
        setVerPago(false);
        setCarreraActiva(activa);
        return;
      }
      // C-METODO-PAGO-PANTALLA: el error se dice en la pantalla de pago, que sigue abierta con todo lo
      // elegido (p. ej. Pago Móvil ya no disponible: la nueva cotización lo apaga y pasa a Efectivo).
      setErrorPago(x instanceof ErrorApi ? x.message : String(x));
      // C-CONDUCTOR-CONFIANZA: si lo quitó en otra pantalla, vuelve a «que elija el servidor».
      if (x instanceof ErrorApi && x.campo === 'confianza') cambiar('confianza', '');
      // C-VIAJE-DIRECTO: ya no se pudo directo (se alejó, se ocupó, tope): vuelve a «como siempre»
      // y el motivo se dice junto a la fila, para que pida normal con un toque.
      if (x instanceof ErrorApi && x.campo === 'directo') {
        setDirecto('');
        setErrorDirecto(x.message);
      }
      // Si el precio venció entre medio, se trae uno nuevo.
      void cotizar();
    } finally {
      setTrabajando(false);
    }
  }

  // C-INICIO-NUEVO (borrador aprobado): «¿A dónde vas?» en su pantalla, lugares guardados en la fila
  // y el precio se pide solo apenas hay destino (Moto en 3 toques: Moto → Casa → Solicitar).
  const tn = textosPedirNuevo(idioma, servicio);
  const lugares = useLugares(api, Boolean(usuario));
  const [buscando, setBuscando] = useState<'destino' | 'recogida' | null>(
    buscarAlAbrir ? 'destino' : null,
  );
  const [claveDestino, setClaveDestino] = useState<string | null>(null);
  const ponerPunto = (
    de: 'recogida' | 'destino',
    p: Punto,
    direccion: string,
    origen: 'gps' | 'manual' = 'manual',
  ) => {
    if (de === 'recogida') cambiar('recogidaOrigen', origen);
    cambiar(`${de}Lat`, String(p.lat));
    cambiar(`${de}Lng`, String(p.lng));
    cambiar(de, direccion);
    if (de === 'destino') {
      cambiar('destinoRef', '');
      cambiar('destinoApto', '');
    } else cambiar('recogidaRef', '');
    setCotizacion(null);
    setError('');
  };
  // C-RECOGIDA-GPS-FRESCA: un borrador recuperado con la recogida que salió sola del GPS (no la que la
  // persona eligió) puede ser de otro sitio (en El Vigía, a 1,6 km): se vuelve a leer una vez y, si
  // cambió de lugar, se pone la de ahora. El pin se puede mover siempre con «Fijar en el mapa».
  const recogidaRefrescada = useRef(false);
  useEffect(() => {
    if (!b.recuperado || rellenado || recogidaRefrescada.current) return;
    if (!v.recogidaLat || v.tercero) return;
    if (!recogidaEsAutomatica(v.recogidaOrigen, v.recogidaRef)) return;
    recogidaRefrescada.current = true;
    void miUbicacion().then((p) => {
      if (!p) return;
      const guardada = { lat: Number(v.recogidaLat), lng: Number(v.recogidaLng) };
      if (recogidaDebeRefrescarse(guardada, p)) ponerPunto('recogida', p, '', 'gps');
    });
    // Una sola vez al recuperar el borrador.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.recuperado, v.recogidaLat]);
  const intentado = useRef('');
  const claveRuta = claveCotizacion(categoria);
  useEffect(() => {
    claveRutaRef.current = claveRuta;
  }, [claveRuta]);
  useEffect(() => {
    if (!recogida || !destino || cotizacion || trabajando || cobro || leyendoCalle) return;
    if (intentado.current === claveRuta) return;
    intentado.current = claveRuta;
    const conVueltaDeAntes = vieneConVuelta.current;
    vieneConVuelta.current = false;
    if (conVueltaDeAntes) setIdaVueltaEn(claveRuta);
    void cotizar(undefined, conVueltaDeAntes || undefined);
  }, [recogida, destino, cotizacion, trabajando, cobro, cotizar, claveRuta, leyendoCalle]);
  // C-CERCA-ANTES-DE-PEDIR (30 dic 2026, diseño aprobado por Richard) — todos los países: los libres cerca
  // de la recogida. Solo Moto y Carro para AHORA; sin datos (sin cobertura, apagado, sin red) todo
  // queda como siempre, y pedir nunca depende de esto.
  const servicioCerca: ServicioCerca | null =
    servicio === 'moto' || servicio === 'carro' ? servicio : null;
  const otroCerca = servicioCerca ? otroServicioCerca(servicioCerca) : 'carro';
  // De ida y vuelta es otro precio: también para la fila del otro servicio.
  const conVuelta = cotizacion
    ? cotizacion.idaVuelta === true
    : idaVueltaEn !== '' && idaVueltaEn === claveRuta;
  const trayecto = claveTrayecto({
    recogida: `${v.recogidaLat},${v.recogidaLng}`,
    destino: `${v.destinoLat},${v.destinoLng}`,
    paradas: v.paradas,
    idaVuelta: conVuelta,
  });
  const cerca = useCerca(recogida, {
    activo: servicioCerca != null && !cuando,
    cadaMs: destinoFijado ? MS_CERCA_ELIGIENDO : MS_CERCA_PORTADA,
    cotizaciones: destinoFijado
      ? [cotizacion?.id, precioGuardado(otroCerca, trayecto)?.cotizacion?.id]
          .filter(Boolean)
          .join(',')
      : '',
  });
  const datosCerca = cerca.datos;
  const conCerca =
    servicioCerca != null &&
    recogida != null &&
    (cerca.estado === 'si' || cerca.estado === 'moviendo') &&
    (!datosCerca || cercaDe(datosCerca, servicioCerca).abierto);
  const eligiendo = conCerca && datosCerca != null && destinoFijado;
  const precioDelOtro = useOtroPrecio({
    activo:
      eligiendo &&
      cotizacion != null &&
      datosCerca != null &&
      cercaDe(datosCerca, otroCerca).abierto,
    servicio: otroCerca,
    trayecto,
    cotizar: async () => {
      const r = await api.pedir<{ cotizacion: CotizacionViaje }>('POST', '/datos/viajes/cotizar', {
        ...cuerpoCotizar(otroCerca, 'estandar', paradasListas(paradas) ?? []),
        ...(conVuelta ? { idaVuelta: true } : {}),
      });
      return r.cotizacion;
    },
  });
  // El precio del elegido, a mano para cuando vuelva a él (solo el del carro de siempre o la moto).
  useEffect(() => {
    if (cotizacion && servicioCerca && categoria === 'estandar')
      guardarPrecio(servicioCerca, trayecto, cotizacion);
    // Solo cuando llega un precio nuevo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cotizacion]);
  const precioDelElegido =
    cotizacion ??
    (servicioCerca ? (precioGuardado(servicioCerca, trayecto)?.cotizacion ?? null) : null);
  useEffect(() => {
    alElegirComoIr?.(eligiendo);
    if (eligiendo) scrollRef.current?.scrollTo({ y: 0, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eligiendo]);
  // De quién ofrecer «Avísame»: del que no tiene a nadie libre (primero, del que está elegido).
  const sinNadie =
    eligiendo && servicioCerca && datosCerca
      ? ([servicioCerca, otroCerca] as const).find(
          (s) =>
            cercaDe(datosCerca, s).abierto &&
            cercaDe(datosCerca, s).cuantos === 0 &&
            // Del otro, solo si venía de ese (no se ofrece un carro a quien pidió moto y hay motos).
            (s === servicioCerca || rellenado),
        )
      : undefined;
  const conCategorias = servicio === 'carro' && (cotizacion?.opciones?.length ?? 0) > 1;
  const imagenServicio = esCarga
    ? (DIBUJO_CARGA.get(vehiculoCarga) ?? 0)
    : esMotocarga
      ? dibujoMotocarga
      : esEnvio
        ? (IMG_VIAJE.envios ?? 0)
        : servicio === 'carro'
          ? (new Map(Object.entries(IMG_VIAJE.carros)).get(categoria) ??
            IMG_VIAJE.carros.estandar ??
            0)
          : esMotocarro
            ? dibujoMotocarro
            : (IMG_VIAJE.moto ?? 0);
  const sinDestino = !destinoFijado;
  const estadoBoton = estadoBotonPedir({
    sinDestino,
    conCotizacion: Boolean(cotizacion),
    sinServicio: sinServicioEn !== '' && sinServicioEn === claveRuta,
  });
  // C-METODO-PAGO-PANTALLA: el botón final (en la pantalla de pago) dice lo de siempre; el de aquí,
  // con precio, lleva a «Método de pago».
  const textoSolicitar = persona
    ? tpo.pedirPara(
        servicio === 'carro'
          ? idioma === 'en'
            ? 'Car'
            : 'Carro'
          : esMotocarro
            ? nombreMotocarro(idioma === 'en' ? 'en' : 'es')
            : 'Moto',
        quien,
      )
    : cuando
      ? t.reservar
      : esCarga
        ? tn.solicitarCarga
        : esMotocarga
          ? tn.solicitarMotocarga
          : esEnvios
            ? tn.solicitarEnvio
            : servicio === 'carro'
              ? textoPedirViaje
              : tn.solicitar(categoria);
  // C-CERCA-ANTES-DE-PEDIR: «Pedir moto · $1.50» (el pin y el pago se confirman después, como siempre).
  const textoCerca =
    eligiendo && servicioCerca && cotizacion && !persona
      ? textosCerca(idioma).pedir(
          servicioCerca,
          formatearMonto(aPagar(cotizacion, v.metodo), cotizacion.moneda, idioma),
        )
      : null;
  const textoBoton = sinDestino
    ? tn.eligeDestino
    : estadoBoton === 'pedir'
      ? (textoCerca ?? tn.continuar)
      : textoSolicitar;
  const alBoton = () => {
    if (estadoBoton === 'elegir_destino') return setBuscando('destino');
    if (estadoBoton === 'apagado') return;
    if (estadoBoton === 'cotizar') return void cotizar();
    setErrorPago('');
    if (recogida && recogidaConfirmada !== puntoRecogidaClave) {
      setPagarAlConfirmar(true);
      return setMarcando('recogida');
    }
    setVerPago(true);
  };

  const elegirCuando =
    ver('ruta') && !persona ? (
      <ElegirCuando valor={cuando} cambiar={(iso) => cambiar('cuando', iso)} />
    ) : null;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 32,
          width: '100%',
          maxWidth: 640,
          alignSelf: 'center',
          gap: 12,
        }}
        testID="pedir-viaje"
      >
        {conCerca && servicioCerca && recogida ? (
          <CabeceraCerca
            servicio={servicioCerca}
            datos={datosCerca}
            recogida={recogida}
            destino={eligiendo ? destino : null}
            alElegir={(s) => void probarOtroServicio(s)}
          />
        ) : null}
        {eligiendo && servicioCerca && datosCerca ? (
          <ElegirComoIr
            servicio={servicioCerca}
            datos={datosCerca}
            precios={
              servicioCerca === 'moto'
                ? { moto: precioDelElegido, carro: precioDelOtro }
                : { moto: precioDelOtro, carro: precioDelElegido }
            }
            metodo={v.metodo}
            usarSaldo={v.usarSaldo !== false}
            alElegir={(s) => void probarOtroServicio(s)}
            alCambiarPago={alBoton}
          />
        ) : null}
        <AvisoBorrador
          // Solo si lo recuperado es algo que la persona escribió (un destino); la recogida sola es
          // la ubicación de siempre y no se avisa.
          visible={b.recuperado && !rellenado && destinoRecuperado === true}
          idioma={idioma}
          empezar={() => {
            // «Empezar de nuevo»: sin el aviso viejo y con la recogida otra vez en la ubicación de ahora.
            setError('');
            setCotizacion(null);
            setClaveDestino(null);
            void b.empezarDeNuevo().then(() => {
              // C-PEDIR-OTRA-VEZ: la recogida se llena AL INSTANTE con la última ubicación conocida
              // y después se afina con la lectura nueva (antes tardaba unos 5 s).
              let afinada = false;
              void ultimaUbicacionConocida().then((p) => {
                if (p && !afinada) ponerPunto('recogida', p, '', 'gps');
              });
              void miUbicacion().then((p) => {
                if (!p) return;
                afinada = true;
                ponerPunto('recogida', p, '', 'gps');
              });
            });
          }}
        />
        {/* C-FORMULARIO-POR-PASOS: en Envíos, la barra verde y el título del paso. */}
        {enPasos ? (
          <View testID="envio-por-pasos">
            <BarraDePasos
              indice={indiceDePaso(PASOS_ENVIO, pasoEnv)}
              total={PASOS_ENVIO.length}
              idioma={idioma}
            />
            <Text
              accessibilityRole="header"
              testID={`pasos-paso-${pasoEnv}`}
              style={{ fontSize: 22, fontWeight: '700', color: C.secundario }}
            >
              {new Map(Object.entries(tp.titulos)).get(pasoEnv) ?? ''}
            </Text>
          </View>
        ) : null}
        {/* C-VIAJE-TERCERO: «Para mí ▾» arriba a la derecha (Moto y Carro). */}
        {!esEnvio && ver('ruta') ? (
          <ChipParaQuien persona={persona} idioma={idioma} alTocar={() => setVerParaQuien(true)} />
        ) : null}
        {/* El encabezado del servicio: dibujo, titular y una frase. */}
        {/* Falta saber si hay algo que mostrar: el lugar, vacío (ni mapa ni encabezado que parpadee). */}
        {ver('ruta') && cerca.estado === 'cargando' ? (
          <View testID="cerca-lugar" style={{ height: 210 }} />
        ) : ver('ruta') && !conCerca ? (
          <View
            style={{
              backgroundColor: COLOR.superficie,
              borderRadius: 20,
              flexDirection: 'row',
              alignItems: 'center',
              padding: 16,
              minHeight: 120,
            }}
            testID="pedir-heroe"
          >
            <Image
              source={imagenServicio}
              style={{ width: 120, height: 96 }}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
            <View style={{ flex: 1, alignItems: 'flex-end' }}>
              <Text
                accessibilityRole="header"
                style={{ fontSize: 22, fontWeight: '700', color: C.secundario, textAlign: 'right' }}
              >
                {tn.heroe}
              </Text>
              <Text style={{ color: COLOR.textoSuave, textAlign: 'right', marginTop: 2 }}>
                {tn.heroeTexto}
              </Text>
            </View>
          </View>
        ) : null}
        {ver('ruta') && !conCerca && cerca.estado !== 'cargando' ? arriba : null}
        {esEnvios && ver('ruta') ? (
          // C-ENVIOS-DOS-TIPOS: A → B (Express) aquí mismo; Multipaquete (Flex) es para empresas
          // (C-BLOQUE-EN-LA-APP: se explica y se registra dentro de la app).
          <Segmentos
            opciones={[
              { clave: 'express', texto: tn.express },
              { clave: 'flex', texto: tn.flex },
            ]}
            activa="express"
            cambiar={(k) => {
              if (k === 'flex') router.push('/business');
            }}
            testID="envios-tipos"
          />
        ) : null}
        {conCerca ? null : elegirCuando}
        {reservado ? (
          <Tarjeta>
            <View testID="viaje-reservado" style={{ gap: 4 }}>
              <Text style={{ color: C.exito, fontWeight: '700', fontSize: 18 }}>
                {esEnvio ? t.reservadoEnvio : t.reservado}
              </Text>
              <Text style={{ color: C.secundario }}>{t.reservadoAyuda}</Text>
              <Text style={{ color: '#666B73' }}>
                {t.cancelaGratis}{' '}
                {horaCorta(new Date(Date.parse(reservado) - 60 * 60_000).toISOString(), idioma)}
              </Text>
            </View>
          </Tarjeta>
        ) : null}
        {/* La ruta: recogida (con «centrar» en la ubicación de ahora) y «¿A dónde vas?». */}
        {ver('ruta') ? (
          <>
            <View
              style={{
                borderWidth: 1,
                borderColor: COLOR.borde,
                borderRadius: 16,
                backgroundColor: '#FFFFFF',
              }}
              testID="pedir-ruta"
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 }}>
                <View
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: 8,
                    borderWidth: 4,
                    borderColor: C.secundario,
                  }}
                />
                <Pressable
                  style={{ flex: 1 }}
                  onPress={() => setBuscando('recogida')}
                  accessibilityRole="button"
                  testID="moto-recogida"
                >
                  {/* C-RECOGIDA-REAL: «Tu ubicación actual» con la calle debajo, como en el borrador. */}
                  <Text style={{ fontSize: 13, color: COLOR.textoSuave, fontWeight: '600' }}>
                    {persona
                      ? tpo.recogerA(quien)
                      : !v.recogida.trim() && calleRecogida
                        ? tn.ubicacionActual
                        : tn.recogerEn}
                  </Text>
                  <Text
                    numberOfLines={1}
                    testID={!v.recogida.trim() && calleRecogida ? 'moto-recogida-calle' : undefined}
                    style={{ fontSize: 16, fontWeight: '700', color: C.secundario }}
                  >
                    {v.recogida.trim() ||
                      (persona && !recogida ? tpo.dondeEsta(quien) : '') ||
                      calleRecogida ||
                      (recogida ? tn.ubicacionActual : tn.eligeRecogida)}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    void miUbicacion({ aMano: true }).then((p) => {
                      if (p) ponerPunto('recogida', p, '');
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={tn.centrar}
                  testID="moto-centrar"
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: COLOR.superficie,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icono nombre="locate-outline" tamano={20} color={C.secundario} />
                </Pressable>
              </View>
              <View style={{ height: 1, backgroundColor: COLOR.borde }} />
              <Pressable
                onPress={() => setBuscando('destino')}
                accessibilityRole="button"
                testID="moto-destino"
                style={{ flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 }}
              >
                <View
                  style={{ width: 16, height: 16, borderRadius: 4, backgroundColor: C.primario }}
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, color: COLOR.textoSuave, fontWeight: '600' }}>
                    {esEnvio ? tn.entregarEn : persona ? tpo.llevarA(quien) : t.destino}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: 16,
                      fontWeight: destinoFijado ? '700' : '400',
                      color: destinoFijado ? C.secundario : COLOR.textoSuave,
                    }}
                  >
                    {destinoFijado ? v.destino : tn.buscarDestino}
                  </Text>
                </View>
              </Pressable>
            </View>
            {/* C-FIJAR-EN-MAPA: «Fijar … en el mapa» de cada punto, con su propio texto. */}
            <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
              <Pressable
                onPress={() => setMarcando('recogida')}
                accessibilityRole="button"
                testID="moto-fijar-recogida"
                hitSlop={6}
              >
                <Text style={{ color: recogidaFijada ? C.exito : C.acento, fontWeight: '700' }}>
                  {textoFijarEnMapa(idioma, 'recogida', recogidaFijada)}
                </Text>
              </Pressable>
              {destinoFijado ? (
                <Pressable
                  onPress={() => setMarcando('destino')}
                  accessibilityRole="button"
                  testID="moto-fijar-destino"
                  hitSlop={6}
                >
                  <Text style={{ color: C.exito, fontWeight: '700' }}>
                    {textoFijarEnMapa(idioma, 'destino', true)} ·{' '}
                    {textosPuntoExacto(idioma).ajustar}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <LugaresFila
              lista={lugares.lista}
              cargada={lugares.cargada}
              elegido={claveDestino}
              alElegir={(l, f) => {
                if (l.lat == null || l.lng == null) return;
                ponerPunto('destino', { lat: l.lat, lng: l.lng }, l.direccion);
                if (l.referencia) cambiar('destinoRef', l.referencia);
                if (l.apto) cambiar('destinoApto', l.apto);
                setClaveDestino(f.clave);
              }}
              guardar={lugares.guardar}
              borrar={lugares.borrar}
              cerca={recogida}
            />
          </>
        ) : null}
        {/* C-CERCA-ANTES-DE-PEDIR: con el mapa arriba, la ruta va de primera y esto queda debajo. */}
        {conCerca && servicioCerca && datosCerca && !eligiendo ? (
          <LibresCerca servicio={servicioCerca} datos={datosCerca} />
        ) : null}
        {conCerca ? elegirCuando : null}
        {conCerca && !eligiendo ? arriba : null}
        {/* C-VIAJE-PARADAS: paradas intermedias, antes de ver el precio (Moto y Carro). */}
        {!esEnvio && destinoFijado ? (
          <EditorParadas
            paradas={paradas}
            cambiar={ponerParadas}
            maximo={cotizacion?.paradasMaximas ?? PARADAS_SIN_SABER}
            cerca={recogida}
          />
        ) : null}
        <AvisoCarreraActiva
          carrera={carreraActiva}
          idioma={idioma}
          alCerrar={() => setCarreraActiva(null)}
          alVer={(c) => {
            setCarreraActiva(null);
            alPedir(c.id);
          }}
        />
        <Modal
          visible={buscando != null}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setBuscando(null)}
          testID="moto-buscar-destino"
        >
          {buscando ? (
            <BuscarDestino
              modo={buscando}
              cerca={recogida}
              lugares={lugares.lista}
              lugaresCargados={lugares.cargada}
              guardar={lugares.guardar}
              borrar={lugares.borrar}
              volver={() => setBuscando(null)}
              elegir={(d) => {
                ponerPunto(buscando, d.punto, d.direccion);
                if (buscando === 'destino') setClaveDestino(d.clave ?? null);
                setBuscando(null);
              }}
              enMapa={() => {
                const de = buscando;
                setBuscando(null);
                setMarcando(de);
              }}
            />
          ) : null}
        </Modal>
        <Modal
          visible={marcando != null}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setMarcando(null)}
          testID="moto-punto-exacto"
        >
          {marcando ? (
            <PuntoExacto
              key={marcando}
              tipo={marcando === 'destino' ? 'destino' : esEnvio ? 'envio' : 'encuentro'}
              conApto={marcando === 'destino' && esEnvio}
              inicial={
                marcando === 'recogida'
                  ? { punto: recogida, direccion: v.recogida, referencia: v.recogidaRef }
                  : {
                      punto: destino,
                      direccion: v.destino,
                      referencia: v.destinoRef,
                      apto: v.destinoApto,
                    }
              }
              cerca={recogida}
              volver={() => {
                setMarcando(null);
                setPagarAlConfirmar(false);
              }}
              confirmar={(p) => {
                const de = marcando;
                // C-MOVER-RECOGIDA: el pin de la recogida quedó confirmado en el mapa. Si no se movió,
                // sigue al pago con el mismo precio; si se movió, se vuelve a cotizar.
                const movido = seMovio(de === 'recogida' ? recogida : destino, p.punto);
                // Sin mover, el punto queda tal cual (el precio no se vuelve a pedir por un temblor del mapa).
                if (de === 'recogida')
                  setRecogidaConfirmada(
                    movido ? `${p.punto.lat},${p.punto.lng}` : puntoRecogidaClave,
                  );
                const seguirAlPago = de === 'recogida' && pagarAlConfirmar && !movido;
                setPagarAlConfirmar(false);
                if (movido) {
                  cambiar(`${de}Lat`, String(p.punto.lat));
                  cambiar(`${de}Lng`, String(p.punto.lng));
                }
                if (p.direccion) cambiar(de, p.direccion);
                cambiar(de === 'recogida' ? 'recogidaRef' : 'destinoRef', p.referencia);
                if (de === 'destino') cambiar('destinoApto', p.apto);
                if (movido) setCotizacion(null);
                setMarcando(null);
                // Una hoja a la vez (C-NUNCA-EN-BLANCO): el pago se abre cuando el mapa ya se cerró.
                if (seguirAlPago) setTimeout(() => setVerPago(true), 450);
              }}
            />
          ) : null}
        </Modal>

        {/* «Tipo de viaje»: Moto, o las categorías de Carro que ofrece la ciudad con su precio
            (C-CARRO-CATEGORIAS); en Envíos, el tamaño del paquete (C-ENVIO-TAMANO). */}
        {ver('paquete') && (!eligiendo || conCategorias) ? (
          <Text style={{ fontSize: 18, fontWeight: '700', color: C.secundario, marginTop: 4 }}>
            {servicio === 'carro'
              ? tn.tipoCarro
              : esCarga
                ? tn.tipoCarga
                : esMotocarga
                  ? tn.tipoMotocarga
                  : esEnvios
                    ? tn.tipoEnvio
                    : tn.tipoViaje}
          </Text>
        ) : null}
        {conCategorias && cotizacion ? (
          <View style={{ gap: 8 }} accessibilityRole="radiogroup" testID="carro-categorias">
            {(cotizacion.opciones ?? []).map((o) => {
              const elegida = (cotizacion.categoria ?? 'estandar') === o.categoria;
              return (
                <TarjetaTipo
                  key={o.categoria}
                  imagen={
                    new Map(Object.entries(IMG_VIAJE.carros)).get(o.categoria) ?? imagenServicio
                  }
                  titulo={t.categorias[o.categoria]}
                  detalle={t.categoriasAyuda[o.categoria]}
                  precio={formatearMonto(o.total, cotizacion.moneda, idioma)}
                  elegida={elegida}
                  alTocar={() => {
                    if (elegida) return;
                    cambiar('categoria', o.categoria);
                    void cotizar(o.categoria);
                  }}
                  testID={`carro-categoria-${o.categoria}`}
                />
              );
            })}
          </View>
        ) : esCarga ? (
          ver('paquete') ? (
            <ElegirCarga
              idioma={idioma}
              vehiculo={vehiculoCarga}
              ayudantes={nAyudantes}
              opciones={cotizacion?.opcionesCarga ?? null}
              moneda={cotizacion?.moneda ?? null}
              alVehiculo={(x) => {
                cambiar('vehiculoCarga', x);
                setCotizacion(null);
              }}
              alAyudantes={(n) => {
                cambiar('ayudantes', String(n));
                setCotizacion(null);
              }}
              frio={{ rango: v.frioRango, mercancia: v.frioMercancia }}
              alFrio={(x) => {
                cambiar('frioRango', x.rango);
                cambiar('frioMercancia', x.mercancia);
              }}
              errorFrio={fallosEnvio.get('frio')}
            />
          ) : null
        ) : esMotocarga ? (
          // C-MOTOCARGA: su propia tarjeta, con su dibujo, para qué sirve y su precio.
          ver('paquete') ? (
            <TarjetaTipo
              imagen={dibujoMotocarga}
              titulo={nombreMotocarga(idioma)}
              detalle={paraQueMotocarga(idioma)}
              precio={cotizacion ? formatearMonto(cotizacion.total, cotizacion.moneda, idioma) : ''}
              elegida
              alTocar={() => undefined}
              testID="tipo-motocarga"
            />
          ) : null
        ) : esEnvios ? (
          ver('paquete') ? (
            <View style={{ gap: 6 }}>
              <View
                style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}
                accessibilityRole="radiogroup"
                testID="envio-tamano"
              >
                {TAMANOS_PAQUETE.map((x) => (
                  <Pildora
                    key={x}
                    texto={textoTamano(x)}
                    activa={(v.paqueteTamano || 'pequeno') === x}
                    alTocar={() => cambiar('paqueteTamano', x)}
                    rol="radio"
                  />
                ))}
              </View>
              <Text style={{ color: '#666B73', fontSize: 13 }}>
                {new Map(Object.entries(t.tamanoAyuda)).get(v.paqueteTamano || 'pequeno') ?? ''}
              </Text>
            </View>
          ) : null
        ) : eligiendo ? null : (
          <TarjetaTipo
            imagen={imagenServicio}
            titulo={
              servicio === 'carro'
                ? (new Map(Object.entries(t.categorias)).get(categoria) ?? t.tituloCarro)
                : esMotocarro
                  ? nombreMotocarro(idioma === 'en' ? 'en' : 'es')
                  : t.titulo
            }
            detalle={
              servicio === 'carro'
                ? (new Map(Object.entries(t.categoriasAyuda)).get(categoria) ?? '')
                : esMotocarro
                  ? paraQueMotocarro(idioma === 'en' ? 'en' : 'es')
                  : tn.motoDetalle
            }
            precio={cotizacion ? formatearMonto(cotizacion.total, cotizacion.moneda, idioma) : ''}
            elegida
            alTocar={() => undefined}
            testID="tipo-viaje"
          />
        )}

        {/* C-MOTOCARRO: al pedir Moto o Carro, el Motocarro es su propia opción (con la misma ruta). */}
        {(servicio === 'moto' || servicio === 'carro') &&
        ver('paquete') &&
        !SOLO_VIAJES &&
        OpcionMotocarro ? (
          <OpcionMotocarro punto={recogida} alAbrir={() => void probarOtroServicio('motocarro')} />
        ) : null}

        {/* C-CARGA-SE-VE: los vehículos de carga se ven aunque todavía no se puedan pedir. */}
        {!SOLO_VIAJES && !esEnvio && CargaYMudanzas ? <CargaYMudanzas punto={recogida} /> : null}

        {cotizacion && recogida && destino && ver('pagar') && !eligiendo ? (
          // C-MAPA-PRECIO-PEDIR: como Uber, DiDi e inDrive, el recorrido en un mapa pequeño junto al
          // precio. El precio no lo espera: el mapa se dibuja solo, aparte.
          <View testID="moto-precio-mapa">
            <MapaEntrega
              restaurante={recogida}
              casa={destino}
              repartidor={null}
              etiquetas={{
                restaurante: t.etiquetaRecogida,
                casa: t.etiquetaDestino,
                repartidor: t.etiquetaRecogida,
              }}
              alto={160}
              bajoDemanda
              vistaPrevia
            />
          </View>
        ) : null}
        {cotizacion && ver('pagar') ? (
          <View
            testID="moto-precio"
            style={{ backgroundColor: COLOR.superficie, borderRadius: 16, padding: 16, gap: 4 }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ flex: 1, color: '#666B73', fontWeight: '700' }}>
                {!SOLO_VIAJES && cotizacion.dePrueba
                  ? t.precioPrueba
                  : cotizacion.precioZona
                    ? t.precioZona
                    : t.precioFijo}
              </Text>
              <View style={{ alignItems: 'flex-end' }}>
                {/* C-CUPON-DIVOOX: con regalo y pago en mano, el precio de siempre tachado. */}
                {cotizacion.regalo && !tarjeta ? (
                  <Text
                    style={{ color: '#666B73', fontSize: 15, textDecorationLine: 'line-through' }}
                  >
                    {formatearMonto(cotizacion.total, cotizacion.moneda, idioma)}
                  </Text>
                ) : null}
                <Text style={{ fontSize: 26, fontWeight: '700', color: C.secundario }}>
                  {formatearMonto(
                    cotizacion.regalo && !tarjeta
                      ? pagaEnMano(cotizacion.total, cotizacion.regalo)
                      : cotizacion.total,
                    cotizacion.moneda,
                    idioma,
                  )}
                </Text>
              </View>
            </View>
            {/* C-PRECIO-ZONA: el precio fijo de la zona, dicho con su lugar, y la ida y vuelta. */}
            {cotizacion.precioZona ? (
              <Text testID="moto-precio-zona" style={{ color: '#666B73', fontSize: 13 }}>
                {cotizacion.dePrueba ? `${t.precioZona} · ` : ''}
                {t.precioZonaAyuda.replace('{lugar}', cotizacion.lugarZona ?? '')}
              </Text>
            ) : null}
            {/* C-RECARGO-NOCHE: la tarifa nocturna, dicha en una línea clara antes de pedir. */}
            {cotizacion.desglose?.especial ? (
              <Text testID="viaje-tarifa-especial" style={{ fontWeight: '600', fontSize: 14 }}>
                {idioma === 'es' ? 'Tarifa especial incluida' : 'Special fare included'} (+
                {cotizacion.desglose.especial.porcentaje}%)
              </Text>
            ) : null}
            {cotizacion.recargoNoche ? (
              <Text testID="moto-tarifa-nocturna" style={{ color: '#666B73', fontSize: 13 }}>
                {t.tarifaNocturna.replace(
                  '{pct}',
                  String(cotizacion.recargoNoche.pb / 100).replace(
                    '.',
                    idioma === 'es' ? ',' : '.',
                  ),
                )}
              </Text>
            ) : null}
            {cotizacion.ofertaIdaVuelta || cotizacion.idaVuelta ? (
              <View
                testID="moto-ida-vuelta"
                accessibilityRole="radiogroup"
                style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}
              >
                {[false, true].map((conVuelta) => {
                  const elegida = (cotizacion.idaVuelta === true) === conVuelta;
                  return (
                    <Pressable
                      key={String(conVuelta)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: elegida }}
                      testID={conVuelta ? 'moto-ida-vuelta-si' : 'moto-ida-vuelta-no'}
                      disabled={trabajando}
                      onPress={() => {
                        if (elegida) return;
                        void cotizar(undefined, conVuelta);
                      }}
                      style={{
                        flex: 1,
                        borderWidth: elegida ? 2 : 1,
                        borderColor: elegida ? C.secundario : '#D9DBDF',
                        borderRadius: 12,
                        padding: 10,
                      }}
                    >
                      <Text style={{ color: C.secundario, fontWeight: '700' }}>
                        {conVuelta ? t.idaVuelta : t.soloIda}
                      </Text>
                      {conVuelta && cotizacion.ofertaIdaVuelta ? (
                        <Text style={{ color: '#666B73' }}>
                          {formatearMonto(
                            cotizacion.ofertaIdaVuelta.total,
                            cotizacion.moneda,
                            idioma,
                          )}
                        </Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {cotizacion.idaVuelta ? (
              <Text testID="moto-ida-vuelta-ayuda" style={{ color: '#666B73', fontSize: 13 }}>
                {t.idaVueltaAyuda}
              </Text>
            ) : null}
            {/* C-QUIEN-PAGA-VIAJES: la tarifa de servicio de Divoox, aparte y a la vista, ANTES de
                pedir: el viaje, la tarifa y (arriba) el total. Nunca escondida dentro del precio. */}
            {/* C-ESPERA-PUNTOS: si sus puntos pagan el servicio, las cuatro líneas con bolívares. */}
            {cotizacion.puntosEspera?.usados ? (
              <DesgloseConPuntos cotizacion={cotizacion} idioma={idioma} />
            ) : (cotizacion.tarifaServicio ?? 0) > 0 ? (
              <View testID="moto-tarifa-servicio" style={{ gap: 2, marginTop: 4 }}>
                <View style={{ flexDirection: 'row' }}>
                  <Text style={{ flex: 1, color: '#666B73' }}>{t.precioDelViaje}</Text>
                  <Text style={{ color: '#666B73' }}>
                    {formatearMonto(
                      cotizacion.total - (cotizacion.tarifaServicio ?? 0),
                      cotizacion.moneda,
                      idioma,
                    )}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row' }}>
                  <Text style={{ flex: 1, color: '#666B73' }}>{t.tarifaServicio}</Text>
                  <Text style={{ color: '#666B73' }}>
                    {formatearMonto(cotizacion.tarifaServicio ?? 0, cotizacion.moneda, idioma)}
                  </Text>
                </View>
                <Text style={{ color: '#666B73', fontSize: 13 }}>
                  {cotizacion.quienPaga === 'mitad' ? t.tarifaServicioMitad : t.tarifaServicioAyuda}
                </Text>
              </View>
            ) : null}
            {cotizacion.regalo && !tarjeta ? (
              <LineaRegalo
                regalo={cotizacion.regalo}
                total={cotizacion.total}
                moneda={cotizacion.moneda}
                idioma={idioma}
              />
            ) : null}
            {cotizacion.regalo && tarjeta ? (
              <Text style={{ color: '#666B73', fontSize: 13 }}>{textosRegalo.soloEnMano}</Text>
            ) : null}
            {!SOLO_VIAJES && cotizacion.primeraCarreraEspera && !cotizacion.regalo ? (
              <Text testID="primera-carrera-espera" style={{ color: '#666B73', fontSize: 13 }}>
                {(idioma === 'en' ? TEXTOS_PROMO_FUNDADOR.en : TEXTOS_PROMO_FUNDADOR.es).espera}
              </Text>
            ) : null}
            {(cotizacion.multiplicadorPb ?? 10_000) > 10_000 ? (
              // C-CARRO-DINAMICA: se dice antes de pedir, con el multiplicador, como el mercado.
              <View testID="moto-dinamica" style={{ gap: 2, marginVertical: 4 }}>
                <Text style={{ color: C.secundario, fontWeight: '700' }}>
                  {t.dinamicaTitulo} ·{' '}
                  {textoMultiplicador(cotizacion.multiplicadorPb ?? 10_000, idioma)}
                </Text>
                <Text style={{ color: '#666B73', fontSize: 13 }}>{t.dinamicaAyuda}</Text>
              </View>
            ) : null}
            {cotizacion.precioCambio && cotizacion.totalAnterior != null ? (
              // C-RUTA-POR-CALLES: una línea discreta, antes de pedir, si el precio cambió.
              <Text testID="moto-precio-cambio" style={{ color: '#666B73', fontSize: 13 }}>
                {t.precioActualizado}{' '}
                {formatearMonto(cotizacion.totalAnterior, cotizacion.moneda, idioma)}
              </Text>
            ) : null}
            {/* C-BS-EN-MANO: lo que paga en mano en bolívares con la tasa fijada (y la tasa usada). */}
            {cotizacion.enMano && !tarjeta ? (
              <MontoEnMano
                testID="moto-precio-bs"
                monto={cotizacion.enMano}
                idioma={idioma === 'en' ? 'en' : 'es'}
                quien="pasajero"
                soloLocal
              />
            ) : cotizacion.referencia ? (
              <Text testID="moto-precio-bs" style={{ color: '#666B73', fontWeight: '700' }}>
                {textoReferencia(cotizacion.referencia, idioma)}
              </Text>
            ) : null}
            <Text style={{ color: '#666B73' }}>
              {textoDistancia(
                cotizacion.distanciaM / 1000,
                idioma,
                paisDelCodigoZona(cotizacion.zona.id),
              )}{' '}
              · {Math.max(1, Math.round(cotizacion.duracionS / 60))} {t.min}
            </Text>
            {/* C-METODO-PAGO-PANTALLA: cómo se paga se elige en su pantalla, después de «Continuar». */}
            {deudaPendiente ? (
              <Text style={{ color: '#666B73' }}>
                {t.deuda}{' '}
                {formatearMonto(deudaPendiente.monto, deudaPendiente.moneda ?? 'USD', idioma)}
              </Text>
            ) : null}
            {/* C-CUPON-DIVOOX: el código se agrega a la cuenta y el precio se vuelve a calcular. */}
            {cotizacion.regalo ? null : <AgregarCodigoRegalo alAgregar={() => void cotizar()} />}
          </View>
        ) : null}

        {/* C-SIN-CONDUCTORES-CERCA: si no hay conductores de este servicio conectados cerca, se dice
            ANTES de pedir, con la sugerencia del otro servicio (si de ese sí hay) y «Avísame». */}
        {cotizacion?.conductoresCerca &&
        !cotizacion.conductoresCerca.hay &&
        !eligiendo &&
        (servicio === 'moto' || servicio === 'carro') ? (
          <AvisoSinConductores
            servicio={servicio}
            otro={cotizacion.conductoresCerca.otro}
            origen={recogida ? { lat: recogida.lat, lng: recogida.lng } : null}
            alProbarOtro={(otro) => void probarOtroServicio(otro)}
          />
        ) : null}

        {/* C-FOTO-RECOGIDA: invitación discreta si sale de una dirección guardada sin fotos. */}
        {!esEnvio ? (
          <InvitacionFotoEntrada
            cotizacion={cotizacion}
            lugares={lugares.lista}
            alCambiar={() => void lugares.recargar()}
          />
        ) : null}

        {/* C-TEXTOS-POR-SERVICIO: cada servicio dice lo suyo. */}
        {ver('paquete') ? (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
            <Icono nombre="information-circle-outline" tamano={18} color={COLOR.textoSuave} />
            <Text style={{ color: '#666B73', flex: 1 }}>
              {servicio === 'carro'
                ? avisoCarro(t, cotizacion?.opciones)
                : comoCarga
                  ? tc.aviso
                  : esEnvios
                    ? t.avisoEnvio
                    : t.casco}
            </Text>
          </View>
        ) : null}

        {esEnvio && pasoEnv === 'paquete' ? (
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 18, fontWeight: '700', color: C.secundario, marginTop: 4 }}>
              {comoCarga ? tc.detalles : tn.detalles}
            </Text>
            <Campo
              etiqueta={comoCarga ? tc.que : t.paqueteQue}
              value={v.paqueteDescripcion}
              onChangeText={(x) => cambiarEnvio('paqueteDescripcion', x)}
              returnKeyType="done"
              placeholder={comoCarga ? tc.queEjemplo : t.paqueteQueEjemplo}
              error={fallosEnvio.get('paqueteDescripcion')}
              testID="envio-que"
            />
            {comoCarga ? null : (
              <Campo
                tipo="nombre"
                etiqueta={t.aNombreDe}
                value={v.aNombreDe}
                onChangeText={(x) => cambiarEnvio('aNombreDe', x)}
                returnKeyType="done"
                autoComplete="name"
                placeholder={tp.nombreEjemplo}
                error={fallosEnvio.get('aNombreDe')}
                testID="envio-a-nombre-de"
              />
            )}
            <Campo
              tipo="monto"
              etiqueta={t.paqueteValor}
              value={v.paqueteValor}
              onChangeText={(x) => cambiarEnvio('paqueteValor', x)}
              placeholder={tp.valorEjemplo}
              testID="envio-valor"
            />
            <Pressable
              onPress={() => cambiarEnvio('sinProhibidos', !v.sinProhibidos)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: v.sinProhibidos }}
              style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 8 }}
              testID="envio-prohibidos"
            >
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 6,
                  borderWidth: 2,
                  borderColor: v.sinProhibidos
                    ? C.exito
                    : fallosEnvio.has('sinProhibidos')
                      ? COLOR.error
                      : '#6B7078',
                  backgroundColor: v.sinProhibidos ? C.exito : '#fff',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {v.sinProhibidos ? (
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>✓</Text>
                ) : null}
              </View>
              <Text style={{ flex: 1, color: C.secundario }}>
                {comoCarga ? tc.sinProhibidos : t.sinProhibidos}
              </Text>
            </Pressable>
            {fallosEnvio.get('sinProhibidos') ? (
              <Text style={{ color: COLOR.error, fontSize: 13 }} testID="envio-prohibidos-error">
                {fallosEnvio.get('sinProhibidos')}
              </Text>
            ) : null}
          </View>
        ) : null}
        {esEnvio && pasoEnv === 'recibe' ? (
          <View style={{ gap: 4 }}>
            <Text style={{ color: '#666B73', marginBottom: 4 }}>{tp.recibeAyuda}</Text>
            <Campo
              tipo="nombre"
              etiqueta={t.destinatarioNombre}
              value={v.destinatarioNombre}
              onChangeText={(x) => cambiarEnvio('destinatarioNombre', x)}
              returnKeyType="done"
              autoComplete="name"
              placeholder={tp.nombreEjemplo}
              error={fallosEnvio.get('destinatarioNombre')}
              testID="envio-recibe-nombre"
            />
            <Campo
              tipo="celular"
              etiqueta={t.destinatarioTelefono}
              value={v.destinatarioTelefono}
              onChangeText={(x) => cambiarEnvio('destinatarioTelefono', x)}
              placeholder={idioma === 'en' ? 'Mobile number' : 'Número de celular'}
              error={fallosEnvio.get('destinatarioTelefono')}
              testID="envio-recibe-celular"
            />
          </View>
        ) : null}
        {esEnvios && pasoEnv === 'ruta' ? (
          // C-FLEX-RASTREAR: quien espera una caja la sigue con su número de seguimiento.
          <Pressable
            onPress={() => router.push('/packages')}
            accessibilityRole="button"
            testID="envios-rastrear"
          >
            <Text style={{ color: C.acento, fontWeight: '700', paddingVertical: 8 }}>
              {tn.rastrear}
            </Text>
          </Pressable>
        ) : null}

        {ver('pagar') && !cuando && (servicio === 'moto' || servicio === 'carro') ? (
          <PedirDirecto
            cotizacionId={cotizacion?.id ?? null}
            valor={directo}
            cambiar={(c) => {
              setDirecto(c);
              setErrorDirecto('');
            }}
            inicial={conductorInicial}
            error={errorDirecto}
          />
        ) : null}
        {ver('pagar') && !(directo && !cuando) ? (
          <PedirPrimeroA
            servicio={servicio}
            valor={v.confianza}
            cambiar={(x) => cambiar('confianza', x)}
            reserva={Boolean(cuando)}
          />
        ) : null}
        {ver('ruta') ? <MisProgramados recargar={vueltaLista} /> : null}
        {cobro?.clavePublica && ver('pagar') ? (
          <PagoTarjeta
            cobro={cobro}
            clavePublica={cobro.clavePublica}
            idioma={idioma}
            textos={{
              pagar: `${t.pagarViaje} ${cotizacion ? formatearMonto(cotizacion.total, cotizacion.moneda, idioma) : ''}`,
              cargando: t.cargandoTarjeta,
              sinFormulario: t.pagoNoDisponible,
              reintentar: t.reintentarPago,
            }}
            alPagar={() => {
              void b.limpiar();
              alPedir(cobro.viajeId);
            }}
          />
        ) : null}
        {ver('ruta') ? extras : null}
      </ScrollView>
      {/* C-METODO-PAGO-PANTALLA: «Método de pago», entre el precio y la solicitud. */}
      <Modal
        visible={verPago && cotizacion != null && !cobro}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setVerPago(false)}
        testID="moto-metodo-pago"
      >
        {verPago && cotizacion ? (
          <MetodoPago
            cotizacion={cotizacion}
            idioma={idioma}
            metodo={v.metodo}
            cambiarMetodo={(m) => cambiar('metodo', m)}
            usarSaldo={v.usarSaldo !== false}
            cambiarUsarSaldo={(x) => cambiar('usarSaldo', x)}
            reserva={Boolean(cuando)}
            textoBoton={textoSolicitar}
            trabajando={trabajando}
            error={errorPago}
            alSolicitar={(pago) => void pedir(pago)}
            volver={() => setVerPago(false)}
            paraOtro={persona}
            actualizar={() => void cotizar()}
          />
        ) : null}
      </Modal>
      {/* C-VIAJE-TERCERO: la hoja «¿Para quién es el viaje?». Al elegir a otra persona, la recogida
          queda vacía para poner dónde está ella (no es la ubicación de quien pide) y el viaje va para
          ahora; al volver a «Para mí», la recogida vuelve a la ubicación de ahora. */}
      <HojaParaQuien
        visible={verParaQuien}
        idioma={idioma}
        usuarioId={usuario?.id}
        elegida={persona}
        elegir={(p) => {
          const antes = persona ? pila(persona.nombre).toLocaleLowerCase() : '';
          const ahora = p ? pila(p.nombre).toLocaleLowerCase() : '';
          cambiar('tercero', p ? JSON.stringify(p) : '');
          if (antes === ahora) return;
          setCotizacion(null);
          if (p) {
            cambiar('cuando', '');
            cambiar('recogida', '');
            cambiar('recogidaLat', '');
            cambiar('recogidaLng', '');
            cambiar('recogidaRef', '');
          } else
            void miUbicacion().then((x) => {
              if (x) ponerPunto('recogida', x, '', 'gps');
            });
        }}
        cerrar={() => setVerParaQuien(false)}
      />
      {cobro?.clavePublica ? null : (
        <SafeAreaView
          edges={['bottom']}
          style={{ borderTopWidth: 1, borderColor: COLOR.borde, backgroundColor: '#FFFFFF' }}
        >
          <View
            style={{
              padding: 16,
              paddingBottom: 8,
              width: '100%',
              maxWidth: 640,
              alignSelf: 'center',
              gap: 8,
            }}
          >
            {error ? (
              <Text accessibilityRole="alert" style={{ color: C.acento, fontWeight: '700' }}>
                {error}
              </Text>
            ) : null}
            {sinNadie && recogida ? (
              <BotonAvisame key={sinNadie} servicio={sinNadie} origen={recogida} />
            ) : null}
            {enPasos ? (
              // C-FORMULARIO-POR-PASOS: «Atrás» y «Siguiente»; en el último paso, el botón de pedir.
              <BotonesDePasos
                idioma={idioma}
                porQue={porQue || null}
                testIDPorQue="envio-por-que"
                alAtras={pasoAntesEnvio ? () => irAlPasoEnvio(pasoAntesEnvio) : undefined}
                alSiguiente={() => {
                  const sigue = pasoSiguiente(PASOS_ENVIO, pasoEnv);
                  if (sigue && validarPasoEnvio(pasoEnv)) irAlPasoEnvio(sigue);
                }}
                testIDSiguiente="envio-siguiente"
                siguiente={
                  pasoEnv === 'pagar' ? (
                    <BotonGrande
                      texto={textoBoton}
                      alTocar={alBoton}
                      apagado={estadoBoton === 'apagado'}
                      cargando={trabajando}
                      testID="pedir-boton"
                    />
                  ) : undefined
                }
              />
            ) : (
              <BotonGrande
                texto={textoBoton}
                alTocar={alBoton}
                apagado={estadoBoton === 'apagado'}
                cargando={trabajando}
                testID="pedir-boton"
              />
            )}
          </View>
        </SafeAreaView>
      )}
    </View>
  );
}

/** Tarjeta de «Tipo de viaje»: dibujo, nombre, detalle y precio; la elegida con borde rojo. */
function TarjetaTipo({
  imagen,
  titulo,
  detalle,
  precio,
  elegida,
  alTocar,
  testID,
}: {
  imagen: number;
  titulo: string;
  detalle: string;
  precio: string;
  elegida: boolean;
  alTocar: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="radio"
      accessibilityState={{ checked: elegida }}
      testID={testID}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        borderRadius: 16,
        borderWidth: elegida ? 2 : 1,
        borderColor: elegida ? C.primario : COLOR.borde,
        backgroundColor: '#FFFFFF',
        minHeight: 72,
      }}
    >
      <Image
        source={imagen}
        style={{ width: 64, height: 48 }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '700', fontSize: 16, color: C.secundario }}>{titulo}</Text>
        <Text style={{ color: '#666B73', fontSize: 13 }}>{detalle}</Text>
      </View>
      {precio ? (
        <Text style={{ fontWeight: '700', fontSize: 16, color: C.secundario }}>{precio}</Text>
      ) : null}
    </Pressable>
  );
}

/** Los de Envíos, Carga, Motocarga y Motocarro (no viajan en la app de iPhone). */
const heroesDeOtros = (en: boolean) => ({
  envios: en
    ? ['Send or receive what you need', 'Fast, safe and tracked']
    : ['Envía o recibe lo que necesites', 'Rápido, seguro y con seguimiento'],
  carga: en
    ? ['Cargo and moving', 'Pickup, van or truck, with helpers']
    : ['Carga y mudanzas', 'Pick-up, van o camión, con ayudantes'],
  motocarga: en
    ? ['Cargo trike', 'For what won’t fit on a motorbike']
    : ['Motocarga', 'Para lo que no cabe en una moto'],
  motocarro: en
    ? ['Covered trike', 'Ride under a roof, room for several']
    : ['Motocarro', 'Viaja bajo techo, caben varios'],
});
const textosDeOtros = (en: boolean) => ({
  express: 'A → B (Express)',
  flex: en ? 'Multi-package (Flex)' : 'Multipaquete (Flex)',
  entregarEn: en ? 'Deliver to' : 'Entregar en',
  tipoEnvio: en ? 'Package type' : 'Tipo de envío',
  detalles: en ? 'Package details' : 'Detalles del paquete',
  rastrear: en ? 'Track a package' : 'Rastrear un paquete',
  solicitarEnvio: en ? 'Request delivery' : 'Solicitar envío',
  solicitarCarga: en ? 'Request vehicle' : 'Solicitar vehículo',
  tipoCarga: en ? 'Vehicle and helpers' : 'Vehículo y ayudantes',
  solicitarMotocarga: en ? 'Request cargo trike' : 'Solicitar motocarga',
  tipoMotocarga: en ? 'Vehicle' : 'Vehículo',
});

/** C-INICIO-NUEVO: textos del borrador aprobado para Moto, Carro y Envíos. */
function textosPedirNuevo(
  idioma: Idioma,
  servicio: 'moto' | 'carro' | 'envios' | 'carga' | 'motocarga' | 'motocarro',
) {
  const en = idioma === 'en';
  const heroes = new Map(
    Object.entries({
      moto: en
        ? ['Ride by moto', 'Fast, safe and affordable']
        : ['Viaja en moto', 'Rápido, seguro y económico'],
      carro: en
        ? ['Ride by car', 'Comfortable and safe for you and your family']
        : ['Viaja en carro', 'Cómodo y seguro para ti y tu familia'],
      ...(SOLO_VIAJES ? {} : heroesDeOtros(en)),
    }),
  );
  const heroe = heroes.get(servicio) ?? [];
  return {
    heroe: heroe[0] ?? '',
    heroeTexto: heroe[1] ?? '',
    ...((SOLO_VIAJES ? {} : textosDeOtros(en)) as ReturnType<typeof textosDeOtros>),
    recogerEn: en ? 'Pick up at' : 'Recoger en',
    ubicacionActual: en ? 'Your current location' : 'Tu ubicación actual',
    eligeRecogida: en ? 'Choose the pickup' : 'Elige dónde te recogemos',
    buscarDestino: en ? 'Search address or place' : 'Buscar dirección o lugar',
    centrar: en ? 'Use my current location' : 'Usar mi ubicación actual',
    tipoViaje: en ? 'Ride type' : 'Tipo de viaje',
    tipoCarro: en ? 'Car type' : 'Tipo de carro',
    motoDetalle: en ? '1 rider · helmet included' : '1 pasajero · casco incluido',
    eligeDestino: en ? 'Choose your destination' : 'Elige tu destino',
    // C-METODO-PAGO-PANTALLA: del precio a la pantalla «Método de pago».
    continuar: en ? 'Continue' : 'Continuar',
    faltaPaso: (paso: string) =>
      en
        ? `Something is missing in “${paso}.” Go back to complete it.`
        : `Falta completar «${paso}». Vuelve para completarlo.`,
    horaCerca: en
      ? 'The time you scheduled is too soon. Go back and pick a later time, or choose “Now.”'
      : 'La hora que reservaste ya está muy cerca. Vuelve y elige otra hora, o «Ahora».',
    solicitar: (c: CategoriaViaje) =>
      servicio === 'carro'
        ? c === 'xl'
          ? en
            ? 'Request SUV'
            : 'Solicitar camioneta'
          : en
            ? 'Request car'
            : 'Solicitar carro'
        : !SOLO_VIAJES && servicio === 'motocarro'
          ? en
            ? 'Request covered trike'
            : 'Solicitar motocarro'
          : en
            ? 'Request moto'
            : 'Solicitar moto',
  };
}

/** Las casillas del borrador de un envío o de una carga. */
function casillasDeEnvio(vehiculoInicial?: VehiculoCarga) {
  return {
    // C-ENVIOS: qué se envía y quién lo recibe.
    paqueteDescripcion: '',
    // C-ENVIO-TAMANO: sobre, pequeño, mediano o grande.
    paqueteTamano: 'pequeno',
    // C-CARGA: el vehículo y cuántos ayudantes (texto, para el borrador).
    vehiculoCarga: vehiculoInicial ?? 'pickup',
    ayudantes: '0',
    // C-CARGA-REFRIGERADA: temperatura y mercancía de la carga en frío ('' = sin elegir).
    frioRango: '',
    frioMercancia: '',
    paqueteValor: '',
    // C-ENVIO-A-NOMBRE-DE: nombre y apellido de la persona a cuyo nombre está la compra.
    aNombreDe: '',
    destinatarioNombre: '',
    destinatarioTelefono: '',
    sinProhibidos: false,
    // C-FORMULARIO-POR-PASOS: en Envíos, el paso en el que iba (vuelve al reabrir).
    pasoEnvio: '',
  };
}

/** C-FORMULARIO-POR-PASOS: los pasos de Envíos (A → B), en orden. */
const PASOS_ENVIO: readonly PasoDeFormulario[] = [
  { clave: 'ruta', casillas: ['recogida', 'destino'] },
  {
    clave: 'paquete',
    casillas: ['paqueteDescripcion', 'paqueteValor', 'aNombreDe', 'sinProhibidos'],
  },
  { clave: 'recibe', casillas: ['destinatarioNombre', 'destinatarioTelefono'] },
  { clave: 'pagar', casillas: ['metodo'] },
];

const TEXTOS_PASOS_ENVIO = {
  es: {
    titulos: {
      ruta: '¿De dónde a dónde?',
      paquete: 'Tu paquete',
      recibe: '¿Quién lo recibe?',
      pagar: 'Precio y pago',
    },
    faltaQue: 'Escribe qué envías.',
    faltaANombreDe: 'Escribe nombre y apellido de la persona a cuyo nombre está la compra.',
    faltaNombre: 'Escribe el nombre de quien lo recibe.',
    faltaCelular: 'Escribe su número de celular completo.',
    valorEjemplo: 'Opcional',
    nombreEjemplo: 'Nombre y apellido',
    recibeAyuda:
      'Le llega un mensaje de texto con el PIN de entrega y el enlace para seguir el envío.',
  },
  en: {
    titulos: {
      ruta: 'From where to where?',
      paquete: 'Your package',
      recibe: 'Who’s receiving it?',
      pagar: 'Price and payment',
    },
    faltaQue: 'Tell us what you’re sending.',
    faltaANombreDe: 'Enter the first and last name the purchase or package is under.',
    faltaNombre: 'Enter the name of the person receiving it.',
    faltaCelular: 'Enter their full mobile number.',
    valorEjemplo: 'Optional',
    nombreEjemplo: 'First and last name',
    recibeAyuda: 'They get a text with the delivery PIN and a link to follow the delivery.',
  },
};

/** Lo que queda de esos textos en la app que solo lleva viajes: nada. */
const SIN_PASOS = { titulos: {} } as typeof TEXTOS_PASOS_ENVIO.es;
const SIN_CARGA = {} as ReturnType<typeof textosCargaPedir>;

/** C-CARGA: los títulos de los pasos y los textos de la carga (mismo formulario que Envíos). */
function textosPasosCarga(idioma: Idioma) {
  const base = enIdioma(TEXTOS_PASOS_ENVIO, idioma);
  const en = idioma === 'en';
  return {
    ...base,
    titulos: {
      ...base.titulos,
      // C-MOTOCARGA: la Motocarga usa los mismos pasos (su tarjeta va en «Vehículo»).
      paquete: en ? 'Vehicle and cargo' : 'Vehículo y carga',
      recibe: en ? 'Who receives it?' : '¿Quién la recibe?',
    },
    faltaQue: en ? 'Tell us what you’re moving.' : 'Escribe qué vas a llevar.',
    recibeAyuda: en
      ? 'They get a text with the delivery PIN and a link to follow the vehicle. It can be you.'
      : 'Le llega un mensaje de texto con el PIN de entrega y el enlace para seguir el vehículo. Puedes ser tú.',
  };
}

function textosCargaPedir(idioma: Idioma, motocarga = false) {
  const en = idioma === 'en';
  return {
    detalles: en ? 'Your cargo' : 'Tu carga',
    que: en ? 'What are you moving?' : '¿Qué vas a llevar?',
    // C-MOTOCARGA: el ejemplo de la motocarga cabe en su cajón.
    queEjemplo: motocarga
      ? en
        ? 'For example: ten boxes, a chair and a fan'
        : 'Por ejemplo: diez cajas, una silla y un ventilador'
      : en
        ? 'For example: a fridge, a sofa and ten boxes'
        : 'Por ejemplo: una nevera, un sofá y diez cajas',
    sinProhibidos: en
      ? 'I’m not moving anything prohibited (weapons, drugs, hazardous materials, animals)'
      : 'No llevo nada prohibido (armas, drogas, materiales peligrosos, animales)',
    aviso: en
      ? 'The driver takes a photo of the cargo when loading it. Have it ready and tell them the floor and whether there’s an elevator.'
      : 'El conductor toma una foto de la carga al recogerla. Tenla lista y dile el piso y si hay ascensor.',
  };
}
