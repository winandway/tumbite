/**
 * C-MOTOCARGA (13 dic 2026, orden de Richard por Gerencia) — Venezuela (cada país decide en su perfil).
 * La motocarga es la moto de tres ruedas con cajón de carga («motocarga», «motocarro»). Sus palabras:
 * «la gente las va a contratar para llevar cositas, pedidos más o menos grandes que no pueden llevar
 * una moto de 2 ruedas… van a ser más caras que las motos normales y un poco más económicas que los
 * autos».
 *
 * - El VEHÍCULO se guarda como una moto con su marca: `vehiculos.tipo = 'moto'` con la marca
 *   `vehiculos.carroceria = 'motocarga'` (columna de texto que ya existe; el CHECK de `tipo` no se
 *   toca). Pide los papeles de una moto.
 * - El SERVICIO es propio: `motocarga`, un envío (tipo de operación `envio_paquete`) con su tarifa por
 *   ciudad, intermedia entre la de Moto y la de Carro (`tarifaMotocargaPuntoMedio`). Un pedido de
 *   Motocarga le llega a una motocarga o a un motocarro (C-MOTOCARRO), y ninguna de las dos recibe
 *   viajes de pasajeros de Moto.
 */
import { perfilPasajeros } from './perfilPasajeros';

export const MOTOCARGA = 'motocarga' as const;
/** El id del servicio en el catálogo (el mismo nombre que la marca del vehículo). */
export const SERVICIO_MOTOCARGA = 'motocarga' as const;

type ConTipo = { tipo?: string | null; carroceria?: string | null };

/** ¿Es una motocarga? Solo una moto puede serlo. */
export const esMotocarga = (v: ConTipo): boolean => v.tipo === 'moto' && v.carroceria === MOTOCARGA;

const NOMBRE = { es: 'Motocarga', en: 'Cargo trike' } as const;
const AYUDA = {
  es: 'Moto de tres ruedas con cajón de carga',
  en: 'Three-wheel motorcycle with a cargo box',
} as const;
/** La línea que ve el cliente al pedir: para qué sirve. */
const PARA_QUE = {
  es: 'Para lo que no cabe en una moto',
  en: 'For what won’t fit on a motorbike',
} as const;

export const nombreMotocarga = (idioma: 'es' | 'en'): string =>
  idioma === 'en' ? NOMBRE.en : NOMBRE.es;
export const ayudaMotocarga = (idioma: 'es' | 'en'): string =>
  idioma === 'en' ? AYUDA.en : AYUDA.es;
export const paraQueMotocarga = (idioma: 'es' | 'en'): string =>
  idioma === 'en' ? PARA_QUE.en : PARA_QUE.es;

/** ¿El país del conductor ofrece «Motocarga» al registrar el vehículo? */
export function muestraMotocarga(pais: string | null | undefined): boolean {
  if (!pais) return false;
  return perfilPasajeros(pais).motocarga === true;
}

/** Los montos de una tarifa que se promedian (unidad menor de la moneda). */
export type MontosTarifa = { base: number; porKm: number; porMinuto: number; minimo: number };

const medio = (a: number, b: number) => (a + b) / 2;
/** Al paso de redondeo de la ciudad (como `alPaso` de viajes.ts). */
const alPaso = (n: number, paso: number) => {
  const p = Math.max(1, paso);
  return Math.round(n / p) * p;
};

/**
 * El punto medio entre Moto y Carro de la ciudad. Cada monto va al punto medio; el mínimo y la base
 * se redondean al paso de la ciudad (como el total de un viaje) y por kilómetro y por minuto al
 * entero. Si el redondeo lo pegara a Moto o a Carro, se queda en el entero del punto medio: la
 * motocarga siempre queda estrictamente entre las dos cuando entre ellas cabe un valor.
 */
export function tarifaMotocargaPuntoMedio(
  moto: MontosTarifa,
  carro: MontosTarifa,
  redondeo = 1,
): MontosTarifa {
  const campo = (k: keyof MontosTarifa, conPaso: boolean): number => {
    const a = moto[k]; // eslint-disable-line security/detect-object-injection -- clave del tipo cerrado
    const b = carro[k]; // eslint-disable-line security/detect-object-injection -- clave del tipo cerrado
    const m = medio(a, b);
    const bajo = Math.min(a, b);
    const alto = Math.max(a, b);
    const entre = (n: number) => n > bajo && n < alto;
    if (conPaso) {
      const r = alPaso(m, redondeo);
      if (entre(r)) return r;
    }
    const r = Math.round(m);
    if (entre(r) || alto - bajo < 2) return r;
    return Math.floor(m);
  };
  return {
    base: campo('base', true),
    porKm: campo('porKm', false),
    porMinuto: campo('porMinuto', false),
    minimo: campo('minimo', true),
  };
}

/**
 * El precio fijo de un lugar (C-PRECIO-ZONA) para Motocarga: el punto medio entre el de Moto y el de
 * Carro, al paso de la ciudad, y nunca debajo del mínimo de la tarifa de Motocarga (C-CARRERA-MINIMA).
 */
export function precioRutaMotocarga(
  moto: number,
  carro: number,
  minimoMotocarga: number,
  redondeo = 1,
): number {
  const m = medio(moto, carro);
  const r = alPaso(m, redondeo);
  const dentro = r > Math.min(moto, carro) && r < Math.max(moto, carro);
  return Math.max(dentro ? r : Math.round(m), minimoMotocarga);
}

/**
 * ¿La tarifa de Motocarga queda ENTRE Moto y Carro? Lo mira con el mínimo y con dos trayectos típicos
 * (3 km en 10 min y 8 km en 20 min): estrictamente más cara que Moto y más barata que Carro.
 */
export function motocargaEntreMotoYCarro(
  moto: MontosTarifa,
  motocarga: MontosTarifa,
  carro: MontosTarifa,
): boolean {
  const precio = (t: MontosTarifa, km: number, min: number) =>
    Math.max(t.base + t.porKm * km + t.porMinuto * min, t.minimo);
  const casos: [number, number][] = [
    [0, 0],
    [3, 10],
    [8, 20],
  ];
  return casos.every(([km, min]) => {
    const pm = km === 0 ? moto.minimo : precio(moto, km, min);
    const pc = km === 0 ? motocarga.minimo : precio(motocarga, km, min);
    const pk = km === 0 ? carro.minimo : precio(carro, km, min);
    return pc > pm && pc < pk;
  });
}

/**
 * Reparto (C-MOTOCARGA y C-MOTOCARRO): el servicio Motocarga va a una motocarga o a un motocarro (los
 * dos llevan carga bajo su cajón o su cabina); el servicio Motocarro, solo a un motocarro; y ninguna de
 * las dos de tres ruedas lleva pasajeros de Moto (su tarifa es otra). Los demás servicios no cambian.
 * La misma regla, en SQL, va en `candidatosParaOperacion` (operaciones.ts).
 */
export function motocargaPermite(
  servicioId: string,
  v: { tipo?: string | null; carroceria?: string | null } | null | undefined,
): boolean {
  const carga = Boolean(v && esMotocarga(v));
  const carro = Boolean(v && v.tipo === 'moto' && v.carroceria === 'motocarro');
  if (servicioId === SERVICIO_MOTOCARGA) return carga || carro;
  if (servicioId === 'motocarro') return carro;
  if (servicioId === 'moto') return !carga && !carro;
  return true;
}
