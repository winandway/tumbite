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
    telefonoUrl: string | null;
    whatsappUrl: string | null;
    pagoMovil: unknown;
  } | null;
} | null;

/** Lo que hace falta de `GET /datos/repartidor/recargas-pago-movil`: si hoy se puede recargar así. */
export type RecargaParaAyuda = {
  disponible: boolean;
  motivo: string | null;
  receptor: { nombre: string } | null;
} | null;

export type AyudaRecarga = {
  /** Quién lo atiende: su Gerente (con nombre) o Soporte Divoox cuando la zona no tiene Gerente. */
  quien: 'gerente' | 'soporte';
  nombre: string | null;
  cargo: 'zona' | 'operaciones';
  /**
   * «activo»: hoy puede pagar por pago móvil desde la app; «sin»: el país lo usa y hoy no se puede
   * (no lo tiene puesto, no está encendido en la ciudad o no hay saldo para vender); «no_aplica»:
   * el país no usa pago móvil.
   */
  pagoMovil: 'activo' | 'sin' | 'no_aplica';
  /** A quién le paga el pago móvil (puede ser el responsable de la ciudad y no su Gerente). */
  receptor: string | null;
  whatsappUrl: string | null;
  telefonoUrl: string | null;
  /** Los pasos que se le enseñan, en orden. */
  pasos: ('tocar' | 'monto' | 'pagar' | 'enviar' | 'escribir' | 'acordar' | 'llega')[];
};

const PASOS_APP: AyudaRecarga['pasos'] = ['tocar', 'monto', 'pagar', 'enviar', 'llega'];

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
  if (mi.tipo !== 'gerente' || !g)
    return {
      quien: 'soporte',
      nombre: null,
      cargo: 'zona',
      pagoMovil: recarga?.disponible ? 'activo' : 'no_aplica',
      receptor,
      whatsappUrl: null,
      telefonoUrl: null,
      pasos: recarga?.disponible ? PASOS_APP : ['tocar', 'monto', 'llega'],
    };
  // Con la respuesta del servidor manda ella (dice si HOY se puede); mientras llega, lo que el
  // Gerente tiene puesto en sus datos.
  const pagoMovil = !usaPagoMovil(g.pais)
    ? 'no_aplica'
    : (recarga ? recarga.disponible : Boolean(g.pagoMovil))
      ? 'activo'
      : 'sin';
  return {
    quien: 'gerente',
    nombre: g.nombre,
    cargo: g.cargo ?? 'zona',
    pagoMovil,
    receptor: receptor && receptor !== g.nombre ? receptor : null,
    whatsappUrl: g.whatsappUrl,
    telefonoUrl: g.telefonoUrl,
    pasos: pagoMovil === 'activo' ? PASOS_APP : ['escribir', 'acordar', 'llega'],
  };
}

export const TEXTOS_AYUDA_RECARGA = {
  es: {
    titulo: 'Cómo recargar tu saldo',
    tuGerente: (n: string) => `Tu Gerente de Zona es ${n} y te vende el saldo.`,
    tuGerenteOperaciones: (n: string) => `Te atiende ${n}, del equipo de tu Gerente de Zona.`,
    soporte: 'Tu zona la atiende Soporte Divoox. Recargas aquí mismo, en la app.',
    pmActivo: 'Pago móvil activo',
    pmCobra: (n: string) => `Pago móvil activo: en tu ciudad cobra ${n}`,
    pmSin: 'Hoy no hay pago móvil por la app',
    pasos: {
      tocar: 'Toca «Recargar saldo».',
      monto: 'Escribe cuánto saldo quieres.',
      pagar: 'Paga a su pago móvil desde tu banco. La app te muestra los datos y el monto exacto.',
      enviar: 'Escribe la referencia, adjunta la captura y envíala.',
      escribir:
        'Escríbele por WhatsApp y dile cuánto saldo quieres. No transfieras antes de hablar.',
      acordar: 'Acuerda cómo pagarle. Te carga el saldo desde su panel.',
      llega: 'Tu saldo llega apenas se confirme el pago, y vuelves a recibir carreras.',
    } as Record<AyudaRecarga['pasos'][number], string>,
    recargar: 'Recargar saldo',
    whatsapp: 'WhatsApp',
    llamar: 'Llamar',
    escribirSoporte: 'Escribir a Soporte',
    mensaje: 'Hola, soy conductor de tu equipo en Divoox y quiero recargar saldo.',
  },
  en: {
    titulo: 'How to top up your balance',
    tuGerente: (n: string) => `Your Zone Manager is ${n} and sells you balance.`,
    tuGerenteOperaciones: (n: string) => `${n}, from your Zone Manager’s team, helps you.`,
    soporte: 'Divoox Support looks after your zone. You top up right here, in the app.',
    pmActivo: 'Mobile payment is on',
    pmCobra: (n: string) => `Mobile payment is on: ${n} collects in your city`,
    pmSin: 'No mobile payment in the app today',
    pasos: {
      tocar: 'Tap “Top up balance”.',
      monto: 'Enter how much balance you want.',
      pagar:
        'Pay to their mobile payment from your bank. The app shows the details and the exact amount.',
      enviar: 'Enter the reference, attach the screenshot and send it.',
      escribir:
        'Message them on WhatsApp and say how much balance you want. Don’t send money before you talk.',
      acordar: 'Agree on how to pay them. They add the balance from their panel.',
      llega: 'Your balance arrives as soon as the payment is confirmed, and trips come in again.',
    } as Record<AyudaRecarga['pasos'][number], string>,
    recargar: 'Top up balance',
    whatsapp: 'WhatsApp',
    llamar: 'Call',
    escribirSoporte: 'Message Support',
    mensaje: 'Hi, I am a driver on your Divoox team and I want to top up my balance.',
  },
};

/** El enlace de WhatsApp del Gerente con el saludo ya escrito (pide saldo, no solo saluda). */
export function whatsappParaRecargar(url: string, idioma: 'es' | 'en' | string): string {
  const t = idioma === 'en' ? TEXTOS_AYUDA_RECARGA.en : TEXTOS_AYUDA_RECARGA.es;
  return `${url}${url.includes('?') ? '&' : '?'}text=${encodeURIComponent(t.mensaje)}`;
}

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
  faltas: readonly { quien: string; clave: string }[] | null | undefined,
): boolean {
  return Boolean(
    faltas?.some(
      (f) => f.quien === 'conductor' && f.clave !== 'desconectado' && f.clave !== 'sin_saldo',
    ),
  );
}
