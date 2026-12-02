// GENERADO por scripts/tabulador/geocodificar-tabulador-guayana.mjs — no se edita a mano.
// C-TABULADOR-SERVIDOR (2 dic 2026, Richard), Venezuela: los sectores de Ciudad Guayana que propuso Divoox
// el 27 nov (página de referencia), en centavos de dólar. El punto salió de Google Places solo si el
// nombre coincide y cae en la ciudad; sin punto (lat null) el servidor lo deja en «revisar».

export const SALIDA_GUAYANA = {
  nombre: 'Alta Vista',
  lat: 8.29503,
  lng: -62.73533,
  radioKm: 2,
} as const;

export type SectorGuayana = {
  lugar: string;
  grupo: string;
  moto: number | null;
  carro: number | null;
  lat: number | null;
  lng: number | null;
};

export const SECTORES_GUAYANA: readonly SectorGuayana[] = [
  {
    lugar: 'Alta Vista',
    grupo: 'Zona 1 · hasta 4 km',
    moto: 200,
    carro: 400,
    lat: 8.29503,
    lng: -62.73533,
  },
  {
    lugar: 'Castillito',
    grupo: 'Zona 1 · hasta 4 km',
    moto: 200,
    carro: 400,
    lat: 8.31569,
    lng: -62.70755,
  },
  {
    lugar: 'Villa Asia',
    grupo: 'Zona 1 · hasta 4 km',
    moto: 200,
    carro: 400,
    lat: 8.28333,
    lng: -62.72798,
  },
  {
    lugar: 'Los Olivos',
    grupo: 'Zona 1 · hasta 4 km',
    moto: 200,
    carro: 400,
    lat: 8.28473,
    lng: -62.71328,
  },
  {
    lugar: 'Campo B',
    grupo: 'Zona 1 · hasta 4 km',
    moto: 200,
    carro: 400,
    lat: 8.31016,
    lng: -62.7221,
  },
  {
    lugar: 'Villa Colombia',
    grupo: 'Zona 1 · hasta 4 km',
    moto: 200,
    carro: 400,
    lat: 8.30703,
    lng: -62.71328,
  },
  {
    lugar: 'Unare I',
    grupo: 'Zona 2 · 4 a 8 km',
    moto: 300,
    carro: 500,
    lat: 8.27948,
    lng: -62.75074,
  },
  {
    lugar: 'Unare II',
    grupo: 'Zona 2 · 4 a 8 km',
    moto: 300,
    carro: 500,
    lat: 8.2771,
    lng: -62.75943,
  },
  {
    lugar: 'Puerto Ordaz centro (Cuchivero)',
    grupo: 'Zona 2 · 4 a 8 km',
    moto: 300,
    carro: 500,
    lat: null,
    lng: null,
  },
  {
    lugar: 'Villa Alianza',
    grupo: 'Zona 2 · 4 a 8 km',
    moto: 300,
    carro: 500,
    lat: 8.30442,
    lng: -62.7199,
  },
  {
    lugar: 'Campo A',
    grupo: 'Zona 2 · 4 a 8 km',
    moto: 300,
    carro: 500,
    lat: 8.31806,
    lng: -62.7199,
  },
  {
    lugar: 'Cachamay',
    grupo: 'Zona 2 · 4 a 8 km',
    moto: 300,
    carro: 500,
    lat: 8.33287,
    lng: -62.74415,
  },
  {
    lugar: 'Chilemex',
    grupo: 'Zona 2 · 4 a 8 km',
    moto: 300,
    carro: 500,
    lat: 8.30475,
    lng: -62.72431,
  },
  {
    lugar: 'Las Américas',
    grupo: 'Zona 2 · 4 a 8 km',
    moto: 300,
    carro: 500,
    lat: 8.36871,
    lng: -62.66165,
  },
  {
    lugar: 'Core 8',
    grupo: 'Zona 3 · 8 a 14 km',
    moto: 400,
    carro: 700,
    lat: 8.22756,
    lng: -62.82941,
  },
  {
    lugar: 'Guaiparo',
    grupo: 'Zona 3 · 8 a 14 km',
    moto: 400,
    carro: 700,
    lat: 8.33979,
    lng: -62.68683,
  },
  {
    lugar: 'Vista al Sol',
    grupo: 'Zona 3 · 8 a 14 km',
    moto: 400,
    carro: 700,
    lat: 8.35121,
    lng: -62.62366,
  },
  {
    lugar: 'Matanzas',
    grupo: 'Zona 3 · 8 a 14 km',
    moto: 400,
    carro: 700,
    lat: 8.31667,
    lng: -62.8,
  },
  {
    lugar: 'San Félix centro',
    grupo: 'Zona 4 · San Félix',
    moto: 500,
    carro: 900,
    lat: null,
    lng: null,
  },
  {
    lugar: 'El Roble',
    grupo: 'Zona 4 · San Félix',
    moto: 500,
    carro: 900,
    lat: 8.35188,
    lng: -62.67435,
  },
  {
    lugar: 'Dalla Costa',
    grupo: 'Zona 4 · San Félix',
    moto: 500,
    carro: 900,
    lat: 8.33977,
    lng: -62.69492,
  },
  { lugar: 'UD-145', grupo: 'Zona 4 · San Félix', moto: 500, carro: 900, lat: null, lng: null },
  {
    lugar: 'Moscú',
    grupo: 'Zona 4 · San Félix',
    moto: 500,
    carro: 900,
    lat: 8.34696,
    lng: -62.60824,
  },
  {
    lugar: 'Las Malvinas',
    grupo: 'Zona 4 · San Félix',
    moto: 500,
    carro: 900,
    lat: 8.33513,
    lng: -62.65758,
  },
  {
    lugar: 'Chirica',
    grupo: 'Zona 4 · San Félix',
    moto: 500,
    carro: 900,
    lat: 8.29896,
    lng: -62.62073,
  },
  {
    lugar: 'Upata',
    grupo: 'Zona 5 · Upata',
    moto: 1600,
    carro: 3200,
    lat: 8.30035,
    lng: -62.60082,
  },
];
