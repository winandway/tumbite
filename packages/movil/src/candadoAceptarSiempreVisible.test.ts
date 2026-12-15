import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-ACEPTAR-SIEMPRE-VISIBLE (14 dic 2026, Richard por Gerencia) — todos los países. Conductores con
 * celular de pantalla chica decían que, cuando suena la carrera, «Aceptar» quedaba muy abajo, casi
 * escondido. Con letra grande en un celular de 320×568 quedaba FUERA de la pantalla (visto en la web de
 * Driver; prueba en navegador: e2e/recorrido/aceptarSiempreVisible.spec.ts, en rojo antes del arreglo).
 *
 * Arreglo, en la pieza única de las ofertas (viaje, envío, carga y pedido de comida):
 *  - la oferta es una tarjeta CENTRADA en la pantalla, con aire arriba y abajo (barra de estado,
 *    barra de gestos del iPhone y botones de Android);
 *  - orden de Richard: arriba la cuenta regresiva y «Ganas $X», JUSTO DEBAJO «Aceptar» (fijo, nunca
 *    se desplaza ni se encoge), después la recogida, el destino, el pago y el resto (lo único que se
 *    desplaza) y al final «Rechazar» como texto;
 *  - «Aceptar» es más grande (60 de alto, letra de 18,5), con los mismos colores.
 */
const raiz = join(import.meta.dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');

describe('C-ACEPTAR-SIEMPRE-VISIBLE: «Aceptar» de cada oferta siempre a la vista', () => {
  it('la tarjeta de la oferta va centrada y con aire sobre los bordes del teléfono', () => {
    const s = leer('packages/movil/src/HojaOferta.tsx');
    expect(s).toMatch(/justifyContent: 'center'/);
    expect(s).not.toMatch(/justifyContent: 'flex-end'/);
    expect(s).toMatch(/paddingBottom: bordes\.bottom \+ 16/);
    expect(s).toMatch(/borderRadius: 24/);
  });

  it('la pieza pone «Aceptar» justo debajo de lo de arriba, antes del detalle que se desplaza', () => {
    const s = leer('packages/movil/src/HojaOferta.tsx');
    const cont = s.slice(s.indexOf('function Contenido'));
    const iArriba = cont.indexOf('{arriba}');
    const iAceptar = cont.indexOf('{aceptar}');
    const iMedio = cont.indexOf('-medio`');
    const iAbajo = cont.indexOf('{abajo}');
    expect(iArriba).toBeGreaterThan(0);
    expect(iAceptar).toBeGreaterThan(iArriba);
    expect(iMedio).toBeGreaterThan(iAceptar);
    expect(iAbajo).toBeGreaterThan(iMedio);
    // Ni lo de arriba ni «Aceptar» están dentro del desplazamiento.
    expect(cont.slice(cont.indexOf('<ScrollView'), cont.indexOf('</ScrollView>'))).not.toMatch(
      /\{arriba\}|\{aceptar\}/,
    );
  });

  it('el botón grande existe en la pieza de Driver', () => {
    const s = leer('packages/movil/src/driverKit.tsx');
    expect(s).toContain('export function BotonAceptarDriver');
    expect(s).toMatch(/minHeight: 64/);
  });

  for (const archivo of [
    'apps/repartidor/src/viajes/OfertaViaje.tsx',
    'apps/repartidor/src/grandes/Oferta.tsx',
  ])
    it(`${archivo}: «Aceptar» grande va en su lugar fijo y la ruta abre el detalle, antes del pago`, () => {
      const s = leer(archivo);
      expect(s).toMatch(/<HojaOferta/);
      const aceptar = s.slice(s.indexOf('aceptar={'), s.indexOf('abajo={'));
      expect(aceptar).toMatch(/<BotonAceptarDriver[^>]*testID="oferta-aceptar"/);
      expect(s.slice(s.indexOf('abajo={'))).not.toContain('testID="oferta-aceptar"');
      // Debajo de «Aceptar»: primero la ruta (recogida y destino) y después el cobro en mano.
      const detalle = s.slice(s.indexOf('<HojaOferta'));
      const cuerpo = detalle.slice(detalle.indexOf('    >\n'));
      const iRuta = cuerpo.indexOf('<RutaDriver');
      const iCobro = cuerpo.search(/testID="oferta-(viaje-en-mano|cobro-en-mano)"/);
      expect(iRuta).toBeGreaterThan(0);
      expect(iCobro).toBeGreaterThan(iRuta);
    });
});
