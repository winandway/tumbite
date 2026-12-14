/**
 * C-ENLACE-INVITA-SOLO (14 dic 2026, orden de Richard por Gerencia: «la idea es que sea un link de
 * referido… cuando la persona se registre, ya se va a registrar directamente con el usuario de esa
 * persona, sin necesidad de meterlo manualmente») — todos los países · clientes, conductores y comercios.
 *
 * El enlace de invitación (divoox.com/join/<código>) deja la invitación guardada y el registro la aplica
 * solo, sin que nadie escriba un código:
 * - En la web: la página del enlace deja la cookie `divoox_invitacion` en divoox.com. Todo registro en
 *   la web (la app de clientes, Driver y el panel de comercios) la manda sola al servidor.
 * - En Android: el botón de Google Play lleva `referrer=invitacion=<código>`. La app ya manda ese
 *   «Install Referrer» al registrarse (C-META-MEDICION) y el servidor saca de ahí la invitación: sirve
 *   también con las versiones de la app que ya están en la tienda.
 * - En iPhone: Apple no pasa nada a la app nueva. El botón principal abre el registro en la web con la
 *   invitación puesta; si la app ya está instalada, el enlace la abre (C-ENLACES-ABREN-APP).
 *
 * Una invitación que llega sola NUNCA frena el registro: si no vale para ese tipo de cuenta o esa
 * ciudad, se ignora en silencio. Solo un código escrito a mano se corrige en su casilla.
 *
 * Sin importaciones: la leen la web, las apps, el servidor y las pruebas.
 */

/** La cookie de divoox.com con la invitación del último enlace abierto. */
export const COOKIE_INVITACION = 'divoox_invitacion';
/** La clave dentro del Install Referrer de Google Play. */
export const REFERRER_INVITACION = 'invitacion';
/** Cuánto dura guardada: 30 días, como la cookie de origen de los anuncios. */
export const DIAS_INVITACION = 30;

/** Un código de invitación bien formado (equipo o personal), en mayúsculas; si no, null. */
export function codigoInvitacion(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const c = v.trim().toUpperCase();
  return /^[A-Z0-9]{4,20}$/.test(c) ? c : null;
}

/** La invitación dentro de un Install Referrer («utm_source=x&invitacion=ABCD») o null. */
export function invitacionDelReferrer(referrer: string | null | undefined): string | null {
  if (!referrer) return null;
  let texto = referrer.slice(0, 1000);
  // Play a veces lo entrega codificado una vez más («invitacion%3DABCD»).
  if (!texto.includes('=') && texto.includes('%3D')) {
    try {
      texto = decodeURIComponent(texto);
    } catch {
      return null;
    }
  }
  return codigoInvitacion(new URLSearchParams(texto).get(REFERRER_INVITACION));
}

/** El enlace de Google Play que lleva la invitación a la app (la lee el Install Referrer). */
export function tiendaConInvitacion(tienda: string, codigo: string | null | undefined): string {
  const c = codigoInvitacion(codigo);
  if (!c) return tienda;
  const referrer = encodeURIComponent(`${REFERRER_INVITACION}=${c}`);
  return `${tienda}${tienda.includes('?') ? '&' : '?'}referrer=${referrer}`;
}

/** La cookie que deja la página del enlace (30 días, para todo divoox.com). */
export function cookieInvitacion(codigo: string, seguro: boolean): string | null {
  const c = codigoInvitacion(codigo);
  if (!c) return null;
  return `${COOKIE_INVITACION}=${c}; Path=/; Max-Age=${DIAS_INVITACION * 86_400}; SameSite=Lax${seguro ? '; Secure' : ''}`;
}

/** La cookie vacía que la borra (al crear la cuenta). */
export const COOKIE_INVITACION_BORRAR = `${COOKIE_INVITACION}=; Path=/; Max-Age=0; SameSite=Lax`;

/** La invitación guardada en un encabezado Cookie (o `document.cookie`), o null. */
export function invitacionDeCookies(cookies: string | null | undefined): string | null {
  for (const parte of (cookies ?? '').split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === COOKIE_INVITACION) return codigoInvitacion(v.join('='));
  }
  return null;
}

/**
 * La invitación que llegó sola: primero la de Google Play (es la de ESTE celular), después la cookie
 * de la web. Un código escrito a mano siempre manda sobre las dos.
 */
export function invitacionQueLlegoSola(p: {
  referrer?: string | null;
  cookies?: string | null;
}): string | null {
  return invitacionDelReferrer(p.referrer) ?? invitacionDeCookies(p.cookies);
}
