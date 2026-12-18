import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-MARCA-DE-AGUA (17 dic 2026, Richard): las pantallas que más se capturan y se pasan llevan
 * siempre el isotipo tenue de Divoox, y NADA en Divoox bloquea la captura de pantalla (la gente
 * comparte el viaje por seguridad: bloquearla está prohibido).
 */
const RAIZ = join(__dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(RAIZ, r), 'utf8');

const PANTALLAS: [string, RegExp][] = [
  // El viaje en curso del cliente (Moto, Carro y envíos).
  ['apps/cliente/src/viajes/ViajeEnCurso.tsx', /<MarcaDeAgua testID="viaje-marca-de-agua"/],
  // El recibo del viaje.
  ['apps/cliente/src/viajes/MisViajes.tsx', /<MarcaDeAgua testID="recibo-marca-de-agua"/],
  // La oferta del conductor: la hoja que usan la de viajes y la de pedidos.
  ['packages/movil/src/HojaOferta.tsx', /<MarcaDeAgua testID=\{`\$\{testID\}-marca-de-agua`\}/],
  // «Compartir mi viaje» (web).
  ['apps/panel/src/sitio/ViajeCompartido.tsx', /<MarcaDeAguaWeb \/>/],
];

describe('C-MARCA-DE-AGUA', () => {
  for (const [ruta, marca] of PANTALLAS)
    it(`${ruta} lleva la marca de agua`, () => {
      expect(leer(ruta)).toMatch(marca);
    });

  it('las dos ofertas del conductor usan la hoja con marca de agua', () => {
    for (const r of [
      'apps/repartidor/src/viajes/OfertaViaje.tsx',
      'apps/repartidor/src/grandes/Oferta.tsx',
    ])
      expect(leer(r)).toMatch(/<HojaOferta\b/);
  });

  it('la marca no recibe toques ni la leen los lectores de pantalla', () => {
    const pieza = leer('packages/movil/src/MarcaDeAgua.tsx');
    expect(pieza).toContain('pointerEvents="none"');
    expect(pieza).toContain('importantForAccessibility="no-hide-descendants"');
    expect(pieza).toContain('accessibilityElementsHidden');
    expect(existsSync(join(RAIZ, 'packages/movil/assets/marca/isotipo-marca-agua.png'))).toBe(true);
  });

  it('nada en Divoox bloquea la captura de pantalla (FLAG_SECURE, expo-screen-capture)', () => {
    // git grep sale con 1 cuando no encuentra nada: eso es lo correcto.
    let encontrados = '';
    try {
      encontrados = execFileSync(
        'git',
        [
          'grep',
          '-l',
          '-E',
          // El USO en código (no la mención en un comentario que explica que está prohibido).
          'LayoutParams\\.FLAG_SECURE|addFlags\\(.*FLAG_SECURE|"expo-screen-capture"|from \'expo-screen-capture\'|preventScreenCaptureAsync\\(|usePreventScreenCapture\\(|setSecure\\(',
          '--',
          'apps',
          'packages',
          ':!*.md',
          // Esta misma prueba escribe los patrones que busca.
          ':!packages/movil/src/marcaDeAgua.test.ts',
        ],
        { cwd: RAIZ, encoding: 'utf8' },
      );
    } catch (e) {
      if ((e as { status?: number }).status !== 1) throw e;
    }
    expect(encontrados).toBe('');
  });
});
