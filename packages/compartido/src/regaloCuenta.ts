import { SOLO_VIAJES } from './variante';

/**
 * C-REGALO-TODAS (1 dic 2026, decisión de Richard: «todas las cuentas deben de tener $5… la del cliente
 * y la de los conductores… independientemente si está activa o no… le debe salir una tarjeta regalo.
 * Y algo bonito allí»). La tarjeta regalo de Inicio y de Cuenta, en las dos apps. El servidor dice el
 * estado; aquí viven las palabras (es y en). Todos los países.
 */
export type PasoRegalo =
  | 'confirmar_celular'
  | 'ciudad'
  | 'telefono'
  | 'cara'
  | 'documento'
  | 'identidad'
  | 'vehiculo'
  | 'foto_vehiculo'
  | 'vehiculo_aprobado'
  | 'vehiculo_activo'
  | 'servicio'
  | 'zona'
  | 'papeles'
  | 'requisitos';

export type RegaloCuenta = {
  monto: number;
  moneda: string;
  /**
   * listo: ya está en su saldo y lo puede usar. por_usar: ya está en su saldo, pero le falta algo para
   * usarlo (el conductor que todavía no puede trabajar). por_recibir: le toca, le falta algo para
   * recibirlo (confirmar su celular).
   */
  estado: 'listo' | 'por_usar' | 'por_recibir';
  falta: PasoRegalo[];
  /** Hasta cuándo vale (si vence). */
  venceEn?: string | null;
  /** El nombre de la persona (o del negocio), como en una tarjeta de verdad. */
  nombre?: string;
  /**
   * C-PROMO-VENCE-ZONA: el aviso de que su saldo de promoción vence (frases ya en su idioma, del
   * servidor): «Tu saldo de promoción de 5,00 US$ vence el 15 de diciembre. Úsalo antes.» y
   * «Vence en 3 días».
   */
  aviso?: { texto: string; cuenta: string } | null;
};

/**
 * Quién mira la tarjeta. «pasajero» es la app que solo pinta viajes (C-IPHONE-SOLO-VIAJES): la app lo
 * declara al compilar, nunca sale del aparato ni de la cuenta, y el texto habla solo de viajes.
 */
export type QuienRegalo = 'cliente' | 'pasajero' | 'conductor' | 'comercio';

const PASOS: Record<'es' | 'en', Record<PasoRegalo, string>> = {
  es: {
    confirmar_celular: 'confirmar tu celular',
    ciudad: 'elegir tu ciudad',
    telefono: 'confirmar tu celular',
    cara: 'tomarte la foto de la cara',
    documento: 'subir tu documento',
    identidad: 'que aprobemos tu identidad',
    vehiculo: 'registrar tu vehículo',
    foto_vehiculo: 'subir la foto de tu vehículo',
    vehiculo_aprobado: 'que aprobemos tu vehículo',
    vehiculo_activo: 'elegir tu vehículo en uso',
    servicio: 'que te habilitemos para un servicio',
    zona: 'elegir tu ciudad',
    papeles: 'subir tus papeles',
    requisitos: 'completar los requisitos de tu servicio',
  },
  en: {
    confirmar_celular: 'confirm your phone',
    ciudad: 'choose your city',
    telefono: 'confirm your phone',
    cara: 'take your face photo',
    documento: 'upload your ID',
    identidad: 'have us approve your identity',
    vehiculo: 'add your vehicle',
    foto_vehiculo: 'upload the photo of your vehicle',
    vehiculo_aprobado: 'have us approve your vehicle',
    vehiculo_activo: 'choose the vehicle you’ll use',
    servicio: 'get enabled for a service',
    zona: 'choose your city',
    papeles: 'upload your documents',
    requisitos: 'complete your service requirements',
  },
};

/** 500 USD-centavos → «5 USD». */
export function montoRegalo(monto: number, moneda: string): string {
  const n = monto / 100;
  return `${Number.isInteger(n) ? n : n.toFixed(2)} ${moneda.toUpperCase()}`;
}

/**
 * Lo que dice la tarjeta. C-REGALO-PAGA-TRANSPORTE (Richard, 1 dic 2026): el regalo paga el TRANSPORTE
 * (el viaje o el envío), las comisiones del conductor o las del comercio. Nunca la comida ni los
 * productos: ninguna frase lo puede dar a entender.
 */
export function textosRegalo(
  r: RegaloCuenta,
  idioma: 'es' | 'en',
  quienLaVe: QuienRegalo,
): {
  etiqueta: string;
  saldo: string;
  valor: string;
  titulo: string;
  uso: string;
  estado: string | null;
} {
  // C-PAQUETE-SIN-PIEZAS-AJENAS: la app de solo viajes no lleva los textos de las demás.
  const quien: QuienRegalo = SOLO_VIAJES ? 'pasajero' : quienLaVe;
  const en = idioma === 'en';
  const valor = montoRegalo(r.monto, r.moneda);
  const nombres = new Map(Object.entries(en ? PASOS.en : PASOS.es));
  const pasos = [...new Set(r.falta.map((p) => nombres.get(p) ?? p))];
  const lista =
    pasos.length <= 1
      ? (pasos[0] ?? '')
      : `${pasos.slice(0, -1).join(', ')} ${en ? 'and' : 'y'} ${pasos.at(-1)}`;
  const uso =
    quien === 'conductor'
      ? en
        ? 'It covers the Divoox fees on your next trips.'
        : 'Cubre las comisiones de Divoox de tus próximos viajes.'
      : quien === 'comercio'
        ? en
          ? 'It covers the Divoox fees on your next sales.'
          : 'Cubre las comisiones de Divoox de tus próximas ventas.'
        : quien === 'pasajero'
          ? en
            ? 'Use it to pay for your next ride.'
            : 'Úsalo para pagar tu próximo viaje.'
          : en
            ? 'Use it to pay for your next ride or your food delivery fee.'
            : 'Úsalo para pagar tu próximo viaje o el envío de tu comida.';
  const estado =
    r.estado === 'por_usar'
      ? en
        ? `To use it you still need to ${lista}.`
        : `Para usarlo te falta ${lista}.`
      : r.estado === 'por_recibir'
        ? en
          ? `To receive it you still need to ${lista}.`
          : `Para recibirlo te falta ${lista}.`
        : null;
  return {
    etiqueta:
      quien === 'pasajero'
        ? en
          ? 'Ride credit'
          : 'Crédito de viaje'
        : en
          ? 'Gift card'
          : 'Tarjeta regalo',
    saldo: SOLO_VIAJES
      ? en
        ? 'Ride credit balance'
        : 'Saldo de crédito de viaje'
      : en
        ? 'Gift balance'
        : 'Saldo de regalo',
    valor,
    titulo: en
      ? `You have ${valor} ${SOLO_VIAJES ? 'in ride credit' : 'as a gift'}`
      : `Tienes ${valor} de ${SOLO_VIAJES ? 'crédito de viaje' : 'regalo'}`,
    uso,
    estado,
  };
}
