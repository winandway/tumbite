import { describe, expect, it } from 'vitest';
import {
  BOTONES_AVISO_GENERAL,
  CLAVES_BOTON_AVISO,
  LARGO_AVISO_GENERAL,
  destinoBotonAviso,
  resumenParaCelular,
} from './avisosGenerales';

/** C-AVISOS-GENERALES (13 dic 2026) — todos los países. */
describe('C-AVISOS-GENERALES · lo compartido', () => {
  it('cada botón lleva a una pantalla real de Driver y lleva su texto en los dos idiomas', () => {
    for (const b of CLAVES_BOTON_AVISO) {
      expect(destinoBotonAviso(b)).not.toBeNull();
      expect(BOTONES_AVISO_GENERAL[b].es.length).toBeGreaterThan(3);
      expect(BOTONES_AVISO_GENERAL[b].en.length).toBeGreaterThan(3);
    }
    expect(destinoBotonAviso('foto')).toBe('datos');
    expect(destinoBotonAviso('equipo')).toBe('miEquipo');
    expect(destinoBotonAviso('actualizar')).toBe('tienda');
    expect(destinoBotonAviso('borrar_cuenta')).toBeNull();
    expect(destinoBotonAviso(null)).toBeNull();
  });

  it('el celular muestra el texto entero si cabe, o cortado en una palabra', () => {
    expect(resumenParaCelular('Hola  mundo')).toBe('Hola mundo');
    const largo = 'palabra '.repeat(60);
    const r = resumenParaCelular(largo);
    expect(r.length).toBeLessThanOrEqual(LARGO_AVISO_GENERAL.resumenCelular);
    expect(r.endsWith('palabra…')).toBe(true);
  });
});
