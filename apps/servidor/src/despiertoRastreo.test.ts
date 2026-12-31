import { describe, expect, it, vi } from 'vitest';
import {
  CLAVE_DESPIERTO,
  DESPIERTO_MEMORIA_MS,
  decirDespierto,
  despiertoDeValor,
  esquemaDespierto,
  grupoDe,
  olvidarDespierto,
  ordenDespierto,
  valorDespierto,
} from './despiertoRastreo';
import { CONFIG_GLOBAL } from './mudanza';
import { mundo } from './pruebas/ayuda';

/**
 * C-MODO-DESPIERTO (30 dic 2026; todos los países · servidor y Driver Android). El experimento que decide
 * si los cortes en bloque son el procesador dormido. Nace apagado y no cuesta nada por posición.
 */
const ADMIN = '/datos/admin/despierto-rastreo';
const PUNTO = { lat: 10.0, lng: -67.0, precision: 8, edadMs: 400, enviadaEn: Date.now() };

async function mesa() {
  const m = mundo();
  const rep = await m.cuenta('repartidor', 'Repartidor Prueba');
  const admin = await m.cuenta('admin', 'Soporte Prueba');
  await m.llamar('GET', '/datos/repartidor/estado', undefined, rep.token);
  await m.DB.prepare('UPDATE repartidores SET conectado = 1 WHERE usuario_id = ?')
    .bind(rep.id)
    .run();
  const punto = async (mas = {}) =>
    (await m.llamar('POST', '/datos/repartidor/ubicacion', { ...PUNTO, ...mas }, rep.token)).datos;
  const lote = async () =>
    (await m.llamar('POST', '/datos/repartidor/ubicaciones', { puntos: [PUNTO] }, rep.token)).datos;
  const poner = (d: unknown, token = admin.token) => m.llamar('PUT', ADMIN, d, token);
  return { m, rep, admin, punto, lote, poner };
}

describe('C-MODO-DESPIERTO · el reparto', () => {
  const ids = Array.from({ length: 4000 }, (_, i) => `conductor-${i}`);

  it('mitad y mitad, y siempre el mismo grupo para la misma persona', () => {
    const despiertos = ids.filter((id) => grupoDe(id) < 50);
    expect(despiertos.length / ids.length).toBeGreaterThan(0.46);
    expect(despiertos.length / ids.length).toBeLessThan(0.54);
    expect(ids.map(grupoDe)).toEqual(ids.map(grupoDe));
  });

  it('subir el porcentaje no cambia de grupo a quien ya iba despierto', () => {
    const con = (porcentaje: number) =>
      new Set(
        ids.filter(
          (id) => ordenDespierto({ modo: 'grupo', porcentaje, marcas: [] }, id).despierto?.si,
        ),
      );
    const pocos = con(10);
    expect(pocos.size).toBeGreaterThan(0);
    const muchos = con(50);
    expect([...pocos].every((id) => muchos.has(id))).toBe(true);
  });

  it('nada guardado, ilegible o con otra forma: apagado, y a Driver no se le dice nada', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    for (const v of [
      null,
      '',
      'no es json',
      '{"modo":"todos"}',
      '{"modo":"grupo","porcentaje":500}',
    ])
      expect(ordenDespierto(despiertoDeValor(v), 'x'), String(v)).toEqual({});
    vi.restoreAllMocks();
    // Todos despiertos no es un experimento: siempre queda con quién comparar.
    expect(esquemaDespierto.safeParse({ modo: 'grupo', porcentaje: 100 }).success).toBe(false);
  });
});

describe('C-MODO-DESPIERTO · va en la respuesta de la posición', () => {
  it('de fábrica no viaja; encendido va en el punto, en el lote y con una lectura vieja; al apagar, se va', async () => {
    const { rep, punto, lote, poner } = await mesa();
    expect(await punto()).not.toHaveProperty('despierto');
    expect(await lote()).not.toHaveProperty('despierto');
    expect((await poner({ modo: 'grupo', marcas: ['HONOR', 'honor', 'TECNO'] })).estado).toBe(200);
    const orden = { si: grupoDe(rep.id) < 50, marcas: ['honor', 'tecno'] };
    expect(await punto()).toMatchObject({ ok: true, conectado: true, despierto: orden });
    expect(await lote()).toMatchObject({ recibidos: 1, despierto: orden });
    expect(await punto({ edadMs: 300_000 })).toMatchObject({
      lecturaVieja: true,
      despierto: orden,
    });
    await poner({ modo: 'apagado' });
    expect(await punto()).not.toHaveProperty('despierto');
  });

  it('PRESUPUESTO: varias posiciones, una sola lectura del ajuste; vence a los dos minutos', async () => {
    const { m, rep, punto } = await mesa();
    olvidarDespierto(m.DB);
    let lecturas = 0;
    const base = m.DB as unknown as { prepare(sql: string): { bind(...a: unknown[]): unknown } };
    const original = base.prepare.bind(base);
    base.prepare = (sql: string) => {
      const s = original(sql);
      const bind = s.bind.bind(s);
      s.bind = (...a: unknown[]) => {
        if (a.includes(CLAVE_DESPIERTO)) lecturas++;
        return bind(...a);
      };
      return s;
    };
    for (let i = 0; i < 5; i++) await punto();
    expect(lecturas).toBe(1);
    await decirDespierto(m.DB, rep.id, Date.now() + DESPIERTO_MEMORIA_MS + 1000);
    expect(lecturas).toBe(2);
    base.prepare = original;
  });

  it('si la base no contesta, la posición sigue y vale lo último sabido', async () => {
    const { m, rep, poner } = await mesa();
    await poner({ modo: 'grupo' });
    const ahora = Date.now();
    const antes = await decirDespierto(m.DB, rep.id, ahora);
    expect(antes).toHaveProperty('despierto');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(m.DB, 'prepare').mockImplementation(() => {
      throw new Error('D1 ocupada');
    });
    const tarde = ahora + DESPIERTO_MEMORIA_MS + 1000;
    expect(await decirDespierto(m.DB, rep.id, tarde)).toEqual(antes);
    vi.restoreAllMocks();
  });
});

describe('C-MODO-DESPIERTO · lo enciende y lo apaga solo el equipo', () => {
  it('queda en la auditoría; un conductor no puede; un valor raro se rechaza', async () => {
    const { m, rep, admin, poner } = await mesa();
    const leer = () => m.llamar('GET', ADMIN, undefined, admin.token);
    expect((await leer()).datos).toEqual({ ajuste: { modo: 'apagado' } });
    expect((await poner({ modo: 'grupo' })).datos).toEqual({
      ajuste: { modo: 'grupo', porcentaje: 50, marcas: [] },
    });
    expect((await poner({ modo: 'grupo' }, rep.token)).estado).toBe(403);
    expect((await poner({ modo: 'todos' })).estado).toBe(400);
    const n = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'despierto_rastreo.cambiar'",
    ).first<{ n: number }>();
    expect(n?.n).toBe(1);
  });

  it('llega a la base de cada estado, y volver a «apagado» nunca escribe el mismo valor de antes', () => {
    expect(CONFIG_GLOBAL.some((r) => r.test(CLAVE_DESPIERTO))).toBe(true);
    const a = valorDespierto({ modo: 'apagado' }, new Date(1_800_000_000_000));
    const b = valorDespierto({ modo: 'apagado' }, new Date(1_800_000_060_000));
    expect(a).not.toBe(b);
    expect(despiertoDeValor(a)).toEqual({ modo: 'apagado' });
  });
});
