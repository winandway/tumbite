import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { modoRastreo } from '@tumbite/compartido';

/**
 * C-SERVICIO-REVIVE (28 dic 2026) — todos los países, Driver Android. La tarea de los avisos de VERDAD con
 * un teléfono de mentira: la app sigue viva detrás, la tarea consta como registrada y el servicio murió.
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
  leerTokenConEstado: async () => ({ token: tel.token, ilegible: false }),
  leerTokenGuardado: async () => tel.token,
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

const DESPERTAR = { data: { data: { tipo: 'rearmar_ubicacion' } } };
const OFERTA = { data: { oferta: true } };
const TEXTOS = { titulo: 'Divoox Driver', cuerpo: 'x' };
let envios: { url: string; cuerpo: Record<string, unknown> }[];
let red: boolean;
async function abrir() {
  vi.resetModules();
  const fondo = await import('./ubicacionFondo');
  const servicio = await import('./servicioUbicacion');
  // Como la entrada de Driver al abrir con la sesión dentro: la bitácora sabe de quién es lo que anota.
  await (await import('./bitacoraCortes')).bitacoraDueno('conductor-de-prueba');
  fondo.fijarModoRastreo('libre');
  const aviso = (x: { data: unknown }) => tel.tareas[fondo.TAREA_DESPERTAR]!(x);
  return { fondo, servicio, aviso };
}
const posiciones = () => envios.filter((e) => e.url.endsWith('/repartidor/ubicacion'));
const constancias = () => envios.filter((e) => e.url.endsWith('/datos/app/error'));
/** Deja correr lo que quedó suelto (la constancia sale sin que nadie la espere). */
const asentar = () => new Promise((listo) => setTimeout(listo, 20));

beforeEach(() => {
  tel.relevoConfirmado.mockClear();
  tel.token = 't';
  Object.assign(tel, {
    disco: {},
    pasos: [],
    paradas: [],
    app: 'background',
    registrada: true,
    servicio: { vivo: false, motivo: null, detalle: null, en: 1 },
    deja: true,
    rompe: false,
    restringida: false,
    motivoAlNegar: null,
    fondo: true,
    gps: true,
    precision: 'fine',
    lectura: { edadMs: 5_000, metros: 20 },
    corte: null,
    nativo: {
      marca: false,
      enCola: 0,
      discoPendiente: false,
      vivo: false,
      ultimoEnvioEn: null,
      ultimoLatidoEn: null,
      noArranca: false,
      enPaquete: false,
      sesion: null,
      paradoPor: null,
      oyentes: [],
    },
  });
  envios = [];
  red = true;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.stubGlobal('fetch', async (url: string, init: { body?: string }) => {
    if (!red) throw new Error('sin red');
    const cuerpo = JSON.parse(init.body ?? '{}') as Record<string, unknown>;
    envios.push({ url, cuerpo });
    if (url.endsWith('/repartidor/ubicacion')) return Response.json({ ok: true, guardado: true });
    if (url.endsWith('/repartidor/ubicaciones'))
      return Response.json({
        ok: true,
        guardado: true,
        recibidos: (cuerpo.puntos as unknown[]).length,
      });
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

  it('sin una lectura del último minuto manda la de hasta 80 s, con su edad de verdad', async () => {
    tel.lectura = { edadMs: 70_000, metros: 40 };
    const { aviso } = await abrir();
    await aviso(DESPERTAR);
    expect(posiciones()).toHaveLength(1);
    expect(posiciones()[0]!.cuerpo.precision).toBe(40);
    expect(posiciones()[0]!.cuerpo.edadMs).toBeGreaterThanOrEqual(70_000);
  });

  it('una lectura de más de cien metros no sale nunca, ni reciente ni vieja', async () => {
    const { aviso } = await abrir();
    for (const edadMs of [5_000, 70_000]) {
      tel.lectura = { edadMs, metros: 900 };
      await aviso(DESPERTAR);
    }
    expect(posiciones()).toHaveLength(0);
  });

  it('un arranque que lanza desde atrás no gasta la constancia del día', async () => {
    tel.registrada = false;
    const { aviso, servicio } = await abrir();
    await aviso(DESPERTAR);
    await asentar();
    expect(tel.pasos).toEqual(['armar']);
    expect(servicio.negativasSeguidas()).toBe(1);
    expect(constancias()).toHaveLength(0);
    expect(tel.disco['divoox.servicio-negado']).toBeUndefined();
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

describe('C-BATERIA-EN-VIAJE: restricción de Android con Driver al frente', () => {
  async function viaje(nativo = true) {
    const { fondo } = await abrir();
    tel.app = 'active';
    tel.nativo.marca = nativo;
    tel.registrada = false;
    await fondo.cuentaDeRastreo('cuenta-a');
    fondo.fijarModoRastreo('activo');
    fondo.fijarViajeRastreado('viaje-a');
    tel.pasos.length = 0;
    const cambiar = vi.fn();
    const sesion = { conectada: true };
    const mirar = fondo.observarRestriccionBateria(TEXTOS, () => sesion.conectada, cambiar);
    return { fondo, mirar, cambiar, sesion };
  }

  it('ningún aviso por optimización, lectura desconocida o app detrás, uno por restricción confirmada', async () => {
    const { mirar, cambiar } = await viaje();
    mirar();
    tel.restringida = null;
    mirar();
    tel.app = 'background';
    tel.restringida = true;
    mirar();
    expect(cambiar).not.toHaveBeenCalledWith(true);
    tel.app = 'active';
    mirar();
    mirar();
    expect(cambiar.mock.calls.filter(([v]) => v === true)).toHaveLength(1);
    tel.restringida = null;
    mirar();
    await asentar();
    expect(tel.pasos).toEqual([]);
  });
  it.each(['viaje', 'desconexión', 'cuenta', 'token', 'vigente'])(
    'Expo pasa detrás al leer el permiso de fondo y vuelve con cambio de %s',
    async (caso) => {
      const { fondo, mirar, sesion } = await viaje(false);
      const { AppState } = await import('react-native');
      const servicio = await import('./servicioUbicacion');
      const location = await import('expo-location');
      const oyentes = new Set<() => void>();
      const evento = vi.spyOn(AppState, 'addEventListener').mockImplementation((tipo, f) => {
        const volver = () => (f as (estado: 'active') => void)('active');
        if (tipo === 'change') oyentes.add(volver);
        return {
          remove: () => {
            oyentes.delete(volver);
          },
        };
      });
      tel.registrada = true;
      servicio.anotarArranqueFallido('otro', false);
      const permiso = vi
        .spyOn(location, 'getBackgroundPermissionsAsync')
        .mockImplementationOnce(async () => {
          tel.app = 'background';
          return { granted: true } as Awaited<
            ReturnType<typeof location.getBackgroundPermissionsAsync>
          >;
        });
      try {
        tel.restringida = true;
        mirar();
        tel.restringida = false;
        mirar();
        await asentar();
        expect(permiso).toHaveBeenCalled();
        expect(tel.servicio.vivo).toBe(false);
        expect(tel.pasos).not.toContain('DETENER');
        if (caso === 'viaje') fondo.fijarViajeRastreado('viaje-b');
        if (caso === 'desconexión') {
          sesion.conectada = false;
          fondo.fijarModoRastreo('apagado');
          await fondo.detenerUbicacionFondo();
        }
        if (caso === 'cuenta') await fondo.cuentaDeRastreo('cuenta-b');
        if (caso === 'token') tel.token = 'otra-sesion';
        if (caso === 'cuenta' || caso === 'desconexión') tel.registrada = false;
        tel.pasos.length = 0;
        tel.app = 'active';
        const pendientes = oyentes.size;
        for (const volver of [...oyentes]) volver();
        // La vuelta normal de Inicio pasa primero por el control que conserva el viaje.
        const atendida = mirar();
        await asentar();
        expect(tel.pasos).toEqual(caso === 'vigente' ? ['DETENER', 'armar'] : []);
        expect(tel.servicio.vivo).toBe(caso === 'vigente');
        expect(posiciones()).toHaveLength(0);
        expect(pendientes).toBe(0);
        expect(atendida).toBe(true);
      } finally {
        permiso.mockRestore();
        evento.mockRestore();
      }
    },
  );
  it.each(['nativo', 'expo', 'nativo vivo'])(
    'al liberarla una vez con %s no elige motor ni inventa un acuse',
    async (caso) => {
      const { fondo, mirar, cambiar } = await viaje(caso !== 'expo');
      tel.nativo.vivo = caso === 'nativo vivo';
      tel.restringida = true;
      mirar();
      tel.restringida = false;
      expect(mirar()).toBe(true);
      mirar();
      await asentar();
      mirar();
      await asentar();
      expect(cambiar).toHaveBeenLastCalledWith(false);
      expect(tel.pasos.filter((p) => p.startsWith('nativo:iniciar'))).toHaveLength(
        caso === 'nativo' ? 1 : 0,
      );
      expect(tel.pasos.filter((p) => p === 'armar')).toHaveLength(caso === 'expo' ? 1 : 0);
      if (caso !== 'expo') expect(tel.pasos.filter((p) => p === 'nativo:lectura')).toHaveLength(1);
      expect(tel.pasos.join(' ')).not.toContain('nativo:elegir');
      expect(await fondo.ultimoEnvioAceptado()).toBeNull();
      expect(posiciones()).toHaveLength(0);
    },
  );
  it.each([
    'desconectado',
    'sesión',
    'viaje',
    'token',
    'servidor',
    'fondo',
    'otra restricción',
    'desmontado',
  ])('una respuesta tardía no recupera ante cambio de %s', async (caso) => {
    const { fondo, mirar, sesion } = await viaje();
    tel.restringida = true;
    mirar();
    await asentar();
    tel.restringida = false;
    mirar();
    if (caso === 'desconectado') fondo.fijarModoRastreo('apagado');
    if (caso === 'sesión') await fondo.cuentaDeRastreo('cuenta-b');
    if (caso === 'viaje') fondo.fijarViajeRastreado('viaje-b');
    if (caso === 'token') tel.token = 'otra-sesion';
    if (caso === 'servidor') tel.nativo.paradoPor = 'desconectado_por_servidor';
    if (caso === 'fondo') tel.app = 'background';
    if (caso === 'otra restricción') tel.restringida = true;
    if (caso === 'desmontado') sesion.conectada = false;
    await asentar();
    expect(tel.pasos.join(' ')).not.toMatch(/iniciar:|nativo:lectura|armar/);
    expect(posiciones()).toHaveLength(0);
  });
  it.each([
    'viaje',
    'token',
    'desconectado',
    'sesión',
    'permiso denegado',
    'cambia y vuelve',
    'permiso con error',
  ])('mientras Android responde al rearmar cambia %s', async (caso) => {
    const { fondo, mirar, sesion } = await viaje();
    const location = await import('expo-location');
    const espera = Promise.withResolvers<void>();
    const pidio = Promise.withResolvers<void>();
    const ver = vi
      .spyOn(location, 'getForegroundPermissionsAsync')
      .mockImplementationOnce(async () => {
        pidio.resolve();
        await espera.promise;
        if (caso === 'permiso con error') throw new Error('lectura interrumpida');
        return { granted: caso !== 'permiso denegado', status: 'granted' } as Awaited<
          ReturnType<typeof location.getForegroundPermissionsAsync>
        >;
      });
    tel.restringida = true;
    mirar();
    tel.restringida = false;
    mirar();
    await pidio.promise;
    if (caso === 'viaje' || caso === 'cambia y vuelve') fondo.fijarViajeRastreado('viaje-b');
    if (caso === 'cambia y vuelve') fondo.fijarViajeRastreado('viaje-a');
    if (caso === 'token') tel.token = 'otra-sesion';
    if (caso === 'desconectado' || caso === 'permiso con error') sesion.conectada = false;
    if (caso === 'sesión') await fondo.cuentaDeRastreo(null);
    espera.resolve();
    await asentar();
    ver.mockRestore();
    expect(tel.pasos.join(' ')).not.toMatch(/iniciar:|nativo:lectura|armar/);
    expect(posiciones()).toHaveLength(0);
    expect((await import('./servicioUbicacion')).negativasSeguidas()).toBe(0);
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
  it('armado por esta misma app, con lecturas recientes, y Android le quitó el primer plano: se rearma', async () => {
    const { fondo, servicio } = await abrir();
    tel.registrada = false;
    tel.app = 'active';
    await fondo.iniciarUbicacionFondo(TEXTOS);
    tel.registrada = true;
    expect(await fondo.iniciarUbicacionFondo(TEXTOS)).toBe(true);
    expect(tel.pasos).toEqual(['armar']);
    // Detrás, Android se lo quita. El conductor abre la app o toca la notificación fija.
    tel.servicio = { ...tel.servicio, vivo: false };
    expect(servicio.servicioEnPrimerPlano()).toBe(false);
    await fondo.iniciarUbicacionFondo(TEXTOS);
    expect(tel.pasos).toEqual(['armar', 'DETENER', 'armar']);
    expect(servicio.servicioEnPrimerPlano()).toBe(true);
  });
  it('lo que Android negó detrás no hace esperar al que abre la app; lo negado delante, sí', async () => {
    tel.deja = false;
    const { aviso, fondo, servicio } = await abrir();
    await aviso(DESPERTAR);
    expect(servicio.negativasSeguidas()).toBe(1);
    expect(servicio.tocaIntentar(true)).toBe(false);
    tel.app = 'active';
    await fondo.iniciarUbicacionFondo(TEXTOS);
    expect(tel.pasos).toEqual(['levantar:aviso', 'DETENER', 'armar']);
    servicio.anotarArranqueFallido('otro', true);
    expect(servicio.tocaIntentar(true)).toBe(false);
  });
  it('un arranque que falla queda dicho, no se traga', async () => {
    const { fondo, servicio } = await abrir();
    tel.registrada = false;
    await fondo.iniciarUbicacionFondo(TEXTOS);
    expect(servicio.negativasSeguidas()).toBe(1);
    expect(servicio.loQuePaso().negadoEn).not.toBeNull();
  });
  it('y tampoco gasta la constancia: esa es para lo que dice el servicio, no para cualquier error', async () => {
    const { fondo } = await abrir();
    tel.registrada = false;
    await fondo.iniciarUbicacionFondo(TEXTOS);
    await asentar();
    expect(constancias()).toHaveLength(0);
    expect(tel.disco['divoox.servicio-negado']).toBeUndefined();
  });
  it('la negativa que sí dijo el servicio la sigue contando', async () => {
    const { fondo } = await abrir();
    tel.app = 'active';
    tel.servicio = { vivo: true, motivo: null, detalle: 'SecurityException: no', en: Date.now() };
    await fondo.iniciarUbicacionFondo(TEXTOS);
    await vi.waitFor(() => expect(constancias()).toHaveLength(1));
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

describe('C-SERVICIO-REVIVE: Android le quitó el primer plano', () => {
  const textoContado = () => String(constancias()[0]?.cuerpo.mensaje);
  it('levantar no lo devolvió: se anota la causa que dijo el servicio, una sola vez', async () => {
    tel.deja = false;
    tel.motivoAlNegar = 'bateria_restringida';
    const { aviso, servicio } = await abrir();
    await aviso(DESPERTAR);
    expect(servicio.negativasSeguidas()).toBe(1);
    await vi.waitFor(() => expect(constancias()).toHaveLength(1));
    expect(textoContado()).toContain('bateria_restringida');
  });
  it('lo que el pulso dejó dicho con la app dormida se cuenta al volver', async () => {
    tel.servicio = { vivo: false, motivo: 'quitado', detalle: 'sin primer plano', en: 5 };
    const { fondo } = await abrir();
    await fondo.iniciarUbicacionFondo(TEXTOS);
    await vi.waitFor(() => expect(constancias()).toHaveLength(1));
    expect(textoContado()).toContain('quitado');
  });
  it('la batería restringida queda lista para el aviso, aunque el servicio viva', async () => {
    tel.app = 'active';
    tel.restringida = true;
    const { fondo, servicio } = await abrir();
    await fondo.iniciarUbicacionFondo(TEXTOS);
    await vi.waitFor(() => expect(servicio.loQuePaso().falla?.cual).toBe('bateria_restringida'));
    expect(servicio.bateriaRestringida()).toBe(true);
  });
  it('si el conductor la quita por su cuenta, al volver el aviso se va y el servicio se arma ya', async () => {
    tel.deja = false;
    tel.restringida = true;
    tel.motivoAlNegar = 'bateria_restringida';
    const { aviso, fondo, servicio } = await abrir();
    await aviso(DESPERTAR);
    await fondo.iniciarUbicacionFondo(TEXTOS);
    await vi.waitFor(() => expect(servicio.avisoAhora()).toBe('bateria'));
    tel.pasos = [];
    tel.restringida = false;
    tel.app = 'active';
    const armado = fondo.iniciarUbicacionFondo(TEXTOS);
    expect(servicio.avisoAhora()).toBeNull();
    await armado;
    expect(tel.pasos).toEqual(['DETENER', 'armar']);
    expect(servicio.negativasSeguidas()).toBe(0);
  });
  it('si sigue restringida, o no se sabe, el aviso no se quita', async () => {
    tel.deja = false;
    tel.restringida = true;
    tel.motivoAlNegar = 'bateria_restringida';
    const { aviso, servicio } = await abrir();
    await aviso(DESPERTAR);
    for (const r of [true, null]) {
      tel.restringida = r;
      servicio.olvidarBateriaLibre();
      expect(servicio.avisoAhora()).toBe('bateria');
    }
  });
  it('faltar «todo el tiempo» no se cuenta como servicio caído', async () => {
    tel.servicio = { vivo: false, motivo: 'mientras_se_usa', detalle: 'falta', en: 5 };
    const { fondo } = await abrir();
    await fondo.iniciarUbicacionFondo(TEXTOS);
    await asentar();
    expect(constancias()).toHaveLength(0);
  });
  it('el aviso lo dice con su paso, en los dos idiomas', () => {
    const f = readFileSync(join(__dirname, 'piezas/AvisoServicioUbicacion.tsx'), 'utf8');
    expect(f).toContain('Quita la restricción de batería de Driver');
    expect(f).toContain('Remove Driver’s battery restriction');
    expect(f).toContain("aviso === 'bateria' ? t.bateria");
  });
});

describe('C-SERVICIO-REVIVE: la causa viaja en el informe del corte que ya salía', () => {
  const HACE_10_MIN = () => String(Date.now() - 600_000);
  it.each([false, true])(
    'C-ESTADO-DEL-TELEFONO · un acuse con guardado=%s controla reloj y corte',
    async (guardado) => {
      const { fondo } = await abrir();
      const anterior = HACE_10_MIN();
      tel.disco['divoox.rastreo-ultimo-exito'] = anterior;
      const previo = globalThis.fetch;
      vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
        url.endsWith('/repartidor/ubicacion')
          ? Promise.resolve(Response.json({ ok: true, guardado }))
          : previo(url, init),
      );
      await fondo.enviarUbicacionConCola(
        { lat: 8, lng: -62, precision: 8, simulada: false },
        'libre',
        true,
      );
      await asentar();
      if (guardado) {
        expect(await fondo.ultimoEnvioAceptado()).toBeGreaterThan(Number(anterior));
        expect(tel.corte).not.toBeNull();
      } else {
        expect(await fondo.ultimoEnvioAceptado()).toBe(Number(anterior));
        expect(tel.corte).toBeNull();
      }
    },
  );
  it('dice que lo levantó el aviso, sin una petición más', async () => {
    const { aviso } = await abrir();
    tel.disco['divoox.rastreo-ultimo-exito'] = HACE_10_MIN();
    await aviso(DESPERTAR);
    await vi.waitFor(() => expect(tel.corte).toMatchObject({ origen: 'arranque', causa: 'aviso' }));
    // La posición y, aparte, la fila del corte para la bitácora (C-BITACORA-CORTES): nada más.
    expect(envios.filter((e) => !e.url.endsWith('/repartidor/bitacora-cortes'))).toHaveLength(1);
    expect(envios).toHaveLength(2);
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

  it('C-BITACORA-CORTES: la fila del corte viaja con lo que pasó en el tramo y con el teléfono', async () => {
    tel.servicio.vivo = true;
    const { fondo } = await abrir();
    tel.disco['divoox.rastreo-ultimo-exito'] = HACE_10_MIN();
    const punto = { lat: 8.3, lng: -62.7, precision: 10, simulada: false };
    red = false;
    await fondo.enviarUbicacionConCola(punto, 'libre', true);
    // Android destruye el motor de JavaScript: la cuenta tiene que estar en el disco.
    const guardada = JSON.parse(tel.disco['divoox.bitacora-cortes']!) as {
      tramo: { sinRed: number };
    };
    expect(guardada.tramo.sinRed).toBe(1);
    red = true;
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 130_000);
    await fondo.enviarUbicacionConCola(punto, 'libre', true);
    vi.mocked(Date.now).mockRestore();
    const bitacora = envios.filter((e) => e.url.endsWith('/repartidor/bitacora-cortes'));
    expect(bitacora).toHaveLength(1);
    const [fila] = bitacora[0]!.cuerpo.cortes as Record<string, unknown>[];
    expect(fila).toMatchObject({
      // El primer envío bueno de este proceso: lo revivió un arranque.
      origen: 'arranque',
      causa: 'internet',
      motor: 'viejo',
      conViaje: false,
      tramo: { sinRed: 1, lecturas: 0, tiempoAgotado: 0 },
      alVolver: { pantalla: false, restringida: true, servicio: true, primerPlano: true },
      muerte: { razon: 'low_memory', importancia: 400 },
      marca: 'marca-de-prueba',
      modelo: 'modelo-de-prueba',
    });
    expect(fila!.s).toBeGreaterThanOrEqual(600);
    // Sin ubicación: la fila no lleva ninguna coordenada.
    expect(JSON.stringify(bitacora[0]!.cuerpo)).not.toMatch(/"lat"|"lng"|8\.3|-62\.7/);
    // El servidor la recibió: sale de lo pendiente y no vuelve a viajar.
    await fondo.enviarUbicacionConCola(punto, 'libre', true);
    expect(envios.filter((e) => e.url.endsWith('/repartidor/bitacora-cortes'))).toHaveLength(1);
  });

  it('C-BITACORA-CORTES: desconectarse deja la conexión cerrada, con sus horas, lista para viajar', async () => {
    const { fondo } = await abrir();
    await fondo.enviarUbicacionConCola(
      { lat: 8.3, lng: -62.7, precision: 10, simulada: false },
      'libre',
      true,
    );
    fondo.fijarModoRastreo('apagado');
    await asentar();
    const l = JSON.parse(tel.disco['divoox.bitacora-cortes']!) as {
      sesion: unknown;
      pendientes: { sesiones: Record<string, unknown>[] };
    };
    expect(l.sesion).toBeNull();
    expect(l.pendientes.sesiones).toHaveLength(1);
    expect(l.pendientes.sesiones[0]).toMatchObject({
      cierre: 'desconectado',
      motor: 'viejo',
      total: { enviosBuenos: 1 },
    });
    expect(l.pendientes.sesiones[0]!.desconectadoEn).toBeGreaterThanOrEqual(
      l.pendientes.sesiones[0]!.conectadoEn as number,
    );
  });
});

describe('C-RASTREO-NATIVO: el motor nativo solo manda en la copia de pruebas', () => {
  const nativos = () => tel.pasos.filter((p) => p.startsWith('nativo:'));

  it('en la tienda (sin la marca) Driver no le pide nada al motor nativo', async () => {
    tel.app = 'active';
    tel.registrada = false;
    const { fondo, aviso } = await abrir();
    fondo.fijarViajeRastreado('viaje-de-prueba-1');
    fondo.fijarModoRastreo('activo');
    await fondo.iniciarUbicacionFondo(TEXTOS);
    tel.app = 'background';
    tel.registrada = true;
    tel.servicio.vivo = false;
    await aviso(DESPERTAR);
    await fondo.detenerUbicacionFondo();
    expect(nativos()).toEqual([]);
    // Y el motor de siempre trabajó como siempre.
    expect(tel.pasos).toEqual(['armar', 'levantar:aviso', 'DETENER']);
  });

  it('con la marca: al conectarse entrega la sesión y arranca el nativo; el de siempre no se arma', async () => {
    tel.nativo.marca = true;
    tel.app = 'active';
    tel.registrada = false;
    const { fondo } = await abrir();
    fondo.fijarViajeRastreado('viaje-de-prueba-1');
    tel.pasos.length = 0;
    expect(await fondo.iniciarUbicacionFondo(TEXTOS)).toBe(true);
    expect(tel.pasos).toEqual([
      'nativo:sesion:https://prueba.test',
      'nativo:viaje:viaje-de-prueba-1:libre',
      'nativo:iniciar:conectar',
    ]);
    expect(tel.nativo.sesion).toBe('t');
  });

  it('con la marca: si el servicio dice que el viaje ya no es suyo, sale el mismo aviso y el viaje se suelta', async () => {
    tel.nativo.marca = true;
    tel.app = 'active';
    tel.registrada = false;
    const { fondo } = await abrir();
    const avisos: unknown[] = [];
    fondo.alPerderViaje((p) => avisos.push(p));
    fondo.fijarViajeRastreado('viaje-de-prueba-1');
    await fondo.iniciarUbicacionFondo(TEXTOS);
    await fondo.iniciarUbicacionFondo(TEXTOS);
    expect(tel.nativo.oyentes).toHaveLength(1);
    tel.pasos.length = 0;
    // Un aviso atrasado de OTRO viaje no tumba el que está en curso.
    tel.nativo.oyentes[0]!({ viajeId: 'viaje-de-prueba-0' });
    expect(avisos).toEqual([]);
    tel.nativo.oyentes[0]!({ viajeId: 'viaje-de-prueba-1' });
    expect(avisos).toEqual([null]);
    expect(tel.pasos).toEqual(['nativo:viaje:-:libre']);
    await fondo.detenerUbicacionFondo();
    expect(tel.nativo.oyentes).toHaveLength(0);
  });

  it('con la marca: la tarea de siempre se detiene SOLO cuando el nativo ya quedó en primer plano', async () => {
    tel.nativo.marca = true;
    tel.app = 'active';
    tel.registrada = true;
    const { fondo } = await abrir();
    tel.pasos.length = 0;
    expect(await fondo.iniciarUbicacionFondo(TEXTOS)).toBe(true);
    expect(tel.pasos).not.toContain('armar');
    expect(tel.pasos.at(-1)).toBe('DETENER');
    expect(tel.pasos.indexOf('nativo:iniciar:conectar')).toBeLessThan(tel.pasos.indexOf('DETENER'));
    expect(tel.nativo.vivo).toBe(true);
    // La parada del de siempre queda escrita en el registro del motor, con su motivo, DESPUÉS de
    // detenerlo: así el orden se puede probar en un teléfono.
    expect(tel.paradas).toEqual([`cambio_a_nativo@${tel.pasos.length}`]);
    // Sin nada que detener no se escribe nada.
    tel.registrada = false;
    tel.paradas.length = 0;
    tel.nativo.vivo = false;
    expect(await fondo.iniciarUbicacionFondo(TEXTOS)).toBe(true);
    expect(tel.paradas).toEqual([]);
  });

  it('con la marca: si el nativo NO arranca, el de siempre que estaba vivo no se toca y el nativo queda parado', async () => {
    tel.nativo.marca = true;
    tel.nativo.noArranca = true;
    tel.app = 'active';
    tel.registrada = true;
    tel.servicio = { ...tel.servicio, vivo: true };
    const { fondo } = await abrir();
    tel.pasos.length = 0;
    expect(await fondo.iniciarUbicacionFondo(TEXTOS)).toBe(true);
    expect(tel.pasos).not.toContain('DETENER');
    expect(tel.pasos.filter((x) => x.startsWith('nativo:')).slice(-2)).toEqual([
      'nativo:iniciar:conectar',
      'nativo:detener:no_arranco',
    ]);
    // Y no lo vuelve a intentar en cada vuelta: hasta la próxima conexión manda el de siempre.
    tel.pasos.length = 0;
    await fondo.iniciarUbicacionFondo(TEXTOS);
    expect(tel.pasos.filter((x) => x.startsWith('nativo:'))).toEqual([]);
  });

  it('con la marca: si el nativo NO arranca y no había nada armado, se arma el de siempre: nunca sin rastreo', async () => {
    tel.nativo.marca = true;
    tel.nativo.noArranca = true;
    tel.app = 'active';
    tel.registrada = false;
    const { fondo } = await abrir();
    tel.pasos.length = 0;
    expect(await fondo.iniciarUbicacionFondo(TEXTOS)).toBe(true);
    expect(tel.pasos).toContain('nativo:detener:no_arranco');
    expect(tel.pasos.at(-1)).toBe('armar');
    expect(tel.servicio.vivo).toBe(true);
  });

  it('al conectarse le pregunta al servidor UNA vez qué motor usa; con un viaje en curso no pregunta ni cambia', async () => {
    const CON_EXPLICACION = {
      ...TEXTOS,
      explicacion: { titulo: 'x', cuerpo: 'x', seguir: 'x', ahoraNo: 'x' },
    };
    const preguntas = () => envios.filter((e) => e.url.endsWith('/datos/repartidor/motor-rastreo'));
    tel.nativo.enPaquete = true;
    tel.app = 'active';
    tel.registrada = false;
    const { fondo } = await abrir();
    // En viaje: ni una pregunta, ni una elección.
    fondo.fijarViajeRastreado('viaje-de-prueba-1');
    await fondo.iniciarUbicacionFondo(CON_EXPLICACION);
    expect(preguntas()).toHaveLength(0);
    expect(tel.pasos.filter((x) => x.startsWith('nativo:elegir'))).toEqual([]);
    // Con trabajo activo y sin viaje fijado, tampoco.
    fondo.fijarViajeRastreado(null);
    fondo.fijarModoRastreo('activo');
    await fondo.iniciarUbicacionFondo(CON_EXPLICACION);
    expect(preguntas()).toHaveLength(0);
    // Libre: pregunta una vez y elige lo que dijo el servidor (aquí la respuesta no trae «nativo»: no).
    fondo.fijarModoRastreo('libre');
    await fondo.iniciarUbicacionFondo(CON_EXPLICACION);
    expect(preguntas()).toHaveLength(1);
    expect(tel.pasos.filter((x) => x.startsWith('nativo:elegir'))).toEqual(['nativo:elegir:false']);
    // Y sin la llamada de conectarse (la vuelta al frente) no pregunta otra vez.
    await fondo.iniciarUbicacionFondo(TEXTOS);
    expect(preguntas()).toHaveLength(1);
  });

  it('con la marca: desconectarse borra la sesión nativa y apaga el servicio', async () => {
    tel.nativo = { ...tel.nativo, marca: true, vivo: true, sesion: 't', oyentes: [] };
    tel.registrada = false;
    const { fondo } = await abrir();
    tel.pasos.length = 0;
    await fondo.detenerUbicacionFondo();
    expect(tel.pasos).toEqual(['nativo:detener:desconectado']);
    expect(tel.nativo).toMatchObject({ marca: true, vivo: false, sesion: null, oyentes: [] });
  });

  it('con la marca: el aviso del servidor levanta el nativo muerto y no toca uno vivo', async () => {
    tel.nativo.marca = true;
    tel.registrada = false;
    const { aviso } = await abrir();
    tel.pasos.length = 0;
    await aviso(DESPERTAR);
    expect(tel.pasos).not.toContain('armar');
    expect(tel.pasos).not.toContain('levantar:aviso');
    expect(tel.pasos.at(-1)).toBe('nativo:iniciar:aviso');
    tel.pasos.length = 0;
    await aviso(DESPERTAR);
    expect(tel.pasos).toEqual([]);
  });

  it('el servidor lo desconectó y el motor nativo paró: el aviso NO levanta ningún motor', async () => {
    tel.nativo.marca = true;
    tel.registrada = false;
    const { aviso } = await abrir();
    tel.nativo.paradoPor = 'desconectado_por_servidor';
    tel.pasos.length = 0;
    envios.length = 0;
    await aviso(DESPERTAR);
    expect(tel.pasos).toEqual([]);
    expect(posiciones()).toHaveLength(0);
    // Parado por otra causa (o nunca parado), el aviso sí lo levanta.
    tel.nativo.paradoPor = null;
    await aviso(DESPERTAR);
    expect(tel.pasos.at(-1)).toBe('nativo:iniciar:aviso');
  });

  it('con la marca: el viaje y el modo llegan al nativo cuando cambian', async () => {
    tel.nativo.marca = true;
    const { fondo } = await abrir();
    tel.pasos.length = 0;
    fondo.fijarViajeRastreado('viaje-de-prueba-2');
    fondo.fijarModoRastreo('activo');
    expect(tel.pasos).toEqual([
      'nativo:viaje:viaje-de-prueba-2:libre',
      'nativo:viaje:viaje-de-prueba-2:activo',
    ]);
  });

  it('con la marca: una ruta de Flex en marcha llega al nativo como «con trabajo», sin viaje y aunque la ficha diga desconectado', async () => {
    tel.nativo.marca = true;
    const { fondo } = await abrir();
    tel.pasos.length = 0;
    // Lo que calcula la pantalla de inicio con una ruta cargando o repartiendo y «conectado» en falso.
    const modo = modoRastreo({ conectado: false, rutaFlexActiva: true });
    expect(modo).toBe('activo');
    fondo.fijarModoRastreo(modo);
    expect(tel.pasos).toEqual(['nativo:viaje:-:activo']);
    // Y la pantalla se lo pasa así: la ruta ya en marcha, no solo ofrecida.
    const inicio = readFileSync(join(__dirname, 'Inicio.tsx'), 'utf8');
    expect(inicio).toContain(
      "rutaFlexActiva: rutaFlex?.estado === 'en_carga' || rutaFlex?.estado === 'en_curso',",
    );
  });
});

describe('C-UN-EMISOR-GPS · traspaso entre motores', () => {
  const punto = { lat: 8, lng: -62, precision: 8, simulada: false };
  const conectar = {
    ...TEXTOS,
    explicacion: { titulo: 'x', cuerpo: 'x', seguir: 'x', ahoraNo: 'x' },
  };
  const arrancar = async () => {
    tel.app = 'active';
    tel.registrada = false;
    tel.nativo.enPaquete = true;
    tel.nativo.marca = true;
    const { fondo } = await abrir();
    await fondo.iniciarUbicacionFondo(TEXTOS);
    return fondo;
  };

  it('nativo vivo: ni la pantalla ni una tarea tardía vuelven a enviar por Expo', async () => {
    const fondo = await arrancar();
    await fondo.enviarUbicacionConCola(punto, 'libre', true);
    await tel.tareas[fondo.TAREA_UBICACION]!({
      data: {
        locations: [
          { timestamp: Date.now(), coords: { latitude: 8, longitude: -62, accuracy: 8 } },
        ],
      },
    });
    expect(posiciones()).toHaveLength(0);
  });

  it('C-AVISO-MOTOR-ACTIVO · con A+B vivo y Expo apagado no indica pérdida del servicio', async () => {
    const fondo = await arrancar();
    const { estadoServicio } = await import('./piezas/sinUbicacionLogica');
    const ahora = Date.now();
    expect(tel.servicio.vivo).toBe(false);
    expect(
      estadoServicio({ primerPlano: fondo.servicioEnPrimerPlano(), desde: ahora - 140_000, ahora }),
    ).toBe('bien');
    tel.nativo.vivo = false;
    tel.servicio.vivo = true;
    expect(
      estadoServicio({ primerPlano: fondo.servicioEnPrimerPlano(), desde: ahora - 31_000, ahora }),
    ).toBe('sin');
  });

  it('C-AVISO-MOTOR-ACTIVO · un acuse nativo reciente evita el aviso y un latido no oculta un corte', async () => {
    const fondo = await arrancar();
    const { sinUbicacion } = await import('./piezas/sinUbicacionLogica');
    const ahora = Date.now();
    const aviso = async () =>
      sinUbicacion({
        ahora,
        ultimoExitoEn: await fondo.ultimoEnvioAceptado(),
        esperandoDesde: ahora - 240_000,
        delanteDesde: ahora - 40_000,
      });
    tel.nativo.ultimoEnvioEn = ahora - 10_000;
    expect(await aviso()).toBe(false);
    tel.nativo.ultimoEnvioEn = ahora - 181_000;
    tel.nativo.ultimoLatidoEn = ahora;
    tel.disco['divoox.rastreo-ultimo-exito'] = String(ahora);
    expect(await aviso()).toBe(true);
    tel.nativo.ultimoEnvioEn = null;
    expect(await aviso()).toBe(true);
    tel.nativo.ultimoEnvioEn = ahora + 60_000;
    expect(await fondo.ultimoEnvioAceptado()).toBeNull();
  });

  it('para volver a Expo exige que sea visible antes de parar el nativo', async () => {
    const fondo = await arrancar();
    tel.pasos.length = 0;
    vi.stubGlobal('fetch', async () => new Response('{"nativo":false}'));
    await fondo.iniciarUbicacionFondo(conectar);
    expect(tel.pasos).toContain('armar');
    expect(tel.pasos).toContain('nativo:elegir:false');
    expect(tel.pasos.indexOf('armar')).toBeLessThan(tel.pasos.indexOf('nativo:elegir:false'));
  });

  it('con la app detrás y el reemplazo no disponible conserva el motor vivo', async () => {
    const fondo = await arrancar();
    tel.app = 'background';
    tel.pasos.length = 0;
    vi.stubGlobal('fetch', async () => new Response('{"nativo":false}'));
    await fondo.iniciarUbicacionFondo(conectar);
    expect(tel.pasos).not.toContain('nativo:elegir:false');
    expect(tel.nativo.marca).toBe(true);
  });

  it('no traspasa al nativo si quedan puntos sin enviar en la cola de Expo', async () => {
    tel.app = 'active';
    tel.nativo.enPaquete = true;
    const { fondo } = await abrir();
    red = false;
    await fondo.enviarUbicacionConCola(punto, 'libre', true);
    vi.stubGlobal('fetch', async () => new Response('{"nativo":true}'));
    await fondo.iniciarUbicacionFondo(conectar);
    expect(tel.nativo.marca).toBe(false);
    expect(tel.disco['divoox.cola-gps']).toContain('"lat":8');
  });
  it('al cerrar sesión no permite que un sí atrasado vuelva a iniciar un motor', async () => {
    tel.app = 'active';
    tel.nativo.enPaquete = true;
    const { fondo } = await abrir();
    const espera = Promise.withResolvers<Response>();
    const pidio = Promise.withResolvers<void>();
    vi.stubGlobal('fetch', () => {
      pidio.resolve();
      return espera.promise;
    });
    const intento = fondo.iniciarUbicacionFondo(conectar);
    await pidio.promise;
    await fondo.detenerUbicacionFondo();
    espera.resolve(new Response('{"nativo":true}'));
    await intento;
    expect(tel.nativo.marca).toBe(false);
    expect(tel.pasos).not.toContain('armar');
  });

  it('con puntos nativos pendientes pospone la vuelta a Expo', async () => {
    const fondo = await arrancar();
    tel.nativo.enCola = 1;
    tel.pasos.length = 0;
    vi.stubGlobal('fetch', async () => new Response('{"nativo":false}'));
    await fondo.iniciarUbicacionFondo(conectar);
    expect(tel.pasos).not.toContain('armar');
    expect(tel.nativo.marca).toBe(true);
  });

  it('una cuenta nueva no recibe la cola de la anterior', async () => {
    const { fondo } = await abrir();
    await fondo.cuentaDeRastreo('cuenta-a');
    red = false;
    await fondo.enviarUbicacionConCola(punto, 'libre', true);
    expect(tel.disco['divoox.cola-gps']).toContain('"lat":8');
    await fondo.cuentaDeRastreo(null);
    await fondo.cuentaDeRastreo('cuenta-b');
    red = true;
    fondo.fijarModoRastreo('libre');
    await fondo.vaciarColaGps();
    expect(tel.disco['divoox.cola-gps']).toBeUndefined();
    expect(posiciones()).toHaveLength(0);
  });

  async function conectarConLecturaEnCurso(
    primera: typeof punto & { leidaEn?: number; recibidaEn?: number } = punto,
  ) {
    tel.app = 'active';
    tel.nativo.enPaquete = true;
    const { fondo } = await abrir();
    await fondo.cuentaDeRastreo('cuenta-a');
    const lectura = Promise.withResolvers<Response>();
    const enviada = Promise.withResolvers<void>();
    const selector = vi.fn(async () => new Response('{"nativo":true}'));
    const previo = globalThis.fetch;
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      if (url.endsWith('/motor-rastreo')) return selector();
      if (url.endsWith('/repartidor/ubicacion')) {
        enviada.resolve();
        return lectura.promise;
      }
      return previo(url, init);
    });
    const envio = fondo.enviarUbicacionConCola(primera, 'libre', true);
    await enviada.promise;
    await fondo.iniciarUbicacionFondo(conectar);
    expect(selector).toHaveBeenCalledTimes(1);
    expect(tel.nativo.marca).toBe(false);
    const confirmar = async (acuse: unknown = { ok: true, guardado: true }) => {
      lectura.resolve(Response.json(acuse));
      await envio;
      await asentar();
    };
    return { fondo, selector, confirmar };
  }

  describe('C-AUDITORIA-234', () => {
    it('control: se elige A+B al terminar la primera lectura con la pantalla activa', async () => {
      const { confirmar } = await conectarConLecturaEnCurso();
      await confirmar();
      expect(tel.nativo.vivo).toBe(true);
    });
    it('reactivar A+B al regresar de segundo plano después del primer punto', async () => {
      const { confirmar, fondo, selector } = await conectarConLecturaEnCurso();
      tel.app = 'background';
      await confirmar();
      expect(tel.nativo.vivo).toBe(false);
      tel.app = 'active';
      await fondo.iniciarUbicacionFondo(TEXTOS);
      await asentar();
      expect(tel.nativo.vivo).toBe(true);
      expect(selector).toHaveBeenCalledTimes(2);
    });
    it.each([
      ['salto', { salto: true }],
      ['simulada', { simulada: true }],
      ['limitada', { faltaS: 60 }],
      ['vieja', { lecturaVieja: true }],
    ])('Expo no debe renovar el reloj si no se guardó la posición %s', async (_, extra) => {
      const { fondo } = await abrir();
      const previo = globalThis.fetch;
      vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
        url.endsWith('/repartidor/ubicacion')
          ? Promise.resolve(Response.json({ ok: true, guardado: false, ...extra }))
          : previo(url, init),
      );
      await fondo.enviarUbicacionConCola(punto, 'libre', true);
      await asentar();
      expect(await fondo.ultimoEnvioAceptado()).toBeNull();
    });
    it('un toque en Arreglar con A+B vivo debe producir una solicitud de ubicación o un acuse real', async () => {
      const fondo = await arrancar();
      tel.pasos.length = 0;
      envios = [];
      await fondo.reintentarServicioYa();
      await fondo.vaciarColaGps();
      await fondo.enviarUbicacionConCola(punto, 'libre', true);
      await asentar();
      expect(posiciones()).toHaveLength(0);
      expect(tel.pasos.filter((p) => p === 'nativo:lectura')).toHaveLength(1);
      expect(await fondo.ultimoEnvioAceptado()).toBeNull();
    });
    it('control: el paso a segundo plano no deja enviar tras desconectar', async () => {
      const { fondo, confirmar } = await conectarConLecturaEnCurso();
      await fondo.detenerUbicacionFondo();
      await confirmar();
      expect(tel.nativo.vivo).toBe(false);
    });
    it('freno global se aplica al reconectar sin viaje', async () => {
      const fondo = await arrancar();
      expect(tel.nativo.vivo).toBe(true);
      vi.stubGlobal('fetch', async () => Response.json({ nativo: false }));
      await fondo.iniciarUbicacionFondo(conectar);
      await asentar();
      expect(tel.nativo.marca).toBe(false);
      expect(tel.servicio.vivo).toBe(true);
    });
    it('freno global no corta el motor a mitad de un viaje', async () => {
      const fondo = await arrancar();
      fondo.fijarModoRastreo('activo');
      fondo.fijarViajeRastreado('viaje-en-curso');
      vi.stubGlobal('fetch', async () => Response.json({ nativo: false }));
      await fondo.iniciarUbicacionFondo(conectar);
      await asentar();
      expect(tel.nativo.vivo).toBe(true);
      expect(tel.nativo.marca).toBe(true);
    });
    it('freno global conserva el motor en servicio si quedan lecturas nativas', async () => {
      const fondo = await arrancar();
      tel.nativo.enCola = 2;
      vi.stubGlobal('fetch', async () => Response.json({ nativo: false }));
      await fondo.iniciarUbicacionFondo(conectar);
      await asentar();
      expect(tel.nativo.marca).toBe(true);
      expect(tel.nativo.enCola).toBe(2);
    });
    it('el servicio de respaldo no debe reenviar dos veces el mismo lote al vaciar en paralelo', async () => {
      const { fondo } = await abrir();
      red = false;
      await fondo.enviarUbicacionConCola(punto, 'libre', true);
      await asentar();
      red = true;
      const inicia = Promise.withResolvers<void>();
      const libera = Promise.withResolvers<void>();
      const lotes: string[] = [];
      const anterior = globalThis.fetch;
      vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
        if (url.endsWith('/ubicaciones')) {
          lotes.push(String(init.body));
          inicia.resolve();
          await libera.promise;
          return Response.json({ ok: true, recibidos: 1, guardado: true });
        }
        return anterior(url, init);
      });
      const a = fondo.vaciarColaGps();
      await inicia.promise;
      const b = fondo.vaciarColaGps();
      await asentar();
      libera.resolve();
      await Promise.all([a, b]);
      expect(lotes.length).toBe(1);
      expect(tel.disco['divoox.cola-gps']).toBe('[]');
    });
    it('el respaldo no debe descartar cola pendiente ante 200 con acuse ilegible', async () => {
      const { fondo } = await abrir();
      red = false;
      await fondo.enviarUbicacionConCola(punto, 'libre', true);
      await asentar();
      red = true;
      const anterior = globalThis.fetch;
      vi.stubGlobal('fetch', async (url: string, init: RequestInit) =>
        url.endsWith('/ubicaciones')
          ? new Response('sin acuse', { status: 200 })
          : anterior(url, init),
      );
      await fondo.vaciarColaGps();
      await asentar();
      expect(tel.disco['divoox.cola-gps']).toContain('"lat":8');
    });
  });

  it.each(['actual', 'anterior', 'ausente', 'otro motor'])(
    'C-ARREGLAR-NATIVO · sin lectura de pantalla y acuse %s',
    async (acuse) => {
      const fondo = await arrancar();
      const { arreglarUbicacion } = await import('./piezas/sinUbicacionLogica');
      const en = Date.now();
      tel.nativo.ultimoEnvioEn = acuse === 'anterior' ? en - 5000 : null;
      const mandar = vi.fn(async () => 'sin_lectura' as const);
      const llego = vi.fn(async () => {
        if (acuse === 'actual') tel.nativo.ultimoEnvioEn = Date.now();
        if (acuse === 'otro motor') {
          tel.nativo.marca = false;
          tel.disco['divoox.rastreo-ultimo-exito'] = String(Date.now());
        }
        return ((await fondo.ultimoEnvioAceptado()) ?? 0) >= en;
      });
      const resultado = await arreglarUbicacion({
        permiso: async () => true,
        gps: async () => true,
        precisa: async () => true,
        rearmar: fondo.reintentarServicioYa,
        nativoActivo: fondo.servicioNativoActivo,
        mandar,
        llego,
        sinRed: () => false,
        primerPlano: fondo.servicioEnPrimerPlano,
      });
      expect(resultado).toBe(acuse === 'actual' ? null : 'reiniciar');
      expect(mandar).not.toHaveBeenCalled();
      expect(llego).toHaveBeenCalledTimes(1);
      expect(tel.pasos.filter((p) => p === 'nativo:lectura')).toHaveLength(1);
    },
  );

  describe('C-ACUSE-DEL-LOTE · el punto siguiente necesita su propia confirmación', () => {
    const anterior = { ...punto, lat: 7 };
    const llave = 'divoox.cola-gps';

    it.each([
      { doble: false, guardado: true },
      { doble: false, guardado: false },
      { doble: true, guardado: true },
      { doble: true, guardado: false },
    ])(
      'una lectura durante el vaciado sale sola después, guardada $guardado, vaciado doble $doble',
      async ({ guardado, doble }) => {
        const { fondo } = await abrir();
        tel.disco[llave] = JSON.stringify([anterior]);
        const primera = Promise.withResolvers<Response>();
        const segunda = Promise.withResolvers<Response>();
        const lotes: { lat: number }[][] = [];
        const previo = globalThis.fetch;
        vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
          if (!url.endsWith('/ubicaciones')) return previo(url, init);
          lotes.push(JSON.parse(String(init.body)).puntos);
          return lotes.length === 1 ? primera.promise : segunda.promise;
        });
        const vaciado = fondo.vaciarColaGps();
        await vi.waitFor(() => expect(lotes).toHaveLength(1));
        const otro = doble ? fondo.vaciarColaGps() : null;
        if (otro) await asentar();
        const envio = fondo.enviarUbicacionConCola(punto, 'libre', true);
        await vi.waitFor(() => expect(JSON.parse(tel.disco[llave]!)).toHaveLength(2));
        expect(lotes).toHaveLength(1);
        primera.resolve(Response.json({ ok: true, guardado: true, recibidos: 1 }));
        await vaciado;
        await vi.waitFor(() => expect(lotes).toHaveLength(2));
        expect(lotes.map((l) => l.map((p) => p.lat))).toEqual([[7], [8]]);
        expect(JSON.parse(tel.disco[llave]!)).toEqual([{ ...punto, libre: true }]);
        expect(await fondo.ultimoEnvioAceptado()).toBeNull();
        segunda.resolve(Response.json({ ok: true, guardado, recibidos: 1 }));
        await Promise.all([envio, otro]);
        expect(tel.disco[llave]).toBe('[]');
        expect((await fondo.ultimoEnvioAceptado()) !== null).toBe(guardado);
      },
    );

    it('una lectura reciente no guardada interrumpe la serie de lecturas viejas sin renovar la señal', async () => {
      const { fondo } = await abrir();
      for (const lecturaVieja of [true, true, false, true]) {
        vi.stubGlobal('fetch', async () =>
          Response.json({ ok: true, guardado: false, lecturaVieja }),
        );
        await fondo.enviarUbicacionConCola(punto, 'libre', true);
      }
      expect(fondo.relojIncompatible()).toBe(false);
      expect(await fondo.ultimoEnvioAceptado()).toBeNull();
    });

    it('dos puntos acumulados mientras se comprueba el viaje dejan el reloj vinculado a la posición final', async () => {
      const { fondo } = await abrir();
      tel.disco[llave] = JSON.stringify([{ ...anterior, viajeId: 'viaje-en-curso' }]);
      fondo.fijarViajeRastreado('viaje-en-curso');
      const previo = globalThis.fetch;
      vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
        url.endsWith('/operaciones/actual')
          ? Promise.resolve(Response.json({ operacion: { id: 'viaje-en-curso' } }))
          : previo(url, init),
      );
      const ultimo = { ...punto, lat: 9 };
      await Promise.all([
        fondo.enviarUbicacionConCola(punto, 'activo', true),
        fondo.enviarUbicacionConCola(ultimo, 'activo', true),
      ]);
      const lotes = envios.filter((e) => e.url.endsWith('/ubicaciones'));
      expect(lotes).toHaveLength(1);
      expect(
        lotes.flatMap((l) => (l.cuerpo.puntos as { lat: number }[]).map((p) => p.lat)),
      ).toEqual([7, 8, 9]);
      expect(await fondo.ultimoEnvioAceptado()).not.toBeNull();
      await fondo.enviarUbicacionConCola(ultimo, 'activo');
      expect(posiciones()).toHaveLength(0);
    });

    it.each([
      ['parcial', { ok: true, recibidos: 1, guardado: true }],
      ['sin cantidad', { ok: true, guardado: true }],
      ['sin ok', { recibidos: 2, guardado: true }],
    ])('un acuse %s conserva el lote y no da una hora de éxito', async (_, acuse) => {
      const { fondo } = await abrir();
      tel.disco[llave] = JSON.stringify([anterior]);
      vi.stubGlobal('fetch', async () => Response.json(acuse));
      await fondo.enviarUbicacionConCola(punto, 'libre', true);
      await asentar();
      expect(JSON.parse(tel.disco[llave]!)).toEqual([anterior, { ...punto, libre: true }]);
      expect(await fondo.ultimoEnvioAceptado()).toBeNull();
    });

    it.each([false, true])(
      'el ok sin guardado confirma solo recepción, con lote %s',
      async (lote) => {
        const { fondo } = await abrir();
        if (lote) tel.disco[llave] = JSON.stringify([anterior]);
        vi.stubGlobal('fetch', async () =>
          Response.json(lote ? { ok: true, recibidos: 2 } : { ok: true }),
        );
        await fondo.enviarUbicacionConCola(punto, 'libre', true);
        await asentar();
        expect(tel.disco[llave] ?? '[]').toBe('[]');
        expect(await fondo.ultimoEnvioAceptado()).toBeNull();
      },
    );

    it.each([400, 409, 413, 422, 429, 500])(
      'respeta el tratamiento del rechazo HTTP %s',
      async (status) => {
        const { fondo } = await abrir();
        tel.disco[llave] = JSON.stringify([anterior]);
        vi.stubGlobal('fetch', async () => Response.json({}, { status }));
        await fondo.vaciarColaGps();
        expect(JSON.parse(tel.disco[llave]!)).toEqual(
          status === 429 || status === 500 ? [anterior] : [],
        );
        expect(await fondo.ultimoEnvioAceptado()).toBeNull();
      },
    );
  });

  describe('C-VIAJE-DE-CADA-LECTURA', () => {
    const a = 'viaje-uno';
    const b = 'viaje-dos';
    const llave = 'divoox.cola-gps';
    const ok = (n: number) => Response.json({ ok: true, guardado: true, recibidos: n });
    const perdido = () => Response.json({ codigo: 'viaje_no_es_tuyo' }, { status: 409 });
    const rutaActual = '/operaciones/actual';
    const respuestaActual = (id: string) => Response.json({ operacion: { id } });
    type Lote = { viajeId?: string; puntos: { lat: number; viajeId?: string }[] };
    const resumen = (lotes: Lote[]) =>
      lotes.map((l) => [l.viajeId ?? null, l.puntos.map((p) => p.lat)]);
    it.each([null, b])(
      'si A termina durante el primer envío, el punto en espera sigue perteneciendo a A con %s en pantalla',
      async (nuevo) => {
        const { fondo } = await abrir();
        fondo.fijarViajeRastreado(a);
        tel.disco[llave] = JSON.stringify([{ ...punto, lat: 7, viajeId: a }]);
        const primero = Promise.withResolvers<Response>();
        const segundo = Promise.withResolvers<Response>();
        const previo = globalThis.fetch;
        const lotes: Lote[] = [];
        const verifico = vi.fn();
        vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
          if (url.endsWith(rutaActual)) {
            verifico();
            return Promise.resolve(respuestaActual(a));
          }
          if (url.endsWith('/ubicaciones')) {
            lotes.push(JSON.parse(String(init.body)));
            return lotes.length === 1 ? primero.promise : segundo.promise;
          }
          return previo(url, init);
        });
        const vaciado = fondo.vaciarColaGps();
        await vi.waitFor(() => expect(lotes).toHaveLength(1));
        const envio = fondo.enviarUbicacionConCola(punto, 'activo', true);
        await vi.waitFor(() => expect(verifico).toHaveBeenCalledTimes(1));
        fondo.fijarViajeRastreado(nuevo);
        primero.resolve(ok(1));
        await vaciado;
        await vi.waitFor(() => expect(lotes).toHaveLength(2));
        segundo.resolve(ok(1));
        await envio;
        expect(resumen(lotes)).toEqual([
          [a, [7]],
          [a, [8]],
        ]);
        expect(lotes.flatMap((l) => l.puntos).every((p) => !('viajeId' in p))).toBe(true);
        expect(tel.disco[llave]).toBe('[]');
        expect(await fondo.ultimoEnvioAceptado()).toBeNull();
      },
    );

    it('conserva el viaje de la lectura si cambia antes de abrir la cola, incluso al fallar la red', async () => {
      const { fondo } = await abrir();
      fondo.fijarViajeRastreado(a);
      red = false;
      const envio = fondo.enviarUbicacionConCola(punto, 'activo', true);
      fondo.fijarViajeRastreado(b);
      await envio;
      expect(JSON.parse(tel.disco[llave]!)).toEqual([{ ...punto, viajeId: a }]);
      red = true;
      await fondo.vaciarColaGps();
      expect(envios.find((e) => e.url.endsWith('/ubicaciones'))?.cuerpo.viajeId).toBe(a);
    });

    it('un rechazo definitivo de A deja salir B aunque B ya estuviera en espera', async () => {
      const { fondo } = await abrir();
      fondo.fijarViajeRastreado(a);
      tel.disco[llave] = JSON.stringify([{ ...punto, lat: 7, viajeId: a }]);
      const primero = Promise.withResolvers<Response>();
      const lotes: Lote[] = [];
      const previo = globalThis.fetch;
      vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
        if (url.endsWith(rutaActual)) return Promise.resolve(respuestaActual(b));
        if (url.endsWith('/ubicaciones')) {
          lotes.push(JSON.parse(String(init.body)));
          return lotes.length === 1 ? primero.promise : Promise.resolve(ok(1));
        }
        return previo(url, init);
      });
      const vaciado = fondo.vaciarColaGps();
      await vi.waitFor(() => expect(lotes).toHaveLength(1));
      fondo.fijarViajeRastreado(b);
      const envio = fondo.enviarUbicacionConCola(punto, 'activo', true);
      await vi.waitFor(() => expect(JSON.parse(tel.disco[llave]!)).toHaveLength(2));
      primero.resolve(perdido());
      await Promise.all([vaciado, envio]);
      expect(resumen(lotes)).toEqual([
        [a, [7]],
        [b, [8]],
      ]);
      expect(tel.disco[llave]).toBe('[]');
    });

    it('separa por viaje al recuperar del disco puntos de A, libres, de B y antiguos sin identificación', async () => {
      const { fondo } = await abrir();
      fondo.fijarViajeRastreado(b);
      tel.disco[llave] = JSON.stringify([
        { ...punto, lat: 6, viajeId: a },
        { ...punto, lat: 7, viajeId: a },
        punto,
        { ...punto, lat: 9, viajeId: b },
        { ...punto, lat: 10 },
      ]);
      await fondo.vaciarColaGps();
      const lotes = envios
        .filter((e) => e.url.endsWith('/ubicaciones'))
        .map((e) => e.cuerpo as Lote);
      expect(resumen(lotes)).toEqual([
        [a, [6, 7]],
        [null, [8]],
        [b, [9]],
        [null, [10]],
      ]);
      expect(lotes.flatMap((l) => l.puntos).every((p) => !('viajeId' in p))).toBe(true);
      expect(tel.disco[llave]).toBe('[]');
    });

    it('no retira B si la respuesta de operaciones/actual que consultó A llega después del relevo', async () => {
      const { fondo } = await abrir();
      fondo.fijarViajeRastreado(a);
      tel.disco[llave] = JSON.stringify([{ ...punto, lat: 7, viajeId: a }]);
      const avisar = vi.fn();
      fondo.alPerderViaje(avisar);
      const consulta = Promise.withResolvers<Response>();
      const previo = globalThis.fetch;
      const consulto = vi.fn();
      vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
        if (url.endsWith(rutaActual)) {
          consulto();
          return consulta.promise;
        }
        return previo(url, init);
      });
      const envio = fondo.enviarUbicacionConCola(punto, 'activo', true);
      await vi.waitFor(() => expect(consulto).toHaveBeenCalledTimes(1));
      fondo.fijarViajeRastreado(b);
      consulta.resolve(respuestaActual(a));
      await envio;
      await fondo.enviarUbicacionConCola({ ...punto, lat: 9 }, 'activo', true);
      expect(avisar).not.toHaveBeenCalled();
      expect(posiciones().at(-1)?.cuerpo.viajeId).toBe(b);
      expect(envios.find((e) => e.url.endsWith('/ubicaciones'))?.cuerpo.viajeId).toBe(a);
    });

    it.each([true, false])('un 409 de A no apaga B, con lote %s', async (lote) => {
      const { fondo } = await abrir();
      fondo.fijarViajeRastreado(a);
      if (lote) tel.disco[llave] = JSON.stringify([{ ...punto, lat: 7, viajeId: a }]);
      const avisar = vi.fn();
      fondo.alPerderViaje(avisar);
      const previo = globalThis.fetch;
      const respuesta = Promise.withResolvers<Response>();
      let envioA = false;
      vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
        if (url.endsWith(rutaActual)) return Promise.resolve(respuestaActual(a));
        if (!envioA && url.endsWith(lote ? '/ubicaciones' : '/ubicacion')) {
          envioA = true;
          return respuesta.promise;
        }
        return previo(url, init);
      });
      const envio = fondo.enviarUbicacionConCola(punto, 'activo', true);
      await vi.waitFor(() => expect(envioA).toBe(true));
      fondo.fijarViajeRastreado(b);
      respuesta.resolve(perdido());
      await envio;
      await fondo.enviarUbicacionConCola({ ...punto, lat: 9 }, 'activo', true);
      expect(avisar).not.toHaveBeenCalled();
      expect(posiciones().at(-1)?.cuerpo.viajeId).toBe(b);
    });
    it('el 409 del viaje que sigue activo sí se comunica', async () => {
      const { fondo } = await abrir();
      fondo.fijarViajeRastreado(a);
      const avisar = vi.fn();
      fondo.alPerderViaje(avisar);
      vi.stubGlobal('fetch', async () => perdido());
      await fondo.enviarUbicacionConCola(punto, 'activo', true);
      expect(avisar).toHaveBeenCalledExactlyOnceWith(null);
    });
  });

  describe('C-RELEVO-PUNTO-UNICO', () => {
    it.each([
      ['001', 42.4772, -83.4874983, 465],
      ['003', 42.4817483, -83.4577, 162],
    ] as const)(
      'el acuse de pantalla %s llega al arranque nativo una sola vez',
      async (_, lat, lng, edad) => {
        const leidaEn = Date.now() - edad;
        const { confirmar, fondo } = await conectarConLecturaEnCurso({
          lat,
          lng,
          precision: 100,
          simulada: false,
          leidaEn,
          recibidaEn: leidaEn,
        });
        expect(tel.relevoConfirmado).not.toHaveBeenCalled();
        await confirmar();
        expect(tel.nativo.vivo).toBe(true);
        expect(tel.relevoConfirmado).toHaveBeenCalledExactlyOnceWith(
          lat,
          lng,
          100,
          leidaEn,
          expect.any(Number),
        );
        await fondo.iniciarUbicacionFondo(TEXTOS);
        expect(tel.relevoConfirmado).toHaveBeenCalledTimes(1);
      },
    );
    it.each([
      ['sin confirmación', { ok: true }],
      ['no guardado', { ok: true, guardado: false }],
      ['ilegible', { ok: true, guardado: 'true' }],
      ['vieja', { ok: true, guardado: true, lecturaVieja: true }],
      ['rechazada', { ok: false, guardado: true }],
      ['salto', { ok: true, guardado: true, salto: true }],
      ['simulada', { ok: true, guardado: true, simulada: true }],
      ['desconectado', { ok: true, guardado: true, conectado: false }],
    ])('no entrega una lectura con acuse %s', async (_, acuse) => {
      const leidaEn = Date.now() - 100;
      const { confirmar } = await conectarConLecturaEnCurso({
        ...punto,
        leidaEn,
        recibidaEn: leidaEn,
      });
      await confirmar(acuse);
      expect(tel.relevoConfirmado).not.toHaveBeenCalled();
    });
    it('arranca aunque falle la entrega de la referencia al puente', async () => {
      const leidaEn = Date.now() - 10;
      const { confirmar } = await conectarConLecturaEnCurso({
        ...punto,
        leidaEn,
        recibidaEn: leidaEn,
      });
      tel.relevoConfirmado.mockImplementationOnce(() => {
        throw new Error('puente no disponible');
      });
      await confirmar();
      expect(tel.nativo.vivo).toBe(true);
      expect(tel.relevoConfirmado).toHaveBeenCalledTimes(1);
    });
    it.each([
      'sin hora',
      'simulada',
      'reloj incierto',
      'viaje',
      'cuenta',
      'sesión cerrada',
      'sesión nueva',
    ])('no descarta lecturas ante %s', async (caso) => {
      const leidaEn = Date.now() - 100;
      const primera =
        caso === 'sin hora'
          ? punto
          : {
              ...punto,
              leidaEn,
              recibidaEn: caso === 'reloj incierto' ? leidaEn + 20 : leidaEn,
              simulada: caso === 'simulada',
            };
      const { confirmar, fondo } = await conectarConLecturaEnCurso(primera);
      if (caso === 'viaje') fondo.fijarViajeRastreado('otro-viaje');
      if (caso === 'cuenta') await fondo.cuentaDeRastreo('otra-cuenta');
      if (caso === 'sesión cerrada') await fondo.detenerUbicacionFondo();
      if (caso === 'sesión nueva') tel.token = 'sesion-siguiente';
      await confirmar();
      expect(tel.relevoConfirmado).not.toHaveBeenCalled();
    });
  });

  it('C-RELEVO-TRAS-LECTURA · el primer punto confirmado libera el relevo a A+B en la misma conexión', async () => {
    const { confirmar, selector } = await conectarConLecturaEnCurso();
    tel.pasos.length = 0;
    await confirmar();
    expect(tel.nativo.vivo).toBe(true);
    expect(selector).toHaveBeenCalledTimes(2);
    expect(tel.pasos.filter((p) => p.startsWith('nativo:iniciar:'))).toHaveLength(1);
    expect(tel.pasos.at(-1)).toBe('DETENER');
    expect(tel.paradas.at(-1)).toMatch(/^cambio_a_nativo@/);
  });

  it.each(['viaje', 'trabajo', 'apagado', 'cuenta', 'desconexión', 'segundo plano'])(
    'C-RELEVO-TRAS-LECTURA · invalida el relevo por %s mientras espera el punto',
    async (causa) => {
      const { fondo, selector, confirmar } = await conectarConLecturaEnCurso();
      if (causa === 'viaje') {
        fondo.fijarViajeRastreado('viaje-de-prueba');
        fondo.fijarViajeRastreado(null);
      }
      if (causa === 'trabajo') fondo.fijarModoRastreo('activo');
      if (causa === 'apagado') fondo.fijarModoRastreo('apagado');
      if (causa === 'cuenta') await fondo.cuentaDeRastreo('cuenta-b');
      if (causa === 'desconexión') await fondo.detenerUbicacionFondo();
      if (causa === 'segundo plano') tel.app = 'background';
      await confirmar();
      expect(selector).toHaveBeenCalledTimes(1);
      expect(tel.nativo.marca).toBe(false);
    },
  );

  it.each(['freno', 'sin red', 'respuesta inválida'])(
    'C-RELEVO-TRAS-LECTURA · con %s en la reconfirmación mantiene Expo y no insiste',
    async (causa) => {
      const { fondo, selector, confirmar } = await conectarConLecturaEnCurso();
      if (causa === 'sin red') selector.mockRejectedValueOnce(new Error('sin red'));
      else
        selector.mockResolvedValueOnce(new Response(causa === 'freno' ? '{"nativo":false}' : '{}'));
      tel.pasos.length = 0;
      await confirmar();
      await fondo.vaciarColaGps();
      await fondo.iniciarUbicacionFondo(TEXTOS);
      expect(selector).toHaveBeenCalledTimes(2);
      expect(tel.nativo.marca).toBe(false);
      expect(tel.pasos).not.toContain('DETENER');
    },
  );

  it('C-RELEVO-TRAS-LECTURA · ignora la reconfirmación si ya entró un viaje', async () => {
    const { fondo, selector, confirmar } = await conectarConLecturaEnCurso();
    const segunda = Promise.withResolvers<Response>();
    selector.mockImplementationOnce(() => segunda.promise);
    await confirmar();
    expect(selector).toHaveBeenCalledTimes(2);
    fondo.fijarViajeRastreado('viaje-de-prueba');
    segunda.resolve(new Response('{"nativo":true}'));
    await asentar();
    expect(tel.nativo.marca).toBe(false);
  });

  it('C-RELEVO-TRAS-LECTURA · sin sesión no reconfirma ni entrega la ubicación al nativo', async () => {
    const { selector, confirmar } = await conectarConLecturaEnCurso();
    const token = vi
      .spyOn(await import('@tumbite/movil'), 'leerTokenGuardado')
      .mockResolvedValue(null);
    try {
      await confirmar();
      expect(selector).toHaveBeenCalledTimes(1);
      expect(tel.nativo.marca).toBe(false);
      expect(tel.nativo.sesion).toBeNull();
    } finally {
      token.mockRestore();
    }
  });

  it.each([200, 503])(
    'C-RELEVO-TRAS-LECTURA · si llega otro punto durante la reconfirmación también espera su respuesta %s',
    async (status) => {
      const { fondo, selector, confirmar } = await conectarConLecturaEnCurso();
      const segunda = Promise.withResolvers<Response>();
      selector.mockImplementationOnce(() => segunda.promise);
      await confirmar();
      const lectura = Promise.withResolvers<Response>();
      const previo = globalThis.fetch;
      vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
        url.endsWith('/repartidor/ubicacion') ? lectura.promise : previo(url, init),
      );
      const envio = fondo.enviarUbicacionConCola(punto, 'libre', true);
      segunda.resolve(new Response('{"nativo":true}'));
      await asentar();
      expect(tel.nativo.marca).toBe(false);
      lectura.resolve(Response.json({ ok: status === 200, guardado: status === 200 }, { status }));
      await envio;
      await asentar();
      expect(tel.nativo.vivo).toBe(status === 200);
      if (status === 503) expect(tel.disco['divoox.cola-gps']).toContain('"lat":8');
      expect(selector).toHaveBeenCalledTimes(2);
    },
  );

  it('C-RELEVO-TRAS-LECTURA · si Android rechaza A+B conserva el servicio y los envíos de Expo', async () => {
    const { fondo, selector, confirmar } = await conectarConLecturaEnCurso();
    tel.nativo.noArranca = true;
    tel.pasos.length = 0;
    await confirmar();
    await vi.waitFor(() => expect(tel.pasos).toContain('nativo:detener:no_arranco'), {
      timeout: 3500,
    });
    expect(tel.servicio.vivo).toBe(true);
    expect(tel.pasos).not.toContain('DETENER');
    expect(fondo.servicioEnPrimerPlano()).toBe(true);
    const ultimoExpo = Number(tel.disco['divoox.rastreo-ultimo-exito']);
    expect(ultimoExpo).toBeGreaterThan(0);
    expect(await fondo.ultimoEnvioAceptado()).toBe(ultimoExpo);
    const envio = vi.fn(globalThis.fetch);
    vi.stubGlobal('fetch', envio);
    await fondo.enviarUbicacionConCola(punto, 'libre', true);
    expect(envio.mock.calls.some(([url]) => String(url).endsWith('/repartidor/ubicacion'))).toBe(
      true,
    );
    expect(selector).toHaveBeenCalledTimes(2);
  });

  it('C-RELEVO-TRAS-LECTURA · volver al frente no absorbe la conexión que pide el selector', async () => {
    tel.app = 'active';
    tel.nativo.enPaquete = true;
    const { fondo } = await abrir();
    const selector = vi.fn(async () => new Response('{"nativo":true}'));
    const previo = globalThis.fetch;
    vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
      url.endsWith('/motor-rastreo') ? selector() : previo(url, init),
    );
    const frente = fondo.iniciarUbicacionFondo(TEXTOS);
    expect(fondo.iniciarUbicacionFondo(conectar)).toBe(frente);
    expect(fondo.iniciarUbicacionFondo(conectar)).toBe(frente);
    await frente;
    expect(tel.pasos.filter((p) => p === 'armar')).toHaveLength(1);
    expect(selector).toHaveBeenCalledTimes(1);
    expect(tel.nativo.vivo).toBe(true);
    expect(tel.pasos.filter((p) => p.startsWith('nativo:iniciar:'))).toHaveLength(1);
  });

  it('mientras la última lectura de Expo espera respuesta no cambia de motor', async () => {
    tel.app = 'active';
    tel.nativo.enPaquete = true;
    const { fondo } = await abrir();
    const espera = Promise.withResolvers<Response>();
    const pidio = Promise.withResolvers<void>();
    vi.stubGlobal('fetch', () => {
      pidio.resolve();
      return espera.promise;
    });
    const envio = fondo.enviarUbicacionConCola(punto, 'libre', true);
    await pidio.promise;
    vi.stubGlobal('fetch', async () => new Response('{"nativo":true}'));
    await fondo.iniciarUbicacionFondo(conectar);
    espera.resolve(new Response('{}', { status: 503 }));
    await envio;
    expect(tel.nativo.marca).toBe(false);
    expect(tel.disco['divoox.cola-gps']).toContain('"lat":8');
  });

  it('al confirmar el nativo atribuye su tiempo al nuevo y manda la sesión al cerrar sin puntos de Expo', async () => {
    tel.app = 'active';
    tel.nativo.enPaquete = true;
    const { fondo } = await abrir();
    const previo = globalThis.fetch;
    vi.stubGlobal('fetch', async () => new Response('{"nativo":true}'));
    await fondo.iniciarUbicacionFondo(conectar);
    await asentar();
    expect(tel.nativo.vivo).toBe(true);
    expect(JSON.parse(tel.disco['divoox.bitacora-cortes']!).sesion.motor).toBe('nuevo');
    vi.stubGlobal('fetch', previo);
    fondo.fijarModoRastreo('apagado');
    await asentar();
    const sesiones = envios.flatMap((e) => e.cuerpo.sesiones ?? []);
    expect(sesiones).toContainEqual(
      expect.objectContaining({ motor: 'nuevo', cierre: 'desconectado' }),
    );
    expect(posiciones()).toHaveLength(0);
  });

  it('al volver a Expo no cuenta el tiempo cubierto por el nativo como un corte', async () => {
    tel.disco['divoox.rastreo-ultimo-exito'] = String(Date.now() - 600_000);
    const fondo = await arrancar();
    const previo = globalThis.fetch;
    vi.stubGlobal('fetch', async () => new Response('{"nativo":false}'));
    await fondo.iniciarUbicacionFondo(conectar);
    vi.stubGlobal('fetch', previo);
    await fondo.enviarUbicacionConCola(punto, 'libre', true);
    expect(tel.nativo.marca).toBe(false);
    expect(tel.corte).toBeNull();
  });

  it('si Android detecta puntos en disco antes de hidratar el contador rechaza el relevo', async () => {
    const fondo = await arrancar();
    tel.nativo.discoPendiente = true;
    tel.pasos.length = 0;
    vi.stubGlobal('fetch', async () => new Response('{"nativo":false}'));
    await fondo.iniciarUbicacionFondo(conectar);
    expect(tel.pasos).toContain('nativo:elegir:false');
    expect(tel.nativo.vivo).toBe(true);
    expect(tel.nativo.marca).toBe(true);
    const puente = readFileSync(
      join(
        __dirname,
        '../../../packages/rastreo-nativo/android/src/main/java/com/divoox/rastreo/Puente.kt',
      ),
      'utf8',
    );
    expect(
      puente.slice(puente.indexOf('fun elegirMotor('), puente.indexOf('Motor.elegir(ctx, si)')),
    ).toContain('ColaSqlite(ctx).vaciaConfirmada()');
  });
});
