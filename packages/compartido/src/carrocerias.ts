/**
 * C-CAMIONETA (6 dic 2026, orden de Richard por Gerencia) — todos los países.
 * La carrocería de un vehículo de cuatro ruedas (`vehiculos.tipo = 'carro'`). Antes solo existía
 * «carro» y los conductores con camioneta quedaban registrados como «auto». La carrocería vive aparte
 * del tipo (el CHECK de `vehiculos.tipo` no se toca en producción) en la columna `vehiculos.carroceria`.
 *
 * - auto, camioneta (camioneta de pasajeros / SUV / rústico) y van llevan pasajeros en Carro.
 * - Con 6 plazas o más reciben los viajes grandes (XL, «Camioneta» para el pasajero; C-CARRO-XL).
 * - pickup_doble (pick-up doble cabina: 4 puertas, 4 asientos o más contando al conductor) lleva
 *   pasajeros según sus plazas, además de carga (decisión de Gerencia con Richard, 6 dic 2026).
 * - pickup (cabina sencilla) y los camiones son de carga: se registran con sus papeles, pero no
 *   reciben viajes de pasajeros y su servicio todavía no se abre a pedir.
 *
 * NOMBRE FIJO (otra sesión lo importa para el filtro de Verificaciones): `CARROCERIAS`,
 * `type Carroceria` y `etiquetaCarroceria`. Sin importaciones: el guion de reclasificación lo lee
 * directo con Node.
 */

export const CARROCERIAS = [
  'auto',
  'camioneta',
  'van',
  'pickup',
  'pickup_doble',
  'camion_350',
  'camion_cerrado',
  // C-CARGA-REFRIGERADA (13 dic 2026): camión con equipo de frío (cava fría).
  'camion_refrigerado',
  'camion_mudanza',
  // C-AMBULANCIA (17 dic 2026): ambulancia privada. Ni pasajeros ni carga: solo directorio de la zona.
  'ambulancia',
] as const;
export type Carroceria = (typeof CARROCERIAS)[number];

export const CARROCERIAS_PASAJEROS: readonly Carroceria[] = [
  'auto',
  'camioneta',
  'van',
  'pickup_doble',
];
export const CARROCERIAS_CARGA: readonly Carroceria[] = [
  'pickup',
  'camion_350',
  'camion_cerrado',
  'camion_refrigerado',
  'camion_mudanza',
];

/**
 * Plazas para pasajeros (sin el conductor) que pide cada carrocería para registrarse. La pick-up doble
 * cabina tiene 4 asientos o más contando al conductor: 3 plazas o más.
 */
export function plazasMinimasPasajeros(c: Carroceria): number {
  return c === 'pickup_doble' ? 3 : 1;
}

/** Plazas mínimas para el viaje grande (igual que PLAZAS_XL de viajes.ts). */
const PLAZAS_GRANDE = 6;

const ETIQUETAS: Record<Carroceria, { es: string; en: string }> = {
  auto: { es: 'Auto', en: 'Car' },
  camioneta: { es: 'Camioneta de pasajeros', en: 'SUV' },
  van: { es: 'Van', en: 'Van' },
  pickup: { es: 'Pick-up cabina sencilla', en: 'Single-cab pickup' },
  pickup_doble: { es: 'Pick-up doble cabina', en: 'Crew-cab pickup' },
  camion_350: { es: 'Camión 350 (estacas)', en: 'Stake-bed truck (350)' },
  camion_cerrado: { es: 'Camión cerrado', en: 'Box truck' },
  camion_refrigerado: { es: 'Camión refrigerado', en: 'Refrigerated truck' },
  camion_mudanza: { es: 'Camión de mudanza', en: 'Moving truck' },
  ambulancia: { es: 'Ambulancia', en: 'Ambulance' },
};

/** Una línea de ayuda debajo de cada opción al registrar el vehículo. */
const AYUDAS: Record<Carroceria, { es: string; en: string }> = {
  auto: { es: 'Sedán o hatchback, hasta 5 plazas', en: 'Sedan or hatchback, up to 5 seats' },
  camioneta: {
    es: 'SUV o rústico de 5 a 8 plazas',
    en: 'SUV or minivan with 5 to 8 seats',
  },
  van: { es: 'Van de pasajeros', en: 'Passenger van' },
  pickup: { es: '2 puertas, solo carga en el platón', en: '2 doors, cargo in the bed only' },
  pickup_doble: { es: '4 puertas: pasajeros y carga', en: '4 doors: riders and cargo' },
  camion_350: { es: 'Carga con estacas', en: 'Cargo with stake sides' },
  camion_cerrado: { es: 'Carga en caja cerrada', en: 'Cargo in a closed box' },
  camion_refrigerado: { es: 'Cava con equipo de frío', en: 'Box with a cooling unit' },
  camion_mudanza: { es: 'Mudanzas completas', en: 'Full moves' },
  ambulancia: {
    es: 'Traslado de pacientes: el cliente te llama',
    en: 'Patient transport: customers call you',
  },
};

export const esCarroceria = (x: unknown): x is Carroceria =>
  typeof x === 'string' && (CARROCERIAS as readonly string[]).includes(x);

/** El nombre visible. Un valor desconocido (o sin carrocería, de antes) se nombra como auto. */
export function etiquetaCarroceria(c: string | null | undefined, idioma: 'es' | 'en'): string {
  const e = ETIQUETAS[esCarroceria(c) ? c : 'auto'];
  return idioma === 'en' ? e.en : e.es;
}

export function ayudaCarroceria(c: Carroceria, idioma: 'es' | 'en'): string {
  const a = AYUDAS[c]; // eslint-disable-line security/detect-object-injection -- clave de la lista cerrada
  return idioma === 'en' ? a.en : a.es;
}

/** ¿Recibe viajes de pasajeros? Sin carrocería (vehículos de antes) cuenta como auto. */
export function carroceriaRecibePasajeros(c: string | null | undefined): boolean {
  return CARROCERIAS_PASAJEROS.includes(esCarroceria(c) ? c : 'auto');
}

/** ¿Recibe el viaje grande (XL)? Pasajeros y 6 plazas o más. */
export function carroceriaRecibeXl(c: string | null | undefined, plazas: number | null): boolean {
  return carroceriaRecibePasajeros(c) && (plazas ?? 0) >= PLAZAS_GRANDE;
}

/**
 * Las plazas para pasajeros (sin contar al conductor) con que nace el formulario al elegir la
 * carrocería; la persona las cambia. La camioneta de tres filas típica (7 asientos) son 6 plazas.
 */
export function plazasPorDefecto(c: Carroceria): number {
  if (c === 'camioneta') return 6;
  if (c === 'van') return 8;
  if (c === 'auto' || c === 'pickup_doble') return 4;
  return 2;
}

/**
 * Modelos conocidos (palabras completas del modelo, sin acentos ni guiones). Sirve para reclasificar
 * los vehículos que se registraron como «auto» antes de que existiera la opción, y para sugerir la
 * carrocería al escribir el modelo. Lo que no está aquí no se toca.
 */
const MODELOS: readonly [Carroceria, readonly string[]][] = [
  [
    'camioneta',
    [
      'explorer',
      'expedition',
      'escape',
      'edge',
      'bronco',
      '4runner',
      'fortuner',
      'land cruiser',
      'machito',
      'prado',
      'sequoia',
      'highlander',
      'rav4',
      'grand cherokee',
      'cherokee',
      'wrangler',
      'compass',
      'liberty',
      'tahoe',
      'suburban',
      'trailblazer',
      'blazer',
      'captiva',
      'equinox',
      'traverse',
      'grand vitara',
      'vitara',
      'montero',
      'outlander',
      'nativa',
      'pajero',
      'terios',
      'bego',
      'sportage',
      'sorento',
      'tucson',
      'santa fe',
      'cr v',
      'pilot',
      'x trail',
      'pathfinder',
      'murano',
      'patrol',
      'durango',
      'escalade',
      'yukon',
      'touareg',
      'tiguan',
      'ecosport',
      'territory',
      'kuga',
      'koleos',
      'duster',
    ],
  ],
  [
    'pickup',
    [
      'hilux',
      'tacoma',
      'tundra',
      'ranger',
      'f 150',
      'f150',
      'f 250',
      'f250',
      'super duty',
      'silverado',
      'cheyenne',
      'colorado',
      'luv',
      'dmax',
      'd max',
      'frontier',
      'navara',
      'l200',
      'amarok',
      'ram',
      'dakota',
    ],
  ],
  [
    'van',
    [
      'van',
      'hiace',
      'caravan',
      'grand caravan',
      'sienna',
      'odyssey',
      'express',
      'sprinter',
      'transit',
      'h1',
      'h 1',
      'urvan',
      'quantum',
    ],
  ],
  ['camion_350', ['f 350', 'f350']],
];

const plano = (s: string) =>
  ` ${s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;

/** La carrocería que sugiere el modelo (y la marca), o null si no es un modelo conocido. */
export function carroceriaSugerida(marca: string, modelo: string): Carroceria | null {
  const texto = plano(`${marca} ${modelo}`);
  if (texto.trim() === '') return null;
  for (const [carroceria, modelos] of MODELOS)
    for (const m of modelos) if (texto.includes(` ${m} `)) return carroceria;
  return null;
}

/**
 * Modelos de tres filas, con sus PLAZAS PARA PASAJEROS (sin contar al conductor, como guarda
 * `vehiculos.plazas` desde C-CARRO-XL: un Corolla es 4). Una Explorer de 7 asientos son 6 plazas.
 * Solo con estos el guion de reclasificación sube las plazas: una Sportage o una RAV4 son camionetas
 * de 4 plazas y NO reciben la Camioneta (XL). El tope de la base es 8.
 */
const TRES_FILAS: readonly [string, number][] = [
  ['explorer', 6],
  ['expedition', 7],
  ['fortuner', 6],
  ['land cruiser', 6],
  ['prado', 6],
  ['sequoia', 7],
  ['highlander', 6],
  ['tahoe', 6],
  ['suburban', 7],
  ['traverse', 7],
  ['montero', 6],
  ['pajero', 6],
  ['durango', 6],
  ['escalade', 6],
  ['yukon', 6],
  ['pilot', 7],
  ['pathfinder', 6],
  ['patrol', 6],
  ['captiva', 6],
  ['sorento', 6],
  ['hiace', 8],
  ['caravan', 6],
  ['sienna', 7],
  ['odyssey', 7],
  ['express', 8],
  ['sprinter', 8],
  ['urvan', 8],
  ['h1', 8],
];

/** Las plazas para pasajeros de fábrica de un modelo de tres filas, o null si no es uno conocido. */
export function plazasDelModelo(marca: string, modelo: string): number | null {
  const texto = plano(`${marca} ${modelo}`);
  for (const [m, n] of TRES_FILAS) if (texto.includes(` ${m} `)) return n;
  return null;
}

/**
 * C-CARGA-REFRIGERADA (13 dic 2026) — todos los países. Los papeles propios de una carrocería, encima
 * de los del carro: el camión refrigerado sube la foto de su equipo de frío (la unidad de afuera, con
 * su marca) y el permiso sanitario del vehículo (obligatorio para transportar alimentos; se renueva
 * cada año). Sin los dos subidos no se aprueba, ni a mano ni solo (C-VEHICULO-APRUEBA-SOLO).
 */
export const PAPELES_DE_CARROCERIA: Readonly<Partial<Record<Carroceria, readonly string[]>>> = {
  camion_refrigerado: ['foto_equipo_frio', 'permiso_sanitario'],
  // C-AMBULANCIA: el permiso sanitario de la ambulancia (el seguro es un papel común del vehículo).
  ambulancia: ['permiso_sanitario'],
};

export function papelesDeCarroceria(carroceria: string | null | undefined): readonly string[] {
  return new Map(Object.entries(PAPELES_DE_CARROCERIA)).get(String(carroceria ?? '')) ?? [];
}

export const NOMBRES_PAPEL_CARROCERIA: Readonly<Record<string, { es: string; en: string }>> = {
  foto_equipo_frio: { es: 'Foto del equipo de frío', en: 'Photo of the cooling unit' },
  permiso_sanitario: {
    es: 'Permiso sanitario del vehículo',
    en: 'Vehicle health permit for food transport',
  },
};

/** El nombre de un papel propio de una carrocería, o null si no es uno de ellos. */
export function nombrePapelCarroceria(tipo: string, idioma: 'es' | 'en'): string | null {
  const n = new Map(Object.entries(NOMBRES_PAPEL_CARROCERIA)).get(tipo);
  return n ? (idioma === 'en' ? n.en : n.es) : null;
}

/** Los papeles propios que le faltan (subidos = pendientes o aprobados). */
export function faltaPapelesDeCarroceria(
  carroceria: string | null | undefined,
  documentos: readonly { tipo: string; estado: string }[],
): string[] {
  const subidos = new Set(
    documentos
      .filter((d) => d.estado === 'pendiente' || d.estado === 'aprobado')
      .map((d) => d.tipo),
  );
  return papelesDeCarroceria(carroceria).filter((p) => !subidos.has(p));
}
