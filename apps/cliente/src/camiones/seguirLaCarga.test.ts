// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement, type ReactNode, useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CargaPublicada } from '@tumbite/compartido';

/**
 * C-CAMIONES-SEGUIR-LA-CARGA (27 dic 2026, dictado por Richard en su mudanza) — Venezuela, visible desde
 * cualquier país. Avisar a los demás camiones se advierte antes; quien ya tiene una carga abierta va a
 * ella; los datos de la última salen puestos; el día se cambia en su fila; y lo escrito no se pierde.
 */
type P = Record<string, unknown> & { children?: ReactNode };
const { pedir, ir, params, guardado } = vi.hoisted(() => ({
  pedir: vi.fn(),
  ir: { push: vi.fn(), replace: vi.fn(), dismissTo: vi.fn() },
  params: { valor: {} as Record<string, string> },
  guardado: new Map<string, string>(),
}));
vi.mock('expo-router', () => ({
  router: ir,
  useLocalSearchParams: () => params.valor,
  useFocusEffect: (alEntrar: () => () => void) => useEffect(() => alEntrar(), [alEntrar]),
}));
vi.mock('react-native', () => {
  const caja = (p: P) => createElement('div', { 'data-testid': p.testID }, p.children);
  return {
    View: caja,
    Image: () => null,
    BackHandler: { addEventListener: () => ({ remove: () => undefined }) },
    ScrollView: caja,
    KeyboardAvoidingView: caja,
    Platform: { OS: 'web' },
    Pressable: (p: P) =>
      createElement('button', { 'data-testid': p.testID, onClick: p.onPress }, p.children),
  };
});
vi.mock('react-native-safe-area-context', () => ({
  SafeAreaView: (p: P) => createElement('div', null, p.children),
}));
// El pin de siempre: al confirmarlo entrega su punto, la calle que adivinó y la referencia.
vi.mock('../PuntoExacto', () => ({
  PuntoExacto: (p: P) =>
    createElement('button', {
      'data-testid': 'poner-pin',
      'data-direccion': (p.inicial as { direccion: string }).direccion,
      onClick: () =>
        (p.confirmar as (x: object) => void)({
          punto: { lat: 8.61, lng: -71.66 },
          direccion: 'Calle 5',
          referencia: 'portón azul',
          apto: '',
        }),
    }),
}));
vi.mock('expo-clipboard', () => ({ setStringAsync: () => Promise.resolve(true) }));
vi.mock('@tumbite/movil', () => {
  const api = { pedir };
  const usuario = { id: 'u1' };
  const casilla = (cambio: string) => (p: P) =>
    createElement('input', {
      'data-testid': p.testID,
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
    FotosDeCarga: () => null,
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
    MoverElDia: () => null,
    BarraQueLate: () => null,
    BarraEscribir: () => null,
    Boton: (p: P) =>
      createElement('button', { 'data-testid': p.testID, onClick: p.alTocar }, p.texto as string),
    Campo: casilla('onChangeText'),
    CampoDireccion: (p: P) =>
      createElement(
        'div',
        null,
        casilla('cambiar')(p),
        createElement('button', {
          'data-testid': (p.enMapa as { testID: string }).testID,
          onClick: (p.enMapa as { abrir: () => void }).abrir,
        }),
      ),
    CampoFecha: casilla('cambiar'),
    CampoHora: casilla('cambiar'),
    Modal: (p: P) => (p.visible ? createElement('div', null, p.children) : null),
    alSalirTelefono: () => () => undefined,
    almacenTelefono: {
      leer: async (k: string) => guardado.get(k) ?? null,
      guardar: async (k: string, v: string) => void guardado.set(k, v),
      borrar: async (k: string) => void guardado.delete(k),
    },
    useFotoPrivada: () => null,
    useSesion: () => ({ api, idioma: 'es', usuario }),
    useSondeo: (leer: () => unknown, _cadaMs: number, activo = true) =>
      useEffect(() => {
        if (activo) void leer();
      }, [leer, activo]),
  };
});
vi.mock('@tumbite/movil/src/LlamadaPorApp', () => ({ LlamadaPorApp: () => null }));
vi.mock('./elegirDocumentos', () => ({
  elegirDocumentos: vi.fn(),
  subirDocumento: vi.fn(),
  subirFotoDeCarga: vi.fn(),
}));
vi.mock('../inicio/HojaAbajo', () => ({
  HojaAbajo: (p: P) =>
    p.visible
      ? createElement('section', { 'data-testid': p.testID }, p.titulo as string, p.children)
      : null,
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
  Caja: (p: P) => createElement('div', { 'data-testid': p.testID }, p.children),
  EstadoDeCarga: () => createElement('i', { 'data-testid': 'cargando' }),
  volverDeCamiones: vi.fn(),
}));
import { PantallaCarga } from './PantallaCarga';
import { PantallaPublicar } from './PantallaPublicar';

const CARGA: CargaPublicada = {
  id: 'g1',
  queLleva: 'Una sala',
  recoger: 'Centro, El Vigía',
  entregar: 'Centro, Valencia',
  dia: '2099-12-28',
  estado: 'abierta',
  ciudad: 'El Vigía',
  zonaId: 'z1',
  camionId: 'v1',
  avisados: 1,
  creadaEn: '2026-12-26 10:00:00',
  zonaHoraria: 'America/Caracas',
};
const DETALLE = {
  carga: CARGA,
  respuestas: [],
  avisado: {
    conductorId: 'c1',
    camion: { id: 'v1', nombre: 'Camión cava', conductor: 'José', ciudad: 'El Vigía' },
  },
  acuerdo: null,
  acuerdoPorAceptar: null,
  puntoRecoger: { lat: 8.6, lng: -71.6 },
  puntoEntregar: null,
  zonaEntregaId: null,
};
let mias: object[] = [];
let detalle: object = DETALLE;
let otros = 2;
const mandadas = (metodo: string) => pedir.mock.calls.filter(([m]) => m === metodo);
beforeEach(() => {
  guardado.clear();
  mias = [];
  detalle = DETALLE;
  otros = 2;
  params.valor = { id: 'g1' };
  pedir.mockImplementation(async (metodo: string, ruta: string) => {
    if (metodo !== 'GET') return { id: 'g2', ciudadCorregida: null };
    if (ruta === '/datos/camiones/ciudades') return { ciudades: [] };
    if (ruta === '/datos/camiones/cargas/mias') return { cargas: mias };
    if (ruta.endsWith('/otros')) return { otros };
    if (ruta.startsWith('/datos/camiones?')) return { camiones: [] };
    return detalle;
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const valor = (id: string) => (screen.getByTestId(id) as HTMLInputElement).value;
const tocar = (id: string) => fireEvent.click(screen.getByTestId(id));
const escribir = (id: string, value: string) =>
  fireEvent.change(screen.getByTestId(id), { target: { value } });
const fila = (id: string) => screen.getByTestId(`camiones-fila-${id}`).textContent;
const enElResumen = () => screen.findByTestId('camiones-enviar-carga');
/** De la primera pregunta al resumen, con lo que ya está puesto. */
const hastaElDia = async () => {
  await screen.findByTestId('camiones-que-llevas');
  tocar('camiones-siguiente');
  for (const punta of ['recoger', 'entregar']) {
    screen.getByTestId(`camiones-${punta}`);
    tocar(
      screen.queryByTestId('camiones-siguiente') ? 'camiones-siguiente' : 'camiones-sin-marcar',
    );
  }
  screen.getByTestId('camiones-que-dia');
};

describe('abrirla a todos los camiones se advierte antes', () => {
  const abrir = async () => {
    render(createElement(PantallaCarga));
    fireEvent.click(await screen.findByTestId('camiones-abrir-a-todos'));
    return screen.findByTestId('camiones-abrir-hoja');
  };

  it('un toque no avisa a nadie: dice a cuántos les llega y a quién deja solo', async () => {
    const hoja = await abrir();
    expect(mandadas('POST')).toEqual([]);
    expect(hoja.textContent).toContain('Les llega a 2 camiones más, además de José');
    expect(screen.getByTestId('camiones-abrir-si').textContent).toBe('Avisarles');
    expect(screen.getByTestId('camiones-abrir-no').textContent).toBe('Dejarla solo con José');
  });

  it('«Dejarla solo con José» cierra la hoja y no manda nada', async () => {
    await abrir();
    fireEvent.click(screen.getByTestId('camiones-abrir-no'));
    await waitFor(() => expect(screen.queryByTestId('camiones-abrir-hoja')).toBeNull());
    expect(mandadas('POST')).toEqual([]);
  });

  it('«Avisarles» la abre, una sola vez', async () => {
    await abrir();
    fireEvent.click(screen.getByTestId('camiones-abrir-si'));
    fireEvent.click(screen.getByTestId('camiones-abrir-si'));
    await waitFor(() => expect(screen.queryByTestId('camiones-abrir-hoja')).toBeNull());
    expect(mandadas('POST').map(([, ruta]) => ruta)).toEqual(['/datos/camiones/cargas/g1/abrir']);
  });

  it('sin más camiones lo dice, y con uno habla de uno', async () => {
    otros = 0;
    expect((await abrir()).textContent).toContain('Ahora no hay más camiones para esta carga');
    cleanup();
    otros = 1;
    expect((await abrir()).textContent).toContain('Le llega a 1 camión más, además de José');
  });
});

describe('«Pedir este camión» con una carga ya hecha', () => {
  it('con una abierta la enseña, con lo que puede hacer, y no abre un formulario en blanco', async () => {
    params.valor = { zona: 'z1', camion: 'v9' };
    mias = [
      { ...CARGA, id: 'g0', estado: 'cerrada' },
      { ...CARGA, avisados: 3, respuestas: 1 },
    ];
    render(createElement(PantallaPublicar));
    const pantalla = await screen.findByTestId('camiones-ya-tienes');
    expect(pantalla.textContent).toContain('Ya tienes un pedido hecho');
    expect(pantalla.textContent).toContain('3 camiones avisados · 1 te contestó');
    expect(screen.queryByTestId('camiones-que-llevas')).toBeNull();
    tocar('camiones-seguir-pedido');
    expect(ir.replace).toHaveBeenCalledWith('/haul/g1');
    tocar('camiones-cambiar-carga');
    expect(ir.push).toHaveBeenCalledWith({ pathname: '/haul/new', params: { cambiar: 'g1' } });
  });

  it('con dos abiertas enseña la de ese camión', async () => {
    params.valor = { zona: 'z1', camion: 'v1' };
    mias = [{ ...CARGA, id: 'g7', camionId: null }, CARGA];
    render(createElement(PantallaPublicar));
    await screen.findByTestId('camiones-ya-tienes');
    tocar('camiones-seguir-pedido');
    expect(ir.replace).toHaveBeenCalledWith('/haul/g1');
  });

  it('pedir otro camión lleva los datos y el camión que tocó', async () => {
    params.valor = { zona: 'z1', camion: 'v9' };
    mias = [CARGA];
    render(createElement(PantallaPublicar));
    await screen.findByTestId('camiones-ya-tienes');
    tocar('camiones-otra-carga');
    expect(ir.push).toHaveBeenCalledWith({
      pathname: '/haul/new',
      params: { zona: 'z1', carga: 'g1', camion: 'v9' },
    });
  });

  it('cancelar pregunta primero; después sigue el pedido nuevo con los mismos datos', async () => {
    params.valor = { zona: 'z1' };
    mias = [CARGA];
    render(createElement(PantallaPublicar));
    await screen.findByTestId('camiones-ya-tienes');
    tocar('camiones-cerrar-carga');
    expect(mandadas('POST')).toEqual([]);
    tocar('camiones-cerrar-si');
    await waitFor(() => expect(valor('camiones-que-llevas')).toBe('Una sala'));
    expect(mandadas('POST').map(([, ruta]) => ruta)).toEqual(['/datos/camiones/cargas/g1/cerrar']);
  });

  it('si no se pudo cancelar lo dice y el pedido sigue ahí', async () => {
    params.valor = { zona: 'z1' };
    mias = [CARGA];
    render(createElement(PantallaPublicar));
    await screen.findByTestId('camiones-ya-tienes');
    pedir.mockRejectedValue(new Error('sin red'));
    tocar('camiones-cerrar-carga');
    tocar('camiones-cerrar-si');
    await waitFor(() =>
      expect(screen.getByTestId('camiones-ya-tienes').textContent).toContain('No pudimos'),
    );
  });

  it('desde su carga, otra carga aparte: los mismos datos y solo falta el día', async () => {
    render(createElement(PantallaCarga));
    const enlace = await screen.findByTestId('camiones-otra-carga');
    expect(enlace.textContent).toBe('Publicar otra carga');
    fireEvent.click(enlace);
    const { params: van } = ir.push.mock.calls[0]?.[0] as { params: Record<string, string> };
    expect(van).toEqual({ zona: 'z1', carga: 'g1', otroDia: '1' });
    cleanup();
    params.valor = van;
    render(createElement(PantallaPublicar));
    expect((await screen.findByTestId('camiones-que-dia')).getAttribute('data-valor')).toBe('');
  });

  it('sin ninguna abierta, los datos de la última salen puestos y se publica con otro día', async () => {
    params.valor = { zona: 'z1', camion: 'v1' };
    detalle = { ...DETALLE, carga: { ...CARGA, estado: 'cerrada', dia: '2020-01-01' } };
    mias = [{ ...CARGA, estado: 'cerrada' }];
    render(createElement(PantallaPublicar));
    await waitFor(() => expect(valor('camiones-que-llevas')).toBe('Una sala'));
    await hastaElDia();
    tocar('camiones-que-dia-otro');
    escribir('camiones-dia', '2099-12-30');
    tocar('camiones-siguiente');
    expect((await enElResumen()).textContent).toBe('Avisarle que lo necesito');
    tocar('camiones-enviar-carga');
    await waitFor(() => expect(mandadas('POST')).toHaveLength(1));
    expect(mandadas('POST')[0]?.[2]).toMatchObject({
      queLleva: 'Una sala',
      dia: '2099-12-30',
      camionId: 'v1',
      recogerLat: 8.6,
    });
  });

  it.each([
    ['sin camión', { zona: 'z2' }],
    ['con un camión de allá', { zona: 'z2', camion: 'v9' }],
  ])('si escogió otra ciudad %s, no le pone la recogida de antes', async (_caso, van) => {
    params.valor = van as Record<string, string>;
    mias = [{ ...CARGA, estado: 'cerrada' }];
    render(createElement(PantallaPublicar));
    await waitFor(() => expect(valor('camiones-que-llevas')).toBe('Una sala'));
    tocar('camiones-siguiente');
    expect(valor('camiones-recoger')).toBe('');
    escribir('camiones-recoger', 'Naguanagua');
    tocar('camiones-sin-marcar');
    tocar('camiones-sin-marcar');
    tocar('camiones-siguiente');
    await enElResumen();
    tocar('camiones-enviar-carga');
    await waitFor(() => expect(mandadas('POST')).toHaveLength(1));
    expect(mandadas('POST')[0]?.[2]).toMatchObject({ zonaId: 'z2', recoger: 'Naguanagua' });
    expect(mandadas('POST')[0]?.[2]).not.toHaveProperty('recogerLat');
  });

  it('con una abierta en otra ciudad, la ciudad y el camión que escogió llegan hasta la carga nueva', async () => {
    params.valor = { zona: 'z2', camion: 'v9' };
    mias = [CARGA];
    render(createElement(PantallaPublicar));
    await screen.findByTestId('camiones-ya-tienes');
    tocar('camiones-otra-carga');
    const { params: aLaNueva } = ir.push.mock.calls[0]?.[0] as { params: P };
    cleanup();
    params.valor = aLaNueva as Record<string, string>;
    render(createElement(PantallaPublicar));
    // Lo único que falta es dónde se recoge en la ciudad nueva: entra ahí.
    await waitFor(() => expect(valor('camiones-recoger')).toBe(''));
    escribir('camiones-recoger', 'Naguanagua');
    tocar('camiones-sin-marcar');
    tocar('camiones-sin-marcar');
    tocar('camiones-siguiente');
    await enElResumen();
    tocar('camiones-enviar-carga');
    await waitFor(() => expect(mandadas('POST')).toHaveLength(1));
    expect(mandadas('POST')[0]?.[2]).toMatchObject({ zonaId: 'z2', camionId: 'v9' });
  });

  it('un camión de una ciudad cercana para la misma carga conserva la recogida', async () => {
    params.valor = { zona: 'z2', camion: 'v9', carga: 'g1' };
    render(createElement(PantallaPublicar));
    await enElResumen();
    expect(fila('recoger')).toContain('Centro, El Vigía');
  });

  it('lo que estaba escribiendo manda: sigue en la pregunta que le faltaba', async () => {
    params.valor = { zona: 'z1' };
    mias = [CARGA];
    guardado.set(
      'tumbite.borrador.camiones-publicar-carga.u1',
      JSON.stringify({ queLleva: 'Diez cajas a medio escribir' }),
    );
    render(createElement(PantallaPublicar));
    expect(await screen.findByTestId('camiones-recoger')).toBeTruthy();
    expect(screen.queryByTestId('camiones-ya-tienes')).toBeNull();
    tocar('atras');
    expect(valor('camiones-que-llevas')).toBe('Diez cajas a medio escribir');
  });

  it('sin conexión las preguntas salen igual', async () => {
    params.valor = { zona: 'z1' };
    pedir.mockRejectedValue(new Error('sin red'));
    render(createElement(PantallaPublicar));
    expect(await screen.findByTestId('camiones-que-llevas')).toBeTruthy();
  });
});

describe('el día se cambia desde su fila', () => {
  it.each([
    ['esperando a un camión', DETALLE],
    ['abierta a todos', { ...DETALLE, avisado: null, carga: { ...CARGA, camionId: null } }],
  ])('%s: se toca la fila, se escribe y se guarda solo el día', async (_caso, d) => {
    detalle = d;
    render(createElement(PantallaCarga));
    fireEvent.click(await screen.findByTestId('camiones-cambiar-dia'));
    expect(mandadas('PUT')).toEqual([]);
    fireEvent.change(screen.getByTestId('camiones-dia-de-la-carga'), {
      target: { value: '2099-12-29' },
    });
    await act(async () => fireEvent.click(screen.getByTestId('camiones-dia-guardar')));
    expect(mandadas('PUT')).toEqual([
      ['PUT', '/datos/camiones/cargas/g1/dia', { dia: '2099-12-29' }],
    ]);
    await waitFor(() => expect(screen.queryByTestId('camiones-dia-de-la-carga')).toBeNull());
  });

  it('un día que ya pasó no se manda y se dice', async () => {
    render(createElement(PantallaCarga));
    fireEvent.click(await screen.findByTestId('camiones-cambiar-dia'));
    fireEvent.change(screen.getByTestId('camiones-dia-de-la-carga'), {
      target: { value: '2020-01-01' },
    });
    fireEvent.click(screen.getByTestId('camiones-dia-guardar'));
    expect(mandadas('PUT')).toEqual([]);
    expect(screen.getByTestId('camiones-dia-error').textContent).toContain('Elige el día');
  });
});

describe('C-CAMIONES-HORA: la hora de recogida', () => {
  it('se escribe junto al día, o se contesta «Cualquier hora»: una de las dos', async () => {
    params.valor = { zona: 'z1', carga: 'g1', otroDia: '1' };
    render(createElement(PantallaPublicar));
    await screen.findByTestId('camiones-que-dia');
    // La carga copiada no tenía hora: venía con «Cualquier hora». Quitarla deja la pregunta sin contestar.
    tocar('camiones-cualquier-hora-si');
    tocar('camiones-que-dia-manana');
    tocar('camiones-siguiente');
    expect(screen.queryByTestId('camiones-enviar-carga')).toBeNull();
    escribir('camiones-hora', '08:00');
    tocar('camiones-siguiente');
    await enElResumen();
    expect(fila('cuando')).toContain('8:00 a. m.');
    tocar('camiones-enviar-carga');
    await waitFor(() => expect(mandadas('POST')).toHaveLength(1));
    expect(mandadas('POST')[0]?.[2]).toMatchObject({ hora: '08:00', recibeRecoger: null });
  });

  it('se lee en su fila y se cambia ahí, sin tener que escribir el día otra vez', async () => {
    detalle = { ...DETALLE, carga: { ...CARGA, hora: '08:00' } };
    render(createElement(PantallaCarga));
    const fila = await screen.findByTestId('camiones-cambiar-dia');
    expect(fila.textContent).toContain('8:00 a. m.');
    fireEvent.click(fila);
    fireEvent.change(await screen.findByTestId('camiones-hora-de-la-carga'), {
      target: { value: '09:30' },
    });
    fireEvent.click(screen.getByTestId('camiones-dia-guardar'));
    await waitFor(() =>
      expect(mandadas('PUT')).toEqual([
        ['PUT', '/datos/camiones/cargas/g1/dia', { dia: '2099-12-28', hora: '09:30' }],
      ]),
    );
  });
});

describe('C-CAMIONES-BARRIOS y C-CAMIONES-ENCARGADO en las preguntas', () => {
  const alResumen = async (van: Record<string, string>) => {
    params.valor = van;
    render(createElement(PantallaPublicar));
    await enElResumen();
  };

  it('con el pin puesto a mano se queda el nombre que escribió, no la calle que adivina el mapa', async () => {
    await alResumen({ zona: 'z1', carga: 'g1' });
    tocar('camiones-fila-entregar');
    escribir('camiones-entregar', 'Barrio Rosa Virginia');
    tocar('camiones-entregar-en-mapa');
    const pin = await screen.findByTestId('poner-pin');
    expect(pin.getAttribute('data-direccion')).toBe('Barrio Rosa Virginia');
    fireEvent.click(pin);
    // Marcar el punto contesta la pregunta: vuelve al resumen.
    await enElResumen();
    expect(fila('entregar')).toContain('Barrio Rosa Virginia');
    expect(screen.getByTestId('camiones-extra-referencia').textContent).toContain('portón azul');
    tocar('camiones-enviar-carga');
    await waitFor(() => expect(mandadas('POST')).toHaveLength(1));
    expect(mandadas('POST')[0]?.[2]).toMatchObject({
      entregar: 'Barrio Rosa Virginia · Ref.: portón azul',
      entregarLat: 8.61,
      entregarLng: -71.66,
    });
  });

  it('un barrio que no está en la lista se publica con ESE nombre, aunque no ponga el pin (Richard, 27 dic)', async () => {
    await alResumen({ zona: 'z1', carga: 'g1' });
    tocar('camiones-fila-entregar');
    escribir('camiones-entregar', 'Barrio Rosa Virginia');
    tocar('camiones-sin-marcar');
    await enElResumen();
    expect(fila('entregar')).toContain('Sin marcar en el mapa');
    tocar('camiones-enviar-carga');
    await waitFor(() => expect(mandadas('POST')).toHaveLength(1));
    expect(mandadas('POST')[0]?.[2]).toMatchObject({ entregar: 'Barrio Rosa Virginia' });
  });

  it('mover solo el pin de una carga publicada también se guarda', async () => {
    await alResumen({ cambiar: 'g1' });
    expect(screen.getByTestId('camiones-enviar-carga').textContent).toBe('Guardar los cambios');
    tocar('camiones-fila-recoger');
    tocar('camiones-recoger-en-mapa');
    fireEvent.click(await screen.findByTestId('poner-pin'));
    await enElResumen();
    tocar('camiones-enviar-carga');
    await waitFor(() => expect(mandadas('PUT')).toHaveLength(1));
    expect(mandadas('PUT')[0]?.[2]).toMatchObject({ recogerLat: 8.61 });
  });

  it('guardar sin cambiar nada no manda nada', async () => {
    await alResumen({ cambiar: 'g1' });
    tocar('camiones-enviar-carga');
    await act(async () => {});
    expect(mandadas('PUT')).toEqual([]);
  });

  it('quien recibe: un teléfono malo se dice ahí, y en la entrega es la misma persona', async () => {
    await alResumen({ zona: 'z1', carga: 'g1' });
    tocar('camiones-extra-recibe');
    escribir('camiones-recibe-recoger-nombre', 'Marta');
    escribir('camiones-recibe-recoger-telefono', '123');
    tocar('camiones-extra-listo');
    expect(screen.getByTestId('camiones-pantalla-recibe')).toBeTruthy();
    escribir('camiones-recibe-recoger-telefono', '04125550177');
    tocar('camiones-extra-listo');
    await enElResumen();
    tocar('camiones-enviar-carga');
    await waitFor(() => expect(mandadas('POST')).toHaveLength(1));
    const marta = { nombre: 'Marta', telefono: '04125550177' };
    expect(mandadas('POST')[0]?.[2]).toMatchObject({ recibeRecoger: marta, recibeEntregar: marta });
  });

  it('«Otra persona» en la entrega manda a cada una', async () => {
    await alResumen({ zona: 'z1', carga: 'g1' });
    tocar('camiones-extra-recibe');
    escribir('camiones-recibe-recoger-nombre', 'Marta');
    tocar('camiones-recibe-misma-no');
    escribir('camiones-recibe-entregar-nombre', 'Luis');
    tocar('camiones-extra-listo');
    await enElResumen();
    tocar('camiones-enviar-carga');
    await waitFor(() => expect(mandadas('POST')).toHaveLength(1));
    expect(mandadas('POST')[0]?.[2]).toMatchObject({
      recibeRecoger: { nombre: 'Marta' },
      recibeEntregar: { nombre: 'Luis' },
    });
  });
});

describe('los botones dicen lo que hacen', () => {
  it('qué se puede cambiar, qué pasa al cambiar y qué pasa al cancelar', async () => {
    const { container } = render(createElement(PantallaCarga));
    expect((await screen.findByTestId('camiones-cambiar-carga')).textContent).toBe(
      'Cambiar el día, la hora o la ruta',
    );
    expect(container.textContent).toContain('Los camiones avisados se enteran del cambio.');
    expect(screen.getByTestId('camiones-cerrar-carga').textContent).toBe('Cancelar este pedido');
    expect(container.textContent).toContain('ningún camión la ve más');
  });
});
