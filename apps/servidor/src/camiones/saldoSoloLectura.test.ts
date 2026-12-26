import { describe, expect, it, vi } from 'vitest';
import { CARGA, MANANA, escena } from '../pruebas/camiones';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, orden de Gerencia) — Venezuela. Camiones NO mueve dinero por
 * mirar: comprobar si al conductor le alcanza para la comisión (al armar el acuerdo y cuando el cliente
 * lo acepta) es una LECTURA. La pieza de crédito que pasa ganancias al saldo solo corre al cobrar la
 * comisión, cuando marca «Entregado».
 */
const espia = vi.hoisted(() => ({ preparar: vi.fn() }));
vi.mock('../creditoConductor', async (original) => {
  const real = await original<typeof import('../creditoConductor')>();
  return {
    ...real,
    prepararComision: (...a: Parameters<typeof real.prepararComision>) => {
      espia.preparar();
      return real.prepararComision(...a);
    },
  };
});

describe('Camiones: comprobar el saldo no mueve dinero', () => {
  it('armar un acuerdo y aceptarlo no pasa ganancias al saldo ni crea ningún movimiento', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1500);
    const ana = await s.camionero('Ana Camionera', 5_000);
    const cuenta = async (tabla: 'libro' | 'movimientos') =>
      Number(
        (await s.m.DB.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).first<{ n: number }>())?.n ?? 0,
      );
    const antes = [await cuenta('libro'), await cuenta('movimientos')];
    espia.preparar.mockClear();

    const carga = await s.publicar();
    const ruta = `/datos/conductor/camiones/cargas/${carga}`;
    await ana.yo('PUT', `${ruta}/respuesta`, { precio: 4_000 });
    const p = await ana.yo('POST', `${ruta}/acuerdo`, {
      queLleva: CARGA.queLleva,
      recoger: CARGA.recoger,
      entregar: CARGA.entregar,
      dia: MANANA,
      precio: 4_000,
    });
    expect(p.estado).toBe(201);
    const r = await s.yo('POST', `/datos/camiones/acuerdos/${p.datos.acuerdo.id}/aceptar`);
    expect(r.estado).toBe(200);

    expect(espia.preparar).not.toHaveBeenCalled();
    expect([await cuenta('libro'), await cuenta('movimientos')]).toEqual(antes);
    expect(await s.saldo(ana.id)).toBe(5_000);
  });
});
