// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type ReactNode, createElement, useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-FRANJA-SIN-RED-VUELVE (segunda parte, 23 dic 2026, revisión del dueño por Gerencia) — todos los
 * países · Driver, Divoox y Merchant. Sin red la puerta del celular pintaba un árbol y con red otro: al
 * volver la señal React desmontaba toda la app y el conductor perdía lo que tenía abierto (un retiro, un
 * formulario, sus papeles, el viaje). Ahora hay UN solo árbol: la app siempre en el mismo lugar y la
 * franja como capa aparte. Y si al volver la red el servidor pide confirmar el celular, no tapa lo que
 * ya estaba abierto: lo pide con la franja de arriba. Vista en ROJO antes del arreglo.
 */
const sondeo: { fn: null | (() => Promise<boolean>); activo: boolean } = {
  fn: null,
  activo: false,
};
const pedir = vi.fn();
const proveedores: number[] = [];
const atras: Array<() => boolean> = [];
let usuarioId = 'u0';

const caja =
  (tag: string) =>
  ({ children, testID }: { children?: ReactNode; testID?: string }) =>
    createElement(tag, { 'data-testid': testID }, children);
vi.mock('react-native', () => ({
  View: caja('div'),
  ScrollView: caja('div'),
  TextInput: () => null,
  ActivityIndicator: () => createElement('div', { 'data-testid': 'cargando' }),
  Pressable: ({ children, onPress }: { children?: ReactNode; onPress?: () => void }) =>
    createElement('button', { onClick: onPress }, children),
  Linking: { openURL: vi.fn() },
  BackHandler: {
    addEventListener: (_e: string, f: () => boolean) => {
      atras.push(f);
      return { remove: () => atras.splice(atras.indexOf(f), 1) };
    },
  },
}));
vi.mock('react-native-safe-area-context', async () => {
  const { createContext } = await import('react');
  return {
    useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }),
    useSafeAreaFrame: () => ({ x: 0, y: 0, width: 400, height: 800 }),
    SafeAreaInsetsContext: createContext(null),
    // El proveedor propio de la app: guarda con qué bordes arrancó.
    SafeAreaProvider: ({
      children,
      initialMetrics,
    }: {
      children?: ReactNode;
      initialMetrics?: { insets: { top: number } };
    }) => {
      proveedores.push(initialMetrics?.insets.top ?? -1);
      return createElement('div', { 'data-testid': 'bordes-app' }, children);
    },
  };
});
vi.mock('./diseno', () => ({ Text: caja('span') }));
vi.mock('./ui', () => ({
  Boton: () => null,
  Campo: () => null,
  C: { primario: '#F20D20', secundario: '#101010' },
  e: { aviso: {} },
}));
vi.mock('./tokens', () => ({ COLOR_TEXTO_DE_FONDO: '#fff' }));
vi.mock('./almacen', () => ({
  alSalirTelefono: () => () => {},
  almacenTelefono: { leer: async () => null, guardar: async () => {}, borrar: async () => {} },
}));
vi.mock('./AvisoBorrador', () => ({ AvisoBorrador: () => null }));
vi.mock('./SelectorPaisTelefono', () => ({
  SelectorPaisTelefono: () => null,
  usePaisSugerido: () => null,
}));
vi.mock('./soporte', () => ({ abrirEnlaceWhatsapp: vi.fn(), useSoporte: () => ({}) }));
vi.mock('./sesion', () => ({
  useSesion: () => ({
    api: { pedir },
    usuario: { id: usuarioId },
    idioma: 'es',
    salir: vi.fn(),
  }),
}));
vi.mock('./useSondeo', () => ({
  useSondeo: (fn: () => Promise<boolean>, _ms: number, activo: boolean) => {
    sondeo.fn = fn;
    sondeo.activo = activo;
  },
}));

const { PuertaTelefono } = await import('./PuertaTelefono');

let montajes = 0;
function Hija() {
  const [n, setN] = useState(0);
  useEffect(() => {
    montajes += 1;
  }, []);
  return createElement('button', { onClick: () => setN((x) => x + 1) }, `cuenta ${n}`);
}
const sinRed = () => Promise.reject(new Error('sin red'));
const esperar = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 5));
  });

describe('C-FRANJA-SIN-RED-VUELVE · un solo árbol', () => {
  beforeEach(() => {
    montajes = 0;
    usuarioId = `u-${Math.random()}`;
    pedir.mockReset();
  });
  afterEach(cleanup);

  it('al perder y recuperar la señal, la app se monta UNA vez y conserva lo que tenía', async () => {
    pedir.mockImplementation(sinRed);
    render(createElement(PuertaTelefono, null, createElement(Hija)));
    await esperar();
    expect(screen.getByTestId('franja-sin-red')).toBeTruthy();
    fireEvent.click(screen.getByText('cuenta 0'));
    expect(screen.getByText('cuenta 1')).toBeTruthy();
    expect(sondeo.activo).toBe(true);

    pedir.mockImplementation(async () => ({ puerta: null }));
    await act(async () => {
      await sondeo.fn?.();
    });
    await esperar();
    expect(screen.queryByTestId('franja-sin-red')).toBeNull();
    expect(screen.getByText('cuenta 1')).toBeTruthy();
    expect(montajes).toBe(1);
  });

  it('si al volver la red el servidor pide confirmar el celular, no tapa lo abierto (viaje en curso)', async () => {
    pedir.mockImplementation(sinRed);
    render(createElement(PuertaTelefono, null, createElement(Hija)));
    await esperar();
    fireEvent.click(screen.getByText('cuenta 0'));

    pedir.mockImplementation(async (_m: string, ruta: string) =>
      ruta === '/datos/cuentas/telefono'
        ? { puerta: { obligatorio: true, motivo: 'registro', ultimos: '12' } }
        : {},
    );
    await act(async () => {
      await sondeo.fn?.();
    });
    await esperar();
    expect(screen.getByText('cuenta 1')).toBeTruthy();
    expect(montajes).toBe(1);
    expect(screen.getByTestId('franja-celular')).toBeTruthy();
  });

  it('la franja sin red va en el flujo, en el hueco de la franja del celular (nunca flota)', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const codigo = readFileSync(join(__dirname, 'PuertaTelefono.tsx'), 'utf8');
    const franja = codigo.slice(
      codigo.indexOf('function FranjaSinRed'),
      codigo.indexOf('function Listo'),
    );
    expect(franja).not.toMatch(/position: 'absolute'/);
    expect(franja).toMatch(/paddingTop: arriba \+ 8/);
    // Un solo hueco antes de la app; si coinciden, la de sin red. La app no suma otra vez el borde.
    expect(codigo).toMatch(/estado === 'sinRed' \? \(\s*<FranjaSinRed/);
    expect(codigo).toMatch(/\{franja\}\s*<SafeAreaProvider/);
    expect(codigo).toMatch(
      /const franjaArriba = montada && \(estado === 'sinRed' \|\| franjaCelularVisible\)/,
    );
  });

  it('T2 · con señal mala (el servidor no contesta), la app se ve a los 4 s; la puerta se aplica al llegar, sin taparla', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let contestar: (v: unknown) => void = () => {};
      pedir.mockImplementation(() => new Promise((ok) => (contestar = ok)));
      render(createElement(PuertaTelefono, null, createElement(Hija)));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3_900);
      });
      expect(screen.queryByText('cuenta 0')).toBeNull();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(200);
      });
      // A los 4 s la app ya se ve, sin la franja de «sin conexión» (no se sabe que falte la red).
      expect(screen.getByText('cuenta 0')).toBeTruthy();
      expect(screen.queryByTestId('franja-sin-red')).toBeNull();
      // Llega tarde la respuesta y pide confirmar el celular: no desmonta ni tapa; lo pide la franja.
      await act(async () => {
        contestar({ puerta: { obligatorio: true, motivo: 'registro', ultimos: '12' } });
        await vi.advanceTimersByTimeAsync(10);
      });
      expect(screen.getByText('cuenta 0')).toBeTruthy();
      expect(screen.getByTestId('franja-celular')).toBeTruthy();
      expect(montajes).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('T2 · si la puerta ya contestó que bloquea, el reloj de los 4 s no monta la app (la precarga seguía en camino)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      pedir.mockImplementation(async () => ({
        puerta: { obligatorio: true, motivo: 'registro', ultimos: '12' },
      }));
      render(
        createElement(
          PuertaTelefono,
          { precargar: () => new Promise(() => undefined) } as never,
          createElement(Hija),
        ),
      );
      await act(async () => {
        await vi.advanceTimersByTimeAsync(6_000);
      });
      expect(screen.queryByText('cuenta 0')).toBeNull();
      expect(montajes).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('T1 · la app va en su propio proveedor de bordes, siempre: el SafeAreaView nativo no suma el hueco bajo la franja', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const codigo = readFileSync(join(__dirname, 'PuertaTelefono.tsx'), 'utf8');
    // Un contexto falso no le llega al SafeAreaView nativo (mide con el proveedor nativo más cercano).
    expect(codigo).not.toMatch(/<SafeAreaInsetsContext\.Provider/);
    proveedores.length = 0;
    pedir.mockImplementation(sinRed);
    render(createElement(PuertaTelefono, null, createElement(Hija)));
    await esperar();
    // Abre sin señal: la franja arriba y la app dentro de su proveedor, que arranca sin borde arriba.
    expect(screen.getByTestId('franja-sin-red')).toBeTruthy();
    expect(screen.getByTestId('bordes-app').textContent).toContain('cuenta 0');
    expect(proveedores[0]).toBe(0);
    // Vuelve la señal: la franja se va, el proveedor sigue (no se remonta la app).
    pedir.mockImplementation(async () => ({ puerta: null }));
    await act(async () => {
      await sondeo.fn?.();
    });
    await esperar();
    expect(screen.queryByTestId('franja-sin-red')).toBeNull();
    expect(screen.getByTestId('bordes-app').textContent).toContain('cuenta 0');
    expect(montajes).toBe(1);
  });

  it('con «Confirma tu celular» abierto, el botón atrás cierra la capa y la app sigue igual', async () => {
    pedir.mockImplementation(sinRed);
    render(createElement(PuertaTelefono, null, createElement(Hija)));
    await esperar();
    fireEvent.click(screen.getByText('cuenta 0'));
    pedir.mockImplementation(async (_m: string, ruta: string) =>
      ruta === '/datos/cuentas/telefono'
        ? { puerta: { obligatorio: true, motivo: 'registro', ultimos: '12' } }
        : {},
    );
    await act(async () => {
      await sondeo.fn?.();
    });
    await esperar();
    const franja = screen.getByTestId('franja-celular');
    const botones = franja.querySelectorAll('button');
    fireEvent.click(botones[0]!);
    await esperar();
    expect(atras.length).toBeGreaterThan(0);
    let usado = false;
    act(() => {
      usado = atras[atras.length - 1]!();
    });
    expect(usado).toBe(true);
    await esperar();
    expect(atras.length).toBe(0);
    expect(screen.getByText('cuenta 1')).toBeTruthy();
    expect(montajes).toBe(1);
  });
});
