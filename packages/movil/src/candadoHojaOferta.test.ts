import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-HOJA-OFERTA (paquete 13, 19 nov 2026, emulador de Android con la Driver 0.1.45) — todos los
 * países. Con la línea del regalo de Divoox la hoja de la oferta de Moto crecía hasta el borde de
 * arriba y «Nuevo viaje en Moto» quedaba encima del reloj de la barra de estado: la ventana de Android
 * se dibuja de borde a borde y la hoja no respetaba el área segura. Con letra grande del sistema o en
 * una pantalla baja, además, los botones podían quedar fuera.
 *
 * Arreglo: una sola pieza, `HojaOferta`, para la oferta de viajes (moto, carro, envíos) y la de
 * comida: respeta el área segura de arriba y de abajo (con su propio `SafeAreaProvider`, porque la
 * ventana del Modal mide aparte), y si el contenido no cabe se desplaza POR DENTRO dejando siempre a
 * la vista el título, la cuenta atrás y lo que gana (arriba) y Aceptar y Rechazar (abajo).
 *
 * Prueba vista en ROJO antes del arreglo: fallaban las tres (no existía `HojaOferta.tsx`).
 */
const raiz = join(import.meta.dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');

describe('C-HOJA-OFERTA: la hoja de la oferta nunca se monta sobre la barra de estado', () => {
  it('la pieza respeta el área segura y desplaza solo el detalle', () => {
    const s = leer('packages/movil/src/HojaOferta.tsx');
    expect(s).toMatch(/<SafeAreaProvider/);
    expect(s).toMatch(/paddingTop: bordes\.top/);
    expect(s).toMatch(/bordes\.bottom/);
    expect(s).toMatch(/statusBarTranslucent/);
    // C-ACEPTAR-SIEMPRE-VISIBLE (orden de Richard, 14 dic): arriba y «Aceptar» fijos, después el
    // detalle (lo único que se desplaza) y al final «Rechazar».
    const arriba = s.indexOf('{arriba}');
    const aceptar = s.indexOf('{aceptar}');
    const medio = s.indexOf('<ScrollView');
    const fin = s.indexOf('</ScrollView>');
    const abajo = s.lastIndexOf('{abajo}');
    expect(arriba).toBeGreaterThan(0);
    expect(aceptar).toBeGreaterThan(arriba);
    expect(medio).toBeGreaterThan(aceptar);
    expect(fin).toBeGreaterThan(medio);
    expect(abajo).toBeGreaterThan(fin);
    expect(s).toMatch(/flexShrink: 1/);
  });

  // C-ACEPTAR-SIEMPRE-VISIBLE (14 dic 2026): el alto mínimo del medio empujaba «Aceptar» fuera de la
  // pantalla con letra grande en un celular chico. Ya no hay alto mínimo: lo que baja es el detalle.
  it('nada empuja los botones fuera: sin alto mínimo en el medio y los botones sin encogerse', () => {
    const s = leer('packages/movil/src/HojaOferta.tsx');
    expect(s).not.toMatch(/ALTO_MINIMO_MEDIO/);
    expect(s).toMatch(/testID=\{`\$\{testID\}-botones`\} style=\{\{[^}]*flexShrink: 0/);
  });

  for (const [archivo, ganancia, enMano] of [
    ['apps/repartidor/src/viajes/OfertaViaje.tsx', 'oferta-viaje-ganancia', 'oferta-viaje-en-mano'],
    ['apps/repartidor/src/grandes/Oferta.tsx', 'oferta-ganancia', 'oferta-cobro-en-mano'],
  ] as const)
    it(`${archivo}: lo que gana arriba, «Aceptar» fijo debajo, el cobro en el detalle y «Rechazar» al final`, () => {
      const s = leer(archivo);
      expect(s).toMatch(/<HojaOferta/);
      expect(s).not.toMatch(/<Modal\b/);
      const arriba = s.slice(s.indexOf('arriba={'), s.indexOf('aceptar={'));
      expect(arriba).toContain(`testID="${ganancia}"`);
      // Orden de Richard (14 dic): el cobro en mano baja al detalle, después de la ruta.
      expect(arriba).not.toContain(`testID="${enMano}"`);
      expect(s).toContain(`testID="${enMano}"`);
      const aceptar = s.slice(s.indexOf('aceptar={'), s.indexOf('abajo={'));
      expect(aceptar).toMatch(/<BotonAceptarDriver\s+texto=\{t\.aceptar\}/);
      const abajo = s.slice(s.indexOf('abajo={'));
      expect(abajo).toMatch(/<RechazarDriver texto=\{t\.rechazar\}/);
    });
});
