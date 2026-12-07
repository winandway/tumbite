import { GOOGLE_PLAY, type Idioma, type Rol } from '@tumbite/compartido';

/**
 * C-CUENTA-OTRA-APP (2 dic 2026, Richard por Gerencia; caso de un Gerente de El Vigía que intentaba
 * entrar con su cuenta de conductor en la app de cliente) — todos los países. Cuando la cuenta es de
 * otra app, se dice CUÁL, con su enlace: «Esta cuenta es de conductor: entra en Divoox Driver».
 *
 * C-IOS-SIN-PLAY (6 dic 2026, auditoría del reenvío a Apple) — todos los países. En iPhone NO hay
 * enlace (enlace null, sin botón): los enlaces son de Google Play y una app de iPhone no puede mandar
 * a otra tienda. Queda el mensaje, que ya dice cuál app usar.
 */
export function appDeLaCuenta(
  rol: Rol,
  idioma: Idioma,
  sistema: string,
): { mensaje: string; boton: string; enlace: string | null } | null {
  const en = idioma === 'en';
  const play = (enlace: string) => (sistema === 'ios' ? null : enlace);
  if (rol === 'repartidor')
    return {
      mensaje: en
        ? 'This is a driver account: sign in with Divoox Driver.'
        : 'Esta cuenta es de conductor: entra en Divoox Driver.',
      boton: en ? 'Open Divoox Driver' : 'Abrir Divoox Driver',
      enlace: play(GOOGLE_PLAY.driver),
    };
  if (rol === 'restaurante')
    return {
      mensaje: en
        ? 'This is a business account: sign in with Divoox Merchant.'
        : 'Esta cuenta es de comercio: entra en Divoox Merchant.',
      boton: en ? 'Open Divoox Merchant' : 'Abrir Divoox Merchant',
      enlace: play(GOOGLE_PLAY.restaurantes),
    };
  if (rol === 'cliente')
    return {
      mensaje: en
        ? 'This is a customer account: sign in with the Divoox app.'
        : 'Esta cuenta es de cliente: entra en la app Divoox.',
      boton: en ? 'Open Divoox' : 'Abrir Divoox',
      enlace: play(GOOGLE_PLAY.cliente),
    };
  return null;
}
