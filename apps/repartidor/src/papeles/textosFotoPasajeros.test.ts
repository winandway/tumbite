import { describe, expect, it } from 'vitest';
import { TEXTOS_FOTO_PASAJEROS as T } from './textosFotoPasajeros';

/**
 * C-FOTO-CON-CAMISA (13 dic 2026, maqueta aprobada por Richard): antes de la foto de la cara, «Así te
 * verán tus pasajeros» con la regla de la camisa primero. En inglés, ejemplos de Estados Unidos.
 */
describe('C-FOTO-CON-CAMISA · Así te verán tus pasajeros', () => {
  it('los dos idiomas dicen lo mismo, con la camisa primero y el botón aprobado', () => {
    expect(T.es.titulo).toBe('Así te verán tus pasajeros');
    expect(T.es.boton).toBe('Entendido, tomar mi foto');
    expect(T.es.reglas[0]).toMatchObject({
      icono: 'shirt-outline',
      titulo: 'Ponte camisa o franela',
    });
    expect(T.en.reglas[0]?.icono).toBe('shirt-outline');
    expect(T.en.reglas.map((r) => r.icono)).toEqual(T.es.reglas.map((r) => r.icono));
    expect(Object.keys(T.en).sort()).toEqual(Object.keys(T.es).sort());
  });

  it('en inglés, nada de Venezuela: placa y vehículo de Estados Unidos', () => {
    expect(JSON.stringify(T.en)).not.toMatch(/AB1C23D|franela|Moto 150/);
  });
});
