import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const leer = (ruta: string) => readFileSync(join(__dirname, '..', ruta), 'utf8');

/**
 * C-MAPA-COMO-GOOGLE (24 dic 2026, Richard) — todos los países · Driver. Los botones − y + del viaje
 * también van mientras espera carreras: ahí el mapa ocupa casi toda la pantalla y solo se podía
 * acercar con dos dedos. En rojo antes: el inicio no los tenía.
 */
describe('Zoom con un toque mientras espera carreras', () => {
  const inicio = leer('Inicio.tsx');
  const mapa = leer('piezas/Mapa.tsx');
  const zoom = leer('viajes/ZoomViaje.tsx');

  it('salen solo con la hoja recogida (el mapa a la vista) y en la app, no en la web', () => {
    expect(inicio).toMatch(/\{hojaRecogida && Platform\.OS !== 'web' \? \(\s*<ZoomViaje/);
  });

  it('cada toque vuelve a seguir al conductor y suma al acercamiento de la espera', () => {
    expect(inicio).toMatch(
      /ajustar=\{\(paso\) => \{\s*setSigueInicio\(true\);\s*ajustarZoomInicio\(paso\);\s*\}\}/,
    );
    expect(inicio).toContain('ajusteZoom={ajusteZoomInicio}');
    expect(mapa).toContain('const zoomEspera = ZOOM_ESPERANDO + ajusteZoom;');
    expect(mapa).toContain('zoom: zoomEspera,');
    expect(mapa).toContain('altitude: altitudDeZoom(zoomEspera),');
    expect(mapa).toMatch(/\}, \[[^\]]*nav\.rumbo,[^\]]*zoomEspera[^\]]*\]\);/);
  });

  it('es la misma pieza del viaje, con sus propias marcas para no confundirse en las pruebas', () => {
    expect(zoom).toContain("marca = 'viaje'");
    expect(inicio).toContain('marca="inicio"');
  });
});
