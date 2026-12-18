import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { contadorDeLlamadas } from './pruebas/llamadas';
import { ORIGEN_CCS, abrirCaracas, conductorListoEn } from './pruebas/motoVe';

/**
 * C-DESPACHO-LIVIANO (18 dic 2026, Gerencia) — todos los países · servidor. Las Driver de antes de la
 * pregunta corta preguntan por sus ofertas cada cinco segundos, y cada pregunta preparaba la vista de
 * conductores elegibles («¿hay un viaje que mover?»): unos 2,2 ms de la base en D1, el 10 % de su tiempo
 * en la vista previa, aunque no hubiera ningún viaje. Ahora primero se mira, sin la vista, si puede
 * haber uno; la vista solo se prepara cuando sí.
 */
afterEach(() => vi.unstubAllGlobals());

describe('C-DESPACHO-LIVIANO · preguntar por las ofertas no prepara la vista si no hay viaje', () => {
  it('sin ningún viaje buscando, el sondeo de ofertas no toca la vista de elegibles', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    let contador!: ReturnType<typeof contadorDeLlamadas>;
    const m = mundo(
      {},
      { host: 'staging.tumbite.com', envolver: (db) => (contador = contadorDeLlamadas(db)).db },
    );
    await m.llamar('GET', '/datos/version');
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    await m.hacerDueno(admin.id);
    const cliente = await m.cuenta('cliente', 'Pasajero Caracas');
    const e = { m, admin, cliente } as never;
    await abrirCaracas(e);
    const { rep } = await conductorListoEn(e, {
      zonaId: CCS.id,
      origen: ORIGEN_CCS,
      saldo: 2000,
      nombre: 'Conductor Sondeo',
    });
    // Una vuelta antes (lo que se escribe una sola vez no cuenta).
    await m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, rep.token);
    const x = await contador.medir(() =>
      m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, rep.token),
    );
    expect(x.r.estado).toBe(200);
    expect(x.r.datos.ofertas).toEqual([]);
    const textos = x.llamadas.flatMap((l) => l.sentencias.map((s) => s.sql));
    expect(textos.length).toBeGreaterThan(0);
    expect(textos.filter((t) => /conductores_elegibles/.test(t))).toEqual([]);
  }, 120_000);
});
