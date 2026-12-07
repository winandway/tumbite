import { pagaEnMano } from './regaloDivoox';
import { type MontoEnMano, equivalenteLocal } from './tasaReferencia';

/**
 * C-SALDO-CLIENTE (25 nov 2026, Venezuela; la pieza sirve a todos los países): el Saldo Divoox del
 * pasajero. Es crédito prepagado en dólares que carga el equipo (una carrera de regalo, una recarga de
 * regalo o lo que el cliente prepagó y el equipo registró con su referencia). Se usa en la pantalla
 * «Método de pago»: primero el regalo de código (si hay), después el saldo hasta donde alcance, y el
 * resto se paga en mano (Pago Móvil o Efectivo). Las cuentas de dinero las hace el servidor; esta
 * pieza solo dice lo mismo en las dos puntas (app y servidor) para que nunca se contradigan.
 */

/** El saldo del cliente vive en dólares (la moneda de los viajes de Venezuela). */
export const MONEDA_SALDO_DIVOOX = 'USD';

/** Por qué entra o sale saldo (el libro del saldo del cliente). */
export const CONCEPTOS_SALDO_CLIENTE = [
  'regalo',
  'recarga',
  'uso_viaje',
  'devolucion',
  'ajuste',
  // Al borrar la cuenta: el saldo se cierra a cero (auditable; el prepago real se devuelve aparte).
  'cierre_cuenta',
  // C-SALDO-LOTES: lo que quedaba de un regalo de Divoox que venció (el prepago nunca vence).
  'vencimiento',
] as const;
export type ConceptoSaldoCliente = (typeof CONCEPTOS_SALDO_CLIENTE)[number];

/** Los motivos con que el equipo carga saldo desde el panel (el motivo es obligatorio). */
export const MOTIVOS_CARGA_SALDO = ['carrera_regalo', 'recarga_regalo', 'prepago'] as const;
export type MotivoCargaSaldo = (typeof MOTIVOS_CARGA_SALDO)[number];
/** El prepago del cliente es plata que entró: va como «recarga»; lo demás es regalo de Divoox. */
export const conceptoDeMotivo = (m: MotivoCargaSaldo): ConceptoSaldoCliente =>
  m === 'prepago' ? 'recarga' : 'regalo';

/** El saldo como lo manda la cotización (solo donde el país lo tiene encendido). */
export type SaldoDivooxCotizacion = {
  /** Lo que el pasajero tiene disponible ahora (centavos de dólar). */
  disponible: number;
  moneda: string;
  /** C-SALDO-LOTES: cuánto de lo disponible es regalo de Divoox y cuánto prepagó el cliente. */
  regalo?: number;
  prepago?: number;
  /** El regalo que vence primero, si vence pronto (lo demás no se anuncia en la pantalla de pago). */
  vencePronto?: { monto: number; venceEn: string } | null;
  /**
   * C-PAGO-CLARO (6 dic 2026): el regalo de bienvenida de su ciudad que espera solo a que confirme su
   * celular (centavos), o null. La pantalla «Método de pago» le ofrece confirmarlo ahí mismo.
   */
  bienvenidaPorConfirmar?: number | null;
};

/** C-SALDO-LOTES: de dónde vino cada crédito del saldo (lo ve el equipo; el cliente ve «regalo»). */
export const ORIGENES_LOTE_SALDO = [
  'bienvenida',
  'masiva',
  'fidelidad',
  'regalo_manual',
  'prepago',
  'migracion',
  'devolucion',
] as const;
export type OrigenLoteSaldo = (typeof ORIGENES_LOTE_SALDO)[number];

export const NOMBRE_ORIGEN_LOTE: Record<'es' | 'en', Record<OrigenLoteSaldo, string>> = {
  es: {
    bienvenida: 'Regalo de bienvenida',
    masiva: 'Regalo de Divoox',
    fidelidad: 'Regalo por tus viajes',
    regalo_manual: 'Regalo de Divoox',
    prepago: 'Tu prepago',
    migracion: 'Saldo anterior',
    devolucion: 'Devolución',
  },
  en: {
    bienvenida: 'Welcome gift',
    masiva: 'Divoox gift',
    fidelidad: 'Gift for your rides',
    regalo_manual: 'Divoox gift',
    prepago: 'Your prepayment',
    migracion: 'Previous balance',
    devolucion: 'Refund',
  },
};

/**
 * La cuenta del viaje con saldo: total → menos el regalo de código → menos el saldo hasta donde
 * alcance → el resto se paga en mano. `cubreTodo` = no hace falta elegir Pago Móvil ni Efectivo.
 */
export function cuentaConSaldo(p: {
  total: number;
  regalo?: { monto: number } | null;
  saldoDisponible: number;
  usarSaldo: boolean;
}) {
  const despuesDelRegalo = pagaEnMano(p.total, p.regalo);
  const saldoUsado = p.usarSaldo
    ? Math.max(0, Math.min(despuesDelRegalo, Math.floor(p.saldoDisponible)))
    : 0;
  const resto = pagaEnMano(p.total, p.regalo, saldoUsado);
  return {
    despuesDelRegalo,
    saldoUsado,
    resto,
    cubreTodo: saldoUsado > 0 && resto === 0,
    saldoQueQueda: Math.max(0, Math.floor(p.saldoDisponible) - saldoUsado),
  };
}

/**
 * El mismo monto en mano con otra cifra (el resto después del saldo) y la MISMA tasa fijada de la
 * cotización: así la pantalla de pago dice los bolívares exactos sin otra consulta al servidor.
 */
export function enManoCon(
  base: MontoEnMano | null | undefined,
  centavos: number,
): MontoEnMano | null {
  if (!base) return null;
  return {
    ...base,
    monto: centavos,
    local: base.local
      ? { ...base.local, monto: equivalenteLocal(centavos, base.local.tasa) }
      : null,
  };
}

/**
 * C-PAGO-DIVIDIDO (30 nov 2026, orden de Richard; Venezuela y todo país con pago en mano): lo que el
 * pasajero paga en mano, repartido entre Pago Móvil y efectivo. El orden es siempre el mismo: primero
 * el regalo, después el Saldo Divoox y el resto en mano (`cuentaConSaldo`). Ese resto puede ir:
 * - todo en efectivo (`metodo` 'efectivo');
 * - todo por Pago Móvil (`metodo` 'pago_movil', sin parte);
 * - dividido: `pagoMovilParte` por Pago Móvil (fijado al pedir) y lo que falte en efectivo.
 * Si el total cambia después de pedir, la parte de Pago Móvil no crece (ya se mandó o se va a mandar
 * por ese monto): la diferencia va al efectivo; si baja, el Pago Móvil se recorta y el efectivo queda
 * en cero. Una sola pieza para el servidor, Driver y la app del cliente: nunca se contradicen.
 */
export type PartesEnMano = { pagoMovil: number; efectivo: number };

/** Los métodos de pago que se reciben en mano (los demás no tienen partes: ya está pagado). */
const EN_MANO = new Set(['efectivo', 'pago_movil', 'transferencia_repartidor']);

export function partesEnMano(p: {
  enMano: number;
  metodo: string;
  pagoMovilParte?: number | null;
}): PartesEnMano {
  const total = Math.max(0, Math.floor(p.enMano));
  if (!EN_MANO.has(p.metodo)) return { pagoMovil: 0, efectivo: 0 };
  if (p.metodo === 'efectivo') return { pagoMovil: 0, efectivo: total };
  const parte = p.pagoMovilParte == null ? null : Math.max(0, Math.floor(p.pagoMovilParte));
  if (parte == null) return { pagoMovil: total, efectivo: 0 };
  const pagoMovil = Math.min(parte, total);
  return { pagoMovil, efectivo: total - pagoMovil };
}

/**
 * Lo que la persona puede poner por Pago Móvil al dividir el resto: al menos 1 $ y dejando al menos
 * 1 $ en efectivo (si no, no es dividir: elige uno solo). Null = el resto es muy chico para dividir.
 */
export const MINIMO_PARTE_PAGO_DIVIDIDO = 100;
export function rangoParteDividida(resto: number): { min: number; max: number } | null {
  const r = Math.floor(resto);
  if (r < MINIMO_PARTE_PAGO_DIVIDIDO * 2) return null;
  return { min: MINIMO_PARTE_PAGO_DIVIDIDO, max: r - MINIMO_PARTE_PAGO_DIVIDIDO };
}

/**
 * C-PAGO-DIVIDIDO: cada parte en dólares y en bolívares con la MISMA tasa fijada del viaje o pedido
 * (`enManoCon`). Una parte en cero no se muestra (null).
 */
export function partesConMonto(
  base: MontoEnMano | null | undefined,
  partes: PartesEnMano,
): { pagoMovil: MontoEnMano | null; efectivo: MontoEnMano | null } {
  return {
    pagoMovil: partes.pagoMovil > 0 ? enManoCon(base, partes.pagoMovil) : null,
    efectivo: partes.efectivo > 0 ? enManoCon(base, partes.efectivo) : null,
  };
}

/** ¿El resto en mano va dividido? (las dos partes con algo: Pago Móvil y efectivo). */
export const esPagoDividido = (p: PartesEnMano) => p.pagoMovil > 0 && p.efectivo > 0;
