import type { SituacionApp } from '@tumbite/compartido';
import { hayCierreAbierto } from './versionesVistas';

/**
 * C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026) — la actualización flexible de Google Play, sin pantalla
 * (se prueba sola): bajar la versión nueva mientras el conductor sigue trabajando e instalarla cuando
 * no le corta nada. El módulo nativo (packages/actualizar-play) lo pasa la app.
 */
export type EstadoPlay = {
  descarga: 'ninguna' | 'descargando' | 'descargada' | 'instalando' | 'fallida';
  bajados: number;
  total: number;
};
export type PlayDescarga = {
  estado(): Promise<EstadoPlay>;
  /** Abre el permiso de Google Play para bajarla dentro de la app. */
  flexible(): Promise<'aceptada' | 'cancelada' | 'no-disponible'>;
  /** Instala lo ya bajado; con la app a la vista, la reinicia. */
  completar(): Promise<boolean>;
};

/** «Actualizar»: primero dentro de la app; si Play no la ofrece (o es un iPhone), la tienda. */
export async function pedirDescarga(
  play: PlayDescarga | null,
  abrirTienda: () => void,
): Promise<'descargando' | 'cancelada' | 'tienda'> {
  const r = play ? await play.flexible().catch(() => 'no-disponible' as const) : 'no-disponible';
  if (r === 'aceptada') return 'descargando';
  if (r === 'cancelada') return 'cancelada';
  abrirTienda();
  return 'tienda';
}

/**
 * Reinicia para instalar solo cuando no corta nada: se le pregunta al servidor en ese momento. Nunca
 * con un viaje, un pedido, una oferta sonando o el cobro todavía en pantalla, ni sin saberlo. `sola` (la app en segundo plano), solo
 * desconectado; conectado y esperando, únicamente si él lo toca.
 */
export async function reiniciarSiPuede(
  play: PlayDescarga,
  situacion: () => Promise<SituacionApp>,
  como: 'toque' | 'sola',
): Promise<'reiniciando' | 'ocupado' | 'sin-saber' | 'sin-descarga'> {
  const e = await play.estado().catch(() => null);
  if (e?.descarga !== 'descargada') return 'sin-descarga';
  const s = await situacion().catch(() => null);
  if (!s) return 'sin-saber';
  if (s.trabajando || hayCierreAbierto()) return 'ocupado';
  if (como === 'sola' && (s.conectado || s.recienTermino)) return 'ocupado';
  return (await play.completar().catch(() => false)) ? 'reiniciando' : 'sin-descarga';
}

/**
 * La pantalla completa de Play se abre sola una vez. Al volver a la app, solo si Play dice que quedó a
 * medias y pasó un minuto: antes se relanzaba en cada vuelta y el conductor no podía salir de ahí.
 */
export function debeRelanzar(p: {
  ultimaVez: number | null;
  ahora: number;
  aMedias: boolean;
}): boolean {
  if (p.ultimaVez === null) return true;
  return p.aMedias && p.ahora - p.ultimaVez >= 60_000;
}

const FUERA_PARA_VOLVER_MS = 30 * 60_000;
/** La tarjeta cerrada vuelve al abrir la app otra vez: tras media hora fuera (o al arrancar de cero). */
export function vuelveATocarla(salioEn: number | null, ahora: number): boolean {
  return salioEn !== null && ahora - salioEn >= FUERA_PARA_VOLVER_MS;
}

export function mostrarTarjeta(p: {
  hayNueva: boolean;
  /** Con un viaje, un pedido, una ruta o una oferta a la vista. */
  ocupado: boolean;
  cerrada: boolean;
  descargada: boolean;
}): boolean {
  return p.hayNueva && !p.ocupado && (!p.cerrada || p.descargada);
}

/** 0 a 100, o null si Play todavía no dice cuánto pesa. */
export function porcentaje(e: EstadoPlay): number | null {
  return e.total > 0 ? Math.min(100, Math.round((e.bajados / e.total) * 100)) : null;
}
