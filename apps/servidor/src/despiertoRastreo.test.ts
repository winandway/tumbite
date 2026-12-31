import { describe, expect, it, vi } from 'vitest';
import {
  CLAVE_DESPIERTO,
  DESPIERTO_MEMORIA_MS,
  decirDespierto,
  despiertoDeValor,
  esquemaDespierto,
  grupoDe,
  ordenDespierto,
  recordarDespierto,
  valorDespierto,
} from './despiertoRastreo';
import { ZONA_POR_DEFECTO_TABLA } from './cuentaPais';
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

  it('PRESUPUESTO: ni una sentencia más, tampoco recién arrancado; el ajuste se lee cada dos minutos', async () => {
    const { m, punto } = await mesa();
    let sentencias = 0;
    let lecturas = 0;
    const base = m.DB as unknown as { prepare(sql: string): { bind(...a: unknown[]): unknown } };
    const original = base.prepare.bind(base);
    base.prepare = (sql: string) => {
      sentencias++;
      const s = original(sql);
      const bind = s.bind.bind(s);
      s.bind = (...a: unknown[]) => {
        if (a.includes(CLAVE_DESPIERTO)) lecturas++;
        return bind(...a);
      };
      return s;
    };
    // La misma posición, siempre un rato después (así las dos hacen el mismo trabajo con la ficha).
    let ahora = Date.now();
    const medir = async (yaSabido: boolean) => {
      ahora += DESPIERTO_MEMORIA_MS + 1000;
      vi.setSystemTime(ahora);
      if (yaSabido) recordarDespierto(m.DB, null);
      sentencias = 0;
      await punto();
      return sentencias;
    };
    for (let i = 0; i < 4; i++) await punto();
    expect(lecturas).toBe(1);
    vi.useFakeTimers({ toFake: ['Date'], now: ahora });
    try {
      const sinLeer = await medir(true);
      expect(lecturas).toBe(1);
      expect(await medir(false)).toBe(sinLeer);
      expect(lecturas).toBe(2);
    } finally {
      vi.useRealTimers();
      base.prepare = original;
    }
  });

  it('encendido desde otro servidor, le llega también a quien todavía no tiene zona', async () => {
    const { m, rep, punto } = await mesa();
    await m.DB.prepare(
      'UPDATE repartidores SET zona_id = ?, ciudad_elegida_en = NULL, lat = NULL, lng = NULL WHERE usuario_id = ?',
    )
      .bind(ZONA_POR_DEFECTO_TABLA, rep.id)
      .run();
    await m.DB.prepare('UPDATE usuarios SET zona_id = NULL WHERE id = ?').bind(rep.id).run();
    await m.DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
      .bind(CLAVE_DESPIERTO, valorDespierto({ modo: 'grupo', porcentaje: 50, marcas: [] }))
      .run();
    expect(decirDespierto(m.DB, rep.id)).toEqual({});
    // Lejos de cualquier ciudad: la posición tampoco le pone zona.
    expect(await punto({ lat: 0, lng: -150 })).toMatchObject({
      despierto: { si: grupoDe(rep.id) < 50, marcas: [] },
    });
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
