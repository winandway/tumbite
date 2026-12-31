import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-BURBUJA-DRIVER (31 dic 2026; todos los países · Driver Android): la pieza de verdad, con React y el
 * teléfono de mentira. La tarjeta del permiso solo la ve quien el servidor puso en el grupo de la burbuja,
 * y la oferta que llega de fondo se lo dice a la burbuja.
 */
const m = vi.hoisted(() => ({
  estado: null as string | null,
  guardado: new Map<string, string>(),
  huecos: [] as unknown[],
  n: 0,
  efectos: [] as (() => (() => void) | void)[],
  relojes: [] as (() => void)[],
  y: 300,
  app: 'active',
  puesto: true,
  burbuja: vi.fn<() => void>(),
  normal: vi.fn<() => Promise<string>>(),
}));
vi.mock('react', async (real) => ({
  ...(await real<typeof import('react')>()),
  useState: (x: unknown) => {
    const i = m.n++;
    if (!(i in m.huecos)) m.huecos[i] = x;
    return [m.huecos[i], (v: unknown) => void (m.huecos[i] = v)];
  },
  useRef: () => ({
    current: {
      measureInWindow: (f: (...a: number[]) => void) => f(0, m.y, 400, 240),
    },
  }),
  useEffect: (f: () => (() => void) | void) => void m.efectos.push(f),
}));
vi.mock('react-native', () => ({
  AppState: {
    get currentState() {
      return m.app;
    },
    addEventListener: () => ({ remove: () => undefined }),
  },
  Dimensions: { get: () => ({ height: 900 }) },
  Platform: { OS: 'android' },
  Pressable: 'Pressable',
  View: 'View',
}));
vi.mock('@tumbite/movil', () => ({
  Boton: 'Boton',
  C: {},
  Icono: 'Icono',
  Text: 'Text',
  e: {},
  useSesion: () => ({ idioma: 'es' }),
  registrarCapacidadesExtra: () => undefined,
  almacenTelefono: {
    leer: (k: string) => m.guardado.get(k) ?? null,
    guardar: (k: string, v: string) => void m.guardado.set(k, v),
  },
}));
vi.mock('../motorNativo', () => ({
  estadoBurbuja: () => m.estado,
  pedirPermisoBurbuja: () => true,
  ofertaEnBurbuja: m.burbuja,
}));
vi.mock('@tumbite/oferta-bloqueo', () => ({
  OfertaBloqueo: { mostrar: () => m.puesto, puedePantallaCompleta: () => true },
}));
vi.mock('expo-notifications', () => ({
  AndroidNotificationPriority: { MAX: 'max' },
  scheduleNotificationAsync: m.normal,
}));
vi.mock('../camiones/enEstaCompilacion', () => ({ capacidadesDeCamiones: () => [] }));

const respirar = () => new Promise((listo) => setTimeout(listo, 5));

/** Pinta, corre los efectos, deja contestar al celular y vuelve a pintar. */
async function pintar(props = { conectado: true, tapada: false }) {
  const { TarjetaBurbuja } = await import('./TarjetaBurbuja');
  let salida: unknown = null;
  for (let i = 0; i < 2; i += 1) {
    m.n = 0;
    m.efectos = [];
    salida = TarjetaBurbuja(props);
    for (const f of m.efectos) f();
    await respirar();
  }
  return salida as { props: { testID: string } } | null;
}

beforeEach(() => {
  vi.resetModules();
  m.estado = null;
  m.guardado.clear();
  m.huecos = [];
  m.relojes = [];
  m.y = 300;
  m.app = 'active';
  m.puesto = true;
  m.burbuja.mockReset();
  m.normal.mockReset().mockResolvedValue('id');
  vi.stubGlobal('setInterval', (f: () => void) => m.relojes.push(f));
  vi.stubGlobal('clearInterval', () => undefined);
  return () => vi.unstubAllGlobals();
});

describe('C-BURBUJA-DRIVER · la tarjeta pintada de verdad', () => {
  it('fuera del grupo, en el de comparación o con el permiso dado, no pinta nada', async () => {
    for (const estado of [null, 'control', 'visible', 'oculta']) {
      m.estado = estado;
      m.huecos = [];
      expect(await pintar(), String(estado)).toBeNull();
    }
    expect(m.guardado.size).toBe(0);
  });

  it('en el grupo y sin permiso, sale; desconectado o con la ubicación perdida, no', async () => {
    m.estado = 'sin_permiso';
    expect((await pintar())?.props.testID).toBe('burbuja-permiso');
    expect(await pintar({ conectado: false, tapada: false })).toBeNull();
  });

  it('solo gasta una salida cuando la tiene delante', async () => {
    m.estado = 'sin_permiso';
    const pasaElTiempo = async () => {
      for (const f of m.relojes) f();
      await respirar();
      return [...m.guardado.values()].join('');
    };
    m.y = 1200;
    await pintar();
    const sinVer = await pasaElTiempo();
    m.y = 300;
    m.app = 'background';
    expect(await pasaElTiempo(), 'con otra app delante').toBe(sinVer);
    m.app = 'active';
    m.relojes = [];
    await pintar({ conectado: true, tapada: true });
    expect(await pasaElTiempo(), 'con una oferta encima').toBe(sinVer);
    await pintar();
    expect(await pasaElTiempo(), 'a la vista').not.toBe(sinVer);
  });
});

describe('C-BURBUJA-DRIVER · la oferta que llega de fondo', () => {
  const aviso = {
    data: { tipo: 'oferta_pantalla', operacionId: 'op-1', titulo: 'Viaje', segundos: '30' },
  };
  it('se lo dice a la burbuja solo si su aviso quedó puesto', async () => {
    m.app = 'background';
    const { ofertaDesdeFondo } = await import('../ofertaBloqueo');
    expect(await ofertaDesdeFondo(aviso)).toBe(true);
    expect(m.burbuja).toHaveBeenCalledTimes(1);
    expect(m.normal).not.toHaveBeenCalled();
    m.puesto = false;
    expect(await ofertaDesdeFondo(aviso)).toBe(true);
    expect(m.burbuja).toHaveBeenCalledTimes(1);
    expect(m.normal).toHaveBeenCalledTimes(1);
    m.app = 'active';
    await ofertaDesdeFondo(aviso);
    expect(m.burbuja).toHaveBeenCalledTimes(1);
  });
});
