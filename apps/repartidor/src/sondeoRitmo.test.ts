import { describe, expect, it } from 'vitest';
import { RITMO_INICIAL, ritmoDelServidor, tocaCarrilLento } from './sondeoRitmo';

describe('C-SONDEO-DEL-SERVIDOR · el ritmo de Driver', () => {
  it('respeta lo que manda el servidor, con topes', () => {
    expect(ritmoDelServidor(RITMO_INICIAL, {})).toBe(RITMO_INICIAL);
    expect(ritmoDelServidor(RITMO_INICIAL, { sondeoMs: 8000, sondeoLentoMs: 60000 })).toEqual({
      rapido: 8000,
      lento: 60000,
    });
    // Una oferta nunca espera más de 15 s; el lento nunca va más seguido que el rápido.
    expect(ritmoDelServidor(RITMO_INICIAL, { sondeoMs: 99999, sondeoLentoMs: 1000 })).toEqual({
      rapido: 15000,
      lento: 15000,
    });
    expect(ritmoDelServidor(RITMO_INICIAL, { sondeoMs: 100 }).rapido).toBe(3000);
  });

  it('el sondeo trae el carril lento solo cuando le toca; cualquier otra recarga, siempre', () => {
    expect(tocaCarrilLento(false, 1000, 30000)).toBe(false);
    expect(tocaCarrilLento(false, 30000, 30000)).toBe(true);
    expect(tocaCarrilLento(true, 1000, 30000)).toBe(true);
    expect(tocaCarrilLento(undefined, 1000, 30000)).toBe(true);
  });
});
