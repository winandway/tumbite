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
import { LLAVE_TIEMPOS, TOPE_TIEMPOS, conTiempo } from './tiempoRespuesta';

const anotados = () => JSON.parse(disco.datos.get(LLAVE_TIEMPOS) ?? '[]') as unknown[];
const oferta = { de: 'viaje' as const, id: 'v1', accion: 'aceptar' as const };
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
    expect(anotados()).toEqual([{ ...oferta, tocoEn: T0, tardoMs: 2500, resultado: 'ok' }]);
  });

  it('un «no» o una falta de señal también se anotan, y el error sigue su camino', async () => {
    const no = Object.assign(new Error('tomada'), { estado: 409 });
    await expect(conTiempo(oferta, () => Promise.reject(no))).rejects.toBe(no);
    const red = Object.assign(new Error('sin red'), { estado: 0 });
    const rechazo = { de: 'pedido' as const, id: 'p1', accion: 'rechazar' as const };
    await expect(conTiempo(rechazo, () => Promise.reject(red))).rejects.toBe(red);
    await vi.advanceTimersByTimeAsync(0);
    expect(anotados()).toMatchObject([{ resultado: 409 }, { ...rechazo, resultado: 0 }]);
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

  it('Aceptar y Rechazar, de viaje y de comida, pasan por aquí', () => {
    const inicio = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
    expect(inicio).toContain("conTiempo({ de: 'viaje', id, accion: 'aceptar' }");
    expect(inicio).toContain("conTiempo({ de: 'pedido', id, accion: 'aceptar' }");
    expect(inicio).toContain("conTiempo({ de, id, accion: 'rechazar' }");
    expect(inicio).toContain("alRechazar={() => rechazarOferta('viaje', ofertaViaje.operacionId)}");
    expect(inicio).toContain("alRechazar={() => rechazarOferta('pedido', ofertaComida.id)}");
  });
});
