import type { SituacionApp } from '@tumbite/compartido';
import type { PlayDescarga } from './actualizarDentro';
import { hayCierreAbierto } from './versionesVistas';

/**
 * C-LO-NUEVO-EN-TU-APP (30 dic 2026, Richard: no gastar los datos actualizando en la calle) — «Esperar al
 * wifi», sin pantalla (se prueba sola). Google Play siempre muestra su propio cuadro para confirmar: no hay
 * descarga callada. Por eso solo se abre con la app a la vista, con wifi, desconectado y sin nada en curso.
 */
export type RedDelTelefono = 'wifi' | 'datos' | 'otra' | 'ninguna';

/**
 * ¿Se ofrece esperar? Solo si esta versión no es obligatoria para él, Play la puede bajar dentro de la app
 * y se sabe la red. Con wifi no hay nada que esperar.
 */
export const seOfreceEsperar = (p: {
  obligatoria: boolean;
  conPlay: boolean;
  red: RedDelTelefono | null;
  esperando: boolean;
}): boolean => !p.obligatoria && p.conPlay && !p.esperando && p.red !== null && p.red !== 'wifi';

/** ¿Sigue vigente su elección? Es para UNA versión: la siguiente se vuelve a preguntar. */
export const sigueEsperando = (guardada: string | null, version: string | null): boolean =>
  Boolean(version) && guardada === version;

export async function bajarSiHayWifi(p: {
  play: PlayDescarga;
  red: () => RedDelTelefono | null;
  situacion: () => Promise<SituacionApp>;
  /** La app está a la vista y nada la ocupa. Se vuelve a mirar después de cada espera. */
  libre: () => boolean;
}): Promise<'esperando' | 'descargando' | 'cancelada' | 'no-disponible'> {
  const quieto = () => p.libre() && !hayCierreAbierto() && p.red() === 'wifi';
  if (!quieto()) return 'esperando';
  const e = await p.play.estado().catch(() => null);
  if (!e) return 'esperando';
  if (e.descarga === 'descargando' || e.descarga === 'descargada' || e.descarga === 'instalando')
    return 'descargando';
  const s = await p.situacion().catch(() => null);
  if (!s || s.trabajando || s.conectado || s.recienTermino || !quieto()) return 'esperando';
  const r = await p.play.flexible().catch(() => 'no-disponible' as const);
  return r === 'aceptada' ? 'descargando' : r;
}
