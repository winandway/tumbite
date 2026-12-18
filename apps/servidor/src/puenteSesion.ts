import type { UsuarioSesion } from './sesion';

/**
 * C-KYC-ZONA — la sesión de una petición que arma el propio servidor (el puente del panel de la
 * ciudad hacia las rutas de Verificaciones). Solo el código del servidor puede poner una: la clave es
 * el objeto `Request` que el puente crea, así que nada que llegue de afuera (cabecera, cookie, cuerpo)
 * la puede falsificar. `cargarSesion` la usa en lugar de leer la cookie.
 */
const sesionesPuente = new WeakMap<Request, UsuarioSesion>();

export function ponerSesionPuente(req: Request, usuario: UsuarioSesion) {
  sesionesPuente.set(req, usuario);
}

export function sesionPuente(req: Request): UsuarioSesion | undefined {
  return sesionesPuente.get(req);
}
