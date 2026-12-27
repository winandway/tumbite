import { type Idioma, formatearMonto } from '@tumbite/compartido';
import { textoCara } from './esperaCiudadTextos';

/**
 * C-QUE-TE-FALTA (23 nov 2026) — todos los países. Lo que el servidor dice que le falta al conductor
 * para recibir carreras (`GET /datos/conductor/que-te-falta`, la misma regla del reparto), dicho en
 * palabras y con a dónde lleva su botón. La app no lo adivina: solo lo dice.
 */
export type FaltaServidor = {
  clave: string;
  /** «opcional» (C-PEDIDO-SE-SUBE): se le pide con su botón, pero ya puede trabajar. */
  quien: 'conductor' | 'divoox' | 'opcional';
  vehiculoId?: string;
  vehiculoTipo?: string;
  motivo?: string;
  /** C-REGALO-ESPERA: en «sin_saldo», el regalo de arranque que le llega al quedar listo (centavos). */
  regalo?: number;
  moneda?: string;
  /** C-PEDIDO-SE-SUBE: lo que el equipo le pidió otra vez de su vehículo. */
  pedido?: { clave: string; claves: string[] };
  /** C-FOTO-VEHICULO-PARA-EMPEZAR: se le pide, pero no le impide trabajar. */
  noFrena?: boolean;
};

/** A dónde lleva el botón. `null` = lo hacemos nosotros (sin botón) o no hay nada que tocar. */
export type AccionFalta =
  | 'cara'
  | 'papeles'
  | 'telefono'
  | 'vehiculo_nuevo'
  | 'vehiculo'
  | 'pedido'
  | 'activar_vehiculo'
  | 'encender'
  | 'recargar'
  | 'pago_movil'
  | 'ubicacion';

export type AvisoFalta = {
  clave: string;
  titulo: string;
  detalle: string;
  boton: string | null;
  accion: AccionFalta | null;
  /** «nosotros»: está en manos del equipo (se dice así, sin botón). */
  nuestro: boolean;
};

const NOMBRE_VEHICULO = {
  es: new Map([
    ['moto', 'tu moto'],
    ['carro', 'tu carro'],
    ['scooter', 'tu scooter'],
    ['bicicleta', 'tu bicicleta'],
    ['motocarga', 'tu motocarga'],
    ['motocarro', 'tu motocarro'],
  ]),
  en: new Map([
    ['moto', 'your motorbike'],
    ['carro', 'your car'],
    ['scooter', 'your scooter'],
    ['bicicleta', 'your bicycle'],
    ['motocarga', 'your cargo trike'],
    ['motocarro', 'your covered trike'],
  ]),
};
// El género en español: la moto, la motocarga y la bicicleta; el carro, el scooter y el vehículo.
const FEMENINOS = new Set(['moto', 'motocarga', 'bicicleta']);

/** «tu moto» (y «Tu moto» para empezar la frase), con su género. */
export function nombreVehiculo(
  tipo: string | undefined,
  idioma: Idioma,
): { nombre: string; inicial: string; femenino: boolean } {
  const en = idioma === 'en';
  const nombre =
    (en ? NOMBRE_VEHICULO.en : NOMBRE_VEHICULO.es).get(tipo ?? '') ??
    (en ? 'your vehicle' : 'tu vehículo');
  return {
    nombre,
    inicial: nombre.charAt(0).toUpperCase() + nombre.slice(1),
    femenino: FEMENINOS.has(tipo ?? ''),
  };
}

/**
 * Lo que se muestra (en la pantalla de inicio, arriba) para cada cosa que falta.
 * C-REGISTRO-TODO-EL-PAIS: con `enEspera` (su ciudad todavía no abre) lo mismo se dice para DEJAR LA
 * CUENTA LISTA, nunca como si al hacerlo ya fuera a conectarse o recibir carreras hoy.
 */
export function avisoDeFalta(
  f: FaltaServidor,
  idioma: Idioma,
  enEspera = false,
): AvisoFalta | null {
  const en = idioma === 'en';
  const { nombre: v, inicial: V, femenino: fem } = nombreVehiculo(f.vehiculoTipo, idioma);
  const o = fem ? 'a' : 'o';
  const lo = fem ? 'la' : 'lo';
  const a = (
    titulo: string,
    detalle: string,
    boton: string | null,
    accion: AccionFalta | null,
  ): AvisoFalta => ({ clave: f.clave, titulo, detalle, boton, accion, nuestro: !accion });
  // C-PEDIDO-SE-SUBE: abre directo lo que se le pidió, con su motivo y «Tomar foto».
  if (f.pedido && f.vehiculoId)
    return a(
      en ? 'We need something again' : 'Necesitamos algo otra vez',
      f.motivo ?? '',
      en ? 'Send it now' : 'Mandarlo ahora',
      'pedido',
    );
  switch (f.clave) {
    case 'cara': {
      const c = textoCara(idioma, enEspera);
      return a(c.titulo, c.detalle, en ? 'Take my photo' : 'Tomar mi foto', 'cara');
    }
    case 'documento':
      // C-CEDULA-PARA-EMPEZAR: la cuenta nueva sube su documento de identidad antes de empezar.
      return a(
        en ? 'Upload your ID' : 'Sube tu documento de identidad',
        enEspera
          ? en
            ? 'Take a photo of your ID to get your account ready. With it we confirm it’s you.'
            : 'Tómale una foto a tu documento de identidad para dejar tu cuenta lista. Con ella confirmamos que eres tú.'
          : en
            ? 'Take a photo of your ID to get trips. It takes a minute, and with it we confirm it’s you.'
            : 'Tómale una foto a tu documento de identidad para recibir carreras. Es un minuto, y con ella confirmamos que eres tú.',
        en ? 'Upload my ID' : 'Subir mi documento',
        'papeles',
      );
    case 'identidad':
      // C-CARA-PARA-TRABAJAR: donde su país pide la identidad aprobada para empezar. Enviada y sin
      // decidir, la revisamos nosotros (sin botón); si no, la sube él en el asistente.
      return f.quien === 'divoox'
        ? a(
            en ? 'We’re reviewing your ID' : 'Estamos revisando tu identidad',
            en
              ? 'You don’t need to do anything. We’ll let you know here as soon as it’s approved.'
              : 'No tienes que hacer nada. Te avisamos aquí en cuanto la aprobemos.',
            null,
            null,
          )
        : a(
            en ? 'Verify your identity' : 'Verifica tu identidad',
            enEspera
              ? en
                ? 'Take a photo of your ID to get your account ready.'
                : 'Tómale una foto a tu documento de identidad para dejar tu cuenta lista.'
              : en
                ? 'Take a photo of your ID to get trips. It takes a minute.'
                : 'Tómale una foto a tu documento de identidad para recibir carreras. Es un minuto.',
            en ? 'Verify my identity' : 'Verificar mi identidad',
            'papeles',
          );
    case 'telefono':
      return a(
        en ? 'Confirm your phone' : 'Confirma tu celular',
        enEspera
          ? en
            ? 'Enter the code we sent you by text to get your account ready.'
            : 'Escribe el código que te mandamos por SMS para dejar tu cuenta lista.'
          : en
            ? 'Enter the code we sent you by text to go online.'
            : 'Escribe el código que te mandamos por SMS para conectarte.',
        null,
        'telefono',
      );
    case 'sin_vehiculo':
      return a(
        en ? 'Add your vehicle' : 'Registra tu vehículo',
        enEspera
          ? en
            ? 'Tell us what you drive (make, model and license plate) to get your account ready.'
            : 'Dinos con qué trabajas (marca, modelo y placa) para dejar tu cuenta lista.'
          : en
            ? 'Tell us what you drive (make, model and license plate) to get trips.'
            : 'Dinos con qué trabajas (marca, modelo y placa) para recibir carreras.',
        en ? 'Add my vehicle' : 'Registrar mi vehículo',
        'vehiculo_nuevo',
      );
    case 'sin_placa':
      return a(
        en ? `${V} is missing its license plate` : `A ${v} le falta la placa`,
        enEspera
          ? en
            ? 'Add it so we can check it before we open in your city.'
            : 'Escríbela para que podamos revisarla antes de abrir en tu ciudad.'
          : en
            ? 'Add it so we can check it and you can start getting trips.'
            : 'Escríbela para que podamos revisarla y empieces a recibir carreras.',
        en ? 'Add the plate' : 'Completar la placa',
        'vehiculo',
      );
    case 'foto_vehiculo':
      // C-FOTO-VEHICULO-PARA-EMPEZAR: la foto del frente no entra en el plazo: es la que ve el cliente.
      return a(
        en ? `Upload the photo of ${v}` : `Sube la foto de ${v}`,
        f.noFrena
          ? en
            ? 'Your customer sees this photo when you’re on the way. Take it now so they recognize you.'
            : 'Tu cliente ve esta foto cuando vas en camino. Tómala ahora para que te reconozca.'
          : en
            ? `Upload the photo of ${v} to start: it’s the one your customer sees.`
            : `Sube la foto de ${v} para empezar: es la que ve tu cliente.`,
        en ? 'Take the photo' : 'Tomar la foto',
        'vehiculo',
      );
    case 'vehiculo_rechazado':
      return f.quien === 'divoox'
        ? a(
            en ? `${V} is suspended` : `${V} está suspendid${o}`,
            f.motivo || (en ? 'Our team will contact you.' : 'Nuestro equipo te contactará.'),
            null,
            null,
          )
        : a(
            en ? `We need you to fix ${v}` : `Hay que corregir ${v}`,
            f.motivo ||
              (en
                ? 'Check the details and send it again.'
                : `Revisa los datos y envía${lo} otra vez.`),
            en ? 'Fix it' : 'Corregir',
            'vehiculo',
          );
    case 'vehiculo_sin_enviar':
      // C-LLEGA-SOLO-A-REVISION: con lo que pide la revisión subido, pasa sola; si no pasó, falta subir.
      return a(
        en ? `Upload ${v}’s documents` : `Sube los papeles de ${v}`,
        en
          ? 'Once the registration (and the insurance, if requested) is uploaded, it goes to review on its own.'
          : `Cuando subas el registro (y el seguro, si te lo pedimos), pasa ${fem ? 'sola' : 'solo'} a revisión.`,
        en ? 'Upload documents' : 'Subir los papeles',
        'vehiculo',
      );
    case 'vehiculo_en_revision':
      return a(
        en ? `We’re reviewing ${v}` : `Estamos revisando ${v}`,
        en
          ? 'You don’t need to do anything. We’ll let you know here as soon as it’s approved.'
          : `No tienes que hacer nada. Te avisamos aquí en cuanto ${lo} aprobemos.`,
        null,
        null,
      );
    case 'vehiculo_sin_activar':
      return a(
        en ? `Turn on ${v}` : `Activa ${v}`,
        enEspera
          ? en
            ? 'It’s registered but not in use. Turn it on so it’s ready the day we open in your city.'
            : `Está registrad${o}, pero no ${lo} estás usando. Actíva${lo} para tener${lo} list${o} el día que abramos en tu ciudad.`
          : en
            ? 'It’s registered but not in use. Turn it on to get trips with it.'
            : `Está registrad${o}, pero no ${lo} estás usando. Actíva${lo} para recibir carreras con ${fem ? 'ella' : 'él'}.`,
        en ? `Use ${v}` : `Usar ${v}`,
        'activar_vehiculo',
      );
    case 'papeles_sin_enviar':
      return a(
        en ? 'Send your documents for review' : 'Envía tus papeles a revisión',
        en
          ? 'You took all the photos. Send them so our team can review them.'
          : 'Ya tomaste todas las fotos. Envíalas para que nuestro equipo las revise.',
        en ? 'Send for review' : 'Enviar a revisión',
        'papeles',
      );
    case 'sin_restaurantes':
      // C-SERVICIO-SIN-OFERTA: lo único que podría hacer es Comida y su zona no tiene restaurantes.
      return a(
        en ? 'No restaurants in your area yet' : 'Todavía no hay restaurantes en tu zona',
        en
          ? 'We’ll let you know here when the first one opens. Meanwhile, no food orders can arrive.'
          : 'Te avisamos aquí cuando abra el primero. Mientras tanto no te pueden llegar pedidos de Comida.',
        null,
        null,
      );
    case 'servicio_no_disponible':
      return a(
        en ? 'No service open in your city yet' : 'Todavía no hay servicios abiertos en tu ciudad',
        en
          ? 'We’ll let you know here as soon as one opens.'
          : 'Te avisamos aquí en cuanto abramos uno.',
        null,
        null,
      );
    case 'sin_habilitacion':
      return a(
        en ? 'We’re reviewing your documents' : 'Estamos revisando tus papeles',
        en
          ? 'You don’t need to do anything. We’ll let you know here as soon as they’re approved.'
          : 'No tienes que hacer nada. Te avisamos aquí en cuanto los aprobemos.',
        null,
        null,
      );
    case 'sin_servicio_encendido':
      return a(
        en ? 'Turn on a service' : 'Enciende un servicio',
        en
          ? 'You’re online but no service is on, so no trips arrive.'
          : 'Estás conectado, pero ningún servicio está encendido: así no te llegan carreras.',
        en ? 'Turn on my services' : 'Encender mis servicios',
        'encender',
      );
    case 'sin_saldo':
      // C-REGALO-ESPERA (30 nov 2026): su ciudad le regala el arranque. No se le pide recargar lo que
      // el regalo va a cubrir: se le dice que lo espera (sin botón: no tiene que hacer nada).
      if (f.regalo && f.regalo > 0) {
        const m = formatearMonto(f.regalo, f.moneda || 'USD', idioma);
        return a(
          en ? `Your ${m} gift is waiting for you` : `Tu regalo de ${m} te espera`,
          en
            ? `We’ll add it to your balance as soon as your account is ready. It covers the commission on your first trips.`
            : `Te lo cargamos al saldo apenas tu cuenta quede lista. Cubre la comisión de tus primeras carreras.`,
          null,
          null,
        );
      }
      return a(
        en ? 'Add balance for the commission' : 'Recarga saldo para la comisión',
        en
          ? 'Your balance doesn’t cover the commission of a trip, so no trips arrive.'
          : 'Tu saldo no alcanza para la comisión de una carrera: así no te llegan.',
        en ? 'Add balance' : 'Recargar saldo',
        'recargar',
      );
    case 'sin_pago_movil':
      return a(
        en ? 'Add your mobile payment account' : 'Agrega tu cuenta de pago móvil',
        en
          ? 'Trips paid by mobile payment only go to drivers who have it.'
          : 'Las carreras que se pagan por pago móvil solo van a quien la tiene cargada.',
        en ? 'Add my account' : 'Agregar mi cuenta',
        'pago_movil',
      );
    case 'ubicacion_vieja':
      return a(
        en ? 'Your location isn’t updating' : 'Tu ubicación no se está actualizando',
        en
          ? 'Your phone stopped sending your location, so requests can’t reach you. Tap the button: we check the “Allow all the time” permission, battery saving, and GPS.'
          : 'Tu teléfono dejó de enviar tu ubicación y así no te llegan viajes. Toca el botón: revisamos el permiso «Permitir todo el tiempo», el ahorro de batería y el GPS.',
        en ? 'Check my location' : 'Revisar mi ubicación',
        'ubicacion',
      );
    default:
      // «desconectado» lo dice la barra de conectarse, justo debajo; lo desconocido no se inventa.
      return null;
  }
}

/** Una cosa a la vez, por orden de importancia: la primera que se puede decir. */
export function primeraFalta(
  faltas: readonly FaltaServidor[] | null | undefined,
  idioma: Idioma,
  enEspera = false,
): { aviso: AvisoFalta; falta: FaltaServidor; despues: number } | null {
  // C-SOLO-EFECTIVO: el pago móvil es opcional («recibe más carreras»): no cuenta como paso que
  // falta para empezar; lo avisa su propia franja fija (`franjaSoloEfectivo`).
  const lista = (faltas ?? [])
    .filter((f) => f.clave !== 'sin_pago_movil' && f.clave !== 'pago_movil_en_revision')
    .map((f) => ({ f, aviso: avisoDeFalta(f, idioma, enEspera) }))
    .filter((x): x is { f: FaltaServidor; aviso: AvisoFalta } => x.aviso !== null);
  const p = lista[0];
  return p ? { aviso: p.aviso, falta: p.f, despues: lista.length - 1 } : null;
}

/**
 * C-SOLO-EFECTIVO (23 nov 2026, Richard: «un anuncio que le diga: solo podrás recibir carreras en
 * efectivo, no has agregado los datos del pago móvil») — países con pago a celular (Venezuela, Perú).
 * Una franja fija en el inicio de Driver, no una ventana: sale mientras el servidor diga que le falta
 * su cuenta de pago a celular, y desaparece sola al cargarla. El servidor solo manda esta falta donde
 * rige el pago directo, así que en Estados Unidos nunca sale.
 */
export function franjaSoloEfectivo(
  faltas: readonly FaltaServidor[] | null | undefined,
  idioma: Idioma,
): { falta: FaltaServidor; texto: string; boton: string | null } | null {
  const en = idioma === 'en';
  // C-PAGO-MOVIL-VALE-YA: la cuenta nueva espera su hora (reemplazó una que valía): se dice la verdad,
  // sin botón (no hay nada que hacer) y nunca «solo efectivo».
  const revision = (faltas ?? []).find((f) => f.clave === 'pago_movil_en_revision');
  if (revision)
    return {
      falta: revision,
      texto: en ? 'Your mobile payment account is under review' : 'Tu pago móvil está en revisión',
      boton: null,
    };
  const falta = (faltas ?? []).find((f) => f.clave === 'sin_pago_movil');
  if (!falta) return null;
  return {
    falta,
    texto: en
      ? 'You only get cash trips. Add your mobile payment account to get more.'
      : 'Solo recibes carreras en efectivo. Agrega tu pago móvil para recibir más.',
    boton: en ? 'Add my mobile payment' : 'Agregar mi pago móvil',
  };
}

/** Un vehículo ya guardado, como lo devuelve `GET /datos/conductor/vehiculos`. */
export type VehiculoEditable = {
  id: string;
  tipo: string;
  marca: string;
  modelo: string;
  anio: number | null;
  color: string;
  placa: string;
  placaEstado?: string;
  plazas: number | null;
  estado: string;
};

const CON_MOTOR = new Set(['carro', 'moto', 'scooter']);

/** ¿Le falta la placa? (con motor, sin placa; o sin el estado, donde la placa no es nacional). */
export function faltaPlaca(v: VehiculoEditable, placaNacional: boolean): boolean {
  return CON_MOTOR.has(v.tipo) && (!v.placa || (!placaNacional && !v.placaEstado));
}
