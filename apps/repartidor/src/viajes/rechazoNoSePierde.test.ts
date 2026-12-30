// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-RECHAZO-NO-SE-PIERDE (23 dic 2026, dictamen del dueño de app-driver) — todos los países. El
 * servidor rechazaba un paso guardado y el conductor no se enteraba: con la app detrás el mensaje se
 * tiraba, y de dos viajes solo se decía uno. Quedaba «Viaje terminado» de un viaje que seguía abierto.
 */
const h = vi.hoisted(() => ({
  falloAvisos: '',
  disco: new Map<string, string>(),
  leer: null as null | (() => Promise<string | null>),
}));
vi.mock('react-native', () => ({
  AppState: { addEventListener: () => ({ remove: () => undefined }) },
}));
vi.mock('@tumbite/movil', () => ({
  almacenTelefono: {
    leer: (k: string) =>
      h.falloAvisos === 'leer' && k.includes('Devueltos')
        ? Promise.reject(new Error('lectura fallida'))
        : h.leer
          ? h.leer()
          : Promise.resolve(h.disco.get(k) ?? null),
    guardar: (k: string, v: string) =>
      h.falloAvisos === 'apartar' && k.includes('.danado.')
        ? Promise.reject(new Error('sin espacio'))
        : h.falloAvisos === 'fila' && k.includes('SinSenal') && v.includes('avisoCierre')
          ? Promise.reject(new Error('falló la fila'))
          : h.falloAvisos === 'guardar' && k.includes('Devueltos')
            ? Promise.reject(new Error('escritura fallida'))
            : Promise.resolve(void h.disco.set(k, v)),
    borrar: (k: string) => Promise.resolve(void h.disco.delete(k)),
  },
}));

type Modulo = typeof import('./pasosSinSenal');
let m: Modulo;
const abrirApp = async () => {
  vi.resetModules();
  m = await import('./pasosSinSenal');
};
const paso = (operacionId: string, nombre: 'llegue' | 'terminar') => ({
  operacionId,
  paso: nombre,
  cuerpo: {},
  clave: `clave-${operacionId}-${nombre}`,
  hechoEn: Date.now(),
  lectura: null,
});
const rechaza = () =>
  vi.fn((_m: string, ruta: string) =>
    Promise.reject(Object.assign(new Error(`No: ${ruta.split('/')[4]}`), { estado: 409 })),
  );
const sinFoto = () => Promise.reject(new Error('sin foto'));

beforeEach(async () => {
  h.disco.clear();
  h.falloAvisos = '';
  h.leer = null;
  await abrirApp();
});
afterEach(cleanup);

describe('C-RECHAZO-NO-SE-PIERDE', () => {
  it('con la app detrás, el rechazo queda guardado aunque el teléfono cierre la app', async () => {
    await m.guardarPaso(paso('op-1', 'terminar'));
    await m.vaciarFilaDesdeFondo({ pedir: rechaza() } as never);
    expect(await m.leerFila()).toEqual([]);
    await abrirApp();
    const { result } = renderHook(() =>
      m.useFilaSinSenal({ pedir: rechaza(), subirFoto: sinFoto } as never, 'ana', () => undefined),
    );
    await act(async () => undefined);
    expect(result.current.devuelto).toMatchObject({ operacionId: 'op-1', mensaje: 'No: op-1' });
  });

  it('con la app abierta y el envío de fondo, el aviso sale sin volver a abrirla', async () => {
    const { result } = renderHook(() =>
      m.useFilaSinSenal({ pedir: rechaza(), subirFoto: sinFoto } as never, 'ana', () => undefined),
    );
    await m.guardarPaso(paso('op-1', 'llegue'));
    await act(async () => {
      await m.vaciarFilaDesdeFondo({ pedir: rechaza() } as never);
    });
    expect(result.current.devuelto?.mensaje).toBe('No: op-1');
  });

  it('los de dos viajes se dicen uno detrás del otro, y cada uno se va solo cuando se lee', async () => {
    await m.guardarPaso(paso('op-viejo', 'terminar'));
    await m.guardarPaso(paso('op-1', 'llegue'));
    const { result } = renderHook(() =>
      m.useFilaSinSenal({ pedir: rechaza(), subirFoto: sinFoto } as never, 'ana', () => undefined),
    );
    await act(() => result.current.sincronizar());
    const primero = result.current.devuelto;
    expect(primero?.mensaje).toBe('No: op-1');
    // Un paso nuevo no borra lo que todavía no leyó, ni le repite el aviso que tiene delante.
    const nueva = await m.guardarPaso(paso('op-1', 'terminar'));
    await act(async () => result.current.alGuardar(nueva));
    expect(result.current.devuelto).toBe(primero);
    await act(async () => {
      result.current.cerrarAviso();
      result.current.cerrarAviso();
    });
    expect(result.current.devuelto?.mensaje).toBe('No: op-viejo');
    await act(async () => result.current.cerrarAviso());
    expect(result.current.devuelto).toBeNull();
    await abrirApp();
    expect(await m.leerDevueltos()).toEqual([]);
  });

  it('el mismo rechazo no se anota dos veces', async () => {
    const d = { paso: 'terminar' as const, operacionId: 'op-1', mensaje: 'No' };
    await m.anotarDevueltos([d]);
    const [viejo] = await m.leerDevueltos();
    await m.anotarDevueltos([{ ...d, mensaje: 'Otra vez no' }]);
    // El segundo rechazo toma el lugar del primero: es otro objeto y el inicio suelta el cierre otra vez.
    const lista = await m.leerDevueltos();
    expect(lista.map((q) => q.mensaje)).toEqual(['Otra vez no']);
    expect(lista[0]).not.toBe(viejo);
  });

  it('dos rechazos anotados en el mismo instante quedan los dos', async () => {
    const d = (operacionId: string) => ({ paso: 'terminar' as const, operacionId, mensaje: 'No' });
    await Promise.all([m.anotarDevueltos([d('op-1')]), m.anotarDevueltos([d('op-2')])]);
    expect(await m.leerDevueltos()).toHaveLength(2);
  });

  it('si el teléfono no contesta al leer los avisos, no los da por borrados', async () => {
    vi.useFakeTimers();
    try {
      await m.anotarDevueltos([{ paso: 'terminar', operacionId: 'op-1', mensaje: 'No' }]);
      await abrirApp();
      h.leer = () => new Promise(() => undefined);
      const nuevo = m
        .anotarDevueltos([{ paso: 'llegue', operacionId: 'op-2', mensaje: 'No' }])
        .catch(() => 'sin leer');
      await vi.advanceTimersByTimeAsync(m.TOPE_GUARDAR_MS * 3);
      expect(await nuevo).toBe('sin leer');
      h.leer = null;
      expect((await m.leerDevueltos()).map((d) => d.operacionId)).toEqual(['op-1']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('dos conductores en el mismo teléfono: lo de uno no sale ni se le dice al otro', async () => {
    const abrir = (cuenta: string, pedir: unknown) =>
      renderHook(() =>
        m.useFilaSinSenal({ pedir, subirFoto: sinFoto } as never, cuenta, () => undefined),
      );
    const deAna = abrir('ana', rechaza());
    await act(async () => undefined);
    await m.guardarPaso(paso('op-rechazado', 'terminar'));
    await act(() => deAna.result.current.sincronizar());
    await m.guardarPaso(paso('op-pendiente', 'terminar'));
    deAna.unmount();

    const pedir = vi.fn(() => Promise.resolve({}));
    const deLuis = abrir('luis', pedir);
    await act(async () => undefined);
    await act(() => deLuis.result.current.sincronizar());
    expect(pedir).not.toHaveBeenCalled();
    expect(deLuis.result.current.fila).toEqual([]);
    expect(deLuis.result.current.devuelto).toBeNull();
    deLuis.unmount();

    // Ana vuelve a entrar: su paso sigue guardado, sale, y su aviso la espera.
    const otraVez = abrir('ana', pedir);
    await act(async () => undefined);
    expect(otraVez.result.current.devuelto?.operacionId).toBe('op-rechazado');
    await act(() => otraVez.result.current.sincronizar());
    expect(pedir).toHaveBeenCalledTimes(1);
  });

  it('la tarea de fondo tampoco manda lo de otra cuenta después de reiniciarse la app', async () => {
    const pedir = vi.fn(() => Promise.resolve({}));
    const abrir = (cuenta: string) =>
      renderHook(() =>
        m.useFilaSinSenal({ pedir, subirFoto: sinFoto } as never, cuenta, () => undefined),
      );
    abrir('ana');
    await act(async () => undefined);
    await m.guardarPaso(paso('op-1', 'terminar'));
    cleanup();
    abrir('luis');
    await act(async () => undefined);
    cleanup();
    await abrirApp();
    await m.vaciarFilaDesdeFondo({ pedir } as never);
    expect(pedir).not.toHaveBeenCalled();
  });
});

describe('C-DRIVER-REINICIO · viaje guardado al volver a abrir', () => {
  it.each([0, 408, 429, 500, 503])('el fallo %i no borra el viaje al reabrir', async (estado) => {
    const viaje = { id: 'op-1', estado: 'en_curso' };
    await m.guardarViajeLocal(viaje);
    await abrirApp();
    const error = Object.assign(new Error('temporal'), { estado });
    const cargar = async () => {
      const r = await Promise.reject(error).catch(m.falloConsultaViaje);
      await m.guardarViajeLocal(r.operacion);
    };
    expect(m.falloConsultaViaje).toBeTypeOf('function');
    await expect(cargar()).rejects.toBe(error);
    await abrirApp();
    expect(await m.leerViajeLocal()).toEqual(viaje);
    await m.guardarViajeLocal(null);
    await abrirApp();
    expect(await m.leerViajeLocal()).toBeNull();
  });
});
describe('C-CIERRE-SIN-PROMESA', () => {
  it.each(['directo', 'cola'])(
    'un 409 de A mientras entra B vuelve solo a A, incluso al reabrir (%s)',
    async (modo) => {
      await m.fijarCuenta('A');
      const p = paso('op-cierre', 'terminar');
      let rechazo!: (x: unknown) => void;
      let iniciado!: () => void;
      const enviado = new Promise<void>((ok) => {
        iniciado = ok;
      });
      const pedir = vi.fn(
        () =>
          new Promise<never>((_, fallo) => {
            rechazo = fallo;
            iniciado();
          }),
      );
      if (modo === 'cola') await m.guardarPaso(p);
      const envio =
        modo === 'cola'
          ? m.sincronizarFila({ pedir, subirFoto: sinFoto })
          : m.pasoConRespaldo(p, pedir);
      await enviado;
      await m.fijarCuenta('B');
      rechazo(
        Object.assign(new Error('En revisión'), {
          estado: 409,
          datos: { codigo: 'COBRO_VIAJE_EN_REVISION' },
        }),
      );
      await envio;
      expect(await m.leerDevueltos()).toEqual([]);
      await abrirApp();
      await m.fijarCuenta('A');
      expect(await m.leerDevueltos()).toMatchObject([
        { operacionId: p.operacionId, cobroTerminal: true, cuenta: 'A' },
      ]);
      await m.sincronizarFila({ pedir, subirFoto: sinFoto });
      expect(pedir).toHaveBeenCalledTimes(1);
    },
  );
  it.each(['leer', 'guardar', 'fila'])(
    'si falla %s avisos, el 409 persiste fuera de la fila enviable',
    async (fallo) => {
      await m.fijarCuenta('A');
      h.falloAvisos = fallo;
      const p = paso('op-final', 'terminar');
      const pedir = vi.fn(() =>
        Promise.reject(
          Object.assign(new Error('Rechazado'), {
            estado: 409,
            datos: { codigo: 'COBRO_VIAJE_RECHAZADO' },
          }),
        ),
      );
      await m.guardarViajeLocal({ id: p.operacionId });
      await m.pasoConRespaldo(p, pedir);
      expect(await m.leerFila()).toEqual([]);
      h.falloAvisos = '';
      await abrirApp();
      await m.sincronizarFila({ pedir, subirFoto: sinFoto });
      expect(pedir).toHaveBeenCalledTimes(1);
      expect(await m.leerDevueltos()).toMatchObject([
        { operacionId: p.operacionId, cobroTerminal: true },
      ]);
      const { result } = renderHook(() =>
        m.useFilaSinSenal({ pedir, subirFoto: sinFoto }, 'A', () => undefined),
      );
      await act(async () => undefined);
      await act(async () => result.current.cerrarAviso());
      expect(await m.leerDevueltos()).toEqual([]);
      cleanup();
      await abrirApp();
      expect(await m.leerViajeLocal()).toBeNull();
      await m.pasoConRespaldo(p, pedir);
      expect(pedir).toHaveBeenCalledTimes(1);
      await m.guardarViajeLocal({ id: 'otro' });
      expect(await m.leerViajeLocal()).toEqual({ id: 'otro' });
    },
  );
});
it('un cierre sin titular no pertenece a otra cuenta al reabrir', async () => {
  await m.registrarCobroTerminal('op-anonima', 'Cobro en revisión', null);
  await abrirApp();
  await m.fijarCuenta('B');
  expect(await m.leerDevueltos()).toEqual([]);
});
it('el respaldo vence solo tras retirar el POST viejo incluso después de 24 h', async () => {
  await m.fijarCuenta('A');
  h.falloAvisos = 'fila';
  const p = paso('op-tardia', 'terminar');
  const pedir = vi.fn(() =>
    Promise.reject(
      Object.assign(new Error('Rechazado'), {
        estado: 409,
        datos: { codigo: 'COBRO_VIAJE_RECHAZADO' },
      }),
    ),
  );
  await m.pasoConRespaldo(p, pedir);
  const { result } = renderHook(() =>
    m.useFilaSinSenal({ pedir, subirFoto: sinFoto }, 'A', () => undefined),
  );
  await act(async () => undefined);
  await act(async () => result.current.cerrarAviso());
  expect(await m.leerDevueltos()).toEqual([]);
  cleanup();
  const hora = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 24 * 3600000 + 1);
  try {
    await abrirApp();
    await m.sincronizarFila({ pedir, subirFoto: sinFoto });
    await m.pasoConRespaldo(p, pedir);
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(await m.leerFila()).toEqual([]);
  } finally {
    hora.mockRestore();
  }
});
it('un cierre normal en cola entrega el importe confirmado una vez al mismo viaje', async () => {
  const confirmar = vi.fn();
  const body = { ok: true, cobrarEnMano: 250, saldoDivoox: 600 };
  const api = { pedir: vi.fn(async () => body), subirFoto: sinFoto };
  const { result } = renderHook(() => m.useFilaSinSenal(api, 'A', () => undefined, confirmar));
  await act(async () => undefined);
  await m.guardarPaso(paso('op-mixta', 'terminar'));
  await act(() => result.current.sincronizar());
  await act(() => result.current.sincronizar());
  expect(confirmar).toHaveBeenCalledWith('op-mixta', body);
  expect(confirmar).toHaveBeenCalledTimes(1);
  expect(api.pedir).toHaveBeenCalledTimes(1);
});

describe('C-FILA-DANADA: lo guardado que no se puede leer no impide terminar el viaje', () => {
  const FILA = 'divoox.driver.pasosSinSenal.v1';
  const CIERRES = 'divoox.driver.rechazosCierre.v1';
  const AVISOS = 'divoox.driver.pasosDevueltos.v1';
  const apartados = () => [...h.disco].filter(([k]) => k.includes('.danado.')).map(([, v]) => v);
  const listo = () => vi.fn(() => Promise.resolve({ ok: true, cobrarEnMano: 800 }));

  it.each([
    [FILA, '[{"operacionId":"op-1","paso":"term'],
    [CIERRES, '{roto'],
    [FILA, '{"no":"es una lista"}'],
    [FILA, '[null,7,{"operacionId":"op-1"}]'],
  ])('%s con %s: el paso sale una vez y lo dañado queda aparte, entero', async (llave, crudo) => {
    h.disco.set(llave, crudo);
    await abrirApp();
    await m.fijarCuenta('A');
    const mandar = listo();
    expect(await m.pasoConRespaldo(paso('op-1', 'terminar'), mandar)).toMatchObject({
      tipo: 'respuesta',
    });
    expect(mandar).toHaveBeenCalledTimes(1);
    expect(apartados()).toEqual([crudo]);
    // La cola tampoco lo repite, ni ahora ni al reabrir.
    const pedir = listo();
    await m.sincronizarFila({ pedir, subirFoto: sinFoto } as never);
    await abrirApp();
    await m.fijarCuenta('A');
    await m.sincronizarFila({ pedir, subirFoto: sinFoto } as never);
    expect(pedir).not.toHaveBeenCalled();
    expect(apartados()).toEqual([crudo]);
  });

  it('de una lista con un dato malo se salva lo bueno: el otro viaje sale igual', async () => {
    await m.guardarPaso(paso('op-2', 'terminar'));
    const buena = JSON.parse(h.disco.get(FILA) ?? '[]') as unknown[];
    h.disco.set(FILA, JSON.stringify([null, ...buena]));
    await abrirApp();
    const pedir = listo();
    await m.sincronizarFila({ pedir, subirFoto: sinFoto } as never);
    expect(pedir).toHaveBeenCalledTimes(1);
  });

  it('el rechazo ya sabido manda aunque la fila esté dañada: no se repite el paso', async () => {
    await m.fijarCuenta('A');
    h.falloAvisos = 'fila';
    await m.registrarCobroTerminal('op-1', 'Rechazado', 'A');
    h.falloAvisos = '';
    expect(h.disco.has(CIERRES)).toBe(true);
    h.disco.set(FILA, '[roto');
    await abrirApp();
    const mandar = listo();
    expect(await m.pasoConRespaldo(paso('op-1', 'terminar'), mandar)).toEqual({ tipo: 'enFila' });
    expect(mandar).not.toHaveBeenCalled();
  });

  it('si no se puede apartar, lo dañado no se borra y el paso sale igual', async () => {
    h.disco.set(FILA, '[roto');
    await abrirApp();
    h.falloAvisos = 'apartar';
    const mandar = listo();
    await m.pasoConRespaldo(paso('op-1', 'terminar'), mandar);
    expect(mandar).toHaveBeenCalledTimes(1);
    expect(h.disco.get(FILA)).toBe('[roto');
    h.falloAvisos = '';
    await m.guardarPaso(paso('op-3', 'llegue'));
    expect(apartados()).toEqual(['[roto']);
    expect(h.disco.get(FILA)).toContain('op-3');
  });

  it('los avisos dañados también quedan aparte', async () => {
    h.disco.set(AVISOS, '[roto');
    await abrirApp();
    expect(await m.leerDevueltos()).toEqual([]);
    await m.anotarDevueltos([{ operacionId: 'op-9', paso: 'llegue', mensaje: 'No' }]);
    expect(apartados()).toEqual(['[roto']);
  });

  it('si leer siempre falla, «terminar» sale una vez con señal y lo guardado no se pisa', async () => {
    h.disco.set(FILA, JSON.stringify([paso('op-viejo', 'llegue')]));
    await abrirApp();
    h.leer = () => Promise.reject(new Error('no lee'));
    const mandar = listo();
    expect(await m.pasoConRespaldo(paso('op-1', 'terminar'), mandar)).toMatchObject({
      tipo: 'respuesta',
    });
    expect(mandar).toHaveBeenCalledTimes(1);
    expect(h.disco.get(FILA)).toContain('op-viejo');
  });

  it('si leer siempre falla y el servidor rechaza, el motivo llega y no se vuelve a mandar', async () => {
    const vieja = JSON.stringify([paso('op-viejo', 'llegue')]);
    h.disco.set(FILA, vieja);
    await abrirApp();
    h.leer = () => Promise.reject(new Error('no lee'));
    const x = Object.assign(new Error('Rechazado'), {
      estado: 409,
      datos: { codigo: 'COBRO_VIAJE_RECHAZADO' },
    });
    const mandar = vi.fn(() => Promise.reject(x));
    expect(await m.pasoConRespaldo(paso('op-1', 'terminar'), mandar)).toEqual({ tipo: 'error', x });
    expect(await m.pasoConRespaldo(paso('op-1', 'terminar'), mandar)).toEqual({ tipo: 'enFila' });
    expect(mandar).toHaveBeenCalledTimes(1);
    expect(h.disco.get(FILA)).toBe(vieja);
    // El teléfono volvió a leer: el aviso y lo de antes quedan los dos.
    h.leer = null;
    expect(await m.leerFila()).toMatchObject([{ operacionId: 'op-viejo' }]);
    expect(await m.leerDevueltos()).toMatchObject([{ operacionId: 'op-1', cobroTerminal: true }]);
    await vi.waitFor(() => expect(h.disco.get(FILA)).toContain('Rechazado'));
  });

  it('se cuenta una vez al servidor, sin el contenido', async () => {
    h.disco.set(FILA, '[roto-secreto');
    await abrirApp();
    const pedir = vi.fn<(metodo: string, ruta: string) => Promise<unknown>>(() =>
      Promise.resolve({}),
    );
    const { result } = renderHook(() =>
      m.useFilaSinSenal({ pedir, subirFoto: sinFoto } as never, 'A', () => undefined),
    );
    await act(async () => undefined);
    await act(() => result.current.sincronizar());
    const avisos = pedir.mock.calls.filter((c) => c[1] === '/datos/app/error');
    expect(avisos).toHaveLength(1);
    expect(JSON.stringify(avisos)).not.toContain('secreto');
  });
});

describe('C-RECHAZO-CIERRE: con solo el saldo rechazado, el aviso dice cuánto sí cobrar', () => {
  const enMano = { monto: 214, moneda: 'USD', local: null, sinTasa: false };
  const rechazo = (datos: Record<string, unknown>) =>
    Object.assign(new Error('Rechazado'), { estado: 409, datos });
  it.each(['directo', 'cola'])(
    'el monto queda con el aviso, también al reabrir (%s)',
    async (modo) => {
      await m.fijarCuenta('A');
      const p = paso('op-1', 'terminar');
      const pedir = vi.fn(() =>
        Promise.reject(rechazo({ codigo: 'SALDO_VIAJE_RECHAZADO', cobrarEnMano: 214, enMano })),
      );
      if (modo === 'cola') {
        await m.guardarPaso(p);
        await m.sincronizarFila({ pedir, subirFoto: sinFoto } as never);
      } else await m.pasoConRespaldo(p, pedir);
      expect(await m.leerDevueltos()).toMatchObject([{ operacionId: 'op-1', enMano }]);
      await abrirApp();
      await m.fijarCuenta('A');
      expect(await m.leerDevueltos()).toMatchObject([{ operacionId: 'op-1', enMano }]);
    },
  );
  it.each([
    { codigo: 'COBRO_VIAJE_RECHAZADO', enMano },
    { codigo: 'SALDO_VIAJE_RECHAZADO' },
    { codigo: 'SALDO_VIAJE_RECHAZADO', enMano: { ...enMano, monto: -1 } },
    { codigo: 'SALDO_VIAJE_RECHAZADO', enMano: { monto: 'x' } },
  ])('sin un monto bueno no se inventa: %j', async (datos) => {
    await m.pasoConRespaldo(paso('op-1', 'terminar'), () => Promise.reject(rechazo(datos)));
    expect((await m.leerDevueltos())[0]).not.toHaveProperty('enMano');
  });
});
