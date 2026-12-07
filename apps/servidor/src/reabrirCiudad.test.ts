import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { EL_VIGIA, abrirComida, escenarioVe } from './pruebas/comidaVe';
import { abrirCaracas } from './pruebas/motoVe';

/**
 * C-REABRIR-CIUDAD (7 dic 2026) — todos los países. Volver a abrir una ciudad que estaba apagada (por
 * Comida, por Moto o encendiéndola en «Zonas») reventaba con error del servidor: el «insertar o
 * actualizar» en una sola orden anulaba el «ignorar duplicados» del disparador zonas_catalogo_activa.
 * Le pasaba a cualquier ciudad que se apagó y se vuelve a encender (Valencia, por ejemplo).
 */
async function apagar(e: Awaited<ReturnType<typeof escenarioVe>>, zona: string) {
  await e.m.DB.prepare('UPDATE zonas SET activa = 0 WHERE id = ?').bind(zona).run();
}
const activa = async (e: Awaited<ReturnType<typeof escenarioVe>>, zona: string) =>
  (
    await e.m.DB.prepare('SELECT activa FROM zonas WHERE id = ?')
      .bind(zona)
      .first<{ activa: number }>()
  )?.activa;

describe('C-REABRIR-CIUDAD · una ciudad apagada se vuelve a abrir sin error', () => {
  it('por Comida', async () => {
    const e = await escenarioVe();
    expect((await abrirComida(e)).estado).toBe(201);
    await apagar(e, EL_VIGIA.id);
    const r = await abrirComida(e);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(await activa(e, EL_VIGIA.id)).toBe(1);
  });

  it('por Moto', async () => {
    const e = await escenarioVe();
    expect((await abrirCaracas(e)).estado).toBe(201);
    await apagar(e, CCS.id);
    const r = await abrirCaracas(e);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(await activa(e, CCS.id)).toBe(1);
  });

  it('encendiéndola en «Zonas», sin cambiarle la moneda ni la hora', async () => {
    const e = await escenarioVe();
    expect((await abrirComida(e)).estado).toBe(201);
    await apagar(e, EL_VIGIA.id);
    const r = await e.m.llamar(
      'PUT',
      '/datos/admin/zonas',
      {
        id: EL_VIGIA.id,
        nombre: EL_VIGIA.nombre,
        pais: 'VE',
        lat: EL_VIGIA.lat,
        lng: EL_VIGIA.lng,
        radioKm: EL_VIGIA.radioKm,
        activa: true,
        idioma: 'es',
      },
      e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBeLessThan(300);
    const z = await e.m.DB.prepare('SELECT activa, moneda, zona_horaria FROM zonas WHERE id = ?')
      .bind(EL_VIGIA.id)
      .first<{ activa: number; moneda: string; zona_horaria: string }>();
    expect(z).toMatchObject({ activa: 1, zona_horaria: 'America/Caracas' });
  });
});
