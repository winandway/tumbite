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
  // C-OFERTA-BOTON-FIJO (17 dic 2026, Richard por Gerencia): como DiDi, lo de arriba y el medio se
  // desplazan JUNTOS y Aceptar/Rechazar quedan fijos al pie, sin encogerse. Antes lo de arriba era fijo
  // y, con la pantalla del sistema en grande, empujaba Aceptar fuera de la pantalla (prueba de pantalla
  // e2e/recorrido/ofertaLetraGrande.spec.ts, vista en ROJO).
  it('la pieza respeta el área segura, desplaza arriba y medio juntos y deja el pie fijo', () => {
    const s = leer('packages/movil/src/HojaOferta.tsx');
    expect(s).toMatch(/<SafeAreaProvider/);
    expect(s).toMatch(/paddingTop: bordes\.top/);
    expect(s).toMatch(/bordes\.bottom/);
    expect(s).toMatch(/statusBarTranslucent/);
    const desplaza = s.indexOf('<ScrollView');
    const arriba = s.indexOf('>{arriba}<');
    const medio = s.indexOf('>{children}<');
    const cierra = s.indexOf('</ScrollView>');
    const abajo = s.indexOf('>{abajo}<');
    expect(desplaza).toBeGreaterThan(0);
    expect(arriba).toBeGreaterThan(desplaza);
    expect(medio).toBeGreaterThan(arriba);
    expect(cierra).toBeGreaterThan(medio);
    expect(abajo).toBeGreaterThan(cierra);
    expect(s).toMatch(/flexShrink: 1/);
    expect(s).toMatch(/paddingTop: 10, flexShrink: 0 \}\}>\{abajo\}/);
  });

  // Revisor (paquete 13): lo que cobra en mano es parte del precio protagonista: va arriba, fijo,
  // junto a lo que gana; y el medio que se desplaza conserva un alto mínimo útil. En rojo antes: el
  // cobro en mano estaba en el medio y el medio no tenía alto mínimo.
  it('el medio conserva su alto mínimo de siempre (la hoja con letra normal no cambia)', () => {
    expect(leer('packages/movil/src/HojaOferta.tsx')).toMatch(
      /minHeight: ALTO_MINIMO_MEDIO - RELLENO_MEDIO/,
    );
  });

  // C-OFERTA-BOTON-FIJO: con la letra muy grande, el título y el aviso de efectivo crecen hasta 1,3.
  it('el título y el aviso de efectivo de las dos ofertas tienen su tope de letra', () => {
    expect(leer('packages/movil/src/HojaOferta.tsx')).toMatch(/TOPE_LETRA_OFERTA = 1\.3;/);
    const viaje = leer('apps/repartidor/src/viajes/OfertaViaje.tsx');
    expect(viaje).toMatch(/<EtiquetaServicioDriver\s+topeLetra=\{TOPE_LETRA_OFERTA\}/);
    expect(viaje).toMatch(/topeEtiqueta=\{TOPE_LETRA_OFERTA\}/);
    expect(viaje).toMatch(
      /maxFontSizeMultiplier=\{TOPE_LETRA_OFERTA\}[\s\S]{0,120}\{t\.enEfectivo\}/,
    );
    const comida = leer('apps/repartidor/src/grandes/Oferta.tsx');
    expect(comida).toMatch(/topeLetra=\{TOPE_LETRA_OFERTA\}/);
    expect(comida).toMatch(/topeEtiqueta=\{TOPE_LETRA_OFERTA\}/);
    expect(leer('packages/movil/src/driverKit.tsx')).toMatch(/maxFontSizeMultiplier=\{topeLetra\}/);
    expect(leer('packages/movil/src/MontoEnMano.tsx')).toMatch(
      /maxFontSizeMultiplier=\{topeEtiqueta\}/,
    );
  });

  // Un tope vacío no puede dejar un texto sin límite: el `Text` común pone el suyo DESPUÉS de las props.
  it('el Text común nunca queda sin tope de letra', () => {
    const s = leer('packages/movil/src/diseno.tsx');
    expect(s).toMatch(/TOPE_LETRA = 1\.6;/);
    expect(s).toMatch(/const tope = props\.maxFontSizeMultiplier \?\? TOPE_LETRA;/);
    const props = s.indexOf('{...props}');
    const tope = s.indexOf('maxFontSizeMultiplier={tope}');
    expect(props).toBeGreaterThan(0);
    expect(tope).toBeGreaterThan(props);
  });

  for (const [archivo, ganancia, enMano] of [
    ['apps/repartidor/src/viajes/OfertaViaje.tsx', 'oferta-viaje-ganancia', 'oferta-viaje-en-mano'],
    ['apps/repartidor/src/grandes/Oferta.tsx', 'oferta-ganancia', 'oferta-cobro-en-mano'],
  ] as const)
    it(`${archivo}: lo que gana y lo que cobra en mano arriba, Aceptar/Rechazar abajo, fuera del desplazamiento`, () => {
      const s = leer(archivo);
      expect(s).toMatch(/<HojaOferta/);
      expect(s).not.toMatch(/<Modal\b/);
      const arriba = s.slice(s.indexOf('arriba={'), s.indexOf('abajo={'));
      expect(arriba).toContain(`testID="${ganancia}"`);
      expect(arriba).toContain(`testID="${enMano}"`);
      const abajo = s.slice(s.indexOf('abajo={'));
      // C-REDISENO-DRIVER: Aceptar y Rechazar con las piezas del rediseño (o las de siempre).
      expect(abajo).toMatch(/<Boton texto=\{t\.aceptar\}|<BotonDriver\s+texto=\{t\.aceptar\}/);
      expect(abajo).toMatch(
        /accessibilityLabel=\{t\.rechazar\}|<RechazarDriver\s+texto=\{t\.rechazar\}/,
      );
    });
});
