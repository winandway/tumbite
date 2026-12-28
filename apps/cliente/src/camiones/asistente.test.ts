// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-CAMIONES-ASISTENTE (Richard, 27 dic 2026: «Sí, así») — Venezuela, visible desde cualquier país. Pedir
 * un camión de punta a punta, con el buscador de barrios de verdad: cuatro preguntas, el resumen y «Enviar
 * a los 3 camiones» con el número que cuenta el servidor.
 */
type P = Record<string, unknown> & { children?: ReactNode };
type Pedir = (metodo: string, ruta: string) => Promise<unknown>;
const { pedir, params, atrasDelTelefono, fotos, soltarPunto } = vi.hoisted(() => ({
  pedir: vi.fn(),
  params: { valor: {} as Record<string, string> },
  atrasDelTelefono: { tocar: null as null | (() => boolean) },
  fotos: { elegir: vi.fn(), subir: vi.fn() },
  soltarPunto: { ya: () => {} },
}));
vi.mock('expo-router', () => ({
  router: { push: vi.fn(), replace: vi.fn(), dismissTo: vi.fn() },
  useLocalSearchParams: () => params.valor,
}));
vi.mock('react-native', () => ({
  View: (p: P) => createElement('div', { 'data-testid': p.testID }, p.children),
  Pressable: (p: P) =>
    createElement('button', { 'data-testid': p.testID, onClick: p.onPress }, p.children),
  Platform: { OS: 'android' },
  BackHandler: {
    addEventListener: (_: string, f: () => boolean) => {
      atrasDelTelefono.tocar = f;
      return { remove: () => (atrasDelTelefono.tocar = null) };
    },
  },
}));
vi.mock('../PuntoExacto', () => ({
  PuntoExacto: () => createElement('div', { 'data-testid': 'mapa' }),
}));
vi.mock('./elegirDocumentos', () => ({
  elegirDocumentos: fotos.elegir,
  subirFotoDeCarga: fotos.subir,
}));
vi.mock('./Armazon', () => ({
  PantallaDeCamiones: (p: P) =>
    createElement(
      'main',
      { 'data-testid': p.testID },
      createElement('button', { 'data-testid': 'atras', onClick: p.alVolver }),
      p.children,
      p.pie as ReactNode,
    ),
  Caja: (p: P) => createElement('div', null, p.children),
  EstadoDeCarga: (p: P) =>
    createElement('button', { 'data-testid': 'reintentar', onClick: p.reintentar }),
  volverDeCamiones: vi.fn(),
}));
vi.mock('@tumbite/movil', () => {
  const api = { pedir };
  const usuario = { id: 'u1' };
  const casilla = (cambio: string) => (p: P) =>
    createElement('input', {
      'data-testid': p.testID,
      'data-foco': String(p.autoFocus === true),
      'data-error': p.error,
      value: (p.value ?? p.valor) as string,
      onChange: (x: { target: { value: string } }) =>
        (p[cambio] as (v: string) => void)(x.target.value),
    });
  return {
    COLOR: {},
    LETRA: {},
    RADIO: {},
    Text: (p: P) => createElement('span', { 'data-testid': p.testID }, p.children),
    Icono: () => null,
    Modal: (p: P) => (p.visible ? createElement('div', null, p.children) : null),
    FotosDeCarga: (p: P) =>
      createElement(
        'div',
        { 'data-testid': 'las-fotos' },
        (p.fotos as string[]).map((id) =>
          createElement('button', {
            key: id,
            'data-testid': `quitar-${id}`,
            onClick: () => (p.quitar as { alTocar: (x: string) => void }).alTocar(id),
          }),
        ),
      ),
    Boton: (p: P) =>
      createElement('button', { 'data-testid': p.testID, onClick: p.alTocar }, p.texto as string),
    Campo: casilla('onChangeText'),
    CampoFecha: casilla('cambiar'),
    CampoHora: casilla('cambiar'),
    Opciones: (p: P) =>
      createElement(
        'div',
        { 'data-testid': p.testID, 'data-valor': p.valor },
        (p.opciones as { valor: string; texto: string }[]).map((o) =>
          createElement(
            'button',
            {
              key: o.valor,
              'data-testid': `${p.testID as string}-${o.valor}`,
              onClick: () => (p.cambiar as (v: string) => void)(p.valor === o.valor ? '' : o.valor),
            },
            o.texto,
          ),
        ),
      ),
    // Como la pieza de verdad: el punto se pide en el mismo toque y llega después.
    CampoDireccion: (p: P) =>
      createElement(
        'div',
        { 'data-testid': `${p.testID as string}-caja` },
        casilla('cambiar')(p),
        ...['g-la-blanca', 'escrito:Rosa Virginia'].map((id) =>
          createElement('button', {
            key: id,
            'data-testid': `tocar-${id}`,
            onClick: () => {
              const cambiar = p.cambiar as (x: string) => void;
              cambiar(id === 'g-la-blanca' ? 'La Blanca' : 'Usar «Rosa Virginia»');
              void (p.pedir as Pedir)(
                'GET',
                `/datos/lugares/punto/${encodeURIComponent(id)}?sesion=1`,
              )
                .then((r) => {
                  const d = r as { punto: object; direccion: string };
                  cambiar(d.direccion);
                  (p.alElegir as (x: object) => void)(d);
                })
                .catch(() => undefined);
            },
          }),
        ),
      ),
    alSalirTelefono: () => () => undefined,
    almacenTelefono: { leer: async () => null, guardar: async () => {}, borrar: async () => {} },
    useSesion: () => ({ api, idioma: 'es', usuario }),
  };
});
import { VACIO, conReferencia, hoyYManana, partesDelLugar, pasoQueFalta } from './asistente';
import { quienRecibeAlGuardar } from './logica';
import { PantallaPublicar } from './PantallaPublicar';
import { volverDeCamiones } from './Armazon';

let alcance: object | Error = { camiones: 3, deCualquiera: 3 };
const mandadas = (metodo: string) => pedir.mock.calls.filter(([m]) => m === metodo);
beforeEach(() => {
  params.valor = { zona: 'z1' };
  alcance = { camiones: 3, deCualquiera: 3 };
  pedir.mockImplementation(async (metodo: string, ruta: string) => {
    if (metodo !== 'GET') return { id: 'g2', ciudadCorregida: null };
    if (ruta === '/datos/camiones/ciudades')
      return {
        ciudades: [
          {
            id: 'z1',
            nombre: 'El Vigía',
            pais: 'VE',
            lat: 8.6,
            lng: -71.6,
            zonaHoraria: 'America/Caracas',
          },
        ],
      };
    if (ruta === '/datos/camiones/cargas/mias') return { cargas: [] };
    if (ruta.startsWith('/datos/camiones/alcance')) {
      if (alcance instanceof Error) throw alcance;
      return alcance;
    }
    if (ruta.includes('barrios')) return { barrios: [] };
    if (ruta.startsWith('/datos/lugares/punto/g-la-blanca'))
      return new Promise(
        (r) =>
          (soltarPunto.ya = () =>
            r({ punto: { lat: 8.61, lng: -71.65 }, direccion: 'La Blanca, El Vigía' })),
      );
    return { sugerencias: [] };
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const tocar = (id: string) => fireEvent.click(screen.getByTestId(id));
const escribir = (id: string, value: string) =>
  fireEvent.change(screen.getByTestId(id), { target: { value } });
const valor = (id: string) => (screen.getByTestId(id) as HTMLInputElement).value;
const enviar = () => screen.findByTestId('camiones-enviar-carga');

/** El camino entero: escribe qué lleva, toca dos lugares, escoge mañana y cualquier hora. */
async function alResumen() {
  render(createElement(PantallaPublicar));
  await screen.findByTestId('camiones-que-llevas');
  escribir('camiones-que-llevas', 'Una sala');
  tocar('camiones-siguiente');
  for (const punta of ['recoger', 'entregar']) {
    screen.getByTestId(`camiones-${punta}`);
    tocar('tocar-g-la-blanca');
    await act(async () => soltarPunto.ya());
  }
  tocar('camiones-que-dia-manana');
  tocar('camiones-cualquier-hora-si');
  tocar('camiones-siguiente');
  await enviar();
}

describe('C-CAMIONES-ASISTENTE: cuatro preguntas y el resumen', () => {
  it('de punta a punta: manda lo que contestó, y el botón dice a cuántos les llega', async () => {
    await alResumen();
    await waitFor(async () => expect((await enviar()).textContent).toBe('Enviar a los 3 camiones'));
    tocar('camiones-enviar-carga');
    await waitFor(() => expect(mandadas('POST')).toHaveLength(1));
    expect(mandadas('POST')[0]?.[2]).toMatchObject({
      zonaId: 'z1',
      queLleva: 'Una sala',
      recoger: 'La Blanca, El Vigía',
      recogerLat: 8.61,
      entregarLat: 8.61,
      dia: hoyYManana('America/Caracas')?.manana,
      hora: '',
      ayudantes: null,
      tipoCamion: null,
      fotos: [],
    });
  });

  it('tocar un lugar pasa a la siguiente en ese mismo toque, y su casilla sale con el foco', async () => {
    render(createElement(PantallaPublicar));
    expect((await screen.findByTestId('camiones-que-llevas')).dataset.foco).toBe('true');
    escribir('camiones-que-llevas', 'Una sala');
    tocar('camiones-siguiente');
    tocar('tocar-g-la-blanca');
    // El punto todavía no llegó, y la entrega ya está en pantalla.
    expect(screen.getByTestId('camiones-entregar').dataset.foco).toBe('true');
  });

  it('un nombre que no está en ningún mapa abre el pin con ESE nombre, sin saltar de pregunta', async () => {
    render(createElement(PantallaPublicar));
    await screen.findByTestId('camiones-que-llevas');
    escribir('camiones-que-llevas', 'Una sala');
    tocar('camiones-siguiente');
    await act(async () => tocar('tocar-escrito:Rosa Virginia'));
    expect(screen.getByTestId('mapa')).toBeTruthy();
    expect(valor('camiones-recoger')).toBe('Rosa Virginia');
  });

  it('volver a tocar «Cualquier hora» no la quita', async () => {
    await alResumen();
    tocar('camiones-fila-cuando');
    tocar('camiones-cualquier-hora-si');
    tocar('camiones-siguiente');
    expect(screen.getByTestId('camiones-fila-cuando').textContent).toContain('Cualquier hora');
  });

  it('borrar el día que venía puesto no se lleva la casilla', async () => {
    await alResumen();
    tocar('camiones-fila-cuando');
    tocar('camiones-que-dia-otro');
    escribir('camiones-dia', '2099-12-30');
    tocar('camiones-siguiente');
    tocar('camiones-fila-cuando');
    // Tocar el que ya está escogido no lo quita.
    tocar('camiones-que-dia-otro');
    escribir('camiones-dia', '');
    escribir('camiones-dia', '2099-12-31');
    tocar('camiones-siguiente');
    await enviar();
    expect(screen.getByTestId('camiones-fila-cuando').textContent).toContain('31 de diciembre');
  });

  it('el punto que llega tarde no borra lo que ya escribió al volver', async () => {
    render(createElement(PantallaPublicar));
    await screen.findByTestId('camiones-que-llevas');
    escribir('camiones-que-llevas', 'Una sala');
    tocar('camiones-siguiente');
    tocar('tocar-g-la-blanca');
    tocar('atras');
    escribir('camiones-recoger', 'Caño Seco');
    await act(async () => soltarPunto.ya());
    expect(valor('camiones-recoger')).toBe('Caño Seco');
  });

  it('sin contestar no avanza y dice qué falta; un lugar sin mapa no traba a nadie', async () => {
    render(createElement(PantallaPublicar));
    await screen.findByTestId('camiones-que-llevas');
    tocar('camiones-siguiente');
    expect(screen.getByTestId('camiones-que-llevas').dataset.error).toBeTruthy();
    escribir('camiones-que-llevas', 'Una sala');
    tocar('camiones-siguiente');
    // Sin escribir nada no hay botón; con el nombre escrito se puede seguir sin mapa.
    expect(screen.queryByTestId('camiones-sin-marcar')).toBeNull();
    escribir('camiones-recoger', 'Rosa Virginia');
    tocar('camiones-sin-marcar');
    expect(screen.getByTestId('camiones-entregar')).toBeTruthy();
  });

  it('el botón «atrás» del teléfono vuelve a la pregunta anterior', async () => {
    render(createElement(PantallaPublicar));
    await screen.findByTestId('camiones-que-llevas');
    escribir('camiones-que-llevas', 'Una sala');
    tocar('camiones-siguiente');
    act(() => void atrasDelTelefono.tocar?.());
    expect(valor('camiones-que-llevas')).toBe('Una sala');
    // En la primera, el teléfono sale como siempre.
    expect(atrasDelTelefono.tocar).toBeNull();
    tocar('atras');
    expect(volverDeCamiones).toHaveBeenCalledTimes(1);
  });

  it('el número del botón: uno, ninguno de ese tipo, y sin respuesta nunca frena', async () => {
    alcance = { camiones: 1, deCualquiera: 1 };
    await alResumen();
    await waitFor(async () => expect((await enviar()).textContent).toBe('Enviar a 1 camión'));
    alcance = { camiones: 0, deCualquiera: 3 };
    tocar('camiones-extra-tipo');
    tocar('camiones-tipo-camion-cava');
    tocar('camiones-extra-listo');
    await waitFor(() =>
      expect(screen.getByTestId('camiones-a-quien').textContent).toContain(
        'Con «Cualquier camión» les llega a 3.',
      ),
    );
    expect(pedir.mock.calls.some(([, r]) => String(r).includes('tipo=cava'))).toBe(true);
    expect((await enviar()).textContent).toBe('Enviar mi pedido');
    cleanup();
    alcance = new Error('sin red');
    await alResumen();
    expect((await enviar()).textContent).toBe('Enviar mi pedido');
    tocar('camiones-enviar-carga');
    await waitFor(() => expect(mandadas('POST')).toHaveLength(1));
  });

  it('lo opcional se agrega y viaja: ayudantes, piso con ascensor y punto de referencia', async () => {
    await alResumen();
    tocar('camiones-extra-ayudantes');
    tocar('camiones-ayudantes-2');
    tocar('camiones-extra-listo');
    tocar('camiones-extra-pisos');
    expect(screen.queryByTestId('camiones-ascensor-recoger')).toBeNull();
    tocar('camiones-piso-recoger-2');
    tocar('camiones-ascensor-recoger-no');
    tocar('camiones-extra-listo');
    tocar('camiones-extra-referencia');
    escribir('camiones-referencia-entregar', 'Al lado de la farmacia');
    tocar('camiones-extra-listo');
    tocar('camiones-enviar-carga');
    await waitFor(() => expect(mandadas('POST')).toHaveLength(1));
    expect(mandadas('POST')[0]?.[2]).toMatchObject({
      ayudantes: 2,
      quienCarga: 'conductor',
      pisoRecoger: 2,
      ascensorRecoger: false,
      ascensorEntregar: null,
      entregar: 'La Blanca, El Vigía · Ref.: Al lado de la farmacia',
      entregarLat: 8.61,
    });
  });

  it('las fotos suben al elegirlas, se quitan, y una que falla se dice sin perder las demás', async () => {
    await alResumen();
    tocar('camiones-extra-fotos');
    fotos.elegir.mockResolvedValue([{ subida: 'a' }, { subida: 'b' }]);
    fotos.subir.mockResolvedValueOnce('f1').mockRejectedValueOnce(new Error('sin red'));
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await act(async () => tocar('camiones-foto-fotos'));
    expect(await screen.findByTestId('camiones-foto-fallo')).toBeTruthy();
    expect(screen.getByTestId('quitar-f1')).toBeTruthy();
    fotos.elegir.mockResolvedValue([{ subida: 'c' }]);
    fotos.subir.mockResolvedValueOnce('f2');
    await act(async () => tocar('camiones-foto-camara'));
    await act(async () => tocar('quitar-f1'));
    expect(mandadas('DELETE').map(([, r]) => r)).toEqual(['/datos/camiones/fotos-de-carga/f1']);
    tocar('camiones-extra-listo');
    expect(screen.getByTestId('camiones-extra-fotos').textContent).toContain('1 foto');
    tocar('camiones-enviar-carga');
    await waitFor(() => expect(mandadas('POST')).toHaveLength(1));
    expect(mandadas('POST')[0]?.[2]).toMatchObject({ fotos: ['f2'] });
    aviso.mockRestore();
  });

  it('una foto que aún sube se espera antes de enviar, y si no subió se dice también en el resumen', async () => {
    await alResumen();
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const sube = async () => {
      let fin = {} as { ya: (id: string) => void; mal: (e: Error) => void };
      fotos.elegir.mockResolvedValue([{ subida: 'a' }]);
      fotos.subir.mockReturnValueOnce(new Promise((ya, mal) => (fin = { ya, mal })));
      tocar('camiones-extra-fotos');
      await act(async () => tocar('camiones-foto-fotos'));
      tocar('camiones-extra-listo');
      expect(screen.getByTestId('camiones-foto-subiendo')).toBeTruthy();
      tocar('camiones-enviar-carga');
      expect(mandadas('POST')).toHaveLength(0);
      return fin;
    };
    const mala = await sube();
    await act(async () => mala.mal(new Error('sin red')));
    expect(screen.getByTestId('camiones-foto-fallo')).toBeTruthy();
    const buena = await sube();
    await act(async () => buena.ya('f9'));
    expect(screen.queryByTestId('camiones-foto-subiendo')).toBeNull();
    tocar('camiones-enviar-carga');
    await waitFor(() => expect(mandadas('POST')).toHaveLength(1));
    expect(mandadas('POST')[0]?.[2]).toMatchObject({ fotos: ['f9'] });
    aviso.mockRestore();
  });

  it('si no llegan los datos de la carga que quiere cambiar, lo dice y se reintenta', async () => {
    params.valor = { cambiar: 'g1' };
    pedir.mockRejectedValue(new Error('sin red'));
    render(createElement(PantallaPublicar));
    await act(async () => {});
    const antes = pedir.mock.calls.filter(([, r]) => r === '/datos/camiones/cargas/g1').length;
    tocar('reintentar');
    await waitFor(() =>
      expect(pedir.mock.calls.filter(([, r]) => r === '/datos/camiones/cargas/g1')).toHaveLength(
        antes + 1,
      ),
    );
  });
});

describe('C-CAMIONES-ASISTENTE: las cuentas', () => {
  it('un borrador de antes con dos personas las conserva; sin decir nada, es la misma', () => {
    const ana = { recibeRecogerNombre: 'Ana', recibeRecogerTelefono: '0414' };
    const luis = { recibeEntregarNombre: 'Luis', recibeEntregarTelefono: '0424' };
    const manda = (mas: object) =>
      quienRecibeAlGuardar({ ...VACIO, ...mas }).recibeEntregar?.nombre;
    expect(manda({ ...ana, ...luis })).toBe('Luis');
    expect(manda(ana)).toBe('Ana');
    expect(manda({ ...ana, ...luis, recibeMisma: 'si' })).toBe('Ana');
    expect(manda({ ...ana, recibeMisma: 'no' })).toBeUndefined();
  });

  it('entra por la primera pregunta sin contestar', () => {
    const lleno = {
      ...VACIO,
      queLleva: 'Una sala',
      recoger: 'La Blanca',
      entregar: 'Caño Seco',
      dia: '2099-12-28',
    };
    expect(pasoQueFalta(VACIO, 'America/Caracas')).toBe('que');
    expect(pasoQueFalta({ ...lleno, recoger: '' }, 'America/Caracas')).toBe('recoger');
    expect(pasoQueFalta(lleno, 'America/Caracas')).toBe('cuando');
    expect(pasoQueFalta({ ...lleno, cualquierHora: 'si' }, 'America/Caracas')).toBe('resumen');
    expect(pasoQueFalta({ ...lleno, hora: '08:00', dia: '2020-01-01' }, 'America/Caracas')).toBe(
      'cuando',
    );
  });

  it('hoy y mañana son los de la ciudad de recogida, también al cambiar de año', () => {
    const noche = new Date('2027-01-01T02:00:00Z');
    expect(hoyYManana('America/Caracas', noche)).toEqual({
      hoy: '2026-12-31',
      manana: '2027-01-01',
    });
    expect(hoyYManana(undefined, noche)).toBeNull();
  });

  it('la referencia va y viene sin tocar el nombre del lugar', () => {
    const con = conReferencia('Rosa Virginia', 'portón azul');
    expect(partesDelLugar(con)).toEqual({ direccion: 'Rosa Virginia', referencia: 'portón azul' });
    expect(conReferencia(con, '')).toBe('Rosa Virginia');
  });
});
