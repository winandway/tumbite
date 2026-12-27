import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AIRE_NAVEGAR,
  BOTON_AIRE,
  BOTON_LADO,
  ESCUDO_LADO,
  ESCUDO_SUBE,
  NAVEGAR_ALTO,
  NAVEGAR_BAJA,
  ZOOM_ALTO,
  ZOOM_BAJA,
  cabeElZoom,
  chatEnFila,
  hojaEnSuTope,
  topeDeLaHoja,
} from './escudoLibre';

/**
 * C-ESCUDO-LIBRE (27 dic 2026) — todos los países · Driver. En 320 × 568 con la letra al máximo los − y +
 * del mapa tapaban el 77 % del escudo de «Seguridad», la entrada al número de emergencias.
 */
const leer = (archivo: string) => readFileSync(join(__dirname, archivo), 'utf8');
const viaje = leer('ViajeActivo.tsx');
const piezas = leer('PantallaViajeMapa.tsx');
const HUECO_LOGO = Number(/export const HUECO_LOGO_MAPA = (\d+);/.exec(piezas)?.[1]);

type Pantalla = { alto: number; letrero: number; hoja: number };
/** Cuántos puntos del escudo quedan debajo de los − y + si se pintan los dos. */
const tapado = ({ alto, letrero, hoja }: Pantalla) => {
  const escudo = alto - hoja - ESCUDO_SUBE - HUECO_LOGO - ESCUDO_LADO;
  const zoom = letrero + ZOOM_BAJA;
  return Math.max(0, Math.min(escudo + ESCUDO_LADO, zoom + ZOOM_ALTO) - Math.max(escudo, zoom));
};
const cabe = ({ alto, letrero, hoja }: Pantalla) =>
  cabeElZoom({
    altoPantalla: alto,
    altoLetrero: letrero,
    altoHoja: hoja,
    huecoLogo: HUECO_LOGO,
  });

describe('C-ESCUDO-LIBRE · el escudo del viaje, entero en cualquier pantalla y letra', () => {
  it('320 × 568 con la letra al máximo (77 % tapado, medido): los − y + ceden', () => {
    const chica = { alto: 568, letrero: 92, hoja: 365 };
    expect(Math.round((tapado(chica) / ESCUDO_LADO) * 100)).toBe(77);
    expect(cabe(chica)).toBe(false);
  });

  it('360 × 640 con la misma letra: caben los dos y siguen saliendo', () => {
    const mediana = { alto: 640, letrero: 92, hoja: 365 };
    expect(tapado(mediana)).toBe(0);
    expect(cabe(mediana)).toBe(true);
  });

  it('en todas las medidas: nunca lo tapan, y solo se quitan cuando de verdad lo tapaban', () => {
    for (let alto = 480; alto <= 1000; alto += 8)
      for (let letrero = 60; letrero <= 92; letrero += 4)
        // Hasta donde el escudo todavía queda debajo del letrero.
        for (let hoja = 120; alto - hoja - 94 >= letrero; hoja += 7) {
          const p = { alto, letrero, hoja };
          expect({ ...p, cabe: cabe(p) }).toEqual({ ...p, cabe: tapado(p) === 0 });
        }
  });

  type Caso = {
    alto: number;
    /** `null`: antes de «Iniciar» (viaje de pasajeros), sin letrero ni mapa. */
    letrero: number | null;
    natural: number;
    conNavegar: boolean;
    /** Lo que nunca se desliza: asa + botones de la acción + relleno de abajo. */
    fijo: number;
    botones?: number;
  };
  /** La pantalla ya pintada: dónde queda cada cosa, contado desde el borde de arriba del mapa. */
  const pintar = (c: Caso) => {
    const botones = c.botones ?? 2;
    const tope = Math.max(
      topeDeLaHoja({
        altoPantalla: c.alto,
        altoLetrero: c.letrero,
        conNavegar: c.conNavegar,
        huecoLogo: HUECO_LOGO,
      })!,
      c.fijo,
    );
    const hoja = Math.min(c.natural, tope);
    const cima = c.alto - hoja;
    const hueco = c.letrero == null ? 0 : HUECO_LOGO;
    const fila =
      c.letrero == null ||
      chatEnFila({
        altoPantalla: c.alto,
        altoLetrero: c.letrero,
        altoHoja: hoja,
        conNavegar: c.conNavegar,
        botones,
      });
    const altoBotones = fila ? BOTON_LADO : botones * BOTON_LADO + (botones - 1) * BOTON_AIRE;
    return {
      hoja,
      cima,
      fila,
      escudo: cima - ESCUDO_SUBE - hueco - ESCUDO_LADO,
      chat: cima - ESCUDO_SUBE - altoBotones,
      finNavegar: c.conNavegar ? c.letrero! + NAVEGAR_BAJA + NAVEGAR_ALTO : (c.letrero ?? 0),
    };
  };
  const enteros = (c: Caso) => {
    const p = pintar(c);
    // El botón de la acción cabe con su alto real, sin deslizar.
    expect(p.hoja).toBeGreaterThanOrEqual(Math.min(c.fijo, c.natural));
    // La hoja no toca «Navegar», y el chat y la llamada tampoco.
    expect(p.cima).toBeGreaterThanOrEqual(p.finNavegar);
    expect(p.chat).toBeGreaterThanOrEqual(p.finNavegar);
    // El escudo, entero y bajo el letrero.
    expect(p.escudo).toBeGreaterThanOrEqual(c.letrero ?? 8);
    return p;
  };

  /** Alto real de los botones con su letra: el deslizador es fijo; los otros crecen por renglón. */
  const DESLIZADOR = 60;
  const boton = (renglones: number, letra: number) =>
    Math.max(52, Math.ceil(renglones * 16.5 * 1.5 * letra) + 2);
  const RELLENO = 48;
  const asa = (letra: number) => Math.ceil(18 + 12 * 1.5 * letra);
  const ETAPAS = [
    ['camino a la recogida', true, false, () => DESLIZADOR],
    [
      'camino, código escrito',
      true,
      false,
      (l: number) => DESLIZADOR + 8 + boton(l > 1.3 ? 2 : 1, l),
    ],
    ['en el punto, sin código', false, true, () => DESLIZADOR],
    ['en el punto, código por escribir', false, true, (l: number) => boton(l > 1.3 ? 2 : 1, l)],
    [
      'en el punto, código escrito',
      false,
      true,
      (l: number) => DESLIZADOR + 8 + boton(l > 1.3 ? 2 : 1, l),
    ],
    ['en viaje', true, false, () => DESLIZADOR],
    [
      'en viaje, envío con código',
      true,
      false,
      (l: number) => DESLIZADOR + 8 + boton(l > 1 ? 3 : 2, l),
    ],
    ['parada', false, false, () => DESLIZADOR],
  ] as const;
  const PANTALLAS = [
    ['320 × 568', 536],
    ['360 × 640', 603],
    ['360 × 800', 754],
    ['normal', 840],
  ] as const;
  const LETRAS = [
    ['normal', 1, 74],
    ['1,3', 1.3, 84],
    ['máxima', 1.6, 92],
  ] as const;
  /** Lo que suma cada aviso al resumen (medido: mensaje 192 y «sin señal» 173 con la letra máxima). */
  const AVISOS = [
    ['sin aviso', 0],
    ['mensaje nuevo', 192],
    ['sin señal', 173],
    ['las dos', 365],
  ] as const;

  for (const [etapa, conNavegar, sinIniciar, accion] of ETAPAS)
    for (const [pantalla, alto] of PANTALLAS)
      it(`${etapa} · ${pantalla}: escudo, «Navegar», chat y botón enteros con toda letra y aviso`, () => {
        for (const [, letra, letrero] of LETRAS)
          for (const [, aviso] of AVISOS)
            for (const botones of [1, 2, 3]) {
              const fijo = asa(letra) + accion(letra) + RELLENO;
              enteros({
                alto,
                letrero: sinIniciar ? null : letrero,
                natural: fijo + Math.ceil(110 * letra) + aviso,
                conNavegar,
                fijo,
                botones,
              });
            }
      });

  it.each([
    ['320 × 568, letra al máximo, sin aviso', 536, 92, 333],
    ['320 × 568, letra al máximo, mensaje', 536, 92, 524],
    ['320 × 568, letra al máximo, sin señal', 536, 92, 505],
    ['320 × 568, letra normal, mensaje', 536, 74, 353],
    ['320 × 568, letra normal, las dos', 536, 74, 437],
    ['320 × 568, letra normal, sin señal', 536, 74, 324],
    ['360 × 640, letra al máximo, mensaje', 603, 92, 496],
    ['360 × 640, letra al máximo, sin señal', 603, 92, 478],
    ['360 × 640, letra al máximo, las dos', 603, 92, 640],
    ['360 × 800, letra al máximo, mensaje', 754, 92, 496],
  ])('%s (medida, algo quedaba tapado): ahora todo entero', (_n, alto, letrero, natural) => {
    const p = enteros({ alto, letrero, natural, conNavegar: true, fijo: 156 });
    expect(p.fila).toBe(true);
    // El resumen conserva un trozo a la vista, que se desliza.
    expect(p.hoja - 156).toBeGreaterThanOrEqual(90);
  });

  it.each([
    ['320 × 568, letra normal, sin aviso', 536, 74, 240],
    ['360 × 640, letra normal, sin aviso', 603, 74, 240],
    ['360 × 640, letra normal, mensaje', 603, 74, 336],
    ['360 × 640, letra al máximo, sin aviso', 603, 92, 333],
    ['360 × 800, letra al máximo, sin aviso', 754, 92, 333],
  ])('%s (medida, todo libre): nada cambia de sitio', (_n, alto, letrero, natural) => {
    const p = enteros({ alto, letrero, natural, conNavegar: true, fijo: 156 });
    expect(p).toMatchObject({ hoja: natural, fila: false });
  });

  it('en todas las medidas: donde ya estaba todo libre, ni la hoja ni los botones se mueven', () => {
    for (let alto = 480; alto <= 1000; alto += 8)
      for (const letrero of [74, 84, 92])
        for (const conNavegar of [true, false])
          for (const botones of [2, 3])
            for (let natural = 160; natural < alto; natural += 5) {
              const fin = conNavegar ? letrero + NAVEGAR_BAJA + NAVEGAR_ALTO : letrero;
              const cima = alto - natural - ESCUDO_SUBE;
              const columna = botones * BOTON_LADO + (botones - 1) * BOTON_AIRE;
              const libre = cima - columna >= fin && cima - HUECO_LOGO - ESCUDO_LADO >= letrero;
              if (!libre) continue;
              const p = pintar({ alto, letrero, natural, conNavegar, fijo: 156, botones });
              expect(p).toMatchObject({ hoja: natural, fila: false });
            }
  });

  it('antes de medir la pantalla, sin tope y en columna, como siempre', () => {
    const m = { altoPantalla: null, altoLetrero: 116, conNavegar: true };
    expect(topeDeLaHoja({ ...m, huecoLogo: HUECO_LOGO })).toBeUndefined();
    expect(chatEnFila({ ...m, altoHoja: 250, botones: 2 })).toBe(false);
  });

  it('a lo ancho caben: el escudo y «Navegar», y el escudo con la fila de tres botones, en 320', () => {
    const libre = 320 - 24;
    // «Navegar» con la letra al máximo, medido en el emulador: 166.
    expect(ESCUDO_LADO + 166).toBeLessThan(libre);
    expect(ESCUDO_LADO + 3 * BOTON_LADO + 2 * BOTON_AIRE).toBeLessThan(libre);
    expect(AIRE_NAVEGAR).toBeGreaterThan(0);
  });

  it('la pantalla usa ese tope y esa fila', () => {
    expect(viaje).toContain('altoMaximo={topeHoja}');
    expect(viaje).toMatch(
      /const topeHoja = topeDeLaHoja\(\{\s*altoPantalla,\s*altoLetrero: sinIniciar \? null : altoLetrero,\s*conNavegar,\s*huecoLogo: HUECO_LOGO_MAPA,\s*\}\);/,
    );
    expect(viaje).toContain("const conNavegar = viaje.estado !== 'conductor_llego' && !enParada;");
    expect(viaje).toContain("flexDirection: botonesEnFila ? 'row' : 'column',");
    expect(viaje).toContain('botones: 1 + (conLlamada ? 1 : 0) + (siguiendo ? 0 : 1),');
    expect(viaje).toContain(`top: altoLetrero + ${NAVEGAR_BAJA} }`);
    const navegar = piezas.slice(piezas.indexOf('export function BotonNavegarMapa'));
    expect(navegar.slice(0, navegar.indexOf('<Text'))).toContain(`height: ${NAVEGAR_ALTO},`);
  });

  it('el botón de la acción nunca se desliza y su alto real manda sobre el tope', () => {
    const hoja = piezas.slice(piezas.indexOf('export function HojaViaje('));
    expect(hoja).toContain('maxHeight: abierta ? undefined : tope,');
    expect(hoja).toContain('Math.max(altoMaximo, altoAsa + altoAccion + relleno)');
    expect(hoja).toContain('setAltoAccion(Math.ceil(ev.nativeEvent.layout.height))');
    expect(hoja).toContain('setAltoAsa(Math.ceil(ev.nativeEvent.layout.height))');
    const resumen = hoja.slice(hoja.indexOf('testID="viaje-resumen"'), hoja.indexOf('{resumen}'));
    expect(resumen).toContain('scrollEnabled={!abierta}');
    expect(resumen).toContain('flexGrow: 0, flexShrink: abierta ? 0 : 1');
    expect(hoja.indexOf('{accion}')).toBeGreaterThan(hoja.lastIndexOf('</ScrollView>'));
    // «Llegué», «Iniciar», «Completar» y el código van en `accion`; ninguno en `resumen`.
    const accion = viaje.slice(viaje.indexOf('          accion={'), viaje.indexOf('resumen={'));
    expect(accion).toContain('{accionDeLaHoja}');
    expect(accion).toContain("'viaje-escribir-codigo'");
    // El aviso largo de «ya confirmó» no roba sitio al botón: va en el resumen.
    expect(accion).not.toContain('viaje-abordaje-confirmado');
    const deslizador = readFileSync(
      join(__dirname, '../../../../packages/movil/src/Deslizador.tsx'),
      'utf8',
    );
    expect(deslizador).toContain(`const ALTO_ACCION = ${DESLIZADOR};`);
  });

  it('«ya confirmó» va arriba del resumen solo cuando la hoja llegó a su tope', () => {
    const tope = topeDeLaHoja({
      altoPantalla: 536,
      altoLetrero: 92,
      conNavegar: true,
      huecoLogo: HUECO_LOGO,
    })!;
    expect(hojaEnSuTope(tope, tope)).toBe(true);
    // El botón más alto que el tope: también está recortado.
    expect(hojaEnSuTope(tope + 30, tope)).toBe(true);
    expect(hojaEnSuTope(tope - 1, tope)).toBe(false);
    expect(hojaEnSuTope(250, undefined)).toBe(false);

    const resumen = viaje.slice(viaje.indexOf('resumen={'), viaje.indexOf('viaje-pendiente'));
    const arriba = resumen.indexOf('{avisoArriba ? avisoAbordaje : null}');
    expect(arriba).toBeGreaterThan(0);
    expect(arriba).toBeLessThan(resumen.indexOf('viaje-sin-senal'));
    const final = viaje.indexOf('{avisoArriba ? null : avisoAbordaje}');
    expect(final).toBeGreaterThan(viaje.indexOf('testID="viaje-pendiente"'));
    expect(viaje).toContain('const avisoArriba = hojaEnSuTope(altoHoja, topeHoja);');
    // Arriba o abajo suma lo mismo al alto: el aviso no salta de un lado a otro.
    expect(viaje).toContain('marginTop: avisoArriba ? 0 : -8,');
    expect(viaje).toContain('marginBottom: avisoArriba ? 0 : 8,');
  });

  it('con el botón más alto que el sitio libre (foto y código de un envío), se ve entero igual', () => {
    const fijo = 48 + 48 + 60 + 8 + 122 + 8 + 82;
    const p = pintar({ alto: 536, letrero: 92, natural: 600, conNavegar: false, fijo });
    expect(p.hoja).toBe(fijo);
    expect(p.escudo).toBeGreaterThanOrEqual(8);
  });

  it('antes de medir la pantalla, como siempre', () => {
    expect(cabeElZoom({ altoPantalla: null, altoLetrero: 116, altoHoja: 250, huecoLogo: 34 })).toBe(
      true,
    );
  });

  it('la pantalla del viaje pregunta antes de pintarlos, con su alto real', () => {
    expect(viaje).toMatch(
      /testID="viaje-activo"\s*style=.*\s*onLayout=\{\(ev\) => setAltoPantalla\(Math\.round\(ev\.nativeEvent\.layout\.height\)\)\}/,
    );
    expect(viaje).toMatch(
      /const zoomCabe = cabeElZoom\(\{\s*altoPantalla,\s*altoLetrero,\s*altoHoja,\s*huecoLogo: HUECO_LOGO_MAPA,?\s*\}\);/,
    );
    expect(viaje).toMatch(/!hojaAbierta && !sinIniciar && zoomCabe \? \(\s*<ZoomViaje/);
  });

  it('las posiciones aprobadas no cambian, y son las de la cuenta', () => {
    const zoom = leer('ZoomViaje.tsx');
    expect(zoom).toContain(`top: arriba + ${ZOOM_BAJA},`);
    expect(zoom).toContain('left: 12,');
    expect(zoom).toContain(`height: ${ZOOM_ALTO},`);
    expect(viaje).toContain('arriba={altoLetrero}');
    expect(viaje).toContain(`bottom: altoHoja + ${ESCUDO_SUBE},`);
    expect(viaje).toContain('marginBottom: sinIniciar ? 0 : HUECO_LOGO_MAPA');
    const boton = piezas.slice(piezas.indexOf('export function BotonRedondoMapa'));
    expect(boton.slice(0, boton.indexOf('export function BotonNavegarMapa'))).toContain(
      `width: ${ESCUDO_LADO},\n        height: ${ESCUDO_LADO},`,
    );
    expect(HUECO_LOGO).toBe(34);
  });
});
