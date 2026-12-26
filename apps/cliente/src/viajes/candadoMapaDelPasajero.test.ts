import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-MAPA-DEL-PASAJERO (26 dic 2026, Richard tras su prueba de Carro en Novi) — todos los países.
 * Lo que no se puede volver a romper en las pantallas (las reglas viven en `rutaPasajero.ts`).
 */
const raiz = join(__dirname, '..', '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');
const mapa = leer('apps/cliente/src/MapaEntrega.tsx');
const mapaWeb = leer('apps/cliente/src/MapaEntrega.web.tsx');
const viaje = leer('apps/cliente/src/viajes/ViajeEnCurso.tsx');

describe('C-MAPA-DEL-PASAJERO · pantallas', () => {
  it('en un viaje nunca se pinta la raya punteada recta: o la línea real, o ninguna', () => {
    // La recta punteada queda solo para los mapas de comida (sin `lineaReal`).
    expect(mapa).toMatch(/const ruta =\s*!deViaje &&/);
    expect(mapa).toContain('const deViaje = lineaReal !== undefined;');
    expect(mapa).toContain('testID="mapa-linea-real"');
    // La línea pasa siempre por la regla (mapa de Google, sin señal, lo ya recorrido).
    expect(mapa).toMatch(/lineaDelPasajero\(\{\s*mapaDeGoogle: Platform\.OS === 'android',/);
  });

  it('el conductor se pinta encajado en la línea', () => {
    expect(mapa).toContain('carroEnElMapa(repartidor, linea)');
    expect(mapa).toContain('coordinate={{ latitude: carro.lat, longitude: carro.lng }}');
    expect(mapaWeb).toContain('carroEnElMapa(repartidor, linea)');
  });

  it('la cámara respeta a la persona y hay «Volver a centrar»', () => {
    expect(mapa).toContain(
      'debeEncuadrar({ etapa: meta, etapaEncuadrada: etapaEncuadrada.current, laMovio })',
    );
    expect(mapa).toMatch(/onPanDrag=\{deViaje && !vistaPrevia \? \(\) => setLaMovio\(true\)/);
    expect(mapa).toContain('testID="mapa-recentrar"');
    // Si la regla dice que no, el efecto sale antes de mover la cámara; y depende de `laMovio`.
    expect(mapa).toMatch(/if \(!debeEncuadrar\([\s\S]{0,120}\)\)\s*return;/);
    expect(mapa).toMatch(/llegada\?\.clave,\s*laMovio,\s*meta,\s*\]\);/);
    // «Volver a centrar» suelta la cámara; acercar con gesto también cuenta como moverla.
    const boton = mapa.slice(mapa.indexOf('testID="mapa-recentrar"')).slice(0, 220);
    expect(boton).toContain('onPress={() => setLaMovio(false)}');
    expect(mapa).toContain('if (detalle?.isGesture) setLaMovio(true);');
  });

  it('la pantalla del viaje manda la línea real y la señal del conductor al mapa', () => {
    expect(viaje).toMatch(/useLineaDelViaje\(\s*api,\s*viaje\.id,\s*viaje\.rutaMarca,/);
    expect(viaje).toContain('lineaReal={lineaReal}');
    expect(viaje).toContain('sinSenal={viaje.conductor?.senal?.debil === true}');
  });

  it('el mapa se abre a pantalla completa y «atrás» de Android lo cierra sin salir del viaje', () => {
    expect(viaje).toContain('testID="viaje-ver-mapa"');
    expect(viaje).toContain("mapaDelViaje('lleno')");
    // La ventana es la pieza única del proyecto (Hoja), como hoja de página, y «atrás» la cierra.
    const ventana = viaje.slice(viaje.indexOf('testID="viaje-mapa-ventana"') - 200).slice(0, 400);
    expect(ventana).toContain('presentationStyle="pageSheet"');
    expect(ventana).toContain('onRequestClose={() => setMapaGrande(false)}');
    expect(viaje).toContain('testID="viaje-cerrar-mapa"');
    // Botones sobre la barra del teléfono: el pie respeta el borde de abajo.
    expect(viaje).toContain('paddingBottom: 14 + margenAbajoEnHoja(bordes.bottom)');
  });

  it('en la web, la línea real va sobre el mapa de Google', () => {
    expect(mapaWeb).toMatch(/lineas=\{linea \? \[\{ id: 'ruta-real'/);
    // Viva: se actualiza sin redibujar ni reencuadrar (probado en mapaWebGoogle.test.ts).
    expect(mapaWeb).toContain('viva: true');
    expect(mapaWeb).toContain('lineaDelPasajero({ mapaDeGoogle: true,');
  });
});
