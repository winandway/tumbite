import { rutaInternaDeEnlace } from '@tumbite/compartido';

/**
 * C-ENLACES-ABREN-APP: el enlace de divoox.com con que se abrió la app (Universal Link o App Link)
 * entra a su pantalla: /app/order/<id> → el pedido; los seguimientos compartidos → /pagina.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return rutaInternaDeEnlace('cliente', path);
  } catch {
    return '/';
  }
}
