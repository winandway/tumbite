// C-TABULADOR-SECTORES (8 dic 2026, orden de Richard): el tabulador nuevo del equipo de Ciudad Guayana,
// 33 recorridos con salida desde Alta Vista (centro de Puerto Ordaz), tal como lo trajo el equipo
// (~/Documents/Entregas/Divoox/tabulador-guayana/tabulador-2026-12-08.txt). En centavos de dólar.
// Los puntos salieron de Google Places (Ciudad Guayana, Bolívar) el 5 y el 8 de diciembre:
// - 338 es la Urbanización Villa Caruachi UD 338 (al sur, junto a Core 8); el punto viejo caía en San Félix.
// - «Las casita core 8» es «Las casitas» de Google, al lado de Core 8.
// - «Puerto Ordaz centro (Cuchivero)»: Google solo trae la calle Cuchivero, a 1,2 km de Alta Vista, y el
//   precio del equipo (6,00 $ en moto) es de un viaje largo. Queda con el punto POR REVISAR: no se cobra
//   fijo hasta que el Gerente de Zona diga dónde es (mientras tanto, la tarifa calibrada).
// Venezuela, zonas VE-BOL-GUAYANA y VE-BOL-UPATA.

export const ZONA_GUAYANA_SECTORES = 'VE-BOL-GUAYANA';
export const ZONA_UPATA = 'VE-BOL-UPATA';

/** El núcleo de Alta Vista: de aquí salen los 33 recorridos (el mismo de `tabulador_salidas`). */
export const NUCLEO_ALTA_VISTA = {
  nombre: 'Alta Vista',
  lat: 8.29503,
  lng: -62.73533,
  radioKm: 2,
} as const;

export type SectorFijo = {
  nombre: string;
  zona: number;
  rango: string;
  moto: number;
  carro: number;
  lat: number;
  lng: number;
  /** Otros nombres con que la gente lo escribe (salen en el buscador de destino). */
  otros?: readonly string[];
  /** El punto todavía no es seguro: se guarda, pero no se cobra fijo. */
  revisar?: boolean;
  /** Radio del sector a mano (si no, se calcula con la distancia al sector vecino). */
  radioKm?: number;
  /** Ruta de toda la ciudad (desde cualquier punto de Guayana), como Upata. */
  desdeTodaLaCiudad?: boolean;
};

const R1 = 'hasta 4 km';
const R2 = '4 a 8 km';
const R3 = '8 a 14 km';
const SF = 'San Félix';

export const TABULADOR_GUAYANA_8DIC: readonly SectorFijo[] = [
  {
    nombre: 'Alta Vista',
    zona: 1,
    rango: R1,
    moto: 130,
    carro: 250,
    lat: 8.29503,
    lng: -62.73533,
    radioKm: 2,
  },
  { nombre: 'Castillito', zona: 1, rango: R1, moto: 200, carro: 350, lat: 8.31569, lng: -62.70755 },
  { nombre: 'Villa Asia', zona: 1, rango: R1, moto: 140, carro: 250, lat: 8.28333, lng: -62.72798 },
  { nombre: 'Los Olivos', zona: 1, rango: R1, moto: 150, carro: 280, lat: 8.28473, lng: -62.71328 },
  { nombre: 'Campo B', zona: 1, rango: R1, moto: 170, carro: 300, lat: 8.31016, lng: -62.7221 },
  {
    nombre: 'Villa Colombia',
    zona: 1,
    rango: R1,
    moto: 150,
    carro: 270,
    lat: 8.30703,
    lng: -62.71328,
  },
  {
    nombre: 'Villa Bahía',
    zona: 1,
    rango: R1,
    moto: 400,
    carro: 600,
    lat: 8.2409862,
    lng: -62.7926534,
    otros: ['Villa Bahia'],
  },
  {
    nombre: 'Unare I',
    zona: 2,
    rango: R2,
    moto: 180,
    carro: 300,
    lat: 8.27948,
    lng: -62.75074,
    otros: ['Unare 1', 'Unare uno'],
  },
  {
    nombre: 'Unare II',
    zona: 2,
    rango: R2,
    moto: 200,
    carro: 350,
    lat: 8.2771,
    lng: -62.75943,
    otros: ['Unare 2', 'Unare dos'],
  },
  {
    nombre: 'Puerto Ordaz centro (Cuchivero)',
    zona: 2,
    rango: R2,
    moto: 600,
    carro: 850,
    lat: 8.298246,
    lng: -62.724832,
    otros: ['Cuchivero', 'Centro de Puerto Ordaz'],
    revisar: true,
  },
  {
    nombre: 'Villa Alianza',
    zona: 2,
    rango: R2,
    moto: 140,
    carro: 250,
    lat: 8.30442,
    lng: -62.7199,
  },
  { nombre: 'Campo A', zona: 2, rango: R2, moto: 190, carro: 320, lat: 8.31806, lng: -62.7199 },
  { nombre: 'Cachamay', zona: 2, rango: R2, moto: 200, carro: 350, lat: 8.33287, lng: -62.74415 },
  { nombre: 'Chilemex', zona: 2, rango: R2, moto: 150, carro: 250, lat: 8.30475, lng: -62.72431 },
  {
    nombre: 'Las Américas',
    zona: 2,
    rango: R2,
    moto: 150,
    carro: 300,
    lat: 8.3096641,
    lng: -62.7177864,
    otros: ['Las Americas'],
  },
  {
    nombre: 'Mini fincas',
    zona: 2,
    rango: R2,
    moto: 250,
    carro: 400,
    lat: 8.2549474,
    lng: -62.7294491,
    otros: ['Minifincas'],
  },
  {
    nombre: 'Villa Aponguao',
    zona: 2,
    rango: R2,
    moto: 150,
    carro: 300,
    lat: 8.26664,
    lng: -62.72672,
    otros: ['Villa Aponwao'],
  },
  {
    nombre: 'Core 8',
    zona: 3,
    rango: R3,
    moto: 500,
    carro: 750,
    lat: 8.22756,
    lng: -62.82941,
    otros: ['Core ocho', 'Core-8'],
  },
  { nombre: 'Guaiparo', zona: 3, rango: R3, moto: 300, carro: 460, lat: 8.33979, lng: -62.68683 },
  {
    nombre: 'Vista al Sol',
    zona: 3,
    rango: R3,
    moto: 450,
    carro: 700,
    lat: 8.35121,
    lng: -62.62366,
  },
  { nombre: 'Matanzas', zona: 3, rango: R3, moto: 650, carro: 900, lat: 8.31667, lng: -62.8 },
  {
    nombre: '338',
    zona: 3,
    rango: R3,
    moto: 500,
    carro: 750,
    lat: 8.2104,
    lng: -62.84163,
    otros: ['UD 338', 'Villa Caruachi'],
  },
  {
    nombre: 'Villa Betania',
    zona: 3,
    rango: R3,
    moto: 370,
    carro: 550,
    lat: 8.2465593,
    lng: -62.8076721,
  },
  {
    nombre: 'Las casitas Core 8',
    zona: 3,
    rango: R3,
    moto: 400,
    carro: 600,
    lat: 8.23751,
    lng: -62.8158,
    otros: ['Las casita core 8', 'Las casitas'],
  },
  {
    nombre: 'Sierra parima',
    zona: 3,
    rango: R3,
    moto: 350,
    carro: 530,
    lat: 8.2508686,
    lng: -62.8007391,
    otros: ['Sierra Parima'],
  },
  {
    nombre: 'San Félix centro',
    zona: 4,
    rango: SF,
    moto: 400,
    carro: 580,
    lat: 8.3702773,
    lng: -62.6633264,
    otros: ['San Felix centro', 'San Félix'],
  },
  { nombre: 'El Roble', zona: 4, rango: SF, moto: 500, carro: 900, lat: 8.35188, lng: -62.67435 },
  {
    nombre: 'Dalla Costa',
    zona: 4,
    rango: SF,
    moto: 300,
    carro: 550,
    lat: 8.33977,
    lng: -62.69492,
    otros: ['Dalla Costa San Félix'],
  },
  {
    nombre: 'UD-145',
    zona: 4,
    rango: SF,
    moto: 450,
    carro: 650,
    lat: 8.3299116,
    lng: -62.6706723,
    otros: ['UD 145'],
  },
  {
    nombre: 'Moscú',
    zona: 4,
    rango: SF,
    moto: 570,
    carro: 830,
    lat: 8.34696,
    lng: -62.60824,
    otros: ['Moscu'],
  },
  {
    nombre: 'Las Malvinas',
    zona: 4,
    rango: SF,
    moto: 400,
    carro: 600,
    lat: 8.33513,
    lng: -62.65758,
  },
  { nombre: 'Chirica', zona: 4, rango: SF, moto: 400, carro: 600, lat: 8.29896, lng: -62.62073 },
  {
    nombre: 'Upata',
    zona: 5,
    rango: 'Upata',
    moto: 2000,
    carro: 2500,
    lat: 8.0093062,
    lng: -62.4015536,
    radioKm: 8,
    desdeTodaLaCiudad: true,
  },
];

/**
 * El mismo recorrido visto desde Upata (zona VE-BOL-UPATA): de cualquier punto de Upata a cualquier
 * punto de Puerto Ordaz y San Félix, el precio del tabulador (el viaje entre las dos ciudades).
 */
export const UPATA_A_GUAYANA = {
  nombre: 'Puerto Ordaz y San Félix',
  zona: 5,
  rango: 'Upata',
  moto: 2000,
  carro: 2500,
  lat: 8.296,
  lng: -62.711,
  radioKm: 30,
  otros: ['Puerto Ordaz', 'Ciudad Guayana'],
} as const;
