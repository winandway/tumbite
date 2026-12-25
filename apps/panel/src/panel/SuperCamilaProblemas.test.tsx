import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperCamila } from './SuperCamila';

/**
 * C-CAMILA-PROBLEMAS (24 dic 2026) — todos los países. «Problemas repetidos» del buzón de Camila:
 * cada problema en su tarjeta, con su país, su tipo de usuario y sus botones dentro (que dicen de
 * qué problema son); lo de dinero se ve pero no se puede aprobar; lo muy repetido sin solución va
 * marcado; y el interruptor que apaga todo.
 */
type Llamada = { metodo: string; url: string; cuerpo: unknown };
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });

const base = {
  frases: 'no suena la oferta,no escucho la oferta',
  veces: 7,
  confirmados: 3,
  presuntos: 2,
  primeraVez: '2026-11-02',
  ultimaVez: '2026-12-20',
  semana: 4,
  semanaAnterior: 1,
  tendencia: 'sube',
  sensible: false,
  rojo: false,
  fuente: 'whatsapp · 2026-12-18',
  usos: 0,
  fallos: 0,
  apagadaPorFallos: false,
};
const PROBLEMAS = [
  {
    ...base,
    id: 'p-rojo',
    tema: 'recarga-no-aparece',
    pais: 'VE',
    papel: 'conductor',
    tituloEs: 'La recarga no aparece',
    tituloEn: 'The top up is missing',
    cuentas: 9,
    sensible: true,
    rojo: true,
    estado: 'sin',
    respuestaEs: '',
    respuestaEn: '',
    fuente: '',
  },
  {
    ...base,
    id: 'p-sonido',
    tema: 'no-suena-la-oferta',
    pais: 'VE',
    papel: 'conductor',
    tituloEs: 'La oferta de viaje no suena',
    tituloEn: 'The ride offer does not ring',
    cuentas: 5,
    estado: 'propuesta',
    respuestaEs: 'Abre Ajustes en tu celular, entra a Notificaciones y activa el sonido.',
    respuestaEn: 'Open Settings on your phone, go to Notifications and turn the sound on.',
  },
  {
    ...base,
    id: 'p-mapa',
    tema: 'mapa-en-blanco',
    pais: 'US',
    papel: 'cliente',
    tituloEs: 'El mapa se queda en blanco',
    tituloEn: 'The map stays blank',
    cuentas: 3,
    estado: 'aprobada',
    respuestaEs: 'Cierra la app por completo y vuelve a abrirla con la ubicación encendida.',
    respuestaEn: 'Close the app completely and open it again with location turned on.',
    usos: 6,
    fallos: 1,
  },
];

function servidor(encendido = true) {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const ruta = String(url);
    llamadas.push({ metodo, url: ruta, cuerpo: init?.body ? JSON.parse(String(init.body)) : null });
    if (ruta.endsWith('/problemas/analizar')) return json({ mirados: 12, problemas: 4 });
    if (ruta.includes('/camila/problemas') && metodo !== 'GET') return json({ ok: true });
    if (ruta.endsWith('/camila/problemas'))
      return json({
        problemas: PROBLEMAS,
        resumen: {
          encendido,
          analizados: 240,
          conProblema: 90,
          ultima: '2026-12-24T15:00:00.000Z',
          esperando: '',
          repetidos: 3,
          enRojo: 1,
          porAprobar: 1,
          activas: 1,
        },
      });
    return json({});
  });
  return llamadas;
}

beforeEach(() => {
  window.history.replaceState(null, '', '/panel/camila?view=problemas');
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('C-CAMILA-PROBLEMAS: la bandeja de problemas repetidos', () => {
  it('cada problema va en su tarjeta, con su país, su tipo de usuario y cuántas cuentas lo tuvieron', async () => {
    servidor();
    render(<SuperCamila idioma="es" />);
    const sonido = await screen.findByTestId('camila-problema-p-sonido');
    expect(
      within(sonido).getByRole('heading', { name: /La oferta de viaje no suena/ }),
    ).toBeTruthy();
    expect(within(sonido).getByText('Venezuela · Conductores')).toBeTruthy();
    expect(within(sonido).getByText('5 cuentas')).toBeTruthy();
    expect(within(sonido).getByText(/Sigue creciendo/)).toBeTruthy();
    expect(within(sonido).getByText('Solución por aprobar')).toBeTruthy();
    expect(within(sonido).getByText(/Aprendida de: WhatsApp · 18 dic 2026/)).toBeTruthy();
    const mapa = screen.getByTestId('camila-problema-p-mapa');
    expect(within(mapa).getByText('Estados Unidos · Clientes')).toBeTruthy();
    expect(within(mapa).getByText(/Camila la usó 6 veces · 1 dijeron/)).toBeTruthy();
    expect(
      screen.getByText(/240 conversaciones revisadas · 3 problemas que se repiten/),
    ).toBeTruthy();
  });

  it('lo de dinero se ve, marcado como fallo del producto, pero no trae botones ni casillas', async () => {
    servidor();
    render(<SuperCamila idioma="es" />);
    const rojo = await screen.findByTestId('camila-problema-p-rojo');
    expect(within(rojo).getByTestId('camila-problema-rojo-p-rojo').dataset.tono).toBe('problema');
    expect(within(rojo).getByText(/siempre lo atiende una persona del equipo/)).toBeTruthy();
    expect(within(rojo).queryByRole('button')).toBeNull();
    expect(within(rojo).queryByRole('textbox')).toBeNull();
  });

  it('aprobar manda los textos corregidos y el botón dice de qué problema es', async () => {
    const llamadas = servidor();
    render(<SuperCamila idioma="es" />);
    const sonido = await screen.findByTestId('camila-problema-p-sonido');
    const casilla = within(sonido).getByLabelText(/Lo que contesta Camila, en español/);
    await userEvent.clear(casilla);
    await userEvent.type(casilla, 'Activa el sonido de Divoox Driver en los ajustes del celular.');
    await userEvent.click(
      within(sonido).getByRole('button', {
        name: 'Aprobar la solución de «La oferta de viaje no suena»',
      }),
    );
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain('Camila ya la usa'),
    );
    const envio = llamadas.find((l) => l.url.endsWith('/problemas/p-sonido/aprobar'));
    expect(envio?.cuerpo).toMatchObject({
      tituloEs: 'La oferta de viaje no suena',
      tituloEn: 'The ride offer does not ring',
      respuestaEs: 'Activa el sonido de Divoox Driver en los ajustes del celular.',
      frases: 'no suena la oferta, no escucho la oferta',
    });
  });

  it('una solución aprobada se puede apagar, y el interruptor apaga todo el aprendizaje', async () => {
    const llamadas = servidor();
    render(<SuperCamila idioma="es" />);
    const mapa = await screen.findByTestId('camila-problema-p-mapa');
    await userEvent.click(
      within(mapa).getByRole('button', {
        name: 'Apagar la solución de «El mapa se queda en blanco»',
      }),
    );
    await waitFor(() =>
      expect(llamadas.some((l) => l.url.endsWith('/problemas/p-mapa/apagar'))).toBe(true),
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Apagar el aprendizaje de soluciones' }),
    );
    await waitFor(() =>
      expect(llamadas.find((l) => l.url.endsWith('/problemas/interruptor'))?.cuerpo).toEqual({
        encendido: false,
      }),
    );
  });

  it('en inglés todo sale en inglés, y apagado no ofrece revisar más conversaciones', async () => {
    servidor(false);
    render(<SuperCamila idioma="en" />);
    const sonido = await screen.findByTestId('camila-problema-p-sonido');
    expect(
      within(sonido).getByRole('heading', { name: /The ride offer does not ring/ }),
    ).toBeTruthy();
    expect(within(sonido).getByText('Venezuela · Drivers')).toBeTruthy();
    expect(
      within(sonido).getByRole('button', {
        name: 'Approve the solution for “The ride offer does not ring”',
      }),
    ).toBeTruthy();
    expect(screen.getByText(/Solution learning: off/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Review more conversations now' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Turn solution learning on' })).toBeTruthy();
  });
});
