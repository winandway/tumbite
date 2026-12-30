import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026, devolución del revisor) — todos los países, Driver. La
 * tarea de ubicación de VERDAD, con el teléfono de mentira: si el aviso «No has iniciado el viaje» se
 * queda colgado, la ubicación sale igual y la tarea termina antes de los 15 segundos de Android.
 */
type Tarea = (x: { data: unknown; error: null }) => Promise<void>;
const tel = vi.hoisted(() => ({
  tareas: {} as Record<string, Tarea>,
  disco: {} as Record<string, string>,
  canal: 'colgado' as 'colgado' | 'listo',
  programar: [] as string[],
}));
vi.mock('react-native', () => ({
  AppState: { currentState: 'background' },
  Platform: { OS: 'android', Version: 35 },
  Alert: {},
  Linking: {},
}));
vi.mock('expo-location', () => ({}));
vi.mock('expo-task-manager', () => ({
  defineTask: (n: string, f: Tarea) => void (tel.tareas[n] = f),
}));
vi.mock('expo-notifications', () => ({
  AndroidImportance: { MAX: 7 },
  AndroidNotificationPriority: { MAX: 'max' },
  registerTaskAsync: async () => undefined,
  dismissNotificationAsync: async () => undefined,
  setNotificationChannelAsync: () =>
    tel.canal === 'colgado' ? new Promise(() => undefined) : Promise.resolve(null),
  scheduleNotificationAsync: async (x: { trigger: { channelId: string } }) =>
    void tel.programar.push(x.trigger.channelId),
}));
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
vi.mock('../sonidoOferta', () => ({ avisoCorto: vi.fn(), callarAvisoCorto: vi.fn() }));
vi.mock('../divulgacionFondo', () => ({ pedirDivulgacion: vi.fn() }));
vi.mock('../permisosDeTrabajo', () => ({ informarEstadoTelefono: vi.fn() }));
vi.mock('../estadoRed', () => ({ marcarRed: vi.fn() }));
vi.mock('@tumbite/oferta-bloqueo', () => ({ OfertaBloqueo: null }));
vi.mock('@tumbite/rastreo-nativo', () => ({ RastreoNativo: null }));
vi.mock('../ofertaBloqueo', () => ({ ofertaDesdeFondo: vi.fn() }));
vi.mock('./pasosSinSenal', () => ({
  fijarAntesDeLosPasos: vi.fn(),
  vaciarFilaDesdeFondo: async () => 0,
}));

const PUNTO = { lat: 10.5, lng: -66.9 };
const T0 = Date.UTC(2026, 11, 26, 15);
let enviadas: number;

/** Una lectura entregada por Android a `m` metros de la recogida. */
function tarea(m: number) {
  const locations = [
    {
      timestamp: Date.now(),
      coords: {
        latitude: PUNTO.lat + m / 111_195,
        longitude: PUNTO.lng,
        accuracy: 8,
        speed: 10,
        heading: 0,
      },
    },
  ];
  let termino = false;
  const p = tel.tareas['tumbite-ubicacion-fondo']!({ data: { locations }, error: null }).then(
    () => void (termino = true),
  );
  return { p, termino: () => termino };
}

describe('C-INICIO-IMPOSIBLE-DE-OLVIDAR · la tarea de fondo termina siempre', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ now: T0 });
    vi.resetModules();
    enviadas = 0;
    tel.canal = 'colgado';
    tel.programar = [];
    tel.disco = { 'divoox.modo-rastreo': 'activo' };
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.endsWith('/datos/repartidor/ubicacion')) {
        enviadas++;
        return Response.json({ ok: true, guardado: true });
      }
      return Response.json({ operacion: { id: 'v1', estado: 'conductor_llego' } });
    });
    await import('../ubicacionFondo');
    const { fijarViajeSinIniciar } = await import('./recordatorioInicio');
    await fijarViajeSinIniciar({
      viajeId: 'v1',
      llegada: PUNTO,
      recogida: PUNTO,
      textos: { titulo: 'No has iniciado el viaje', cuerpo: 'Desliza' },
    });
    // La primera vez carga la app entera: con la computadora ocupada pasa de diez segundos.
  }, 60_000);
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('con el aviso colgado: la ubicación sale ya y la tarea termina a los 8 segundos', async () => {
    const a = tarea(200);
    await vi.advanceTimersByTimeAsync(100);
    expect(a.termino()).toBe(true);
    await vi.advanceTimersByTimeAsync(14_900);
    const b = tarea(350);
    await vi.advanceTimersByTimeAsync(100);
    // El envío no esperó al aviso.
    expect(enviadas).toBe(2);
    expect(b.termino()).toBe(false);
    await vi.advanceTimersByTimeAsync(8_000);
    expect(b.termino()).toBe(true);
    // No contó como dado: con el teléfono respondiendo, la lectura siguiente lo saca.
    expect(JSON.parse(tel.disco['divoox.viaje-sin-iniciar']!).vigilancia.avisos).toBe(0);
    tel.canal = 'listo';
    await vi.advanceTimersByTimeAsync(6_900);
    const c = tarea(500);
    await vi.advanceTimersByTimeAsync(100);
    expect(c.termino()).toBe(true);
    expect(tel.programar).toEqual(['viaje_sin_iniciar']);
    expect(JSON.parse(tel.disco['divoox.viaje-sin-iniciar']!).vigilancia.avisos).toBe(1);
  });

  it('con los relojes congelados por Android, la tarea siguiente suelta a la anterior', async () => {
    const a = tarea(200);
    await vi.advanceTimersByTimeAsync(100);
    await a.p;
    vi.setSystemTime(T0 + 15_000);
    const b = tarea(350);
    await vi.advanceTimersByTimeAsync(100);
    expect(b.termino()).toBe(false);
    // La hora avanza, pero ningún reloj de JavaScript corrió.
    vi.setSystemTime(T0 + 30_000);
    tel.canal = 'listo';
    tarea(500);
    await vi.advanceTimersByTimeAsync(100);
    expect(b.termino()).toBe(true);
    expect(tel.programar).toEqual(['viaje_sin_iniciar']);
  });
});
