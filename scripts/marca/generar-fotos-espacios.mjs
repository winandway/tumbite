#!/usr/bin/env node
/**
 * C-INICIO-ESPACIOS-GRATIS (9 dic 2026): fotos de los espacios libres del inicio del cliente.
 * Fotografía comercial realista, sin texto ni gente, con el mismo estilo de las fotos de la propuesta
 * aprobada por Richard. SOLO el modelo barato aprobado: Seedream 4 en fal.ai (unos 3 centavos por
 * foto, por debajo del tope de 5). Guarda el original en ~/Divoox-privado/inicio-espacios-fotos y la
 * versión chica (WebP 360x240) en apps/cliente/assets/inicio/espacios.
 *
 *   node scripts/marca/generar-fotos-espacios.mjs            # las que falten
 *   node scripts/marca/generar-fotos-espacios.mjs pizza sushi # solo esas (rehace)
 */
/* eslint-disable security/detect-non-literal-fs-filename -- guion local sobre carpetas fijas del repo y de Divoox-privado */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const RAIZ = new URL('../..', import.meta.url).pathname;
const ORIGINALES = join(homedir(), 'Divoox-privado', 'inicio-espacios-fotos');
const SALIDA = join(RAIZ, 'apps/cliente/assets/inicio/espacios');
const MODELO = 'fal-ai/bytedance/seedream/v4/text-to-image';
const ESTILO =
  'realistic commercial food and retail photography, natural daylight, shallow depth of field, appetizing, high detail, wide shot, no text, no letters, no signs, no logos, no people, no hands';

const FOTOS = {
  // Banners grandes (9 dic): cada uno con SU foto, ninguna repite la de un cuadrito.
  'banner-menu':
    'a family lunch table seen from above with several homemade dishes, rice, soup, salad and fresh bread, simple tablecloth',
  'banner-hamburguesa':
    'three small sliders with melted cheese on a dark slate next to a small bucket of fries, street food market',
  'banner-pollo':
    'a whole golden roasted chicken on a ceramic platter with roasted potatoes and herbs, rustic kitchen',
  'banner-sushi':
    'a bamboo boat with assorted maki rolls and sashimi seen from above on a black table with chopsticks',
  'banner-cafeteria':
    'a bakery cafe table by the window with two cups of coffee, pastries and orange juice, morning light',
  gourmet:
    'a gourmet organic burger with brioche bun, aged cheddar and fresh greens on a wooden board',
  broaster: 'crispy golden fried chicken pieces in a paper basket with fries',
  empanadas: 'golden crispy fried corn empanadas on a plate with a small bowl of green sauce',
  menu: 'a homestyle lunch plate with rice, stewed beef, salad and fried plantain on a restaurant table',
  parrilla: 'grilled steaks and sausages on a hot barbecue grill with flames',
  cachapas: 'a Venezuelan cachapa sweet corn pancake folded with melted white cheese on a plate',
  pastas: 'a plate of spaghetti with tomato sauce, basil and parmesan on a rustic table',
  mexicana: 'three street tacos with cilantro, onion and lime on a colorful plate',
  shawarma: 'a shawarma wrap cut in half with grilled meat, vegetables and garlic sauce',
  peruana: 'a bowl of Peruvian ceviche with red onion, sweet potato and corn',
  perros: 'two loaded hot dogs with toppings and potato sticks on a tray',
  sandwich: 'a tall deli club sandwich cut in half with layers of ham, cheese and lettuce',
  alitas: 'a platter of glazed buffalo chicken wings with celery and ranch dip',
  vegetariana: 'a colorful vegetarian bowl with chickpeas, roasted vegetables, avocado and quinoa',
  jugos: 'fresh fruit juices and smoothies in glasses with tropical fruits around them',
  desayunos: 'a breakfast plate with fried eggs, arepa, toast, fruit and a cup of coffee',
  cafeteria: 'a cappuccino with latte art next to a croissant on a cafe counter',
  tortas: 'a decorated layered birthday cake with strawberries in a pastry shop display',
  mariscos: 'a seafood platter with shrimp, mussels, fish fillet and lemon',
  fruteria: 'a fruit and vegetable stand full of fresh produce in crates',
  carniceria: 'a butcher shop display case with fresh cuts of meat',
  charcuteria: 'a deli counter with sliced ham, salami and cheeses',
  botellon: 'large blue five gallon water jugs stacked in a water refill store',
  naturista: 'natural health store shelves with herbal supplements, teas and glass jars',
  perfumeria: 'perfume bottles and cosmetics arranged on a glass display shelf',
  repuestos: 'motorcycle and car spare parts neatly arranged on shelves in an auto parts store',
  electro: 'modern home appliances, a refrigerator, washing machine and microwave in a store',
  celulares: 'smartphones, cases and chargers displayed on a phone accessories store counter',
  floristeria: 'a flower shop with colorful bouquets of roses and sunflowers in buckets',
  globos: 'colorful party balloons and wrapped gift boxes in a gift shop',
  papeleria: 'school and office supplies, notebooks, pencils and markers on store shelves',
  ropa: 'a clothing store with clothes on racks and sneakers on a shelf',
  lavanderia: 'a clean laundromat with rows of front loading washing machines',
  viajes: 'a passenger airplane wing seen through an airport window at sunrise',
  autobus: 'a modern intercity passenger bus parked at a bus terminal',
  entradas: 'a concert stage with colorful lights and a crowd silhouette from behind, no faces',
  hotel: 'a cozy hotel room with a made bed, warm lamps and a window with mountain view',
  clinica: 'a modern clean medical clinic consultation room with an examination bed',
  peluqueria: 'a barbershop interior with classic barber chairs and mirrors',
  gimnasio: 'a modern gym with dumbbells, weight racks and treadmills',
  taller: 'a car on a lift in a clean auto repair shop with tools on the wall',
  tecnicos: 'a technician toolbox with tools next to an open air conditioner unit, no people',
};

/**
 * La única pizza del inicio (orden de Richard, 9 dic): manos de una señora echando harina sobre la
 * masa en su cocina. Lleva su propio estilo porque, a diferencia de las demás, sí muestra manos.
 */
const SIN_ESTILO = {
  pizza:
    'candid amateur photograph, close-up of the hands of an older woman sprinkling flour over a hand-stretched raw pizza dough on a worn wooden table, a small bowl of tomato sauce and a few basil leaves nearby, cozy home kitchen softly blurred behind, warm natural window light, real skin texture, slight imperfections, shot on a phone, no face, no text, no logos',
};

const LLAVE = readFileSync(join(homedir(), '.config/tumbite/fal-key'), 'utf8').trim();

async function fal(cuerpo) {
  const r = await fetch(`https://fal.run/${MODELO}`, {
    method: 'POST',
    headers: { Authorization: `Key ${LLAVE}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  if (!r.ok) throw new Error(`${MODELO}: ${r.status} ${await r.text()}`);
  return r.json();
}

/** La versión chica para la app y la web: WebP 360x240, calidad 72. */
export function achicar(origen, id) {
  mkdirSync(SALIDA, { recursive: true });
  const [ancho, alto, q] = id.startsWith('banner-') ? ['900', '500', '64'] : ['360', '240', '72'];
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    q,
    '-resize',
    ancho,
    alto,
    origen,
    '-o',
    join(SALIDA, `${id}.webp`),
  ]);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(ORIGINALES, { recursive: true });
  const pedidos = process.argv.slice(2);
  const ids = pedidos.length
    ? pedidos
    : Object.keys(FOTOS).filter((id) => !existsSync(join(ORIGINALES, `${id}.png`)));
  for (const id of ids) {
    const propio = new Map(Object.entries(SIN_ESTILO)).get(id);
    const objeto = propio ?? new Map(Object.entries(FOTOS)).get(id);
    if (!objeto) throw new Error(`foto desconocida: ${id}`);
    const img = await fal({
      prompt: propio ?? `${objeto}. ${ESTILO}`,
      image_size: id.startsWith('banner-')
        ? { width: 1152, height: 640 }
        : { width: 1152, height: 768 },
      num_images: 1,
      enable_safety_checker: true,
    });
    const url = img.images?.[0]?.url;
    if (!url) throw new Error(`${id}: sin imagen`);
    const png = join(ORIGINALES, `${id}.png`);
    writeFileSync(png, Buffer.from(await (await fetch(url)).arrayBuffer()));
    achicar(png, id);
    console.log('listo', id);
  }
}
