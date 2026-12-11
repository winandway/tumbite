/**
 * C-INICIO-ESPACIOS-GRATIS (Richard, 9 dic 2026): el inicio del cliente nunca se ve vacío. Debajo de
 * «Restaurantes cerca de ti» van filas de cuadritos con foto real, cada uno un espacio para un tipo de
 * negocio. Libre: nombre de muestra, «Disponible · Gratis» y bombillo gris; al tocarlo, la hoja
 * invita al dueño a subir su negocio gratis. Cuando un comercio real de esa ciudad y esa categoría se
 * registra, ocupa el espacio con su nombre y su foto, y su bombillo pasa a verde. Los reales van
 * siempre primero; los libres, detrás.
 *
 * La sección «Viajes, entradas y servicios» es de negocios SIN delivery: ahí el espacio se paga
 * (360 dólares al año, contrato de un año y un mes de regalo) y el botón escribe al correo de Divoox.
 *
 * ÚNICA pieza del catálogo (categorías, fotos, textos en español e inglés). La app y su versión web
 * la leen de aquí; las fotos viven en `apps/cliente/assets/inicio/espacios/<foto>.webp`. Nada de esto
 * escribe en la base: mirar el inicio solo lee.
 */
import { CORREOS_SOPORTE } from './correosSoporte';
import type { Idioma } from './idiomas';

/** El correo al que escriben los negocios sin delivery (un solo dato; Gerencia comprueba que llega). */
export const CORREO_ESPACIOS_PAGADOS = CORREOS_SOPORTE.divoox;
/** Precio del espacio para negocios sin delivery, en dólares al año. */
export const PRECIO_ESPACIO_ANUAL_USD = 360;
/** Dónde se registra un comercio (Divoox Merchant en la web: registro y panel). */
export const RUTA_REGISTRO_COMERCIO = '/panel';

export type IdSeccionEspacios =
  | 'nuevos'
  | 'restaurantes'
  | 'supermercados'
  | 'bebidas'
  | 'farmacias'
  | 'ferreterias'
  | 'tiendas'
  | 'servicios';

type TextoEspacio = {
  /** El tipo de negocio, en minúscula y sin artículo («pizzería», «pizzeria»). */
  cat: string;
  /** Con su artículo («una pizzería», «a pizzeria»). */
  que: string;
  /** Nombre de muestra que se ve en el cuadrito libre. */
  muestra: string;
};

export type Espacio = {
  id: string;
  /** Nombre del archivo de la foto (sin extensión) en assets/inicio/espacios. */
  foto: string;
  /** Género del tipo en español: decide «Súbelo» o «Súbela». */
  genero: 'm' | 'f';
  es: TextoEspacio;
  en: TextoEspacio;
  /** Palabras que, en la categoría o el nombre de un comercio real, dicen que ocupa ESTE espacio. */
  claves: string[];
};

export type SeccionEspacios = {
  id: IdSeccionEspacios;
  titulo: { es: string; en: string };
  /** false = negocios sin delivery: el espacio se paga y el botón escribe por correo. */
  gratis: boolean;
  /** Tipos de comercio reales (TIPOS_COMERCIO) que salen en esta fila. */
  tipos: string[];
  espacios: Espacio[];
};

const e = (
  id: string,
  genero: 'm' | 'f',
  es: [string, string, string],
  en: [string, string, string],
  claves: string[],
  foto = id,
): Espacio => ({
  id,
  foto,
  genero,
  es: { cat: es[0], que: es[1], muestra: es[2] },
  en: { cat: en[0], que: en[1], muestra: en[2] },
  claves,
});

export const SECCIONES_ESPACIOS: readonly SeccionEspacios[] = [
  {
    id: 'restaurantes',
    titulo: { es: 'Restaurantes cerca de ti', en: 'Restaurants near you' },
    gratis: true,
    tipos: ['restaurante'],
    espacios: [
      e(
        'pizza',
        'f',
        ['pizzería', 'una pizzería', 'Pizzería Buenaventura'],
        ['pizzeria', 'a pizzeria', 'Lakeside Pizza Co.'],
        ['pizz'],
      ),
      e(
        'hamburguesa',
        'f',
        ['hamburguesería', 'una hamburguesería', 'Burger Express'],
        ['burger joint', 'a burger joint', 'Main Street Burgers'],
        ['hamburgues', 'burger'],
      ),
      e(
        'gourmet',
        'f',
        ['hamburguesería gourmet', 'una hamburguesería gourmet', 'Brasa Gourmet Burger'],
        ['gourmet burger spot', 'a gourmet burger spot', 'Grand River Craft Burgers'],
        ['gourmet', 'organic', 'orgánic', 'organica', 'craft'],
      ),
      e(
        'broaster',
        'f',
        ['pollera broaster', 'una pollera broaster', 'Pollos Crujientes'],
        ['fried chicken place', 'a fried chicken place', 'Golden Crisp Chicken'],
        ['broaster', 'fried chicken', 'pollo frito'],
      ),
      e(
        'pollo',
        'f',
        ['pollera', 'una pollera', 'Pollos La Brasa'],
        ['rotisserie chicken place', 'a rotisserie chicken place', 'Rotisserie House'],
        ['brasa', 'rotisserie', 'pollo', 'chicken', 'poller'],
      ),
      e(
        'arepas',
        'f',
        ['arepera', 'una arepera', 'Arepera La Esquina'],
        ['arepa place', 'an arepa place', 'Arepa Corner Café'],
        ['arepa'],
      ),
      e(
        'empanadas',
        'f',
        ['empanadería', 'una empanadería', 'Empanadas Doña Rosa'],
        ['empanada shop', 'an empanada shop', 'Empanada Express'],
        ['empanad'],
      ),
      e(
        'criolla',
        'm',
        ['restaurante de comida criolla', 'un restaurante de comida criolla', 'Sabor Criollo'],
        ['home-style kitchen', 'a home-style kitchen', "Mom's Home Cooking"],
        ['crioll', 'pabell', 'home-style', 'comfort'],
        'pabellon',
      ),
      e(
        'menu',
        'm',
        ['restaurante de menú del día', 'un restaurante de menú del día', 'El Menú de Hoy'],
        ['lunch special spot', 'a lunch special spot', 'Daily Plate Diner'],
        ['menú del día', 'menu del dia', 'ejecutivo', 'lunch', 'diner'],
      ),
      e(
        'parrilla',
        'f',
        ['parrilla', 'una parrilla', 'Parrilla El Fogón'],
        ['steakhouse', 'a steakhouse', 'Oak Grill Steakhouse'],
        ['parrill', 'grill', 'steak', 'bbq', 'barbecue'],
      ),
      e(
        'cachapas',
        'f',
        ['cachapera', 'una cachapera', 'Cachapas El Budare'],
        ['cachapa place', 'a cachapa place', 'Sweet Corn Cachapas'],
        ['cachap'],
      ),
      e(
        'china',
        'm',
        ['restaurante de comida china', 'un restaurante de comida china', 'Dragón de Oro'],
        ['Chinese restaurant', 'a Chinese restaurant', 'Golden Dragon'],
        ['china', 'chino', 'chinese', 'wok'],
      ),
      e(
        'sushi',
        'm',
        ['restaurante de sushi', 'un restaurante de sushi', 'Sushi Kai'],
        ['sushi restaurant', 'a sushi restaurant', 'Sushi Kai'],
        ['sushi', 'japon', 'japan', 'ramen'],
      ),
      e(
        'pastas',
        'm',
        ['restaurante italiano', 'un restaurante italiano', 'La casa del espagueti'],
        ['Italian restaurant', 'an Italian restaurant', 'The Spaghetti House'],
        ['pasta', 'italian', 'italia', 'espagueti', 'spaghetti'],
      ),
      e(
        'mexicana',
        'm',
        ['restaurante mexicano', 'un restaurante mexicano', 'Taquería El Charro'],
        ['Mexican restaurant', 'a Mexican restaurant', 'El Charro Taqueria'],
        ['mexic', 'taco', 'taquer', 'burrito'],
      ),
      e(
        'shawarma',
        'f',
        ['shawarmería', 'una shawarmería', 'Shawarma Beirut'],
        ['shawarma place', 'a shawarma place', 'Beirut Shawarma'],
        ['shawarma', 'árabe', 'arabe', 'arab', 'kebab', 'gyro'],
      ),
      e(
        'peruana',
        'm',
        ['restaurante peruano', 'un restaurante peruano', 'Ceviche y Sazón'],
        ['Peruvian restaurant', 'a Peruvian restaurant', 'Lima Ceviche Bar'],
        ['peru', 'ceviche'],
      ),
      e(
        'perros',
        'm',
        ['puesto de perros calientes', 'un puesto de perros calientes', 'Perros El Gordo'],
        ['hot dog stand', 'a hot dog stand', 'Coney Corner'],
        ['perro', 'hot dog', 'hotdog', 'coney'],
      ),
      e(
        'sandwich',
        'f',
        ['sandwichería', 'una sandwichería', 'Sándwich Club'],
        ['sandwich shop', 'a sandwich shop', 'Deli on Main'],
        ['sándwich', 'sandwich', 'subs'],
      ),
      e(
        'alitas',
        'm',
        ['restaurante de alitas', 'un restaurante de alitas', 'Alitas & Co.'],
        ['wings place', 'a wings place', 'Buffalo Wing House'],
        ['alita', 'wing'],
      ),
      e(
        'saludable',
        'm',
        ['restaurante de comida saludable', 'un restaurante de comida saludable', 'Verde Bowl'],
        ['healthy food spot', 'a healthy food spot', 'Green Bowl'],
        ['saludable', 'healthy', 'bowl', 'ensalad', 'salad', 'fit'],
      ),
      e(
        'vegetariana',
        'm',
        ['restaurante vegetariano', 'un restaurante vegetariano', 'Raíz Vegetariana'],
        ['vegetarian restaurant', 'a vegetarian restaurant', 'Root Veggie Kitchen'],
        ['vegetar', 'vegan', 'vegano', 'veggie'],
      ),
      e(
        'jugos',
        'f',
        ['juguería', 'una juguería', 'Jugos Tropical'],
        ['juice bar', 'a juice bar', 'Fresh Press Juice Bar'],
        ['jugo', 'juice', 'batido', 'smoothie'],
      ),
      e(
        'desayunos',
        'm',
        ['restaurante de desayunos', 'un restaurante de desayunos', 'Buenos Días Desayunos'],
        ['breakfast spot', 'a breakfast spot', 'Sunrise Breakfast Diner'],
        ['desayun', 'breakfast', 'brunch'],
      ),
      e(
        'cafeteria',
        'f',
        ['cafetería', 'una cafetería', 'Café La Molienda'],
        ['coffee shop', 'a coffee shop', 'Main Street Coffee'],
        ['cafeter', 'café', 'cafe', 'coffee'],
      ),
      e(
        'panaderia',
        'f',
        ['panadería', 'una panadería', 'Panadería Trigo de Oro'],
        ['bakery', 'a bakery', 'Golden Wheat Bakery'],
        ['panader', 'bakery', 'pan '],
      ),
      e(
        'heladeria',
        'f',
        ['heladería', 'una heladería', 'Heladería Dulce Frío'],
        ['ice cream shop', 'an ice cream shop', 'Sweet Scoop Ice Cream'],
        ['helad', 'ice cream', 'gelato'],
        'postres',
      ),
      e(
        'tortas',
        'f',
        ['pastelería', 'una pastelería', 'Tortas Doña Carmen'],
        ['cake shop', 'a cake shop', 'Sugar Bloom Cakes'],
        ['torta', 'pastel', 'cake', 'postre', 'dessert', 'repost'],
      ),
      e(
        'mariscos',
        'f',
        ['marisquería', 'una marisquería', 'Mariscos El Puerto'],
        ['seafood restaurant', 'a seafood restaurant', 'Harbor Seafood'],
        ['marisc', 'seafood', 'pescad', 'fish'],
      ),
    ],
  },
  {
    id: 'supermercados',
    titulo: { es: 'Supermercados', en: 'Grocery' },
    gratis: true,
    tipos: ['mercado', 'conveniencia'],
    espacios: [
      e(
        'supermercado',
        'm',
        ['supermercado', 'un supermercado', 'Supermercado La Cesta'],
        ['grocery store', 'a grocery store', 'Fresh Basket Market'],
        ['supermercado', 'grocery', 'market'],
        'super',
      ),
      e(
        'abasto',
        'm',
        ['abasto', 'un abasto', 'Abasto Mi Barrio'],
        ['neighborhood market', 'a neighborhood market', 'Corner Market'],
        ['abasto'],
        'super2',
      ),
      e(
        'bodega',
        'f',
        ['bodega', 'una bodega', 'Bodega El Ahorro'],
        ['convenience store', 'a convenience store', 'Quick Stop Convenience'],
        ['bodega', 'convenien'],
        'super3',
      ),
      e(
        'fruteria',
        'f',
        ['frutería', 'una frutería', 'Frutería La Cosecha'],
        ['produce market', 'a produce market', 'Harvest Produce'],
        ['frute', 'fruta', 'verdura', 'produce'],
      ),
      e(
        'carniceria',
        'f',
        ['carnicería', 'una carnicería', 'Carnicería El Buen Corte'],
        ['butcher shop', 'a butcher shop', 'Prime Cut Butcher'],
        ['carnicer', 'butcher', 'carnes'],
      ),
      e(
        'charcuteria',
        'f',
        ['charcutería', 'una charcutería', 'Charcutería La Delicia'],
        ['deli', 'a deli', 'Old Town Deli'],
        ['charcuter', 'embutido'],
      ),
    ],
  },
  {
    id: 'bebidas',
    titulo: { es: 'Agua y bebidas', en: 'Water and drinks' },
    gratis: true,
    // C-AGUA-RECARGA: la recargadora (tipo «agua») ocupa el cuadrito del botellón.
    tipos: ['licores', 'agua'],
    espacios: [
      e(
        'botellon',
        'f',
        ['recarga de agua', 'una recarga de agua', 'Agua Pura Manantial'],
        ['water refill store', 'a water refill store', 'Crystal Spring Water'],
        ['agua', 'botell', 'water'],
      ),
      e(
        'licoreria',
        'f',
        ['licorería', 'una licorería', 'Licorería La Fría'],
        ['liquor store', 'a liquor store', 'Main Street Liquor'],
        ['licor', 'liquor', 'cerveza', 'beer', 'wine', 'vino'],
      ),
    ],
  },
  {
    id: 'farmacias',
    titulo: { es: 'Farmacias', en: 'Pharmacy and beauty' },
    gratis: true,
    tipos: ['farmacia', 'belleza'],
    espacios: [
      e(
        'farmacia',
        'f',
        ['farmacia', 'una farmacia', 'Farmacia Salud Total'],
        ['pharmacy', 'a pharmacy', 'Wellness Pharmacy'],
        ['farmac', 'pharma', 'drug'],
      ),
      e(
        'naturista',
        'f',
        ['tienda naturista', 'una tienda naturista', 'Naturista Vida Sana'],
        ['health food store', 'a health food store', 'Natural Life Health Store'],
        ['natur', 'herbal', 'vitamin'],
      ),
      e(
        'perfumeria',
        'f',
        ['perfumería', 'una perfumería', 'Perfumería Esencia'],
        ['beauty store', 'a beauty store', 'Essence Beauty'],
        ['perfum', 'beauty', 'belleza', 'cosmet'],
      ),
      e(
        'bebes',
        'f',
        ['tienda de bebés', 'una tienda de bebés', 'Bebé Feliz'],
        ['baby store', 'a baby store', 'Little Steps Baby Shop'],
        ['bebé', 'bebe', 'baby'],
        'farmacia3',
      ),
    ],
  },
  {
    id: 'ferreterias',
    titulo: { es: 'Ferreterías', en: 'Hardware and electronics' },
    gratis: true,
    tipos: ['ferreteria'],
    espacios: [
      e(
        'ferreteria',
        'f',
        ['ferretería', 'una ferretería', 'Ferretería El Tornillo'],
        ['hardware store', 'a hardware store', 'Hometown Hardware'],
        ['ferreter', 'hardware'],
      ),
      e(
        'pinturas',
        'f',
        ['tienda de pinturas', 'una tienda de pinturas', 'Pinturas Color Vivo'],
        ['paint store', 'a paint store', 'True Color Paints'],
        ['pintura', 'paint'],
        'ferreteria2',
      ),
      e(
        'repuestos',
        'f',
        ['tienda de repuestos', 'una tienda de repuestos', 'Repuestos El Motor'],
        ['auto parts store', 'an auto parts store', 'Motor City Auto Parts'],
        ['repuesto', 'auto parts', 'autoparte', 'moto'],
      ),
      e(
        'electro',
        'f',
        ['tienda de electrodomésticos', 'una tienda de electrodomésticos', 'Electro Hogar'],
        ['appliance store', 'an appliance store', 'Home Appliance Center'],
        ['electrodom', 'appliance'],
      ),
      e(
        'celulares',
        'f',
        ['tienda de celulares', 'una tienda de celulares', 'Punto Conecta'],
        ['phone store', 'a phone store', 'Connect Phone Accessories'],
        ['celular', 'phone', 'teléfono', 'telefono', 'accesorio'],
      ),
    ],
  },
  {
    id: 'tiendas',
    titulo: { es: 'Más tiendas', en: 'More stores' },
    gratis: true,
    tipos: ['mascotas', 'tienda', 'otro'],
    espacios: [
      e(
        'mascotas',
        'f',
        ['tienda de mascotas', 'una tienda de mascotas', 'Huellitas Pet Shop'],
        ['pet store', 'a pet store', 'Happy Paws Pet Shop'],
        ['mascota', 'pet', 'veterin'],
      ),
      e(
        'floristeria',
        'f',
        ['floristería', 'una floristería', 'Floristería Primavera'],
        ['flower shop', 'a flower shop', 'Spring Bloom Florist'],
        ['flor', 'florist', 'flower'],
      ),
      e(
        'globos',
        'f',
        [
          'tienda de regalos y globos',
          'una tienda de regalos y globos',
          'Globos y Detalles Fiesta',
        ],
        ['gift and balloon shop', 'a gift and balloon shop', 'Party Balloons & Gifts'],
        ['globo', 'regalo', 'balloon', 'gift', 'fiesta', 'party'],
      ),
      e(
        'papeleria',
        'f',
        ['papelería', 'una papelería', 'Papelería El Lápiz'],
        ['stationery store', 'a stationery store', 'Paper & Pen Supply'],
        ['papeler', 'librer', 'stationery', 'office'],
      ),
      e(
        'ropa',
        'f',
        ['tienda de ropa y zapatos', 'una tienda de ropa y zapatos', 'Moda Urbana'],
        ['clothing and shoe store', 'a clothing and shoe store', 'Urban Style Apparel'],
        ['ropa', 'zapat', 'moda', 'clothing', 'shoe', 'apparel', 'boutique'],
      ),
      e(
        'lavanderia',
        'f',
        ['lavandería', 'una lavandería', 'Lavandería Burbujas'],
        ['laundromat', 'a laundromat', 'Bubbles Laundromat'],
        ['lavander', 'laundr', 'tintorer', 'dry clean'],
      ),
    ],
  },
  {
    id: 'servicios',
    titulo: { es: 'Viajes, entradas y servicios', en: 'Travel, tickets and services' },
    gratis: false,
    tipos: [],
    espacios: [
      e(
        'viajes',
        'f',
        ['agencia de viajes', 'una agencia de viajes', 'Viajes Horizonte'],
        ['travel agency', 'a travel agency', 'Horizon Travel'],
        ['viaje', 'travel'],
      ),
      e(
        'autobus',
        'f',
        ['línea de autobuses', 'una línea de autobuses', 'Expresos del Sur'],
        ['bus line', 'a bus line', 'Great Lakes Bus Lines'],
        ['autob', 'bus'],
      ),
      e(
        'entradas',
        'f',
        ['boletería de eventos', 'una boletería de eventos', 'Boletos Ya Eventos'],
        ['event ticket office', 'an event ticket office', 'Ticket Hub Events'],
        ['entrada', 'boleto', 'ticket', 'concierto', 'concert'],
      ),
      e(
        'hotel',
        'm',
        ['hotel o posada', 'un hotel o posada', 'Posada Los Andes'],
        ['hotel', 'a hotel', 'Lakeview Inn'],
        ['hotel', 'posada', 'inn'],
      ),
      e(
        'clinica',
        'f',
        ['clínica', 'una clínica', 'Clínica Santa Fe'],
        ['clinic', 'a clinic', 'Family Care Clinic'],
        ['clínic', 'clinic', 'médic', 'medic'],
      ),
      e(
        'peluqueria',
        'f',
        ['peluquería o barbería', 'una peluquería o barbería', 'Barbería El Estilo'],
        ['barbershop or salon', 'a barbershop or salon', 'Classic Cuts Barbershop'],
        ['peluquer', 'barber', 'salon', 'salón'],
      ),
      e(
        'gimnasio',
        'm',
        ['gimnasio', 'un gimnasio', 'Gimnasio Fuerza Total'],
        ['gym', 'a gym', 'Iron Peak Fitness'],
        ['gimnas', 'gym', 'fitness'],
      ),
      e(
        'taller',
        'm',
        ['taller mecánico', 'un taller mecánico', 'Taller El Pistón'],
        ['auto repair shop', 'an auto repair shop', 'Precision Auto Repair'],
        ['taller', 'mecánic', 'repair'],
      ),
      e(
        'tecnicos',
        'm',
        ['servicio técnico del hogar', 'un servicio técnico del hogar', 'Técnicos Hogar Listo'],
        ['home repair service', 'a home repair service', 'Handy Home Services'],
        ['técnico', 'tecnico', 'handyman', 'plomer', 'electricista'],
      ),
    ],
  },
];

/** Todas las fotos que usa el catálogo (sin repetir): la app comprueba que cada una exista. */
export const FOTOS_ESPACIOS: readonly string[] = [
  ...new Set(SECCIONES_ESPACIOS.flatMap((s) => s.espacios.map((x) => x.foto))),
];

/** El espacio genérico del recuadro grande «Este espacio puede ser tuyo». */
export const ESPACIO_GRANDE: Espacio = e(
  'restaurante',
  'm',
  ['restaurante', 'un restaurante', ''],
  ['restaurant', 'a restaurant', ''],
  [],
  'menu',
);

/** Un comercio real que ya ocupa un espacio (restaurante o tienda de la ciudad). */
export type ComercioEnEspacio = {
  id: string;
  nombre: string;
  imagen: string | null;
  /** Tipo de comercio (TIPOS_COMERCIO). */
  tipo: string;
  /** Categoría que escribió el dueño («Pizzería», «Comida china»…), si la hay. */
  categoria?: string;
  /** Lo que se muestra debajo del nombre (nota y tiempo), ya armado por la app. */
  detalle?: string;
  /** Cuándo se registró (fecha de la base, UTC): los de los últimos 30 días van en «Nuevos negocios». */
  creadoEn?: string | null;
};

export type CuadritoInicio =
  | { tipo: 'real'; clave: string; comercio: ComercioEnEspacio }
  | { tipo: 'libre'; clave: string; espacio: Espacio };

export type FilaInicio = {
  seccion: SeccionEspacios;
  cuadritos: CuadritoInicio[];
  /** Cuántos comercios reales hay en la fila. */
  reales: number;
};

const sinAcentos = (t: string) => ` ${t}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** El espacio de la sección que ocupa un comercio real (por su categoría, y si no, por su nombre). */
export function espacioDeComercio(
  seccion: SeccionEspacios,
  c: Pick<ComercioEnEspacio, 'nombre' | 'categoria'>,
): Espacio | null {
  for (const fuente of [c.categoria ?? '', c.nombre]) {
    const t = sinAcentos(fuente);
    if (!t.trim()) continue;
    const hallado = seccion.espacios.find((x) =>
      x.claves.some((k) => t.includes(sinAcentos(k).slice(1))),
    );
    if (hallado) return hallado;
  }
  return null;
}

/** Cuántos días un comercio sigue siendo «nuevo». */
export const DIAS_NUEVO = 30;
/** Cuántos nuevos caben en la fila. */
const TOPE_NUEVOS = 15;

/** La fila de los recién llegados (no tiene espacios libres: sin comercios nuevos, no sale). */
export const SECCION_NUEVOS: SeccionEspacios = {
  id: 'nuevos',
  titulo: { es: 'Nuevos negocios', en: 'New businesses' },
  gratis: true,
  tipos: [],
  espacios: [],
};

const altaEnMs = (t: string | null | undefined) =>
  t ? Date.parse(t.includes('T') ? t : `${t.replace(' ', 'T')}Z`) : Number.NaN;

/** Los comercios reales dados de alta en los últimos 30 días, el más nuevo primero. */
export function nuevosNegocios(
  comercios: readonly ComercioEnEspacio[],
  ahoraMs: number,
): ComercioEnEspacio[] {
  const desde = ahoraMs - DIAS_NUEVO * 86_400_000;
  return comercios
    .map((c) => ({ c, alta: altaEnMs(c.creadoEn) }))
    .filter((x) => x.alta >= desde)
    .sort((a, b) => b.alta - a.alta)
    .slice(0, TOPE_NUEVOS)
    .map((x) => x.c);
}

/** La foto de relleno de un comercio real sin foto propia: la de su rubro. */
export function fotoDeComercio(
  c: Pick<ComercioEnEspacio, 'tipo' | 'nombre' | 'categoria'>,
): string {
  const seccion =
    SECCIONES_ESPACIOS.find((s) => s.tipos.includes(c.tipo)) ?? SECCIONES_ESPACIOS[0]!;
  return (espacioDeComercio(seccion, c) ?? seccion.espacios[0]!).foto;
}

/** Cuántos banners grandes hay repartidos entre las filas del inicio. */
export const BANNERS_GRANDES = 5;

export type BannerGrande =
  | { tipo: 'real'; clave: string; comercio: ComercioEnEspacio }
  | { tipo: 'libre'; clave: string; foto: string; espacio: Espacio };

const libre = (id: string): Espacio => SECCIONES_ESPACIOS[0]!.espacios.find((x) => x.id === id)!;

/** Los de relleno, con fotos grandes (assets/inicio/espacios/banner-*). El primero es el general. */
export const BANNERS_LIBRES: readonly BannerGrande[] = [
  { tipo: 'libre', clave: 'banner-restaurante', foto: 'banner-menu', espacio: ESPACIO_GRANDE },
  ...['hamburguesa', 'pollo', 'sushi', 'cafeteria'].map((id) => ({
    tipo: 'libre' as const,
    clave: `banner-${id}`,
    foto: `banner-${id}`,
    espacio: libre(id),
  })),
];

/**
 * NINGUNA FOTO SE REPITE (orden de Richard, 9 dic): la foto de cada cuadrito, en el orden en que se
 * ven. Los libres tienen cada uno la suya. Un comercio real sin foto usa la de su rubro solo si no
 * salió ya; si no, `null` (la app pinta su inicial). Así la pizza sale una sola vez.
 */
export function fotosDeCuadritos(filas: readonly FilaInicio[]): Map<string, string | null> {
  const usadas = new Set(
    filas.flatMap((f) => f.cuadritos.flatMap((c) => (c.tipo === 'libre' ? [c.espacio.foto] : []))),
  );
  const fotos = new Map<string, string | null>();
  for (const fila of filas)
    for (const c of fila.cuadritos) {
      if (c.tipo === 'libre') fotos.set(c.clave, c.espacio.foto);
      else if (!c.comercio.imagen) {
        const foto = fotoDeComercio(c.comercio);
        fotos.set(c.clave, usadas.has(foto) ? null : foto);
        usadas.add(foto);
      }
    }
  return fotos;
}

/** Los banners grandes: primero los comercios reales con foto; el resto, relleno que invita. */
export function bannersDelInicio(comercios: readonly ComercioEnEspacio[]): BannerGrande[] {
  const reales: BannerGrande[] = comercios
    .filter((c) => c.imagen)
    .slice(0, BANNERS_GRANDES)
    .map((c) => ({ tipo: 'real', clave: `banner-real-${c.id}`, comercio: c }));
  return [...reales, ...BANNERS_LIBRES].slice(0, BANNERS_GRANDES);
}

/** El texto de un banner de relleno. */
export function textosBannerLibre(espacio: Espacio, idioma: Idioma) {
  if (espacio.id === ESPACIO_GRANDE.id)
    return idioma === 'en'
      ? {
          titulo: 'This spot can be yours',
          texto: 'The first businesses in your city show up here. Free.',
        }
      : {
          titulo: 'Este espacio puede ser tuyo',
          texto: 'Los primeros negocios de tu ciudad salen aquí. Gratis.',
        };
  return idioma === 'en'
    ? { titulo: `Your ${espacio.en.cat} can be here`, texto: 'This spot can be yours. Free.' }
    : {
        titulo: `Tu ${espacio.es.cat} puede estar aquí`,
        texto: 'Este espacio puede ser tuyo. Gratis.',
      };
}

/**
 * Las filas del inicio: en cada sección, primero los comercios reales de la ciudad (bombillo verde),
 * y detrás los espacios libres (bombillo gris), sin el espacio que ya ocupa un real de su categoría.
 */
export function filasDelInicio(
  comercios: readonly ComercioEnEspacio[],
  ahoraMs: number = Date.now(),
): FilaInicio[] {
  // Lo nuevo sale primero en «Nuevos negocios» y además en su categoría.
  const nuevos = nuevosNegocios(comercios, ahoraMs);
  const filaNuevos: FilaInicio[] = nuevos.length
    ? [
        {
          seccion: SECCION_NUEVOS,
          cuadritos: nuevos.map((c) => ({ tipo: 'real', clave: `nuevo-${c.id}`, comercio: c })),
          reales: nuevos.length,
        },
      ]
    : [];
  const filas = SECCIONES_ESPACIOS.map((seccion) => {
    const reales = comercios.filter((c) => seccion.tipos.includes(c.tipo));
    const ocupados = new Set<string>();
    for (const c of reales) {
      const x = espacioDeComercio(seccion, c);
      if (x) ocupados.add(x.id);
    }
    const cuadritos: CuadritoInicio[] = [
      ...reales.map((c) => ({ tipo: 'real' as const, clave: `real-${c.id}`, comercio: c })),
      ...seccion.espacios
        .filter((x) => !ocupados.has(x.id))
        .map((x) => ({ tipo: 'libre' as const, clave: `libre-${x.id}`, espacio: x })),
    ];
    return { seccion, cuadritos, reales: reales.length };
  });
  return [...filaNuevos, ...filas];
}

/** El texto verde debajo del nombre de un cuadrito libre. */
export function etiquetaLibre(seccion: Pick<SeccionEspacios, 'gratis'>, idioma: Idioma): string {
  if (seccion.gratis) return idioma === 'en' ? 'Available · Free' : 'Disponible · Gratis';
  return idioma === 'en'
    ? `Available · $${PRECIO_ESPACIO_ANUAL_USD}/yr`
    : `Disponible · ${PRECIO_ESPACIO_ANUAL_USD} USD/año`;
}

export type TextosHojaEspacio = {
  chip: string;
  titulo: string;
  sub: string;
  pasos: [string, string, string];
  boton: string;
  ahoraNo: string;
};

/** La hoja que se abre al tocar un espacio libre, con el artículo y el género de su categoría. */
export function textosHojaEspacio(
  espacio: Espacio,
  seccion: Pick<SeccionEspacios, 'gratis'>,
  idioma: Idioma,
): TextosHojaEspacio {
  const chip = etiquetaLibre(seccion, idioma);
  if (idioma === 'en') {
    const { cat, que } = espacio.en;
    if (!seccion.gratis)
      return {
        chip,
        titulo: `This spot is available for ${que}`,
        sub: `Show up here for $${PRECIO_ESPACIO_ANUAL_USD} a year. One-year contract, and we give you one month free.`,
        pasos: [
          'People in your city open Divoox every day to order food, groceries and rides.',
          'Your business shows up here with its photo, its name and how to reach you.',
          `One-year contract: you pay $${PRECIO_ESPACIO_ANUAL_USD} and we give you one month free.`,
        ],
        boton: 'Email Divoox',
        ahoraNo: 'Not now',
      };
    return {
      chip,
      titulo: `This spot is available for ${que}, totally free`,
      sub: `Have ${que}? Add it here and take this spot on the home screen of customers in your area.`,
      pasos: [
        'People in your city open Divoox to order food, groceries and rides.',
        'The first businesses in each category show up here, on the home screen of every customer in your area.',
        'Add your menu or your products and get orders with delivery included.',
      ],
      boton: `Add my ${cat} for free`,
      ahoraNo: 'Not now',
    };
  }
  const { cat, que } = espacio.es;
  if (!seccion.gratis)
    return {
      chip,
      titulo: `Este espacio está disponible para ${que}`,
      sub: `Aparece aquí por ${PRECIO_ESPACIO_ANUAL_USD} dólares al año. Contrato de un año y te regalamos un mes.`,
      pasos: [
        'Las personas de tu ciudad abren Divoox todos los días para pedir comida, compras y viajes.',
        'Tu negocio sale aquí con su foto, su nombre y cómo contactarte.',
        `Contrato de un año: pagas ${PRECIO_ESPACIO_ANUAL_USD} dólares y te regalamos un mes.`,
      ],
      boton: 'Escribir a Divoox',
      ahoraNo: 'Ahora no',
    };
  return {
    chip,
    titulo: `Este espacio está disponible para ${que}, totalmente gratis`,
    sub: `¿Tienes ${que}? ${espacio.genero === 'm' ? 'Súbelo' : 'Súbela'} aquí y ocupa este lugar en el inicio de los clientes de tu zona.`,
    pasos: [
      'Las personas de tu ciudad abren Divoox para pedir comida, compras y viajes.',
      'Los primeros negocios de cada categoría salen aquí, en el inicio de todos los clientes de tu zona.',
      'Subes tu menú o tus productos y recibes pedidos con repartidor incluido.',
    ],
    boton: `Subir mi ${cat} gratis`,
    ahoraNo: 'Ahora no',
  };
}

/** El correo que abre el botón de un espacio pagado (asunto y cuerpo en su idioma). */
export function enlaceCorreoEspacio(espacio: Espacio, idioma: Idioma): string {
  const asunto =
    idioma === 'en'
      ? `Divoox home screen spot: ${espacio.en.cat}`
      : `Espacio en el inicio de Divoox: ${espacio.es.cat}`;
  const cuerpo =
    idioma === 'en'
      ? `Hi, I have ${espacio.en.que} and I want to show up on the Divoox home screen. My business name, city and phone:`
      : `Hola, tengo ${espacio.es.que} y quiero aparecer en el inicio de Divoox. El nombre de mi negocio, mi ciudad y mi teléfono:`;
  return `mailto:${CORREO_ESPACIOS_PAGADOS}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
}
