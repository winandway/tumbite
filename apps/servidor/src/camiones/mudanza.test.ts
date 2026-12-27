import { describe, expect, it } from 'vitest';
import { CARGA, MANANA, escena } from '../pruebas/camiones';

/**
 * C-CAMIONES-MUDANZA (26 dic 2026, orden de Richard por Gerencia) — Venezuela. Quién carga y descarga y en
 * qué piso: dos toques opcionales que el camionero ve antes de poner su precio. Y los metros cúbicos.
 */
async function conCarga(extra: Record<string, unknown> = {}) {
  const s = await escena();
  await s.encender();
  const ana = await s.camionero('Ana Camionera');
  const carga = await s.publicar(extra);
  const deElla = async () =>
    (await ana.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas[0];
  const mia = async () => (await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos.carga;
  return { s, ana, carga, deElla, mia };
}
const TODO = { quienCarga: 'conductor', pisoRecoger: 0, pisoEntregar: 4 };

describe('C-CAMIONES-MUDANZA', () => {
  it('el camionero lo ve en la carga, en el chat y en el flete contratado', async () => {
    const { ana, carga, deElla, mia } = await conCarga(TODO);
    expect(await deElla()).toMatchObject(TODO);
    expect(await mia()).toMatchObject(TODO);
    await ana.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, { precio: 4_000 });
    const chat = await ana.yo('GET', `/datos/conductor/camiones/cargas/${carga}/chat`);
    expect(chat.datos.carga).toMatchObject(TODO);
    const p = await ana.yo('POST', `/datos/conductor/camiones/cargas/${carga}/acuerdo`, {
      queLleva: CARGA.queLleva,
      recoger: CARGA.recoger,
      entregar: CARGA.entregar,
      dia: MANANA,
      precio: 4_000,
    });
    expect(p.datos.acuerdo).toMatchObject(TODO);
  });

  it('sin contestar se publica igual, y no se inventa nada', async () => {
    const { deElla } = await conCarga();
    expect(await deElla()).toMatchObject({
      quienCarga: null,
      pisoRecoger: null,
      pisoEntregar: null,
    });
  });

  it('un piso o un «quién» que no existe no entra', async () => {
    const { s } = await conCarga();
    for (const malo of [{ pisoRecoger: 5 }, { pisoEntregar: -1 }, { quienCarga: 'otro' }])
      expect((await s.yo('POST', '/datos/camiones/cargas', { ...CARGA, ...malo })).estado).toBe(
        400,
      );
  });

  it('cambiar el piso cuenta como cambiar la carga: quien puso precio se entera', async () => {
    const { s, ana, carga, deElla } = await conCarga(TODO);
    await ana.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, { precio: 4_000 });
    const g = (await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos.carga;
    const cuerpo = {
      zonaId: g.zonaId,
      queLleva: g.queLleva,
      recoger: g.recoger,
      entregar: g.entregar,
      dia: g.dia,
      ...TODO,
    };
    const avisos = async () =>
      (
        await s.m.DB.prepare(
          "SELECT COUNT(*) AS n FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'camiones_cambio'",
        )
          .bind(ana.id)
          .first<{ n: number }>()
      )?.n;
    const antes = await avisos();
    await s.yo('PUT', `/datos/camiones/cargas/${carga}`, { ...cuerpo, pisoEntregar: 1 });
    expect((await deElla()).pisoEntregar).toBe(1);
    expect(await avisos()).toBe(Number(antes) + 1);
  });

  it('los metros cúbicos que puso el conductor salen en su ficha', async () => {
    const { s, ana } = await conCarga();
    const poner = (volumenM3: number) =>
      ana.yo('PUT', '/datos/conductor/camiones/ficha', { vehiculoId: ana.camion, volumenM3 });
    expect((await poner(27)).estado).toBe(200);
    const ver = async () => (await s.yo('GET', `/datos/camiones/${ana.camion}`)).datos.camion;
    expect((await ver()).volumen).toMatch(/^(27 m³|953 cu ft)$/);
    expect((await poner(201)).estado).toBe(400);
    await poner(0);
    expect((await ver()).volumen).toBe('');
  });
});
