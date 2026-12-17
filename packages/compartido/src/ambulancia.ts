/**
 * C-AMBULANCIA (17 dic 2026, orden de Richard por Gerencia) — todos los países donde el equipo lo
 * encienda. Alquiler de ambulancia privada como DIRECTORIO: el dueño sube su ambulancia (vehículo tipo
 * carro con carrocería `ambulancia`, con permiso sanitario y seguro), el cliente de su zona la ve,
 * llama al dueño o le manda su ubicación, y el precio lo acuerdan ellos por teléfono. Divoox no cobra
 * ni muestra tarifas. Sin React ni red: lo leen servidor, panel, app del cliente y Driver.
 */
export const SERVICIO_AMBULANCIA = 'ambulancia';

/** Una línea fija en toda pantalla de ambulancias (nunca se quita): las emergencias graves van al número oficial. */
export const AVISO_EMERGENCIA = {
  es: 'En emergencias graves llama también al 911/171.',
  en: 'In a serious emergency, also call 911/171.',
} as const;

export const TEXTOS_AMBULANCIA: Record<
  'es' | 'en',
  Record<
    | 'titulo'
    | 'sub'
    | 'llamar'
    | 'solicitar'
    | 'enviada'
    | 'vacio'
    | 'precio'
    | 'nota'
    | 'telefono'
    | 'entra'
    | 'ubicacion'
    | 'limite',
    string
  >
> = {
  es: {
    titulo: 'Ambulancia',
    sub: 'Ambulancias privadas de tu zona. Llama al dueño y acuerdan el precio entre ustedes.',
    llamar: 'Llamar',
    solicitar: 'Enviar mi ubicación',
    enviada: 'Listo. El dueño recibió tu ubicación y tu número. Te va a llamar.',
    vacio: 'Todavía no hay ambulancias disponibles en tu zona.',
    precio: 'El precio lo acuerdas con el dueño por teléfono. Divoox no cobra.',
    nota: 'Cuéntale qué necesitas (opcional)',
    telefono: 'Tu celular',
    entra: 'Entra a tu cuenta para enviar tu ubicación. Para llamar no hace falta.',
    ubicacion: 'No pudimos leer tu ubicación. Activa el permiso e inténtalo de nuevo.',
    limite: 'Ya enviaste varias solicitudes. Llama directamente al dueño.',
  },
  en: {
    titulo: 'Ambulance',
    sub: 'Private ambulances in your area. Call the owner and agree on the price between you.',
    llamar: 'Call',
    solicitar: 'Send my location',
    enviada: 'Done. The owner got your location and number. They will call you.',
    vacio: 'There are no ambulances available in your area yet.',
    precio: 'You agree on the price with the owner by phone. Divoox does not charge.',
    nota: 'Tell them what you need (optional)',
    telefono: 'Your phone',
    entra: 'Sign in to send your location. You do not need an account to call.',
    ubicacion: 'We could not read your location. Turn on the permission and try again.',
    limite: 'You already sent several requests. Call the owner directly.',
  },
};

/** Solicitudes por persona y por hora (freno de abuso: más que eso, que llame). */
export const TOPE_SOLICITUDES_HORA = 5;

/** Lo que el servidor manda por cada ambulancia disponible de la zona. */
export type AmbulanciaPublica = {
  id: string;
  dueno: string;
  vehiculo: string;
  telefono: string;
  nota: string;
};

/** Un celular de marcar: de 7 a 15 dígitos, con «+» opcional. Devuelve el número limpio o null. */
export function celularDeAmbulancia(crudo: unknown): string | null {
  const limpio = String(crudo ?? '').replace(/[\s().-]/g, '');
  return /^\+?\d{7,15}$/.test(limpio) ? limpio : null;
}

/** El enlace que abre el marcador del celular. */
export const enlaceLlamar = (telefono: string): string => `tel:${telefono}`;
