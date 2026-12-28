import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-SERVICIO-REVIVE (28 dic 2026) — todos los países, Driver Android. La tarea de los avisos de VERDAD con
 * un teléfono de mentira: la app sigue viva detrás, la tarea consta como registrada y el servicio murió.
 */
type Tarea = (x: { data: unknown; error?: null }) => Promise<void>;
const tel = vi.hoisted(() => ({
  tareas: {} as Record<string, Tarea>,
  disco: {} as Record<string, string>,
  pasos: [] as string[],
  app: 'background',
  registrada: true,
  servicio: { vivo: false, motivo: null, detalle: null, en: 1 } as {
    vivo: boolean;
    motivo: string | null;
    detalle: string | null;
    en: number;
    levantadoPor?: string;
    levantadoEn?: number;
  },
  /** Qué contesta Android al pedirle el servicio. */
  deja: true,
  rompe: false,
  fondo: true,
  gps: true,
  precision: 'fine',
  buena: true,
  corte: null as unknown,
}));
vi.mock('react-native', () => ({
  AppState: {
    get currentState() {
      return tel.app;
    },
    addEventListener: () => ({ remove: () => undefined }),
  },
  Platform: { OS: 'android', Version: 35, constants: {} },
  Alert: {},
  Linking: {},
}));
vi.mock('expo-location', () => ({
  Accuracy: { High: 4 },
  getBackgroundPermissionsAsync: async () => ({ granted: tel.fondo }),
  getForegroundPermissionsAsync: async () => ({
    granted: true,
    status: 'granted',
    android: { accuracy: tel.precision },
  }),
  hasServicesEnabledAsync: async () => tel.gps,
  hasStartedLocationUpdatesAsync: async () => tel.registrada,
  stopLocationUpdatesAsync: async () => void tel.pasos.push('DETENER'),
  startLocationUpdatesAsync: async () => {
    tel.pasos.push('armar');
    if (tel.app !== 'active') throw new Error('ForegroundServiceStartNotAllowed');
    tel.servicio = { ...tel.servicio, vivo: true, motivo: null, en: Date.now() };
  },
  getLastKnownPositionAsync: async (o: { requiredAccuracy?: number }) =>
    o.requiredAccuracy && !tel.buena
      ? null
      : {
          timestamp: Date.now() - 70_000,
          coords: { latitude: 8.3, longitude: -62.7, accuracy: 900 },
        },
}));
vi.mock('expo-task-manager', () => ({
  defineTask: (n: string, f: Tarea) => void (tel.tareas[n] = f),
}));
vi.mock('expo-notifications', () => ({ registerTaskAsync: async () => undefined }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => tel.disco[k] ?? null,
    setItem: async (k: string, v: string) => void (tel.disco[k] = v),
    removeItem: async (k: string) => void delete tel.disco[k],
  },
}));
vi.mock('@tumbite/movil', () => ({
  URL_SERVIDOR: 'https://prueba.test',
  leerTokenConEstado: async () => ({ token: 't', ilegible: false }),
  leerTokenGuardado: async () => 't',
  versionApp: () => '0',
}));
vi.mock('./divulgacionFondo', () => ({ pedirDivulgacion: vi.fn() }));
vi.mock('./permisosDeTrabajo', () => ({
  informarEstadoTelefono: (c: unknown) => void (tel.corte = c),
}));
vi.mock('./estadoRed', () => ({ marcarRed: vi.fn() }));
vi.mock('./viajes/recordatorioInicio', () => ({
  fijarPreguntaSigue: vi.fn(),
  fijarViajeSinIniciar: vi.fn(),
  lecturaParaRecordatorio: async () => undefined,
}));
vi.mock('./viajes/pasosSinSenal', () => ({
  fijarAntesDeLosPasos: vi.fn(),
  vaciarFilaDesdeFondo: async () => 0,
}));
vi.mock('./ofertaBloqueo', () => ({
  ofertaDesdeFondo: async (d: { oferta?: boolean }) => {
    if (d.oferta) tel.pasos.push('SUENA LA OFERTA');
    return Boolean(d.oferta);
  },
}));
vi.mock('@tumbite/oferta-bloqueo', () => ({
  OfertaBloqueo: {
    servicioUbicacion: () => tel.servicio,
    levantarServicioUbicacion: (causa: string) => {
      tel.pasos.push(`levantar:${causa}`);
      if (tel.rompe) throw new Error('se rompió');
      if (!tel.deja) return 'negado';
      if (tel.servicio.vivo) return 'vivo';
      const en = Date.now();
      tel.servicio = { ...tel.servicio, vivo: true, en, levantadoPor: causa, levantadoEn: en };
      return 'pedido';
    },
  },
}));

const DESPERTAR = { data: { data: { tipo: 'rearmar_ubicacion' } } };
const OFERTA = { data: { oferta: true } };
const TEXTOS = { titulo: 'Divoox Driver', cuerpo: 'x' };
let envios: { url: string; cuerpo: Record<string, unknown> }[];
let red: boolean;
async function abrir() {
  vi.resetModules();
  const fondo = await import('./ubicacionFondo');
  const servicio = await import('./servicioUbicacion');
  fondo.fijarModoRastreo('libre');
  const aviso = (x: { data: unknown }) => tel.tareas[fondo.TAREA_DESPERTAR]!(x);
  return { fondo, servicio, aviso };
}
const posiciones = () => envios.filter((e) => e.url.endsWith('/repartidor/ubicacion'));

beforeEach(() => {
  Object.assign(tel, {
    disco: {},
    pasos: [],
    app: 'background',
    registrada: true,
    servicio: { vivo: false, motivo: null, detalle: null, en: 1 },
    deja: true,
    rompe: false,
    fondo: true,
    gps: true,
    precision: 'fine',
    buena: true,
    corte: null,
  });
  envios = [];
  red = true;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.stubGlobal('fetch', async (url: string, init: { body?: string }) => {
    if (!red) throw new Error('sin red');
    envios.push({ url, cuerpo: JSON.parse(init.body ?? '{}') as Record<string, unknown> });
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  });
});

describe('C-SERVICIO-REVIVE: el servicio murió y la tarea sigue registrada', () => {
  it('el aviso lo levanta con la app detrás, sin detener nada, y manda una posición', async () => {
    const { aviso, servicio } = await abrir();
    await aviso(DESPERTAR);
    expect(tel.pasos).toEqual(['levantar:aviso']);
    expect(tel.servicio.vivo).toBe(true);
    expect(servicio.negativasSeguidas()).toBe(0);
    expect(posiciones()).toHaveLength(1);
  });

  it('sin una lectura buena manda la que haya, con su edad de verdad', async () => {
    tel.buena = false;
    const { aviso } = await abrir();
    await aviso(DESPERTAR);
    expect(posiciones()).toHaveLength(1);
    expect(posiciones()[0]!.cuerpo.precision).toBe(900);
    expect(posiciones()[0]!.cuerpo.edadMs).toBeGreaterThanOrEqual(70_000);
  });

  it('Android dice que no: la app sigue, sale la posición y no insiste hasta que pase la pausa', async () => {
    tel.deja = false;
    const { aviso, servicio } = await abrir();
    await aviso(DESPERTAR);
    expect(servicio.negativasSeguidas()).toBe(1);
    expect(posiciones()).toHaveLength(1);
    await aviso(DESPERTAR);
    expect(tel.pasos).toEqual(['levantar:aviso']);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 31_000);
    tel.deja = true;
    await aviso(DESPERTAR);
    expect(tel.pasos).toHaveLength(2);
    expect(servicio.negativasSeguidas()).toBe(0);
    vi.mocked(Date.now).mockRestore();
  });

  it('desconectado o sin «todo el tiempo» no levanta nada ni manda nada', async () => {
    const { aviso, fondo } = await abrir();
    fondo.fijarModoRastreo('apagado');
    await aviso(DESPERTAR);
    await aviso(OFERTA);
    fondo.fijarModoRastreo('libre');
    tel.fondo = false;
    await aviso(DESPERTAR);
    expect(tel.pasos).toEqual(['SUENA LA OFERTA']);
    expect(envios).toHaveLength(0);
  });
});

describe('C-SERVICIO-REVIVE: la oferta manda', () => {
  it('primero suena y después se levanta el servicio', async () => {
    const { aviso } = await abrir();
    await aviso(OFERTA);
    expect(tel.pasos).toEqual(['SUENA LA OFERTA', 'levantar:aviso']);
  });
  it('si levantarlo se rompe, la oferta ya sonó y la tarea termina bien', async () => {
    tel.rompe = true;
    const { aviso } = await abrir();
    await expect(aviso(OFERTA)).resolves.toBeUndefined();
    expect(tel.pasos[0]).toBe('SUENA LA OFERTA');
  });
  it('con el servicio vivo, una oferta no pregunta, no lee y no envía nada', async () => {
    tel.servicio.vivo = true;
    const { aviso } = await abrir();
    await aviso(OFERTA);
    expect(tel.pasos).toEqual(['SUENA LA OFERTA']);
    expect(envios).toHaveLength(0);
  });
});

describe('C-SERVICIO-REVIVE: al volver a pantalla', () => {
  it('uno vivo que levantó el aviso no se apaga para armarlo otra vez', async () => {
    const { aviso, fondo } = await abrir();
    await aviso(DESPERTAR);
    tel.app = 'active';
    expect(await fondo.iniciarUbicacionFondo(TEXTOS)).toBe(true);
    expect(tel.pasos).toEqual(['levantar:aviso']);
  });
  it('uno muerto sí se arma', async () => {
    const { fondo } = await abrir();
    tel.app = 'active';
    await fondo.iniciarUbicacionFondo(TEXTOS);
    expect(tel.pasos).toEqual(['DETENER', 'armar']);
    expect(tel.servicio.vivo).toBe(true);
  });
  it('un arranque que falla queda dicho, no se traga', async () => {
    const { fondo, servicio } = await abrir();
    tel.registrada = false;
    await fondo.iniciarUbicacionFondo(TEXTOS);
    expect(servicio.negativasSeguidas()).toBe(1);
    expect(servicio.loQuePaso().negadoEn).not.toBeNull();
  });
  it('una sola revisión: GPS apagado y ubicación aproximada quedan listos para el aviso', async () => {
    const { fondo, servicio } = await abrir();
    tel.app = 'active';
    tel.gps = false;
    await fondo.iniciarUbicacionFondo(TEXTOS);
    await vi.waitFor(() => expect(servicio.loQuePaso().falla?.cual).toBe('gps_apagado'));
    tel.gps = true;
    tel.precision = 'coarse';
    await fondo.iniciarUbicacionFondo(TEXTOS);
    await vi.waitFor(() => expect(servicio.loQuePaso().falla?.cual).toBe('aproximada'));
  });
});

describe('C-SERVICIO-REVIVE: la causa viaja en el informe del corte que ya salía', () => {
  const HACE_10_MIN = () => String(Date.now() - 600_000);
  it('dice que lo levantó el aviso, sin una petición más', async () => {
    const { aviso } = await abrir();
    tel.disco['divoox.rastreo-ultimo-exito'] = HACE_10_MIN();
    await aviso(DESPERTAR);
    await vi.waitFor(() => expect(tel.corte).toMatchObject({ origen: 'arranque', causa: 'aviso' }));
    expect(envios).toHaveLength(1);
  });
  it('sin internet: el servicio vivía y falló la red', async () => {
    tel.servicio.vivo = true;
    const { fondo } = await abrir();
    tel.disco['divoox.rastreo-ultimo-exito'] = HACE_10_MIN();
    const punto = { lat: 8.3, lng: -62.7, precision: 10, simulada: false };
    red = false;
    await fondo.enviarUbicacionConCola(punto, 'libre', true);
    red = true;
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 130_000);
    await fondo.enviarUbicacionConCola(punto, 'libre', true);
    await vi.waitFor(() => expect(tel.corte).toMatchObject({ causa: 'internet' }));
    vi.mocked(Date.now).mockRestore();
  });
});
