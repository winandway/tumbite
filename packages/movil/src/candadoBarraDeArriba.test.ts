import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-BARRA-DE-ARRIBA (26 dic 2026, prueba manejando) — todos los países, las tres apps. La hora y la
 * batería salían blancas sobre blanco en toda la app Divoox (el inicio, montado debajo, mandaba sus
 * íconos blancos) y «Confirma el punto de encuentro» se montaba encima de ellas.
 */
const RAIZ = join(__dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(RAIZ, r), 'utf8');
function archivos(dir: string): string[] {
  return readdirSync(join(RAIZ, dir)).flatMap((n) => {
    const p = `${dir}/${n}`;
    if (statSync(join(RAIZ, p)).isDirectory()) return archivos(p);
    return /\.tsx$/.test(n) && !/\.(test|web)\.tsx$/.test(n) ? [p] : [];
  });
}
const TODOS = [
  'apps/cliente/src',
  'apps/repartidor/src',
  'apps/restaurante/src',
  'packages/movil/src',
].flatMap(archivos);

describe('C-BARRA-DE-ARRIBA', () => {
  it('íconos blancos solo con esa pantalla al frente: nunca un StatusBar claro suelto', () => {
    // MarcoViaje de Driver es la noche del viaje en curso, con su propia condición.
    const claros = TODOS.filter((p) => /<StatusBar[^>]*"light"/.test(leer(p)));
    expect(claros.sort()).toEqual([
      'apps/cliente/src/BarraDeArribaClara.tsx',
      'apps/repartidor/src/viajes/MarcoViaje.tsx',
    ]);
    expect(leer('apps/cliente/src/BarraDeArribaClara.tsx')).toContain(
      'useIsFocused() ? <StatusBar style="light" /> : null',
    );
    expect(leer('apps/repartidor/src/viajes/MarcoViaje.tsx')).toContain('{colores && <StatusBar');
    for (const p of ['Inicio.tsx', 'soloViajes/InicioViajes.tsx'])
      expect(leer(`apps/cliente/src/${p}`)).toContain('<BarraDeArribaClara />');
  });

  it('una ventana blanca a pantalla completa pone los íconos oscuros, la abra quien la abra', () => {
    const hoja = leer('packages/movil/src/Hoja.tsx');
    expect(hoja).toContain(
      '{props.transparent ? null : <IconosDeArriba colorBarra={colorBarra} />}',
    );
    expect(hoja).toContain("colorBarra === '#FFFFFF' ? 'dark-content' : 'light-content'");
  });

  it('el punto en el mapa empieza debajo de la barra de arriba', () => {
    const p = leer('apps/cliente/src/PuntoExacto.tsx');
    const zona = p.indexOf("<SafeAreaView edges={['top']}");
    expect(zona).toBeGreaterThan(0);
    expect(zona).toBeLessThan(p.indexOf('{tituloPuntoExacto(idioma, tipo)}'));
  });

  it('toda ventana a pantalla completa deja libre la barra de arriba', () => {
    // Revisadas una por una: lo de adentro trae su propia zona segura (o un margen fijo de 48).
    const REVISADAS = new Set([
      'apps/cliente/src/RastrearPaquete.tsx', // cámara entera, sin texto arriba
      'apps/cliente/src/viajes/ConfirmarMismaRuta.tsx', // MetodoPago
      'apps/cliente/src/viajes/FotoEntradaViaje.tsx', // FotosPuerta
      'apps/repartidor/src/flex/MiRuta.tsx', // 48, y la cámara entera
      'apps/repartidor/src/soporte/AjusteIaChat.tsx', // AvisoIa
      'apps/restaurante/src/Catalogo.tsx', // 48
      'packages/movil/src/LlamadaPorApp.tsx', // 96
    ]);
    const sinZona = TODOS.filter((p) => {
      const s = leer(p);
      if (p.endsWith('/Hoja.tsx')) return false;
      const completas = [...s.matchAll(/<Modal\b[\s\S]*?\n\s*>/g)].filter(
        ([m]) => !/\btransparent(?!=\{false\})/.test(m),
      );
      return completas.length > 0 && !/SafeAreaView|useSafeAreaInsets|PuntoExacto/.test(s);
    });
    expect(sinZona.filter((p) => !REVISADAS.has(p))).toEqual([]);
  });
});
