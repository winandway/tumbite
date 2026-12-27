import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
import { avisarLlamadaPerdida, notificar } from './notificaciones';
import { contratar, escena } from './pruebas/camiones';
import { mundo } from './pruebas/ayuda';

/**
 * C-LLAMADA-SUENA (27 dic 2026) — todos los países. La llamada sale por su canal al teléfono que lo trae,
 * y si quien llama cuelga antes de que le contesten, un segundo aviso callado reemplaza al que suena. Las
 * apps viejas siguen como antes y el segundo aviso no escribe nada en la base.
 */
type Push = {
  to: string;
  title: string;
  body: string;
  data: Record<string, string>;
  channelId: string;
  sound?: string;
  tag?: string;
  collapseId?: string;
};
function expo(falla = false) {
  const salen: Push[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (!String(url).includes('exp.host')) return new Response('{}');
    if (falla) throw new Error('sin red');
    const l = JSON.parse(String(init?.body)) as Push[];
    salen.push(...l);
    return new Response(JSON.stringify({ data: l.map(() => ({ status: 'ok', id: 't' })) }));
  });
  return salen;
}
afterEach(() => vi.unstubAllGlobals());

const NUEVA = 'canal-llamada,canal-llamada-perdida';
async function telefono(
  m: ReturnType<typeof mundo>,
  usuario: string,
  nombre: string,
  capacidades: string | null,
  app = 'cliente',
) {
  await m.DB.prepare(
    "INSERT INTO dispositivos (token, usuario_id, plataforma, app, capacidades, idioma) VALUES (?, ?, 'android', ?, ?, 'es')",
  )
    .bind(`ExponentPushToken[${nombre}]`, usuario, app, capacidades)
    .run();
}
const enLaCampana = async (m: ReturnType<typeof mundo>) =>
  Number(
    (await m.DB.prepare('SELECT COUNT(*) AS n FROM avisos_enviados').first<{ n: number }>())?.n,
  );

describe('C-LLAMADA-SUENA · el servidor', () => {
  it('la app nueva recibe el timbre con su etiqueta; la vieja, lo mismo de siempre', async () => {
    const salen = expo();
    const m = mundo();
    const c = await m.cuenta('cliente');
    await telefono(m, c.id, 'nueva', NUEVA);
    await telefono(m, c.id, 'vieja', 'canal-llego');
    await notificar({ DB: m.DB } as unknown as Env, m.DB, { id: c.id, app: 'cliente' }, () => ({
      titulo: 'x',
      cuerpo: 'y',
      canal: 'llamada',
      etiqueta: 'llamada-L1',
    }));
    const de = (n: string) => salen.find((p) => p.to.includes(n))!;
    expect(de('nueva')).toMatchObject({
      channelId: 'llamada',
      sound: 'llamada.wav',
      tag: 'llamada-L1',
      collapseId: 'llamada-L1',
    });
    expect(de('vieja')).toMatchObject({ channelId: 'pedidos', sound: 'default' });
    expect(de('vieja').tag).toBeUndefined();
  });

  it('la perdida: callada, solo a la app nueva, sin fila en la campana', async () => {
    const salen = expo();
    const m = mundo();
    const c = await m.cuenta('cliente');
    await telefono(m, c.id, 'nueva', NUEVA);
    await telefono(m, c.id, 'vieja', 'canal-llego');
    const env = { DB: m.DB } as unknown as Env;
    const ll = { id: 'L1', quien: 'Ana', datos: { tipo: 'viaje', viajeId: 'v1' } };
    await avisarLlamadaPerdida(env, m.DB, { id: c.id, app: 'cliente' }, ll);
    expect(salen).toHaveLength(1);
    expect(salen[0]).toMatchObject({
      to: 'ExponentPushToken[nueva]',
      title: 'Llamada perdida',
      body: 'Ana te llamó.',
      channelId: 'llamada_perdida',
      tag: 'llamada-L1',
      collapseId: 'llamada-L1',
    });
    expect(salen[0]!.sound).toBeUndefined();
    // Sin la llamada: tocarlo abre el viaje, no intenta contestar.
    expect(salen[0]!.data.llamadaApp).toBeUndefined();
    expect(await enLaCampana(m)).toBe(0);
  });

  it('si Expo no contesta, colgar no se cae', async () => {
    expo(true);
    const m = mundo();
    const c = await m.cuenta('cliente');
    await telefono(m, c.id, 'nueva', NUEVA);
    await expect(
      avisarLlamadaPerdida(
        { DB: m.DB } as unknown as Env,
        m.DB,
        { id: c.id, app: 'cliente' },
        { id: 'L1', quien: 'Ana', datos: {} },
      ),
    ).resolves.toBeUndefined();
  });

  it('en un flete: cuelga quien llamaba y el teléfono del otro se calla; una sola vez', async () => {
    const s = await escena({ llamadas: true });
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const { acuerdo } = await contratar(s, ana);
    const salen = expo();
    await telefono(s.m, ana.id, 'ana', NUEVA, 'repartidor');
    const ruta = `/datos/camiones/acuerdos/${acuerdo}/llamada-app`;
    const llamar = async () => (await s.yo('POST', ruta, {})).datos.llamada.id as string;
    const id = await llamar();
    expect(salen.at(-1)).toMatchObject({ channelId: 'llamada', tag: `llamada-${id}` });
    const antes = await enLaCampana(s.m);
    await s.yo('POST', `${ruta}/${id}/terminar`, {});
    expect(salen.at(-1)).toMatchObject({ channelId: 'llamada_perdida', tag: `llamada-${id}` });
    expect(await enLaCampana(s.m)).toBe(antes);
    const van = salen.length;
    await s.yo('POST', `${ruta}/${id}/terminar`, {});
    expect(salen).toHaveLength(van);
    // Rechazada por quien la recibe, o colgada después de hablar: no es una perdida.
    const otra = await llamar();
    await ana.yo('POST', `${ruta}/${otra}/terminar`, {});
    const hablada = await llamar();
    await ana.yo('POST', `${ruta}/${hablada}/contestar`, {});
    await s.yo('POST', `${ruta}/${hablada}/terminar`, {});
    expect(salen.filter((p) => p.channelId === 'llamada_perdida')).toHaveLength(1);
  });
});
