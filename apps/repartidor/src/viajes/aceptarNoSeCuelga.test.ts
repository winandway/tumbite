// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, renderHook } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { ErrorApi } from '@tumbite/compartido';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-ACEPTAR-NO-SE-CUELGA (28 dic 2026, medido en el emulador) — todos los países · Driver. Sin red al tocar
 * Aceptar, la hoja quedaba girando, muda y puesta después de vencer. Aquí la hoja, la alarma, el tope y
 * `aceptarTrabajo` son los de verdad; la red y el teléfono, de mentira.
 */
const m = vi.hoisted(() => ({
  estado: 'active' as string,
  sobreBloqueo: false,
  oyentes: new Set<(e: string) => void>(),
  sonando: 0,
  puestos: [] as string[],
}));
vi.mock('react-native', () => ({
  AppState: {
    get currentState() {
      return m.estado;
    },
    addEventListener: (_: string, fn: (e: string) => void) => {
      m.oyentes.add(fn);
      return { remove: () => m.oyentes.delete(fn) };
    },
  },
  Platform: { OS: 'android' },
  Vibration: { vibrate: () => undefined, cancel: () => undefined },
}));
vi.mock(
  '@tumbite/movil',
  async () => await import('../../../../packages/movil/src/respuestaUnica'),
);
vi.mock('../grandes/accesibilidad', () => ({ vibracionOferta: () => [0, 1] }));
vi.mock('../../assets/sonidos/oferta_bucle.wav', () => ({ default: 1 }));
vi.mock('expo-audio', () => ({
  createAudioPlayer: () => {
    let suena = false;
    let avisar: (s: { playing: boolean }) => void = () => undefined;
    const apagar = () => {
      if (suena) m.sonando -= 1;
      suena = false;
    };
    return {
      play: () => {
        if (!suena) m.sonando += 1;
        suena = true;
        avisar({ playing: true });
      },
      pause: apagar,
      remove: () => undefined,
      release: apagar,
      seekTo: () => Promise.resolve(),
      addListener: (_: string, fn: (s: { playing: boolean }) => void) => {
        avisar = fn;
      },
    };
  },
}));
vi.mock('@tumbite/oferta-bloqueo', () => ({
  OfertaBloqueo: {
    quitar: () => {
      m.puestos = [];
    },
    mostrar: (id: string) => {
      m.puestos = [id];
      return true;
    },
    volumenes: () => null,
    sobreBloqueo: () => m.sobreBloqueo,
    avisoPuesto: (id: string) => m.puestos.includes(id),
  },
}));
vi.mock('expo-notifications', () => ({
  getPresentedNotificationsAsync: () => Promise.resolve([]),
}));

import { aceptarTrabajo, seVence, type ResultadoAceptar } from './aceptarOferta';
import { TOPE_ENVIO_MS, VUELVE_A_SONAR_MS, envioConTope, topeDelEnvio } from './envioConTope';
import { claveOferta, soltarAlVencer } from './ofertaTiempo';
import { useRespuestaOferta } from './respuestaOferta';

const OFERTA = { operacionId: 'v1', expiraEn: 'x' };
const nunca = () => new Promise<never>(() => undefined);
const enMs = <T>(ms: number, v: T) => new Promise<T>((ok) => setTimeout(() => ok(v), ms));
const no = (ms: number, estado = 409) =>
  new Promise<never>((_, mal) =>
    setTimeout(() => mal(new ErrorApi('Esta oferta ya no está disponible.', estado)), ms),
  );
const pasar = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const cambiar = async (estado: string) => {
  m.estado = estado;
  act(() => m.oyentes.forEach((fn) => fn(estado)));
  await pasar(10);
};
const suenaElTono = () => expect([m.sonando, m.puestos]).toEqual([1, []]);
const suenaElAviso = () => expect([m.sonando, m.puestos]).toEqual([0, ['v1']]);
const nada = () => expect([m.sonando, m.puestos]).toEqual([0, []]);

/** Inicio en pequeño: la hoja, lo que se acepta y el viaje. */
async function driver(
  duraMs: number,
  red: { mandar: () => Promise<unknown>; suyo?: () => string | null },
) {
  const venceEn = Date.now() + duraMs;
  const cuenta = { envios: 0, preguntas: 0, topes: [] as number[], resultados: [] as string[] };
  type Aceptando = { de: 'viaje'; oferta: typeof OFERTA; confirmada: boolean } | null;
  let duda = false;
  const { result: r } = renderHook(() => {
    const [aceptando, setAceptando] = useState<Aceptando>(null);
    const [vencida, setVencida] = useState(false);
    const [viaje, setViaje] = useState<string | null>(null);
    const [sinRespuesta, setSin] = useState(false);
    const [errores, setErrores] = useState<string[]>([]);
    const aLaVista = !viaje && (aceptando !== null || !vencida);
    const aceptar = async (topeMs: number) => {
      cuenta.topes.push(topeMs);
      const enDuda = duda;
      setSin(false);
      setAceptando({ de: 'viaje', oferta: OFERTA, confirmada: false });
      const x: ResultadoAceptar = await aceptarTrabajo({
        id: 'v1',
        enDuda,
        mandar: () =>
          envioConTope(topeMs, 'es', () => {
            cuenta.envios += 1;
            return red.mandar();
          }),
        leer: async () => {
          cuenta.preguntas += 1;
          if (!red.suyo) return nunca();
          const id = red.suyo();
          return id ? { trabajo: id, suyos: [id] } : null;
        },
        pintar: (id) => setViaje(id),
        alResolver: () => undefined,
        alConfirmar: () => setAceptando((a) => a && { ...a, confirmada: true }),
      });
      cuenta.resultados.push(x.tipo);
      setAceptando(null);
      duda = x.tipo === 'duda';
      setSin(duda);
      if (x.tipo === 'rechazado') {
        setErrores((e) => [...e, String((x.error as Error).message)]);
        setVencida(true);
      }
    };
    return { aceptando, setAceptando, setVencida, aLaVista, viaje, sinRespuesta, errores, aceptar };
  });
  // La hoja se monta y se desmonta como en Inicio.
  const h = renderHook(
    (p: { sinRespuesta: boolean; confirmada: boolean }) => {
      const [ahora, setAhora] = useState(Date.now());
      useEffect(() => {
        const reloj = setInterval(() => setAhora(Date.now()), 250);
        return () => clearInterval(reloj);
      }, []);
      const quedan = Math.max(0, Math.ceil((venceEn - ahora) / 1000));
      useEffect(() => {
        if (!seVence(quedan, p.confirmada)) return;
        r.current.setVencida(true);
        r.current.setAceptando((a) => soltarAlVencer(a, claveOferta(OFERTA)));
      }, [quedan, p.confirmada]);
      return useRespuestaOferta({
        id: 'v1',
        venceEn,
        idioma: 'es',
        alAceptar: (tope) => r.current.aceptar(tope),
        alRechazar: () => true,
        ...p,
      });
    },
    { initialProps: { sinRespuesta: false, confirmada: false } },
  );
  let montada = true;
  const poner = () => {
    if (!montada) return;
    if (!r.current.aLaVista) {
      montada = false;
      return h.unmount();
    }
    h.rerender({
      sinRespuesta: r.current.sinRespuesta,
      confirmada: Boolean(r.current.aceptando?.confirmada),
    });
  };
  const seguir = async (ms: number) => {
    for (let t = 0; t < ms; t += 250) {
      await pasar(Math.min(250, ms - t));
      poner();
    }
    await pasar(1);
  };
  await seguir(500);
  suenaElTono();
  return {
    cuenta,
    seguir,
    inicio: () => r.current,
    hojaPuesta: () => montada,
    girando: () => montada && h.result.current.enCurso !== null,
    tocar: async () => {
      act(() => h.result.current.aceptar());
      await pasar(1);
      poner();
      await pasar(1);
    },
  };
}

beforeEach(() => {
  document.body.innerHTML = '';
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  Object.assign(m, { estado: 'active', sobreBloqueo: false, puestos: [] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('C-ACEPTAR-NO-SE-CUELGA · el tope', () => {
  it('corta a su tope una petición que nunca contesta, y nunca pasa del vencimiento', async () => {
    expect(topeDelEnvio(Date.now() + 30_000)).toBe(TOPE_ENVIO_MS);
    expect(topeDelEnvio(Date.now() + 4_000)).toBe(4_000);
    expect(topeDelEnvio(Date.now() - 1)).toBe(0);
    const oyentes = m.oyentes.size;
    const fin = vi.fn();
    envioConTope(4_000, 'es', nunca).catch(fin);
    await vi.advanceTimersByTimeAsync(3_999);
    expect(fin).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(fin.mock.calls[0]?.[0]).toMatchObject({ estado: 0 });
    expect(m.oyentes.size).toBe(oyentes);
  });

  it('con los relojes frenados detrás, se corta al volver al frente si ya pasó su hora', async () => {
    const fin = vi.fn();
    envioConTope(5_000, 'es', nunca).catch(fin);
    const oyente = [...m.oyentes].at(-1);
    oyente?.('active');
    await Promise.resolve();
    vi.setSystemTime(Date.now() + 6_000); // pasó la hora sin que corriera ningún reloj
    oyente?.('background');
    await Promise.resolve();
    expect(fin).not.toHaveBeenCalled();
    oyente?.('active');
    await vi.waitFor(() => expect(fin).toHaveBeenCalledTimes(1));
  });

  it('una respuesta que llega después del corte ya no cambia nada', async () => {
    const ok = vi.fn();
    const mal = vi.fn();
    const terminado = vi.fn();
    envioConTope(1_000, 'es', () => enMs(2_000, 'tarde'), terminado).then(ok, mal);
    await vi.advanceTimersByTimeAsync(1_500);
    // C-ABRIENDO-SIN-DESCONECTAR: ya no se espera, pero el envío sigue vivo.
    expect([mal.mock.calls.length, terminado.mock.calls.length]).toEqual([1, 0]);
    await vi.advanceTimersByTimeAsync(1_500);
    expect([ok.mock.calls.length, mal.mock.calls.length]).toEqual([0, 1]);
    expect(terminado).toHaveBeenCalledTimes(1);
  });
});

describe('C-ACEPTAR-NO-SE-CUELGA · la hoja', () => {
  it('sin red: vuelve a sonar a los 5 s, el botón vuelve al cortarse y al vencer no queda nada', async () => {
    const d = await driver(35_000, { mandar: nunca });
    await d.tocar();
    nada();
    await d.seguir(VUELVE_A_SONAR_MS + 250);
    expect(d.girando()).toBe(true);
    suenaElTono();
    await d.seguir(TOPE_ENVIO_MS - VUELVE_A_SONAR_MS);
    expect(d.girando()).toBe(false);
    expect(d.inicio().sinRespuesta).toBe(true);
    suenaElTono();
    await d.seguir(23_000);
    expect(d.hojaPuesta()).toBe(false);
    nada();
  });

  it('tocando a último momento, al llegar a cero la hoja se quita y calla', async () => {
    const d = await driver(9_000, { mandar: nunca });
    await d.seguir(1_000);
    await d.tocar();
    expect(d.cuenta.topes[0]).toBeLessThanOrEqual(7_500);
    await d.seguir(8_000);
    expect(d.hojaPuesta()).toBe(false);
    nada();
    await d.seguir(20_000);
    nada();
  });

  it('al vencer se quita aunque el envío siga colgado', () => {
    const colgada = { de: 'viaje' as const, oferta: OFERTA, confirmada: false };
    expect(soltarAlVencer(colgada, claveOferta(OFERTA))).toBeNull();
    expect(soltarAlVencer(colgada, 'otra')).toBe(colgada);
    const suya = { ...colgada, confirmada: true };
    expect(soltarAlVencer(suya, claveOferta(OFERTA))).toBe(suya);
  });

  it('bloquea con el Aceptar de camino: sale su aviso, y al volver nunca suenan los dos', async () => {
    const d = await driver(35_000, { mandar: nunca });
    await d.tocar();
    await cambiar('background');
    suenaElAviso();
    await cambiar('active');
    nada();
    await d.seguir(VUELVE_A_SONAR_MS);
    suenaElTono();
  });

  it('encima del bloqueo, poner la clave tras aceptar no hace sonar el aviso', async () => {
    const d = await driver(35_000, { mandar: nunca });
    m.sobreBloqueo = true;
    await d.tocar();
    await cambiar('background');
    nada();
  });

  it('doble toque: un solo envío, y el segundo no calla lo que ya volvió a sonar', async () => {
    const d = await driver(35_000, { mandar: nunca });
    await d.tocar();
    await d.tocar();
    await d.seguir(VUELVE_A_SONAR_MS + 250);
    suenaElTono();
    await d.tocar();
    suenaElTono();
    expect(d.cuenta.envios).toBe(1);
  });

  it('el servidor dijo que sí: calla y no se cierra en cero mientras llegan los datos', async () => {
    const d = await driver(8_000, { mandar: () => enMs(6_000, { ok: true }) });
    await d.tocar();
    await d.seguir(5_250);
    suenaElTono();
    await d.seguir(1_250);
    nada();
    await d.seguir(1_500);
    expect(d.hojaPuesta()).toBe(true);
    nada();
  });
});

describe('C-ACEPTAR-NO-SE-CUELGA · llegó, pero la respuesta se perdió', () => {
  it('tras el corte pregunta una vez: si es suyo, entra al viaje y calla', async () => {
    const d = await driver(35_000, { mandar: nunca, suyo: () => 'v1' });
    await d.tocar();
    await d.seguir(TOPE_ENVIO_MS + 500);
    expect(d.inicio().viaje).toBe('v1');
    expect(d.hojaPuesta()).toBe(false);
    expect([d.cuenta.envios, d.cuenta.preguntas]).toEqual([1, 1]);
    nada();
  });

  it('si no es suyo, sigue sonando; y no pregunta en bucle', async () => {
    const d = await driver(35_000, { mandar: nunca, suyo: () => null });
    await d.tocar();
    await d.seguir(TOPE_ENVIO_MS + 8_000);
    suenaElTono();
    expect([d.cuenta.envios, d.cuenta.preguntas]).toEqual([1, 1]);
  });

  it('otro toque sobre la que ya era suya entra al viaje, aunque el servidor conteste que no', async () => {
    let red: () => Promise<unknown> = nunca;
    let suyo: string | null = null;
    const d = await driver(35_000, { mandar: () => red(), suyo: () => suyo });
    await d.tocar();
    await d.seguir(TOPE_ENVIO_MS + 500);
    red = () => no(300);
    suyo = 'v1';
    await d.tocar();
    await d.seguir(1_000);
    expect(d.inicio().viaje).toBe('v1');
    expect(d.inicio().errores).toEqual([]);
    nada();
  });

  it('otro toque y un «no» de verdad: se pregunta una vez y se dice el motivo', async () => {
    let red: () => Promise<unknown> = nunca;
    const d = await driver(35_000, { mandar: () => red(), suyo: () => null });
    await d.tocar();
    await d.seguir(TOPE_ENVIO_MS + 500);
    red = () => no(300);
    await d.tocar();
    await d.seguir(1_000);
    expect(d.inicio().errores).toEqual(['Esta oferta ya no está disponible.']);
    expect(d.cuenta.preguntas).toBe(2);
    nada();
  });

  it('otro toque, un «no» y la pregunta sin contestar: sigue en duda, nunca un error', async () => {
    let red: () => Promise<unknown> = nunca;
    const d = await driver(35_000, { mandar: () => red() });
    await d.tocar();
    await d.seguir(TOPE_ENVIO_MS + 500);
    red = () => no(300);
    await d.tocar();
    await d.seguir(9_000);
    expect(d.cuenta.resultados).toEqual(['duda', 'duda']);
    expect(d.inicio().errores).toEqual([]);
    suenaElTono();
  });

  it('la red vuelve a mitad: el siguiente toque la toma', async () => {
    let red: () => Promise<unknown> = nunca;
    const d = await driver(35_000, {
      mandar: () => red(),
      suyo: () => (red === nunca ? null : 'v1'),
    });
    await d.tocar();
    await d.seguir(TOPE_ENVIO_MS + 500);
    red = () => enMs(500, { ok: true });
    await d.tocar();
    await d.seguir(1_000);
    expect(d.inicio().viaje).toBe('v1');
    nada();
  });
});

describe('C-ACEPTAR-NO-SE-CUELGA · el cableado de Inicio', () => {
  const inicio = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
  it('en duda pregunta al volver la red, al volver al frente y una última vez; nunca en serie', () => {
    expect(inicio).toMatch(
      /if \(!sinRedOfertas && avisoAceptarRef\.current\?\.tipo === 'duda'\) void cargar\(\);[\s\S]{0,120}\}, \[sinRedOfertas\]\);/,
    );
    expect(inicio).toMatch(/if \(e === 'active'\) void cargar\(\);/);
    const [, enDuda = ''] = inicio.split("if (r.tipo === 'duda') {");
    const bloque = enDuda.slice(0, enDuda.indexOf('return;'));
    expect(bloque).toContain('r.error.sinConexion) indicarSinRed(true)');
    expect(bloque.match(/setTimeout\(/g)).toHaveLength(1);
    expect(bloque).toMatch(
      /a\.en === en && a\.tipo === 'duda'\) void cargar\(\);\s*\}, MS_CERRAR_DUDA\);/,
    );
    expect(bloque).not.toMatch(/forEach|setInterval|'POST'/);
  });
  it('viaje y comida saben si el toque anterior quedó en duda', () => {
    expect(inicio).toContain('const enDuda = avisoAceptarRef.current?.id === id;');
    expect(inicio).toMatch(/const comunes = \{\s*id,\s*enDuda,/);
    expect(inicio.match(/\.\.\.comunes,/g)).toHaveLength(2);
  });
  it('las dos hojas sueltan lo que se aceptaba al vencer, y el Rechazar no espera la recarga', () => {
    expect(inicio).toMatch(
      /vencer\(clave\);\s*setAceptando\(\(a\) => soltarAlVencer\(a, clave\)\);/,
    );
    expect(inicio.match(/alVencer=\{\(\) => vencerHoja\(/g)).toHaveLength(2);
    const rechazar = inicio.slice(inicio.indexOf('async function rechazarOferta('));
    expect(rechazar.slice(0, rechazar.indexOf('return salio;'))).not.toContain('await cargar()');
  });
});
