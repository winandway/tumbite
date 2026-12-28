// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement, type ReactNode, useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AcuerdoDeCamion, CargaPublicada } from '@tumbite/compartido';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026) — Venezuela, visible desde cualquier país. Las pantallas de
 * verdad del cliente con lo que manda el servidor: de quién es el acuerdo que lo espera, los puntos del
 * mapa al cambiar una carga y los días contados en la hora de la ciudad de recogida.
 */
type P = Record<string, unknown> & { children?: ReactNode };
const { pedir, ir, params, foco } = vi.hoisted(() => ({
  foco: { entrar: () => {}, salir: () => {} },
  pedir: vi.fn(),
  ir: { push: vi.fn(), replace: vi.fn(), dismissTo: vi.fn() },
  params: { valor: {} as Record<string, string> },
}));
vi.mock('expo-router', () => ({
  router: ir,
  useLocalSearchParams: () => params.valor,
  useFocusEffect: (alEntrar: () => () => void) =>
    useEffect(() => {
      foco.entrar = () => {
        foco.salir = alEntrar();
      };
      foco.entrar();
      return () => foco.salir();
    }, [alEntrar]),
}));
vi.mock('react-native', () => {
  const caja = (p: P) => createElement('div', { 'data-testid': p.testID }, p.children);
  return {
    View: caja,
    Image: () => null,
    Platform: { OS: 'android' },
    BackHandler: { addEventListener: () => ({ remove: () => undefined }) },
    ScrollView: caja,
    Pressable: (p: P) =>
      createElement(
        'button',
        { 'data-testid': p.testID, disabled: p.disabled === true, onClick: p.onPress },
        p.children,
      ),
  };
});
vi.mock('../PuntoExacto', () => ({ PuntoExacto: () => null }));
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
    Boton: (p: P) =>
      createElement('button', { 'data-testid': p.testID, onClick: p.alTocar }, p.texto as string),
    Campo: casilla('onChangeText'),
    CampoDireccion: (p: P) =>
      createElement(
        'div',
        {
          'data-testid': `${p.testID as string}-cerca`,
          'data-cerca': JSON.stringify(p.cerca ?? null),
        },
        casilla('cambiar')(p),
      ),
    CampoFecha: casilla('cambiar'),
    CampoHora: casilla('cambiar'),
    Modal: () => null,
    alSalirTelefono: () => () => undefined,
    almacenTelefono: { leer: async () => null, guardar: async () => {}, borrar: async () => {} },
    useFotoPrivada: () => null,
    useSesion: () => ({ api, idioma: 'es', usuario }),
    useSondeo: (leer: () => unknown, _cadaMs: number, activo = true) =>
      useEffect(() => {
        if (activo) void leer();
      }, [leer, activo]),
  };
});
vi.mock('@tumbite/movil/src/LlamadaPorApp', () => ({
  LlamadaPorApp: (p: P) => createElement('i', { 'data-testid': 'llamar', 'data-ruta': p.ruta }),
}));
vi.mock('./elegirDocumentos', () => ({
  elegirDocumentos: vi.fn(),
  subirDocumento: vi.fn(),
  subirFotoDeCarga: vi.fn(),
}));
vi.mock('../ubicacion', () => ({ miUbicacion: async () => null }));
vi.mock('../inicio/HojaAbajo', () => ({ HojaAbajo: () => null }));
vi.mock('./Armazon', () => ({
  PantallaDeCamiones: (p: P) => createElement('main', null, p.children, p.pie as ReactNode),
  Caja: (p: P) => createElement('div', { 'data-testid': p.testID }, p.children),
  EstadoDeCarga: () => null,
  volverDeCamiones: vi.fn(),
}));
import { PantallaCamiones } from './PantallaCamiones';
import { PantallaCarga } from './PantallaCarga';
import { PantallaPublicar } from './PantallaPublicar';
import { type ContratoVivo, PantallaFlete, TarjetaViva } from './TarjetaViva';

const CARGA: CargaPublicada = {
  id: 'g1',
  queLleva: 'Una sala',
  recoger: 'Centro, El Vigía',
  entregar: 'Centro, Valencia',
  dia: '2099-12-28',
  estado: 'abierta',
  ciudad: 'El Vigía',
  zonaId: 'z1',
  camionId: null,
  avisados: 2,
  creadaEn: '2026-12-26 10:00:00',
  zonaHoraria: 'America/Caracas',
};
const ACUERDO: AcuerdoDeCamion = {
  id: 'a1',
  cargaId: 'g1',
  estado: 'propuesto',
  queLleva: 'Una sala',
  recoger: 'A',
  entregar: 'B',
  dia: '2026-12-28',
  zonaHoraria: 'America/Caracas',
  precio: 18_000,
  moneda: 'USD',
  cuandoPaga: 'al_entregar',
  pagoCarga: { avisado: false, confirmado: false },
  paso: null,
  pasos: {},
  pagoAvisado: false,
  fotoRecogida: '',
  conductor: 'Luis',
  cliente: 'Ana',
  camion: 'Camión cava',
};
const DETALLE = {
  carga: CARGA,
  respuestas: [],
  avisado: null,
  acuerdo: null as AcuerdoDeCamion | null,
  acuerdoPorAceptar: null as object | null,
  puntoRecoger: { lat: 8.6, lng: -71.6 },
  puntoEntregar: null as object | null,
  zonaEntregaId: 'valencia' as string | null,
};
const servir = (detalle: object) =>
  pedir.mockImplementation(async (metodo: string, ruta: string) =>
    metodo !== 'GET'
      ? { id: 'g1', ciudadCorregida: null }
      : ruta === '/datos/camiones/ciudades'
        ? { ciudades: [] }
        : ruta.startsWith('/datos/camiones?')
          ? { camiones: [] }
          : detalle,
  );
beforeEach(() => {
  params.valor = { id: 'g1' };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('el acuerdo que espera al cliente lo dice el servidor', () => {
  it('abre el chat de ese conductor aunque otro tenga un acuerdo más nuevo con un cambio pedido', async () => {
    servir({
      ...DETALLE,
      acuerdo: { ...ACUERDO, conductor: 'Pedro', estado: 'cambio_pedido', precio: 21_000 },
      acuerdoPorAceptar: {
        conductorId: 'c1',
        conductor: 'Luis',
        camion: 'Camión cava',
        precio: 18_000,
      },
    });
    render(createElement(PantallaCarga));
    const tarjeta = await screen.findByTestId('camiones-acuerdo-espera');
    expect(tarjeta.textContent).toContain('Luis te mandó el acuerdo');
    expect(tarjeta.textContent).toContain('Camión cava · $180.00');
    fireEvent.click(tarjeta);
    expect(ir.push).toHaveBeenCalledWith({
      pathname: '/haul/chat',
      params: { carga: 'g1', conductor: 'c1', nombre: 'Luis', camion: 'Camión cava' },
    });
  });

  it('si el servidor dice que ninguno lo espera, no sale, aunque haya uno propuesto', async () => {
    servir({ ...DETALLE, acuerdo: ACUERDO });
    render(createElement(PantallaCarga));
    await screen.findByTestId('camiones-carga-resumen');
    expect(screen.queryByTestId('camiones-acuerdo-espera')).toBeNull();
  });
});

describe('C-CAMIONES-LEVES-ANDROID: al volver, la lista de cargas se lee ya', () => {
  it('la que se acaba de cerrar no se queda en pantalla hasta la vuelta siguiente', async () => {
    params.valor = {};
    let cargas = [{ ...CARGA, respuestas: 0 }];
    pedir.mockImplementation(async (_metodo: string, ruta: string) =>
      ruta === '/datos/camiones/cargas/mias'
        ? { cargas }
        : { contratos: [], ciudades: [], camiones: [] },
    );
    render(createElement(PantallaCamiones));
    await screen.findByTestId('camiones-carga-g1');
    act(() => foco.salir());
    cargas = [];
    act(() => foco.entrar());
    await waitFor(() => expect(screen.queryByTestId('camiones-carga-g1')).toBeNull());
  });

  it('al aceptar en el chat, la carga de debajo se lee al llegar y no pide aceptar otra vez', async () => {
    params.valor = { id: 'g1' };
    servir({ ...DETALLE, acuerdo: ACUERDO, acuerdoPorAceptar: { ...ACUERDO, conductorId: 'c1' } });
    render(createElement(PantallaCarga));
    await screen.findByTestId('camiones-acuerdo-espera');
    act(() => foco.salir());
    servir(DETALLE);
    act(() => foco.entrar());
    await waitFor(() => expect(screen.queryByTestId('camiones-acuerdo-espera')).toBeNull());
  });

  it('del chat se vuelve a la carga que ya estaba abierta, sin apilar otra igual', () => {
    const chat = readFileSync(join(__dirname, 'PantallaChat.tsx'), 'utf8');
    expect(chat).not.toContain('router.replace(');
    expect(chat.split('router.dismissTo(`/haul/${carga}`)')).toHaveLength(3);
  });
});

describe('al cambiar una carga, los puntos y la ciudad de entrega salen del servidor', () => {
  const guardar = async (cambios: Record<string, string>) => {
    params.valor = { cambiar: 'g1' };
    render(createElement(PantallaPublicar));
    await screen.findByTestId('camiones-enviar-carga');
    const filas: Record<string, string> = {
      'camiones-que-llevas': 'que',
      'camiones-recoger': 'recoger',
      'camiones-entregar': 'entregar',
    };
    for (const [casilla, value] of Object.entries(cambios)) {
      fireEvent.click(screen.getByTestId(`camiones-fila-${filas[casilla]}`));
      fireEvent.change(screen.getByTestId(casilla), { target: { value } });
      fireEvent.click(
        screen.queryByTestId('camiones-siguiente') ?? screen.getByTestId('camiones-sin-marcar'),
      );
    }
    fireEvent.click(screen.getByTestId('camiones-enviar-carga'));
    await waitFor(() => expect(ir.dismissTo).toHaveBeenCalled());
    const llamada = pedir.mock.calls.find(([metodo]) => metodo === 'PUT');
    expect(llamada?.[1]).toBe('/datos/camiones/cargas/g1');
    return llamada?.[2] as Record<string, unknown>;
  };

  it('en un teléfono que no la publicó no se pierden', async () => {
    servir(DETALLE);
    const datos = await guardar({ 'camiones-que-llevas': 'Una sala y una nevera' });
    expect(datos).toMatchObject({ recogerLat: 8.6, recogerLng: -71.6, zonaEntregaId: 'valencia' });
    expect(datos).not.toHaveProperty('entregarLat');
  });

  it('con otro destino no viajan ni el punto ni la ciudad de antes', async () => {
    servir({ ...DETALLE, puntoEntregar: { lat: 10.2, lng: -68 } });
    const datos = await guardar({ 'camiones-entregar': 'Barquisimeto' });
    expect(datos).toMatchObject({ entregar: 'Barquisimeto', recogerLat: 8.6 });
    expect(datos).not.toHaveProperty('entregarLat');
    expect(datos).not.toHaveProperty('zonaEntregaId');
  });
});

describe('C-CAMIONES-CERCA-DE-LA-CIUDAD: las direcciones se buscan en la ciudad del flete', () => {
  const cerca = (casilla: string) =>
    JSON.parse(screen.getByTestId(`${casilla}-cerca`).getAttribute('data-cerca') ?? 'null');
  const elVigia = { id: 'z1', nombre: 'El Vigía', pais: 'VE', lat: 8.6219, lng: -71.6506 };

  it('sin punto de recogida, las dos casillas buscan cerca de la ciudad elegida', async () => {
    params.valor = { zona: 'z1' };
    servir(DETALLE);
    const antes = pedir.getMockImplementation();
    pedir.mockImplementation(async (metodo: string, ruta: string) =>
      ruta === '/datos/camiones/ciudades' ? { ciudades: [elVigia] } : antes?.(metodo, ruta),
    );
    render(createElement(PantallaPublicar));
    const centro = { lat: 8.6219, lng: -71.6506 };
    await screen.findByTestId('camiones-que-llevas');
    fireEvent.change(screen.getByTestId('camiones-que-llevas'), { target: { value: 'Una sala' } });
    fireEvent.click(screen.getByTestId('camiones-siguiente'));
    for (const punta of ['recoger', 'entregar']) {
      await waitFor(() => expect(cerca(`camiones-${punta}`)).toEqual(centro));
      fireEvent.change(screen.getByTestId(`camiones-${punta}`), { target: { value: 'Un sitio' } });
      fireEvent.click(screen.getByTestId('camiones-sin-marcar'));
    }
  });

  it('con la recogida ya marcada, la entrega se busca cerca de ella', async () => {
    params.valor = { cambiar: 'g1' };
    servir(DETALLE);
    render(createElement(PantallaPublicar));
    fireEvent.click(await screen.findByTestId('camiones-fila-entregar'));
    await waitFor(() => expect(cerca('camiones-entregar')).toEqual({ lat: 8.6, lng: -71.6 }));
  });
});

describe('C-CAMIONES-DICE-VENEZUELA: quien está fuera lo lee arriba', () => {
  const una = { id: 'z1', nombre: 'El Vigía', pais: 'VE', lat: 8.6, lng: -71.6 };
  const otra = { id: 'z2', nombre: 'Valencia', pais: 'VE', lat: 10.1, lng: -68 };
  it.each([
    ['fuera, directo a una ciudad', true, [una], 'camiones-publica'],
    ['fuera, al elegir la ciudad', true, [una, otra], 'camiones-elegir-ciudad'],
    ['en Venezuela, directo a su ciudad', false, [una], 'camiones-publica'],
  ])('%s', async (_, desdeFuera, ciudades, pantalla) => {
    params.valor = {};
    pedir.mockImplementation(async (__: string, ruta: string) =>
      ruta === '/datos/camiones/ciudades'
        ? { desdeFuera, ciudades }
        : { camiones: [], cargas: [], contratos: [], zona: null },
    );
    render(createElement(PantallaCamiones));
    await screen.findByTestId(pantalla);
    expect(screen.queryByTestId('camiones-en-venezuela')?.textContent ?? null).toBe(
      desdeFuera ? 'Los camiones están en Venezuela. Contrata el tuyo desde donde estés.' : null,
    );
  });
});

describe('C-CAMIONES-LEVES-ANDROID: la hilera de ciudades empieza por la elegida', () => {
  it('la elegida va de primera y no falta ninguna; al tocar otra, esa pasa adelante', async () => {
    const ciudades = ['Acarigua', 'Caracas', 'Valencia'].map((nombre) => ({
      id: `z-${nombre}`,
      nombre,
      pais: 'VE',
      lat: 10,
      lng: -68,
    }));
    params.valor = { zona: 'z-Valencia' };
    pedir.mockImplementation(async (_: string, ruta: string) =>
      ruta === '/datos/camiones/ciudades'
        ? { desdeFuera: false, ciudades }
        : { camiones: [], cargas: [], contratos: [], zona: null },
    );
    render(createElement(PantallaCamiones));
    const hilera = () =>
      [...screen.getByTestId('camiones-cambiar-ciudad').children].map((x) => x.textContent);
    await screen.findByTestId('camiones-cambiar-ciudad');
    expect(hilera()).toEqual(['Valencia', 'Acarigua', 'Caracas']);
    const antes = screen.getByTestId('camiones-cambiar-ciudad');
    fireEvent.click(screen.getByTestId('camiones-chip-z-Caracas'));
    await waitFor(() => expect(hilera()).toEqual(['Caracas', 'Acarigua', 'Valencia']));
    // La hilera es nueva: vuelve al principio, donde está la elegida.
    expect(screen.getByTestId('camiones-cambiar-ciudad')).not.toBe(antes);
  });
});

describe('C-CAMIONES-DICE-VENEZUELA: el banner del inicio', () => {
  it('recibe del servidor si la persona está fuera', () => {
    const inicio = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
    expect(inicio).toMatch(
      /const camionesDesdeFuera = Boolean\(servicios\?\.camiones\?\.desdeFuera\);/,
    );
    expect(inicio).toMatch(/bannerDeCamiones\(idioma, camionesDesdeFuera\)/);
    expect(inicio).not.toMatch(/bannerDeCamiones\(idioma\)/);
  });
});

describe('los días que faltan se cuentan en la hora de la ciudad de recogida', () => {
  const contrato: ContratoVivo = {
    ...ACUERDO,
    estado: 'aceptado',
    paso: 'contratado',
    // Kiritimati va catorce horas adelante de UTC: ningún teléfono de prueba está en ese día.
    zonaHoraria: 'Pacific/Kiritimati',
    conductorId: 'c1',
    pagoMovil: null,
    calificado: false,
  };
  it.each([
    ['la tarjeta del inicio', () => createElement(TarjetaViva, { contrato, idioma: 'es' })],
    [
      '«Tu camión»',
      () => createElement(PantallaFlete, { contrato, idioma: 'es', alCambiar: () => undefined }),
    ],
  ])('%s', (_, pintar) => {
    // En UTC y en América es 26; allá ya es 27: falta un día, no dos.
    vi.useFakeTimers({ now: new Date('2026-12-26T12:00:00Z') });
    render(pintar());
    expect(screen.getByTestId('camiones-dias').textContent).toContain('Falta 1 día para el viaje');
  });

  it.each([
    ['al_cargar', 'Pagas $100.00 mañana, cuando José recoja tu carga.', 'marque que recogió'],
    [
      'mitad',
      'Pagas $50.00 mañana, cuando José recoja tu carga, y $50.00 cuando la entregue.',
      'marque que recogió',
    ],
    ['al_entregar', 'Pagas $100.00 cuando José entregue tu carga.', 'marque que entregó'],
  ] as const)(
    'C-CAMIONES-CUANDO-PAGA: recién contratado (%s) ya dice cuánto, cuándo, cómo y qué falta',
    (cuandoPaga, cuanto, falta) => {
      vi.useFakeTimers({ now: new Date('2026-12-26T12:00:00Z') });
      const c = { ...contrato, conductor: 'José', precio: 10000, cuandoPaga, desdeFuera: true };
      render(
        createElement(PantallaFlete, { contrato: c, idioma: 'es', alCambiar: () => undefined }),
      );
      const tarjeta = screen.getByTestId('camiones-lo-que-vas-a-pagar').textContent;
      for (const x of [cuanto, falta, '«Ya pagué»', 'pago móvil', 'un familiar allá'])
        expect(tarjeta).toContain(x);
      // Lo explica; el botón sale cuando toca pagar.
      expect(screen.queryByTestId('camiones-ya-pague')).toBeNull();
    },
  );
});
