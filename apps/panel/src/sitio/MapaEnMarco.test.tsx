import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { RUTA_MARCO_MAPA, mensajeDeConfianza } from '@tumbite/compartido/src/marcoMapa';
import { MapaEnMarco } from './MapaEnMarco';

/**
 * C-MAPA-EN-MARCO (26 dic 2026): el mapa de Google manda a Google la dirección completa de la página
 * que lo carga. Una página con código secreto no lo carga nunca: usa el marco de dirección fija.
 */
const DATOS = {
  idioma: 'es' as const,
  centro: { lat: 1, lng: 2 },
  alto: 320,
  etiqueta: 'Mapa del viaje en vivo',
  puntos: [{ id: 'conductor', lat: 1, lng: 2, color: '#101010', isotipo: true }],
};

function mensaje(datos: unknown, origen: string, fuente: unknown) {
  const e = new MessageEvent('message', { data: datos, origin: origen });
  Object.defineProperty(e, 'source', { value: fuente });
  act(() => {
    window.dispatchEvent(e);
  });
}

describe('C-MAPA-EN-MARCO · la página habla con el marco, nunca con Google', () => {
  afterEach(() => vi.restoreAllMocks());

  it('el marco tiene una dirección fija, sin código, y recibe qué pintar solo cuando avisa que está listo', () => {
    render(<MapaEnMarco {...DATOS} />);
    const marco = screen.getByTestId('mapa-en-marco') as HTMLIFrameElement;
    expect(marco.getAttribute('src')).toBe(RUTA_MARCO_MAPA);
    expect(marco.getAttribute('title')).toBe('Mapa del viaje en vivo');
    const ventana = marco.contentWindow as Window;
    const enviar = vi.spyOn(ventana, 'postMessage').mockImplementation(() => undefined);
    expect(enviar).not.toHaveBeenCalled();
    mensaje({ divooxMapa: 'listo' }, window.location.origin, ventana);
    expect(enviar).toHaveBeenCalledTimes(1);
    const [carga, destino] = enviar.mock.calls[0] as unknown as [
      { divooxMapa: string; datos: typeof DATOS },
      string,
    ];
    // Solo a nuestro propio sitio: nunca a «*».
    expect(destino).toBe(window.location.origin);
    expect(carga).toMatchObject({
      divooxMapa: 'pintar',
      datos: { alto: 320, puntos: DATOS.puntos },
    });
  });

  it('un mensaje de otro sitio o de otra ventana se ignora', () => {
    const mover = vi.fn();
    render(<MapaEnMarco {...DATOS} alMoverCentro={mover} />);
    const ventana = (screen.getByTestId('mapa-en-marco') as HTMLIFrameElement)
      .contentWindow as Window;
    const enviar = vi.spyOn(ventana, 'postMessage').mockImplementation(() => undefined);
    const centro = { divooxMapa: 'centro', punto: { lat: 9, lng: 9 } };
    mensaje(centro, 'https://otro-sitio.example', ventana);
    mensaje(centro, window.location.origin, window);
    mensaje({ divooxMapa: 'listo' }, 'https://otro-sitio.example', ventana);
    expect(mover).not.toHaveBeenCalled();
    expect(enviar).not.toHaveBeenCalled();
    mensaje(centro, window.location.origin, ventana);
    expect(mover).toHaveBeenCalledWith({ lat: 9, lng: 9 });
  });

  it('el marco mide lo que mide su contenido: el botón primero, el mapa al abrirse', () => {
    render(<MapaEnMarco {...DATOS} />);
    const marco = screen.getByTestId('mapa-en-marco') as HTMLIFrameElement;
    const ventana = marco.contentWindow as Window;
    // Bajo demanda: antes de abrir, solo cabe el botón (sin hueco en blanco debajo).
    expect(marco.style.height).toBe('56px');
    mensaje({ divooxMapa: 'alto', alto: 320 }, window.location.origin, ventana);
    expect(marco.style.height).toBe('320px');
    // Nunca más que el mapa, ni por un número absurdo ni por otro sitio.
    mensaje({ divooxMapa: 'alto', alto: 99_999 }, window.location.origin, ventana);
    expect(marco.style.height).toBe('320px');
    mensaje({ divooxMapa: 'alto', alto: 100 }, 'https://otro-sitio.example', ventana);
    expect(marco.style.height).toBe('320px');
  });

  it('la regla de confianza: mismo sitio y la ventana esperada', () => {
    const v = {};
    expect(
      mensajeDeConfianza({ origin: 'https://divoox.com', source: v }, 'https://divoox.com', v),
    ).toBe(true);
    expect(
      mensajeDeConfianza({ origin: 'https://x.example', source: v }, 'https://divoox.com', v),
    ).toBe(false);
    expect(
      mensajeDeConfianza({ origin: 'https://divoox.com', source: {} }, 'https://divoox.com', v),
    ).toBe(false);
    expect(
      mensajeDeConfianza(
        { origin: 'https://divoox.com', source: null },
        'https://divoox.com',
        null,
      ),
    ).toBe(false);
  });

  it('en el sitio público solo el marco carga el mapa de Google', () => {
    // «UbicacionEspera» es la lista de espera pública: su dirección no lleva ningún código.
    const PERMITIDOS = ['MarcoMapa.tsx', 'UbicacionEspera.tsx'];
    const carpeta = join(__dirname);
    const culpables = readdirSync(carpeta)
      .filter((f) => f.endsWith('.tsx') && !f.includes('.test.'))
      .filter((f) => /\bMapaGoogleBajoDemanda\b/.test(readFileSync(join(carpeta, f), 'utf8')))
      .filter((f) => !PERMITIDOS.includes(f));
    expect(culpables).toEqual([]);
  });
});
