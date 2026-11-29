import { rutaInternaDeEnlace } from '@tumbite/compartido';

/**
 * C-ENLACES-ABREN-APP: el enlace de divoox.com con que se abrió la app (Universal Link o App Link)
 * entra a su pantalla única; la pantalla lee el enlace (invitaciones, líder, código de equipo).
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return rutaInternaDeEnlace('restaurante', path);
  } catch {
    return '/';
  }
}
