import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-PASO-GUARDADO-ANTES (T6, 23 dic 2026, Gerencia; capturas t6 y a13 a a16 del tren f3558841f0) —
 * todos los países. Con la señal cortada, «Desliza al llegar» quedaba «ocupado» más de cinco minutos
 * y, al cerrar la app, la llegada se perdía: el paso solo se guardaba después de fallar la red, detrás
 * de una fila que podía quedar colgada para siempre. Aquí cada eslabón se cuelga con una promesa que
 * nunca responde y el paso se guarda igual, a tiempo. Vistas en ROJO antes del arreglo.
 */
const disco = new Map<string, string>();
let colgarDisco = false;
const nunca = () => new Promise<never>(() => undefined);
vi.mock('react-native', () => ({
  AppState: { addEventListener: () => ({ remove: () => undefined }) },
}));
vi.mock('@tumbite/movil', () => ({
  almacenTelefono: {
    leer: (k: string) => (colgarDisco ? nunca() : Promise.resolve(disco.get(k) ?? null)),
    guardar: (k: string, v: string) =>
      colgarDisco ? nunca() : Promise.resolve(void disco.set(k, v)),
    borrar: (k: string) => (colgarDisco ? nunca() : Promise.resolve(void disco.delete(k))),
  },
}));

type Modulo = typeof import('./pasosSinSenal');
let m: Modulo;
const LLAVE = 'divoox.driver.pasosSinSenal.v1';
const enDisco = () => JSON.parse(disco.get(LLAVE) ?? '[]') as { paso: string; clave: string }[];
const paso = (nombre: 'llegue' | 'iniciar' | 'terminar', clave: string) => ({
  operacionId: 'op-1',
  paso: nombre,
  cuerpo: {},
  clave,
  hechoEn: Date.now(),
  lectura: null,
});
const MIN = 60_000;

beforeEach(async () => {
  vi.useFakeTimers();
  disco.clear();
  colgarDisco = false;
  vi.resetModules();
  m = await import('./pasosSinSenal');
});
afterEach(() => vi.useRealTimers());

/** ¿Terminó antes de `ms`? (con el reloj de mentira) */
async function terminaEn(p: Promise<unknown>, ms: number) {
  let fin = false;
  void p.then(
    () => (fin = true),
    () => (fin = true),
  );
  await vi.advanceTimersByTimeAsync(ms);
  return fin;
}

describe('C-PASO-GUARDADO-ANTES: ningún eslabón de la fila bloquea el guardado', () => {
  it('los puntos del GPS que nunca terminan de subir no frenan el guardado de «Llegué»', async () => {
    await m.guardarPaso(paso('llegue', 'clave-llegue-1'));
    m.fijarAntesDeLosPasos(nunca);
    void m.sincronizarFila({ pedir: nunca, subirFoto: nunca } as never).catch(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    const guardado = m.guardarPaso(paso('iniciar', 'clave-iniciar-1'));
    expect(await terminaEn(guardado, 5_000)).toBe(true);
    expect(enDisco().map((p) => p.clave)).toEqual(['clave-llegue-1', 'clave-iniciar-1']);
  });

  it('un envío que nunca responde no frena el guardado, y al soltarse no borra lo guardado después', async () => {
    await m.guardarPaso(paso('llegue', 'clave-llegue-2'));
    let soltar: (v: unknown) => void = () => undefined;
    const pedir = vi.fn(() => new Promise((ok) => (soltar = ok)));
    const envio = m.sincronizarFila({ pedir, subirFoto: nunca } as never).catch(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    const guardado = m.guardarPaso(paso('iniciar', 'clave-iniciar-2'));
    expect(await terminaEn(guardado, 5_000)).toBe(true);
    // El envío viejo contesta por fin: se lleva SOLO lo que mandó.
    soltar({});
    await vi.advanceTimersByTimeAsync(0);
    await envio;
    expect(enDisco().map((p) => p.clave)).toEqual(['clave-iniciar-2']);
  });

  it('una fila colgada se suelta sola: el siguiente intento vuelve a mandar', async () => {
    await m.guardarPaso(paso('llegue', 'clave-llegue-3'));
    m.fijarAntesDeLosPasos(nunca);
    const pedir = vi.fn(() => Promise.resolve({}));
    const primero = m.sincronizarFila({ pedir, subirFoto: nunca } as never).catch(() => undefined);
    expect(await terminaEn(primero, 2 * MIN)).toBe(true);
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(enDisco()).toEqual([]);
  });

  it('el almacén que nunca responde no deja esperando para siempre', async () => {
    colgarDisco = true;
    expect(await terminaEn(m.guardarPaso(paso('llegue', 'clave-llegue-4')), 10_000)).toBe(true);
    expect(await terminaEn(m.leerFila(), 10_000)).toBe(true);
  });
});

describe('C-PASO-GUARDADO-ANTES: el paso sale a la red con respaldo en el teléfono', () => {
  it('se guarda ANTES de salir a la red, con su hora y su clave, y se borra cuando el servidor confirma', async () => {
    const vistoAlSalir: string[][] = [];
    const r = await m.pasoConRespaldo(paso('llegue', 'clave-directa-1'), () => {
      vistoAlSalir.push(enDisco().map((p) => p.clave));
      return Promise.resolve({ ok: true });
    });
    expect(vistoAlSalir).toEqual([['clave-directa-1']]);
    expect(r).toEqual({ tipo: 'respuesta', r: { ok: true } });
    expect(enDisco()).toEqual([]);
  });

  it('sin respuesta en 8 segundos la pantalla sigue; el paso queda guardado y la fila no lo manda dos veces a la vez', async () => {
    const pedir = vi.fn(() => Promise.resolve({}));
    const p = m.pasoConRespaldo(paso('llegue', 'clave-directa-2'), nunca);
    expect(await terminaEn(p, 8_000)).toBe(true);
    expect((await p).tipo).toBe('demorado');
    expect(enDisco().map((q) => q.clave)).toEqual(['clave-directa-2']);
    // El envío directo sigue en camino: la fila espera.
    await m.sincronizarFila({ pedir, subirFoto: nunca } as never);
    expect(pedir).not.toHaveBeenCalled();
    // Si el directo se cuelga para siempre, la fila lo manda igual con la misma clave.
    await vi.advanceTimersByTimeAsync(90_000);
    await m.sincronizarFila({ pedir, subirFoto: nunca } as never);
    expect(pedir).toHaveBeenCalledTimes(1);
    const llamada = pedir.mock.calls.at(0) as unknown as [
      string,
      string,
      unknown,
      { cabeceras: Record<string, string> },
    ];
    expect(llamada[3].cabeceras['idempotency-key']).toBe('clave-directa-2');
    expect(enDisco()).toEqual([]);
  });

  it('una respuesta clara del servidor (409) lo saca de la fila; sin conexión se queda', async () => {
    const rechazo = Object.assign(new Error('ya no corresponde'), { estado: 409 });
    const a = await m.pasoConRespaldo(paso('llegue', 'clave-directa-3'), () =>
      Promise.reject(rechazo),
    );
    expect(a).toEqual({ tipo: 'error', x: rechazo });
    expect(enDisco()).toEqual([]);
    const corte = Object.assign(new Error('sin conexión'), { estado: 0 });
    const b = await m.pasoConRespaldo(paso('llegue', 'clave-directa-4'), () =>
      Promise.reject(corte),
    );
    expect(b).toEqual({ tipo: 'error', x: corte });
    expect(enDisco().map((q) => q.clave)).toEqual(['clave-directa-4']);
  });
});

describe('C-PASO-GUARDADO-ANTES: una llegada vieja, de otro viaje, no bloquea ni ensucia la nueva', () => {
  const vieja = { ...paso('llegue', 'clave-vieja-1'), operacionId: 'op-viejo' };
  const rutas = (pedir: ReturnType<typeof vi.fn>) => pedir.mock.calls.map((c) => String(c[1]));

  it('con la vieja en la fila, la llegada nueva sale directo y se confirma', async () => {
    await m.guardarPaso(vieja);
    const r = await m.pasoConRespaldo(paso('llegue', 'clave-nueva-1'), () =>
      Promise.resolve({ ok: true }),
    );
    expect(r).toEqual({ tipo: 'respuesta', r: { ok: true } });
    expect(enDisco().map((q) => q.clave)).toEqual(['clave-vieja-1']);
  });

  it('la vieja que el servidor nunca contesta no hace esperar a la nueva guardada', async () => {
    await m.guardarPaso(vieja);
    await m.guardarPaso(paso('llegue', 'clave-nueva-2'));
    const pedir = vi.fn((_m: string, ruta: string) =>
      ruta.includes('op-viejo') ? nunca() : Promise.resolve({}),
    );
    const envio = m.sincronizarFila({ pedir, subirFoto: nunca } as never);
    await vi.advanceTimersByTimeAsync(0);
    expect(rutas(pedir)).toContain('/datos/conductor/operaciones/op-1/llegue');
    await vi.advanceTimersByTimeAsync(MIN);
    await envio;
    expect(enDisco().map((q) => q.clave)).toEqual(['clave-vieja-1']);
  });

  it('la vieja en camino o sin revisar solo detiene lo de SU viaje', async () => {
    const directa = m.pasoConRespaldo(vieja, nunca);
    await vi.advanceTimersByTimeAsync(8_000);
    await directa;
    await m.guardarPaso({
      ...vieja,
      operacionId: 'op-otro',
      clave: 'clave-otro',
      sinRevisar: true,
    });
    await m.guardarPaso(paso('llegue', 'clave-nueva-3'));
    const pedir = vi.fn(() => Promise.resolve({}));
    await m.sincronizarFila({ pedir, subirFoto: nunca } as never);
    expect(rutas(pedir)).toEqual(['/datos/conductor/operaciones/op-1/llegue']);
    expect(enDisco().map((q) => q.clave)).toEqual(['clave-vieja-1', 'clave-otro']);
  });

  it('si el servidor devuelve la vieja, el aviso dice que es de un viaje anterior', () => {
    const devuelto = { paso: 'llegue' as const, operacionId: 'op-viejo', mensaje: 'Ya terminó.' };
    m.fijarViajeEnPantalla('op-1', 'en');
    expect(m.avisoDevuelto(devuelto).mensaje).toMatch(/earlier trip[\s\S]*Ya terminó\./);
    const quitar = m.fijarViajeEnPantalla('op-1', 'es');
    expect(m.avisoDevuelto(devuelto).mensaje).toMatch(/viaje anterior[\s\S]*Ya terminó\./);
    expect(m.avisoDevuelto({ ...devuelto, operacionId: 'op-1' }).mensaje).toBe('Ya terminó.');
    quitar();
    expect(m.avisoDevuelto(devuelto).mensaje).toBe('Ya terminó.');
  });
});
