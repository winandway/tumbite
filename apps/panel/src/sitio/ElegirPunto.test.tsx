import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { olvidarCargaGoogleMaps } from '@tumbite/compartido/src/mapaWebGoogle';

/**
 * C-MAPA-GOOGLE-WEB (13 nov 2026) — todos los países. En el punto de entrega de Divoox Flex, si la
 * búsqueda de direcciones de Google está encendida y existe la llave del navegador, el mapa es el
 * de Google y se carga solo al tocar «Ver en el mapa». Sin llave, Leaflet como siempre.
 */
const leaflet = vi.hoisted(() => ({
  creados: 0,
  eventos: {} as Record<string, () => void>,
}));
vi.mock('leaflet', () => {
  const mapa = {
    setView: () => mapa,
    on: (ev: string, cb: () => void) => {
      leaflet.eventos[ev] = cb;
      return mapa;
    },
    getCenter: () => ({ lat: 8.6201234567, lng: -71.6512345678 }),
    remove: () => undefined,
  };
  return {
    map: () => {
      leaflet.creados += 1;
      return mapa;
    },
    tileLayer: () => ({ addTo: () => undefined }),
    circleMarker: () => ({ bindTooltip: () => ({ addTo: () => undefined }) }),
  };
});
vi.mock('leaflet/dist/leaflet.css', () => ({}));
vi.mock('../panel/api', () => ({
  api: { pedir: vi.fn(async () => ({ busqueda: true })) },
}));

import { ElegirPunto } from './ElegirPunto';
import { api } from '../panel/api';

const LLAVE = 'AIzaSyEjemploDeLlaveDeNavegador_0123';

function scriptsDeGoogle() {
  return [...document.querySelectorAll('script')].filter((s) =>
    s.src.startsWith('https://maps.googleapis.com/'),
  );
}

describe('ElegirPunto: qué mapa se usa (C-MAPA-GOOGLE-WEB)', () => {
  beforeEach(() => {
    leaflet.creados = 0;
    olvidarCargaGoogleMaps();
    for (const s of scriptsDeGoogle()) s.remove();
  });
  afterEach(() => vi.unstubAllEnvs());

  // C-MAPA-EN-MARCO (26 dic 2026): con la llave, el mapa de Google va en el marco de dirección fija.
  // La página (que puede abrirse con un código secreto) nunca carga Google.
  it('con la llave y la búsqueda de Google: el mapa va en el marco y la página no carga Google', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_WEB_KEY', LLAVE);
    render(
      <ElegirPunto
        punto={null}
        cambiar={() => undefined}
        centro={{ lat: 10.5, lng: -66.9 }}
        pais="VE"
        idioma="es"
      />,
    );
    const marco = await screen.findByTestId('mapa-en-marco');
    expect(marco.getAttribute('src')).toBe('/map-frame');
    await new Promise((r) => setTimeout(r, 20));
    expect(scriptsDeGoogle()).toHaveLength(0);
    expect(leaflet.creados).toBe(0);
  });

  // C-LUGARES-SANCIONADOS (27 dic 2026): el pin nunca se queda sobre un lugar sin servicio.
  it('arrastrar a un lugar sin servicio: no se guarda, se avisa y el mapa del marco vuelve, cada vez', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_WEB_KEY', LLAVE);
    const cambiar = vi.fn();
    const bueno = { lat: 10.18, lng: -68 };
    render(<ElegirPunto punto={bueno} cambiar={cambiar} centro={bueno} pais="VE" idioma="es" />);
    const ventana = ((await screen.findByTestId('mapa-en-marco')) as HTMLIFrameElement)
      .contentWindow!;
    const enviar = vi.spyOn(ventana, 'postMessage').mockImplementation(() => undefined);
    const delMarco = (data: unknown) =>
      act(() => {
        window.dispatchEvent(
          new MessageEvent('message', { data, origin: window.location.origin, source: ventana }),
        );
      });
    delMarco({ divooxMapa: 'listo' });
    const centros = () =>
      enviar.mock.calls.map(
        (c) => (c[0] as unknown as { datos: { centro: typeof bueno } }).datos.centro,
      );
    for (let vez = 1; vez <= 3; vez += 1) {
      const antes = centros();
      delMarco({ divooxMapa: 'centro', punto: { lat: 23.1136, lng: -82.3666 } });
      expect(centros().length, `vez ${vez}`).toBe(antes.length + 1);
      expect(centros().at(-1)).not.toEqual(antes.at(-1));
      expect(centros().at(-1)!.lat).toBeCloseTo(bueno.lat, 5);
      expect(centros().at(-1)!.lng).toBeCloseTo(bueno.lng, 5);
    }
    expect(cambiar).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('No hay servicio');
  });

  // C-BUSCADOR-MENOS-CONSULTAS (1 ene 2027): aquí se le preguntaba a Google en cada tecla.
  it('escribir una dirección de corrido hace una sola consulta; elegirla trae su punto', async () => {
    const rutas: string[] = [];
    vi.mocked(api.pedir).mockImplementation(async (_m: string, ruta: string) => {
      rutas.push(ruta);
      if (ruta.includes('/sugerencias')) return { sugerencias: [{ id: 'ChIJ1', texto: 'Plaza' }] };
      if (ruta.includes('/punto/'))
        return { punto: { lat: 10.1, lng: -68.1 }, direccion: 'Plaza Bolívar' };
      return { busqueda: true };
    });
    const cambiar = vi.fn();
    const alDireccion = vi.fn();
    render(
      <ElegirPunto
        punto={null}
        cambiar={cambiar}
        centro={{ lat: 10.5, lng: -66.9 }}
        pais="VE"
        idioma="es"
        alDireccion={alDireccion}
      />,
    );
    await userEvent.type(await screen.findByLabelText('Buscar la dirección'), 'Plaza Bolivar');
    await userEvent.click(await screen.findByRole('button', { name: 'Plaza' }));
    await waitFor(() => expect(alDireccion).toHaveBeenCalledWith('Plaza Bolívar'));
    expect(cambiar).toHaveBeenCalledWith({ lat: 10.1, lng: -68.1 });
    const consultas = rutas.filter((r) => r.includes('/sugerencias'));
    expect(consultas).toHaveLength(1);
    expect(consultas[0]).toMatch(/q=Plaza\+Bolivar.*pais=VE/);
    vi.mocked(api.pedir).mockImplementation(async () => ({ busqueda: true }));
  });

  it('tras elegir un lugar sin servicio, «Estoy aquí» dice lo suyo y no el aviso anterior', async () => {
    vi.mocked(api.pedir).mockImplementation(async (_m: string, ruta: string) => {
      if (ruta.includes('/sugerencias')) return { sugerencias: [{ id: 'x', texto: 'Plaza' }] };
      if (ruta.includes('/punto/'))
        return { punto: { lat: 23.1136, lng: -82.3666 }, direccion: 'Plaza' };
      return { busqueda: true };
    });
    vi.stubGlobal('navigator', {
      ...window.navigator,
      geolocation: { getCurrentPosition: () => undefined },
    });
    try {
      render(
        <ElegirPunto
          punto={null}
          cambiar={() => undefined}
          centro={{ lat: 10.5, lng: -66.9 }}
          pais="VE"
          idioma="es"
        />,
      );
      fireEvent.change(await screen.findByLabelText('Buscar la dirección'), {
        target: { value: 'Plaza' },
      });
      fireEvent.click(await screen.findByRole('button', { name: 'Plaza' }));
      await screen.findByText(/No hay servicio/);
      fireEvent.click(screen.getByRole('button', { name: 'Estoy aquí' }));
      expect(screen.queryByText(/No hay servicio/)).toBeNull();
    } finally {
      vi.unstubAllGlobals();
      vi.mocked(api.pedir).mockImplementation(async () => ({ busqueda: true }));
    }
  });

  it('con la llave, aunque la búsqueda de Google esté apagada: también el marco (14 nov)', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_WEB_KEY', LLAVE);
    vi.mocked(api.pedir).mockResolvedValueOnce({ busqueda: false });
    render(
      <ElegirPunto
        punto={null}
        cambiar={() => undefined}
        centro={{ lat: 10.5, lng: -66.9 }}
        pais="VE"
        idioma="es"
      />,
    );
    expect(await screen.findByTestId('mapa-en-marco')).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 20));
    expect(scriptsDeGoogle()).toHaveLength(0);
    expect(leaflet.creados).toBe(0);
  });

  it('sin la llave: Leaflet como hoy, sin botón y sin cargar Google', async () => {
    render(
      <ElegirPunto
        punto={null}
        cambiar={() => undefined}
        centro={{ lat: 10.5, lng: -66.9 }}
        pais="VE"
        idioma="es"
      />,
    );
    await waitFor(() => expect(leaflet.creados).toBe(1));
    expect(screen.queryByRole('button', { name: 'Ver en el mapa' })).toBeNull();
    expect(scriptsDeGoogle()).toHaveLength(0);
  });

  it('C-PUNTO-EXACTO: pin fijo; abrir no marca nada y arrastrar marca lo que queda bajo el pin', async () => {
    const cambiar = vi.fn();
    render(
      <ElegirPunto
        punto={null}
        cambiar={cambiar}
        centro={{ lat: 8.6, lng: -71.6 }}
        pais="VE"
        idioma="es"
      />,
    );
    await waitFor(() => expect(leaflet.creados).toBe(1));
    expect(screen.getByTestId('pin-fijo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Estoy aquí' })).toBeInTheDocument();
    leaflet.eventos.moveend?.();
    expect(cambiar).not.toHaveBeenCalled();
    leaflet.eventos.dragstart?.();
    leaflet.eventos.moveend?.();
    expect(cambiar).toHaveBeenCalledWith({ lat: 8.620123, lng: -71.651235 });
  });
});
