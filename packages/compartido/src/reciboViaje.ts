import { formatearMonto } from './dinero';
import { textoDistancia } from './distancia';
import { type RegaloDelViaje, precioConRegalo } from './regaloDivoox';
import type { Referencia } from './tasaReferencia';

/**
 * C-RECIBO-UNA-SOLA-PIEZA (25 dic 2026, pedido de los clientes) — todos los países. El «Recibo de
 * viaje» que se entrega al pasajero: una sola pieza arma lo que se lee, y de ella salen la página
 * pública, el PDF, el correo y el texto angosto para impresora térmica. Así los cuatro dicen los
 * mismos números que el historial de la app (C-VIAJES-HISTORIAL).
 *
 * Es un comprobante del viaje, NO una factura fiscal: lo dice su leyenda al pie.
 * Ficha: docs/investigaciones-rea/2026-12-25-recibo-de-viaje.md.
 */
export type ReciboViaje = {
  id: string;
  servicio: string;
  categoria: string | null;
  estado: string;
  metodoPago: string;
  origen: string;
  destino: string;
  /** Fecha del viaje en UTC, «AAAA-MM-DD HH:MM:SS». */
  fecha: string;
  /** Zona horaria de la ciudad del viaje (IANA). Sin ella, la fecha va en UTC. */
  zonaHoraria?: string | null;
  /** País de la ciudad del viaje (ISO): la distancia va en millas en EE. UU. y en kilómetros en el resto. */
  pais?: string | null;
  total: number | null;
  moneda: string | null;
  regalo?: RegaloDelViaje | null;
  saldoDivoox?: number;
  desglose: Record<string, number>;
  enManoLocal?: Referencia | null;
  propina: number;
  distanciaM: number | null;
  duracionS: number | null;
  conductor: {
    nombre?: string;
    vehiculo: {
      marca: string | null;
      modelo: string | null;
      color: string | null;
      placa: string | null;
    };
  } | null;
};

/** El orden de las líneas del desglose: el mismo de «Mis viajes». */
export const ORDEN_PIEZAS_RECIBO = [
  'base',
  'distancia',
  'tiempo',
  'ajusteMinimo',
  'dinamico',
  'cargoFijo',
  'redondeo',
  'precioZona',
  'recargoNoche',
  'recargoEspecial',
  'tarifaServicio',
  // Lo que se suma al terminar: la espera cobrada y una cancelación anterior del pasajero.
  'espera',
  'cargoAnterior',
] as const;

export const TEXTOS_RECIBO_VIAJE = {
  es: {
    titulo: 'Recibo de viaje',
    numero: 'Viaje',
    fecha: 'Fecha',
    servicio: 'Servicio',
    recogida: 'Recogida',
    destino: 'Destino',
    total: 'Total',
    propina: 'Propina',
    regalo: 'Regalo de Divoox',
    saldo: 'Saldo Divoox',
    pagaste: 'Pagaste',
    gratis: 'Gratis',
    pago: 'Forma de pago',
    distancia: 'Distancia',
    duracion: 'Duración',
    conductor: 'Conductor',
    vehiculo: 'Vehículo',
    placa: 'Placa',
    enMano: 'Pagado en mano, en bolívares',
    tasa: (tasa: string, fecha: string) => `Tasa ${tasa} del ${fecha}`,
    leyenda: 'Este recibo no es una factura fiscal.',
    gracias: 'Gracias por viajar con Divoox.',
    servicios: { moto: 'Moto', carro: 'Carro', carro_xl: 'Camioneta', envios: 'Envío' },
    pagos: { efectivo: 'Efectivo', tarjeta: 'Tarjeta', pago_movil: 'Pago móvil' },
    piezas: {
      base: 'Tarifa base',
      distancia: 'Distancia',
      tiempo: 'Tiempo',
      ajusteMinimo: 'Ajuste a la tarifa mínima',
      dinamico: 'Alta demanda',
      cargoFijo: 'Cargo de servicio',
      redondeo: 'Redondeo',
      precioZona: 'Precio de la zona',
      recargoNoche: 'Tarifa nocturna',
      recargoEspecial: 'Tarifa especial',
      tarifaServicio: 'Tarifa de servicio de Divoox',
      espera: 'Tiempo de espera',
      cargoAnterior: 'Cancelación de un viaje anterior',
    },
  },
  en: {
    titulo: 'Ride receipt',
    numero: 'Ride',
    fecha: 'Date',
    servicio: 'Service',
    recogida: 'Pickup',
    destino: 'Drop-off',
    total: 'Total',
    propina: 'Tip',
    regalo: 'Divoox gift',
    saldo: 'Divoox Balance',
    pagaste: 'You paid',
    gratis: 'Free',
    pago: 'Payment method',
    distancia: 'Distance',
    duracion: 'Duration',
    conductor: 'Driver',
    vehiculo: 'Vehicle',
    placa: 'Plate',
    enMano: 'Paid in hand, in bolívares',
    tasa: (tasa: string, fecha: string) => `Rate ${tasa} on ${fecha}`,
    leyenda: 'This receipt is not a tax invoice.',
    gracias: 'Thanks for riding with Divoox.',
    servicios: { moto: 'Moto', carro: 'Car', carro_xl: 'SUV', envios: 'Delivery' },
    pagos: { efectivo: 'Cash', tarjeta: 'Card', pago_movil: 'Pago móvil' },
    piezas: {
      base: 'Base fare',
      distancia: 'Distance',
      tiempo: 'Time',
      ajusteMinimo: 'Minimum fare adjustment',
      dinamico: 'High demand',
      cargoFijo: 'Booking fee',
      redondeo: 'Rounding',
      precioZona: 'Local fixed price',
      recargoNoche: 'Night fare',
      recargoEspecial: 'Special fare',
      tarifaServicio: 'Divoox service fee',
      espera: 'Wait time',
      cargoAnterior: 'Cancellation of an earlier ride',
    },
  },
};

export type LineaRecibo = {
  etiqueta: string;
  valor: string;
  /** «pieza» del desglose, «total», «descuento» (regalo o saldo) o lo que se «pagó» de verdad. */
  tipo: 'pieza' | 'total' | 'descuento' | 'pagado';
};

export type ReciboParaMostrar = {
  titulo: string;
  /** Número corto del viaje (los ocho primeros caracteres, en mayúsculas). */
  numero: string;
  fecha: string;
  servicio: string;
  origen: string;
  destino: string;
  lineas: LineaRecibo[];
  /** Forma de pago, distancia, duración, conductor, vehículo y placa: solo los que existen. */
  datos: { etiqueta: string; valor: string }[];
  /** Lo que el pasajero pagó de verdad, en centavos (el total menos regalo y saldo). */
  pagado: number;
  moneda: string;
  /** C-BS-EN-MANO: lo pagado en mano en bolívares, con su tasa. */
  enMano: { etiqueta: string; valor: string; tasa: string } | null;
  leyenda: string;
  gracias: string;
};

const de = (m: Record<string, string>, k: string) => new Map(Object.entries(m)).get(k) ?? k;

/** El número corto del viaje que va en el recibo. */
export const numeroDeRecibo = (id: string) =>
  id
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 8)
    .toUpperCase();

/** La fecha del viaje en la hora de su ciudad («25/12/2026 14:05»); sin zona, en UTC. */
export function fechaDeRecibo(
  fechaUtc: string,
  zonaHoraria: string | null | undefined,
  idioma: 'es' | 'en',
): string {
  const instante = new Date(`${fechaUtc.replace(' ', 'T')}Z`);
  if (Number.isNaN(instante.getTime())) return fechaUtc.slice(0, 16);
  const formato = (tz: string) =>
    new Intl.DateTimeFormat(idioma === 'es' ? 'es-US' : 'en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: idioma === 'en',
    }).format(instante);
  try {
    if (zonaHoraria) return formato(zonaHoraria);
  } catch {
    // Zona desconocida: se muestra en UTC, nunca falla el recibo.
  }
  return `${formato('UTC')} UTC`;
}

/** La pieza única: de los datos del viaje a lo que se lee en el recibo. */
export function reciboParaMostrar(r: ReciboViaje, idioma: 'es' | 'en'): ReciboParaMostrar {
  const t = idioma === 'en' ? TEXTOS_RECIBO_VIAJE.en : TEXTOS_RECIBO_VIAJE.es;
  const moneda = r.moneda ?? 'USD';
  const monto = (n: number) => formatearMonto(n, moneda, idioma);
  const piezas = new Map(Object.entries(r.desglose ?? {}));
  const lineas: LineaRecibo[] = ORDEN_PIEZAS_RECIBO.filter((k) => (piezas.get(k) ?? 0) !== 0).map(
    (k) => ({ etiqueta: de(t.piezas, k), valor: monto(piezas.get(k) ?? 0), tipo: 'pieza' }),
  );
  if (r.propina > 0) lineas.push({ etiqueta: t.propina, valor: monto(r.propina), tipo: 'pieza' });
  const p = precioConRegalo(r.total == null ? null : r.total + r.propina, r.regalo, r.saldoDivoox);
  if (p) {
    lineas.push({ etiqueta: t.total, valor: monto(p.total), tipo: 'total' });
    if (p.regalo > 0)
      lineas.push({ etiqueta: t.regalo, valor: `-${monto(p.regalo)}`, tipo: 'descuento' });
    if (p.saldo > 0)
      lineas.push({ etiqueta: t.saldo, valor: `-${monto(p.saldo)}`, tipo: 'descuento' });
    if (p.regalo > 0 || p.saldo > 0)
      lineas.push({
        etiqueta: t.pagaste,
        valor: p.aPagar === 0 ? t.gratis : monto(p.aPagar),
        tipo: 'pagado',
      });
  }
  const v = r.conductor?.vehiculo;
  const vehiculo = [v?.marca, v?.modelo, v?.color].filter(Boolean).join(' · ');
  const datos = [
    { etiqueta: t.pago, valor: de(t.pagos, r.metodoPago) },
    r.distanciaM
      ? { etiqueta: t.distancia, valor: textoDistancia(r.distanciaM / 1000, idioma, r.pais) }
      : null,
    r.duracionS != null
      ? { etiqueta: t.duracion, valor: `${Math.max(1, Math.round(r.duracionS / 60))} min` }
      : null,
    r.conductor?.nombre ? { etiqueta: t.conductor, valor: r.conductor.nombre } : null,
    vehiculo ? { etiqueta: t.vehiculo, valor: vehiculo } : null,
    v?.placa ? { etiqueta: t.placa, valor: v.placa } : null,
  ].filter((x): x is { etiqueta: string; valor: string } => x !== null);
  return {
    titulo: t.titulo,
    numero: numeroDeRecibo(r.id),
    fecha: fechaDeRecibo(r.fecha, r.zonaHoraria, idioma),
    servicio: de(
      t.servicios,
      r.servicio === 'carro' && r.categoria === 'xl' ? 'carro_xl' : r.servicio,
    ),
    origen: r.origen,
    destino: r.destino,
    lineas,
    datos,
    pagado: p?.aPagar ?? 0,
    moneda,
    enMano: r.enManoLocal
      ? {
          etiqueta: t.enMano,
          valor: formatearMonto(r.enManoLocal.monto, r.enManoLocal.moneda, idioma),
          tasa: t.tasa(String(r.enManoLocal.tasa), r.enManoLocal.fecha),
        }
      : null,
    leyenda: t.leyenda,
    gracias: t.gracias,
  };
}

/** Parte un texto en renglones de un ancho fijo, sin cortar palabras (salvo las más largas). */
function partir(texto: string, ancho: number): string[] {
  const salida: string[] = [];
  let actual = '';
  for (const palabra of texto.split(/\s+/).filter(Boolean)) {
    let resto = palabra;
    while (resto.length > ancho) {
      if (actual) salida.push(actual);
      actual = '';
      salida.push(resto.slice(0, ancho));
      resto = resto.slice(ancho);
    }
    const prueba = actual ? `${actual} ${resto}` : resto;
    if (prueba.length > ancho) {
      salida.push(actual);
      actual = resto;
    } else actual = prueba;
  }
  if (actual) salida.push(actual);
  return salida;
}

/**
 * El recibo en texto de ancho fijo, para impresora térmica de 58 mm (32 letras por renglón) o para
 * pegarlo en un mensaje. Sale de la misma pieza: mismos renglones, mismos números.
 */
export function reciboComoTexto(r: ReciboViaje, idioma: 'es' | 'en', ancho = 32): string {
  const m = reciboParaMostrar(r, idioma);
  const t = idioma === 'en' ? TEXTOS_RECIBO_VIAJE.en : TEXTOS_RECIBO_VIAJE.es;
  const centro = (x: string) =>
    partir(x, ancho).map((l) => ' '.repeat(Math.floor((ancho - l.length) / 2)) + l);
  const raya = '-'.repeat(ancho);
  const par = (a: string, b: string) => {
    // Caben en un renglón: etiqueta a la izquierda y valor a la derecha.
    if (a.length + 1 + b.length <= ancho) return [a + ' '.repeat(ancho - a.length - b.length) + b];
    // No caben: la etiqueta en su renglón y el valor debajo, a la derecha.
    return [...partir(a, ancho), ...partir(b, ancho).map((l) => ' '.repeat(ancho - l.length) + l)];
  };
  return [
    ...centro('DIVOOX'),
    ...centro(m.titulo),
    raya,
    ...par(t.numero, m.numero),
    ...par(t.fecha, m.fecha),
    ...par(t.servicio, m.servicio),
    raya,
    `${t.recogida}:`,
    ...partir(m.origen, ancho),
    `${t.destino}:`,
    ...partir(m.destino, ancho),
    raya,
    ...m.lineas.flatMap((l) => [
      ...(l.tipo === 'total' ? [raya] : []),
      ...par(l.etiqueta, l.valor),
    ]),
    ...(m.enMano
      ? [...par(m.enMano.etiqueta, m.enMano.valor), ...partir(m.enMano.tasa, ancho)]
      : []),
    raya,
    ...m.datos.flatMap((d) => par(d.etiqueta, d.valor)),
    raya,
    ...centro(m.leyenda),
    ...centro(m.gracias),
  ].join('\n');
}
