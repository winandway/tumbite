/**
 * C-AVISOS-PRIMER-PLANO: la regla pura (sin react-native) de cómo se muestra un aviso con la app
 * abierta. La usa `useAvisosPrimerPlano` (avisosPrimerPlano.ts).
 */

import { TIPO_DESPERTAR_UBICACION, TIPO_OFERTA_PANTALLA } from '@tumbite/compartido';
import { queHacerConElTimbre } from './timbreLlamadaRegla';

/** Los tipos de oferta que tienen hoja con alarma propia en Driver. */
export const OFERTAS_CON_HOJA = new Set(['oferta_operacion', 'oferta_pedido']);

/**
 * C-OFERTA-NO-DISPONIBLE (8 dic 2026): de un aviso de oferta tocado, cuál oferta es (viaje/envío o
 * comida), para preguntar si sigue. null si no es una oferta o es un aviso viejo sin su id.
 */
export function ofertaDelToque(
  datos: Record<string, unknown> | null | undefined,
): { id: string; tipo: 'oferta_operacion' | 'oferta_pedido' } | null {
  const tipo = datos?.tipo;
  const id =
    tipo === 'oferta_operacion'
      ? datos?.operacionId
      : tipo === 'oferta_pedido'
        ? datos?.pedidoOferta
        : null;
  if ((tipo !== 'oferta_operacion' && tipo !== 'oferta_pedido') || typeof id !== 'string' || !id)
    return null;
  return { id, tipo };
}

/**
 * C-AVISO-DE-PAPELES-ABRE-PAPELES (25 dic 2026) — todos los países. Los avisos en que el equipo pide,
 * aprueba o recuerda un papel (`tipo: 'papeles'`: cédula, cara, licencia, papeles del vehículo, plazo)
 * abren «Tus papeles» al tocarlos. Antes Driver no tenía regla para ese tipo: el toque abría la app
 * donde estuviera y el conductor no encontraba qué le pedían.
 */
export function esAvisoDePapeles(datos: Record<string, unknown> | null | undefined): boolean {
  return datos?.tipo === 'papeles';
}

export type ComportamientoAviso = {
  shouldShowBanner: boolean;
  shouldShowList: boolean;
  shouldPlaySound: boolean;
  shouldSetBadge: boolean;
};

/**
 * `alFrente`: si la app está a la vista cuando llega. Detrás (proceso vivo), la alarma de la hoja no
 * suena: todo aviso, la oferta también, sale arriba con el sonido de su canal
 * (C-OFERTA-SUENA-EN-SEGUNDO-PLANO).
 */
export function comoMostrarEnPrimerPlano(
  datos: Record<string, unknown> | null | undefined,
  alFrente = true,
): {
  esOferta: boolean;
  comportamiento: ComportamientoAviso;
} {
  const tipo = typeof datos?.tipo === 'string' ? datos.tipo : '';
  // C-LLAMADA-SUENA: una sola llamada, un solo timbre, y ninguno si ya se contestó o se cerró.
  const timbre = queHacerConElTimbre(datos);
  if (timbre)
    return {
      esOferta: false,
      comportamiento: {
        shouldShowBanner: false,
        shouldShowList: timbre === 'suena',
        shouldPlaySound: timbre === 'suena',
        shouldSetBadge: false,
      },
    };
  // C-DESPERTAR-SIN-SENAL: el aviso silencioso que despierta a Driver nunca se muestra ni suena.
  if (tipo === TIPO_DESPERTAR_UBICACION)
    return {
      esOferta: false,
      comportamiento: {
        shouldShowBanner: false,
        shouldShowList: false,
        shouldPlaySound: false,
        shouldSetBadge: false,
      },
    };
  // C-OFERTA-SOBRE-BLOQUEO: la oferta como aviso de datos. Con la app al frente trae la hoja ya
  // (sin banner ni sonido: la hoja tiene su alarma); detrás, la pinta la tarea de fondo.
  if (tipo === TIPO_OFERTA_PANTALLA)
    return {
      esOferta: alFrente,
      comportamiento: {
        shouldShowBanner: false,
        shouldShowList: false,
        shouldPlaySound: false,
        shouldSetBadge: false,
      },
    };
  const esOferta = OFERTAS_CON_HOJA.has(tipo);
  const callado = esOferta && alFrente;
  return {
    esOferta,
    comportamiento: {
      shouldShowBanner: !callado,
      shouldShowList: true,
      shouldPlaySound: !callado,
      shouldSetBadge: false,
    },
  };
}
