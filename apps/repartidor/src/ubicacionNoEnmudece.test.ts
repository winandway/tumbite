import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-UBICACION-NO-ENMUDECE (30 dic 2026, emergencia de ubicación) — todos los países · Driver. Salen de la
 * auditoría del 30: un cuerpo que no llega, los fallos que no se anotaban, la lectura que Android entrega
 * tarde y lo guardado que esperaba otra lectura para salir.
 */
type Tarea = (x: { data: unknown; error?: null }) => Promise<void>;
const tel = vi.hoisted(() => ({
  relevoConfirmado: vi.fn(() => true),
  token: 't',
  tareas: {} as Record<string, Tarea>,
  disco: {} as Record<string, string>,
  pasos: [] as string[],
  /** Las paradas del motor de siempre que quedaron escritas en el registro del motor nativo. */
  paradas: [] as string[],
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
  /** Batería de Driver en «Restringida», y lo que el servicio deja dicho al negarlo. */
  restringida: false as boolean | null,
  motivoAlNegar: null as string | null,
  fondo: true,
  gps: true,
  precision: 'fine',
  /** La última lectura que guarda el teléfono: su edad y su precisión en metros. */
  lectura: { edadMs: 5_000, metros: 20 },
  corte: null as unknown,
  /** C-RASTREO-NATIVO: el motor nativo. `marca` es la de la copia de pruebas; la tienda no la lleva. */
  nativo: {
    marca: false,
    enCola: 0,
    discoPendiente: false,
    vivo: false,
    ultimoEnvioEn: null as number | null,
    ultimoLatidoEn: null as number | null,
    /** Android no lo deja pasar a primer plano: contesta «pedido» y nunca queda vivo. */
    noArranca: false,
    /** El motor va en el paquete (lo que mira Driver antes de preguntarle al servidor). */
    enPaquete: false,
    sesion: null as string | null,
    /** Por qué paró el motor nativo la última vez (lo guarda el servicio). */
    paradoPor: null as string | null,
    oyentes: [] as ((d: { viajeId: string }) => void)[],
  },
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
  // Como Android: sin tope pedido, entrega la que haya; con tope, solo si la lectura lo cumple.
  getCurrentPositionAsync: (o: { mayShowUserSettingsDialog?: boolean }) => {
    pedidas++;
    expect(o.mayShowUserSettingsDialog).toBe(false);
    if (fresca === 'nunca') return new Promise(() => undefined);
    if (fresca === null) return Promise.reject(new Error('sin GPS'));
    return Promise.resolve({
      timestamp: Date.now() - fresca * 1000,
      coords: { latitude: 8.7, longitude: -71.7, accuracy: 9 },
    });
  },
  getLastKnownPositionAsync: async (o: { maxAge?: number; requiredAccuracy?: number }) =>
    tel.lectura.edadMs > (o.maxAge ?? Infinity) ||
    tel.lectura.metros > (o.requiredAccuracy ?? Infinity)
      ? null
      : {
          timestamp: Date.now() - tel.lectura.edadMs,
          coords: { latitude: 8.3, longitude: -62.7, accuracy: tel.lectura.metros },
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
  leerTokenConEstado: async () =>
    ilegible.si ? { token: null, ilegible: true } : { token: tel.token, ilegible: false },
  leerTokenGuardado: async () => tel.token,
  versionApp: () => '0',
  sinVentanaPrecision: (o: object) => ({ ...o, mayShowUserSettingsDialog: false }),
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
    bateriaRestringida: () => tel.restringida,
    servicioEnPrimerPlano: () => tel.servicio.vivo,
    levantarServicioUbicacion: (causa: string) => {
      tel.pasos.push(`levantar:${causa}`);
      if (tel.rompe) throw new Error('se rompió');
      if (!tel.deja) {
        if (tel.motivoAlNegar)
          tel.servicio = { ...tel.servicio, motivo: tel.motivoAlNegar, en: Date.now() };
        return 'negado';
      }
      if (tel.servicio.vivo) return 'vivo';
      const en = Date.now();
      tel.servicio = { ...tel.servicio, vivo: true, en, levantadoPor: causa, levantadoEn: en };
      return 'pedido';
    },
  },
}));

vi.mock('@tumbite/rastreo-nativo', () => ({
  RastreoNativo: {
    estado: () => ({
      motor: tel.nativo.marca ? 'nativo' : 'apagado',
      vivo: tel.nativo.vivo,
      ultimoEnvioEn: tel.nativo.ultimoEnvioEn,
      ultimoLatidoEn: tel.nativo.ultimoLatidoEn,
      enElPaquete: tel.nativo.enPaquete,
      enCola: tel.nativo.enCola,
      paradoPor: tel.nativo.paradoPor,
    }),
    elegirMotor: (si: boolean) => {
      tel.pasos.push(`nativo:elegir:${si}`);
      if (!si && tel.nativo.discoPendiente) return tel.nativo.marca;
      tel.nativo.marca = si;
      return si;
    },
    actualizarSesion: (token: string, servidor: string) => {
      tel.pasos.push(`nativo:sesion:${servidor}`);
      tel.nativo.sesion = token;
      return tel.nativo.marca;
    },
    ponerViaje: (viaje: string | null, modo: string) => {
      tel.pasos.push(`nativo:viaje:${viaje ?? '-'}:${modo}`);
      return tel.nativo.marca;
    },
    prepararRelevo: tel.relevoConfirmado,
    solicitarUbicacionAhora: async () => {
      tel.pasos.push('nativo:lectura');
      return tel.nativo.vivo;
    },
    iniciar: (causa: string) => {
      tel.pasos.push(`nativo:iniciar:${causa}`);
      if (!tel.nativo.marca) return 'apagado';
      tel.nativo.vivo = !tel.nativo.noArranca;
      return 'pedido';
    },
    // C-BITACORA-CORTES: lo que Android dice del teléfono (solo lectura; sirve con el motor de siempre).
    telefono: () => ({ pantalla: false, restringida: true, servicio: true, primerPlano: true }),
    ultimaMuerte: () => ({ razon: 'low_memory', importancia: 400, en: Date.now() - 60_000 }),
    aparato: () => ({ marca: 'marca-de-prueba', modelo: 'modelo-de-prueba' }),
    addListener: (_evento: string, f: (d: { viajeId: string }) => void) => {
      tel.nativo.oyentes.push(f);
      return { remove: () => void tel.nativo.oyentes.splice(tel.nativo.oyentes.indexOf(f), 1) };
    },
    anotarParadaDeSiempre: (motivo: string) => {
      tel.paradas.push(`${motivo}@${tel.pasos.length}`);
      return true;
    },
    detener: (motivo: string) => {
      tel.pasos.push(`nativo:detener:${motivo}`);
      tel.nativo = { ...tel.nativo, vivo: false, sesion: null };
      return true;
    },
  },
}));

const ilegible = vi.hoisted(() => ({ si: false }));
let ahora = 1_800_000_000_000;
/** Lo que contesta el teléfono al pedirle una posición ahora: su edad en segundos, un error o nada. */
let fresca: number | null | 'nunca' = null;
let pedidas = 0;
type Punto = { lat: number; edadMs?: number; libre?: unknown; viajeId?: string };
type Envio = { puntos: Punto[]; viajeId?: string; aceptado: boolean };
let envios: Envio[] = [];
/** Cuánto va adelantado el reloj del teléfono; `null`: la respuesta no trae la hora del servidor. */
let adelanto: number | null = null;
/** El servidor lo recibe y no lo guarda (GPS simulado). */
let sinGuardar = false;
const aceptados = () => envios.filter((e) => e.aceptado).length;
let red: 'bien' | 'sinRed' | 'cuerpoColgado' | 'acuseRaro' | 'caido' = 'bien';
/** La regla del servidor: más de 90 s de edad = «ok, lecturaVieja». */
function servidor(url: string, init: { body?: string }) {
  if (!url.includes('/repartidor/ubicacion'))
    return red === 'sinRed'
      ? Promise.reject(new Error('Network request failed'))
      : Promise.resolve(new Response('{"ok":true}'));
  const b = JSON.parse(init.body!) as Punto & { puntos?: Punto[] };
  const puntos = b.puntos ?? [b];
  const vieja = (puntos.at(-1)!.edadMs ?? 0) > 90_000;
  envios.push({ puntos, viajeId: b.viajeId, aceptado: red === 'bien' && !vieja && !sinGuardar });
  if (red === 'sinRed') return Promise.reject(new Error('Network request failed'));
  if (red === 'caido') return Promise.resolve(new Response('{}', { status: 503 }));
  if (red === 'acuseRaro') return Promise.resolve(new Response('<html>portal del wifi</html>'));
  if (red === 'cuerpoColgado')
    return Promise.resolve({ ok: true, status: 200, json: () => new Promise(() => undefined) });
  return Promise.resolve(
    new Response(
      JSON.stringify({
        ok: true,
        guardado: !sinGuardar && (!vieja || puntos.at(-1)!.edadMs! <= 1_200_000),
        ...(vieja ? { lecturaVieja: true } : {}),
        ...(b.puntos ? { recibidos: b.puntos.length } : {}),
      }),
      adelanto == null ? {} : { headers: { date: new Date(ahora - adelanto).toUTCString() } },
    ),
  );
}
beforeEach(() => {
  ahora = 1_800_000_000_000;
  envios = [];
  red = 'bien';
  fresca = null;
  pedidas = 0;
  adelanto = null;
  sinGuardar = false;
  ilegible.si = false;
  tel.servicio = { ...tel.servicio, vivo: true };
  for (const k of Object.keys(tel.disco)) delete tel.disco[k];
  tel.app = 'background';
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.spyOn(Date, 'now').mockImplementation(() => ahora);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.stubGlobal('fetch', vi.fn(servidor));
});
afterEach(() => vi.useRealTimers());
const asentar = () => vi.advanceTimersByTimeAsync(0);
/** Pasa el tiempo de verdad: el reloj y los temporizadores. */
async function pasar(ms: number) {
  ahora += ms;
  await vi.advanceTimersByTimeAsync(ms);
}
async function motor() {
  vi.resetModules();
  const fondo = await import('./ubicacionFondo');
  const bit = await import('./bitacoraCortes');
  await bit.bitacoraDueno('conductor-de-prueba');
  fondo.fijarModoRastreo('libre');
  return { fondo, bit };
}
/** Una entrega de Android a la tarea, con la lectura tomada hace `edadS` segundos. */
function lectura(fondo: { TAREA_UBICACION: string }, edadS = 1, lat = 8.6) {
  return tel.tareas[fondo.TAREA_UBICACION]!({
    data: {
      locations: [
        {
          timestamp: ahora - edadS * 1000,
          coords: { latitude: lat, longitude: -71.6, accuracy: 10 },
        },
      ],
    },
  });
}
const tramo = async (bit: typeof import('./bitacoraCortes')) =>
  (await bit.bitacoraLecturas(0))!.tramo as Record<string, number | undefined>;

describe('C-UBICACION-NO-ENMUDECE · lo que fallaba sin dejar rastro', () => {
  it('la lectura que el servidor recibe tarde queda anotada como «vieja»', async () => {
    const { fondo, bit } = await motor();
    await lectura(fondo, 100);
    expect(await tramo(bit)).toMatchObject({ lecturas: 1, vieja: 1 });
    // En el disco: con la app detrás el motor se destruye enseguida.
    expect(tel.disco['divoox.bitacora-cortes']).toContain('"vieja":1');
  });
  it('un acuse que no es del servidor queda anotado como «acuse» y la lectura se conserva', async () => {
    const { fondo, bit } = await motor();
    red = 'acuseRaro';
    await lectura(fondo);
    expect(await tramo(bit)).toMatchObject({ acuse: 1 });
    expect(JSON.parse(tel.disco['divoox.cola-gps']!)).toHaveLength(1);
  });
  it('con la sesión ilegible queda anotado como «sesion»', async () => {
    const { fondo, bit } = await motor();
    ilegible.si = true;
    await lectura(fondo);
    expect(await tramo(bit)).toMatchObject({ sesion: 1 });
    expect(envios).toHaveLength(0);
  });
  it('sin ninguno de los tres casos, la cuenta no lleva campos nuevos', async () => {
    const { fondo, bit } = await motor();
    red = 'sinRed';
    await lectura(fondo);
    const t = await tramo(bit);
    expect(t.sinRed).toBe(1);
    expect(Object.keys(t)).not.toEqual(expect.arrayContaining(['vieja']));
    expect(t).not.toHaveProperty('acuse');
    expect(t).not.toHaveProperty('sesion');
  });
});

describe('C-UBICACION-NO-ENMUDECE · un cuerpo que no llega', () => {
  async function colgado() {
    const m = await motor();
    red = 'sinRed';
    await lectura(m.fondo);
    ahora += 200_000;
    red = 'cuerpoColgado';
    void lectura(m.fondo);
    await asentar();
    red = 'bien';
    return m;
  }
  it('el tope del envío cubre también el cuerpo: se corta y queda anotado', async () => {
    const { bit } = await colgado();
    await pasar(9_500);
    expect(await tramo(bit)).toMatchObject({ tiempoAgotado: 1 });
  });
  it('con los temporizadores detenidos (app detrás), la lectura siguiente suelta el envío colgado', async () => {
    const { fondo } = await colgado();
    ahora += 200_000;
    void lectura(fondo);
    await asentar();
    expect(aceptados()).toBe(1);
  });
});

describe('C-UBICACION-NO-ENMUDECE · la lectura que Android entrega tarde', () => {
  it('libre: pide una posición de ahora y manda esa', async () => {
    const { fondo } = await motor();
    fresca = 1;
    await lectura(fondo, 100);
    expect(envios).toMatchObject([{ aceptado: true, puntos: [{ lat: 8.7, edadMs: 1000 }] }]);
  });
  it('si no llega a tiempo, sale la vieja con su edad de verdad, y nunca como recién tomada', async () => {
    const { fondo } = await motor();
    fresca = 'nunca';
    for (let i = 0; i < 6; i++) {
      void lectura(fondo, 100);
      await pasar(5_000);
      ahora += 25_000;
    }
    expect(envios).toHaveLength(6);
    for (const e of envios) expect(e.puntos[0]!.edadMs).toBeGreaterThanOrEqual(100_000);
  });
  it('con los temporizadores detenidos, la entrega siguiente suelta a la que esperaba', async () => {
    const { fondo } = await motor();
    fresca = 'nunca';
    void lectura(fondo, 100);
    await asentar();
    expect(envios).toHaveLength(0);
    void lectura(fondo, 100, 8.61);
    await asentar();
    expect(envios).toMatchObject([{ puntos: [{ lat: 8.6, edadMs: 100_000 }] }]);
  });
  it('sin la app delante ni el servicio vivo no se pide nada', async () => {
    const { fondo } = await motor();
    fresca = 1;
    tel.servicio = { ...tel.servicio, vivo: false };
    await lectura(fondo, 100);
    expect(pedidas).toBe(0);
    expect(envios[0]!.puntos[0]!.edadMs).toBe(100_000);
  });
  it('con viaje, igual que siempre: no se pide otra', async () => {
    const { fondo } = await motor();
    fresca = 1;
    fondo.fijarViajeRastreado('v1');
    fondo.fijarModoRastreo('activo');
    await lectura(fondo, 100);
    expect(pedidas).toBe(0);
    expect(envios).toMatchObject([{ viajeId: 'v1', puntos: [{ lat: 8.6 }] }]);
  });
  it('una lectura de menos de 80 segundos sale directa', async () => {
    const { fondo } = await motor();
    fresca = 1;
    await lectura(fondo, 70);
    expect(pedidas).toBe(0);
    expect(aceptados()).toBe(1);
  });
  it('si hasta la recién pedida parece vieja, el reloj no cuadra: tras tres se rescata', async () => {
    const { fondo } = await motor();
    fresca = 100;
    for (let i = 0; i < 5; i++) {
      await lectura(fondo, 105);
      ahora += 30_000;
    }
    expect(aceptados()).toBeGreaterThan(0);
  });
});

describe('C-UBICACION-NO-ENMUDECE · al volver la red', () => {
  it('libre: lo guardado sale sin otra lectura, y solo la última posición', async () => {
    const { fondo } = await motor();
    red = 'sinRed';
    for (const lat of [8.6, 8.61, 8.62]) {
      await lectura(fondo, 1, lat);
      ahora += 1_000;
    }
    envios = [];
    red = 'bien';
    await pasar(16_000);
    expect(envios).toHaveLength(1);
    expect(envios[0]!.puntos).toHaveLength(1);
    expect(envios[0]!.puntos[0]!.lat).toBe(8.62);
    expect(envios[0]!.puntos[0]).not.toHaveProperty('libre');
    expect(tel.disco['divoox.cola-gps']).toBe('[]');
  });
  it('con viaje: sale todo, en el orden en que se recorrió', async () => {
    const { fondo } = await motor();
    fondo.fijarViajeRastreado('v1');
    fondo.fijarModoRastreo('activo');
    red = 'sinRed';
    for (const lat of [8.6, 8.61, 8.62]) {
      await lectura(fondo, 1, lat);
      ahora += 1_000;
    }
    envios = [];
    red = 'bien';
    await pasar(16_000);
    expect(envios.map((e) => [e.viajeId, e.puntos.map((p) => p.lat)])).toEqual([
      ['v1', [8.6, 8.61, 8.62]],
    ]);
  });
  it('un viaje terminado sin señal no pierde su recorrido al quedar libre', async () => {
    const { fondo } = await motor();
    fondo.fijarViajeRastreado('v1');
    fondo.fijarModoRastreo('activo');
    red = 'sinRed';
    await lectura(fondo, 1, 8.6);
    ahora += 1_000;
    await lectura(fondo, 1, 8.61);
    fondo.fijarViajeRastreado(null);
    fondo.fijarModoRastreo('libre');
    for (const lat of [8.62, 8.63]) {
      ahora += 1_000;
      await lectura(fondo, 1, lat);
    }
    envios = [];
    red = 'bien';
    await pasar(16_000);
    expect(envios.map((e) => [e.viajeId, e.puntos.map((p) => p.lat)])).toEqual([
      ['v1', [8.6, 8.61]],
      [undefined, [8.63]],
    ]);
  });
  it('sin red insiste cada 15 segundos; con el servidor caído espera cada vez más', async () => {
    const { fondo } = await motor();
    red = 'sinRed';
    await lectura(fondo);
    envios = [];
    for (let i = 0; i < 8; i++) await pasar(15_000);
    const sinRed = envios.length;
    red = 'caido';
    envios = [];
    for (let i = 0; i < 8; i++) await pasar(15_000);
    expect(sinRed).toBe(8);
    expect(envios.length).toBeLessThan(5);
  });
  it('desconectado no reintenta', async () => {
    const { fondo } = await motor();
    red = 'sinRed';
    await lectura(fondo);
    fondo.fijarModoRastreo('apagado');
    envios = [];
    red = 'bien';
    await pasar(60_000);
    expect(envios).toHaveLength(0);
  });
});

describe('C-UBICACION-NO-ENMUDECE · el reloj del teléfono', () => {
  const HORA = 3_600_000;
  it('lo guardado que sale viejo no cuenta para «tres viejas»', async () => {
    const { fondo } = await motor();
    for (let i = 0; i < 4; i++) {
      red = 'sinRed';
      await lectura(fondo);
      red = 'bien';
      ahora += 200_000;
      fresca = null;
      await vi.advanceTimersByTimeAsync(16_000);
    }
    expect(envios.filter((e) => e.puntos[0]!.edadMs! > 90_000).length).toBeGreaterThanOrEqual(3);
    expect(fondo.relojIncompatible()).toBe(false);
  });
  it('una hora adelantado y sin lectura nueva: la hora del servidor lo rescata en el acto', async () => {
    const { fondo } = await motor();
    adelanto = HORA;
    fresca = null;
    await lectura(fondo, 3_600 + 5);
    ahora += 15_000;
    await lectura(fondo, 3_600 + 5);
    expect(aceptados()).toBe(1);
    const edad = envios.at(-1)!.puntos[0]!.edadMs!;
    expect(edad).toBeGreaterThanOrEqual(5_000);
    expect(edad).toBeLessThan(10_000);
  });
  it('también con viaje, y sin mandarlo dos veces en la siguiente', async () => {
    const { fondo } = await motor();
    fondo.fijarViajeRastreado('v1');
    fondo.fijarModoRastreo('activo');
    adelanto = HORA;
    await lectura(fondo, 3_600 + 5);
    ahora += 30_000;
    await lectura(fondo, 3_600 + 5, 8.65);
    expect(aceptados()).toBe(1);
    envios = [];
    ahora += 30_000;
    await lectura(fondo, 3_600 + 5, 8.7);
    expect(envios).toHaveLength(1);
    expect(envios[0]).toMatchObject({ aceptado: true, viajeId: 'v1' });
  });
  it('con el reloj adelantado, una lectura que de verdad llegó tarde conserva su edad real', async () => {
    const { fondo } = await motor();
    adelanto = HORA;
    await lectura(fondo, 3_600 + 5);
    ahora += 15_000;
    await lectura(fondo, 3_600 + 300);
    const edad = envios.at(-1)!.puntos[0]!.edadMs!;
    expect(edad).toBeGreaterThanOrEqual(300_000);
    expect(edad).toBeLessThan(305_000);
  });
  it('con el reloj en hora, tres viejas nunca se convierten en recién tomadas', async () => {
    const { fondo } = await motor();
    adelanto = 0;
    fresca = 100;
    for (let i = 0; i < 6; i++) {
      await lectura(fondo, 105);
      ahora += 120_000;
    }
    expect(envios.length).toBeGreaterThanOrEqual(4);
    for (const e of envios) expect(e.puntos[0]!.edadMs).toBeGreaterThanOrEqual(100_000);
  });
  it.each([1, 3_595])(
    'si la hora de la lectura la pone el propio reloj adelantado, la tarde no pasa por nueva (primera de %s s)',
    async (primera) => {
      const { fondo } = await motor();
      adelanto = HORA;
      fresca = null;
      await lectura(fondo, primera);
      if (primera > 1) {
        ahora += 15_000;
        await lectura(fondo, 1);
      }
      ahora += 130_000;
      envios = [];
      await lectura(fondo, 3_595);
      expect(envios.length).toBeGreaterThanOrEqual(1);
      for (const e of envios) expect(e.puntos[0]!.edadMs).toBeGreaterThanOrEqual(3_595_000);
    },
  );
  it('al cambiar la hora del teléfono se vuelve a mirar de cero', async () => {
    const { fondo } = await motor();
    adelanto = 0;
    fresca = null;
    await lectura(fondo, 1);
    adelanto = HORA;
    for (let i = 0; i < 4; i++) {
      ahora += 130_000;
      await lectura(fondo, 3_600 + 5);
    }
    expect(envios.at(-1)).toMatchObject({ aceptado: true });
    expect(envios.at(-1)!.puntos[0]!.edadMs).toBeLessThan(10_000);
  });
  it('sin la hora del servidor y sin lectura nueva, gana la hora verdadera', async () => {
    const { fondo } = await motor();
    for (let i = 0; i < 6; i++) {
      await lectura(fondo, 3_600);
      ahora += 120_000;
    }
    for (const e of envios) expect(e.puntos[0]!.edadMs).toBeGreaterThanOrEqual(3_600_000);
  });
});

describe('C-UBICACION-NO-ENMUDECE · recibida y no guardada', () => {
  const minutos = async (fondo: Parameters<typeof lectura>[0], n: number) => {
    for (let i = 0; i < n * 4; i++) {
      await lectura(fondo, 1, 8.6 + i / 100);
      await pasar(15_000);
    }
  };
  it('libre: el reenvío se espacia, con tope de 30 segundos, y al guardarse vuelve a la normalidad', async () => {
    const { fondo } = await motor();
    sinGuardar = true;
    await minutos(fondo, 10);
    expect(envios.length).toBeGreaterThanOrEqual(15);
    expect(envios.length).toBeLessThanOrEqual(24);
    sinGuardar = false;
    await minutos(fondo, 1);
    envios = [];
    await minutos(fondo, 1);
    expect(envios).toHaveLength(4);
  });
  it.each(['viaje', 'modo'])('la espera de libre no la hereda el %s nuevo', async (cambia) => {
    const { fondo } = await motor();
    sinGuardar = true;
    await minutos(fondo, 5);
    // Se deja la espera recién puesta: la última lectura acaba de salir y no se guardó.
    for (let i = 0; i < 4 && !envios.length; i++) await lectura(fondo, 1, 8.9 + i / 100);
    envios = [];
    for (let i = 0; i < 4 && !envios.length; i++) {
      await pasar(15_000);
      await lectura(fondo, 1, 9 + i / 100);
    }
    expect(envios).toHaveLength(1);
    envios = [];
    if (cambia === 'viaje') fondo.fijarViajeRastreado('v1');
    fondo.fijarModoRastreo('activo');
    await pasar(5_000);
    await lectura(fondo, 1, 9.5);
    expect(envios).toHaveLength(1);
  });
  it('con viaje: se espacia hasta 30 segundos y no se pierde ningún punto', async () => {
    const { fondo } = await motor();
    fondo.fijarViajeRastreado('v1');
    fondo.fijarModoRastreo('activo');
    sinGuardar = true;
    await minutos(fondo, 5);
    await pasar(30_000);
    expect(envios.length).toBeLessThanOrEqual(12);
    const lats = envios.flatMap((e) => e.puntos.map((p) => Math.round(p.lat * 100)));
    expect(lats).toEqual(Array.from({ length: 20 }, (_, i) => 860 + i));
    expect(envios.every((e) => e.viajeId === 'v1')).toBe(true);
  });
});
