import { describe, expect, it } from 'vitest';
import { coincideEnEquipo } from './buscarEquipo';

describe('C-EQUIPO-GRANDE-SE-BUSCA · quién coincide', () => {
  it('por nombre en cualquier orden y sin acentos, y por placa con o sin guiones', () => {
    for (const q of ['marquez', 'MÁRQUEZ jesus', 'jesusmar', 'an4-n11e', 'AN4 N11E', 'n11'])
      expect(coincideEnEquipo(q, 'Jesús Márquez', 'AN4N11E AB-12'), q).toBe(true);
    expect(coincideEnEquipo('ab12', 'Jesús Márquez', 'AN4N11E AB-12')).toBe(true);
  });
  it('lo que no coincide, o solo signos, no trae a nadie', () => {
    for (const q of ['carlos', 'jesus perez', '---', '   '])
      expect(coincideEnEquipo(q, 'Jesús Márquez', 'AN4N11E'), q).toBe(false);
  });
});
