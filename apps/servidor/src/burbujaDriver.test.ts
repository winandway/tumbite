import { describe, expect, it, vi } from 'vitest';
import {
  BURBUJA_MEMORIA_MS,
  CLAVE_BURBUJA,
  burbujaDeValor,
  decirBurbuja,
  recordarBurbuja,
  valorBurbuja,
} from './burbujaDriver';
import { recordarDespierto } from './despiertoRastreo';
import { CONFIG_GLOBAL } from './mudanza';
import { mundo } from './pruebas/ayuda';

/**
 * C-BURBUJA-DRIVER (31 dic 2026; todos los países · servidor y Driver Android). Experimento por listas,
 * apagado de fábrica: solo oye algo quien está en una de las dos.
 */
const ADMIN = '/datos/admin/burbuja-driver';
const PUNTO = { lat: 10.0, lng: -67.0, precision: 8, edadMs: 400, enviadaEn: Date.now() };

async function mesa() {
  const m = mundo();
  const rep = await m.cuenta('repartidor', 'Repartidor Prueba');
  const admin = await m.cuenta('admin', 'Soporte Prueba');
  await m.llamar('GET', '/datos/repartidor/estado', undefined, rep.token);
  await m.DB.prepare('UPDATE repartidores SET conectado = 1 WHERE usuario_id = ?')
    .bind(rep.id)
    .run();
  const punto = async () =>
    (await m.llamar('POST', '/datos/repartidor/ubicacion', PUNTO, rep.token)).datos;
  const lote = async () =>
    (await m.llamar('POST', '/datos/repartidor/ubicaciones', { puntos: [PUNTO] }, rep.token)).datos;
  const poner = (d: unknown, token = admin.token) => m.llamar('PUT', ADMIN, d, token);
  return { m, rep, admin, punto, lote, poner };
}

describe('C-BURBUJA-DRIVER · servidor', () => {
  it('de fábrica no viaja; cada quien oye lo de su lista; a los demás no se les dice nada', async () => {
    const { rep, punto, lote, poner } = await mesa();
    expect(await punto()).not.toHaveProperty('burbuja');
    expect(await lote()).not.toHaveProperty('burbuja');
    expect((await poner({ modo: 'lista', burbuja: [rep.id], control: ['otro'] })).estado).toBe(200);
    expect(await punto()).toMatchObject({ ok: true, conectado: true, burbuja: { si: true } });
    expect(await lote()).toMatchObject({ recibidos: 1, burbuja: { si: true } });
    await poner({ modo: 'lista', burbuja: ['otro'], control: [rep.id] });
    expect(await punto()).toMatchObject({ burbuja: { si: false } });
    await poner({ modo: 'lista', burbuja: ['otro'], control: ['otra'] });
    expect(await punto()).not.toHaveProperty('burbuja');
    await poner({ modo: 'lista', burbuja: [rep.id], control: ['otro'] });
    await poner({ modo: 'apagado' });
    expect(await punto()).not.toHaveProperty('burbuja');
    expect(await lote()).not.toHaveProperty('burbuja');
  });

  it('un valor guardado que no se entiende es apagado, y no tumba la posición', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    for (const v of [null, '', 'no es json', '{"modo":"todos"}', '{"modo":"lista"}'])
      expect(burbujaDeValor(v), String(v)).toEqual({ modo: 'apagado' });
    const { m, punto } = await mesa();
    await m.DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
      .bind(CLAVE_BURBUJA, '{"modo":"lista","burbuja":7}')
      .run();
    const r = await punto();
    expect(r).toMatchObject({ ok: true });
    expect(r).not.toHaveProperty('burbuja');
    vi.restoreAllMocks();
  });

  it('PRESUPUESTO: encendida en otro servidor llega sola, sin una sentencia ni una escritura más', async () => {
    const { m, rep, punto } = await mesa();
    await m.DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
      .bind(CLAVE_BURBUJA, valorBurbuja({ modo: 'lista', burbuja: [rep.id], control: ['otro'] }))
      .run();
    expect(decirBurbuja(m.DB, rep.id)).toEqual({});
    let sentencias: string[] = [];
    let lecturas = 0;
    const base = m.DB as unknown as { prepare(sql: string): { bind(...a: unknown[]): unknown } };
    const original = base.prepare.bind(base);
    base.prepare = (sql: string) => {
      sentencias.push(sql);
      const s = original(sql);
      const bind = s.bind.bind(s);
      s.bind = (...a: unknown[]) => {
        if (a.includes(CLAVE_BURBUJA)) lecturas++;
        return bind(...a);
      };
      return s;
    };
    const escrituras = () => sentencias.filter((s) => /^\s*(INSERT|UPDATE|DELETE)/i.test(s)).length;
    let ahora = Date.now();
    const medir = async (yaSabido: boolean) => {
      ahora += BURBUJA_MEMORIA_MS + 1000;
      vi.setSystemTime(ahora);
      recordarDespierto(m.DB, null);
      if (yaSabido) recordarBurbuja(m.DB, null);
      sentencias = [];
      const r = await punto();
      return { total: sentencias.length, escrituras: escrituras(), r };
    };
    for (let i = 0; i < 4; i++) expect(await punto()).toMatchObject({ burbuja: { si: true } });
    expect(lecturas).toBe(1);
    vi.useFakeTimers({ toFake: ['Date'], now: ahora });
    try {
      const sinLeer = await medir(true);
      expect(lecturas).toBe(1);
      const leyendo = await medir(false);
      expect(leyendo.r).toMatchObject({ burbuja: { si: true } });
      expect(lecturas).toBe(2);
      expect([leyendo.total, leyendo.escrituras]).toEqual([sinLeer.total, sinLeer.escrituras]);
    } finally {
      vi.useRealTimers();
      base.prepare = original;
    }
  });

  it('solo la cambia el equipo; repetidos, en ambas listas, más de 600 entre las dos o vacías se rechazan', async () => {
    const { m, rep, admin, poner } = await mesa();
    const leer = (token: string) => m.llamar('GET', ADMIN, undefined, token);
    expect((await leer(admin.token)).datos).toEqual({ ajuste: { modo: 'apagado' } });
    expect((await leer(rep.token)).estado).toBe(403);
    const bueno = { modo: 'lista', burbuja: ['a', 'b'], control: ['c'] };
    expect((await poner(bueno, rep.token)).estado).toBe(403);
    const uuid = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
    const muchos = Array.from({ length: 300 }, (_, i) => uuid(i));
    const otros = Array.from({ length: 300 }, (_, i) => uuid(1000 + i));
    for (const malo of [
      { ...bueno, burbuja: ['a', 'a'] },
      { ...bueno, control: ['c', ' c '] },
      { ...bueno, control: ['b'] },
      { modo: 'lista', burbuja: muchos, control: [...otros, 'uno-mas'] },
      { ...bueno, control: [] },
      { modo: 'lista', burbuja: ['a'] },
      { modo: 'todos' },
    ])
      expect((await poner(malo)).estado, JSON.stringify(malo).slice(0, 60)).toBe(400);
    expect((await leer(admin.token)).datos).toEqual({ ajuste: { modo: 'apagado' } });
    // Seiscientas justas caben, se guardan y se leen enteras.
    const lleno = { modo: 'lista', burbuja: muchos, control: otros };
    expect((await poner(lleno)).estado).toBe(200);
    expect((await leer(admin.token)).datos).toEqual({ ajuste: lleno });
    expect(decirBurbuja(m.DB, muchos[299]!)).toEqual({ burbuja: { si: true } });
    expect(decirBurbuja(m.DB, otros[299]!)).toEqual({ burbuja: { si: false } });
    expect((await poner(bueno)).datos).toEqual({ ajuste: bueno });
    expect((await leer(admin.token)).datos).toEqual({ ajuste: bueno });
    const n = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'burbuja_driver.cambiar'",
    ).first<{ n: number }>();
    expect(n?.n).toBe(2);
  });

  it('llega a la base de cada estado, y volver a «apagado» nunca escribe el mismo valor de antes', () => {
    expect(CONFIG_GLOBAL.some((r) => r.test(CLAVE_BURBUJA))).toBe(true);
    const a = valorBurbuja({ modo: 'apagado' }, new Date(1_800_000_000_000));
    expect(a).not.toBe(valorBurbuja({ modo: 'apagado' }, new Date(1_800_000_060_000)));
    expect(burbujaDeValor(a)).toEqual({ modo: 'apagado' });
  });
});
