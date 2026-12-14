/**
 * C-CARGA (8 dic 2026, orden de Richard: «que quede funcional dentro de la aplicación… todo lo de los
 * camiones») — todos los países. Divoox Carga: fletes y mudanzas con precio fijo, como Lalamove
 * (ficha docs/investigaciones-rea/2026-12-08-carga-y-mudanzas.md).
 *
 * - El cliente elige el VEHÍCULO (pick-up, van, camión 350, camión cava, mudanza) y cuántos AYUDANTES
 *   (0 a 3). El precio sale de la tarifa de Carga de la ciudad: la de la pick-up es la base y cada
 *   vehículo más grande va por su factor (sin factor, la ciudad no lo ofrece). Cada ayudante suma un
 *   monto fijo, que es del conductor (él trae a sus ayudantes).
 * - Por dentro, Carga es un envío (tipo de operación `envio_paquete`): mismo ciclo, mismas fotos y
 *   la misma entrega. El vehículo pedido se guarda en `categoria` del viaje.
 * - Lo recibe un conductor con la carrocería pedida; uno más grande también, salvo que lo haya apagado
 *   («acepta_menores»), y el cliente paga siempre el vehículo que pidió. Nunca uno más chico.
 *
 * Puro y sin importaciones de viajes.ts (viajes.ts importa de aquí).
 */

export const VEHICULOS_CARGA = [
  'pickup',
  'van',
  'camion_350',
  'camion_cerrado',
  // C-CARGA-REFRIGERADA (13 dic 2026): el camión con equipo de frío, del tamaño de la cava.
  'camion_refrigerado',
  'camion_mudanza',
] as const;
export type VehiculoCarga = (typeof VEHICULOS_CARGA)[number];

/** Lo más que se puede pedir de ayudantes (Lalamove y las mudanzas de la región: 1 a 3). */
export const AYUDANTES_MAXIMOS = 3;

/** El orden de tamaño: un vehículo recibe los pedidos de su tamaño y, si quiere, de los de abajo. */
export const RANGO_CARGA: Record<VehiculoCarga, number> = {
  pickup: 1,
  van: 2,
  camion_350: 3,
  camion_cerrado: 4,
  // C-CARGA-REFRIGERADA: del tamaño de la cava. Un pedido refrigerado SOLO lo recibe un refrigerado
  // (`vehiculoRecibeCarga`); el refrigerado sí puede llevar la carga seca de su tamaño o más chica.
  camion_refrigerado: 4,
  camion_mudanza: 5,
};

/** El rango de carga de una carrocería registrada (0 = no hace Carga: auto o camioneta de pasajeros). */
export function rangoCargaDeCarroceria(carroceria: string | null | undefined): number {
  switch (carroceria) {
    case 'pickup':
    case 'pickup_doble':
      return RANGO_CARGA.pickup;
    case 'van':
      return RANGO_CARGA.van;
    case 'camion_350':
      return RANGO_CARGA.camion_350;
    case 'camion_cerrado':
      return RANGO_CARGA.camion_cerrado;
    case 'camion_refrigerado':
      return RANGO_CARGA.camion_refrigerado;
    case 'camion_mudanza':
      return RANGO_CARGA.camion_mudanza;
    default:
      return 0;
  }
}

/** ¿Esta carrocería hace Carga? (pick-up, van y camiones). */
export const carroceriaHaceCarga = (carroceria: string | null | undefined): boolean =>
  rangoCargaDeCarroceria(carroceria) > 0;

/**
 * ¿Este vehículo recibe un pedido de Carga de ese tamaño? El mismo tamaño siempre; uno más grande solo
 * si su conductor no lo apagó; uno más chico, nunca.
 */
export function vehiculoRecibeCarga(
  vehiculo: { carroceria: string | null | undefined; aceptaMenores?: boolean },
  pedido: VehiculoCarga,
): boolean {
  const tiene = rangoCargaDeCarroceria(vehiculo.carroceria);
  // C-CARGA-REFRIGERADA: la carga refrigerada solo va en un camión refrigerado, nunca en otro.
  if (pedido === 'camion_refrigerado') return vehiculo.carroceria === 'camion_refrigerado';
  // eslint-disable-next-line security/detect-object-injection -- `pedido` es uno de los cinco vehículos (tipo cerrado)
  const pide = RANGO_CARGA[pedido];
  if (!tiene) return false;
  return tiene === pide || (tiene > pide && vehiculo.aceptaMenores !== false);
}

export const esVehiculoCarga = (x: unknown): x is VehiculoCarga =>
  typeof x === 'string' && (VEHICULOS_CARGA as readonly string[]).includes(x);

/** Los factores de cada vehículo en la tarifa de Carga (la pick-up es la tarifa base, sin factor). */
type FactoresCarga = {
  cargaVanPb?: number;
  carga350Pb?: number;
  cargaCerradoPb?: number;
  /** C-CARGA-REFRIGERADA: el camión refrigerado (sin factor, la ciudad no lo ofrece). */
  cargaRefrigeradoPb?: number;
  /** C-CARGA-REFRIGERADA: el mínimo por viaje del refrigerado, en centavos (sin valor, el del factor). */
  cargaRefrigeradoMinimo?: number;
  cargaMudanzaPb?: number;
};

function factorDe(t: FactoresCarga, v: VehiculoCarga): number | null {
  if (v === 'pickup') return 10_000;
  const f =
    v === 'van'
      ? t.cargaVanPb
      : v === 'camion_350'
        ? t.carga350Pb
        : v === 'camion_cerrado'
          ? t.cargaCerradoPb
          : v === 'camion_refrigerado'
            ? t.cargaRefrigeradoPb
            : t.cargaMudanzaPb;
  return f ? f : null;
}

/**
 * La tarifa de un vehículo de Carga en la ciudad (null = la ciudad no lo ofrece). Los montos del
 * recorrido van por el factor del vehículo; la espera y los cargos, iguales.
 */
export function tarifaDeCarga<
  T extends FactoresCarga & { base: number; porKm: number; porMinuto: number; minimo: number },
>(t: T, vehiculo: VehiculoCarga): T | null {
  const factor = factorDe(t, vehiculo);
  if (!factor) return null;
  if (factor === 10_000) return t;
  const f = (n: number) => Math.round((n * factor) / 10_000);
  return {
    ...t,
    base: f(t.base),
    porKm: f(t.porKm),
    porMinuto: f(t.porMinuto),
    // C-CARGA-REFRIGERADA: el viaje refrigerado nunca baja de su mínimo propio (25 USD en Valencia).
    minimo:
      vehiculo === 'camion_refrigerado'
        ? Math.max(f(t.minimo), t.cargaRefrigeradoMinimo ?? 0)
        : f(t.minimo),
  };
}

/** Los vehículos que ofrece una ciudad con su tarifa de Carga, en el orden en que se muestran. */
export function vehiculosCargaOfrecidos(t: FactoresCarga): VehiculoCarga[] {
  return VEHICULOS_CARGA.filter((v) => factorDe(t, v) != null);
}

/** Lo que suman los ayudantes (monto por ayudante de la ciudad × cuántos). */
export function montoAyudantes(t: { cargoAyudante?: number }, ayudantes: number): number {
  const n = Math.max(0, Math.min(AYUDANTES_MAXIMOS, Math.floor(ayudantes || 0)));
  return n * (t.cargoAyudante ?? 0);
}

type Idioma = 'es' | 'en';

const TEXTOS: Record<
  VehiculoCarga,
  Record<Idioma, { nombre: string; detalle: string; capacidad: string }>
> = {
  pickup: {
    es: { nombre: 'Pick-up', detalle: 'Muebles sueltos y materiales', capacidad: 'Hasta 800 kg' },
    en: { nombre: 'Pickup', detalle: 'Single items and materials', capacidad: 'Up to 1,760 lb' },
  },
  van: {
    es: { nombre: 'Van', detalle: 'Cajas y apartamento pequeño', capacidad: 'Hasta 1.000 kg' },
    en: { nombre: 'Cargo van', detalle: 'Boxes and studio moves', capacidad: 'Up to 2,200 lb' },
  },
  camion_350: {
    es: { nombre: 'Camión 350', detalle: 'Estacas, carga pesada', capacidad: 'Hasta 3.000 kg' },
    en: { nombre: 'Stake truck', detalle: 'Heavy, open cargo', capacidad: 'Up to 6,600 lb' },
  },
  camion_cerrado: {
    es: { nombre: 'Camión cava', detalle: 'Carga protegida', capacidad: 'Hasta 3.000 kg' },
    en: { nombre: 'Box truck', detalle: 'Covered cargo', capacidad: 'Up to 6,600 lb' },
  },
  camion_refrigerado: {
    es: {
      nombre: 'Camión refrigerado',
      detalle: 'Alimentos y medicinas en frío',
      capacidad: 'Hasta 3.000 kg',
    },
    en: {
      nombre: 'Refrigerated truck',
      detalle: 'Cold food and medicine',
      capacidad: 'Up to 6,600 lb',
    },
  },
  camion_mudanza: {
    es: { nombre: 'Mudanza', detalle: 'Casa u oficina completa', capacidad: 'Hasta 7.000 kg' },
    en: { nombre: 'Moving truck', detalle: 'Whole home or office', capacidad: 'Up to 15,400 lb' },
  },
};

/** Nombre, detalle y capacidad de un vehículo de Carga, en el idioma de la app. */
export function textoVehiculoCarga(vehiculo: string, idioma: Idioma) {
  // eslint-disable-next-line security/detect-object-injection -- vehículo comprobado arriba e idioma de tipo cerrado
  return esVehiculoCarga(vehiculo) ? TEXTOS[vehiculo][idioma] : null;
}

/**
 * C-CARGA: la tarifa de mercado de partida de Carga por país (la de la pick-up y los factores), de la
 * ficha [INF]: se ajusta con la calle desde el panel. Montos en la unidad menor de la moneda.
 */
export const TARIFA_CARGA_VENEZUELA = {
  base: 400,
  porKm: 70,
  porMinuto: 8,
  minimo: 800,
  esperaGratisS: 1800,
  porMinutoEspera: 10,
  cancelacionGratisS: 120,
  cargoCancelacion: 200,
  cargoNoSePresento: 300,
  topeDinamicoPb: 10_000,
  redondeo: 50,
  cargoFijo: 0,
  factorCallePb: 13_000,
  velocidadKmh: 22,
  esperaParadaGratisS: 900,
  valorMaximo: 200_000,
  cargaVanPb: 12_500,
  carga350Pb: 19_000,
  cargaCerradoPb: 23_000,
  cargaMudanzaPb: 31_000,
  cargoAyudante: 500,
} as const;

/**
 * C-CARGA: ¿este servicio va por el circuito de envíos (la carga, quién la recibe, foto al recoger y
 * PIN de entrega)? Envíos, Carga y, desde el 13 dic 2026, Motocarga (C-MOTOCARGA).
 */
export const esServicioDeEnvio = (servicio: string | null | undefined): boolean =>
  servicio === 'envios' || servicio === 'carga' || servicio === 'motocarga';

/**
 * C-CARGA-REFRIGERADA (13 dic 2026, orden de Richard por Gerencia) — todos los países, Venezuela
 * primero. Lo que el cliente dice de su carga en frío: a qué temperatura va y qué es. El conductor lo
 * ve en la oferta y durante el flete, y el equipo en el pedido. Ficha:
 * docs/investigaciones-rea/2026-12-13-carga-refrigerada.md.
 */
export const RANGOS_FRIO = ['refrigerado', 'fresco', 'congelado'] as const;
export type RangoFrio = (typeof RANGOS_FRIO)[number];
export const MERCANCIAS_FRIO = [
  'carnes',
  'pollo_pescado',
  'lacteos',
  'frutas_verduras',
  'congelados',
  'comida_preparada',
  'medicinas',
  'flores',
  'otros',
] as const;
export type MercanciaFrio = (typeof MERCANCIAS_FRIO)[number];

export const esRangoFrio = (x: unknown): x is RangoFrio =>
  typeof x === 'string' && (RANGOS_FRIO as readonly string[]).includes(x);
export const esMercanciaFrio = (x: unknown): x is MercanciaFrio =>
  typeof x === 'string' && (MERCANCIAS_FRIO as readonly string[]).includes(x);

const TEXTOS_RANGO: Record<RangoFrio, Record<Idioma, { nombre: string; temperatura: string }>> = {
  refrigerado: {
    es: { nombre: 'Refrigerado', temperatura: 'De 0 a 4 °C' },
    en: { nombre: 'Chilled', temperatura: '32 to 39 °F' },
  },
  fresco: {
    es: { nombre: 'Fresco', temperatura: 'De 2 a 8 °C' },
    en: { nombre: 'Cool', temperatura: '36 to 46 °F' },
  },
  congelado: {
    es: { nombre: 'Congelado', temperatura: '−18 °C o menos' },
    en: { nombre: 'Frozen', temperatura: '0 °F or below' },
  },
};

const TEXTOS_MERCANCIA: Record<MercanciaFrio, Record<Idioma, string>> = {
  carnes: { es: 'Carnes y embutidos', en: 'Meat and deli' },
  pollo_pescado: { es: 'Pollo y pescado', en: 'Poultry and fish' },
  lacteos: { es: 'Lácteos y huevos', en: 'Dairy and eggs' },
  frutas_verduras: { es: 'Frutas y verduras', en: 'Fruit and vegetables' },
  congelados: { es: 'Congelados y helados', en: 'Frozen food and ice cream' },
  comida_preparada: { es: 'Comida preparada', en: 'Prepared food' },
  medicinas: { es: 'Medicinas y vacunas', en: 'Medicine and vaccines' },
  flores: { es: 'Flores y plantas', en: 'Flowers and plants' },
  otros: { es: 'Otros', en: 'Other' },
};

/**
 * C-CARGA-REFRIGERADA: el precio del refrigerado lo elige Richard (ficha, sección 1). Tres propuestas
 * sobre el camión cava seco de la ciudad: × 1,15 (piso del mercado), × 1,30 (recomendada) y × 1,45
 * (prima por escasez de unidades). El panel las ofrece con un toque; hasta elegir una, la ciudad no
 * ofrece el refrigerado (sin factor).
 */
export const PROPUESTAS_REFRIGERADO_SOBRE_CAVA = [11_500, 13_000, 14_500] as const;

/**
 * El precio que Richard aprobó como punto de partida (13 dic 2026, por Gerencia): +30 % sobre el camión
 * cava de la ciudad y un mínimo de 25 USD por viaje. Se revisa a las dos semanas con las respuestas de
 * los conductores fundadores.
 */
export const PRECIO_REFRIGERADO_APROBADO = {
  sobreCavaPb: 13_000,
  minimo: 2_500,
  moneda: 'USD',
} as const;

/** Las ciudades donde el refrigerado sale encendido con ese precio (las demás, apagadas hasta nueva orden). */
export const ZONAS_REFRIGERADO_APROBADO = ['VE-CAR-VALENCIA'] as const;

/** El factor del refrigerado (sobre la pick-up, como los demás) para una propuesta sobre la cava. */
export function factorRefrigeradoDesdeCava(cavaPb: number, sobreCavaPb: number): number {
  return Math.round((cavaPb * sobreCavaPb) / 10_000);
}

/** Nombre y temperatura de un rango de frío, en el idioma de la app. */
export function textoRangoFrio(rango: string, idioma: Idioma) {
  // eslint-disable-next-line security/detect-object-injection -- rango comprobado e idioma de tipo cerrado
  return esRangoFrio(rango) ? TEXTOS_RANGO[rango][idioma] : null;
}

/** El nombre de un tipo de mercancía en frío, en el idioma de la app. */
export function textoMercanciaFrio(mercancia: string, idioma: Idioma): string | null {
  // eslint-disable-next-line security/detect-object-injection -- mercancía comprobada e idioma de tipo cerrado
  return esMercanciaFrio(mercancia) ? TEXTOS_MERCANCIA[mercancia][idioma] : null;
}

/** La línea que ve el conductor: «Congelado (−18 °C o menos) · Carnes y pollo». */
export function lineaFrio(
  frio: { rango: string; mercancia: string } | null | undefined,
  idioma: Idioma,
): string | null {
  if (!frio) return null;
  const r = textoRangoFrio(frio.rango, idioma);
  const m = textoMercanciaFrio(frio.mercancia, idioma);
  if (!r || !m) return null;
  return `${r.nombre} (${r.temperatura}) · ${m}`;
}
