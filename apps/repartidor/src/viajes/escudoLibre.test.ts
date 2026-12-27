import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ESCUDO_LADO, ESCUDO_SUBE, ZOOM_ALTO, ZOOM_BAJA, cabeElZoom } from './escudoLibre';

/**
 * C-ESCUDO-LIBRE (27 dic 2026) — todos los países · Driver. En 320 × 568 con la letra al máximo los − y +
 * del mapa tapaban el 77 % del escudo de «Seguridad», la entrada al número de emergencias.
 */
const leer = (archivo: string) => readFileSync(join(__dirname, archivo), 'utf8');
const viaje = leer('ViajeActivo.tsx');
const piezas = leer('PantallaViajeMapa.tsx');
const HUECO_LOGO = Number(/export const HUECO_LOGO_MAPA = (\d+);/.exec(piezas)?.[1]);

type Pantalla = { alto: number; letrero: number; hoja: number };
/** Cuántos puntos del escudo quedan debajo de los − y + si se pintan los dos. */
const tapado = ({ alto, letrero, hoja }: Pantalla) => {
  const escudo = alto - hoja - ESCUDO_SUBE - HUECO_LOGO - ESCUDO_LADO;
  const zoom = letrero + ZOOM_BAJA;
  return Math.max(0, Math.min(escudo + ESCUDO_LADO, zoom + ZOOM_ALTO) - Math.max(escudo, zoom));
};
const cabe = ({ alto, letrero, hoja }: Pantalla) =>
  cabeElZoom({
    altoPantalla: alto,
    altoLetrero: letrero,
    altoHoja: hoja,
    huecoLogo: HUECO_LOGO,
  });

describe('C-ESCUDO-LIBRE · el escudo del viaje, entero en cualquier pantalla y letra', () => {
  it('320 × 568 con la letra al máximo (77 % tapado, medido): los − y + ceden', () => {
    const chica = { alto: 568, letrero: 92, hoja: 365 };
    expect(Math.round((tapado(chica) / ESCUDO_LADO) * 100)).toBe(77);
    expect(cabe(chica)).toBe(false);
  });

  it('360 × 640 con la misma letra: caben los dos y siguen saliendo', () => {
    const mediana = { alto: 640, letrero: 92, hoja: 365 };
    expect(tapado(mediana)).toBe(0);
    expect(cabe(mediana)).toBe(true);
  });

  it('en todas las medidas: nunca lo tapan, y solo se quitan cuando de verdad lo tapaban', () => {
    for (let alto = 480; alto <= 1000; alto += 8)
      for (let letrero = 60; letrero <= 92; letrero += 4)
        // Hasta donde el escudo todavía queda debajo del letrero.
        for (let hoja = 120; alto - hoja - 94 >= letrero; hoja += 7) {
          const p = { alto, letrero, hoja };
          expect({ ...p, cabe: cabe(p) }).toEqual({ ...p, cabe: tapado(p) === 0 });
        }
  });

  it('antes de medir la pantalla, como siempre', () => {
    expect(cabeElZoom({ altoPantalla: null, altoLetrero: 116, altoHoja: 250, huecoLogo: 34 })).toBe(
      true,
    );
  });

  it('la pantalla del viaje pregunta antes de pintarlos, con su alto real', () => {
    expect(viaje).toMatch(
      /testID="viaje-activo"\s*style=.*\s*onLayout=\{\(ev\) => setAltoPantalla\(Math\.round\(ev\.nativeEvent\.layout\.height\)\)\}/,
    );
    expect(viaje).toMatch(
      /const zoomCabe = cabeElZoom\(\{\s*altoPantalla,\s*altoLetrero,\s*altoHoja,\s*huecoLogo: HUECO_LOGO_MAPA,?\s*\}\);/,
    );
    expect(viaje).toMatch(/!hojaAbierta && !sinIniciar && zoomCabe \? \(\s*<ZoomViaje/);
  });

  it('las posiciones aprobadas no cambian, y son las de la cuenta', () => {
    const zoom = leer('ZoomViaje.tsx');
    expect(zoom).toContain(`top: arriba + ${ZOOM_BAJA},`);
    expect(zoom).toContain('left: 12,');
    expect(zoom).toContain(`height: ${ZOOM_ALTO},`);
    expect(viaje).toContain('arriba={altoLetrero}');
    expect(viaje).toContain(`bottom: altoHoja + ${ESCUDO_SUBE},`);
    expect(viaje).toContain('marginBottom: sinIniciar ? 0 : HUECO_LOGO_MAPA');
    const boton = piezas.slice(piezas.indexOf('export function BotonRedondoMapa'));
    expect(boton.slice(0, boton.indexOf('export function BotonNavegarMapa'))).toContain(
      `width: ${ESCUDO_LADO},\n        height: ${ESCUDO_LADO},`,
    );
    expect(HUECO_LOGO).toBe(34);
  });
});
