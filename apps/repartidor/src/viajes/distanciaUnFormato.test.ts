import { describe, expect, it } from 'vitest';
import { textoDistancia, textoDistanciaCorta } from '@tumbite/compartido';
import { textoDistanciaNav } from './navegacionLogica';

/**
 * C-DISTANCIA-UN-FORMATO (23 dic 2026, prueba en el emulador de Gerencia) — todos los países · Driver.
 * En la misma pantalla de viaje salía «0,2 mi» arriba (letrero de manejo) y «0.0 mi» en la oferta. Toda
 * la app, los mensajes del servidor, el panel y los dólares usan el punto; el letrero era el único con
 * coma. Ahora la distancia lleva el mismo separador en todas partes, en los dos idiomas. Vista en ROJO.
 */
describe('C-DISTANCIA-UN-FORMATO', () => {
  for (const idioma of ['es', 'en'] as const) {
    it(`letrero de manejo y oferta con el mismo separador (${idioma})`, () => {
      expect(textoDistanciaNav(400, idioma, true)).toBe('0.2 mi');
      expect(textoDistanciaCorta(400, idioma, 'US')).toBe('0.2 mi');
      expect(textoDistanciaNav(1240, idioma)).toBe('1.2 km');
      expect(textoDistanciaCorta(1240, idioma, 'VE')).toBe('1.2 km');
      expect(textoDistancia(1.24, idioma, 'VE')).toBe('1.2 km');
      expect(textoDistanciaNav(1240, idioma)).not.toMatch(/,/);
      expect(textoDistanciaNav(1800, idioma, true)).not.toMatch(/,/);
    });
  }
});
