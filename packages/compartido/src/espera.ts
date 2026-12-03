import { z } from 'zod';
import { ciudadEscritaValida } from './lugarCercano';
import { leerLugarCuenta } from './lugarCuenta';

/** Lista de espera de la landing: los tres públicos desde el minuto cero. */
export const TIPOS_ESPERA = ['comensal', 'restaurante', 'repartidor'] as const;
export type TipoEspera = (typeof TIPOS_ESPERA)[number];

/** C-ESPERA-TIPO-CLARO: qué vende el negocio que se anota. */
export const RUBROS_NEGOCIO = [
  'restaurante',
  'comida_rapida',
  'panaderia',
  'cafeteria',
  'mercado',
  'farmacia',
  'licoreria',
  'tienda',
  'otro',
] as const;
export type RubroNegocio = (typeof RUBROS_NEGOCIO)[number];
export const NOMBRE_RUBRO: Record<'es' | 'en', Record<RubroNegocio, string>> = {
  es: {
    restaurante: 'Restaurante',
    comida_rapida: 'Comida rápida',
    panaderia: 'Panadería',
    cafeteria: 'Cafetería',
    mercado: 'Mercado o abasto',
    farmacia: 'Farmacia',
    licoreria: 'Licorería',
    tienda: 'Tienda',
    otro: 'Otro',
  },
  en: {
    restaurante: 'Restaurant',
    comida_rapida: 'Fast food',
    panaderia: 'Bakery',
    cafeteria: 'Coffee shop',
    mercado: 'Grocery store',
    farmacia: 'Pharmacy',
    licoreria: 'Liquor store',
    tienda: 'Store',
    otro: 'Other',
  },
};

/** El nombre del rubro en el idioma pedido («Restaurante»), o lo que llegó si no se conoce. */
export function nombreRubro(rubro: string, idioma: 'es' | 'en' | string): string {
  const nombres = idioma === 'en' ? NOMBRE_RUBRO.en : NOMBRE_RUBRO.es;
  return new Map<string, string>(Object.entries(nombres)).get(rubro) ?? rubro;
}

const texto = (max: number) => z.string().trim().max(max).default('');

export const esquemaEspera = z
  .object({
    tipo: z.enum(TIPOS_ESPERA),
    nombre: z.string().trim().min(2, { error: 'Escribe tu nombre.' }).max(80),
    correo: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email({ error: 'Escribe un correo válido.' })),
    telefono: texto(30),
    // C-ESPERA-LUGAR-REAL: lo escrito a mano solo vale sin ubicación ni lugar elegido (se valida abajo).
    ciudad: texto(60),
    /** El lugar elegido en el catálogo (País → Estado → Ciudad), cuando no dio su ubicación. */
    lugar: z
      .unknown()
      .optional()
      .transform((x) => (x == null ? null : leerLugarCuenta(x))),
    codigoPostal: texto(12),
    negocio: texto(80),
    /** C-ESPERA-TIPO-CLARO: el negocio dice su rubro, su dirección y su teléfono. */
    rubro: z.enum(['', ...RUBROS_NEGOCIO]).default(''),
    direccionNegocio: texto(160),
    telefonoNegocio: texto(30),
    negocioLat: z.number().min(-90).max(90).nullable().default(null),
    negocioLng: z.number().min(-180).max(180).nullable().default(null),
    vehiculo: z.enum(['', 'carro', 'moto', 'bicicleta', 'otro']).default(''),
    idioma: z.enum(['es', 'en']).default('es'),
    lat: z.number().min(-90).max(90).nullable().default(null),
    lng: z.number().min(-180).max(180).nullable().default(null),
    /** C-DISPONIBLE-MUNDO: país (dos letras) y desde dónde se anotó. Nunca limita quién se anota. */
    pais: z
      .string()
      .trim()
      .toUpperCase()
      .refine((x) => x === '' || /^[A-Z]{2}$/.test(x), { error: 'El país no es válido.' })
      .default(''),
    origen: z.enum(['web', 'app']).default('web'),
  })
  // C-ESPERA-LUGAR-REAL: sin ubicación ni lugar elegido, lo escrito tiene que decir una ciudad (no
  // «Zulia Venezuela», ni un estado o un país solos, ni un correo).
  .refine((d) => (d.lat != null && d.lng != null) || d.lugar || ciudadEscritaValida(d.ciudad), {
    error: 'Escribe tu ciudad o pueblo, no solo el estado o el país.',
    path: ['ciudad'],
  })
  .refine((d) => d.tipo !== 'restaurante' || d.negocio.length >= 2, {
    error: 'Escribe el nombre de tu comercio.',
    path: ['negocio'],
  })
  .refine((d) => d.tipo !== 'restaurante' || d.rubro !== '', {
    error: 'Elige qué vende tu negocio.',
    path: ['rubro'],
  })
  .refine((d) => d.tipo !== 'restaurante' || d.direccionNegocio.length >= 5, {
    error: 'Escribe la dirección de tu negocio.',
    path: ['direccionNegocio'],
  })
  .refine((d) => d.tipo !== 'restaurante' || d.telefonoNegocio.replace(/\D/g, '').length >= 7, {
    error: 'Escribe el teléfono de tu negocio.',
    path: ['telefonoNegocio'],
  })
  .refine((d) => d.tipo !== 'repartidor' || d.vehiculo !== '', {
    error: 'Elige con qué vehículo vas a repartir.',
    path: ['vehiculo'],
  })
  .refine((d) => d.tipo === 'comensal' || d.telefono.length >= 7, {
    error: 'Escribe un celular para llamarte.',
    path: ['telefono'],
  });

export type DatosEspera = z.input<typeof esquemaEspera>;
