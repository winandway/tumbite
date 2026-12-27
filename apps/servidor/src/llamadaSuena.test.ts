import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
import { autorizarTodoEnPruebasAutomaticas, cambiarAutorizado } from './destinosDePruebas';
import {
  avisarLlamadaPerdida,
  notificar,
  ultimoErrorAviso,
  usarTransporteAvisos,
} from './notificaciones';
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
type Falla = 'red' | 503 | 'boleto' | 'app borrada';
function expo(falla: Falla | null = null) {
  const salen: Push[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (!String(url).includes('exp.host')) return new Response('{}');
    const l = JSON.parse(String(init?.body)) as Push[];
    if (falla === 'red') throw new Error('sin red');
    if (falla === 503) return new Response('', { status: 503 });
    salen.push(...l);
    if (falla) {
      const error = falla === 'boleto' ? 'MessageTooBig' : 'DeviceNotRegistered';
      const boleto = { status: 'error', message: error, details: { error } };
      return new Response(JSON.stringify({ data: l.map(() => boleto) }));
    }
    return new Response(JSON.stringify({ data: l.map(() => ({ status: 'ok', id: 't' })) }));
  });
  return salen;
}
afterEach(() => {
  vi.unstubAllGlobals();
  usarTransporteAvisos(null);
});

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

  /** Todo lo que se escribe en la base mientras corre `f`. */
  const escrituras = async (m: ReturnType<typeof mundo>, f: () => Promise<unknown>) => {
    const sql = vi.spyOn(m.DB, 'prepare');
    await f();
    const escribe = sql.mock.calls.map((c) => c[0]).filter((q) => !/^\s*SELECT/i.test(q));
    sql.mockRestore();
    return escribe;
  };
  const PERDIDA = { id: 'L1', quien: 'Ana', datos: { tipo: 'viaje', viajeId: 'v1' } };

  it.each(['red', 503, 'boleto'] as const)(
    'si Expo falla (%s): colgar no se cae y no cuenta como fallo ni cambia la salud',
    async (falla) => {
      const registro = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      expo(falla);
      usarTransporteAvisos(
        (e, i) => fetch(e, i),
        async () => undefined,
      );
      const m = mundo();
      const c = await m.cuenta('cliente');
      await telefono(m, c.id, 'nueva', NUEVA);
      const env = { DB: m.DB } as unknown as Env;
      const destino = { id: c.id, app: 'cliente' as const };
      expect(await escrituras(m, () => avisarLlamadaPerdida(env, m.DB, destino, PERDIDA))).toEqual(
        [],
      );
      expect(ultimoErrorAviso).toBeNull();
      expect(registro).toHaveBeenCalled();
      // Un aviso de verdad que falla se sigue contando, como siempre.
      const normal = () => notificar(env, m.DB, destino, () => ({ titulo: 'x', cuerpo: 'y' }));
      expect((await escrituras(m, normal)).some((q) => q.includes('INTO config'))).toBe(true);
      expect(ultimoErrorAviso).not.toBeNull();
      registro.mockRestore();
    },
  );

  it('un teléfono que ya no existe se apaga, como con cualquier aviso', async () => {
    expo('app borrada');
    const m = mundo();
    const c = await m.cuenta('cliente');
    await telefono(m, c.id, 'nueva', NUEVA);
    const env = { DB: m.DB } as unknown as Env;
    await avisarLlamadaPerdida(env, m.DB, { id: c.id, app: 'cliente' }, PERDIDA);
    const f = await m.DB.prepare('SELECT activo FROM dispositivos').first<{ activo: number }>();
    expect(f?.activo).toBe(0);
  });

  it('sitio de pruebas: al teléfono no autorizado no sale nada y no escribe; al autorizado, sí', async () => {
    autorizarTodoEnPruebasAutomaticas(false);
    const salen = expo();
    const m = mundo();
    const c = await m.cuenta('cliente');
    await telefono(m, c.id, 'nueva', NUEVA);
    const env = { DB: m.DB, SITIO_DE_PRUEBAS: 'si' } as unknown as Env;
    const manda = () => avisarLlamadaPerdida(env, m.DB, { id: c.id, app: 'cliente' }, PERDIDA);
    // Lista vacía, y después con otro teléfono: ninguno es este.
    expect(await escrituras(m, manda)).toEqual([]);
    const autorizar = (destino: string) =>
      cambiarAutorizado(env, { accion: 'autorizar', tipo: 'expo', destino });
    await autorizar('ExponentPushToken[otro]');
    expect(await escrituras(m, manda)).toEqual([]);
    expect(salen).toHaveLength(0);
    await autorizar('ExponentPushToken[nueva]');
    expect(await escrituras(m, manda)).toEqual([]);
    expect(salen.map((p) => p.to)).toEqual(['ExponentPushToken[nueva]']);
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
