import { useCallback, useEffect, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  CALIDAD_FOTO_DOCUMENTO,
  DOCUMENTOS_VEHICULO_PASAJEROS,
  ErrorApi,
  CARROCERIAS_PASAJEROS,
  MOTORRATON,
  esMotorraton,
  nombreMotorraton,
  ayudaSeguroPais,
  esCarroceria,
  etiquetaCarroceria,
  plazasPorDefecto,
  enIdioma,
  errorCasilla,
  nombrePapelPais,
  nombreRequisitoPais,
  useBorrador,
  type ServicioPasajeros,
} from '@tumbite/compartido';
import { EditarVehiculo } from './EditarVehiculo';
import { FilaPapel } from '../servicios/FilaPapel';
import { detallePapelVehiculo, faltaParaEnviar } from '../servicios/papelesVehiculo';
import {
  AvisoBorrador,
  Boton,
  C,
  Campo,
  alSalirTelefono,
  almacenTelefono,
  e,
  fotoConOrigen,
  estadoPapel,
  useSesion,
  Text,
  TarjetaMiLugar,
} from '@tumbite/movil';

/**
 * Alta del conductor de pasajeros (Divoox Moto y Divoox Carro) — Venezuela y todos los países.
 * C-PAPELES-CONDUCTOR (13 nov 2026) y C-CARRO-ALTA-DRIVER (13 nov 2026): lo que el Motodriver o el
 * Autodriver necesita para llevar pasajeros, en una sola pantalla, como el alta de Uber o inDrive: su
 * ciudad, su vehículo con sus papeles, sus papeles de conductor (los que pide su país para ESE
 * servicio) y en qué está su aprobación. Toda foto pasa por la pieza común «Tomar foto» o «Subir desde
 * archivos», y el formulario del vehículo guarda lo escrito (borrador). Una sola pieza para los dos
 * servicios: Moto y Carro solo cambian sus textos, el tipo de vehículo y las plazas.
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
  /** C-CAMIONETA y C-MOTORRATON: la carrocería del carro o «motorraton» en una moto. */
  carroceria?: string;
  estado: string;
  motivo: string;
  documentos: Doc[];
  /** C-CARRO-CATEGORIAS: estandar, comfort o premium, y si también recibe los viajes de abajo. */
  categoria?: string;
  aceptaMenores?: boolean;
  llevaMenores?: boolean;
};
type Papeles = {
  ciudad: { id: string; nombre: string; pais: string };
  ciudades: { id: string; nombre: string; pais: string }[];
  cambioCiudad?: {
    elegida: boolean;
    puedeCambiar: boolean;
    soloPais: string | null;
    horas: number;
  };
  perfil: {
    pais: string;
    antecedentes: string;
    edadMinima: number;
    placaNacional: boolean;
    /** C-MOTORRATON: su país ofrece «Motorratón» (moto pequeña tipo scooter). */
    motorraton?: boolean;
    documentos: string[];
    documentosPorServicio?: Partial<Record<ServicioPasajeros, string[]>>;
    documentosVehiculo?: Partial<Record<ServicioPasajeros, string[]>>;
    /** C-PAPELES-POR-PAIS: con la lista del país encendida, el nombre de cada papel lo manda el servidor. */
    nombres?: Partial<Record<ServicioPasajeros, Record<string, { es: string; en: string }>>>;
  };
  documentos: Doc[];
};
type ServicioConductor = {
  servicioId: string;
  puedeActivar: boolean;
  preferencia: boolean;
  motivo: string;
  requisitosFaltantes: string[];
};

/** Plazas de un carro (sin contar al conductor): 4 normal; 6 o más también recibe Camioneta. */
export const PLAZAS_CARRO = [4, 6] as const;
/** C-CAMIONETA: una camioneta de pasajeros o una van elige de 4 a 8 plazas. */
export const PLAZAS_GRANDES = [4, 5, 6, 7, 8] as const;
const PLAZAS_XL = 6;

/** Textos comunes a Moto y Carro. */
const COMUN = {
  es: {
    ciudad: 'Tu ciudad',
    cambiarCiudad: 'Cambiar de ciudad',
    reglaCiudad:
      'Puedes cambiarla una vez cada 24 horas, dentro de tu país y desconectado. Para cambiar de país, escribe a soporte.',
    marca: 'Marca',
    modelo: 'Modelo',
    anio: 'Año',
    color: 'Color',
    placa: 'Placa',
    estadoPlaca: 'Estado de la placa (dos letras)',
    plazas: 'Plazas para pasajeros',
    tipoCarro: 'Tipo de vehículo',
    tipoMoto: 'Tipo de moto',
    motoNormal: 'Moto',
    cajon: 'Mi moto tiene cajón o baúl (llevo paquetes medianos, hasta 15 kg)',
    papelesTuyos: 'Tus papeles',
    subir: 'Subir',
    subirOtra: 'Subir otro',
    identidad: 'Tu identidad se verifica en «Documentos» (foto de tu cédula y de tu cara).',
    identidadPeru: 'Tu identidad se verifica en «Documentos» (foto de tu DNI y de tu cara).',
    falta: 'Te falta',
    rechazo: 'Motivo',
    estados: {
      registrado: 'Sin enviar',
      en_revision: 'En revisión',
      aprobado: 'Aprobado',
      rechazado: 'Hay que corregir',
      suspendido: 'Suspendido',
      pendiente: 'En revisión',
      vencido: 'Vencido',
      sin_subir: 'Sin subir',
    } as Record<string, string>,
  },
  en: {
    ciudad: 'Your city',
    cambiarCiudad: 'Change city',
    reglaCiudad:
      'You can change it once every 24 hours, within your country and while offline. To change countries, contact support.',
    marca: 'Make',
    modelo: 'Model',
    anio: 'Year',
    color: 'Color',
    placa: 'License plate',
    estadoPlaca: 'Plate state (two letters)',
    plazas: 'Passenger seats',
    tipoCarro: 'Vehicle type',
    tipoMoto: 'Motorbike type',
    motoNormal: 'Motorbike',
    cajon: 'My motorcycle has a delivery box (I carry medium packages, up to 15 kg / 33 lb)',
    papelesTuyos: 'Your documents',
    subir: 'Upload',
    subirOtra: 'Upload another',
    identidad: 'Your identity is verified under “Documents” (a photo of your ID and of your face).',
    identidadPeru:
      'Your identity is verified under “Documents” (a photo of your DNI and of your face).',
    falta: 'Still needed',
    rechazo: 'Reason',
    estados: {
      registrado: 'Not sent',
      en_revision: 'Under review',
      aprobado: 'Approved',
      rechazado: 'Needs a fix',
      suspendido: 'Suspended',
      pendiente: 'Under review',
      vencido: 'Expired',
      sin_subir: 'Not uploaded',
    } as Record<string, string>,
  },
};

/** Textos propios de cada servicio. */
export const POR_SERVICIO = {
  moto: {
    es: {
      titulo: 'Divoox Moto',
      ayuda:
        'Para llevar pasajeros en moto registra tu moto, sube tus papeles y espera la aprobación del equipo. Te avisamos en cuanto esté lista.',
      vehiculo: 'Tu moto',
      guardar: 'Guardar mi moto',
      papelesVehiculo: 'Papeles de la moto',
      enviar: 'Enviar mi moto a revisión',
      activar: 'Recibir viajes de Moto',
      activo: 'Ya recibes viajes de Moto.',
      usar: 'Usar esta moto para trabajar',
      ayudaPasajero:
        'Si tu póliza RCV ya cubre al pasajero, sube la misma en «Póliza que cubre al pasajero».',
      docs: {
        registro: 'Registro o título de la moto',
        seguro: 'Póliza de responsabilidad civil (RCV)',
        seguro_pasajeros: 'Póliza que cubre al pasajero',
        foto_frente: 'Foto de la moto de frente',
        foto_placa: 'Foto de la placa',
        licencia_moto: 'Licencia para manejar moto',
        antecedentes_penales: 'Certificado de antecedentes penales',
      } as Record<string, string>,
      requisitos: {
        identidad: 'Verificar tu identidad',
        antecedentes_pasajeros: 'Certificado de antecedentes penales aprobado',
        antecedentes: 'Certificado de antecedentes penales aprobado',
        historial_manejo: 'Licencia de moto aprobada',
        licencia_moto: 'Licencia de moto aprobada',
        edad_minima_21: 'Tener la edad mínima de tu país (sale de tu fecha de nacimiento)',
        seguro_pasajeros: 'Póliza que cubre al pasajero aprobada',
        casco_pasajero: 'Casco para el pasajero (lo revisa el equipo)',
      } as Record<string, string>,
      motivos: {
        proximamente: 'Moto todavía no está disponible en tu ciudad.',
        en_pausa: 'Moto está en pausa en tu ciudad.',
        no_disponible_zona: 'Moto no está disponible en tu ciudad.',
        actualizar_app: 'Actualiza la app para recibir viajes de Moto.',
        pendiente_aprobacion: 'Tu aprobación está en revisión.',
        sin_habilitacion: 'Cuando tengas todo, el equipo aprueba tu cuenta para Moto.',
        requisitos_faltantes: 'Te faltan algunos papeles.',
        vehiculo_incompatible: 'Elige tu moto aprobada como vehículo activo.',
        habilitado: 'Todo listo.',
      } as Record<string, string>,
      xl: '',
      categorias: { estandar: '', comfort: '', premium: '' } as Record<string, string>,
      categoriaPide: (a: number) => String(a).slice(0, 0),
      menores: '',
      llevaMenores: 'Acepto llevar menores',
      llevaMenoresAyuda:
        'Encendido, te pueden llegar viajes fijos de un niño o niña que viaja sin un adulto (siempre con su PIN). Apagado, nunca te llegan.',
      menoresAyuda: '',
    },
    en: {
      titulo: 'Divoox Moto',
      ayuda:
        'To give rides on your motorcycle, register it, upload your documents, and wait for our team to approve you. We’ll let you know as soon as you’re ready.',
      vehiculo: 'Your motorcycle',
      guardar: 'Save my motorcycle',
      papelesVehiculo: 'Motorcycle documents',
      enviar: 'Send my motorcycle for review',
      activar: 'Get Moto rides',
      activo: 'You’re getting Moto rides.',
      usar: 'Use this motorcycle to work',
      ayudaPasajero:
        'If your liability policy already covers the rider, upload the same one under “Policy that covers the rider.”',
      docs: {
        registro: 'Motorcycle registration or title',
        seguro: 'Liability insurance policy',
        seguro_pasajeros: 'Policy that covers the rider',
        foto_frente: 'Front photo of the motorcycle',
        foto_placa: 'Photo of the license plate',
        licencia_moto: 'Motorcycle license',
        antecedentes_penales: 'Criminal record certificate',
      } as Record<string, string>,
      requisitos: {
        identidad: 'Verify your identity',
        antecedentes_pasajeros: 'Criminal record certificate approved',
        antecedentes: 'Criminal record certificate approved',
        historial_manejo: 'Motorcycle license approved',
        licencia_moto: 'Motorcycle license approved',
        edad_minima_21: 'Meet the minimum age in your country (from your date of birth)',
        seguro_pasajeros: 'Rider coverage policy approved',
        casco_pasajero: 'A helmet for the rider (our team checks it)',
      } as Record<string, string>,
      motivos: {
        proximamente: 'Moto isn’t available in your city yet.',
        en_pausa: 'Moto is paused in your city.',
        no_disponible_zona: 'Moto isn’t available in your city.',
        actualizar_app: 'Update the app to get Moto rides.',
        pendiente_aprobacion: 'Your approval is under review.',
        sin_habilitacion: 'Once everything is in, our team approves your account for Moto.',
        requisitos_faltantes: 'Some documents are still missing.',
        vehiculo_incompatible: 'Choose your approved motorcycle as your active vehicle.',
        habilitado: 'All set.',
      } as Record<string, string>,
      xl: '',
      categorias: { estandar: '', comfort: '', premium: '' } as Record<string, string>,
      categoriaPide: (a: number) => String(a).slice(0, 0),
      menores: '',
      llevaMenores: 'I accept minors',
      llevaMenoresAyuda:
        'When on, you can get regular rides for a child traveling without an adult (always with their PIN). When off, you never get them.',
      menoresAyuda: '',
    },
  },
  carro: {
    es: {
      titulo: 'Divoox Carro',
      ayuda:
        'Para llevar pasajeros en tu carro regístralo, sube tus papeles y los del carro, y espera la aprobación del equipo. Te avisamos en cuanto esté listo.',
      vehiculo: 'Tu carro',
      guardar: 'Guardar mi carro',
      papelesVehiculo: 'Papeles del carro',
      enviar: 'Enviar mi carro a revisión',
      activar: 'Recibir viajes de Carro',
      activo: 'Ya recibes viajes de Carro.',
      usar: 'Usar este carro para trabajar',
      ayudaPasajero:
        'Si tu póliza RCV ya cubre a los ocupantes, sube la misma en «Póliza que cubre a los pasajeros».',
      docs: {
        registro: 'Título de propiedad o carnet de circulación',
        seguro: 'Póliza de responsabilidad civil (RCV)',
        seguro_pasajeros: 'Póliza que cubre a los pasajeros',
        inspeccion: 'Revisión del vehículo (certificado de inspección)',
        foto_frente: 'Foto del carro de frente',
        foto_placa: 'Foto de la placa',
        foto_interior: 'Foto del interior',
        licencia_conducir: 'Licencia de conducir',
        antecedentes_penales: 'Certificado de antecedentes penales',
      } as Record<string, string>,
      requisitos: {
        identidad: 'Verificar tu identidad',
        antecedentes_pasajeros: 'Antecedentes aprobados',
        antecedentes: 'Antecedentes aprobados',
        historial_manejo: 'Historial de manejo aprobado (con tu licencia)',
        licencia: 'Licencia de conducir aprobada',
        edad_minima_21: 'Tener la edad mínima de tu país (sale de tu fecha de nacimiento)',
        seguro_pasajeros: 'Póliza que cubre a los pasajeros aprobada',
        inspeccion_vehiculo: 'Revisión del vehículo aprobada',
      } as Record<string, string>,
      motivos: {
        proximamente: 'Carro todavía no está disponible en tu ciudad.',
        en_pausa: 'Carro está en pausa en tu ciudad.',
        no_disponible_zona: 'Carro no está disponible en tu ciudad.',
        actualizar_app: 'Actualiza la app para recibir viajes de Carro.',
        pendiente_aprobacion: 'Tu aprobación está en revisión.',
        sin_habilitacion: 'Cuando tengas todo, el equipo aprueba tu cuenta para Carro.',
        requisitos_faltantes: 'Te faltan algunos papeles.',
        vehiculo_incompatible: 'Elige tu carro aprobado como vehículo activo.',
        habilitado: 'Todo listo.',
      } as Record<string, string>,
      xl: 'Tu carro tiene 6 plazas o más: también recibes viajes de Camioneta.',
      // C-CARRO-CATEGORIAS (14 nov 2026): la categoría del carro y los viajes de categorías menores.
      categorias: {
        estandar: 'Tu carro recibe viajes de Carro.',
        comfort: 'Tu carro es Comfort: recibes viajes de Carro Comfort, que pagan más.',
        premium: 'Tu carro es Premium: recibes viajes de Carro Premium, los que más pagan.',
      } as Record<string, string>,
      categoriaPide: (a: number) =>
        `Para Carro Comfort, el carro debe tener ${a} años o menos. Lo revisamos al aprobarlo.`,
      menores: 'Recibir también viajes de Carro',
      llevaMenores: 'Acepto llevar menores',
      llevaMenoresAyuda:
        'Encendido, te pueden llegar viajes fijos de un niño o niña que viaja sin un adulto (siempre con su PIN). Apagado, nunca te llegan.',
      menoresAyuda:
        'Encendido, también te llegan los viajes de las categorías de abajo. Apagado, solo los de tu categoría.',
    },
    en: {
      titulo: 'Divoox Car',
      ayuda:
        'To give rides in your car, register it, upload your documents and the car’s, and wait for our team to approve you. We’ll let you know as soon as you’re ready.',
      vehiculo: 'Your car',
      guardar: 'Save my car',
      papelesVehiculo: 'Car documents',
      enviar: 'Send my car for review',
      activar: 'Get Car rides',
      activo: 'You’re getting Car rides.',
      usar: 'Use this car to work',
      ayudaPasajero:
        'If your liability policy already covers passengers, upload the same one under “Policy that covers passengers.”',
      docs: {
        registro: 'Vehicle title or registration',
        seguro: 'Liability insurance policy',
        seguro_pasajeros: 'Policy that covers passengers',
        inspeccion: 'Vehicle inspection',
        foto_frente: 'Front photo of the car',
        foto_placa: 'Photo of the license plate',
        foto_interior: 'Photo of the interior',
        licencia_conducir: 'Driver’s license',
        antecedentes_penales: 'Criminal record certificate',
      } as Record<string, string>,
      requisitos: {
        identidad: 'Verify your identity',
        antecedentes_pasajeros: 'Background check approved',
        antecedentes: 'Background check approved',
        historial_manejo: 'Driving record approved',
        licencia: 'Driver’s license approved',
        edad_minima_21: 'Meet the minimum age in your country (from your date of birth)',
        seguro_pasajeros: 'Passenger coverage policy approved',
        inspeccion_vehiculo: 'Vehicle inspection approved',
      } as Record<string, string>,
      motivos: {
        proximamente: 'Car isn’t available in your city yet.',
        en_pausa: 'Car is paused in your city.',
        no_disponible_zona: 'Car isn’t available in your city.',
        actualizar_app: 'Update the app to get Car rides.',
        pendiente_aprobacion: 'Your approval is under review.',
        sin_habilitacion: 'Once everything is in, our team approves your account for Car.',
        requisitos_faltantes: 'Some documents are still missing.',
        vehiculo_incompatible: 'Choose your approved car as your active vehicle.',
        habilitado: 'All set.',
      } as Record<string, string>,
      xl: 'Your car has 6 or more seats: you also get SUV rides.',
      // C-CARRO-CATEGORIAS (Nov 14, 2026): the car's category and lower-category rides.
      categorias: {
        estandar: 'Your car gets Car rides.',
        comfort: 'Your car is Comfort: you get Car Comfort rides, which pay more.',
        premium: 'Your car is Premium: you get Car Premium rides, the highest paying.',
      } as Record<string, string>,
      categoriaPide: (a: number) =>
        `For Car Comfort, the car must be ${a} years old or newer. We check it when we approve it.`,
      menores: 'Also get Car rides',
      llevaMenores: 'I accept minors',
      llevaMenoresAyuda:
        'When on, you can get regular rides for a child traveling without an adult (always with their PIN). When off, you never get them.',
      menoresAyuda:
        'When on, you also get rides from the categories below. When off, only rides in your category.',
    },
  },
};

/** La cámara del teléfono para la pieza común «Tomar foto» (C-CAMARA-EN-TODA-SUBIDA). */
export const CAMARA = {
  pedirPermiso: () => ImagePicker.requestCameraPermissionsAsync(),
  tomar: () =>
    ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: CALIDAD_FOTO_DOCUMENTO }),
};
export const deArchivos = async () => {
  const r = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    // En el iPhone, la versión compatible (JPEG): el servidor no guarda HEIC.
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    quality: CALIDAD_FOTO_DOCUMENTO,
  });
  return r.canceled ? null : (r.assets[0] ?? null);
};

const VERDE = '#0D7A3A';
/** Lee un texto por su clave sin indexar objetos a ciegas (regla de seguridad del lint). */
const de = (m: Record<string, string>, k: string) => new Map(Object.entries(m)).get(k);
// C-SERVICIOS-CONECTADOS (DRIVER.md §5): lo rechazado va en el rojo de ERROR, nunca en el de la marca.
const ROJO_ERROR = '#B3261E';
const colorEstado = (estado: string) =>
  estado === 'aprobado'
    ? VERDE
    : estado === 'rechazado' || estado === 'vencido'
      ? ROJO_ERROR
      : '#666B73';

export function AltaPasajeros({ servicio }: { servicio: ServicioPasajeros }) {
  const { api, idioma, usuario } = useSesion();
  const tc = enIdioma(COMUN, idioma);
  const t = enIdioma(servicio === 'carro' ? POR_SERVICIO.carro : POR_SERVICIO.moto, idioma);
  const [papeles, setPapeles] = useState<Papeles | null>(null);
  const [vehiculo, setVehiculo] = useState<Vehiculo | null>(null);
  const [estado, setEstado] = useState<ServicioConductor | null>(null);
  const [error, setError] = useState('');
  // C-QUE-TE-FALTA: el error de una casilla (la placa) va debajo de ella, no arriba de todo.
  const [errorCampo, setErrorCampo] = useState<{ campo: string; texto: string } | null>(null);
  const [subiendo, setSubiendo] = useState('');
  // C-CARRO-CATEGORIAS: cuántos años admite Comfort en el país del conductor.
  const [aniosComfort, setAniosComfort] = useState<number | null>(null);
  const [seguroEnPlazo, setSeguroEnPlazo] = useState(false);
  const b = useBorrador({
    formulario: servicio === 'carro' ? 'driver-mi-carro' : 'driver-mi-moto',
    cuenta: usuario?.id,
    inicial: {
      marca: '',
      modelo: '',
      anio: '',
      color: '',
      placa: '',
      placaEstado: '',
      plazas: '4',
      // C-CAMIONETA: auto, camioneta de pasajeros o van (la carga se registra en «Agrega tu vehículo»).
      carroceria: 'auto',
      // C-ENVIO-TAMANO: una moto con cajón lleva paquetes medianos (hasta 15 kg).
      cajon: 'no',
      // C-MOTORRATON: «si» si la moto es un motorratón (moto pequeña tipo scooter).
      motorraton: 'no',
    },
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });

  const cargar = useCallback(
    () =>
      Promise.all([
        api.pedir<Papeles>('GET', '/datos/conductor/papeles'),
        api.pedir<{
          vehiculos: Vehiculo[];
          requisitosCategoria?: { comfort?: { antiguedadMaxima: number } };
          seguroEnPlazo?: boolean;
        }>('GET', '/datos/conductor/vehiculos'),
        api.pedir<{ servicios: ServicioConductor[] }>('GET', '/datos/conductor/servicios'),
      ])
        .then(([p, v, s]) => {
          setPapeles(p);
          setVehiculo(v.vehiculos.find((x) => x.tipo === servicio) ?? null);
          setAniosComfort(v.requisitosCategoria?.comfort?.antiguedadMaxima ?? null);
          setSeguroEnPlazo(Boolean(v.seguroEnPlazo));
          setEstado(s.servicios.find((x) => x.servicioId === servicio) ?? null);
        })
        .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x))),
    [api, servicio],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);

  // C-FOTO-CARA-A-LA-VISTA (pantallas hermanas): el error de un botón va JUNTO a ese botón (antes
  // salía arriba de todo, fuera de la vista de quien tocó «Enviar a revisión» al final de la pantalla).
  const [errorEn, setErrorEn] = useState<string | null>(null);
  const errorAqui = (donde: string) =>
    error && errorEn === donde ? (
      <Text accessibilityRole="alert" testID={`error-${donde}`} style={{ color: ROJO_ERROR }}>
        {error}
      </Text>
    ) : null;
  async function hacer(f: () => Promise<unknown>, donde: string | null = null) {
    setError('');
    setErrorEn(donde);
    try {
      await f();
      await cargar();
    } catch (x) {
      if (
        x instanceof ErrorApi &&
        (x.campo === 'placa' || x.campo === 'placaEstado' || x.campo === 'anio')
      )
        setErrorCampo({ campo: x.campo, texto: x.message });
      else setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  async function subir(ruta: string, clave: string, origen: 'camara' | 'archivos') {
    setError('');
    setErrorEn(null);
    try {
      // Tramo 1: la misma fila y los mismos dos botones que en el perfil (sin el diálogo gris).
      const foto = await fotoConOrigen(idioma, CAMARA, deArchivos, origen);
      if (!foto) return;
      setSubiendo(clave);
      const blob = await (await fetch(foto.uri)).blob();
      await api.subirFoto(blob, ruta);
      await cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setSubiendo('');
    }
  }

  async function guardar() {
    const v = b.valores;
    setErrorCampo(null);
    // C-CASILLA-CON-SU-TIPO: la misma regla que el servidor, antes de mandar (el aviso va debajo de su
    // casilla y lo escrito se queda).
    const pais = papeles?.ciudad.pais ?? null;
    const malo =
      (['anio', 'placa'] as const)
        .map((campo) => ({
          campo,
          texto: errorCasilla(
            campo === 'anio' ? 'anioVehiculo' : 'placa',
            campo === 'anio' ? v.anio : v.placa,
            {
              idioma,
              pais,
              obligatorio: campo === 'placa',
            },
          ),
        }))
        .find((x) => x.texto) ?? null;
    if (malo?.texto) {
      setErrorCampo({ campo: malo.campo, texto: malo.texto });
      return;
    }
    await hacer(async () => {
      await api.pedir('POST', '/datos/conductor/vehiculos', {
        tipo: servicio,
        marca: v.marca.trim(),
        modelo: v.modelo.trim(),
        anio: v.anio ? Number(v.anio) : null,
        color: v.color.trim(),
        placa: v.placa.trim(),
        placaEstado: v.placaEstado.trim(),
        ...(servicio === 'carro'
          ? {
              plazas: Number(v.plazas) || 4,
              carroceria: esCarroceria(v.carroceria) ? v.carroceria : 'auto',
            }
          : {}),
        ...(servicio === 'moto' ? { conCajon: v.cajon === 'si' } : {}),
        ...(servicio === 'moto' && v.motorraton === 'si' && papeles?.perfil.motorraton
          ? { carroceria: MOTORRATON }
          : {}),
      });
      // Solo se borra lo escrito cuando el servidor confirmó que el vehículo quedó guardado.
      await b.limpiar();
    }, 'guardar');
  }

  const delServicio = <T,>(m: Partial<Record<ServicioPasajeros, T>> | undefined) =>
    m ? new Map(Object.entries(m)).get(servicio) : undefined;
  const docsVehiculo =
    delServicio(papeles?.perfil.documentosVehiculo) ??
    delServicio(DOCUMENTOS_VEHICULO_PASAJEROS) ??
    [];
  const docsMios =
    delServicio(papeles?.perfil.documentosPorServicio) ??
    (servicio === 'moto' ? (papeles?.perfil.documentos ?? []) : []);
  // C-PAPELES-POR-PAIS: en Perú los papeles se llaman SOAT, tarjeta de identificación vehicular, CITV…
  const paisCiudad = papeles?.ciudad.pais;
  const delServidor = (tipo: string) => {
    const n = new Map(Object.entries(delServicio(papeles?.perfil.nombres) ?? {})).get(tipo);
    return n ? (idioma === 'en' ? n.en : n.es) : null;
  };
  const nombreDoc = (tipo: string) =>
    delServidor(tipo) ??
    nombrePapelPais(paisCiudad, servicio, tipo, idioma) ??
    de(t.docs, tipo) ??
    tipo;
  const docVehiculo = (tipo: string) => vehiculo?.documentos.find((d) => d.tipo === tipo);
  const docMio = (tipo: string) => papeles?.documentos.find((d) => d.tipo === tipo);
  // C-CASILLA-CON-SU-TIPO (27 nov 2026, Tucaní: «el formulario de la moto sin nombres en las
  // casillas»): cada casilla con su nombre arriba, su ícono, su teclado y su aviso debajo. El año va
  // con teclado de números y la placa en mayúsculas, sin símbolos. Lo escrito nunca se borra.
  const casilla = (
    campo: 'marca' | 'modelo' | 'anio' | 'color' | 'placa' | 'placaEstado',
    etiqueta: string,
  ) => (
    <Campo
      testID={`alta-${campo}`}
      etiqueta={etiqueta}
      tipo={campo === 'anio' ? 'anioVehiculo' : campo === 'placa' ? 'placa' : undefined}
      pais={papeles?.ciudad.pais ?? null}
      value={String(new Map(Object.entries(b.valores)).get(campo) ?? '')}
      onChangeText={(x) => {
        b.cambiar(campo, campo === 'placaEstado' ? x.toUpperCase() : x);
        if (errorCampo?.campo === campo) setErrorCampo(null);
      }}
      placeholder={etiqueta}
      autoCapitalize={
        campo === 'placaEstado' ? 'characters' : campo === 'placa' ? undefined : 'words'
      }
      error={errorCampo?.campo === campo ? errorCampo.texto : undefined}
    />
  );

  return (
    <View style={{ gap: 12, paddingVertical: 8 }} testID={`alta-${servicio}`}>
      <Text style={{ fontSize: 18, fontWeight: '800', color: C.secundario }}>{t.titulo}</Text>
      <Text style={{ color: '#666B73' }}>{t.ayuda}</Text>
      {error && !errorEn ? <Text style={{ color: ROJO_ERROR }}>{error}</Text> : null}

      {papeles ? (
        // C-REGISTRO-TODO-EL-PAIS: su ciudad real («Maracaibo, Zulia») y el cambio con el selector del
        // país entero; ya no la lista de zonas abiertas.
        <TarjetaMiLugar
          respaldo={papeles.ciudad.nombre}
          puedeCambiar={papeles.cambioCiudad?.puedeCambiar !== false}
          nota={papeles.cambioCiudad?.elegida ? tc.reglaCiudad : undefined}
          alCambiar={() => void cargar()}
        />
      ) : null}

      <View style={e.tarjeta}>
        <Text style={{ fontWeight: '800', color: C.secundario }}>{t.vehiculo}</Text>
        {vehiculo ? (
          <>
            <Text style={{ color: C.secundario }}>
              {[
                esMotorraton(vehiculo) ? nombreMotorraton(idioma === 'en' ? 'en' : 'es') : '',
                vehiculo.marca,
                vehiculo.modelo,
                vehiculo.anio,
                vehiculo.color,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <Text style={{ color: C.secundario }}>
              {vehiculo.placa}
              {servicio === 'carro' && vehiculo.plazas ? ` · ${vehiculo.plazas} ${tc.plazas}` : ''}
            </Text>
            <Text style={{ fontWeight: '700', color: colorEstado(vehiculo.estado) }}>
              {de(tc.estados, vehiculo.estado) ?? vehiculo.estado}
            </Text>
            {vehiculo.estado === 'rechazado' && vehiculo.motivo ? (
              <Text style={{ color: ROJO_ERROR, fontSize: 12 }}>
                {tc.rechazo}: {vehiculo.motivo}
              </Text>
            ) : null}
            {/* C-QUE-TE-FALTA: completar o corregir el vehículo ya guardado, sin borrarlo. */}
            <EditarVehiculo
              key={vehiculo.id}
              api={api}
              idioma={idioma}
              cuenta={usuario?.id}
              vehiculo={vehiculo}
              placaNacional={Boolean(papeles?.perfil.placaNacional)}
              pais={papeles?.ciudad.pais ?? null}
              alGuardar={() => cargar()}
            />
            {servicio === 'carro' && (vehiculo.plazas ?? 0) >= PLAZAS_XL ? (
              <Text style={{ color: VERDE, fontSize: 12, fontWeight: '700' }}>{t.xl}</Text>
            ) : null}
            {servicio === 'carro' && vehiculo.estado === 'aprobado' ? (
              <View testID="carro-categoria" style={{ gap: 6 }}>
                <Text style={{ color: VERDE, fontSize: 12, fontWeight: '700' }}>
                  {de(t.categorias, vehiculo.categoria ?? 'estandar') ?? t.categorias.estandar}
                </Text>
                {(vehiculo.categoria ?? 'estandar') === 'estandar' && aniosComfort != null ? (
                  <Text style={{ color: '#666B73', fontSize: 12 }}>
                    {t.categoriaPide(aniosComfort)}
                  </Text>
                ) : null}
                {(vehiculo.categoria ?? 'estandar') !== 'estandar' ? (
                  <View style={{ gap: 2 }}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <Text style={{ flex: 1, color: C.secundario, fontWeight: '700' }}>
                        {t.menores}
                      </Text>
                      <Switch
                        testID="carro-menores"
                        accessibilityLabel={t.menores}
                        value={vehiculo.aceptaMenores !== false}
                        onValueChange={(acepta) =>
                          void hacer(() =>
                            api.pedir(
                              'PUT',
                              `/datos/conductor/vehiculos/${vehiculo.id}/categorias-menores`,
                              { acepta },
                            ),
                          )
                        }
                      />
                    </View>
                    <Text style={{ color: '#666B73', fontSize: 12 }}>{t.menoresAyuda}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}
            {(servicio === 'moto' || servicio === 'carro') && vehiculo.estado === 'aprobado' ? (
              // C-VIAJES-FIJOS: el Motodriver decide si lleva menores (viajes fijos con PIN).
              <View testID="moto-menores" style={{ gap: 2 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <Text style={{ flex: 1, color: C.secundario, fontWeight: '700' }}>
                    {t.llevaMenores}
                  </Text>
                  <Switch
                    testID="moto-acepta-menores"
                    accessibilityLabel={t.llevaMenores}
                    value={vehiculo.llevaMenores === true}
                    onValueChange={(acepta) =>
                      void hacer(() =>
                        api.pedir(
                          'PUT',
                          `/datos/conductor/vehiculos/${vehiculo.id}/lleva-menores`,
                          { acepta },
                        ),
                      )
                    }
                  />
                </View>
                <Text style={{ color: '#666B73', fontSize: 12 }}>{t.llevaMenoresAyuda}</Text>
              </View>
            ) : null}
            {vehiculo.estado === 'aprobado' && estado?.motivo === 'vehiculo_incompatible' ? (
              <Boton
                texto={t.usar}
                exito
                alTocar={() =>
                  void hacer(
                    () =>
                      api.pedir('PUT', '/datos/conductor/vehiculo-activo', {
                        vehiculoId: vehiculo.id,
                      }),
                    'usar',
                  )
                }
              />
            ) : null}
            {errorAqui('usar')}
          </>
        ) : (
          <View style={{ gap: 8, marginTop: 6 }}>
            <AvisoBorrador visible={b.recuperado} idioma={idioma} empezar={b.empezarDeNuevo} />
            {casilla('marca', tc.marca)}
            {casilla('modelo', tc.modelo)}
            {casilla('anio', tc.anio)}
            {casilla('color', tc.color)}
            {casilla('placa', tc.placa)}
            {papeles && !papeles.perfil.placaNacional
              ? casilla('placaEstado', tc.estadoPlaca)
              : null}
            {servicio === 'carro' ? (
              <View testID="carro-carroceria">
                <Text style={{ color: '#666B73', fontSize: 12 }}>{tc.tipoCarro}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                  {CARROCERIAS_PASAJEROS.map((c) => {
                    const elegida = (b.valores.carroceria || 'auto') === c;
                    return (
                      <Pressable
                        key={c}
                        testID={`carro-carroceria-${c}`}
                        onPress={() => {
                          b.cambiar('carroceria', c);
                          b.cambiar('plazas', String(plazasPorDefecto(c)));
                        }}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: elegida }}
                        accessibilityLabel={etiquetaCarroceria(c, idioma === 'en' ? 'en' : 'es')}
                        style={{
                          borderWidth: 1,
                          borderColor: elegida ? C.secundario : '#C9CDD3',
                          backgroundColor: elegida ? C.secundario : 'transparent',
                          borderRadius: 999,
                          paddingHorizontal: 14,
                          paddingVertical: 8,
                        }}
                      >
                        <Text style={{ fontWeight: '700', color: elegida ? '#fff' : C.secundario }}>
                          {etiquetaCarroceria(c, idioma === 'en' ? 'en' : 'es')}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
            {servicio === 'carro' ? (
              <View>
                <Text style={{ color: '#666B73', fontSize: 12 }}>{tc.plazas}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                  {((b.valores.carroceria || 'auto') === 'auto'
                    ? PLAZAS_CARRO
                    : PLAZAS_GRANDES
                  ).map((n) => {
                    const elegido = b.valores.plazas === String(n);
                    return (
                      <Pressable
                        key={n}
                        onPress={() => b.cambiar('plazas', String(n))}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: elegido }}
                        accessibilityLabel={`${n} ${tc.plazas}`}
                        style={{
                          borderWidth: 1,
                          borderColor: elegido ? C.secundario : '#C9CDD3',
                          backgroundColor: elegido ? C.secundario : 'transparent',
                          borderRadius: 999,
                          paddingHorizontal: 16,
                          paddingVertical: 8,
                        }}
                      >
                        <Text style={{ fontWeight: '700', color: elegido ? '#fff' : C.secundario }}>
                          {n}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
            {servicio === 'moto' && papeles?.perfil.motorraton ? (
              <View testID="moto-tipo">
                <Text style={{ color: '#666B73', fontSize: 12 }}>{tc.tipoMoto}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                  {(['no', 'si'] as const).map((x) => {
                    const elegida = (b.valores.motorraton || 'no') === x;
                    const nombre =
                      x === 'si' ? nombreMotorraton(idioma === 'en' ? 'en' : 'es') : tc.motoNormal;
                    return (
                      <Pressable
                        key={x}
                        testID={x === 'si' ? 'moto-tipo-motorraton' : 'moto-tipo-moto'}
                        onPress={() => b.cambiar('motorraton', x)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: elegida }}
                        accessibilityLabel={nombre}
                        style={{
                          borderWidth: 1,
                          borderColor: elegida ? C.secundario : '#C9CDD3',
                          backgroundColor: elegida ? C.secundario : 'transparent',
                          borderRadius: 999,
                          paddingHorizontal: 14,
                          paddingVertical: 8,
                        }}
                      >
                        <Text style={{ fontWeight: '700', color: elegida ? '#fff' : C.secundario }}>
                          {nombre}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
            {servicio === 'moto' ? (
              <Pressable
                onPress={() => b.cambiar('cajon', b.valores.cajon === 'si' ? 'no' : 'si')}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: b.valores.cajon === 'si' }}
                testID="moto-cajon"
                style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 8 }}
              >
                <View
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 6,
                    borderWidth: 2,
                    borderColor: b.valores.cajon === 'si' ? C.exito : '#6B7078',
                    backgroundColor: b.valores.cajon === 'si' ? C.exito : '#fff',
                  }}
                />
                <Text style={{ flex: 1, color: C.secundario }}>{tc.cajon}</Text>
              </Pressable>
            ) : null}
            {errorAqui('guardar')}
            <Boton texto={t.guardar} alTocar={() => void guardar()} />
          </View>
        )}
      </View>

      {vehiculo ? (
        <View style={e.tarjeta}>
          <Text style={{ fontWeight: '800', color: C.secundario }}>{t.papelesVehiculo}</Text>
          <Text style={{ color: '#666B73', fontSize: 12 }}>
            {ayudaSeguroPais(paisCiudad, servicio, idioma) ?? t.ayudaPasajero}
          </Text>
          {docsVehiculo.map((tipo) => {
            const d = docVehiculo(tipo);
            // C-PAPEL-DICE-LA-VERDAD: la misma pieza que en el perfil.
            const dice = detallePapelVehiculo(
              {
                docEstado: d?.estado,
                vehiculoEstado: vehiculo.estado,
                vehiculoTipo: vehiculo.tipo,
              },
              idioma,
            );
            return (
              <FilaPapel
                key={tipo}
                testID={`papel-${tipo}`}
                nombre={nombreDoc(tipo)}
                estado={estadoPapel(d?.estado ?? 'sin_subir')}
                textoEstado={dice.pildora ?? undefined}
                detalle={dice.texto || undefined}
                motivo={d?.motivo}
                idioma={idioma}
                subiendo={subiendo === tipo}
                alSubir={(origen) =>
                  void subir(
                    `/datos/conductor/vehiculos/${vehiculo.id}/documentos?tipo=${tipo}`,
                    tipo,
                    origen,
                  )
                }
              />
            );
          })}
          {['registrado', 'rechazado'].includes(vehiculo.estado) &&
          faltaParaEnviar(vehiculo, Boolean(papeles?.perfil.placaNacional), idioma, seguroEnPlazo)
            .length ? (
            <Text testID="falta-para-enviar" style={{ color: '#666B73' }}>
              {idioma === 'en'
                ? `To send it for review, you still need: ${faltaParaEnviar(vehiculo, Boolean(papeles?.perfil.placaNacional), idioma, seguroEnPlazo).join(', ')}.`
                : `Para enviar tu vehículo a revisión falta: ${faltaParaEnviar(vehiculo, Boolean(papeles?.perfil.placaNacional), idioma, seguroEnPlazo).join(', ')}.`}
            </Text>
          ) : ['registrado', 'rechazado'].includes(vehiculo.estado) ? (
            <Boton
              texto={t.enviar}
              alTocar={() =>
                void hacer(
                  () => api.pedir('POST', `/datos/conductor/vehiculos/${vehiculo.id}/enviar`),
                  'enviar',
                )
              }
            />
          ) : null}
          {errorAqui('enviar')}
        </View>
      ) : null}

      {docsMios.length ? (
        <View style={e.tarjeta}>
          <Text style={{ fontWeight: '800', color: C.secundario }}>{tc.papelesTuyos}</Text>
          {docsMios.map((tipo) => {
            const d = docMio(tipo);
            return (
              <FilaPapel
                key={tipo}
                testID={`papel-${tipo}`}
                nombre={nombreDoc(tipo)}
                estado={estadoPapel(d?.estado ?? 'sin_subir')}
                motivo={d?.motivo}
                idioma={idioma}
                subiendo={subiendo === tipo}
                alSubir={(origen) =>
                  void subir(`/datos/conductor/papeles?tipo=${tipo}`, tipo, origen)
                }
              />
            );
          })}
          <Text style={{ color: '#666B73', fontSize: 12, marginTop: 6 }}>
            {paisCiudad === 'PE' ? tc.identidadPeru : tc.identidad}
          </Text>
        </View>
      ) : null}

      {estado ? (
        <View style={e.tarjeta} testID={`estado-${servicio}`}>
          <Text
            style={{
              fontWeight: '800',
              color: estado.puedeActivar ? VERDE : C.secundario,
            }}
          >
            {estado.preferencia ? t.activo : (de(t.motivos, estado.motivo) ?? estado.motivo)}
          </Text>
          {estado.requisitosFaltantes.length ? (
            <View style={{ marginTop: 6 }}>
              <Text style={{ color: '#666B73', fontSize: 12 }}>{tc.falta}</Text>
              {estado.requisitosFaltantes.map((r) => (
                <Text key={r} style={{ color: C.secundario }}>
                  ·{' '}
                  {nombreRequisitoPais(paisCiudad, servicio, r, idioma) ?? de(t.requisitos, r) ?? r}
                </Text>
              ))}
            </View>
          ) : null}
          {estado.puedeActivar && !estado.preferencia ? (
            <Boton
              texto={t.activar}
              exito
              alTocar={() =>
                void hacer(
                  () =>
                    api.pedir('PUT', '/datos/conductor/preferencias', {
                      servicioId: servicio,
                      activa: true,
                    }),
                  'activar',
                )
              }
            />
          ) : null}
          {errorAqui('activar')}
        </View>
      ) : null}
    </View>
  );
}
