import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import {
  DOCUMENTOS_VEHICULO_PASAJEROS,
  ErrorApi,
  anuncioVigente,
  MOTOCARRO,
  MOTOCARGA,
  PLAZAS_MOTOCARRO,
  plazasMotocarro,
  ayudaMotocarro,
  ayudaMotocarga,
  ayudaCarroceria,
  diaDelAnuncio,
  textosAnuncio,
  esCarroceria,
  etiquetaCarroceria,
  plazasPorDefecto,
  type Carroceria,
  errorCasilla,
  filaSeguro,
  nombrePapelPais,
  faltaPapelesDeCarroceria,
  nombrePapelCarroceria,
  celularDeAmbulancia,
  llaveBorrador,
  papelesDeCarroceria,
  pasoVigente,
  useBorrador,
  type ServicioPasajeros,
} from '@tumbite/compartido';
import {
  AvisoBorrador,
  BarraDePasos,
  Boton,
  BotonesDePasos,
  COLOR,
  Campo,
  FUENTE,
  FormularioPorPasos,
  Icono,
  LETRA,
  RADIO,
  Text,
  alSalirTelefono,
  almacenTelefono,
  estadoPapel,
  fotoConOrigen,
  useSesion,
  type NombreIcono,
  type PasoVisible,
} from '@tumbite/movil';
import { FilaPapel } from '../servicios/FilaPapel';
import { detallePapelVehiculo } from '../servicios/papelesVehiculo';
import { CAMARA, POR_SERVICIO, deArchivos } from '../viajes/AltaPasajeros';
import { IMG } from '../piezas/recursos';
import {
  carroceriasDelCarro,
  esDeCarga,
  plazasAlElegir,
  esMotorizado,
  fotosQueFaltan,
  papelesDeAlta,
  serviciosParaActivar,
  opcionDeVehiculo,
  opcionesDeVehiculo,
  tipoDeOpcion,
  type OpcionVehiculo,
} from './tiposVehiculo';
import {
  type VehiculoDeFotos,
  faltaFotoFrente,
  lineaFaltaFoto,
  porQueNoTermina,
} from './vehiculoSinFotoLogica';

/**
 * C-AGREGA-TU-VEHICULO (27 nov 2026, orden de Richard, que lo vio en su Android: «no se entiende
 * dónde está el perfil, ni cómo agregar la moto, ni cómo elegir el tipo») — todos los países. UNA
 * sola entrada, «Agrega tu vehículo», como Uber y DoorDash: 1) con qué vas a trabajar (los cinco
 * siempre, en tarjetas de tamaño normal; si el elegido no sirve para sus servicios, aviso y un toque
 * para pedirlos), 2) los datos del vehículo con el nombre arriba de cada casilla, 3) las fotos y papeles,
 * y al terminar el vehículo REAL queda guardado en el servidor (`/datos/conductor/vehiculos`) y se
 * envía a revisión. Bicicleta y a pie no piden datos ni fotos. El paso vigente y lo escrito se
 * guardan en el borrador y solo se borran cuando el servidor confirmó.
 */

type Doc = { id: string; tipo: string; estado: string; motivo: string };
type Vehiculo = {
  id: string;
  tipo: string;
  marca: string;
  modelo: string;
  anio: number | null;
  color: string;
  placa: string;
  placaEstado?: string;
  plazas: number | null;
  /** C-CAMIONETA: la carrocería del carro (auto, camioneta, van, pick-up o camión). */
  carroceria?: string;
  estado: string;
  motivo: string;
  documentos: Doc[];
};
type Papeles = {
  ciudad: { pais: string };
  perfil: {
    placaNacional?: boolean;
    documentosVehiculo?: Partial<Record<string, string[]>>;
    /** C-MOTOCARRO: su país ofrece «Motocarro» al registrar el vehículo. */
    motocarro?: boolean;
    /** C-MOTOCARGA: su país ofrece «Motocarga» al registrar el vehículo. */
    motocarga?: boolean;
  };
};

const T = {
  es: {
    pasoTipo: '¿Con qué vas a trabajar?',
    ayudaTipo: 'Toca una opción. Puedes agregar otro vehículo después.',
    tipos: {
      moto: 'Moto',
      motocarro: 'Motocarro',
      motocarga: 'Motocarga',
      carro: 'Carro',
      scooter: 'Scooter',
      bicicleta: 'Bicicleta',
      a_pie: 'A pie',
    } as Record<string, string>,
    nombres: {
      moto: 'moto',
      motocarro: 'motocarro',
      motocarga: 'motocarga',
      carro: 'carro',
      scooter: 'scooter',
      bicicleta: 'bicicleta',
      a_pie: 'vehículo',
    } as Record<string, string>,
    enRevision: 'En revisión',
    // C-MOTOCARRO: lleva pasajeros y carga, bajo techo.
    motocarro: (a: string) =>
      `${a}. Haces viajes de Motocarro con pasajeros, pedidos de Motocarga y envíos.`,
    puestos: '¿Cuántos pasajeros caben? (sin contarte a ti)',
    // C-MOTOCARGA: lleva carga, no pasajeros.
    motocarga: (a: string) =>
      `${a}. Haces pedidos de Motocarga y envíos. No lleva pasajeros: no hace viajes de Moto.`,
    queCarro: '¿Qué tipo de vehículo de cuatro ruedas?',
    plazas: 'Plazas para pasajeros (sin contarte a ti)',
    avisoCarga:
      'Los vehículos de carga no llevan pasajeros: reciben los pedidos de Carga y mudanzas.',
    xl: 'Con 6 plazas o más también recibes los viajes de Camioneta.',
    pasoDatos: (v: string) => `Datos de tu ${v}`,
    ayudaDatos: 'Escríbelos como salen en el registro del vehículo.',
    pasoFotos: (v: string) => `Fotos de tu ${v}`,
    ayudaFotos: 'Toma las fotos ahora. Con la del frente y la de la placa puedes terminar.',
    marca: 'Marca',
    modelo: 'Modelo',
    anio: 'Año',
    color: 'Color',
    placa: 'Placa',
    estadoPlaca: 'Estado de la placa (dos letras)',
    // C-AMBULANCIA
    telefonoAmbulancia: 'Celular donde te llaman los clientes',
    telefonoMal: 'Escribe un celular válido, con código de país si hace falta.',
    avisoAmbulancia:
      'Los clientes de tu zona te llaman y acuerdan el precio contigo. Divoox no cobra. Un integrante del equipo revisa tu permiso sanitario y tu seguro antes de mostrarla.',
    escribe: (c: string) => `Escribe ${c}.`,
    deLaMarca: 'la marca',
    delModelo: 'el modelo',
    delColor: 'el color',
    estadoMal: 'Escribe las dos letras del estado de la placa (por ejemplo, FL).',
    revisa: 'Revisa las casillas marcadas.',
    eligeUno: 'Elige con qué vas a trabajar.',
    falta: (l: string) => `Falta: ${l}`,
    foto_frente: 'foto del frente',
    foto_placa: 'foto de la placa',
    faltaFrente: 'Falta la foto del frente.',
    fotosLeyendo: 'Estamos leyendo tus fotos.',
    fotosSinLeer: 'No pudimos leer tus fotos. Revisa tu conexión y vuelve a entrar.',
    terminar: 'Terminar',
    guardar: 'Guardar',
    guardado: (v: string) => `Tu ${v} quedó guardada y está en revisión.`,
    guardadoMasc: (v: string) => `Tu ${v} quedó guardado y está en revisión.`,
    guardadoAPie: 'Guardamos que trabajas a pie. Está en revisión.',
    sinEnviar: 'Tu vehículo quedó guardado, pero todavía no se pudo enviar a revisión.',
    revisaDespues: 'Te avisamos en cuanto el equipo lo revise.',
    volver: 'Volver a mi perfil',
    docsEn: 'Papeles que pide tu país',
    sirvePara: (l: string) => `Con este vehículo haces ${l}.`,
    activar: (l: string) => `Activar ${l}`,
    activado: (l: string) => `Pediste ${l}. El equipo lo revisa y te avisamos.`,
    sinCiudad: (l: string) =>
      `Tu vehículo queda guardado. Te avisamos apenas abramos ${l} en tu ciudad.`,
    servicios: {
      envios: 'envíos',
      comida: 'comida',
      moto: 'viajes en moto',
      carro: 'viajes en carro',
      carga: 'carga y mudanzas',
      motocarga: 'pedidos de Motocarga',
      motocarro: 'viajes de Motocarro',
    } as Record<string, string>,
    y: 'y',
  },
  en: {
    pasoTipo: 'What will you work with?',
    ayudaTipo: 'Tap one. You can add another vehicle later.',
    tipos: {
      moto: 'Motorbike',
      motocarro: 'Covered trike',
      motocarga: 'Cargo trike',
      carro: 'Car',
      scooter: 'Scooter',
      bicicleta: 'Bicycle',
      a_pie: 'On foot',
    } as Record<string, string>,
    nombres: {
      moto: 'motorbike',
      motocarro: 'covered trike',
      motocarga: 'cargo trike',
      carro: 'car',
      scooter: 'scooter',
      bicicleta: 'bicycle',
      a_pie: 'vehicle',
    } as Record<string, string>,
    enRevision: 'Under review',
    motocarro: (a: string) =>
      `${a}. You do Covered trike rides with passengers, Cargo trike jobs and deliveries.`,
    puestos: 'How many passengers fit? (not counting you)',
    motocarga: (a: string) =>
      `${a}. You do Cargo trike jobs and deliveries. It doesn’t carry riders: no motorbike rides.`,
    queCarro: 'What kind of four-wheel vehicle?',
    plazas: 'Passenger seats (not counting you)',
    avisoCarga: 'Cargo vehicles don’t carry riders: they get Cargo & moving jobs.',
    xl: 'With 6 or more seats you also get SUV rides.',
    pasoDatos: (v: string) => `Your ${v} details`,
    ayudaDatos: 'Type them as they appear on the vehicle registration.',
    pasoFotos: (v: string) => `Photos of your ${v}`,
    ayudaFotos: 'Take the photos now. With the front and plate photos you can finish.',
    marca: 'Make',
    modelo: 'Model',
    anio: 'Year',
    color: 'Color',
    placa: 'License plate',
    estadoPlaca: 'Plate state (two letters)',
    // C-AMBULANCIA
    telefonoAmbulancia: 'Phone where customers call you',
    telefonoMal: 'Enter a valid phone number, with country code if needed.',
    avisoAmbulancia:
      'Customers in your area call you and agree on the price with you. Divoox does not charge. A team member checks your health permit and insurance before it is shown.',
    escribe: (c: string) => `Enter ${c}.`,
    deLaMarca: 'the make',
    delModelo: 'the model',
    delColor: 'the color',
    estadoMal: 'Enter the two letters of the plate state (for example, FL).',
    revisa: 'Check the marked fields.',
    eligeUno: 'Choose what you will work with.',
    falta: (l: string) => `Missing: ${l}`,
    foto_frente: 'front photo',
    foto_placa: 'plate photo',
    faltaFrente: 'The front photo is missing.',
    fotosLeyendo: 'We’re loading your photos.',
    fotosSinLeer: 'We couldn’t load your photos. Check your connection and come back.',
    terminar: 'Finish',
    guardar: 'Save',
    guardado: (v: string) => `Your ${v} is saved and under review.`,
    guardadoMasc: (v: string) => `Your ${v} is saved and under review.`,
    guardadoAPie: 'We saved that you work on foot. It is under review.',
    sinEnviar: 'Your vehicle is saved, but it could not be sent for review yet.',
    revisaDespues: 'We will let you know as soon as the team reviews it.',
    volver: 'Back to my profile',
    docsEn: 'Documents your country asks for',
    sirvePara: (l: string) => `With this vehicle you do ${l}.`,
    activar: (l: string) => `Turn on ${l}`,
    activado: (l: string) => `You asked for ${l}. The team reviews it and lets you know.`,
    sinCiudad: (l: string) =>
      `Your vehicle stays saved. We will let you know as soon as ${l} opens in your city.`,
    servicios: {
      envios: 'deliveries',
      comida: 'food',
      moto: 'motorbike rides',
      carro: 'car rides',
      carga: 'cargo and moving',
      motocarga: 'Cargo trike jobs',
      motocarro: 'Covered trike rides',
    } as Record<string, string>,
    y: 'and',
  },
};

const PASOS = {
  tipo: { clave: 'tipo', casillas: ['tipo'] },
  datos: {
    clave: 'datos',
    casillas: ['marca', 'modelo', 'anio', 'color', 'placa', 'placaEstado', 'telefono'],
  },
  fotos: { clave: 'fotos', casillas: ['fotos'] },
} as const;

const ICONO_TIPO = new Map<string, NombreIcono>([
  ['scooter', 'speedometer-outline'],
  ['bicicleta', 'bicycle-outline'],
  ['a_pie', 'walk-outline'],
]);

/** Los borradores donde pudo quedar a medias el registro de un vehículo. */
const BORRADORES = [
  'driver-agregar-vehiculo',
  'driver-agregar-vehiculo-carga',
  'driver-agregar-vehiculo-motocarga',
  'driver-agregar-vehiculo-motocarro',
];

const de = (m: Record<string, string>, k: string) => new Map(Object.entries(m)).get(k);

export function AgregarVehiculo({
  servicios,
  alSalir,
  carroceriaInicial,
  motocargaInicial,
  motocarroInicial,
  vehiculoInicial,
}: {
  /**
   * Los servicios del conductor (comida, envios, moto, carro…). Los cinco tipos se ofrecen siempre;
   * con esto se avisa si el elegido no sirve para ellos y se ofrece encender los que sí.
   */
  servicios?: readonly string[];
  alSalir: () => void;
  /**
   * C-ANUNCIO-FLOTA-PESADA (9 dic 2026): el registro nace con «Carro» y esta carrocería ya elegidos
   * (el botón «Registrar mi camión»). Lleva su propio borrador, para que uno viejo de otra moto no
   * lo tape; la persona cambia a pick-up u otro camión si el suyo es otro.
   */
  carroceriaInicial?: Carroceria;
  /**
   * C-MOTOCARGA (13 dic 2026): el registro nace con «Motocarga» ya elegida (desde «Agregar un
   * servicio» de Motocarga). Lleva su propio borrador, como el del camión.
   */
  motocargaInicial?: boolean;
  /** C-MOTOCARRO (13 dic 2026): lo mismo con «Motocarro» (desde «Agregar un servicio» de Motocarro). */
  motocarroInicial?: boolean;
  /**
   * C-VEHICULO-SIN-FOTOS (26 dic 2026): el vehículo ya guardado al que le faltan las fotos. Nace en el
   * paso de fotos de ESE vehículo, con su propio borrador, y «Atrás» sale (sus datos ya están).
   */
  vehiculoInicial?: VehiculoDeFotos;
}) {
  const { api, idioma, usuario } = useSesion();
  const t = idioma === 'en' ? T.en : T.es;
  const b = useBorrador({
    formulario: vehiculoInicial
      ? `driver-agregar-vehiculo-fotos-${vehiculoInicial.id}`
      : carroceriaInicial
        ? 'driver-agregar-vehiculo-carga'
        : motocargaInicial
          ? 'driver-agregar-vehiculo-motocarga'
          : motocarroInicial
            ? 'driver-agregar-vehiculo-motocarro'
            : 'driver-agregar-vehiculo',
    cuenta: usuario?.id,
    inicial: {
      paso: 'tipo',
      tipo: carroceriaInicial
        ? 'carro'
        : motocargaInicial
          ? 'motocarga'
          : motocarroInicial
            ? 'motocarro'
            : '',
      vehiculoId: '',
      marca: '',
      modelo: '',
      anio: '',
      color: '',
      placa: '',
      placaEstado: '',
      carroceria: (carroceriaInicial ?? 'auto') as string,
      telefono: '',
      plazas: carroceriaInicial ? String(plazasPorDefecto(carroceriaInicial)) : '',
      ...(vehiculoInicial
        ? { paso: 'fotos', tipo: vehiculoInicial.tipo, vehiculoId: vehiculoInicial.id }
        : {}),
    },
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const v = b.valores;
  const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
  const [papeles, setPapeles] = useState<Papeles | null>(null);
  const [cargado, setCargado] = useState(false);
  const [fallos, setFallos] = useState<Map<string, string>>(new Map());
  const [porQue, setPorQue] = useState('');
  const [error, setError] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const [subiendo, setSubiendo] = useState('');
  const [hecho, setHecho] = useState<{ enviado: boolean; mensaje: string } | null>(null);
  /** El aviso de servicios: lo que se pidió (o que la ciudad todavía no los tiene). */
  const [activacion, setActivacion] = useState<{ tipo: string; texto: string; ok: boolean } | null>(
    null,
  );
  const [activando, setActivando] = useState(false);
  const [pedidos, setPedidos] = useState<string[]>([]);

  const cargar = useCallback(async () => {
    const [lista, p] = await Promise.all([
      api.pedir<{ vehiculos: Vehiculo[] }>('GET', '/datos/conductor/vehiculos'),
      api.pedir<Papeles>('GET', '/datos/conductor/papeles').catch(() => null),
    ]);
    setVehiculos(lista.vehiculos);
    setPapeles(p);
    setCargado(true);
    setError('');
    return lista.vehiculos;
  }, [api]);
  useEffect(() => {
    const primero = setTimeout(
      () =>
        void cargar().catch((x: unknown) =>
          setError(x instanceof ErrorApi ? x.message : String(x)),
        ),
      0,
    );
    return () => clearTimeout(primero);
  }, [cargar]);

  // Un paso de fotos sin vehículo guardado (borrador viejo): se vuelve a los datos.
  const { cambiar } = b;
  const sinVehiculoEnFotos =
    cargado && v.paso === 'fotos' && !vehiculos.some((x) => x.id === v.vehiculoId);
  useEffect(() => {
    if (!sinVehiculoEnFotos) return;
    // C-VEHICULO-SIN-FOTOS: ese vehículo ya no está (lo retiró): no hay datos que mostrar aquí.
    if (vehiculoInicial) alSalir();
    else cambiar('paso', 'datos');
  }, [sinVehiculoEnFotos, cambiar, vehiculoInicial, alSalir]);

  // C-MOTOCARGA y C-MOTOCARRO: la tarjeta elegida («motocarga» y «motocarro» se guardan como moto)
  // y el tipo que se guarda.
  const guardado = vehiculos.find((x) => x.id === v.vehiculoId) ?? null;
  // C-VEHICULO-SIN-FOTOS: abierto en sus fotos, manda lo que tiene guardado el servidor.
  const previo = vehiculoInicial ? guardado : null;
  const opcion = previo ? opcionDeVehiculo(previo) : v.tipo;
  const tipo = tipoDeOpcion(opcion);
  const conMotor = esMotorizado(tipo);
  const pasos: PasoVisible[] = [];
  const pais = papeles?.ciudad.pais ?? null;
  const placaNacional = Boolean(papeles?.perfil.placaNacional);
  const carroceriaPuesta = previo ? (previo.carroceria ?? 'auto') : v.carroceria;
  const carroceria: Carroceria = esCarroceria(carroceriaPuesta) ? carroceriaPuesta : 'auto';
  // C-AMBULANCIA: el dueño de una ambulancia pone su celular y sube permiso sanitario y seguro.
  const esAmbulancia = tipo === 'carro' && carroceria === 'ambulancia';
  const anuncioCarga = anuncioVigente('conductores', diaDelAnuncio());
  const pistaCarga = anuncioCarga ? textosAnuncio(anuncioCarga, idioma).pistaRegistro : undefined;
  // C-CAMIONETA: «Datos de tu camioneta de pasajeros», «Your SUV details».
  const nombre =
    tipo === 'carro' && carroceria !== 'auto'
      ? idioma === 'en' && carroceria === 'camioneta'
        ? etiquetaCarroceria(carroceria, 'en')
        : etiquetaCarroceria(carroceria, idioma).toLowerCase()
      : (de(t.nombres, opcion) ?? t.nombres.moto ?? '');
  // C-VEHICULO-SIN-FOTOS: sin la foto del frente no se termina (sin ella no se puede conectar).
  const sinFrente = faltaFotoFrente(guardado?.documentos ?? []);
  const delServicio: ServicioPasajeros = tipo === 'carro' ? 'carro' : 'moto';
  const porServicio = tipo === 'carro' ? POR_SERVICIO.carro : POR_SERVICIO.moto;
  const textosServicio = idioma === 'en' ? porServicio.en : porServicio.es;

  const poner = (campo: string, x: string) => {
    b.cambiar(campo as 'marca', x);
    setPorQue('');
    setFallos((f) => {
      if (!f.has(campo)) return f;
      const n = new Map(f);
      n.delete(campo);
      return n;
    });
  };
  const irAlPaso = (clave: string) => {
    setFallos(new Map());
    setPorQue('');
    setError('');
    b.cambiar('paso', clave);
  };

  /** Elegir el tipo: si ya hay uno guardado sin enviar, se retoman sus datos (no se duplica). */
  function elegir(nuevo: OpcionVehiculo) {
    b.cambiar('tipo', nuevo);
    setPorQue('');
    // C-MOTOCARRO: los puestos nacen en los de siempre si venían de un carro fuera de rango.
    if (nuevo === 'motocarro' && plazasMotocarro(Number(v.plazas)) !== Number(v.plazas))
      b.cambiar('plazas', '');
    const previo = vehiculos.find(
      (x) =>
        opcionDeVehiculo(x) === nuevo && (x.estado === 'registrado' || x.estado === 'rechazado'),
    );
    if (previo) {
      b.cambiar('vehiculoId', previo.id);
      if (!v.marca && !v.modelo && !v.placa) {
        b.cambiar('marca', previo.marca);
        b.cambiar('modelo', previo.modelo);
        b.cambiar('anio', previo.anio ? String(previo.anio) : '');
        b.cambiar('color', previo.color);
        b.cambiar('placa', previo.placa);
        b.cambiar('placaEstado', previo.placaEstado ?? '');
        if (nuevo === 'motocarro' && previo.plazas) b.cambiar('plazas', String(previo.plazas));
        if (previo.tipo === 'carro') {
          b.cambiar('carroceria', previo.carroceria ?? 'auto');
          b.cambiar('plazas', previo.plazas ? String(previo.plazas) : '');
        }
      }
    } else if (guardado && opcionDeVehiculo(guardado) !== nuevo) b.cambiar('vehiculoId', '');
  }

  function validarDatos(): boolean {
    const f = new Map<string, string>();
    if (!v.marca.trim()) f.set('marca', t.escribe(t.deLaMarca));
    if (!v.modelo.trim()) f.set('modelo', t.escribe(t.delModelo));
    if (!v.color.trim()) f.set('color', t.escribe(t.delColor));
    const anio = errorCasilla('anioVehiculo', v.anio, { idioma, pais, obligatorio: true });
    if (anio) f.set('anio', anio);
    const placa = errorCasilla('placa', v.placa, { idioma, pais, obligatorio: true });
    if (placa) f.set('placa', placa);
    if (!placaNacional && !/^[A-Za-z]{2}$/.test(v.placaEstado.trim()))
      f.set('placaEstado', t.estadoMal);
    // C-AMBULANCIA: el celular donde te llaman los clientes.
    if (esAmbulancia && !celularDeAmbulancia(v.telefono)) f.set('telefono', t.telefonoMal);
    setFallos(f);
    setPorQue(f.size ? t.revisa : '');
    return !f.size;
  }

  /** Crea el vehículo real en el servidor (o corrige el que ya estaba sin enviar). */
  async function guardarVehiculo(): Promise<string | null> {
    const cuerpo = {
      tipo,
      marca: conMotor ? v.marca.trim() : '',
      modelo: conMotor ? v.modelo.trim() : '',
      anio: conMotor && v.anio ? Number(v.anio) : null,
      color: conMotor ? v.color.trim() : '',
      placa: conMotor ? v.placa.trim() : '',
      placaEstado: conMotor ? v.placaEstado.trim() : '',
      // C-CAMIONETA: la carrocería y las plazas para pasajeros que eligió.
      ...(tipo === 'carro'
        ? {
            carroceria: v.carroceria as Carroceria,
            plazas: Number(v.plazas) || plazasPorDefecto(carroceria),
          }
        : {}),
      // C-MOTOCARRO: la de tres ruedas cerrada va como moto con su marca y sus puestos.
      ...(opcion === 'motocarro'
        ? {
            carroceria: MOTOCARRO,
            plazas: Number(v.plazas) || PLAZAS_MOTOCARRO.porDefecto,
          }
        : {}),
      // C-MOTOCARGA: la moto de tres ruedas con cajón va como moto con su marca.
      ...(opcion === 'motocarga' ? { carroceria: MOTOCARGA } : {}),
    };
    // C-AMBULANCIA: el celular (y la zona del conductor) de la ambulancia se guardan en su ficha.
    const fichaAmbulancia = (id: string) =>
      esAmbulancia
        ? api.pedir('PUT', `/datos/conductor/vehiculos/${id}/ambulancia`, {
            telefono: v.telefono.trim(),
            disponible: true,
          })
        : Promise.resolve(null);
    const editable =
      guardado && (guardado.estado === 'registrado' || guardado.estado === 'rechazado');
    if (editable) {
      await api.pedir('PUT', `/datos/conductor/vehiculos/${guardado.id}`, cuerpo);
      await fichaAmbulancia(guardado.id);
      return guardado.id;
    }
    // Ya en revisión (llegó solo al subir lo que faltaba): no se edita ni se duplica.
    if (guardado) return guardado.id;
    const r = await api.pedir<{ id: string }>('POST', '/datos/conductor/vehiculos', cuerpo);
    await fichaAmbulancia(r.id);
    return r.id;
  }

  /** Un error del servidor de una casilla va debajo de ella y lleva al paso donde está. */
  function errorDelServidor(x: unknown) {
    if (x instanceof ErrorApi && x.campo && PASOS.datos.casillas.some((c) => c === x.campo)) {
      setFallos(new Map([[x.campo, x.message]]));
      setPorQue(t.revisa);
      b.cambiar('paso', 'datos');
    } else setPorQue(x instanceof ErrorApi ? x.message : String(x));
  }

  async function guardarYSeguir() {
    setTrabajando(true);
    setPorQue('');
    try {
      const id = await guardarVehiculo();
      if (id) b.cambiar('vehiculoId', id);
      await cargar();
      irAlPaso('fotos');
    } catch (x) {
      errorDelServidor(x);
    } finally {
      setTrabajando(false);
    }
  }

  async function subir(clave: string, origen: 'camara' | 'archivos') {
    // Si la lista no cargó (sin señal), el vehículo guardado igual se conoce por su id.
    const id = guardado?.id ?? v.vehiculoId;
    if (!id) return;
    setPorQue('');
    try {
      const foto = await fotoConOrigen(idioma, CAMARA, deArchivos, origen);
      if (!foto) return;
      setSubiendo(clave);
      const blob = await (await fetch(foto.uri)).blob();
      await api.subirFoto(blob, `/datos/conductor/vehiculos/${id}/documentos?tipo=${clave}`);
      await cargar();
    } catch (x) {
      setPorQue(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setSubiendo('');
    }
  }

  function mensajeGuardado() {
    if (tipo === 'a_pie') return t.guardadoAPie;
    const masculino =
      tipo === 'scooter' ||
      opcion === 'motocarro' ||
      (tipo === 'carro' && (carroceria === 'auto' || carroceria.startsWith('camion')));
    return masculino ? t.guardadoMasc(nombre) : t.guardado(nombre);
  }

  /** Terminado desde sus fotos: se tira el borrador donde había quedado a medias ESE vehículo. */
  async function limpiarBorradorDe(id: string) {
    for (const f of BORRADORES) {
      const llave = llaveBorrador(f, usuario?.id);
      const texto = await almacenTelefono.leer(llave);
      if (texto?.includes(`"vehiculoId":"${id}"`)) await almacenTelefono.borrar(llave);
    }
  }

  /** Al terminar: se guarda (bicicleta y a pie) y se envía a revisión. */
  async function terminar() {
    if (conMotor && sinFrente) return setPorQue(t.faltaFrente);
    // Ya aprobado (solo se le pidió la foto): no se vuelve a enviar a revisión.
    if (guardado?.estado === 'aprobado') return alSalir();
    setTrabajando(true);
    setPorQue('');
    try {
      const id = conMotor ? v.vehiculoId : await guardarVehiculo();
      if (!id) return;
      if (!conMotor) b.cambiar('vehiculoId', id);
      try {
        await api.pedir('POST', `/datos/conductor/vehiculos/${id}/enviar`, {});
      } catch (x) {
        // Lo que falta lo dice el servidor; el vehículo queda guardado y el borrador se conserva.
        setHecho({ enviado: false, mensaje: x instanceof ErrorApi ? x.message : String(x) });
        return;
      }
      await b.limpiar();
      if (vehiculoInicial)
        await limpiarBorradorDe(id).catch((x: unknown) => console.warn('borrador', x));
      setHecho({ enviado: true, mensaje: mensajeGuardado() });
    } catch (x) {
      errorDelServidor(x);
    } finally {
      setTrabajando(false);
    }
  }

  function alSiguiente(clave: string): boolean {
    if (clave === 'tipo') {
      if (!tipo) {
        setPorQue(t.eligeUno);
        return false;
      }
      setPorQue('');
      return true;
    }
    if (clave === 'datos') {
      if (!validarDatos()) return false;
      void guardarYSeguir();
      return false;
    }
    // C-CARGA-REFRIGERADA: el refrigerado tampoco termina sin la foto del equipo de frío y el permiso.
    const papelesFrio =
      tipo === 'carro' ? faltaPapelesDeCarroceria(carroceria, guardado?.documentos ?? []) : [];
    const nombreFalta = (f: string) =>
      f === 'foto_frente'
        ? t.foto_frente
        : f === 'foto_placa'
          ? t.foto_placa
          : (nombrePapelCarroceria(f, idioma === 'en' ? 'en' : 'es') ?? f);
    const falta = [...papelesFrio, ...fotosQueFaltan(guardado?.documentos ?? [])];
    if (falta.length) {
      setPorQue(t.falta(falta.map(nombreFalta).join(', ')));
      return false;
    }
    setPorQue('');
    return true;
  }

  // ───── El resultado ─────
  if (hecho)
    return (
      <View style={{ gap: 16 }} testID="agregar-vehiculo-listo">
        <View
          style={{
            backgroundColor: hecho.enviado ? COLOR.exitoSuave : COLOR.superficie,
            borderRadius: RADIO.l,
            borderWidth: 1,
            borderColor: COLOR.borde,
            padding: 16,
            gap: 8,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icono
              nombre={hecho.enviado ? 'checkmark-circle' : 'alert-circle-outline'}
              tamano={26}
              color={hecho.enviado ? COLOR.exito : COLOR.textoSuave}
            />
            <Text
              style={{
                flex: 1,
                fontFamily: FUENTE.tituloMedio,
                fontSize: 18,
                color: hecho.enviado ? COLOR.exito : COLOR.texto,
              }}
              accessibilityRole="alert"
            >
              {hecho.enviado ? hecho.mensaje : t.sinEnviar}
            </Text>
          </View>
          {hecho.enviado ? (
            <Text style={LETRA.secundario}>{t.revisaDespues}</Text>
          ) : (
            <Text style={LETRA.cuerpo} testID="agregar-vehiculo-falta">
              {hecho.mensaje}
            </Text>
          )}
        </View>
        <Boton texto={t.volver} alTocar={alSalir} testID="agregar-vehiculo-volver" />
      </View>
    );

  // ───── Los pasos ─────
  const disponibles = opcionesDeVehiculo(
    Boolean(papeles?.perfil.motocarro),
    Boolean(papeles?.perfil.motocarga),
  );
  const suyos = servicios ? [...servicios, ...pedidos] : undefined;
  // C-MOTOCARGA: con la motocarga se ofrece encender Motocarga (no Moto). C-MOTOCARRO: con el
  // motocarro, Motocarro y Motocarga.
  const paraActivar = tipo
    ? serviciosParaActivar(
        tipo,
        suyos,
        opcion === 'motocarga' ? MOTOCARGA : opcion === 'motocarro' ? MOTOCARRO : carroceria,
      )
    : [];
  const lista = (ids: readonly string[]) => {
    const n = ids.map((s) => de(t.servicios, s) ?? s);
    return n.length > 1 ? `${n.slice(0, -1).join(', ')} ${t.y} ${n[n.length - 1]}` : (n[0] ?? '');
  };

  /** Un toque: pide los servicios con los que este vehículo sí trabaja (el equipo los revisa). */
  async function activarServicios(ids: readonly string[]) {
    setActivando(true);
    setPorQue('');
    const hechos: string[] = [];
    for (const s of ids)
      try {
        await api.pedir('POST', `/datos/conductor/servicios/${s}/solicitar`, {});
        hechos.push(s);
      } catch {
        // Ese servicio todavía no abre en su ciudad: el vehículo igual se guarda.
      }
    setPedidos((p) => [...p, ...hechos]);
    setActivacion({
      tipo: opcion,
      ok: hechos.length > 0,
      texto: hechos.length ? t.activado(lista(hechos)) : t.sinCiudad(lista(ids)),
    });
    setActivando(false);
  }
  const avisoVisto = activacion?.tipo === opcion ? activacion : null;
  pasos.push({
    clave: PASOS.tipo.clave,
    casillas: PASOS.tipo.casillas,
    titulo: t.pasoTipo,
    ayuda: t.ayudaTipo,
    contenido: (
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }} testID="vehiculo-tipos">
          {disponibles.map((id) => {
            const elegido = opcion === id;
            const enRevision = vehiculos.some(
              (x) => opcionDeVehiculo(x) === id && x.estado === 'en_revision',
            );
            const imagen =
              id === 'moto'
                ? IMG.flotaMoto
                : id === 'motocarro'
                  ? IMG.flotaMotocarro
                  : id === 'motocarga'
                    ? IMG.flotaMotocarga
                    : id === 'carro'
                      ? IMG.flotaCarro
                      : null;
            return (
              <Pressable
                key={id}
                testID={`vehiculo-tipo-${id}`}
                disabled={enRevision}
                onPress={() => elegir(id)}
                accessibilityRole="radio"
                accessibilityLabel={de(t.tipos, id) ?? id}
                accessibilityState={{ selected: elegido, disabled: enRevision }}
                style={{
                  width: '31%',
                  minHeight: 100,
                  borderRadius: RADIO.l,
                  borderWidth: 2,
                  borderColor: elegido ? COLOR.exito : COLOR.borde,
                  backgroundColor: elegido ? COLOR.exitoSuave : COLOR.fondo,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  padding: 8,
                  opacity: enRevision ? 0.5 : 1,
                  shadowColor: '#000',
                  shadowOpacity: 0.06,
                  shadowRadius: 6,
                  shadowOffset: { width: 0, height: 2 },
                  elevation: 1,
                }}
              >
                {imagen ? (
                  <Image
                    source={imagen}
                    style={{ width: 64, height: 40 }}
                    resizeMode="contain"
                    accessibilityIgnoresInvertColors
                  />
                ) : (
                  <Icono
                    nombre={ICONO_TIPO.get(id) ?? 'bicycle-outline'}
                    tamano={34}
                    color={COLOR.texto}
                  />
                )}
                {/* «Scooter / small motorcycle» baja a dos renglones, nunca se corta. */}
                <Text
                  style={{ fontFamily: FUENTE.tituloMedio, fontSize: 15, textAlign: 'center' }}
                  numberOfLines={2}
                >
                  {de(t.tipos, id) ?? id}
                </Text>
                {enRevision ? <Text style={LETRA.secundario}>{t.enRevision}</Text> : null}
                {elegido ? (
                  <View style={{ position: 'absolute', top: 6, right: 6 }}>
                    <Icono nombre="checkmark-circle" tamano={20} color={COLOR.exito} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
        {opcion === 'motocarro' ? (
          <View style={{ gap: 10 }} testID="vehiculo-motocarro">
            <View
              testID="vehiculo-aviso-motocarro"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                borderWidth: 1,
                borderColor: COLOR.borde,
                borderRadius: RADIO.l,
                backgroundColor: COLOR.superficie,
                padding: 12,
              }}
            >
              <Icono nombre="information-circle-outline" tamano={22} color={COLOR.texto} />
              <Text style={[LETRA.cuerpo, { flex: 1 }]}>{t.motocarro(ayudaMotocarro(idioma))}</Text>
            </View>
            {/* C-MOTOCARRO: los puestos para pasajeros que declara el conductor (el cliente los ve). */}
            <Text style={LETRA.secundario}>{t.puestos}</Text>
            <View
              style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
              testID="motocarro-puestos"
            >
              {Array.from(
                { length: PLAZAS_MOTOCARRO.max - PLAZAS_MOTOCARRO.min + 1 },
                (_, k) => PLAZAS_MOTOCARRO.min + k,
              ).map((n) => {
                const elegido = (Number(v.plazas) || PLAZAS_MOTOCARRO.porDefecto) === n;
                return (
                  <Pressable
                    key={n}
                    testID={`motocarro-puestos-${n}`}
                    onPress={() => b.cambiar('plazas', String(n))}
                    accessibilityRole="radio"
                    accessibilityLabel={`${n} · ${t.puestos}`}
                    accessibilityState={{ selected: elegido }}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      borderWidth: 2,
                      borderColor: elegido ? COLOR.exito : COLOR.borde,
                      backgroundColor: elegido ? COLOR.exitoSuave : COLOR.fondo,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ fontFamily: FUENTE.tituloMedio, fontSize: 15 }}>{n}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
        {opcion === 'motocarga' ? (
          <View
            testID="vehiculo-aviso-motocarga"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              borderWidth: 1,
              borderColor: COLOR.borde,
              borderRadius: RADIO.l,
              backgroundColor: COLOR.superficie,
              padding: 12,
            }}
          >
            <Icono nombre="information-circle-outline" tamano={22} color={COLOR.texto} />
            <Text style={[LETRA.cuerpo, { flex: 1 }]}>{t.motocarga(ayudaMotocarga(idioma))}</Text>
          </View>
        ) : null}
        {tipo === 'carro' ? (
          <View style={{ gap: 10 }} testID="vehiculo-carrocerias">
            <Text style={{ fontFamily: FUENTE.tituloMedio, fontSize: 16 }}>{t.queCarro}</Text>
            {pistaCarga ? (
              // C-ANUNCIO-FLOTA-PESADA: mientras dura el anuncio, el que registra un carro ve que
              // también puede registrar su camión o su pick-up de carga.
              <Text
                style={[LETRA.secundario, { color: COLOR.texto }]}
                testID="vehiculo-pista-carga"
              >
                {pistaCarga}
              </Text>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {carroceriasDelCarro().map((c) => {
                const elegida = carroceria === c;
                return (
                  <Pressable
                    key={c}
                    testID={`vehiculo-carroceria-${c}`}
                    onPress={() => {
                      b.cambiar('plazas', plazasAlElegir(c, v.plazas, carroceria));
                      b.cambiar('carroceria', c);
                      setPorQue('');
                    }}
                    accessibilityRole="radio"
                    accessibilityLabel={etiquetaCarroceria(c, idioma)}
                    accessibilityState={{ selected: elegida }}
                    style={{
                      width: '48%',
                      minHeight: 64,
                      borderRadius: RADIO.m,
                      borderWidth: 2,
                      borderColor: elegida ? COLOR.exito : COLOR.borde,
                      backgroundColor: elegida ? COLOR.exitoSuave : COLOR.fondo,
                      paddingVertical: 8,
                      paddingHorizontal: 10,
                      justifyContent: 'center',
                      gap: 2,
                    }}
                  >
                    <Text style={{ fontFamily: FUENTE.tituloMedio, fontSize: 14 }}>
                      {etiquetaCarroceria(c, idioma)}
                    </Text>
                    <Text style={[LETRA.secundario, { fontSize: 12 }]} numberOfLines={2}>
                      {ayudaCarroceria(c, idioma)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {esAmbulancia ? (
              <View
                testID="vehiculo-aviso-ambulancia"
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  borderWidth: 1,
                  borderColor: COLOR.borde,
                  borderRadius: RADIO.l,
                  backgroundColor: COLOR.superficie,
                  padding: 12,
                }}
              >
                <Icono nombre="information-circle-outline" tamano={22} color={COLOR.texto} />
                <Text style={[LETRA.cuerpo, { flex: 1 }]}>{t.avisoAmbulancia}</Text>
              </View>
            ) : (
              <Text style={LETRA.secundario}>{t.plazas}</Text>
            )}
            <View
              style={[
                { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
                esAmbulancia ? { display: 'none' } : null,
              ]}
              testID="vehiculo-plazas"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
                const elegido = (Number(v.plazas) || plazasPorDefecto(carroceria)) === n;
                return (
                  <Pressable
                    key={n}
                    testID={`vehiculo-plazas-${n}`}
                    onPress={() => b.cambiar('plazas', String(n))}
                    accessibilityRole="radio"
                    accessibilityLabel={`${n} · ${t.plazas}`}
                    accessibilityState={{ selected: elegido }}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      borderWidth: 2,
                      borderColor: elegido ? COLOR.exito : COLOR.borde,
                      backgroundColor: elegido ? COLOR.exitoSuave : COLOR.fondo,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ fontFamily: FUENTE.tituloMedio, fontSize: 15 }}>{n}</Text>
                  </Pressable>
                );
              })}
            </View>
            {!esAmbulancia &&
            !esDeCarga(carroceria) &&
            (Number(v.plazas) || plazasPorDefecto(carroceria)) >= 6 ? (
              <Text style={LETRA.secundario}>{t.xl}</Text>
            ) : null}
            {esDeCarga(carroceria) ? (
              <View
                testID="vehiculo-aviso-carga"
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  borderWidth: 1,
                  borderColor: COLOR.borde,
                  borderRadius: RADIO.l,
                  backgroundColor: COLOR.superficie,
                  padding: 12,
                }}
              >
                <Icono nombre="information-circle-outline" tamano={22} color={COLOR.texto} />
                <Text style={[LETRA.cuerpo, { flex: 1 }]}>{t.avisoCarga}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
        {paraActivar.length || avisoVisto ? (
          <View
            testID="vehiculo-aviso-servicios"
            style={{
              borderWidth: 1,
              borderColor: COLOR.borde,
              borderRadius: RADIO.l,
              backgroundColor: avisoVisto?.ok ? COLOR.exitoSuave : COLOR.superficie,
              padding: 14,
              gap: 10,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icono
                nombre={avisoVisto?.ok ? 'checkmark-circle' : 'information-circle-outline'}
                tamano={22}
                color={avisoVisto?.ok ? COLOR.exito : COLOR.texto}
              />
              <Text style={[LETRA.cuerpo, { flex: 1 }]} accessibilityRole="alert">
                {avisoVisto ? avisoVisto.texto : t.sirvePara(lista(paraActivar))}
              </Text>
            </View>
            {avisoVisto ? null : (
              <Boton
                texto={t.activar(lista(paraActivar))}
                alTocar={() => void activarServicios(paraActivar)}
                cargando={activando}
                testID="vehiculo-activar-servicios"
              />
            )}
          </View>
        ) : null}
      </View>
    ),
  });
  if (!tipo || conMotor) {
    const casilla = (
      campo: 'marca' | 'modelo' | 'anio' | 'color' | 'placa' | 'placaEstado',
      etiqueta: string,
    ) => (
      <Campo
        testID={`agregar-${campo}`}
        etiqueta={etiqueta}
        tipo={campo === 'anio' ? 'anioVehiculo' : campo === 'placa' ? 'placa' : undefined}
        pais={pais}
        value={String(new Map(Object.entries(v)).get(campo) ?? '')}
        onChangeText={(x) => poner(campo, campo === 'placaEstado' ? x.toUpperCase() : x)}
        placeholder={etiqueta}
        autoCapitalize={
          campo === 'placaEstado' ? 'characters' : campo === 'placa' ? undefined : 'words'
        }
        error={fallos.get(campo)}
      />
    );
    pasos.push({
      clave: PASOS.datos.clave,
      casillas: PASOS.datos.casillas,
      titulo: t.pasoDatos(nombre),
      ayuda: t.ayudaDatos,
      contenido: (
        <View style={{ gap: 4 }}>
          <AvisoBorrador visible={b.recuperado} idioma={idioma} empezar={b.empezarDeNuevo} />
          {casilla('marca', t.marca)}
          {casilla('modelo', t.modelo)}
          {casilla('anio', t.anio)}
          {casilla('color', t.color)}
          {casilla('placa', t.placa)}
          {placaNacional ? null : casilla('placaEstado', t.estadoPlaca)}
          {esAmbulancia ? (
            <Campo
              testID="agregar-telefono"
              etiqueta={t.telefonoAmbulancia}
              value={v.telefono}
              onChangeText={(x) => poner('telefono', x)}
              placeholder={t.telefonoAmbulancia}
              keyboardType="phone-pad"
              error={fallos.get('telefono')}
            />
          ) : null}
        </View>
      ),
    });
    const docs = [
      ...papelesDeAlta(
        papeles?.perfil.documentosVehiculo
          ? new Map(Object.entries(papeles.perfil.documentosVehiculo)).get(tipo)
          : undefined,
        tipo,
        new Map(Object.entries(DOCUMENTOS_VEHICULO_PASAJEROS)).get(delServicio) ?? [],
      ),
      // C-CARGA-REFRIGERADA: el refrigerado suma la foto de su equipo de frío y su permiso sanitario.
      ...(tipo === 'carro' ? papelesDeCarroceria(carroceria) : []),
      // C-AMBULANCIA: además de su permiso sanitario, el seguro del vehículo es obligatorio.
      ...(esAmbulancia ? ['seguro'] : []),
    ].filter((clave, i, todos) => todos.indexOf(clave) === i);
    pasos.push({
      clave: PASOS.fotos.clave,
      casillas: PASOS.fotos.casillas,
      titulo: t.pasoFotos(nombre),
      ayuda: t.ayudaFotos,
      contenido: (
        <View
          style={{
            borderWidth: 1,
            borderColor: COLOR.borde,
            borderRadius: RADIO.l,
            marginBottom: 12,
          }}
          testID="vehiculo-fotos"
        >
          {docs.map((clave, i) => {
            const d = guardado?.documentos.find(
              (x) => x.tipo === clave && x.estado !== 'reemplazado',
            );
            const dice = detallePapelVehiculo(
              {
                docEstado: d?.estado,
                vehiculoEstado: guardado?.estado ?? 'registrado',
                vehiculoTipo: tipo,
              },
              idioma,
            );
            return (
              <FilaPapel
                key={clave}
                testID={`papel-${clave}`}
                foto={{ tipo: clave, vehiculo: { tipo, carroceria } }}
                primera={i === 0}
                nombre={
                  // C-SEGURO-NO-CERTIFICADO: el seguro dice qué papel va (la póliza) y cuál no.
                  filaSeguro(clave, pais, idioma === 'en')?.nombre ??
                  nombrePapelCarroceria(clave, idioma === 'en' ? 'en' : 'es') ??
                  nombrePapelPais(pais, delServicio, clave, idioma) ??
                  de(textosServicio.docs, clave) ??
                  clave
                }
                estado={estadoPapel(d?.estado ?? 'sin_subir')}
                textoEstado={dice.pildora ?? undefined}
                detalle={
                  filaSeguro(clave, pais, idioma === 'en', d?.estado)?.ayuda ??
                  (dice.texto || undefined)
                }
                motivo={d?.motivo}
                idioma={idioma}
                subiendo={subiendo === clave}
                alSubir={(origen) => void subir(clave, origen)}
              />
            );
          })}
        </View>
      ),
    });
  }

  const paso = pasoVigente(pasos, v.paso);

  /**
   * C-VEHICULO-SIN-FOTOS: el paso de fotos con las mismas piezas de `FormularioPorPasos`, más lo que
   * esa no tiene: la línea que dice qué le falta y «Terminar» deshabilitado, con su porqué a la vista.
   */
  function pasoDeFotos() {
    const indice = pasos.findIndex((p) => p.clave === 'fotos');
    const actual = pasos.at(indice);
    // Solo se dice que falta la foto cuando ya se leyeron sus fotos (`porQueNoTermina`): antes de eso
    // no se sabe, y mientras tanto «Terminar» lleva su otro porqué.
    const traba = porQueNoTermina({ cargado, conError: Boolean(error), sinFrente });
    const falta = traba === 'falta_frente';
    const sinLeer =
      traba === 'sin_leer' ? t.fotosSinLeer : traba === 'leyendo' ? t.fotosLeyendo : '';
    const alTerminar = () => {
      if (alSiguiente('fotos')) void terminar();
    };
    return (
      <View testID="formulario-por-pasos">
        <BarraDePasos indice={indice} total={pasos.length} idioma={idioma} />
        <View testID="pasos-paso-fotos">
          {falta && guardado?.estado !== 'aprobado' ? (
            <View
              testID="vehiculo-sin-foto"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                borderWidth: 1,
                borderColor: COLOR.borde,
                borderRadius: RADIO.l,
                backgroundColor: COLOR.superficie,
                padding: 12,
                marginBottom: 12,
              }}
            >
              <Icono nombre="camera-outline" tamano={22} color={COLOR.texto} />
              <Text style={[LETRA.cuerpo, { flex: 1 }]}>{lineaFaltaFoto(opcion, idioma)}</Text>
            </View>
          ) : null}
          <Text
            accessibilityRole="header"
            style={{
              fontFamily: FUENTE.titulo,
              fontSize: 22,
              lineHeight: 28,
              color: COLOR.texto,
              marginBottom: 4,
            }}
          >
            {actual?.titulo}
          </Text>
          <Text style={{ color: COLOR.textoSuave, fontSize: 15, marginBottom: 12 }}>
            {actual?.ayuda}
          </Text>
          {actual?.contenido}
        </View>
        {falta ? (
          <Text
            testID="agregar-vehiculo-falta-frente"
            style={[LETRA.cuerpo, { color: COLOR.texto, marginBottom: 8 }]}
          >
            {t.faltaFrente}
          </Text>
        ) : null}
        {sinLeer ? (
          <Text
            testID="agregar-vehiculo-fotos-sin-leer"
            style={[LETRA.cuerpo, { color: COLOR.texto, marginBottom: 8 }]}
          >
            {sinLeer}
          </Text>
        ) : null}
        <BotonesDePasos
          idioma={idioma}
          porQue={porQue}
          cargando={trabajando}
          alAtras={vehiculoInicial ? alSalir : () => irAlPaso('datos')}
          textoSiguiente={t.terminar}
          testIDSiguiente="agregar-vehiculo-terminar"
          alSiguiente={alTerminar}
          siguiente={
            traba ? (
              <Pressable
                disabled
                accessibilityRole="button"
                accessibilityLabel={t.terminar}
                accessibilityHint={falta ? t.faltaFrente : sinLeer || undefined}
                accessibilityState={{ disabled: true }}
                testID="agregar-vehiculo-terminar"
                style={{
                  minHeight: 52,
                  marginVertical: 6,
                  borderRadius: RADIO.m,
                  backgroundColor: COLOR.superficieFuerte,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 12,
                }}
              >
                <Text
                  style={{ fontFamily: FUENTE.tituloMedio, fontSize: 16, color: COLOR.textoSuave }}
                >
                  {t.terminar}
                </Text>
              </Pressable>
            ) : undefined
          }
        />
      </View>
    );
  }

  return (
    <View testID="agregar-vehiculo">
      {error ? (
        <Text style={{ color: COLOR.error, marginBottom: 8 }} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {conMotor && paso === 'fotos' ? (
        pasoDeFotos()
      ) : (
        <FormularioPorPasos
          pasos={pasos}
          paso={paso}
          alCambiarPaso={irAlPaso}
          alSiguiente={alSiguiente}
          alTerminar={() => void terminar()}
          alSalir={alSalir}
          textoTerminar={conMotor ? t.terminar : t.guardar}
          testIDTerminar="agregar-vehiculo-terminar"
          porQue={porQue}
          cargando={trabajando}
          idioma={idioma}
        />
      )}
    </View>
  );
}
