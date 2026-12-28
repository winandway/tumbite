// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { type ReactNode, createElement, useEffect, useRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026) — Venezuela. La hoja «Cargas para tu camión» y el flete, con la
 * pantalla de verdad: salta una vez por carga, espera a que termine un viaje, dice lo que se perdió sin
 * botones y con dos camiones manda con cuál.
 */
type P = Record<string, unknown> & { children?: ReactNode };
const { abrirPapel, pedir, disco, avisos, quien, teclado } = vi.hoisted(() => ({
  teclado: new Map<string, (e: { endCoordinates: { height: number } }) => void>(),
  quien: { n: 0 },
  abrirPapel: vi.fn(),
  pedir: vi.fn(),
  disco: new Map<string, string>(),
  avisos: new Set<(n: unknown) => void>(),
}));
vi.mock('expo-notifications', () => ({
  addNotificationReceivedListener: (f: (n: unknown) => void) => {
    avisos.add(f);
    return { remove: () => avisos.delete(f) };
  },
}));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
vi.mock('@tumbite/movil/src/LlamadaPorApp', () => ({
  LlamadaPorApp: (p: P) => createElement('i', { 'data-testid': 'llamar', 'data-ruta': p.ruta }),
}));
vi.mock('./foto', () => ({ subirFotoDeCamion: vi.fn() }));
vi.mock('./PermisosDelCamion', () => ({ PermisosDelCamion: () => null }));
vi.mock('./FotosDelAviso', () => ({ FotosDelAviso: () => null }));
vi.mock('react-native', () => {
  const caja = (p: P) =>
    createElement(
      'div',
      {
        'data-testid': p.testID,
        style: Array.isArray(p.style) ? undefined : p.style,
        ref: (n: (HTMLElement & { medir?: unknown }) | null) => {
          if (n) n.medir = p.onLayout;
        },
      },
      p.children,
    );
  return {
    useWindowDimensions: () => ({ height: 914, fontScale: 1 }),
    Dimensions: { get: () => ({ height: 914 }) },
    View: caja,
    ScrollView: (p: P) =>
      createElement('div', { 'data-testid': p.testID, onScroll: p.onScroll }, p.children),
    Keyboard: {
      addListener: (n: string, f: never) => {
        teclado.set(n, f);
        return { remove: () => teclado.delete(n) };
      },
    },
    Pressable: (p: P) =>
      createElement('button', { 'data-testid': p.testID, onClick: p.onPress }, p.children),
    AppState: { addEventListener: () => ({ remove: () => undefined }) },
    Platform: { OS: 'android' },
  };
});
vi.mock('@tumbite/movil', () => {
  const caja = (p: P) => createElement('div', { 'data-testid': p.testID }, p.children);
  const texto = (p: P) =>
    createElement('span', { 'data-testid': p.testID, role: p.accessibilityRole }, p.children);
  const usuarios = new Map<string, { id: string }>();
  const usuario = () => {
    const id = `u${quien.n}`;
    if (!usuarios.has(id)) usuarios.set(id, { id });
    return usuarios.get(id);
  };
  const api = { pedir };
  return {
    COLOR: {},
    LETRA: {},
    RADIO: {},
    AnchoDriver: caja,
    BloqueDriver: caja,
    Text: texto,
    Icono: () => null,
    MoverElDia: () => null,
    Opciones: (p: P) =>
      createElement(
        'div',
        { 'data-testid': p.testID },
        (p.opciones as { valor: string; texto: string }[]).map((o) =>
          createElement(
            'button',
            {
              key: o.valor,
              'aria-pressed': o.valor === p.valor,
              onClick: () => (p.cambiar as (v: string) => void)(o.valor === p.valor ? '' : o.valor),
            },
            o.texto,
          ),
        ),
      ),
    useAbrirDocumento: () => ({ abrir: abrirPapel, error: '', vista: null }),
    FilasDeDocumentos: (p: P) =>
      createElement(
        'div',
        null,
        (p.documentos as { id: string }[]).map((d) =>
          createElement('button', {
            key: d.id,
            'data-testid': `papel-${d.id}`,
            onClick: () => (p.alTocar as (x: unknown) => void)(d),
          }),
        ),
      ),
    AvisoBorrador: () => null,
    RutaDriver: () => null,
    CifraDriver: (p: P) =>
      createElement('b', { 'data-testid': p.testID, 'data-verde': p.verde }, p.texto as string),
    FilaMonto: (p: P) =>
      createElement('p', null, [
        createElement('span', { key: 'e' }, p.etiqueta as string),
        createElement('span', { key: 'm', 'data-testid': p.testIDMonto }, p.monto as string),
      ]),
    EstadoVacio: (p: P) => createElement('div', null, p.titulo as string, p.accion as ReactNode),
    BotonDriver: (p: P) =>
      createElement('button', { 'data-testid': p.testID, onClick: p.alTocar }, p.texto as string),
    Boton: (p: P) =>
      createElement('button', { 'data-testid': p.testID, onClick: p.alTocar }, p.texto as string),
    BarraQueLate: () => null,
    Campo: (p: P) =>
      createElement('label', null, [
        createElement('input', {
          key: 'i',
          'data-testid': p.testID,
          value: p.value,
          onChange: (x: { target: { value: string } }) =>
            (p.onChangeText as (v: string) => void)(x.target.value),
        }),
        p.error ? createElement('i', { key: 'e', role: 'alert' }, p.error as string) : null,
      ]),
    alSalirTelefono: () => () => undefined,
    almacenTelefono: {
      leer: async (k: string) => disco.get(k) ?? null,
      guardar: async (k: string, v: string) => void disco.set(k, v),
      borrar: async (k: string) => void disco.delete(k),
    },
    Modal: caja,
    CabeceraDriverPantalla: () => null,
    SegmentadoDriver: () => null,
    CampoDireccion: () => null,
    CampoFecha: () => null,
    DK: {},
    AvisoCorreo: () => createElement('div', { 'data-testid': 'aviso-correo' }),
    margenAbajoEnHoja: () => 0,
    confirmarConSistema: async () => true,
    useHojaAnuncio: () => 'cerrada',
    useSondeo: (f: () => unknown) => {
      const hecho = useRef(false);
      useEffect(() => {
        if (hecho.current) return;
        hecho.current = true;
        void f();
      });
    },
    useSesion: () => ({ api, idioma: 'es', usuario: usuario(), permisosPorExplicar: false }),
  };
});
import { Camiones } from './Camiones';
import { FormularioAcuerdo } from './FormularioAcuerdo';
import { huecoDelTeclado, loQueFaltaBajar, useBotonALaVista } from './teclado';
import { HojaCargas } from './HojaCargas';
import { MisFletes } from './MisFletes';
import type { AcuerdoMio, CargaParaMi, FichaDeCamion, RespuestaCargas } from './logica';
import { useHojaCargas } from './useHojaCargas';

const CARGA: CargaParaMi = {
  id: 'c1',
  queLleva: 'Una sala y una nevera',
  pesoKg: 5_000,
  recoger: 'Avenida Uno',
  entregar: 'Valera',
  dia: '2026-12-28',
  ciudad: 'Valencia',
  cliente: 'Ana',
  paraMi: false,
  moneda: 'USD',
  creadaEn: '',
  sinLeer: 0,
  camion: { id: 'v1', nombre: 'Camión 350' },
  miRespuesta: null,
};
const PERDIDA = {
  id: 'p1',
  recoger: 'Valencia',
  entregar: 'Valera',
  motivo: 'tomada' as 'tomada' | 'vencida',
  cuando: '',
  estabaConectado: false as boolean | null,
};
const camion = (vehiculoId: string, nombre: string) =>
  ({
    vehiculoId,
    nombre,
    placa: vehiculoId,
    estado: 'aprobado',
    visible: true,
    carroceria: 'camion_350',
    capacidadKg: 8_000,
  }) as FichaDeCamion;

let cargas: Partial<RespuestaCargas>;
let camiones: FichaDeCamion[];
let correoConfirmado: boolean;
let fletes: AcuerdoMio[];
const REPARTO = { moneda: 'USD', precio: 18_000, comision: 2_700, ganancia: 15_300 };
let reparto: Record<string, unknown>;
const veces = (metodo: string, fin: string) =>
  pedir.mock.calls.filter(([m, r]) => m === metodo && String(r).endsWith(fin)).length;
const respirar = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  quien.n++;
  disco.clear();
  avisos.clear();
  cargas = { abierto: true, cargas: [CARGA], perdidas: [] };
  camiones = [camion('v1', 'Camión 350')];
  correoConfirmado = true;
  fletes = [];
  reparto = REPARTO;
  pedir.mockImplementation(async (metodo: string, ruta: string) => {
    if (ruta.endsWith('/camiones/cargas')) return cargas;
    if (ruta.endsWith('/ficha')) return { camiones, correoConfirmado };
    if (ruta.endsWith('/contratos')) return { contratos: fletes };
    if (ruta.includes('/reparto') || metodo === 'PUT') return reparto;
    return {};
  });
});

const alRecargar = vi.fn();
type Estado = { vista?: string; conectado?: boolean; ocupado?: boolean; otraHoja?: boolean };
const API = { pedir } as never;
function Driver({ vista = 'inicio', conectado = true, ocupado = false, otraHoja = false }: Estado) {
  const hoja = useHojaCargas({ api: API, vista, conCamion: true, conectado, ocupado, otraHoja });
  return createElement(HojaCargas, { hoja, alRecargar });
}
/** Cada prueba con su propia cuenta: la memoria del teléfono va por cuenta. */
const abrir = (e: Estado = {}) => render(createElement(Driver, e));

describe('C-CAMIONES-CLASIFICADOS: «Cargas para tu camión» salta sola', () => {
  it('al abrir Driver: la ruta, el peso, el día, lo que lleva y una sola casilla', async () => {
    abrir();
    const tarjeta = await screen.findByTestId('camiones-hoja-carga-c1');
    for (const x of [
      'De Valencia a Valera',
      'Unos 5.000 kg · lunes 28 de diciembre',
      'Una sala y una nevera',
      'Enviar mi precio',
      'No me interesa',
    ])
      expect(tarjeta.textContent).toContain(x);
    expect(tarjeta.querySelectorAll('input')).toHaveLength(1);
    // Con un solo camión no se le pregunta ni se le dice con cuál.
    expect(screen.queryByTestId('camiones-hoja-para-tu')).toBeNull();
    // Mirar no escribe: solo hubo lecturas.
    expect(pedir.mock.calls.every(([m]) => m === 'GET')).toBe(true);
  });

  it('una sola vez por carga: al cerrar y volver a abrir Driver ya no salta', async () => {
    const una = abrir();
    fireEvent.click(await screen.findByTestId('camiones-hoja-cerrar'));
    await waitFor(() => expect(screen.queryByTestId('camiones-hoja')).toBeNull());
    una.unmount();
    abrir();
    await waitFor(() => expect(veces('GET', '/camiones/cargas')).toBe(2));
    await respirar();
    expect(screen.queryByTestId('camiones-hoja')).toBeNull();
  });

  it('con un viaje u otra hoja espera sin preguntar nada; al quedar libre, salta', async () => {
    const r = abrir({ ocupado: true });
    await respirar();
    expect(pedir).not.toHaveBeenCalled();
    r.rerender(createElement(Driver, { otraHoja: true }));
    await respirar();
    expect(pedir).not.toHaveBeenCalled();
    r.rerender(createElement(Driver, {}));
    expect(await screen.findByTestId('camiones-hoja-carga-c1')).toBeTruthy();
    // Llega una oferta de viaje: se quita de en medio, y al terminar sigue ahí.
    r.rerender(createElement(Driver, { ocupado: true }));
    expect(screen.queryByTestId('camiones-hoja')).toBeNull();
    r.rerender(createElement(Driver, {}));
    expect(screen.getByTestId('camiones-hoja-carga-c1')).toBeTruthy();
  });

  it('en vivo: el aviso de una carga con la app abierta la trae; el de un mensaje no', async () => {
    cargas = { ...cargas, cargas: [] };
    abrir();
    await waitFor(() => expect(avisos.size).toBe(1));
    await waitFor(() => expect(veces('GET', '/camiones/cargas')).toBe(1));
    cargas = { ...cargas, cargas: [CARGA] };
    const llega = (tipo: string) =>
      act(async () => avisos.forEach((f) => f({ request: { content: { data: { tipo } } } })));
    await llega('camiones_mensaje');
    await respirar();
    expect(veces('GET', '/camiones/cargas')).toBe(1);
    await llega('camiones_carga');
    expect(await screen.findByTestId('camiones-hoja-carga-c1')).toBeTruthy();
  });

  it('al conectarse vuelve a mirar, sin esperar el minuto; al desconectarse no', async () => {
    cargas = { ...cargas, cargas: [] };
    const r = abrir({ conectado: false });
    await waitFor(() => expect(veces('GET', '/camiones/cargas')).toBe(1));
    cargas = { ...cargas, cargas: [CARGA] };
    r.rerender(createElement(Driver, { conectado: true }));
    expect(await screen.findByTestId('camiones-hoja-carga-c1')).toBeTruthy();
    r.rerender(createElement(Driver, { conectado: false }));
    await respirar();
    expect(veces('GET', '/camiones/cargas')).toBe(2);
  });

  it('su precio que ya venció lo dice con el monto, y no le pide que conteste ni que se conecte', async () => {
    const mia = { ...PERDIDA, miPrecio: 18_000, moneda: 'USD', estabaConectado: null };
    cargas = {
      abierto: true,
      cargas: [],
      perdidas: [mia, { ...mia, id: 'p2', motivo: 'vencida' }],
    };
    abrir();
    const texto = (await screen.findByTestId('camiones-hoja-perdidas')).textContent;
    expect(texto).toMatch(
      /Tu precio de .*180.* por la carga de Valencia a Valera ya venció: la tomó otro camión\./,
    );
    expect(texto).toMatch(/Tu precio de .*180.* por la carga de Valencia a Valera ya venció\./);
    expect(texto).not.toMatch(/desconectado|Contesta apenas|no estabas conectado/);
  });

  it('dice hasta cuándo vale el precio que va a mandar, en la hora de la ciudad', async () => {
    cargas = {
      abierto: true,
      cargas: [{ ...CARGA, venceEn: '2026-12-29T04:00:00.000Z', zonaHoraria: 'America/Caracas' }],
      perdidas: [],
    };
    abrir();
    const linea = await screen.findByTestId('camiones-vale-hasta');
    expect(linea.textContent).toMatch(/^Tu precio vale hasta el 28 .*11:59 p\. m\.$/);
  });

  it('lo que se perdió: gris, sin botones, con ánimo, y una sola vez', async () => {
    cargas = {
      abierto: true,
      cargas: [],
      perdidas: [PERDIDA, { ...PERDIDA, id: 'p2', motivo: 'vencida' }],
    };
    const una = abrir();
    const p = await screen.findByTestId('camiones-hoja-perdidas');
    for (const x of [
      'Mientras estabas desconectado',
      'Te llegó esta carga de Valencia a Valera, pero ya la tomó otro camión.',
      'Te llegó esta carga de Valencia a Valera, pero ya venció.',
      'Qué pena, no estabas conectado. Mantén Driver conectado: no te gasta nada y no pierdes la próxima.',
    ])
      expect(p.textContent).toContain(x);
    expect(p.querySelectorAll('button')).toHaveLength(0);
    await respirar();
    una.unmount();
    abrir();
    await waitFor(() => expect(veces('GET', '/camiones/cargas')).toBe(2));
    await respirar();
    expect(screen.queryByTestId('camiones-hoja')).toBeNull();
  });

  it('lo perdido que quedó abajo sin verse vuelve a salir; al llegar abajo o tocar «Cerrar», ya no', async () => {
    cargas = { abierto: true, cargas: [CARGA], perdidas: [PERDIDA] };
    const una = abrir();
    await screen.findByTestId('camiones-hoja-perdidas');
    await respirar();
    una.unmount();
    // No bajó: la carga abierta ya no salta, lo perdido sí.
    const dos = abrir();
    await screen.findByTestId('camiones-hoja-perdidas');
    expect(screen.queryByTestId('camiones-hoja-carga-c1')).toBeNull();
    fireEvent.click(screen.getByTestId('camiones-hoja-cerrar'));
    await respirar();
    dos.unmount();
    abrir();
    await waitFor(() => expect(veces('GET', '/camiones/cargas')).toBe(3));
    await respirar();
    expect(screen.queryByTestId('camiones-hoja')).toBeNull();
  });

  it('solo dice «no estabas conectado» si se sabe: conectado o sin anotar, no lo afirma', async () => {
    for (const estabaConectado of [true, null]) {
      cargas = { abierto: true, cargas: [], perdidas: [{ ...PERDIDA, estabaConectado }] };
      quien.n++;
      const una = abrir();
      const p = await screen.findByTestId('camiones-hoja-perdidas');
      expect(p.textContent).toContain('ya la tomó otro camión');
      expect(p.textContent).not.toMatch(/desconectado|no estabas conectado/);
      una.unmount();
    }
  });

  it('con el teclado abierto la hoja sube: no tapa «Enviar mi precio»', async () => {
    abrir();
    await screen.findByTestId('camiones-hoja-carga-c1');
    const fondo = screen.getByTestId('camiones-hoja-fondo');
    act(() => teclado.get('keyboardDidShow')?.({ endCoordinates: { height: 300 } }));
    expect(fondo.style.paddingBottom).toBe('300px');
    act(() => teclado.get('keyboardDidHide')?.({ endCoordinates: { height: 0 } }));
    expect(fondo.style.paddingBottom).toBe('0px');
  });

  it('al salir la ganancia, la lista baja lo justo para que se vea el botón; sin teclado no se mueve', async () => {
    const espera = () => act(() => new Promise((r) => setTimeout(r, 120)));
    expect(loQueFaltaBajar(500, 600)).toBe(0);
    expect(loQueFaltaBajar(700, 600)).toBe(112);
    const { result } = renderHook(() => useBotonALaVista());
    const scrollTo = vi.fn();
    // Una pieza que termina en `y`, para medirla en el momento.
    const hasta = (y: number) =>
      ({ measureInWindow: (f: (...n: number[]) => void) => f(0, 0, 400, y) }) as never;
    result.current.lista.current = { scrollTo, ...(hasta(400) as object) } as never;
    act(() => result.current.empezar('c1'));
    act(() => result.current.alMover(hasta(380)));
    act(() => teclado.get('keyboardDidShow')?.({ endCoordinates: { height: 300 } }));
    expect(result.current.escribeEn('c1')).toBe(true);
    expect(result.current.escribeEn('c2')).toBe(false);
    await espera();
    expect(scrollTo).not.toHaveBeenCalled();
    // Aparece la tarjeta verde y empuja el botón debajo de lo que se ve: baja una vez, con lo último.
    act(() => result.current.corrio(50));
    act(() => result.current.alMover(hasta(900)));
    act(() => result.current.alMover(hasta(600)));
    await espera();
    expect(scrollTo.mock.calls).toEqual([[{ y: 262, animated: true }]]);
    act(() => teclado.get('keyboardDidHide')?.({ endCoordinates: { height: 0 } }));
    scrollTo.mockClear();
    act(() => result.current.alMover(hasta(900)));
    await espera();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('si el teléfono ya encogió la ventana, solo se suma lo que falta', () => {
    expect(huecoDelTeclado(300, 800, 800)).toBe(300);
    expect(huecoDelTeclado(300, 800, 500)).toBe(0);
    expect(huecoDelTeclado(300, 800, 700)).toBe(200);
    expect(huecoDelTeclado(0, 800, 500)).toBe(0);
  });

  it('manda su precio en centavos y le muestra lo que gana', async () => {
    abrir();
    fireEvent.change(await screen.findByTestId('camiones-hoja-precio-c1'), {
      target: { value: '180' },
    });
    const ganancia = await screen.findByTestId('camiones-ganancia-monto', {}, { timeout: 3_000 });
    expect(ganancia.getAttribute('data-verde')).toBe('true');
    fireEvent.click(screen.getByTestId('camiones-hoja-enviar-c1'));
    expect((await screen.findByTestId('camiones-hoja-enviado')).textContent).toContain('Ana');
    // C-CAMIONES-LEVES-ANDROID: enviado no es acordado, y se le dice que falta la respuesta.
    expect(screen.getByTestId('camiones-hoja-enviado').textContent).toContain(
      'Te avisamos cuando conteste',
    );
    expect(screen.getByText('Tu precio')).toBeTruthy();
    expect(screen.queryByText('Precio acordado')).toBeNull();
    expect(pedir).toHaveBeenCalledWith('PUT', '/datos/conductor/camiones/cargas/c1/respuesta', {
      precio: 18_000,
    });
  });

  it('sin la comisión de su ciudad no le anuncia una ganancia', async () => {
    reparto = { ...REPARTO, comision: 0, ganancia: 18_000, comisionPorConfirmar: true };
    abrir();
    fireEvent.change(await screen.findByTestId('camiones-hoja-precio-c1'), {
      target: { value: '180' },
    });
    await screen.findByTestId('camiones-ganancia-por-confirmar', {}, { timeout: 3_000 });
    expect(screen.queryByTestId('camiones-ganancia-monto')).toBeNull();
  });

  it('con dos camiones dice para cuál es, deja cambiarlo y lo manda', async () => {
    camiones = [camion('v1', 'Camión 350'), camion('v2', 'Camión cava')];
    abrir();
    const para = await screen.findByTestId('camiones-hoja-para-tu');
    expect(para.textContent).toBe('Para tu camión 350');
    fireEvent.click(screen.getByTestId('camiones-elegir-v2'));
    expect(para.textContent).toBe('Para tu camión cava');
    fireEvent.change(screen.getByTestId('camiones-hoja-precio-c1'), { target: { value: '180' } });
    fireEvent.click(screen.getByTestId('camiones-hoja-enviar-c1'));
    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('PUT', '/datos/conductor/camiones/cargas/c1/respuesta', {
        precio: 18_000,
        vehiculoId: 'v2',
      }),
    );
  });

  it('si le falta saldo, lo dice y lleva a recargar; el tope de cambios, con sus palabras', async () => {
    abrir();
    const casilla = await screen.findByTestId('camiones-hoja-precio-c1');
    const antes = pedir.getMockImplementation();
    const falla = async (message: string, campo: string) => {
      const { ErrorApi } = await import('@tumbite/compartido');
      const e = Object.assign(Object.create(ErrorApi.prototype) as Error, {
        message,
        estado: 409,
        campo,
      });
      pedir.mockImplementation(async (m: string, r: string) => {
        if (m === 'PUT') throw e;
        return (antes as (m: string, r: string) => unknown)(m, r);
      });
      fireEvent.change(casilla, { target: { value: '180' } });
      fireEvent.click(screen.getByTestId('camiones-hoja-enviar-c1'));
      await waitFor(() =>
        expect(screen.getByTestId('camiones-hoja-fallo').textContent).toBe(message),
      );
    };
    await falla('Te faltan $12.00: recarga.', 'saldo');
    fireEvent.click(screen.getByTestId('camiones-recargar'));
    expect(alRecargar).toHaveBeenCalled();
    await falla('Ya cambiaste tu precio varias veces.', 'precio');
    expect(screen.queryByTestId('camiones-recargar')).toBeNull();
  });

  it('«No me interesa» la quita y, si era la última, cierra la hoja', async () => {
    abrir();
    fireEvent.click(await screen.findByTestId('camiones-hoja-no-interesa-c1'));
    await waitFor(() => expect(screen.queryByTestId('camiones-hoja')).toBeNull());
    expect(veces('POST', '/c1/no-interesa')).toBe(1);
  });
});

describe('C-CAMIONES-CLASIFICADOS: el flete sin callejones', () => {
  const FLETE = {
    id: 'a1',
    cargaId: 'c1',
    estado: 'aceptado',
    paso: 'entregado',
    queLleva: 'Una sala',
    pesoKg: 5_000,
    recoger: 'Uno',
    entregar: 'Dos',
    dia: '2026-12-28',
    moneda: 'USD',
    cuandoPaga: 'al_entregar',
    pagoCarga: { avisado: false, confirmado: false },
    cliente: 'Ana',
    comisionEstado: 'cobrada',
    cambio: null,
    fotoRecogida: '',
    precio: 18_000,
    comision: 2_700,
    ganancia: 15_300,
  } as unknown as AcuerdoMio;
  const verFletes = async (x: Partial<AcuerdoMio>, faltaSaldo?: string) => {
    fletes = [{ ...FLETE, ...x } as AcuerdoMio];
    render(
      createElement(MisFletes, {
        faltaSaldo,
        alEscribir: vi.fn(),
        alCargas: vi.fn(),
        alRecargar,
      }),
    );
    return screen.findByTestId('camiones-flete-a1');
  };

  it('cuenta un problema en una casilla y lo manda', async () => {
    const f = await verFletes({ paso: 'en_viaje' });
    expect(f.textContent).toContain('Unos 5.000 kg');
    fireEvent.click(screen.getByTestId('camiones-problema-a1'));
    fireEvent.click(screen.getByTestId('camiones-problema-enviar'));
    expect(screen.getByRole('alert').textContent).toContain('Escribe qué pasó');
    fireEvent.change(screen.getByTestId('camiones-problema-texto'), {
      target: { value: 'Se rompió la nevera' },
    });
    fireEvent.click(screen.getByTestId('camiones-problema-enviar'));
    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('POST', '/datos/conductor/camiones/acuerdos/a1/problema', {
        texto: 'Se rompió la nevera',
      }),
    );
    await waitFor(() => expect(screen.queryByTestId('camiones-hoja-problema')).toBeNull());
  });

  it.each(['propuesto', 'cambio_pedido'] as const)(
    'C-CAMIONES-LEVES-ANDROID: con el acuerdo %s todavía no dice «Precio acordado»',
    async (estado) => {
      const cambio = { nota: 'Otro día', precio: null };
      await verFletes({ estado, paso: null, cambio } as unknown as Partial<AcuerdoMio>);
      expect(screen.getByText('Tu precio')).toBeTruthy();
      expect(screen.queryByText('Precio acordado')).toBeNull();
      cleanup();
      await verFletes({ paso: 'contratado' });
      expect(screen.getByText('Precio acordado')).toBeTruthy();
    },
  );

  it('abre los papeles que le dejó el cliente; sin papeles no sale nada', async () => {
    const papel = { id: 'd1', nombre: 'Inventario', tipo: 'application/pdf' };
    await verFletes({ paso: 'contratado', documentos: [papel] });
    fireEvent.click(screen.getByTestId('papel-d1'));
    expect(abrirPapel).toHaveBeenCalledWith(papel);
    cleanup();
    await verFletes({ paso: 'contratado', documentos: [] });
    expect(screen.queryByTestId('papel-d1')).toBeNull();
  });

  it('C-CAMIONES-PERMISOS: «Falta la guía» o «Guía adjunta», y sigue pudiendo recoger', async () => {
    const papel = { id: 'd1', nombre: 'Guía', tipo: 'application/pdf' };
    await verFletes({ paso: 'contratado', tipoCarga: 'plantas', documentos: [] });
    expect(screen.getByTestId('camiones-guia-falta').textContent).toContain('Falta la guía');
    expect(screen.getByTestId('camiones-avanzar-a1')).toBeTruthy();
    cleanup();
    await verFletes({ paso: 'contratado', tipoCarga: 'plantas', documentos: [papel] });
    expect(screen.getByTestId('camiones-guia-adjunta').textContent).toContain('Guía adjunta');
    cleanup();
    await verFletes({ paso: 'contratado', documentos: [] });
    expect(screen.queryByTestId('camiones-guia-falta')).toBeNull();
  });

  it('lo puede llamar por la app desde que lo contratan, y no cuando el servidor dice que no', async () => {
    const llamada = { disponible: true, entrante: null };
    await verFletes({ paso: 'contratado', llamada });
    expect(screen.getByTestId('llamar').getAttribute('data-ruta')).toBe(
      '/datos/camiones/acuerdos/a1/llamada-app',
    );
    cleanup();
    await verFletes({ paso: 'contratado', llamada: { ...llamada, disponible: false } });
    expect(screen.queryByTestId('llamar')).toBeNull();
  });

  it('con su reporte abierto o en disputa lo dice, y ya no ofrece contarlo', async () => {
    await verFletes({ problema: { texto: 'x', de: 'conductor', creadoEn: '' } });
    expect(screen.getByTestId('camiones-problema-estado').textContent).toBe(
      'Recibimos tu reporte. El equipo de soporte te escribe.',
    );
    expect(screen.queryByTestId('camiones-problema-a1')).toBeNull();
    cleanup();
    await verFletes({ enDisputa: true, paso: 'contratado' });
    expect(screen.getByTestId('camiones-problema-estado').textContent).toBe(
      'El equipo de soporte está revisando este flete.',
    );
    expect(screen.queryByTestId('camiones-opciones-a1')).toBeNull();
  });

  it('entregado: «ya te pagó», y califica sin marcar «Pagado»', async () => {
    const f = await verFletes({ clienteDicePagado: true });
    expect(f.textContent).toContain(
      'Ana dice que ya te pagó. Confírmalo cuando lo veas en tu cuenta.',
    );
    expect(screen.getByTestId('camiones-calificar-a1')).toBeTruthy();
    cleanup();
    await verFletes({ miCalificacion: 5, calificacionRecibida: 4 });
    expect(screen.queryByTestId('camiones-calificar-a1')).toBeNull();
    expect(screen.getByTestId('camiones-calificado').textContent).toContain(
      'Le pusiste 5 estrellas a Ana',
    );
    expect(screen.getByTestId('camiones-su-nota').textContent).toBe('Ana te puso 4 estrellas');
  });

  it('el aviso de saldo corto deja recargar en su flete', async () => {
    await verFletes({ estado: 'propuesto', paso: null }, 'a1');
    fireEvent.click(screen.getByTestId('camiones-recargar-corto'));
    expect(alRecargar).toHaveBeenCalled();
  });

  it('al armar un acuerdo dice si ya tiene un flete ese día, y no se lo impide', async () => {
    const formulario = (dia: string) =>
      render(
        createElement(FormularioAcuerdo, {
          cargaId: 'c9',
          cliente: 'Luis',
          moneda: 'USD',
          inicial: {
            queLleva: 'Una nevera',
            recoger: 'Uno A',
            entregar: 'Dos B',
            dia,
            precio: '180',
            cuandoPaga: 'al_entregar',
          } as never,
          cambio: null,
          alEnviar: vi.fn(),
          alRecargar,
        }),
      );
    fletes = [{ ...FLETE, paso: 'contratado', dia: '2099-12-28' } as AcuerdoMio];
    const f = formulario('2099-12-28');
    expect(await screen.findByText('Ya tienes un flete ese día')).toBeTruthy();
    f.unmount();
    formulario('2099-12-29');
    await respirar();
    expect(screen.queryByText('Ya tienes un flete ese día')).toBeNull();
  });

  it('C-CAMIONES-ACUERDO-BOTON: «Enviar acuerdo», el aviso y «Recargar» van fijos, fuera de lo que se desliza', async () => {
    const { ErrorApi } = await import('@tumbite/compartido');
    const caso = (inicial: object) =>
      render(
        createElement(FormularioAcuerdo, {
          cargaId: 'c9',
          cliente: 'Luis',
          moneda: 'USD',
          inicial: {
            queLleva: 'Una nevera',
            recoger: 'Uno A',
            entregar: 'Dos B',
            dia: '2099-12-28',
            precio: '100',
            cuandoPaga: 'al_cargar',
            ...inicial,
          } as never,
          cambio: null,
          alEnviar: vi.fn(),
          alRecargar,
        }),
      );
    const enLoQueSeDesliza = (id: string) =>
      screen.getByTestId('camiones-acuerdo').contains(screen.getByTestId(id));
    const f = caso({});
    await respirar();
    expect(enLoQueSeDesliza('camiones-acuerdo-precio')).toBe(true);
    expect(enLoQueSeDesliza('camiones-acuerdo-enviar')).toBe(false);
    const antes = pedir.getMockImplementation();
    pedir.mockImplementation(async (metodo: string, ruta: string, ...x: unknown[]) => {
      if (metodo === 'POST' && ruta.endsWith('/acuerdo'))
        throw new ErrorApi('Tu saldo no alcanza. Te faltan $15.00', 409, 'saldo');
      return antes?.(metodo, ruta, ...x);
    });
    fireEvent.click(screen.getByTestId('camiones-acuerdo-enviar'));
    await screen.findByTestId('camiones-recargar');
    for (const id of ['camiones-error', 'camiones-recargar', 'camiones-acuerdo-enviar'])
      expect(enLoQueSeDesliza(id)).toBe(false);
    // Mientras escribe, el pie no le quita sitio a la casilla: el botón va al final de la lista.
    act(() => teclado.get('keyboardDidShow')?.({ endCoordinates: { height: 270 } }));
    expect(enLoQueSeDesliza('camiones-acuerdo-enviar')).toBe(true);
    act(() => (teclado.get('keyboardDidHide') as (() => void) | undefined)?.());
    expect(enLoQueSeDesliza('camiones-acuerdo-enviar')).toBe(false);
    f.unmount();
    // Lo que falta puede estar arriba, fuera de la vista: el motivo sale también junto al botón.
    disco.clear();
    caso({ queLleva: '' });
    await respirar();
    fireEvent.click(screen.getByTestId('camiones-acuerdo-enviar'));
    expect(enLoQueSeDesliza('camiones-acuerdo-falta')).toBe(false);
  });

  it('C-CAMIONES-ACUERDO-BOTON: en iPhone, con el teclado abierto la lista no cambia de tamaño', async () => {
    const { Platform } = await import('react-native');
    const antes = Platform.OS;
    Platform.OS = 'ios';
    try {
      render(
        createElement(FormularioAcuerdo, {
          cargaId: 'c9',
          cliente: 'Luis',
          moneda: 'USD',
          inicial: { queLleva: '', recoger: '', entregar: '', dia: '', precio: '' } as never,
          cambio: null,
          alEnviar: vi.fn(),
          alRecargar,
        }),
      );
      await respirar();
      const pie = screen.getByTestId('camiones-acuerdo-pie') as HTMLElement & {
        medir?: (x: unknown) => void;
      };
      act(() => pie.medir?.({ nativeEvent: { layout: { height: 81 } } }));
      act(() => teclado.get('keyboardDidShow')?.({ endCoordinates: { height: 270 } }));
      expect(screen.getByTestId('camiones-acuerdo-hueco').style.height).toBe('81px');
    } finally {
      Platform.OS = antes;
    }
  });
});

describe('C-CAMIONES-CLASIFICADOS: el correo sin confirmar', () => {
  const entrar = () => render(createElement(Camiones, { alSalir: vi.fn(), alRecargar }));
  it('lo invita en una línea y abre ahí mismo la franja que ya existe; confirmado, nada', async () => {
    correoConfirmado = false;
    cargas = { ...cargas, camion: {} as never };
    entrar();
    expect((await screen.findByTestId('camiones-correo')).textContent).toContain(
      'Confirma tu correo',
    );
    expect(await screen.findByTestId('camiones-carga-c1')).toBeTruthy();
    fireEvent.click(screen.getByTestId('camiones-confirmar-correo'));
    expect(screen.getByTestId('aviso-correo')).toBeTruthy();
    // La franja puede tardar o no salir sin internet: la X nunca queda sola.
    expect(screen.queryByTestId('camiones-correo-cerrar')).toBeNull();
    cleanup();
    correoConfirmado = true;
    entrar();
    await respirar();
    expect(screen.queryByTestId('camiones-correo')).toBeNull();
  });

  it('cerrado una vez no vuelve, ni saliendo y entrando de nuevo', async () => {
    correoConfirmado = false;
    cargas = { ...cargas, camion: {} as never };
    entrar();
    fireEvent.click(await screen.findByTestId('camiones-correo-cerrar'));
    expect(screen.queryByTestId('camiones-correo')).toBeNull();
    cleanup();
    entrar();
    expect(await screen.findByTestId('camiones-carga-c1')).toBeTruthy();
    await respirar();
    expect(screen.queryByTestId('camiones-correo')).toBeNull();
    correoConfirmado = true;
  });
});
