import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { accionDeMotivo } from './papeles/logica';

/**
 * C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026): Driver enchufa la tarjeta en su lugar y la pantalla que
 * no se cierra pregunta también si está conectado. La lógica se prueba en packages/movil y compartido.
 */
const inicio = readFileSync(new URL('./Inicio.tsx', import.meta.url), 'utf8');
const raiz = readFileSync(new URL('./app/_layout.tsx', import.meta.url), 'utf8');

describe('C-ACTUALIZAR-COMO-LOS-GRANDES · Driver', () => {
  it('la tarjeta va en el Inicio, dentro del bloque de arriba que mide el mapa, una sola vez', () => {
    expect(inicio.match(/<TarjetaActualizar\b/g)).toHaveLength(1);
    const bloque = inicio.slice(
      inicio.indexOf('setAltoArriba(Math.round'),
      inicio.indexOf('<ZoomViaje'),
    );
    expect(bloque).toContain('<TarjetaActualizar');
    expect(bloque).toContain('play={ActualizarPlay}');
  });
  it('no sale con un pedido, un viaje, una ruta ni una oferta a la vista', () => {
    const tarjeta = inicio.slice(inicio.indexOf('<TarjetaActualizar'));
    const props = tarjeta.slice(0, tarjeta.indexOf('/>'));
    for (const x of ['activo', 'estado?.ocupadoEn', 'ofertas.length', 'ofertasViaje.length'])
      expect(props).toContain(x);
  });
  it('el cierre abierto (cobro y calificación, o el resumen de la ruta) cuenta como trabajo', () => {
    expect(inicio).toContain("fijarCierreAbierto('viaje', cierreAbierto)");
    expect(inicio).toMatch(/const cierreAbierto = cierreViaje !== null/);
    const tarjeta = inicio.slice(inicio.indexOf('<TarjetaActualizar'));
    expect(tarjeta.slice(0, tarjeta.indexOf('/>'))).toContain('cierreAbierto');
    const miRuta = readFileSync(new URL('./flex/MiRuta.tsx', import.meta.url), 'utf8');
    const resumen = miRuta.slice(miRuta.indexOf('function ResumenRuta('));
    expect(resumen.slice(0, resumen.indexOf('return ('))).toContain(
      "fijarCierreAbierto('ruta', true)",
    );
    // La pantalla que no se cierra lo mira en el momento, no cada 30 segundos.
    const aviso = readFileSync(
      new URL('../../../packages/movil/src/AvisoVersion.tsx', import.meta.url),
      'utf8',
    );
    expect(aviso).toMatch(/const modo = cierreAbierto \? 'al-terminar' : modoObligatorio\(/);
  });
  it('la raíz no pinta tarjetas encima de quien tiene sesión, y mira si está conectado', () => {
    expect(raiz).toContain('tarjetaAparte={Boolean(usuario)}');
    expect(raiz).toContain('situacionSegunSesion(');
  });
  it('si el servidor pide la versión nueva para conectarse, el motivo lleva su botón', () => {
    expect(accionDeMotivo('version')).toBe('actualizar');
    expect(inicio.match(/x\.campo === 'version'\) revisarActualizacion\(\)/g)).toHaveLength(2);
  });
});
