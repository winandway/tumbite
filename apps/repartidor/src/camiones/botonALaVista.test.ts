// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type ReactNode, type Ref, createElement, useImperativeHandle, useRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-CAMIONES-LEVES-ANDROID (27 dic 2026) — Venezuela. Las pantallas de verdad con el teclado abierto:
 * «Enviar mi precio» queda a la vista aunque la ganancia lo empuje. Aquí las piezas se comportan como en
 * el navegador: avisan si cambian de TAMAÑO, nunca si solo cambian de sitio.
 */
type P = Record<string, unknown> & { children?: ReactNode; ref?: Ref<unknown> };
type Nodo = HTMLElement & { p?: P };
const { teclado, cerrado, pedir, bajar, enfocar, quitar, escogida, sistema, lengua } = vi.hoisted(
  () => ({
    teclado: new Set<(e: unknown) => void>(),
    cerrado: new Set<() => void>(),
    pedir: vi.fn(),
    bajar: vi.fn(),
    enfocar: vi.fn(),
    quitar: vi.fn(),
    escogida: { si: false },
    sistema: { OS: 'android' },
    lengua: { es: 'es' },
  }),
);
vi.mock('react-native', () => {
  /** Dónde termina: el botón, más abajo cuando ya salió la ganancia; lo demás, sobre las pestañas. */
  const termina = (n: Nodo | null) =>
    n?.lastElementChild?.getAttribute('data-testid')?.includes('enviar')
      ? document.querySelector('[data-testid="camiones-ganancia-monto"]')
        ? 590
        : 380
      : 826;
  const pieza = (fija?: number) =>
    function Pieza(p: P) {
      const nodo = useRef<Nodo | null>(null);
      useImperativeHandle(p.ref, () => ({
        measureInWindow: (f: (...n: number[]) => void) =>
          f(0, 0, 411, fija ?? termina(nodo.current)),
        scrollTo: bajar,
        scrollToEnd: () => undefined,
      }));
      return createElement(
        'div',
        {
          'data-testid': p.testID,
          // La caja de una casilla: así se encuentra lo que se pone encima.
          'data-caja': p.collapsable === false ? '' : undefined,
          ref: (n: Nodo | null) => {
            if (n) nodo.current = n;
            if (n) n.p = p;
          },
        },
        p.children,
      );
    };
  return {
    useWindowDimensions: () => ({ height: 914, fontScale: 1 }),
    Platform: sistema,
    Keyboard: {
      addListener: (n: string, f: never) => {
        const grupo = n === 'keyboardDidShow' ? teclado : cerrado;
        grupo.add(f);
        return { remove: () => grupo.delete(f) };
      },
    },
    View: pieza(),
    ScrollView: pieza(450),
    Pressable: pieza(),
    TextInput: (p: P) => {
      useImperativeHandle(p.ref, () => ({
        focus: enfocar,
        blur: quitar,
        isFocused: () => escogida.si,
      }));
      return createElement('textarea', { 'data-testid': p.testID, readOnly: true });
    },
  };
});
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
vi.mock('@tumbite/movil', async () => {
  const { useEffect } = await import('react');
  const pieza = (p: P) =>
    createElement(
      'div',
      {
        'data-testid': p.testID,
        'data-monto': p.monto as string,
        'data-etiqueta': p.etiqueta as string,
        ref: (n: Nodo | null) => {
          if (n) n.p = p;
        },
      },
      (p.texto as string) ?? p.children,
    );
  const api = { pedir };
  const usuario = { id: 'u1' };
  const piezas: Record<string, unknown> = {
    useSesion: () => ({ api, idioma: lengua.es, usuario }),
    almacenTelefono: {
      leer: () => Promise.resolve(null),
      guardar: () => Promise.resolve(),
      borrar: () => Promise.resolve(),
    },
    alSalirTelefono: () => () => undefined,
    useSondeo: (f: () => unknown) => useEffect(() => void f(), [f]),
    mensajeError: (x: unknown) => String(x),
    COLOR: { exito: 'VERDE' },
    Campo: (p: P) => {
      useImperativeHandle(p.ref, () => ({
        focus: enfocar,
        blur: quitar,
        isFocused: () => escogida.si,
      }));
      return createElement('input', {
        'data-testid': p.testID,
        value: p.value,
        onFocus: p.onFocus,
        onBlur: p.onBlur,
        onChange: (x: { target: { value: string } }) =>
          (p.onChangeText as (v: string) => void)(x.target.value),
      });
    },
  };
  return new Proxy(piezas, {
    has: () => true,
    get: (o, k) =>
      typeof k !== 'string' || k === 'then'
        ? undefined
        : (o[k] ??
          (/^[A-Z][a-z]/.test(k)
            ? pieza
            : new Proxy({}, { get: (_, c) => (c === Symbol.toPrimitive ? () => '' : undefined) }))),
  });
});
vi.mock('./FormularioAcuerdo', () => ({ FormularioAcuerdo: () => null }));
import { CargasPublicadas } from './CargasPublicadas';
import { ChatCarga } from './ChatCarga';
import { CuerpoHojaCargas } from './HojaCargas';

const CARGA = {
  id: 'c1',
  queLleva: 'Una nevera',
  recoger: 'Avenida Uno',
  entregar: 'Avenida Dos',
  dia: '2026-12-28',
  ciudad: 'Valencia',
  cliente: 'Ana',
  paraMi: false,
  moneda: 'USD',
  creadaEn: '',
  sinLeer: 0,
  miRespuesta: null,
};
const datos = { abierto: true, camion: {}, cargas: [CARGA], perdidas: [] };
const nada = () => undefined;
const espera = (ms = 120) => act(() => new Promise((r) => setTimeout(r, ms)));
const abreTeclado = () =>
  act(() => teclado.forEach((f) => f({ endCoordinates: { height: 270, screenY: 450 } })));
/** Las piezas que envuelven a esta, de adentro hacia afuera. */
const envolturas = (id: string) => {
  const lista: P[] = [];
  for (let n: Nodo | null = screen.getByTestId(id); n; n = n.parentElement)
    if (n.p) lista.push(n.p);
  return lista;
};
const seEncoge = (id: string) =>
  envolturas(id).some((p) => (p.style as { paddingBottom?: number })?.paddingBottom === 376);

beforeEach(() => {
  cleanup();
  bajar.mockClear();
  enfocar.mockClear();
  quitar.mockClear();
  escogida.si = false;
  sistema.OS = 'android';
  lengua.es = 'es';
  pedir
    .mockReset()
    .mockImplementation(async (_m: string, ruta: string) =>
      ruta.includes('/reparto')
        ? { moneda: 'USD', precio: 18_000, comision: 2_700, ganancia: 15_300 }
        : ruta.endsWith('/chat')
          ? { cliente: 'Ana', bloqueaste: false, acuerdo: null, carga: CARGA, mensajes: [] }
          : {},
    );
});

const PANTALLAS = [
  [
    'la lista de cargas',
    'camiones-precio-c1',
    () =>
      createElement(CargasPublicadas, {
        datos,
        camiones: [],
        fallo: null,
        recargar: async () => true,
        alEscribir: nada,
        alAviso: nada,
      } as never),
  ],
  [
    'la hoja «Cargas para tu camión»',
    'camiones-hoja-precio-c1',
    () =>
      createElement(CuerpoHojaCargas, {
        uid: 'u1',
        datos,
        camiones: [],
        alQuitar: nada,
        alContestar: nada,
        alCerrar: nada,
        alRecargar: nada,
      } as never),
  ],
] as const;

const chat = () =>
  createElement(ChatCarga, {
    cargaId: 'c1',
    moneda: 'USD',
    miPrecio: null,
    enAcuerdo: false,
    alAcuerdo: nada,
    alCambiar: nada,
    alVerFlete: nada,
    alRecargar: nada,
  } as never);
const medir = (id: string) =>
  act(() => envolturas(id).forEach((p) => (p.onLayout as (() => void) | undefined)?.()));

describe('C-CAMIONES-LEVES-ANDROID: el teclado no tapa lo que hay que tocar', () => {
  it.each(PANTALLAS)(
    '%s: al salir la ganancia baja hasta ver «Enviar mi precio»',
    async (_n, id, pantalla) => {
      render(pantalla());
      await espera(20);
      const casilla = screen.getByTestId(id);
      fireEvent.focus(casilla);
      abreTeclado();
      await espera();
      expect(bajar).not.toHaveBeenCalled();
      fireEvent.change(casilla, { target: { value: '180' } });
      await screen.findByTestId('camiones-ganancia-monto', {}, { timeout: 3_000 });
      bajar.mockClear();
      // Como el navegador: solo avisan las que crecieron, que son las que tienen la ganancia dentro.
      act(() => {
        const crecieron = envolturas('camiones-ganancia-monto');
        for (const p of crecieron)
          if (!('scrollEventThrottle' in p)) (p.onLayout as (() => void) | undefined)?.();
      });
      await espera();
      expect(bajar.mock.calls).toEqual([[{ y: 152, animated: true }]]);
    },
  );

  it.each(PANTALLAS)(
    '%s: con el teclado abierto, el precio escrito va pegado encima de «Enviar mi precio»',
    async (_n, id, pantalla) => {
      render(pantalla());
      await espera(20);
      const casilla = screen.getByTestId(id);
      fireEvent.focus(casilla);
      fireEvent.change(casilla, { target: { value: '180' } });
      expect(screen.queryByTestId('camiones-precio-a-la-vista')).toBeNull();
      abreTeclado();
      const renglon = screen.getByTestId('camiones-precio-a-la-vista');
      // En la misma caja que el botón: la que la lista deja a la vista entera.
      expect(renglon.parentElement?.lastElementChild?.getAttribute('data-testid')).toMatch(
        /enviar/,
      );
      const fila = (renglon.firstElementChild as Nodo | null)?.dataset;
      expect(fila?.monto).toBe('$180.00');
      act(() => cerrado.forEach((f) => f()));
      expect(screen.queryByTestId('camiones-precio-a-la-vista')).toBeNull();
    },
  );

  it.each(
    PANTALLAS.flatMap(([n, id, p]) => [
      [n, 'es', 'Ganas', id, p] as const,
      [n, 'en', 'You earn', id, p] as const,
    ]),
  )(
    '%s (%s): lo que gana va en verde junto al botón, y nunca el de un precio anterior',
    async (_n, es, etiqueta, id, pantalla) => {
      lengua.es = es;
      render(pantalla());
      await espera(20);
      const casilla = screen.getByTestId(id);
      fireEvent.focus(casilla);
      abreTeclado();
      fireEvent.change(casilla, { target: { value: '180' } });
      const gana = (await screen.findByTestId(
        'camiones-ganancia-a-la-vista',
        {},
        { timeout: 3_000 },
      )) as Nodo;
      // En la caja del botón, que la lista siempre deja entera a la vista: ninguna cabecera la tapa.
      expect(
        gana.parentElement?.parentElement?.lastElementChild?.getAttribute('data-testid'),
      ).toMatch(/enviar/);
      expect(gana.dataset.etiqueta).toBe(etiqueta);
      expect(gana.dataset.monto).toBe('$153.00');
      expect(JSON.stringify(gana.p?.estiloMonto)).toContain('VERDE');
      fireEvent.change(casilla, { target: { value: '1800' } });
      expect(screen.queryByTestId('camiones-ganancia-a-la-vista')).toBeNull();
    },
  );

  it.each(PANTALLAS)(
    '%s: con la comisión por confirmar no anuncia ganancia junto al botón',
    async (_n, id, pantalla) => {
      pedir.mockImplementation(async (_m: string, ruta: string) =>
        ruta.includes('/reparto')
          ? {
              moneda: 'USD',
              precio: 18_000,
              comision: 0,
              ganancia: 18_000,
              comisionPorConfirmar: true,
            }
          : {},
      );
      render(pantalla());
      await espera(20);
      const casilla = screen.getByTestId(id);
      fireEvent.focus(casilla);
      abreTeclado();
      fireEvent.change(casilla, { target: { value: '180' } });
      await screen.findByTestId('camiones-ganancia-por-confirmar', {}, { timeout: 3_000 });
      expect(screen.getByTestId('camiones-precio-a-la-vista')).toBeTruthy();
      expect(screen.queryByTestId('camiones-ganancia-a-la-vista')).toBeNull();
    },
  );

  const DOS = {
    ...datos,
    cargas: ['c1', 'c2'].map((id) => ({
      ...CARGA,
      id,
      venceEn: '2026-12-28T12:00:00Z',
      zonaHoraria: 'America/Caracas',
    })),
  };
  it.each([
    [PANTALLAS[0][0], 'camiones-precio-', 'es', 'Tu precio'],
    [PANTALLAS[1][0], 'camiones-hoja-precio-', 'es', 'Tu precio'],
    [PANTALLAS[0][0], 'camiones-precio-', 'en', 'Your price'],
    [PANTALLAS[1][0], 'camiones-hoja-precio-', 'en', 'Your price'],
  ])(
    '%s (%s, %s): solo cambia la carga donde escribe; las demás siguen diciendo hasta cuándo vale',
    async (n, casilla, es, etiqueta) => {
      lengua.es = es;
      const pantalla = PANTALLAS.find((x) => x[0] === n)?.[2]() as ReturnType<typeof createElement>;
      render(createElement(pantalla.type, { ...(pantalla.props as object), datos: DOS } as never));
      await espera(20);
      for (const c of ['c1', 'c2'])
        fireEvent.change(screen.getByTestId(casilla + c), { target: { value: '180' } });
      expect(screen.getAllByTestId('camiones-vale-hasta')).toHaveLength(2);
      fireEvent.focus(screen.getByTestId(`${casilla}c2`));
      abreTeclado();
      const renglones = screen.getAllByTestId('camiones-precio-a-la-vista');
      expect(renglones).toHaveLength(1);
      expect(renglones[0]?.parentElement?.lastElementChild?.getAttribute('data-testid')).toMatch(
        /-c2$/,
      );
      expect((renglones[0]?.firstElementChild as Nodo).dataset.etiqueta).toBe(etiqueta);
      expect(screen.getAllByTestId('camiones-vale-hasta')).toHaveLength(1);
      // En el navegador, tocar el botón suelta la casilla: el renglón no se va, o el botón se movería.
      fireEvent.blur(screen.getByTestId(`${casilla}c2`));
      expect(screen.getAllByTestId('camiones-precio-a-la-vista')).toHaveLength(1);
      act(() => cerrado.forEach((f) => f()));
      expect(screen.getAllByTestId('camiones-vale-hasta')).toHaveLength(2);
    },
  );

  it.each(PANTALLAS)(
    '%s: si toca enviar sin precio, el motivo sale junto al botón',
    async (_n, id, pantalla) => {
      render(pantalla());
      await espera(20);
      fireEvent.focus(screen.getByTestId(id));
      abreTeclado();
      const boton = document.querySelector('[data-testid*="enviar"]') as Nodo;
      act(() => (boton.p?.alTocar as () => void)());
      expect(screen.getByTestId('camiones-precio-malo-a-la-vista').parentElement).toBe(
        boton.parentElement,
      );
    },
  );

  it('al entrar a la casilla del precio avisa, para recoger lo de arriba', async () => {
    const avisa = vi.fn();
    const lista = PANTALLAS[0][2]();
    render(
      createElement(lista.type, { ...(lista.props as object), alEscribirPrecio: avisa } as never),
    );
    await espera(20);
    expect(avisa).not.toHaveBeenCalled();
    fireEvent.focus(screen.getByTestId('camiones-precio-c1'));
    expect(avisa).toHaveBeenCalled();
  });

  it('la lista de cargas se encoge con el teclado', async () => {
    render(PANTALLAS[0][2]());
    await espera(20);
    act(() =>
      envolturas('camiones-cargas').forEach((p) => (p.onLayout as (() => void) | undefined)?.()),
    );
    abreTeclado();
    expect(seEncoge('camiones-cargas')).toBe(true);
  });

  /** Lo que atiende el primer toque: está encima de la casilla y no lo lee el lector de pantalla. */
  const encima = (id: string) =>
    [...(screen.getByTestId(id).closest('[data-caja]') as Element).children]
      .map((n) => (n as Nodo).p)
      .find((p) => p?.onPress && p.accessible === false);
  const toca = (id: string) => act(() => (encima(id)?.onPress as () => void)());
  const encogido = (id: string) =>
    Math.max(
      ...envolturas(id).map((p) => (p.style as { paddingBottom?: number })?.paddingBottom ?? 0),
    );

  it('en Android la lista hace sitio y sube la casilla ANTES de abrir el teclado: así el teléfono no sube la ventana', async () => {
    render(PANTALLAS[0][2]());
    await espera(20);
    act(() =>
      envolturas('camiones-cargas').forEach((p) => (p.onLayout as (() => void) | undefined)?.()),
    );
    act(() => (encima('camiones-precio-c1')?.onPress as () => void)());
    // La pantalla termina en 826: se deja libre lo de abajo, donde va a salir el teclado.
    expect(encogido('camiones-cargas')).toBe(826 - 372);
    expect(enfocar).not.toHaveBeenCalled();
    await espera(100);
    // La casilla terminaba en 826: sube hasta verse entera sobre 372.
    expect(bajar.mock.calls).toEqual([[{ y: 466, animated: false }]]);
    expect(enfocar).not.toHaveBeenCalled();
    await espera(100);
    expect(enfocar).toHaveBeenCalledTimes(1);
    abreTeclado();
    expect(encogido('camiones-cargas')).toBe(376);
    expect(encima('camiones-precio-c1')).toBeUndefined();
    // «Atrás» cierra el teclado: se suelta la casilla, para que el próximo toque lo vuelva a abrir.
    act(() => cerrado.forEach((f) => f()));
    expect(quitar).toHaveBeenCalled();
    expect(encima('camiones-precio-c1')).toBeDefined();
  });

  it('al cerrar el teclado la pantalla vuelve entera, y el próximo toque hace sitio otra vez', async () => {
    render(PANTALLAS[0][2]());
    await espera(20);
    medir('camiones-cargas');
    toca('camiones-precio-c1');
    await espera(200);
    abreTeclado();
    act(() => cerrado.forEach((f) => f()));
    expect(encogido('camiones-cargas')).toBe(0);
    toca('camiones-precio-c1');
    expect(encogido('camiones-cargas')).toBe(826 - 372);
  });

  it('si el teclado no sale, la pantalla vuelve a su sitio y el próximo toque llega a la casilla misma', async () => {
    render(PANTALLAS[0][2]());
    await espera(20);
    medir('camiones-cargas');
    toca('camiones-precio-c1');
    // Otro toque vuelve a contar: a los 1,6 segundos del primero la pantalla sigue haciendo sitio.
    await espera(900);
    toca('camiones-precio-c1');
    await espera(700);
    expect(encogido('camiones-cargas')).toBe(826 - 372);
    await espera(900);
    expect(encogido('camiones-cargas')).toBe(0);
    expect(encima('camiones-precio-c1')).toBeUndefined();
  });

  it('con el teclado abierto más de segundo y medio, al cerrarlo el próximo toque vuelve a hacer sitio', async () => {
    render(PANTALLAS[0][2]());
    await espera(20);
    medir('camiones-cargas');
    toca('camiones-precio-c1');
    await espera(200);
    abreTeclado();
    await espera(1_700);
    act(() => cerrado.forEach((f) => f()));
    expect(encima('camiones-precio-c1')).toBeDefined();
    toca('camiones-precio-c1');
    expect(encogido('camiones-cargas')).toBe(826 - 372);
  });

  it('una casilla que ya estaba escogida se suelta antes: si no, el teclado no vuelve a salir', async () => {
    escogida.si = true;
    render(PANTALLAS[0][2]());
    await espera(20);
    medir('camiones-cargas');
    toca('camiones-precio-c1');
    await espera(200);
    expect(quitar).toHaveBeenCalledTimes(1);
    expect(quitar.mock.invocationCallOrder[0]).toBeLessThan(
      enfocar.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it('si todavía no se midió la pantalla, el toque solo abre el teclado', async () => {
    render(PANTALLAS[0][2]());
    await espera(20);
    toca('camiones-precio-c1');
    await espera(120);
    expect(bajar).not.toHaveBeenCalled();
    expect(enfocar).toHaveBeenCalledTimes(1);
  });

  it('el chat también hace sitio antes de abrir el teclado', async () => {
    render(chat());
    await espera(20);
    medir('camiones-chat');
    toca('camiones-chat-casilla');
    expect(encogido('camiones-chat')).toBe(826 - 372);
    expect(enfocar).not.toHaveBeenCalled();
    await espera(200);
    expect(enfocar).toHaveBeenCalledTimes(1);
  });

  it.each(['ios', 'web'])('en %s nada se pone encima de la casilla', async (so) => {
    sistema.OS = so;
    render(PANTALLAS[0][2]());
    await espera(20);
    expect(encima('camiones-precio-c1')).toBeUndefined();
  });

  it.each(['android', 'ios'])('en %s la casilla del chat sube con el teclado', async (so) => {
    sistema.OS = so;
    render(chat());
    await espera(20);
    act(() =>
      envolturas('camiones-chat').forEach((p) => (p.onLayout as (() => void) | undefined)?.()),
    );
    abreTeclado();
    expect(seEncoge('camiones-chat')).toBe(true);
  });
});
