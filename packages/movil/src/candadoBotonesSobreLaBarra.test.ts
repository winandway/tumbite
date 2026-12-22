import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// C-BOTONES-SOBRE-LA-BARRA (21 dic 2026, Android de Richard con barra de tres botones) — todos los
// países, Android. Con Expo 57 / React Native 0.86 (edge-to-edge obligatorio, targetSdk 36) toda
// ventana (Modal) se dibujaba DEBAJO de la barra de navegación del sistema: «Ahora no» de la hoja de
// batería y «No, sigo al destino» quedaban tapados. El arreglo vive en la pieza única de ventanas
// (Hoja.tsx): en Android rellena abajo el margen del sistema y pinta esa franja de un color sólido.
const RAIZ = join(__dirname, '..', '..', '..');
const CARPETAS = [
  'apps/cliente/src',
  'apps/repartidor/src',
  'apps/restaurante/src',
  'packages/movil/src',
];

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return archivos(p);
    return /\.tsx$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : [];
  });
}

const CON_VENTANA = CARPETAS.flatMap((c) => archivos(join(RAIZ, c)))
  .filter((p) => !p.endsWith('Hoja.tsx') && !p.endsWith('.web.tsx'))
  .filter((p) => /<Modal\b/.test(readFileSync(p, 'utf8')));
const rel = (p: string) => p.slice(RAIZ.length + 1);
const hoja = readFileSync(join(RAIZ, 'packages/movil/src/Hoja.tsx'), 'utf8');

describe('C-BOTONES-SOBRE-LA-BARRA', () => {
  it('en Android, la Hoja rellena abajo el margen de la barra del sistema', () => {
    expect(hoja).toMatch(/Platform\.OS\s*(!==|===)\s*'android'/);
    expect(hoja).toMatch(/useContext\(SafeAreaInsetsContext\)/);
    expect(hoja).toMatch(/paddingBottom:\s*abajo/);
  });

  it('la ventana usa el alto REAL de la barra, no el margen en cero que reciben las pantallas', () => {
    // SobreLosBotones entrega el margen de abajo en cero a toda la app (ya lo rellenó él). La ventana
    // es otra ventana del sistema: si leyera ese cero no rellenaría nada (así estaba el fallo).
    const sobre = readFileSync(join(RAIZ, 'packages/movil/src/SobreLosBotones.tsx'), 'utf8');
    expect(sobre).toContain('export const MargenRealAbajo = createContext<number | null>(null);');
    expect(sobre).toMatch(/<MargenRealAbajo\.Provider value=\{abajo\}>/);
    expect(hoja).toContain('const real = useContext(MargenRealAbajo);');
    expect(hoja).toContain('const abajo = real ?? margenes?.bottom ?? 0;');
  });

  it('dentro de la ventana el margen de abajo vale cero (nadie lo suma dos veces)', () => {
    expect(hoja).toMatch(/<SafeAreaInsetsContext\.Provider\s+value=\{[^}]*bottom:\s*0/);
  });

  it('la franja de la barra se pinta de un color sólido (blanco si no se dice otro)', () => {
    expect(hoja).toMatch(/colorBarra\s*=\s*'#FFFFFF'/);
    expect(hoja).toMatch(
      /height:\s*abajo[\s\S]*backgroundColor:\s*colorBarra|backgroundColor:\s*colorBarra[\s\S]*height:\s*abajo/,
    );
  });

  it('en iPhone la ventana no cambia', () => {
    expect(hoja).toMatch(/if \(Platform\.OS !== 'android'\) return <>\{children\}<\/>;/);
  });

  it('las ventanas oscuras (cámara, foto o video a pantalla completa, llamada) dicen su color', () => {
    const OSCURAS = [
      'apps/cliente/src/RastrearPaquete.tsx',
      'apps/repartidor/src/flex/MiRuta.tsx',
      'apps/restaurante/src/Catalogo.tsx',
      'packages/movil/src/AsiSeVeElLugar.tsx',
      'packages/movil/src/LlamadaPorApp.tsx',
      'packages/movil/src/FotosDelPedido.tsx',
      'packages/movil/src/VerVideo.tsx',
    ];
    const sinColor = OSCURAS.filter(
      (p) => !readFileSync(join(RAIZ, p), 'utf8').includes('colorBarra='),
    );
    expect(sinColor).toEqual([]);
  });

  it('una ventana que lee el margen de abajo fuera de la Hoja usa margenAbajoEnHoja', () => {
    // El hook leído en el componente que abre la ventana trae el margen de afuera (el de la app):
    // dentro de la Hoja ya está rellenado, así que se pasa por margenAbajoEnHoja (cero en Android).
    // Excepciones: restaurant/[id] usa el margen solo FUERA de la ventana; HojaOferta lo lee dentro
    // de su propio SafeAreaProvider, que se mide a sí mismo (ya por encima de la barra: da cero).
    // Inicio de Driver lo usa en la hoja de la espera (C-MENU-SE-ESCONDE-EN-ESPERA), fuera de toda ventana.
    const EXCEPCIONES = new Set([
      'apps/repartidor/src/Inicio.tsx',
      'apps/cliente/src/app/restaurant/[id].tsx',
      'packages/movil/src/HojaOferta.tsx',
    ]);
    const malos = CON_VENTANA.map(rel)
      .filter((p) => !EXCEPCIONES.has(p))
      .filter((p) => {
        const s = readFileSync(join(RAIZ, p), 'utf8');
        return (
          /useSafeAreaInsets\(\)/.test(s) &&
          /\.bottom\b/.test(s) &&
          !s.includes('margenAbajoEnHoja(')
        );
      });
    expect(malos).toEqual([]);
  });
});
