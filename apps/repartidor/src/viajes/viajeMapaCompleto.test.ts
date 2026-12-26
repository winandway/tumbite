import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXTOS_MAPA_VIAJE } from './textosMapa';

/**
 * C-VIAJE-MAPA-COMPLETO (20 dic 2026, orden de Richard; todos los países, Android, iPhone y web).
 * «Lo que la gente realmente necesita es una pantalla grande donde vea el mapa para dirigirse al
 * lugar. Y eso hoy no lo tenemos». La pantalla del viaje de Driver es el mapa a pantalla completa
 * (como Uber Driver): arriba el letrero con la próxima vuelta y a dónde va, abajo una hoja corta con
 * lo que falta, a quién lleva, cuánto cobra y el deslizador del paso. Lo demás, en los detalles.
 * Seguridad es un escudo pequeño sobre el mapa, no un botón rojo grande. Este candado se pone en rojo
 * si la pantalla vuelve a ser un formulario largo con el mapa en una tarjeta.
 */
const leer = (r: string) => readFileSync(join(import.meta.dirname, '..', r), 'utf8');
const viaje = leer('viajes/ViajeActivo.tsx');
const piezas = leer('viajes/PantallaViajeMapa.tsx');
const mapa = leer('piezas/MapaViaje.tsx');
const inicio = leer('Inicio.tsx');

describe('C-VIAJE-MAPA-COMPLETO · la pantalla del viaje es el mapa', () => {
  it('el mapa va de fondo, a pantalla completa, y la pantalla no es un formulario que se desplaza', () => {
    const raiz = viaje.search(/<View\s+testID="viaje-activo"\s+style=\{\{ flex: 1/);
    expect(raiz).toBeGreaterThan(0);
    // C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026): en todo el viaje menos entre «Llegué» e «Iniciar».
    expect(viaje.slice(raiz, raiz + 260)).toContain('{sinIniciar ? (');
    const mapaDeFondo = viaje.indexOf('El mapa, de fondo y a pantalla completa', raiz);
    expect(mapaDeFondo).toBeGreaterThan(raiz);
    const fondo = viaje.slice(mapaDeFondo, mapaDeFondo + 500);
    expect(fondo).toContain("position: 'absolute', left: 0, right: 0, top: 0, bottom: 0");
    expect(fondo).toContain('<MapaViaje');
    // El formulario largo de antes (todo dentro de AnchoDriver con relleno) no vuelve.
    expect(viaje).not.toContain(
      '<AnchoDriver estilo={{ padding: 16, gap: 12 }}>\n      <View testID="viaje-activo"',
    );
    // Ni el mapa en una tarjeta de 200 de alto.
    expect(viaje).not.toMatch(/alto=\{mapaGrande \? 380 : 200\}/);
  });

  it('el mapa sigue al conductor, gira con su rumbo y se acerca al llegar; el dedo lo suelta', () => {
    expect(mapa).toMatch(
      /animateCamera\(\s*\{\s*center: \{ latitude: lat, longitude: lng \},\s*heading: rumbo/,
    );
    // C-MAPA-COMO-GOOGLE (22 dic 2026): se acerca al llegar y antes de cada giro (zoomDeManejo).
    expect(mapa).toMatch(
      /zoomDeManejo\(\{ velocidad: curso\?\.velocidad, metrosAlGiro: giro, metrosAlPunto \}\)/,
    );
    expect(mapa).toContain('onPanDrag={soltar}');
    // C-MAPA-VUELVE-A-SEGUIR: cada toque se anota (el mapa vuelve solo a los segundos).
    expect(viaje).toMatch(
      /alSoltar=\{\(\) => \{\s*setToqueMapa\(Date\.now\(\)\);\s*setSiguiendo\(false\);/,
    );
    expect(viaje).toContain('testID="viaje-centrar"');
    // C-PUNTERO-DE-NAVEGACION (21 dic 2026, orden de Richard): manejando, el conductor es un puntero
    // de navegación como el de Google Maps, no el isotipo.
    expect(mapa).toContain('<PunteroNavegacion />');
    expect(mapa).not.toContain('<MarcaIsotipo');
  });

  it('los márgenes del mapa esperan a que el mapa cargue (antes cerraba la app en Android)', () => {
    // La librería llama a GoogleMap.setPadding al recibir la propiedad; sin mapa todavía, es un cierre.
    expect(mapa).toContain('mapPadding={listo ? relleno : undefined}');
    expect(mapa).not.toMatch(/mapPadding=\{\{/);
    expect(mapa).toMatch(/onMapReady=\{\(\) => \{\s*setListo\(true\);/);
  });

  it('solo el punto de la etapa: recogida en negro, destino en rojo; la línea por las calles, recortada', () => {
    expect(viaje).toContain('const tipoPunto = encuadreDeEtapa({');
    expect(mapa).toContain('testID={`viaje-mapa-punto-${tipo}`}');
    expect(mapa).toContain('recortarRuta(ruta, yo)');
  });

  it('arriba, el letrero con la próxima vuelta, la distancia y a dónde va', () => {
    expect(viaje).toMatch(/<LetreroViaje\s+maniobra=/);
    expect(viaje).toContain('const pasoCercano = enMovimiento ? proximaManiobra(restante) : null;');
    // La flecha de la vuelta va APAGADA (términos del mapa de Google): solo Richard la enciende.
    expect(viaje).toMatch(/: VUELTAS_EN_EL_LETRERO\s+\? pasoCercano\s+: null;/);
    // «Llegaste» va con el mismo radio con que la app deja terminar, y lo que falta nunca es menos
    // que la recta al punto: el letrero y la pregunta de «se bajó antes» no se contradicen.
    expect(viaje).toMatch(/metrosEnRecta <= RADIO_DESTINO_VIAJE_M/);
    expect(viaje).toContain('Math.max(metrosPorCalles, metrosEnRecta)');
    expect(leer('viajes/navegacionLogica.ts')).toContain(
      'export const VUELTAS_EN_EL_LETRERO = false;',
    );
    for (const id of [
      'viaje-letrero',
      // C-LETRERO-COMPACTO: los minutos que faltan van arriba, en el letrero.
      'viaje-letrero-tiempo',
      'viaje-letrero-distancia',
      'viaje-letrero-titulo',
      'viaje-letrero-lugar',
    ])
      expect(piezas).toContain(`testID="${id}"`);
  });

  it('abajo, la hoja corta: lo que falta, el paso, el cobro en verde, el chat y el deslizador', () => {
    const hoja = viaje.slice(
      viaje.indexOf('<HojaViaje'),
      viaje.indexOf('{/* C-PRECIO-PROTAGONISTA'),
    );
    // C-HOJA-MINIMA (21 dic 2026): lo que falta subió al letrero; la hoja corta ya no lo repite.
    expect(hoja).not.toContain('testID="viaje-falta"');
    for (const id of ['viaje-titulo', 'viaje-cobro-corto', 'viaje-abrir-chat', 'viaje-pendiente'])
      expect(hoja).toContain(`testID="${id}"`);
    expect(hoja).toContain('{accionDeLaHoja}');
    // Dinero que cobra: en verde (regla de Richard del 15 dic).
    expect(hoja).toMatch(/backgroundColor: cobraEnManoMetodo \? COLOR\.exitoSuave/);
    expect(hoja).toMatch(/color: cobraEnManoMetodo \? C\.exito/);
    expect(piezas).toContain('testID="viaje-detalles"');
  });

  it('seguridad es un escudo pequeño sobre el mapa; la emergencia vive en su hoja, no en la pantalla', () => {
    expect(viaje).toMatch(
      /<BotonRedondoMapa\s+icono="shield-checkmark-outline"[\s\S]{0,200}testID="viaje-seguridad"/,
    );
    const hoja = viaje.indexOf('testID="hoja-seguridad"');
    const emergencia = viaje.indexOf('t.emergencia');
    expect(hoja).toBeGreaterThan(0);
    expect(emergencia).toBeGreaterThan(hoja);
    expect(viaje.indexOf('t.emergencia', emergencia + 1)).toBe(-1);
  });

  it('soltar el viaje pide el motivo y se confirma deslizando (nunca con un toque)', () => {
    expect(viaje).not.toMatch(/onPress=\{\(\) => void paso\('liberar'/);
    expect(viaje).toContain('testID="hoja-soltar"');
    expect(viaje).toContain('testID="soltar-deslizar"');
    for (const idioma of ['es', 'en'] as const)
      expect(TEXTOS_MAPA_VIAJE[idioma].soltarMotivos.map((m) => m.id)).toEqual([
        'no_responde',
        'no_puedo_llegar',
        'vehiculo',
        'punto_inseguro',
        'otro',
      ]);
  });

  it('el inicio no envuelve el viaje en su desplazable y esconde la barra de abajo en modo mapa', () => {
    expect(inicio).toContain('const enMapa = viajeEnMapa(viajeMostrado, cierreViaje);');
    expect(inicio).toContain('alModoMapa={setViajeModoMapa}');
    expect(inicio).toMatch(/enMapa,\s*false,\s*enMapa && viajeModoMapa,\s*\);/);
    expect(inicio).toContain('{sinBarra ? null : (');
    // El cierre («Viaje terminado») sigue siendo una pantalla normal.
    expect(viaje).toContain(
      'if (cierre?.respondido && cierre.viaje.id === viaje.id) return false;',
    );
  });

  it('los textos están en español y en inglés, sin faltantes', () => {
    expect(Object.keys(TEXTOS_MAPA_VIAJE.en).sort()).toEqual(
      Object.keys(TEXTOS_MAPA_VIAJE.es).sort(),
    );
    expect(TEXTOS_MAPA_VIAJE.es.navegar).toBe('Navegar');
    expect(TEXTOS_MAPA_VIAJE.en.navegar).toBe('Navigate');
  });
});

/**
 * C-LOGO-DEL-MAPA-A-LA-VISTA (21 dic 2026; todos los países). Visto en el emulador: en el viaje, el
 * botón de seguridad quedaba encima del logo de Google, que el mapa pinta abajo a la izquierda, pegado
 * a la hoja. Las condiciones del mapa de Google piden que su logo se vea. El botón sube lo justo.
 * En rojo antes: el botón iba al ras de la hoja.
 */
describe('C-LOGO-DEL-MAPA-A-LA-VISTA: el botón de seguridad no tapa el logo del mapa', () => {
  const viaje = readFileSync(join(__dirname, 'ViajeActivo.tsx'), 'utf8');
  const pantalla = readFileSync(join(__dirname, 'PantallaViajeMapa.tsx'), 'utf8');

  it('hay un hueco fijo para el logo y es más alto que el logo (unos 26 de alto)', () => {
    const m = pantalla.match(/export const HUECO_LOGO_MAPA = (\d+);/);
    expect(m).not.toBeNull();
    expect(Number(m?.[1])).toBeGreaterThanOrEqual(30);
  });

  it('el botón de seguridad del viaje va subido ese hueco', () => {
    expect(viaje).toMatch(
      /<View style=\{\{ marginBottom: sinIniciar \? 0 : HUECO_LOGO_MAPA \}\}>\s*<BotonRedondoMapa\s+icono="shield-checkmark-outline"/,
    );
  });
});
