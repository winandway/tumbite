import { afterEach, describe, expect, it, vi } from 'vitest';
import { candidatosParaOperacion } from './operaciones';
import { desconectarSinUbicacion } from './conectadosReales';
import { conductoresConectadosCerca } from './sinConductoresCerca';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';

/** C-TELEFONO-VIVO: teléfono vivo con el GPS clavado no es lo mismo que teléfono apagado. */
afterEach(() => vi.unstubAllGlobals());
const ZONA = 'US-FL-MIAMI';
const AQUI = { lat: 25.7617, lng: -80.1918 };
const MIN = 60_000;

async function escena(hace: string) {
  vi.stubGlobal('fetch', async () => Response.json({ data: [] }));
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  for (const ruta of ['', `/zonas/${ZONA}`])
    await m.llamar(
      'PUT',
      `/datos/admin/servicios/moto${ruta}`,
      { estado: 'disponible' },
      admin.token,
    );
  const c = await conductorDeMoto(m, AQUI, ZONA);
  await m.DB.prepare(
    "UPDATE repartidores SET conectado = 1, lat = ?, lng = ?, contacto_en = NULL, ubicacion_en = datetime('now', ?) WHERE usuario_id = ?",
  )
    .bind(AQUI.lat, AQUI.lng, hace, c.id)
    .run();
  const vieja = (edadMs: number, extra: object = {}) =>
    m.llamar(
      'POST',
      '/datos/repartidor/ubicacion',
      { ...AQUI, precision: 12, edadMs, ...extra },
      c.token,
    );
  const candidatos = async () =>
    (
      await candidatosParaOperacion(undefined, m.DB, {
        id: 'op-x',
        servicioId: 'moto',
        zonaId: ZONA,
        ...AQUI,
      })
    ).candidatos;
  const ficha = async () =>
    (await m.DB.prepare(
      `SELECT conectado, contacto_en, ROUND((julianday('now') - julianday(ubicacion_en)) * 1440) AS edad
         FROM repartidores WHERE usuario_id = ?`,
    )
      .bind(c.id)
      .first<{ conectado: number; contacto_en: string | null; edad: number }>())!;
  const avisos = async () =>
    (await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM historial_conexion WHERE conductor_id = ? AND evento = 'aviso_senal'",
    )
      .bind(c.id)
      .first<{ n: number }>())!.n;
  return { m, c, vieja, candidatos, ficha, avisos };
}

describe('C-TELEFONO-VIVO', () => {
  it('GPS clavado hace 40 minutos y teléfono hablando: recibe ofertas, y la hora de la posición no se maquilla', async () => {
    const { vieja, candidatos, ficha, m, c } = await escena('-40 minutes');
    expect(await candidatos()).toHaveLength(0);
    expect((await vieja(40 * MIN)).datos).toMatchObject({ lecturaVieja: true, guardado: false });
    expect(await candidatos()).toMatchObject([{ conductorId: c.id, fresca: false }]);
    expect(
      await conductoresConectadosCerca(m.DB, { servicioId: 'moto', zonaId: ZONA, ...AQUI }),
    ).toEqual([c.id]);
    expect((await ficha()).edad).toBe(40);
  });

  it('C-RESCATE-GPS · el contacto del motor nativo (latido con posición vieja) anota que vive y no rejuvenece nada', async () => {
    const { vieja, ficha, m, c } = await escena('-40 minutes');
    const r = await vieja(40 * MIN, { latido: true });
    expect(r.datos).toMatchObject({ ok: true, lecturaVieja: true, guardado: false });
    const f = await ficha();
    expect(f.contacto_en).not.toBeNull();
    expect(f.edad).toBe(40);
    expect(
      await conductoresConectadosCerca(m.DB, { servicioId: 'moto', zonaId: ZONA, ...AQUI }),
    ).toEqual([c.id]);
  });

  it('va siempre después de quien tiene la posición fresca, aunque esté más cerca', async () => {
    const { m, c, vieja, candidatos } = await escena('-40 minutes');
    const otro = await conductorDeMoto(m, { lat: AQUI.lat + 0.01, lng: AQUI.lng }, ZONA);
    await vieja(40 * MIN);
    expect((await candidatos()).map((x) => x.conductorId)).toEqual([otro.id, c.id]);
  });

  it('si el teléfono deja de hablar cinco minutos, vuelve a contar como apagado', async () => {
    const { m, vieja, candidatos } = await escena('-40 minutes');
    await vieja(40 * MIN);
    await m.DB.prepare("UPDATE repartidores SET contacto_en = datetime('now', '-6 minutes')").run();
    expect(await candidatos()).toHaveLength(0);
  });

  it('una posición de más de seis horas ya no sirve para ofrecer', async () => {
    const { vieja, candidatos } = await escena('-361 minutes');
    await vieja(361 * MIN);
    expect(await candidatos()).toHaveLength(0);
  });

  it('ni aviso de «dejó de enviar» ni desconexión a las dos horas mientras el teléfono habla', async () => {
    const { m, vieja, ficha, avisos } = await escena('-119 minutes');
    await vieja(119 * MIN);
    await desconectarSinUbicacion({ DB: m.DB } as never, m.DB);
    expect(await avisos()).toBe(0);
    await m.DB.prepare(
      "UPDATE repartidores SET ubicacion_en = datetime('now', '-125 minutes')",
    ).run();
    await desconectarSinUbicacion({ DB: m.DB } as never, m.DB);
    expect((await ficha()).conectado).toBe(1);
  });

  it('sin contacto todo sigue igual: aviso y desconexión', async () => {
    const { m, ficha, avisos } = await escena('-15 minutes');
    await desconectarSinUbicacion({ DB: m.DB } as never, m.DB);
    expect(await avisos()).toBe(1);
    await m.DB.prepare(
      "UPDATE repartidores SET ubicacion_en = datetime('now', '-125 minutes')",
    ).run();
    await desconectarSinUbicacion({ DB: m.DB } as never, m.DB);
    expect((await ficha()).conectado).toBe(0);
  });

  it('desconectado o con ubicación simulada: no cuenta', async () => {
    const { m, vieja, ficha } = await escena('-40 minutes');
    await vieja(40 * MIN, { simulada: true });
    expect((await ficha()).contacto_en).toBeNull();
    await m.DB.prepare('UPDATE repartidores SET conectado = 0').run();
    await vieja(40 * MIN);
    expect((await ficha()).contacto_en).toBeNull();
  });

  it('escribe como mucho una vez cada 90 segundos', async () => {
    const { m, vieja, ficha } = await escena('-40 minutes');
    await m.DB.prepare(
      "UPDATE repartidores SET contacto_en = datetime('now', '-80 seconds')",
    ).run();
    const antes = (await ficha()).contacto_en;
    await vieja(40 * MIN);
    expect((await ficha()).contacto_en).toBe(antes);
  });
});
