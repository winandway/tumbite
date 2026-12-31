// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type ReactNode, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RespuestaLoNuevo, SituacionApp, VersionesTienda } from '@tumbite/compartido';

/**
 * C-LO-NUEVO-EN-TU-APP (30 dic 2026, Richard) — todos los países · hoy solo Divoox Driver. La ventana
 * «Lo nuevo en tu app» y «Esperar al wifi», montadas de verdad.
 */
type P = Record<string, unknown> & { children?: ReactNode };
const h = vi.hoisted(() => ({
  sistema: { OS: 'android' },
  disco: new Map<string, string>(),
  discoRoto: false,
  instaladaEn: 0,
  actualizadaEn: 0,
  bloqueo: false,
  explicar: false,
  lugar: 'cerrada',
  anuncio: 'cerrada',
  idioma: 'es',
  versiones: null as unknown,
  estadoApp: 'active',
  oyentes: new Set<(e: string) => void>(),
  tienda: vi.fn(),
}));
vi.mock('react-native', () => {
  const caja = (p: P) => createElement('div', { 'data-testid': p.testID }, p.children);
  return {
    Platform: h.sistema,
    View: caja,
    ScrollView: caja,
    Pressable: (p: P) =>
      createElement(
        'button',
        { 'data-testid': p.testID, 'aria-label': p.accessibilityLabel, onClick: p.onPress },
        p.children,
      ),
    useWindowDimensions: () => ({ height: 568, fontScale: 1.5 }),
    AppState: {
      get currentState() {
        return h.estadoApp;
      },
      addEventListener: (_: string, f: (e: string) => void) => {
        h.oyentes.add(f);
        return { remove: () => h.oyentes.delete(f) };
      },
    },
  };
});
vi.mock('expo-application', () => ({
  getInstallationTimeAsync: async () => new Date(h.instaladaEn),
  getLastUpdateTimeAsync: async () => new Date(h.actualizadaEn),
}));
vi.mock('react-native-safe-area-context', () => ({
  SafeAreaView: (p: P) => createElement('div', { 'data-testid': p.testID }, p.children),
}));
vi.mock('./almacen', () => ({
  almacenTelefono: {
    leer: async (k: string) => h.disco.get(k) ?? null,
    guardar: async (k: string, v: string) => {
      if (h.discoRoto) throw new Error('sin espacio');
      h.disco.set(k, v);
    },
  },
}));
vi.mock('./bloqueoDeUso', () => ({ useHayBloqueo: () => h.bloqueo }));
vi.mock('./hojaLugar', () => ({
  useHojaLugar: () => h.lugar,
  useHojaAnuncio: () => h.anuncio,
}));
vi.mock('./diseno', () => ({
  Icono: () => null,
  Text: (p: P) => createElement('span', { 'data-testid': p.testID }, p.children),
}));
vi.mock('./Hoja', () => ({
  Modal: (p: P) => createElement('div', { 'data-testid': p.testID }, p.children),
}));
vi.mock('./driverKit', () => ({
  AnchoDriver: (p: P) => createElement('div', null, p.children),
}));
const persona = { id: 'u1' };
vi.mock('./sesion', () => ({
  useSesion: () => ({ usuario: persona, permisosPorExplicar: h.explicar, idioma: h.idioma }),
}));
vi.mock('./tokens', () => ({ COLOR: {} }));
vi.mock('./ui', () => ({
  C: {},
  Boton: (p: P) =>
    createElement(
      'button',
      { 'data-testid': p.testID, 'data-secundario': Boolean(p.secundario), onClick: p.alTocar },
      p.texto as string,
    ),
}));
vi.mock('./version', () => ({ VERSION_APP: { version: '0.1.249' } }));
vi.mock('./abrirOtraApp', () => ({ abrirOtraApp: h.tienda }));
vi.mock('./versionesVistas', () => ({
  useVersionesTienda: () => h.versiones,
  hayCierreAbierto: () => false,
}));

const { LoNuevoEnTuApp, useLoNuevo } = await import('./LoNuevoEnTuApp');
const { TarjetaActualizar } = await import('./TarjetaActualizar');
const { conDatosDelTelefono, lineaDelTelefono, llaveEsperarWifi, llaveLoNuevo, queHacerAlAbrir } =
  await import('./loNuevo');
const { bajarSiHayWifi, seOfreceEsperar } = await import('./esperarWifi');

const VISTA = llaveLoNuevo('repartidor');
const mejoras = [
  { que: 'Cambio uno.', donde: 'En Inicio.' },
  { que: 'Cambio dos.', donde: 'En Cuenta.' },
];
const pedir = vi.fn<(d: string | null) => Promise<RespuestaLoNuevo>>();
const contar = vi.fn();
function App({ libre = true }: { libre?: boolean }) {
  const hoja = useLoNuevo({ app: 'repartidor', libre, pedir });
  return createElement(LoNuevoEnTuApp, { hoja, alContar: contar });
}
const respirar = () => act(async () => void (await new Promise((r) => setTimeout(r, 30))));
const ventana = () => screen.queryByTestId('lo-nuevo');

beforeEach(() => {
  h.sistema.OS = 'android';
  h.disco.clear();
  h.discoRoto = false;
  h.instaladaEn = 1_000_000;
  h.actualizadaEn = 900_000_000;
  h.bloqueo = false;
  h.explicar = false;
  h.lugar = 'cerrada';
  h.anuncio = 'cerrada';
  h.idioma = 'es';
  h.estadoApp = 'active';
  h.versiones = null;
  h.tienda.mockReset();
  contar.mockReset();
  pedir.mockReset();
  pedir.mockResolvedValue({ version: '0.1.249', mejoras });
});
afterEach(cleanup);

describe('C-LO-NUEVO-EN-TU-APP · la ventana', () => {
  it('después de actualizar sale una vez: qué cambió y dónde, y no vuelve en ese teléfono', async () => {
    h.disco.set(VISTA, '0.1.240');
    render(createElement(App));
    await waitFor(() => expect(ventana()).not.toBeNull());
    // Un solo resumen desde la que tenía, aunque se saltara varias.
    expect(pedir).toHaveBeenCalledExactlyOnceWith('0.1.240');
    expect(screen.getAllByTestId('lo-nuevo-mejora')).toHaveLength(2);
    expect(screen.getByTestId('lo-nuevo').textContent).toContain('Dónde está: En Inicio.');
    expect(screen.getByTestId('lo-nuevo-entendido').getAttribute('data-secundario')).toBe('false');
    fireEvent.click(screen.getByTestId('lo-nuevo-entendido'));
    expect(ventana()).toBeNull();
    cleanup();
    render(createElement(App));
    await respirar();
    expect(ventana()).toBeNull();
    expect(pedir).toHaveBeenCalledOnce();
  });
  it('la X la cierra; «Contar cómo me va» la cierra y abre el chat', async () => {
    h.disco.set(VISTA, '0.1.240');
    render(createElement(App));
    await waitFor(() => expect(ventana()).not.toBeNull());
    fireEvent.click(screen.getByLabelText('Cerrar'));
    expect(ventana()).toBeNull();
    cleanup();
    h.disco.set(VISTA, '0.1.240');
    render(createElement(App));
    await waitFor(() => expect(ventana()).not.toBeNull());
    fireEvent.click(screen.getByTestId('lo-nuevo-contar'));
    expect(ventana()).toBeNull();
    expect(contar).toHaveBeenCalledOnce();
  });
  it('en inglés, en inglés', async () => {
    h.idioma = 'en';
    h.disco.set(VISTA, '0.1.240');
    render(createElement(App));
    await waitFor(() => expect(ventana()).not.toBeNull());
    expect(screen.getByTestId('lo-nuevo').textContent).toContain('What’s new in your app');
    expect(screen.getByTestId('lo-nuevo').textContent).toContain('Where to find it');
  });
  it('en una instalación de cero no sale ni pregunta; en la primera versión que la trae, sí', async () => {
    h.actualizadaEn = h.instaladaEn;
    render(createElement(App));
    await respirar();
    expect(ventana()).toBeNull();
    expect(pedir).not.toHaveBeenCalled();
    expect(h.disco.get(VISTA)).toBe('0.1.249');
    cleanup();
    h.disco.clear();
    h.actualizadaEn = h.instaladaEn + 86_400_000;
    render(createElement(App));
    await waitFor(() => expect(ventana()).not.toBeNull());
    expect(pedir).toHaveBeenCalledWith(null);
  });
  it('el iPhone no dice si se actualizó: la primera vez anota y calla; la siguiente, sale', async () => {
    h.sistema.OS = 'ios';
    render(createElement(App));
    await respirar();
    expect(ventana()).toBeNull();
    cleanup();
    h.disco.set(VISTA, '0.1.240');
    render(createElement(App));
    await waitFor(() => expect(ventana()).not.toBeNull());
  });
  it('en la web no existe', async () => {
    h.sistema.OS = 'web';
    h.disco.set(VISTA, '0.1.240');
    render(createElement(App));
    await respirar();
    expect(pedir).not.toHaveBeenCalled();
  });
  it('sin novedades no sale y queda anotada; sin red no estorba y puede salir la próxima vez', async () => {
    h.disco.set(VISTA, '0.1.240');
    pedir.mockRejectedValueOnce(new Error('sin red'));
    render(createElement(App));
    await respirar();
    expect(ventana()).toBeNull();
    expect(h.disco.get(VISTA)).toBe('0.1.240');
    cleanup();
    pedir.mockResolvedValueOnce({ version: '0.1.249', mejoras: [] });
    render(createElement(App));
    await respirar();
    expect(ventana()).toBeNull();
    expect(h.disco.get(VISTA)).toBe('0.1.249');
  });
  it('si el teléfono no deja guardar, no sale: saldría en cada apertura', async () => {
    h.disco.set(VISTA, '0.1.240');
    h.discoRoto = true;
    render(createElement(App));
    await respirar();
    expect(ventana()).toBeNull();
  });
  it('nunca con algo en curso; si llega una oferta con la ventana abierta, se esconde y vuelve', async () => {
    h.disco.set(VISTA, '0.1.240');
    const r = render(createElement(App, { libre: false }));
    await respirar();
    expect(pedir).not.toHaveBeenCalled();
    r.rerender(createElement(App, { libre: true }));
    await waitFor(() => expect(ventana()).not.toBeNull());
    r.rerender(createElement(App, { libre: false }));
    expect(ventana()).toBeNull();
    r.rerender(createElement(App, { libre: true }));
    expect(ventana()).not.toBeNull();
  });
  it('si la pantalla se ocupa mientras llega el resumen, espera sin darla por vista', async () => {
    h.disco.set(VISTA, '0.1.240');
    let llega: (r: RespuestaLoNuevo) => void = () => undefined;
    pedir.mockReturnValueOnce(new Promise((ok) => (llega = ok)));
    const r = render(createElement(App));
    await waitFor(() => expect(pedir).toHaveBeenCalled());
    r.rerender(createElement(App, { libre: false }));
    llega({ version: '0.1.249', mejoras });
    await respirar();
    expect(ventana()).toBeNull();
    expect(h.disco.get(VISTA)).toBe('0.1.240');
    r.rerender(createElement(App, { libre: true }));
    await waitFor(() => expect(ventana()).not.toBeNull());
  });
  it('ni encima de otra ventana: bloqueo de la app, permisos, «¿Dónde vives?» o un anuncio', async () => {
    const tapas: (() => void)[] = [
      () => (h.bloqueo = true),
      () => (h.explicar = true),
      () => (h.lugar = 'abierta'),
      () => (h.anuncio = 'abierta'),
    ];
    for (const tapar of tapas) {
      h.bloqueo = h.explicar = false;
      h.lugar = h.anuncio = 'cerrada';
      tapar();
      h.disco.set(VISTA, '0.1.240');
      render(createElement(App));
      await respirar();
      expect(ventana()).toBeNull();
      cleanup();
    }
    expect(pedir).not.toHaveBeenCalled();
  });
  it('volver a una versión anterior no la abre', () => {
    const q = (vista: string) =>
      queHacerAlAbrir({ vista, instalada: '0.1.249', actualizada: true }).hacer;
    expect(q('0.1.250')).toBe('nada');
    expect(q('0.1.249')).toBe('nada');
    expect(q('dañada')).toBe('preguntar');
  });
});

describe('C-LO-NUEVO-EN-TU-APP · lo que va con el mensaje al chat', () => {
  it('versión y modelo, sin repetir la marca', () => {
    const l = (marca: string | null, modelo: string | null) =>
      lineaDelTelefono({ app: 'Divoox Driver', version: '0.1.249', marca, modelo });
    expect(l('samsung', 'SM-A145M')).toBe('Divoox Driver 0.1.249 · Samsung SM-A145M');
    expect(l('Redmi', 'Redmi Note 12')).toBe('Divoox Driver 0.1.249 · Redmi Note 12');
    expect(l(null, null)).toBe('Divoox Driver 0.1.249');
  });
  it('va debajo de lo escrito; si no cabe, lo escrito llega entero', () => {
    expect(conDatosDelTelefono('Hola', 'X 1', 2000)).toBe('Hola\n\nX 1');
    expect(conDatosDelTelefono('', 'X 1', 2000)).toBe('X 1');
    expect(conDatosDelTelefono('Hola', null, 2000)).toBe('Hola');
    const largo = 'a'.repeat(1999);
    expect(conDatosDelTelefono(largo, 'X 1', 2000)).toBe(largo);
  });
});

const libre: SituacionApp = { trabajando: false, conectado: false };
const play = (flexible = vi.fn(async () => 'aceptada' as const)) => ({
  estado: vi.fn(async () => ({ descarga: 'ninguna' as const, bajados: 0, total: 0 })),
  flexible: flexible as unknown as () => Promise<'aceptada' | 'cancelada' | 'no-disponible'>,
  completar: vi.fn(async () => true),
});

describe('C-LO-NUEVO-EN-TU-APP · «Esperar al wifi»', () => {
  const V = (extra: Partial<VersionesTienda> = {}): VersionesTienda => ({
    ultima: '0.1.250',
    minima: null,
    minimas: [],
    mejoras: [
      {
        version: '0.1.250',
        orden: 2,
        es: { que: 'La segunda.', donde: '' },
        en: { que: 'Second.', donde: '' },
      },
      {
        version: '0.1.250',
        orden: 1,
        es: { que: 'La primera.', donde: '' },
        en: { que: 'First.', donde: '' },
      },
      {
        version: '0.1.249',
        orden: 1,
        es: { que: 'La que ya tiene.', donde: '' },
        en: { que: 'Old.', donde: '' },
      },
    ],
    tienda: { android: 'https://play.google.com/x', ios: 'https://apps.apple.com/x' },
    ...extra,
  });
  type Red = 'wifi' | 'datos' | 'otra' | 'ninguna' | null;
  let red: Red = 'datos';
  const leerRed = () => red;
  const montar = (
    p: ReturnType<typeof play> | null,
    situacion = async (): Promise<SituacionApp> => libre,
    ocupado = false,
  ) =>
    render(
      createElement(TarjetaActualizar, {
        app: 'repartidor',
        play: p,
        situacion,
        ocupado,
        red: leerRed,
      }),
    );
  const boton = () => screen.queryByTestId('tarjeta-actualizar-esperar');
  beforeEach(() => {
    red = 'datos';
    h.versiones = V();
  });

  it('una línea con lo que mejora (la más importante que no tiene) y dos botones', async () => {
    montar(play());
    await waitFor(() => expect(boton()).not.toBeNull());
    expect(screen.getByTestId('tarjeta-actualizar-mejora').textContent).toBe(
      'Lo que mejora: La primera.',
    );
    expect(screen.getByTestId('tarjeta-actualizar-boton').textContent).toBe('Actualizar ahora');
    expect(boton()?.textContent).toBe('Esperar al wifi');
  });
  it('sin mejoras (un servidor anterior), la tarjeta de siempre', async () => {
    h.versiones = V({ mejoras: undefined });
    montar(play());
    await waitFor(() => expect(boton()).not.toBeNull());
    expect(screen.queryByTestId('tarjeta-actualizar-mejora')).toBeNull();
  });
  it('no se ofrece si es obligatoria para él, con wifi, sin saber la red o sin Google Play', async () => {
    h.versiones = V({ minima: '0.1.250', minimas: undefined });
    montar(play());
    await respirar();
    expect(screen.getByTestId('tarjeta-actualizar-boton')).not.toBeNull();
    expect(boton()).toBeNull();
    cleanup();
    h.versiones = V();
    for (const r of ['wifi', null] as Red[]) {
      red = r;
      montar(play());
      await respirar();
      expect(boton()).toBeNull();
      cleanup();
    }
    red = 'datos';
    montar(null);
    await respirar();
    expect(boton()).toBeNull();
    expect(
      seOfreceEsperar({ obligatoria: true, conPlay: true, red: 'datos', esperando: false }),
    ).toBe(false);
  });
  it('al esperar recuerda la elección para esa versión, y con wifi la baja sin abrir la tienda', async () => {
    const p = play();
    const flexible = vi.spyOn(p, 'flexible');
    montar(p);
    await waitFor(() => expect(boton()).not.toBeNull());
    fireEvent.click(screen.getByTestId('tarjeta-actualizar-esperar'));
    await respirar();
    expect(h.disco.get(llaveEsperarWifi('repartidor'))).toBe('0.1.250');
    expect(boton()).toBeNull();
    expect(flexible).not.toHaveBeenCalled();
    red = 'wifi';
    act(() => h.oyentes.forEach((f) => f('active')));
    await waitFor(() => expect(flexible).toHaveBeenCalledOnce());
    // Cancelada o no, en esta apertura no se insiste.
    act(() => h.oyentes.forEach((f) => f('active')));
    await respirar();
    expect(flexible).toHaveBeenCalledOnce();
    expect(h.tienda).not.toHaveBeenCalled();
    cleanup();
    // Al abrir otra vez la app, la elección sigue.
    red = 'datos';
    montar(play());
    await respirar();
    expect(boton()).toBeNull();
    cleanup();
    // La versión siguiente se vuelve a preguntar.
    h.versiones = V({ ultima: '0.1.251' });
    montar(play());
    await waitFor(() => expect(boton()).not.toBeNull());
  });
  it('solo con wifi, la app a la vista, sin nada en curso y desconectado', async () => {
    const probar = async (x: { red?: Red; libre?: boolean; s?: Partial<SituacionApp> | null }) => {
      const p = play();
      const r = await bajarSiHayWifi({
        play: p,
        red: () => x.red ?? 'wifi',
        libre: () => x.libre ?? true,
        situacion: async () => {
          if (x.s === null) throw new Error('sin red');
          return { ...libre, ...x.s };
        },
      });
      return [r, vi.mocked(p.flexible).mock.calls.length];
    };
    expect(await probar({})).toEqual(['descargando', 1]);
    for (const x of [
      { red: 'datos' as const },
      { red: 'ninguna' as const },
      { libre: false },
      { s: { trabajando: true } },
      { s: { conectado: true } },
      { s: { recienTermino: true } },
      { s: null },
    ])
      expect(await probar(x)).toEqual(['esperando', 0]);
  });
  it('si se ocupa mientras se pregunta al servidor, no abre el cuadro de Google Play', async () => {
    const p = play();
    let suelta = true;
    const r = await bajarSiHayWifi({
      play: p,
      red: () => 'wifi',
      libre: () => suelta,
      situacion: async () => {
        suelta = false;
        return libre;
      },
    });
    expect(r).toBe('esperando');
    expect(p.flexible).not.toHaveBeenCalled();
  });
  it('dice desde qué madrugada será necesaria', async () => {
    const ahora = Date.now();
    const hace = new Date(ahora - 60_000).toISOString().slice(0, 19).replace('T', ' ');
    // Fuera de la franja en este teléfono; dentro de ella ya obliga y dice «la próxima vez».
    const hora = new Date(ahora - 60_000).getHours();
    h.versiones = V({ minima: '0.1.250', minimas: [{ version: '0.1.250', desde: hace }] });
    montar(play());
    await respirar();
    const texto = screen.getByTestId('tarjeta-actualizar').textContent;
    expect(texto).toContain(hora >= 3 && hora < 5 ? 'la próxima vez' : 'Desde la madrugada del');
  });
});
