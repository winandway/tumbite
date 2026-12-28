import { describe, expect, it } from 'vitest';
import { cargaViva } from './cargaViva';

/**
 * C-OFERTA-PRIMERO (18 dic 2026, emergencia de Valencia) — todos los países · Driver. Cada petición
 * tarda 400 ms (la red de Venezuela). La oferta de viaje tiene que verse en una sola ida y vuelta, no
 * después del estado, la comida y el viaje actual en fila.
 */
const RED_MS = 400;
const tarde = <T>(v: T, ms = RED_MS) => new Promise<T>((listo) => setTimeout(() => listo(v), ms));

function escenario(op: {
  libreAntes: boolean;
  estado?: { conectado: boolean; activo: unknown };
  viaje?: { operacion: unknown };
}) {
  const t0 = Date.now();
  const pedidas: string[] = [];
  const vistas: { cuando: number; ofertas: string[] }[] = [];
  const carga = cargaViva({
    libreAntes: op.libreAntes,
    estado: () => (pedidas.push('estado'), tarde(op.estado ?? { conectado: true, activo: null })),
    comida: () => (pedidas.push('comida'), tarde([] as string[])),
    viaje: () => (pedidas.push('viaje'), tarde(op.viaje ?? { operacion: null })),
    ofertasViaje: () => (pedidas.push('ofertas'), tarde(['viaje-1'])),
    alEstado: () => undefined,
    alComida: () => undefined,
    alViaje: () => undefined,
    alOfertasViaje: (o) => vistas.push({ cuando: Date.now() - t0, ofertas: o }),
  });
  return { carga, pedidas, vistas };
}

describe('C-OFERTA-PRIMERO · la oferta de viaje llega en una sola ida y vuelta', () => {
  it('conductor libre: la oferta se ve antes de que termine la fila de estado, comida y viaje', async () => {
    const x = escenario({ libreAntes: true });
    const r = await x.carga;
    expect(r.libre).toBe(true);
    expect(r.ofertasLeidas).toBe(true);
    const primera = x.vistas.find((v) => v.ofertas.length);
    expect(primera, JSON.stringify(x.vistas)).toBeDefined();
    // Una sola ida y vuelta (con margen), no las cuatro de antes (1,6 s).
    expect(primera!.cuando).toBeLessThan(RED_MS * 2);
    expect(x.vistas.at(-1)?.ofertas).toEqual(['viaje-1']);
    // Ni una petición de más: las ofertas se piden una vez.
    expect(x.pedidas.filter((p) => p === 'ofertas')).toHaveLength(1);
  });

  it('con un viaje en curso, lo temprano no se queda: las ofertas terminan vacías', async () => {
    const x = escenario({ libreAntes: true, viaje: { operacion: { id: 'v' } } });
    const r = await x.carga;
    expect(r.libre).toBe(false);
    expect(x.vistas.at(-1)?.ofertas).toEqual([]);
  });

  it('desconectado antes: no pide ofertas por adelantado (ni una petición de más)', async () => {
    const x = escenario({ libreAntes: false, estado: { conectado: false, activo: null } });
    await x.carga;
    expect(x.pedidas).not.toContain('ofertas');
    expect(x.vistas.at(-1)?.ofertas).toEqual([]);
  });

  it('se conectó recién (no estaba libre antes): pide las ofertas al final, como siempre', async () => {
    const x = escenario({ libreAntes: false });
    await x.carga;
    expect(x.pedidas.at(-1)).toBe('ofertas');
    expect(x.vistas.at(-1)?.ofertas).toEqual(['viaje-1']);
  });

  it('si las ofertas no se pudieron leer, lo dice: no es lo mismo que «no hay»', async () => {
    const r = await cargaViva({
      libreAntes: true,
      estado: () => Promise.resolve({ conectado: true, activo: null }),
      comida: () => Promise.resolve([]),
      viaje: () => Promise.resolve({ operacion: null }),
      ofertasViaje: () => Promise.reject(new Error('sin red')),
      alEstado: () => undefined,
      alComida: () => undefined,
      alViaje: () => undefined,
      alOfertasViaje: () => undefined,
    });
    expect(r.ofertasLeidas).toBe(false);
  });

  // C-OFERTA-SOBRE-BLOQUEO: abierta por una oferta, `libreAntes` empieza en true.
  it('con el estado sin contestar, la oferta ya se ve', async () => {
    const vistas: string[][] = [];
    void cargaViva({
      libreAntes: true,
      estado: () => new Promise<{ conectado: boolean; activo: null }>(() => undefined),
      comida: () => Promise.resolve([]),
      viaje: () => Promise.resolve({ operacion: null }),
      ofertasViaje: () => Promise.resolve(['viaje-1']),
      alEstado: () => undefined,
      alComida: () => undefined,
      alViaje: () => undefined,
      alOfertasViaje: (o) => vistas.push(o),
    });
    await tarde(null, 20);
    expect(vistas).toEqual([['viaje-1']]);
  });
});
