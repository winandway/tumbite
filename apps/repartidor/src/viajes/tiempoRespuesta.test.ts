import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const disco = vi.hoisted(() => ({ datos: new Map<string, string>(), falla: false }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => {
      if (disco.falla) throw new Error('disco lleno');
      return disco.datos.get(k) ?? null;
    },
    setItem: async (k: string, v: string) => void disco.datos.set(k, v),
  },
}));
import { TIEMPO_PEDIDO_MS } from '@tumbite/compartido';
import {
  LLAVE_TIEMPOS,
  TIEMPOS_POR_ENVIO,
  TOPE_TIEMPOS,
  conTiempo,
  enviarTiempos,
} from './tiempoRespuesta';

const anotados = () => JSON.parse(disco.datos.get(LLAVE_TIEMPOS) ?? '[]') as unknown[];
const oferta = {
  de: 'viaje' as const,
  id: 'v1',
  vuelta: '2026-12-28 15:00:30',
  accion: 'aceptar' as const,
};
const T0 = Date.UTC(2026, 11, 28, 15);

describe('C-TIEMPO-RESPUESTA-OFERTA', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: T0 });
    disco.datos.clear();
    disco.falla = false;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('anota la hora del toque, lo que tardó y el resultado, sin cambiar la respuesta', async () => {
    const r = conTiempo(
      oferta,
      () => new Promise((si) => setTimeout(() => si({ ok: true }), 2500)),
    );
    await vi.advanceTimersByTimeAsync(2500);
    expect(await r).toEqual({ ok: true });
    expect(anotados()).toEqual([{ ...oferta, tocoEn: T0, tardoMs: 2500, resultado: 'aceptada' }]);
  });

  it('un «no» o una falta de señal también se anotan, y el error sigue su camino', async () => {
    const no = Object.assign(new Error('tomada'), {
      estado: 409,
      datos: { codigo: 'oferta_de_otro' },
    });
    await expect(conTiempo(oferta, () => Promise.reject(no))).rejects.toBe(no);
    const red = Object.assign(new Error('sin red'), { estado: 0 });
    const rechazo = { de: 'pedido' as const, id: 'p1', vuelta: 'x', accion: 'rechazar' as const };
    await expect(conTiempo(rechazo, () => Promise.reject(red))).rejects.toBe(red);
    await vi.advanceTimersByTimeAsync(0);
    expect(anotados()).toMatchObject([
      { resultado: 'no_otro_conductor' },
      { ...rechazo, resultado: 'error_red' },
    ]);
  });

  it('treinta segundos sin contestar no es un error de red ni un «no» del servidor', async () => {
    const falla = (estado: number, ms: number, codigo?: string) => () =>
      new Promise((_, mal) =>
        setTimeout(() => mal(Object.assign(new Error('x'), { estado, datos: { codigo } })), ms),
      );
    const casos: [number, number, string | undefined, string][] = [
      [0, TIEMPO_PEDIDO_MS, undefined, 'sin_respuesta'],
      [0, 3000, undefined, 'error_red'],
      [409, 29_900, 'oferta_cerrada', 'no_cerrada'],
      [409, 10, 'conductor_ocupado', 'no_ocupado'],
      [409, 10, 'saldo_no_alcanza', 'no_saldo'],
      [403, 10, 'otra_cosa', 'no_otro_motivo'],
      [503, 40_000, 'base_ocupada', 'fallo_servidor'],
    ];
    for (const [estado, ms, codigo] of casos) {
      const espera = conTiempo(oferta, falla(estado, ms, codigo)).catch(() => undefined);
      await vi.advanceTimersByTimeAsync(ms);
      await espera;
    }
    await vi.advanceTimersByTimeAsync(0);
    expect((anotados() as { resultado: string }[]).map((x) => x.resultado)).toEqual(
      casos.map((c) => c[3]),
    );
  });

  it('guarda solo las últimas y dos a la vez no se pisan', async () => {
    await Promise.all(
      Array.from({ length: TOPE_TIEMPOS + 5 }, (_, i) =>
        conTiempo({ ...oferta, id: `v${i}` }, async () => i),
      ),
    );
    await vi.advanceTimersByTimeAsync(0);
    const ids = (anotados() as { id: string }[]).map((x) => x.id);
    expect(ids).toHaveLength(TOPE_TIEMPOS);
    expect(ids[0]).toBe('v5');
    expect(ids.at(-1)).toBe(`v${TOPE_TIEMPOS + 4}`);
  });

  it('si el teléfono no deja guardar, la respuesta sale igual', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    disco.falla = true;
    expect(await conTiempo(oferta, async () => 'bien')).toBe('bien');
  });

  const anotar = (n: number, desde = 0) =>
    Promise.all(
      Array.from({ length: n }, (_, i) =>
        conTiempo({ ...oferta, id: `v${desde + i}` }, async () => i),
      ),
    );

  it('manda lo pendiente una sola vez y sin nada nuevo no pregunta', async () => {
    const mandar = vi.fn<(t: unknown[]) => Promise<unknown>>(async () => ({ ok: true }));
    await enviarTiempos(mandar);
    expect(mandar).not.toHaveBeenCalled();
    await anotar(1);
    await enviarTiempos(mandar);
    await enviarTiempos(mandar);
    expect(mandar).toHaveBeenCalledTimes(1);
    expect(mandar.mock.calls[0]?.[0]).toEqual([
      {
        de: 'viaje',
        id: 'v0',
        vuelta: oferta.vuelta,
        tocoEn: T0,
        tardoMs: 0,
        resultado: 'aceptada',
      },
    ]);
    expect(anotados()).toMatchObject([{ id: 'v0', enviado: true }]);
  });

  it('por lotes con tope, y lo que se anota mientras sale va en el siguiente', async () => {
    await anotar(TIEMPOS_POR_ENVIO + 2);
    const lotes: number[] = [];
    await enviarTiempos(async (t) => {
      if (!lotes.length) void anotar(1, 100);
      lotes.push(t.length);
    });
    expect(lotes).toEqual([TIEMPOS_POR_ENVIO, 3]);
    expect((anotados() as { enviado?: true }[]).every((t) => t.enviado)).toBe(true);
  });

  it('si no llegó, se queda para la próxima; dos a la vez no lo mandan dos veces', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await anotar(1);
    await enviarTiempos(() => Promise.reject(new Error('sin red')));
    expect(anotados()).not.toMatchObject([{ enviado: true }]);
    const mandar = vi.fn(async () => undefined);
    await Promise.all([enviarTiempos(mandar), enviarTiempos(mandar)]);
    expect(mandar).toHaveBeenCalledTimes(1);
  });

  it('el lote cabe en el tope de la ruta del servidor', () => {
    const ruta = readFileSync(
      new URL('../../../servidor/src/rutas/tiemposOferta.ts', import.meta.url),
      'utf8',
    );
    const tope = Number(/TIEMPOS_POR_PETICION = (\d+)/.exec(ruta)?.[1]);
    expect(TIEMPOS_POR_ENVIO).toBeLessThanOrEqual(tope);
  });

  it('Aceptar y Rechazar, de viaje y de comida, pasan por aquí', () => {
    const inicio = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
    // C-ACEPTAR-NO-SE-CUELGA: los tres envíos van con su tope, y el tiempo anotado sabe cuál era.
    for (const de of [
      "{ de: 'viaje', id, vuelta, accion: 'aceptar' }",
      "{ de: 'pedido', id, vuelta, accion: 'aceptar' }",
      "{ de, id, vuelta, accion: 'rechazar' }",
    ]) {
      const [, despues = ''] = inicio.split(de);
      expect(despues.slice(0, 200), de).toMatch(
        /^,\s*\(\) =>\s*envioConTope\(\s*topeMs,\s*idioma,\s*\(\) =>/,
      );
      expect(despues.slice(0, 900), de).toMatch(/\),\s*topeMs,\s*\)/);
    }
    expect(inicio).toMatch(
      /alRechazar=\{\(tope\) =>\s*rechazarOferta\('viaje', ofertaViaje\.operacionId, ofertaViaje\.expiraEn, tope\)/,
    );
    expect(inicio).toMatch(
      /alRechazar=\{\(tope\) =>\s*rechazarOferta\('pedido', ofertaComida\.id, ofertaComida\.ofertaEn \?\? '', tope\)/,
    );
    // Sale al terminar cada respuesta (dos), al abrir y al volver a la app.
    expect(inicio.match(/void mandarTiempos\(\);/g)).toHaveLength(4);
    expect(inicio).toMatch(/if \(e === 'active'\) void mandarTiempos\(\);/);
  });
});
