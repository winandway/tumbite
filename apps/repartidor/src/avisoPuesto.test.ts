import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-AVISO-PUESTO (26 dic 2026) — todos los países, Driver para Android. La tarea de fondo de VERDAD, con el
 * teléfono de mentira: primero suena, después se cuenta, y contarlo nunca toca la oferta.
 */
const tel = vi.hoisted(() => ({
  pasos: [] as string[],
  estado: 'background',
  mostrar: true,
  normal: true,
  suena: (() => 'ok') as undefined | (() => string),
  token: (async () => ({ token: 't', ilegible: false })) as () => Promise<unknown>,
}));
vi.mock('react-native', () => ({
  AppState: {
    get currentState() {
      return tel.estado;
    },
  },
  Platform: { OS: 'android', Version: 35 },
}));
vi.mock('expo-notifications', () => ({
  AndroidNotificationPriority: { MAX: 'max' },
  scheduleNotificationAsync: async () => {
    tel.pasos.push('normal');
    if (!tel.normal) throw new Error('no salió');
  },
}));
vi.mock('@tumbite/oferta-bloqueo', () => ({
  OfertaBloqueo: {
    mostrar: () => {
      tel.pasos.push('mostrar');
      return tel.mostrar;
    },
    get comoSuena() {
      return tel.suena;
    },
  },
}));
vi.mock('@tumbite/movil', () => ({
  URL_SERVIDOR: 'https://prueba.test',
  leerTokenConEstado: () => tel.token(),
  registrarCapacidadesExtra: () => undefined,
}));

import { ofertaDesdeFondo } from './ofertaBloqueo';

const oferta = (tipoOferta = 'oferta_operacion') => ({
  data: {
    tipo: 'oferta_pantalla',
    tipoOferta,
    operacionId: 'op-1',
    titulo: 'Viaje nuevo: $10.82',
    cuerpo: 'A 2.6 km de ti.',
    segundos: '35',
  },
});
let red: () => Promise<Response>;

describe('C-AVISO-PUESTO · Driver cuenta que puso el aviso', () => {
  beforeEach(() => {
    tel.pasos = [];
    tel.estado = 'background';
    tel.mostrar = true;
    tel.normal = true;
    tel.suena = () => 'ok';
    tel.token = async () => ({ token: 't', ilegible: false });
    red = async () => Response.json({ ok: true });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      const { codigo } = JSON.parse(String(init.body)) as { codigo: string };
      tel.pasos.push(`${new URL(url).pathname} ${codigo}`);
      return red();
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  const RUTA = '/datos/conductor/ofertas/op-1/aviso-puesto';

  it('primero suena y después se cuenta, una sola vez', async () => {
    expect(await ofertaDesdeFondo(oferta())).toBe(true);
    expect(tel.pasos).toEqual(['mostrar', `${RUTA} nativo:ok`]);
  });

  it('si el propio no se pudo, cuenta el normal; también después de ponerlo', async () => {
    tel.mostrar = false;
    await ofertaDesdeFondo(oferta());
    expect(tel.pasos).toEqual(['mostrar', 'normal', `${RUTA} normal:ok`]);
  });

  it('con los avisos apagados, o si no salió ninguno, también se anota', async () => {
    tel.mostrar = false;
    tel.suena = () => 'avisos';
    await ofertaDesdeFondo(oferta());
    expect(tel.pasos.at(-1)).toBe(`${RUTA} no:avisos`);
    tel.suena = () => 'ok';
    tel.normal = false;
    await ofertaDesdeFondo(oferta());
    expect(tel.pasos.at(-1)).toBe(`${RUTA} no:ok`);
  });

  it('dice por qué no podía sonar; lo que no conoce o un módulo viejo es «no se sabe»', async () => {
    for (const [suena, codigo] of [
      [() => 'canal', 'nativo:canal'],
      [() => 'no_molestar', 'nativo:no_molestar'],
      [() => 'vibracion', 'nativo:vibracion'],
      [() => 'algo raro', 'nativo:nd'],
      [undefined, 'nativo:nd'],
    ] as const) {
      tel.suena = suena;
      await ofertaDesdeFondo(oferta());
      expect(tel.pasos.at(-1)).toBe(`${RUTA} ${codigo}`);
    }
  });

  it('con el servidor caído la oferta sigue igual: ni error, ni otro aviso, ni reintento', async () => {
    for (const falla of [
      () => Promise.reject(new Error('sin red')),
      async () => new Response('caído', { status: 503 }),
    ]) {
      tel.pasos = [];
      red = falla;
      expect(await ofertaDesdeFondo(oferta())).toBe(true);
      expect(tel.pasos).toEqual(['mostrar', `${RUTA} nativo:ok`]);
    }
  });

  it('sin sesión, o con el llavero roto, suena y no se manda nada', async () => {
    for (const token of [
      async () => ({ token: null, ilegible: false }),
      () => Promise.reject(new Error('llavero')),
    ]) {
      tel.pasos = [];
      tel.token = token;
      expect(await ofertaDesdeFondo(oferta())).toBe(true);
      expect(tel.pasos).toEqual(['mostrar']);
    }
  });

  it('con la red o el llavero colgados, la tarea termina a los cuatro segundos', async () => {
    vi.useFakeTimers();
    const colgado = () => new Promise<never>(() => undefined);
    for (const colgar of [() => void (red = colgado), () => void (tel.token = colgado)]) {
      colgar();
      let termino = false;
      void ofertaDesdeFondo(oferta()).then(() => (termino = true));
      await vi.advanceTimersByTimeAsync(3_900);
      expect(termino).toBe(false);
      await vi.advanceTimersByTimeAsync(200);
      expect(termino).toBe(true);
    }
  });

  it('con Driver abierta no pinta ni cuenta; la de comida suena y no se cuenta', async () => {
    tel.estado = 'active';
    await ofertaDesdeFondo(oferta());
    expect(tel.pasos).toEqual([]);
    tel.estado = 'background';
    await ofertaDesdeFondo(oferta('oferta_pedido'));
    expect(tel.pasos).toEqual(['mostrar']);
  });

  it('el módulo solo mira: `mostrar` no lo espera y no hay permisos nuevos', () => {
    const base = join(__dirname, '../../../packages/oferta-bloqueo/android/src/main');
    const kotlin = readFileSync(
      join(base, 'java/expo/modules/ofertabloqueo/OfertaBloqueoModule.kt'),
      'utf8',
    );
    const mostrar = kotlin.slice(
      kotlin.indexOf('Function("mostrar")'),
      kotlin.indexOf('Function("comoSuena")'),
    );
    expect(mostrar).toContain('.notify(');
    expect(mostrar).not.toMatch(/AudioManager|currentInterruptionFilter/);
    const manifiesto = readFileSync(join(base, 'AndroidManifest.xml'), 'utf8');
    expect(manifiesto.match(/<uses-permission[^>]*>/g)).toHaveLength(1);
  });
});
