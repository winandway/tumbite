import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { OfertaBloqueo } from '@tumbite/oferta-bloqueo';
import {
  CANAL_OFERTAS,
  CAPACIDAD_OFERTA_PANTALLA_COMPLETA,
  type CaminoAvisoPuesto,
  codigoAvisoPuesto,
  leerOfertaPantalla,
} from '@tumbite/compartido';
import { registrarCapacidadesExtra } from '@tumbite/movil';
import { contarAvisoPuesto } from './avisoPuesto';
import { avisoSobraConAppAbierta } from './ofertaBloqueoLogica';

/**
 * C-OFERTA-SOBRE-BLOQUEO (21 dic 2026, Richard en Novi: con el celular bloqueado la oferta solo
 * sonaba; tuvo que poner el PIN y abrir la app, y le quedaban cuatro segundos). Driver pinta la
 * oferta como una llamada que entra: encima del bloqueo, a pantalla completa.
 */

/** ¿Este teléfono puede abrir la oferta encima del bloqueo? */
export function puedeOfertaSobreBloqueo(): boolean {
  if (Platform.OS !== 'android' || !OfertaBloqueo) return false;
  try {
    return OfertaBloqueo.puedePantallaCompleta();
  } catch {
    return false;
  }
}

// El registro del teléfono (useAvisosCelular) se lo dice al servidor; al activar el permiso y volver
// a la app, se registra de nuevo solo.
registrarCapacidadesExtra(() =>
  puedeOfertaSobreBloqueo() ? [CAPACIDAD_OFERTA_PANTALLA_COMPLETA] : [],
);

/** C-AVISO-PUESTO: qué le impedía sonar al canal de ofertas (`nd` si el módulo no lo sabe decir). */
function comoSuena(): string {
  try {
    return OfertaBloqueo?.comoSuena(CANAL_OFERTAS) ?? 'nd';
  } catch {
    return 'nd';
  }
}

/**
 * La tarea de fondo recibió un aviso de datos: si es una oferta, se pinta. Con la app a la vista no
 * hace nada (el aviso trae la hoja por `useAvisosPrimerPlano`). Si el aviso nativo no se pudo poner,
 * sale uno normal por el canal de ofertas: la oferta nunca se pierde.
 */
export async function ofertaDesdeFondo(data: unknown): Promise<boolean> {
  const o = leerOfertaPantalla(data);
  if (!o) return false;
  if (AppState.currentState === 'active') return true;
  let puesto = false;
  try {
    puesto = OfertaBloqueo?.mostrar(o.id, o.titulo, o.cuerpo, o.segundos, CANAL_OFERTAS) ?? false;
  } catch (e) {
    console.warn('oferta sobre el bloqueo: no se pudo poner el aviso', e);
  }
  let camino: CaminoAvisoPuesto = puesto ? 'nativo' : 'normal';
  if (!puesto)
    await Notifications.scheduleNotificationAsync({
      content: {
        title: o.titulo,
        body: o.cuerpo,
        data: o.datos,
        priority: Notifications.AndroidNotificationPriority.MAX,
      },
      trigger: { channelId: CANAL_OFERTAS },
    }).catch((e: unknown) => {
      camino = 'no';
      console.warn('oferta sobre el bloqueo: tampoco salió el normal', e);
    });
  // C-AVISO-PUESTO: solo cuando el aviso ya está puesto; nunca lanza y tiene su tope de tiempo.
  if (o.datos.tipo === 'oferta_operacion')
    await contarAvisoPuesto(o.id, codigoAvisoPuesto(camino, comoSuena()));
  return true;
}

/** Con la app a la vista: quita los avisos que ya sobran (la oferta y «ya no es tuya»). */
export async function limpiarAvisosAlAbrir(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    OfertaBloqueo?.quitar(null);
    const avisos = await Notifications.getPresentedNotificationsAsync();
    for (const a of avisos)
      if (avisoSobraConAppAbierta(a.request.content.data as Record<string, unknown>))
        await Notifications.dismissNotificationAsync(a.request.identifier);
  } catch (e) {
    console.warn('avisos: no se pudieron limpiar al abrir', e);
  }
}

export function sobreBloqueo(): boolean {
  try {
    return OfertaBloqueo?.sobreBloqueo() ?? false;
  } catch {
    return false;
  }
}

export function soltarBloqueo() {
  try {
    OfertaBloqueo?.soltar();
  } catch {
    /* sin módulo: nada que soltar */
  }
}

export function pedirDesbloqueo() {
  try {
    OfertaBloqueo?.pedirDesbloqueo();
  } catch {
    /* sin módulo: nada que pedir */
  }
}

export function abrirAjustePantallaCompleta(): boolean {
  try {
    return OfertaBloqueo?.abrirAjuste() ?? false;
  } catch {
    return false;
  }
}

export const hayModuloOfertaBloqueo = Platform.OS === 'android' && OfertaBloqueo != null;
