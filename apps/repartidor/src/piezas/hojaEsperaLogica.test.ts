import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALTO_HOJA_COMPLETA,
  ALTO_HOJA_ESPERA,
  altoHojaInicio,
  esperandoOfertas,
  textoHojaEspera,
} from './hojaEsperaLogica';

/**
 * C-DRIVER-MAPA-A-LA-VISTA (20 dic 2026, orden de Richard) — todos los países · solo Driver.
 * Conectado y esperando, la hoja del inicio se queda corta y deja ver el mapa.
 */
const leer = (r: string) => readFileSync(join(import.meta.dirname, r), 'utf8');

describe('C-DRIVER-MAPA-A-LA-VISTA: la hoja corta mientras espera ofertas', () => {
  it('solo cuenta como espera estar conectado, libre, sin pausa y sin pedido', () => {
    expect(esperandoOfertas({ conectado: true }, false)).toBe(true);
    expect(esperandoOfertas({ conectado: false }, false)).toBe(false);
    expect(esperandoOfertas({ conectado: true, pausado: true }, false)).toBe(false);
    expect(esperandoOfertas({ conectado: true, ocupadoEn: 'viaje' }, false)).toBe(false);
    expect(esperandoOfertas({ conectado: true }, true)).toBe(false);
    expect(esperandoOfertas(null, false)).toBe(false);
  });

  it('la hoja queda corta esperando y entera al abrirla o fuera de la espera', () => {
    expect(altoHojaInicio(true, false)).toBe(ALTO_HOJA_ESPERA);
    expect(altoHojaInicio(true, true)).toBe(ALTO_HOJA_COMPLETA);
    expect(altoHojaInicio(false, false)).toBe(ALTO_HOJA_COMPLETA);
    // Más de la mitad de la pantalla queda para el mapa.
    expect(Number.parseInt(ALTO_HOJA_ESPERA, 10)).toBeLessThan(50);
  });

  it('el botón dice qué pasa al tocarlo, en español y en inglés', () => {
    expect(textoHojaEspera('es', false)).toBe('Ver todo');
    expect(textoHojaEspera('es', true)).toBe('Ver el mapa');
    expect(textoHojaEspera('en', false)).toBe('Show everything');
    expect(textoHojaEspera('en', true)).toBe('Show the map');
  });

  it('el inicio usa ese alto en su hoja y pone el botón solo mientras espera', () => {
    const s = leer('../Inicio.tsx');
    expect(s).toContain(
      '<HojaDriver testID="hoja-inicio" altoMaximo={altoHojaInicio(esperando, hojaAbierta)}>',
    );
    expect(s).toMatch(/\{esperando \? \(\s*<BotonHojaEspera/);
  });

  it('conectado, desconectarse va arriba, antes de la lista de servicios', () => {
    const p = leer('../servicios/PanelServicios.tsx');
    const panel = p.slice(p.indexOf('export function PanelServiciosInicio'));
    expect(panel.indexOf('testID="desconectarme"')).toBeGreaterThan(-1);
    expect(panel.indexOf('testID="desconectarme"')).toBeLessThan(
      panel.indexOf('{t.serviciosAlMomento}'),
    );
  });
});
