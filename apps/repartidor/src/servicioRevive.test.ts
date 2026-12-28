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
    vivo: false,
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
      enElPaquete: tel.nativo.enPaquete,
      paradoPor: tel.nativo.paradoPor,
    }),
    elegirMotor: (si: boolean) => {
      tel.pasos.push(`nativo:elegir:${si}`);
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
      vivo: false,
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
