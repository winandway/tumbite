import { usaPagoMovil } from '@tumbite/compartido';
import type { TarjetaSaldo } from './saldoInicioLogica';

/**
 * C-AYUDA-PARA-RECARGAR (26 dic 2026, Richard por Gerencia) — países con saldo prepago · Driver.
 * Sus palabras: quien ya gastó lo que le dimos «tiene que recargar, y a ese hay que ayudarlo: decirle
 * quién es el Gerente de su zona, si su Gerente tiene pago móvil activo y cómo comprar saldo».
 * Antes la tarjeta roja del inicio solo decía «Recarga»; el Gerente estaba en Cuenta, tres toques más
 * allá, y quien no tenía pago móvil activo no encontraba a quién escribirle.
 *
 * Esta pieza decide qué dice la ayuda, sin dibujar nada: sale SOLO cuando el saldo es un problema
 * (bajo o en cero) y ya se sabe quién lo atiende.
 */
export type GerenteParaRecarga = {
  tipo: 'gerente' | 'soporte';
  gerente: {
    nombre: string;
    cargo?: 'zona' | 'operaciones';
    esUsted: boolean;
    pais: string;
    pagoMovil: unknown;
  } | null;
} | null;

/** Lo que hace falta de `GET /datos/repartidor/recargas-pago-movil`: si hoy se puede recargar así. */
export type RecargaParaAyuda = {
  disponible: boolean;
  motivo: string | null;
  receptor: { nombre: string } | null;
} | null;

export type PasoAyudaRecarga =
  'tocar' | 'pagar' | 'yaPague' | 'enviar' | 'llega' | 'opciones' | 'verGerente' | 'soporte';

export type AyudaRecarga = {
  /** Quién lo atiende: su Gerente (con nombre) o Soporte Divoox cuando la zona no tiene Gerente. */
  quien: 'gerente' | 'soporte';
  nombre: string | null;
  cargo: 'zona' | 'operaciones';
  /**
   * «activo»: hoy puede pagar por pago móvil desde la app; «sin»: el país lo usa y hoy no se puede;
   * «sin_saldo»: quien vende no tiene saldo para vender ahora (no hay que pagarle todavía);
   * «no_aplica»: el país no usa pago móvil.
   */
  pagoMovil: 'activo' | 'sin' | 'sin_saldo' | 'no_aplica';
  /** A quién le paga el pago móvil cuando no es su Gerente (el responsable de la ciudad). */
  receptor: string | null;
  /** Los pasos que se le enseñan, en orden. Solo los que la pantalla real le deja dar. */
  pasos: PasoAyudaRecarga[];
};

// Los pasos de la pantalla real (Billetera › «Comprar saldo» › «Ya pagué» › «Enviar a mi Gerente»).
const PASOS_APP: PasoAyudaRecarga[] = ['tocar', 'pagar', 'yaPague', 'enviar', 'llega'];

export function ayudaRecarga(
  tarjeta: TarjetaSaldo | null,
  mi: GerenteParaRecarga,
  recarga: RecargaParaAyuda = null,
): AyudaRecarga | null {
  if (!tarjeta || tarjeta.nivel === 'ok' || !mi) return null;
  const g = mi.gerente;
  // El propio Gerente no necesita que le digan quién es su Gerente.
  if (g?.esUsted) return null;
  const receptor = recarga?.disponible ? (recarga.receptor?.nombre ?? null) : null;
  // Si hoy NO se puede pagar por la app, nunca se le dice que pague: se le manda a ver las formas de
  // comprar que hay en su ciudad y a preguntar antes de transferir.
  const estado = (usa: boolean, puesto: boolean): AyudaRecarga['pagoMovil'] =>
    recarga
      ? recarga.disponible
        ? 'activo'
        : recarga.motivo === 'sin_saldo'
          ? 'sin_saldo'
          : usa
            ? 'sin'
            : 'no_aplica'
      : !usa
        ? 'no_aplica'
        : puesto
          ? 'activo'
          : 'sin';
  if (mi.tipo !== 'gerente' || !g) {
    const pagoMovil = recarga?.disponible
      ? 'activo'
      : recarga?.motivo === 'sin_saldo'
        ? 'sin_saldo'
        : 'no_aplica';
    return {
      quien: 'soporte',
      nombre: null,
      cargo: 'zona',
      pagoMovil,
      receptor,
      pasos: pagoMovil === 'activo' ? PASOS_APP : ['opciones', 'soporte'],
    };
  }
  const pagoMovil = estado(usaPagoMovil(g.pais), Boolean(g.pagoMovil));
  return {
    quien: 'gerente',
    nombre: g.nombre,
    cargo: g.cargo ?? 'zona',
    pagoMovil,
    receptor: receptor && receptor !== g.nombre ? receptor : null,
    pasos: pagoMovil === 'activo' ? PASOS_APP : ['opciones', 'verGerente'],
  };
}

export const TEXTOS_AYUDA_RECARGA = {
  es: {
    titulo: 'Cómo recargar tu saldo',
    tuGerente: (n: string) => `Tu Gerente de Zona es ${n}.`,
    tuGerenteOperaciones: (n: string) => `Te atiende ${n}, del equipo de tu Gerente de Zona.`,
    soporte: 'Tu zona la atiende Soporte Divoox.',
    pmActivo: 'Pago móvil activo',
    pmCobra: (n: string) => `Pago móvil activo: en tu ciudad cobra ${n}`,
    pmSin: 'Hoy no hay pago móvil por la app en tu ciudad. No transfieras dinero.',
    pmSinSaldo: 'Hoy no hay saldo para venderte por pago móvil. No pagues todavía.',
    pasos: {
      tocar: 'Toca «Recargar saldo». Verás los datos del pago móvil.',
      pagar: 'Paga desde tu banco a ese pago móvil.',
      yaPague: 'Toca «Ya pagué»: escribe el monto, la referencia y tu banco, y adjunta la captura.',
      enviar: 'Toca «Enviar a mi Gerente».',
      llega: 'Tu saldo llega cuando se confirme el pago, y vuelves a recibir carreras.',
      opciones: 'Toca «Recargar saldo» para ver las formas de comprar que hay hoy en tu ciudad.',
      verGerente:
        'Si tienes dudas, toca «Ver a mi Gerente» y pregúntale. No transfieras dinero antes de que te confirme.',
      soporte: 'Si no ves una forma de comprar, escribe a Soporte Divoox y te ayudamos.',
    } as Record<PasoAyudaRecarga, string>,
    recargar: 'Recargar saldo',
    verGerente: 'Ver a mi Gerente',
    escribirSoporte: 'Escribir a Soporte',
  },
  en: {
    titulo: 'How to top up your balance',
    tuGerente: (n: string) => `Your Zone Manager is ${n}.`,
    tuGerenteOperaciones: (n: string) => `${n}, from your Zone Manager’s team, helps you.`,
    soporte: 'Divoox Support looks after your zone.',
    pmActivo: 'Mobile payment is on',
    pmCobra: (n: string) => `Mobile payment is on: ${n} collects in your city`,
    pmSin: 'No mobile payment in the app in your city today. Don’t send money.',
    pmSinSaldo: 'No balance to sell you by mobile payment today. Don’t pay yet.',
    pasos: {
      tocar: 'Tap “Top up balance”. You’ll see the mobile payment details.',
      pagar: 'Pay to that mobile payment from your bank.',
      yaPague:
        'Tap “I paid”: enter the amount, the reference and your bank, and attach the screenshot.',
      enviar: 'Tap “Send to my Manager”.',
      llega: 'Your balance arrives once the payment is confirmed, and trips come in again.',
      opciones: 'Tap “Top up balance” to see the ways to buy in your city today.',
      verGerente:
        'If you have questions, tap “See my Manager” and ask. Don’t send money before they confirm.',
      soporte: 'If you don’t see a way to buy, message Divoox Support and we’ll help.',
    } as Record<PasoAyudaRecarga, string>,
    recargar: 'Top up balance',
    verGerente: 'See my Manager',
    escribirSoporte: 'Message Support',
  },
};

/**
 * C-AYUDA-PARA-RECARGAR: el aviso al celular «te quedaste sin saldo» o «te queda saldo para N
 * carreras» abre el saldo, donde se recarga. Antes el toque no hacía nada: abría la app donde estuviera.
 */
export function esAvisoDeSaldo(d: Record<string, unknown>): boolean {
  return d.tipo === 'saldo_bajo';
}

/**
 * C-AYUDA-PARA-RECARGAR: «le falta algo del registro» NO cuenta la falta de saldo. Con los papeles al
 * día y el saldo en cero, el inicio decía «Termina tus papeles» y la barra «Activa tu cuenta» abría
 * los papeles: lo mandaba a buscar un papel que no faltaba, cuando lo que tenía que hacer era recargar.
 */
export function leFaltaDelRegistro(
  faltas:
    | readonly { quien: string; clave: string; pedido?: unknown; noFrena?: boolean }[]
    | null
    | undefined,
): boolean {
  return Boolean(
    faltas?.some(
      (f) =>
        f.quien === 'conductor' &&
        f.clave !== 'desconectado' &&
        f.clave !== 'sin_saldo' &&
        // C-PEDIDO-SE-SUBE: lo que se le pidió otra vez a quien ya trabaja no es su registro.
        !(f.pedido && f.noFrena),
    ),
  );
}
