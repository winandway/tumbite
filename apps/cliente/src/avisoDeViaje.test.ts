// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type ReactNode, createElement, useEffect } from 'react';
import { ErrorApi } from '@tumbite/compartido';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Viaje from './app/ride';
import ViajeSoloViajes from './app-viajes/ride';
import { AbrirAvisos } from './AbrirAvisos';
import { AbrirAvisosViajes } from './soloViajes/AbrirAvisosViajes';
import { rutaDelViaje } from './viajes/rutaDelViaje';
import { comoMostrarEnPrimerPlano } from '../../../packages/movil/src/avisosPrimerPlanoRegla';

/**
 * C-LLAMADA-WEB (27 dic 2026, visto por Richard en su iPhone) — todos los países. Tocar el aviso de una
 * llamada ya terminada abría «pedir Moto». La pantalla del viaje, los textos y la pieza de la llamada
 * son los reales; el formulario y el viaje en curso, de mentira.
 */
type P = Record<string, unknown> & { children?: ReactNode };
const h = vi.hoisted(() => ({
  api: { pedir: vi.fn() },
  params: {} as Record<string, string>,
  solo: false,
  idioma: 'es',
  tocar: (() => undefined) as (d: Record<string, unknown>) => void,
  router: {
    push: vi.fn(),
    navigate: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    canGoBack: () => true,
  },
}));
const caja = (p: P) => createElement('div', { 'data-testid': p.testID }, p.children);
const boton = (p: P) =>
  createElement(
    'button',
    { 'data-testid': p.testID, onClick: p.alTocar as () => void },
    String(p.texto),
  );
vi.mock('react-native', () => ({
  View: (p: P) => createElement('div', { 'data-testid': p.testID }, p.children),
  ScrollView: (p: P) => createElement('div', null, p.children),
  ActivityIndicator: () => null,
  BackHandler: { addEventListener: () => ({ remove: () => undefined }) },
  Platform: { OS: 'web' },
}));
vi.mock('react-native-safe-area-context', () => ({
  SafeAreaView: (p: P) => caja(p),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock('expo-router', () => ({ router: h.router, useLocalSearchParams: () => h.params }));
const sesion = () => ({ api: h.api, idioma: h.idioma, usuario: { id: 'u1' } });
vi.mock('../../../packages/movil/src/sesion', () => ({ useSesion: () => sesion() }));
vi.mock('../../../packages/movil/src/diseno', () => ({
  Text: (p: P) => createElement('span', { 'data-testid': p.testID }, p.children),
}));
vi.mock('../../../packages/movil/src/ui', () => ({ C: {}, Boton: (p: P) => boton(p) }));
vi.mock('@tumbite/movil', () => ({
  C: {},
  TEXTOS_MOVIL: { es: { volver: 'Volver' }, en: { volver: 'Back' } },
  almacenTelefono: { guardar: () => undefined },
  useSesion: () => sesion(),
  useSondeo: (fn: () => unknown) => useEffect(() => void fn(), [fn]),
  useAvisosPrimerPlano: () => undefined,
  useToqueAviso: (f: (d: Record<string, unknown>) => void) => {
    h.tocar = f;
  },
  Boton: (p: P) => boton(p),
  EstadoVacio: (p: P) =>
    createElement('div', null, createElement('h2', null, String(p.titulo)), p.accion as ReactNode),
}));
vi.mock('./ConCuenta', () => ({ conCuenta: (x: unknown) => x }));
vi.mock('./variante', () => ({
  get SOLO_VIAJES() {
    return h.solo;
  },
}));
vi.mock('./comida/piezas', () => ({
  ANCHO_MAX: 1,
  Encabezado: (p: P) => createElement('h1', null, String(p.titulo)),
}));
vi.mock('./viajes/PedirMoto', () => ({
  PedirMoto: (p: P) => createElement('p', { 'data-testid': 'formulario' }, String(p.servicio)),
}));
vi.mock('./viajes/ViajeEnCurso', () => ({
  ViajeEnCurso: (p: P) =>
    createElement(
      'div',
      { 'data-testid': 'viaje', 'data-llamar': String(p.volverALlamar) },
      createElement(
        'button',
        { 'data-testid': 'otra-vez', onClick: p.alTerminar as () => void },
        'otra vez',
      ),
    ),
}));
vi.mock('./viajes/PreguntaVasEnElViaje', () => ({ PreguntaVasEnElViaje: () => null }));
vi.mock('./viajes/Seguridad', () => ({
  ContactosConfianza: () => null,
  PreguntaTodoBien: () => null,
}));
vi.mock('./viajes/MisViajes', () => ({ MisViajes: () => null }));
vi.mock('./viajes/useUbicacionConRegalo', () => ({ useUbicacionConRegalo: () => undefined }));
vi.mock('./one/EntradaOne', () => ({ EntradaOne: () => null }));

const V = 'viaje-0001';
const L = 'llamada-0001';
const AVISO = { tipo: 'viaje', viajeId: V, llamadaApp: L };
const vivo = {
  id: V,
  estado: 'asignado',
  servicio: 'carro',
  origen: { direccion: 'A', lat: 1, lng: 1 },
  destino: { direccion: 'B', lat: 1.1, lng: 1.1 },
  llamadaApp: { disponible: true, entrante: null, telefonoOtro: null, numerosVisibles: false },
};
const sinRed = new ErrorApi('sin red', 0);
const noEsta = new ErrorApi('Ese viaje no existe.', 404);

const pausa = () => act(async () => void (await new Promise((r) => setTimeout(r, 15))));
const servidor = (viaje: object | Error | null, llamada: string | Error = 'terminada') =>
  h.api.pedir.mockImplementation((_m: string, ruta: string) => {
    const r = ruta.endsWith(`/llamada-app/${L}`)
      ? llamada instanceof Error
        ? llamada
        : { estado: llamada }
      : ruta.startsWith('/datos/pregunta-corta')
        ? { activa: false, sello: null, cadaMs: 4000, completoCadaMs: 60000 }
        : viaje instanceof Error
          ? viaje
          : { viaje, deudaPendiente: null };
    return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
  });
const pantalla = () => createElement((h.solo ? ViajeSoloViajes : Viaje) as () => ReactNode);
const abrir = async (params: Record<string, string>) => {
  h.params = params;
  const v = render(pantalla());
  await pausa();
  return v;
};
const delAviso = () => rutaDelViaje(AVISO)!.params as unknown as Record<string, string>;
const hay = (id: string) => screen.queryByTestId(id) !== null;
const cabecera = () => document.querySelector('h1')?.textContent;
const tocar = async (id: string) => {
  fireEvent.click(screen.getByTestId(id));
  await pausa();
};

beforeEach(() => {
  h.solo = false;
  h.idioma = 'es';
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe.each([
  ['Divoox', false],
  ['iPhone, solo viajes', true],
] as [string, boolean][])('C-LLAMADA-WEB · el aviso abre su viaje (%s)', (_n, solo) => {
  beforeEach(() => {
    h.solo = solo;
  });

  it('llamada terminada con el viaje vivo: lo dice, y «Volver a llamar» llama', async () => {
    servidor(vivo);
    await abrir(delAviso());
    expect(hay('viaje')).toBe(true);
    expect(cabecera()).toBe('Carro');
    expect(screen.getByTestId('llamada-tocada-titulo').textContent).toBe('Esta llamada ya terminó');
    await tocar('llamada-tocada-volver');
    expect(screen.getByTestId('viaje').getAttribute('data-llamar')).toBe('1');
    expect(hay('llamada-tocada')).toBe(false);
  });

  it('llamada terminada con el viaje cerrado: «Entendido»', async () => {
    servidor({ ...vivo, estado: 'terminado' });
    await abrir(delAviso());
    expect(hay('llamada-tocada-volver')).toBe(false);
    expect(screen.getByTestId('llamada-tocada-cerrar').textContent).toBe('Entendido');
  });

  it('la llamada sigue sonando: solo el viaje, sin aviso encima', async () => {
    servidor(vivo, 'llamando');
    await abrir(delAviso());
    expect(hay('viaje')).toBe(true);
    expect(hay('llamada-tocada')).toBe(false);
  });

  it('404: lo dice y lleva a Mis viajes, nunca al formulario', async () => {
    servidor(noEsta);
    await abrir(delAviso());
    expect(hay('formulario')).toBe(false);
    expect(document.querySelector('h2')?.textContent).toBe('No encontramos ese viaje');
    await tocar('viaje-del-aviso-mis-viajes');
    expect(h.router.replace).toHaveBeenCalledWith('/rides');
  });

  it('sin señal: lo dice, y «Reintentar» abre el viaje', async () => {
    servidor(sinRed, sinRed);
    await abrir(delAviso());
    expect(hay('formulario')).toBe(false);
    expect(document.querySelector('h2')?.textContent).toBe('No hay señal');
    servidor(vivo);
    await tocar('viaje-del-aviso-reintentar');
    expect(hay('viaje')).toBe(true);
  });

  it('mientras carga: cargando, con una cabecera que no dice «Moto»', async () => {
    h.api.pedir.mockReturnValue(new Promise(() => undefined));
    await abrir(delAviso());
    expect(hay('viaje-del-aviso-cargando')).toBe(true);
    expect(hay('formulario')).toBe(false);
    expect(cabecera()).toBe('Tu viaje');
  });

  it('sin venir de un aviso, pedir queda igual, también sin señal', async () => {
    for (const r of [null, sinRed]) {
      servidor(r);
      const v = await abrir({ servicio: 'carro' });
      expect(screen.getByTestId('formulario').textContent).toBe('carro');
      expect(cabecera()).toBe('Carro');
      v.unmount();
    }
  });

  it('«Pedir otra vez» desde el aviso abre el servicio de ESE viaje', async () => {
    servidor({ ...vivo, estado: 'terminado' });
    await abrir(delAviso());
    await tocar('otra-vez');
    expect(h.router.replace).toHaveBeenCalledWith({
      pathname: '/ride',
      params: { servicio: 'carro' },
    });
    cleanup();
    servidor({ ...vivo, servicio: 'moto', estado: 'terminado' });
    await abrir(delAviso());
    servidor(null);
    await tocar('otra-vez');
    expect(screen.getByTestId('formulario').textContent).toBe('moto');
  });
});

describe('C-LLAMADA-WEB · otros casos', () => {
  it('un fallo del servidor y un id sin forma de id tampoco caen en el formulario', async () => {
    servidor(new ErrorApi('ups', 500));
    await abrir(delAviso());
    expect(document.querySelector('h2')?.textContent).toBe('No pudimos abrir tu viaje');
    cleanup();
    servidor(null);
    await abrir({ viaje: '../x' });
    expect(document.querySelector('h2')?.textContent).toBe('No encontramos ese viaje');
    expect(hay('formulario')).toBe(false);
  });

  it('el aviso tocado con el formulario abierto trae su viaje, sin perder la pantalla', async () => {
    servidor(null);
    const v = await abrir({ servicio: 'moto' });
    expect(hay('formulario')).toBe(true);
    servidor(vivo);
    h.params = delAviso();
    v.rerender(pantalla());
    await pausa();
    expect(hay('viaje')).toBe(true);
    expect(screen.getByTestId('llamada-tocada-titulo').textContent).toBe('Esta llamada ya terminó');
  });

  it('en inglés', async () => {
    h.idioma = 'en';
    servidor(noEsta);
    await abrir(delAviso());
    expect(document.querySelector('h2')?.textContent).toBe('We couldn’t find that ride');
    expect(cabecera()).toBe('Your ride');
  });

  // C-LLAMADA-SUENA: el aviso tocado ya sonó; el timbre de la app no se suma, en las dos variantes.
  it.each([
    ['Divoox', AbrirAvisos],
    ['iPhone, solo viajes', AbrirAvisosViajes],
  ])('tocar el aviso calla esa llamada, y solo esa (%s)', (nombre, pieza) => {
    const datos = { ...AVISO, llamadaApp: `llamada-${nombre.length}-0002` };
    const suena = (llamadaApp: string) =>
      comoMostrarEnPrimerPlano({ ...datos, llamadaApp }).comportamiento.shouldPlaySound;
    render(createElement(pieza));
    expect(suena(datos.llamadaApp)).toBe(true);
    h.tocar(datos);
    expect(suena(datos.llamadaApp)).toBe(false);
    expect(suena('otra-llamada-0003')).toBe(true);
  });

  it('el aviso de la llamada no apila otro viaje igual; los demás avisos, como siempre', () => {
    for (const pieza of [AbrirAvisos, AbrirAvisosViajes]) {
      render(createElement(pieza));
      h.tocar(AVISO);
      expect(h.router.navigate).toHaveBeenCalledTimes(1);
      expect(h.router.navigate.mock.calls[0]?.[0]).toMatchObject({
        params: { viaje: V, llamada: L },
      });
      expect(h.router.push).not.toHaveBeenCalled();
      h.tocar({ tipo: 'viaje', viajeId: V, servicio: 'carro' });
      expect(h.router.push).toHaveBeenCalledTimes(1);
      cleanup();
      vi.clearAllMocks();
    }
  });
});
