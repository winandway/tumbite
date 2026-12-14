import { describe, expect, it } from 'vitest';
import {
  GOOGLE_PLAY,
  cookieInvitacion,
  invitacionDeCookies,
  invitacionDelReferrer,
  invitacionQueLlegoSola,
  tiendaConInvitacion,
} from './index';

/**
 * C-ENLACE-INVITA-SOLO (14 dic 2026) — todos los países. La invitación viaja sola: en la cookie de
 * divoox.com y en el enlace de Google Play (Install Referrer). Nadie escribe el código.
 */
describe('C-ENLACE-INVITA-SOLO · la pieza compartida', () => {
  it('el botón de Google Play lleva la invitación en el referrer, y la app la vuelve a leer', () => {
    const url = tiendaConInvitacion(GOOGLE_PLAY.cliente, 'ejemplo01');
    expect(url).toBe(`${GOOGLE_PLAY.cliente}&referrer=invitacion%3DEJEMPLO01`);
    const referrer = decodeURIComponent(new URL(url).searchParams.get('referrer')!);
    expect(invitacionDelReferrer(referrer)).toBe('EJEMPLO01');
    // Play a veces lo entrega codificado una vez más, o junto con las marcas de un anuncio.
    expect(invitacionDelReferrer('invitacion%3DEJEMPLO01')).toBe('EJEMPLO01');
    expect(invitacionDelReferrer('utm_source=meta&invitacion=EJEMPLO01')).toBe('EJEMPLO01');
  });
  it('lo raro no pasa: ni símbolos, ni vacío, ni un código sin forma', () => {
    expect(tiendaConInvitacion(GOOGLE_PLAY.driver, '<script>')).toBe(GOOGLE_PLAY.driver);
    expect(invitacionDelReferrer('utm_source=google-play')).toBeNull();
    expect(invitacionDelReferrer('invitacion=A"B')).toBeNull();
    expect(cookieInvitacion('x;y', true)).toBeNull();
  });
  it('la cookie dura 30 días en todo divoox.com y se lee de vuelta; Google Play manda sobre ella', () => {
    const c = cookieInvitacion('EJEMPLO01', true)!;
    expect(c).toBe('divoox_invitacion=EJEMPLO01; Path=/; Max-Age=2592000; SameSite=Lax; Secure');
    expect(invitacionDeCookies('a=1; divoox_invitacion=EJEMPLO01; b=2')).toBe('EJEMPLO01');
    expect(
      invitacionQueLlegoSola({
        referrer: 'invitacion=EJEMPLO02',
        cookies: 'divoox_invitacion=EJEMPLO01',
      }),
    ).toBe('EJEMPLO02');
    expect(invitacionQueLlegoSola({ cookies: 'divoox_invitacion=EJEMPLO01' })).toBe('EJEMPLO01');
    expect(invitacionQueLlegoSola({})).toBeNull();
  });
});
