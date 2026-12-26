import { describe, expect, it, vi } from 'vitest';
import { CARGA, MANANA, escena } from '../pruebas/camiones';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, orden de Gerencia) — Venezuela. Camiones NO mueve dinero por
 * mirar: comprobar al armar el acuerdo si al conductor le alcanza para la comisión es una LECTURA. El
 * dinero se mueve una vez, cuando el cliente acepta y la comisión se aparta (C-CAMIONES-RESERVA-COMISION,
 * orden de Richard del mismo día).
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
  it('armar un acuerdo no pasa ganancias al saldo ni crea ningún movimiento; solo aceptarlo aparta', async () => {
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
    expect(espia.preparar).not.toHaveBeenCalled();
    expect([await cuenta('libro'), await cuenta('movimientos')]).toEqual(antes);
    expect(await s.saldo(ana.id)).toBe(5_000);

    const r = await s.yo('POST', `/datos/camiones/acuerdos/${p.datos.acuerdo.id}/aceptar`);
    expect(r.estado).toBe(200);
    // Las dos patas de lo apartado, y nada más.
    expect(espia.preparar).toHaveBeenCalledTimes(1);
    expect([await cuenta('libro'), await cuenta('movimientos')]).toEqual([antes[0]! + 2, antes[1]]);
    expect(await s.saldo(ana.id)).toBe(4_400);
  });
});
