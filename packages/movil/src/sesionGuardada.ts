import { esquemaUsuario, type Rol, type Usuario } from '@tumbite/compartido';

/**
 * C-SESION-SOBREVIVE-ACTUALIZACION (21 dic 2026). Lo que el teléfono guarda de la sesión y cómo
 * arranca la app con eso, como Uber y DoorDash: la sesión dura, sobrevive a cada actualización y
 * abre al instante; el servidor la confirma por detrás y solo la cierra un «sesión terminada»
 * (la persona salió, cambió la clave, la suspendieron o entró en otro teléfono).
 *
 * - La llave (token) y la persona van en el llavero seguro (Keystore/Keychain), que conserva lo
 *   guardado al actualizar.
 * - El último correo con que se entró va en el almacén normal: si algún día hay que volver a entrar,
 *   la casilla ya lo trae y el teléfono ofrece la clave guardada.
 *
 * Sin React Native: se prueba con una memoria de mentira que «sobrevive» a la actualización.
 */
export type Guardado = {
  leer: (k: string) => Promise<string | null> | string | null;
  guardar: (k: string, v: string) => Promise<void> | void;
  borrar: (k: string) => Promise<void> | void;
};

export const LLAVE_TOKEN = 'tumbite.sesion';
export const LLAVE_USUARIO = 'tumbite.sesion.usuario';
export const LLAVE_ULTIMO_CORREO = 'divoox.ultimo-correo';

export type SesionGuardada = { token: string; usuario: Usuario | null };

export type PlanArranque =
  | { tipo: 'abrir'; token: string; usuario: Usuario }
  | { tipo: 'confirmar'; token: string }
  | { tipo: 'entrar' };

/** Guarda la sesión nueva: la llave y la persona (la persona es lo que deja abrir sin esperar). */
export async function guardarSesion(g: Guardado, token: string, usuario: Usuario): Promise<void> {
  await g.guardar(LLAVE_TOKEN, token);
  await guardarPersona(g, usuario);
}

/** Pone al día la persona guardada (nombre, idioma o papel cambiaron en el servidor). */
export async function guardarPersona(g: Guardado, usuario: Usuario): Promise<void> {
  try {
    await g.guardar(LLAVE_USUARIO, JSON.stringify(usuario));
  } catch (e) {
    // Sin la persona guardada la app sigue: el próximo arranque confirma con el servidor.
    console.warn('sesión: no se pudo guardar la persona', e);
  }
}

/** Lo guardado en el teléfono; null si no hay llave (o el llavero no se deja leer). */
export async function leerSesionGuardada(g: Guardado): Promise<SesionGuardada | null> {
  let token: string | null;
  try {
    token = await g.leer(LLAVE_TOKEN);
  } catch (e) {
    console.error('sesión: el llavero no se dejó leer', e);
    return null;
  }
  if (!token) return null;
  let usuario: Usuario | null = null;
  try {
    const crudo = await g.leer(LLAVE_USUARIO);
    if (crudo) {
      const p = esquemaUsuario.safeParse(JSON.parse(crudo));
      usuario = p.success ? p.data : null;
    }
  } catch {
    usuario = null;
  }
  return { token, usuario };
}

/** Borra la llave y la persona (salir, sesión terminada, otra cuenta). */
export async function borrarSesionGuardada(g: Guardado): Promise<void> {
  await g.borrar(LLAVE_TOKEN);
  await Promise.resolve(g.borrar(LLAVE_USUARIO)).catch(() => undefined);
}

/**
 * Cómo arranca la app con lo guardado:
 *  - `abrir`: hay llave y persona de un papel de esta app → abre ya; se confirma por detrás.
 *  - `confirmar`: hay llave pero no la persona (la guardó una versión anterior, o es de otro papel)
 *    → se confirma con el servidor antes de abrir, como siempre.
 *  - `entrar`: no hay nada → pantalla de entrar.
 */
export function planDeArranque(guardada: SesionGuardada | null, roles: Rol[]): PlanArranque {
  if (!guardada) return { tipo: 'entrar' };
  const { token, usuario } = guardada;
  if (usuario && roles.includes(usuario.rol)) return { tipo: 'abrir', token, usuario };
  return { tipo: 'confirmar', token };
}

const PARECE_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Recuerda el correo con que se entró (para tenerlo escrito si algún día hay que volver a entrar). */
export async function recordarUltimoCorreo(g: Guardado, correo: string): Promise<void> {
  const limpio = correo.trim().toLowerCase();
  if (!PARECE_CORREO.test(limpio)) return;
  await Promise.resolve(g.guardar(LLAVE_ULTIMO_CORREO, limpio)).catch(() => undefined);
}

/** El último correo con que se entró en este teléfono ('' si no hay). */
export async function leerUltimoCorreo(g: Guardado): Promise<string> {
  try {
    const c = await g.leer(LLAVE_ULTIMO_CORREO);
    return c && PARECE_CORREO.test(c) ? c : '';
  } catch {
    return '';
  }
}

/** Al borrar la cuenta, el teléfono la olvida del todo. */
export async function olvidarUltimoCorreo(g: Guardado): Promise<void> {
  await Promise.resolve(g.borrar(LLAVE_ULTIMO_CORREO)).catch(() => undefined);
}
