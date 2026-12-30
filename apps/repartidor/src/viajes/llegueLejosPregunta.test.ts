import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXTOS_VIAJE } from './textos';

/**
 * C-LLEGUE-LEJOS-HONESTO y C-MAPA-DENTRO-DE-LA-APP (17 dic 2026). En Driver, «Llegué» lejos del punto
 * pregunta «Estás a 450 m del punto. ¿Llegaste?» (Sí o No) antes de avisarle al pasajero; y tocar el
 * mapa del viaje lo agranda en la app (solo «Abrir navegación» sale a otra app).
 */
const pantalla = readFileSync(join(__dirname, 'ViajeActivo.tsx'), 'utf8');

describe('Driver: «Llegué» lejos pregunta y el mapa no saca de la app', () => {
  it('a más de 300 m del punto el deslizador pregunta con la distancia', () => {
    expect(pantalla).toMatch(/metrosEntre\(yo, punto\)/);
    expect(pantalla).toMatch(/> METROS_LLEGUE_LEJOS/);
    const d = pantalla.indexOf('testID="viaje-llegue"');
    const bloque = pantalla.slice(d, d + 700);
    expect(bloque).toContain('t.confirmarLlegueLejos(');
    expect(bloque).toContain('t.confirmarLlegue');
  });

  it('con el gesto (no solo con el lector de pantalla) la pregunta se hace antes de avisar', () => {
    const d = pantalla.indexOf('testID="viaje-llegue"');
    const bloque = pantalla.slice(d, d + 1500);
    expect(bloque).toContain('confirmarConSistema(');
    expect(bloque.indexOf('confirmarConSistema(')).toBeLessThan(bloque.indexOf("paso('llegue')"));
  });

  it('la pregunta existe en español e inglés con Sí y No', () => {
    for (const idioma of ['es', 'en'] as const) {
      const f = TEXTOS_VIAJE[idioma].activo.confirmarLlegueLejos;
      expect(f, `confirmarLlegueLejos en ${idioma}`).toBeTypeOf('function');
      const r = f('450 m');
      expect(r.pregunta).toContain('450 m');
      expect(r.si).toBeTruthy();
      expect(r.no).toBeTruthy();
    }
  });

  // C-VIAJE-MAPA-COMPLETO (20 dic 2026): el mapa del viaje ya es la pantalla entera.
  it('el mapa del viaje es la pantalla entera y tocarlo NO abre otra app', () => {
    expect(pantalla).toMatch(/<MapaViaje\s/);
    const mapa = readFileSync(join(__dirname, '..', 'piezas', 'MapaViaje.tsx'), 'utf8');
    expect(mapa).toContain('testID="viaje-mapa"');
    expect(mapa).not.toMatch(/comoLlegar|Linking/);
  });
});

it('la espera sin confirmar ofrece salir y no permite denunciar una ausencia', () => {
  expect(pantalla).toContain('!pendienteLlegada &&');
  expect(pantalla).toContain('pendienteLlegada || quedaGratis <= 0');
  expect(pantalla).toContain('La espera está pausada');
  expect(pantalla).toContain('asignacion: a.asignacion');
});

it('la hora del gesto no reanuda la espera cuando el servidor pierde la señal', () => {
  expect(pantalla).toContain('viaje.segundos_esperando === null');
  expect(pantalla).toContain('La espera está pausada por falta de ubicación');
});
