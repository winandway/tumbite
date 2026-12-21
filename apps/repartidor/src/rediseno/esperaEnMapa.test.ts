import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { INCLINACION_MANEJANDO, ZOOM_ESPERANDO, ZOOM_MANEJANDO } from '../viajes/navegacionLogica';

const leer = (ruta: string) => readFileSync(join(__dirname, '..', ruta), 'utf8');
const kit = readFileSync(
  join(__dirname, '..', '..', '..', '..', 'packages', 'movil', 'src', 'driverKit.tsx'),
  'utf8',
);

/**
 * C-ESPERA-EN-MAPA y C-MAPA-EN-3D (Richard, 20 dic 2026; todos los países). Sus palabras: «mientras
 * que aparece una carrera… que se vea el mapa y que esto sea como una solapa ocultable… ellos van
 * rodando y no saben dónde están… el mapa es la vida de todo esto». En rojo antes: conectado, la hoja
 * tapaba el mapa entero y el mapa iba plano, sin seguir al conductor.
 */
describe('C-ESPERA-EN-MAPA: conectado y esperando, manda el mapa', () => {
  const inicio = leer('Inicio.tsx');
  const panel = leer('servicios/PanelServicios.tsx');
  const mapa = leer('piezas/Mapa.tsx');

  it('esperando carreras la hoja arranca recogida, y vuelve a recogerse en cada espera nueva', () => {
    expect(inicio).toMatch(
      /const esperandoCarreras = Boolean\(\s*servicios\.panel &&\s*!servicios\.panel\.lleva &&\s*estado\?\.conectado &&\s*!estado\.ocupadoEn &&\s*!estado\.pausado &&\s*!activo,?\s*\);/,
    );
    expect(inicio).toContain(
      'if (espera.era !== esperandoCarreras) setEspera({ era: esperandoCarreras, abierta: false });',
    );
    // Y vuelve a seguir al conductor aunque antes hubiera movido el mapa con el dedo.
    expect(inicio).toContain(
      'if (espera.era !== esperandoCarreras && !sigueInicio) setSigueInicio(true);',
    );
    expect(inicio).toContain('const hojaRecogida = esperandoCarreras && !espera.abierta;');
    expect(inicio).toContain('compacto={hojaRecogida}');
  });

  it('recogida, la hoja solo trae el estado, lo urgente y desconectarse; lo demás va en la solapa', () => {
    // El panel compacto: nada de resumen, lista de servicios ni Flex.
    const compacto = panel.slice(
      panel.indexOf('if (compacto)'),
      panel.indexOf('return (\n    <ConRelojBucle>\n      <View style={{ gap: 16 }}>'),
    );
    expect(compacto).toContain('testID="hoja-inicio-abrir"');
    expect(compacto).toContain('testID="desconectarme"');
    expect(compacto).toContain('<TarjetaEstado');
    expect(compacto).not.toContain('{resumen}');
    expect(compacto).not.toContain('servicios.map');
    // En el inicio, lo que no es del momento (banners, nivel, puntos, saldo, regreso) no se dibuja.
    expect(inicio).toMatch(/\{hojaRecogida \? null : \(\s*<FranjaBanners/);
    expect(inicio).toMatch(
      /\{hojaRecogida \? null : \(\s*<>\s*\{estado\?\.conectado && estado\.ocupadoEn \? \(/,
    );
  });

  it('abierta en plena espera, arriba queda «Ver el mapa» para recogerla de un toque', () => {
    expect(inicio).toContain('testID="hoja-inicio-cerrar"');
    expect(inicio).toMatch(/asa=\{\s*esperandoCarreras && espera\.abierta \? \(/);
    expect(kit.slice(kit.indexOf('export function HojaDriver'))).toContain('{asa ?? (');
  });

  it('el mapa del inicio sigue al conductor por encima de la hoja, con «Centrar» si lo movió', () => {
    expect(inicio).toMatch(
      /manejando=\{\s*hojaRecogida\s*\? \{\s*arriba: altoArriba,\s*abajo: altoHoja,\s*siguiendo: sigueInicio,\s*alSoltar: \(\) => \{\s*setToqueMapaInicio\(Date\.now\(\)\);\s*setSigueInicio\(false\);\s*\},?\s*\}\s*: null\s*\}/,
    );
    expect(inicio).toContain('testID="inicio-centrar"');
    expect(mapa).toContain('const enManejo = Boolean(manejando) && !restaurante && !casa;');
    expect(mapa).toMatch(/if \(enManejo\) return;/);
    // C-VIAJE-MAPA-COMPLETO: los márgenes, solo con el mapa cargado (si no, Android se cierra).
    // Quieto al entrar en la espera, la cámara se vuelve a poner una vez (si no, queda lejos y plana).
    expect(mapa).toContain('const otraVez = setTimeout(mover, 900);');
    expect(mapa).toContain('return () => clearTimeout(otraVez);');
    expect(mapa).toContain('mapPadding={listo && enManejo ? relleno : undefined}');
    expect(mapa).not.toContain('mapPadding={{');
  });
});

describe('C-MAPA-EN-3D: manejando, el mapa va inclinado', () => {
  it('la inclinación es de manejo (entre 45 y 67,5 grados, el tope del mapa de Google)', () => {
    expect(INCLINACION_MANEJANDO).toBeGreaterThanOrEqual(45);
    expect(INCLINACION_MANEJANDO).toBeLessThanOrEqual(67.5);
    expect(ZOOM_ESPERANDO).toBeGreaterThanOrEqual(16);
  });

  it('la espera y el viaje usan esa inclinación y piden el relieve de edificios', () => {
    const mapa = leer('piezas/Mapa.tsx');
    const viaje = leer('piezas/MapaViaje.tsx');
    expect(mapa).toContain('pitch: INCLINACION_MANEJANDO,');
    expect(mapa).toContain('showsBuildings={enManejo}');
    expect(viaje.match(/pitch: INCLINACION_MANEJANDO,/g)).toHaveLength(2);
    expect(viaje).not.toMatch(/pitch: 0/);
    expect(viaje).toMatch(/\{\.\.\.coloresMapa\}\s*\/\/[^\n]*\n\s*showsBuildings\n/);
  });
});

describe('C-MAPA-GOOGLE-AL-MANEJAR: manejando va el mapa de Google, con edificios y locales', () => {
  // Richard, 21 dic 2026, con su Android en Novi: «yo sigo sin ver el mapa en 3D… usted tiene
  // seleccionado un mapa plano». En rojo antes: los dos mapas de manejo usaban el estilo plano.
  const pieza = readFileSync(
    join(__dirname, '..', '..', '..', '..', 'packages', 'movil', 'src', 'mapaDivoox.tsx'),
    'utf8',
  );

  it('la pieza única tiene el modo de manejo: estilo de manejo, edificios y locales encendidos', () => {
    expect(pieza).toContain('customMapStyle: estiloMapaManejoDe(tema),');
    expect(pieza).toMatch(/showsPointsOfInterests: true,\s*showsBuildings: true,/);
  });

  it('la espera lo usa solo mientras maneja; el viaje, siempre', () => {
    expect(leer('piezas/Mapa.tsx')).toContain('{ manejo: enManejo }');
    expect(leer('piezas/MapaViaje.tsx')).toContain(
      'usePropsMapaDivoox(yo ?? punto, { manejo: true })',
    );
  });

  it('de cerca lo bastante para que Google levante los edificios (acercamiento 17 o más)', () => {
    expect(ZOOM_ESPERANDO).toBeGreaterThanOrEqual(17);
    expect(ZOOM_MANEJANDO).toBeGreaterThanOrEqual(17);
  });
});

describe('C-ICONO-CHICO-AL-MANEJAR: la marca del conductor no tapa la calle', () => {
  // Richard, 20 dic 2026: «nuestro isotipo… está muy grande… para darle más libertad a la carretera,
  // para que no tape lo que vaya recorriendo, ponerlo más pequeño». En rojo antes: 48 de lado.
  it('en los mapas de manejo de Driver la marca va pequeña (un tercio menos que la de siempre)', () => {
    const pieza = readFileSync(
      join(__dirname, '..', '..', '..', '..', 'packages', 'movil', 'src', 'mapaDivoox.tsx'),
      'utf8',
    );
    expect(pieza).toMatch(/export const LADO_MARCA_MANEJANDO = 30;/);
    expect(pieza).toMatch(/const LADO_ANDROID_MANEJANDO = 32;/);
    expect(leer('piezas/Mapa.tsx')).toContain('alCargar={vista.listo} chico />');
    // El viaje ya no lleva el isotipo (C-PUNTERO-DE-NAVEGACION, 21 dic 2026).
    expect(leer('piezas/mapaWeb.ts')).toContain('iconSize: [LADO_DRIVER, LADO_DRIVER],');
  });
});

describe('C-PUNTA-CON-EL-MAPA: la punta del conductor mira hacia donde va, también con el mapa girado', () => {
  // 20 dic 2026, visto en el emulador de Android en Detroit: rodando hacia el sur, con el mapa girado
  // hacia adelante, la punta negra apuntaba HACIA ATRÁS. Se giraba contra el norte (`rotation={rumbo}`
  // con `flat`, que en esta versión de la librería no gira el marcador con el mapa) y no contra la
  // cámara. Ahora, en Android igual que en iPhone, el giro es el rumbo menos el rumbo de la cámara:
  // siguiendo al conductor, la punta siempre mira hacia arriba de la pantalla.
  it('en Android la punta gira respecto de la cámara y no depende de `flat`', () => {
    const viaje = leer('piezas/MapaViaje.tsx');
    expect(viaje).toContain("rotation={Platform.OS === 'android' ? rumbo - rumboCamara : 0}");
    expect(viaje).not.toMatch(/^\s*flat\s*$/m);
    expect(viaje).not.toMatch(/rotation=\{Platform\.OS === 'android' \? rumbo : 0\}/);
  });

  // C-MENU-SE-ESCONDE-EN-ESPERA (21 dic 2026, Richard): con la hoja recogida, el menú de abajo se
  // esconde y el mapa gana ese espacio; la flecha abre la hoja completa y el menú vuelve.
  it('en plena espera, con la hoja recogida, el menú de abajo se esconde', () => {
    const inicio = leer('Inicio.tsx');
    const fin = inicio.slice(inicio.lastIndexOf('return lienzo('));
    // El último argumento del lienzo (sinBarra) es la hoja recogida.
    const sinComentarios = fin.replace(/^\s*\/\/.*$/gm, '').replace(/\s+/g, ' ');
    expect(sinComentarios).toContain('true, true, hojaRecogida, );');
    expect(inicio).toContain('{sinBarra ? null : (');
    expect(inicio).toContain('margenAbajo={hojaRecogida ? margenAbajoInicio : 0}');
  });
});
