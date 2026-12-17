import { describe, expect, it } from 'vitest';
import {
  LADO_MARCA_AGUA,
  OPACIDAD_MARCA_AGUA,
  PASO_X_MARCA_AGUA,
  PASO_Y_MARCA_AGUA,
  estiloWebMarcaAgua,
  posicionesMarcaAgua,
  svgCuadroMarcaAgua,
} from './marcaDeAgua';
import { ISOTIPO_DIVOOX_SVG } from './isotipoDivoox.generado';

// C-MARCA-DE-AGUA: la marca de agua de las pantallas que se capturan.
describe('C-MARCA-DE-AGUA · la rejilla', () => {
  it('es tenue: se ve en la captura sin tapar ningún dato', () => {
    expect(OPACIDAD_MARCA_AGUA).toBeGreaterThanOrEqual(0.04);
    expect(OPACIDAD_MARCA_AGUA).toBeLessThanOrEqual(0.1);
  });

  it('en un celular de 375 × 812 cubre toda la pantalla, sin salirse ni cortarse', () => {
    const p = posicionesMarcaAgua(375, 812);
    expect(p.length).toBeGreaterThanOrEqual(10);
    for (const { x, y } of p) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + LADO_MARCA_AGUA).toBeLessThanOrEqual(375);
      expect(y + LADO_MARCA_AGUA).toBeLessThanOrEqual(812);
    }
    // Llega abajo: un recorte de la mitad de abajo también la lleva.
    expect(Math.max(...p.map((q) => q.y))).toBeGreaterThan(
      812 - PASO_Y_MARCA_AGUA - LADO_MARCA_AGUA,
    );
  });

  it('cualquier recorte de un cuarto de pantalla lleva al menos un isotipo entero', () => {
    const p = posicionesMarcaAgua(375, 812);
    for (let x0 = 0; x0 + 375 / 2 <= 375; x0 += 25)
      for (let y0 = 0; y0 + 812 / 2 <= 812; y0 += 50) {
        const dentro = p.filter(
          (q) =>
            q.x >= x0 &&
            q.y >= y0 &&
            q.x + LADO_MARCA_AGUA <= x0 + 375 / 2 &&
            q.y + LADO_MARCA_AGUA <= y0 + 812 / 2,
        );
        expect(dentro.length, `recorte en ${x0},${y0}`).toBeGreaterThan(0);
      }
  });

  it('las filas van corridas medio paso (no forma columnas rectas)', () => {
    const p = posicionesMarcaAgua(375, 812);
    const primeraFila = p.filter((q) => q.y === p[0]?.y);
    const segunda = p.filter((q) => q.y === (p[0]?.y ?? 0) + PASO_Y_MARCA_AGUA);
    expect((segunda[0]?.x ?? 0) - (primeraFila[0]?.x ?? 0)).toBe(PASO_X_MARCA_AGUA / 2);
  });

  it('sin medida (antes del primer dibujo) no dibuja nada, y nunca miles', () => {
    expect(posicionesMarcaAgua(0, 0)).toEqual([]);
    expect(posicionesMarcaAgua(Number.NaN, 500)).toEqual([]);
    expect(posicionesMarcaAgua(20_000, 20_000).length).toBeLessThan(500);
  });
});

describe('C-MARCA-DE-AGUA · la web', () => {
  it('el cuadro lleva dos isotipos oficiales, sin tocar sus trazos ni inclinarlos', () => {
    const svg = svgCuadroMarcaAgua();
    const trazos = ISOTIPO_DIVOOX_SVG.match(/ d="[^"]+"/g) ?? [];
    expect(trazos.length).toBeGreaterThan(0);
    for (const d of trazos) expect(svg.split(d).length - 1).toBe(2);
    expect(svg).not.toMatch(/rotate|skew|matrix/);
    expect(svg).toContain(`width="${LADO_MARCA_AGUA}" height="${LADO_MARCA_AGUA}"`);
  });

  it('la capa no recibe clics y es igual de tenue que en las apps', () => {
    const e = estiloWebMarcaAgua();
    expect(e.pointerEvents).toBe('none');
    expect(e.opacity).toBe(OPACIDAD_MARCA_AGUA);
    expect(String(e.backgroundImage)).toMatch(/^url\("data:image\/svg\+xml/);
  });
});
