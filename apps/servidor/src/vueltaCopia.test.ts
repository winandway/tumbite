import { describe, expect, it } from 'vitest';
import { avanzarCopia } from './copiaBase';
import { mundo } from './pruebas/ayuda';
import { crearAlmacenPruebas } from './pruebas/r2';
import { avanzarVuelta, restaurarDesdeRespaldo } from './vueltaCopia';

/**
 * C-VUELTA-POR-PARTES (16 dic 2026, fase cero F0-9) — todos los países · servidor.
 * La vuelta de una copia por partes: ninguna llamada baja toda la base a la memoria ni la manda en un
 * solo lote (con volumen, eso cortaba el worker por límite de recursos).
 */
const SEC = 'secreto-del-reloj-de-prueba-123456';
const TODO = { ms: 60_000, filas: Number.POSITIVE_INFINITY };
const hoy = () => new Date().toISOString().slice(0, 10);

const contar = async (db: D1Database, tabla: string) =>
  Number((await db.prepare(`SELECT COUNT(*) AS n FROM "${tabla}"`).first<{ n: number }>())?.n ?? 0);
const disparadores = async (db: D1Database) =>
  (
    await db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' ORDER BY name")
      .all<{ name: string }>()
  ).results.map((d) => d.name);

/** Una base con una tabla grande (45 filas) copiada en partes de 10. */
async function baseConTablaGrande() {
  const r2 = crearAlmacenPruebas();
  const m = mundo({ BUCKET: r2.bucket, RELOJ_SECRETO: SEC });
  await m.DB.exec('CREATE TABLE zz_grande (id INTEGER PRIMARY KEY, n TEXT)');
  await m.DB.exec(
    "WITH RECURSIVE s(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM s WHERE i < 45) INSERT INTO zz_grande (id, n) SELECT i, 'fila ' || i FROM s",
  );
  const r = await avanzarCopia(m.DB, r2.bucket, 'nueva', TODO, {
    filasTablaChica: 5,
    filasPorParte: 10,
  });
  expect('terminada' in r).toBe(true);
  return { m, r2 };
}

describe('la vuelta de la copia va por partes (C-VUELTA-POR-PARTES)', () => {
  it('con volumen, cada llamada carga un trozo acotado y la vuelta sigue en la siguiente', async () => {
    const { m, r2 } = await baseConTablaGrande();
    const antes = await disparadores(m.DB);
    await m.DB.exec("DELETE FROM zz_grande WHERE id > 7; UPDATE zz_grande SET n = 'dañada'");
    const lim = { filasPorLlamada: 10, filasPorLote: 10, ms: 60_000 };

    let paso = await avanzarVuelta(m.DB, r2.bucket, hoy(), { desdeCero: true, limites: lim });
    let llamadas = 1;
    let visto = await contar(m.DB, 'zz_grande');
    const saltos = [visto];
    while ('enCurso' in paso) {
      expect(paso.hechos).toBeLessThan(paso.de);
      paso = await avanzarVuelta(m.DB, r2.bucket, hoy(), { limites: lim });
      llamadas++;
      const ahora = await contar(m.DB, 'zz_grande');
      saltos.push(ahora - visto);
      visto = ahora;
    }
    // Ninguna llamada cargó más de una parte de la tabla grande: la vuelta tomó varias llamadas.
    expect(Math.max(...saltos)).toBeLessThanOrEqual(10);
    expect(llamadas).toBeGreaterThan(5);
    expect(paso).toMatchObject({ terminada: true, llavesRotas: 0 });
    const { results } = await m.DB.prepare('SELECT id, n FROM zz_grande ORDER BY id').all<{
      id: number;
      n: string;
    }>();
    expect(results.map((f) => f.id)).toEqual(Array.from({ length: 45 }, (_, i) => i + 1));
    expect(results.every((f) => f.n === `fila ${f.id}`)).toBe(true);
    // Los disparadores de negocio vuelven todos al final.
    expect(await disparadores(m.DB)).toEqual(antes);
  });

  it('las filas de un hijo que llegan antes que las de su padre no frenan la vuelta', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    // «zz_hijo» va antes que «zz_padre» en el plan (orden alfabético) y cada uno en su lote.
    await m.DB.exec(
      'CREATE TABLE zz_padre (id INTEGER PRIMARY KEY); CREATE TABLE zz_hijo (id INTEGER PRIMARY KEY, padre_id INTEGER NOT NULL REFERENCES zz_padre(id))',
    );
    await m.DB.exec(
      'INSERT INTO zz_padre (id) VALUES (1), (2), (3); INSERT INTO zz_hijo (id, padre_id) VALUES (1, 1), (2, 2), (3, 3)',
    );
    expect('terminada' in (await avanzarCopia(m.DB, r2.bucket, 'nueva', TODO))).toBe(true);
    const r = await restaurarDesdeRespaldo(m.DB, r2.bucket, hoy(), {
      filasPorLlamada: 3,
      filasPorLote: 3,
    });
    expect(r.llavesRotas).toBe(0);
    expect(await contar(m.DB, 'zz_hijo')).toBe(3);
    expect(await contar(m.DB, 'zz_padre')).toBe(3);
  });

  it('una copia con un hijo sin su padre se restaura y lo cuenta como llave rota, no lo esconde', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket });
    await m.DB.exec(
      'CREATE TABLE zz_padre (id INTEGER PRIMARY KEY); CREATE TABLE zz_hijo (id INTEGER PRIMARY KEY, padre_id INTEGER NOT NULL REFERENCES zz_padre(id))',
    );
    const dia = hoy();
    // Una copia hecha por partes puede traer un hijo copiado después que su padre.
    await r2.bucket.put(`respaldos/${dia}/zz_padre.json`, '[{"id":1}]');
    await r2.bucket.put(
      `respaldos/${dia}/zz_hijo.json`,
      '[{"id":1,"padre_id":1},{"id":2,"padre_id":9}]',
    );
    await r2.bucket.put(`respaldos/${dia}/_copia.json`, JSON.stringify({ estado: 'completa' }));
    const r = await restaurarDesdeRespaldo(m.DB, r2.bucket, dia);
    expect(r).toMatchObject({ tablas: 2, filas: 3, llavesRotas: 1 });
  });

  it('una vuelta cortada a mitad se vuelve a pedir desde cero sin perder los disparadores', async () => {
    const { m, r2 } = await baseConTablaGrande();
    const antes = await disparadores(m.DB);
    expect(antes.length).toBeGreaterThan(0);
    const lim = { filasPorLlamada: 10, filasPorLote: 10, ms: 60_000 };
    const primera = await avanzarVuelta(m.DB, r2.bucket, hoy(), { desdeCero: true, limites: lim });
    expect('enCurso' in primera).toBe(true);
    // A mitad: los disparadores están quitados.
    expect(await disparadores(m.DB)).toEqual([]);
    // Se pide otra vez desde cero (el plan nuevo hereda los que quitó la vuelta cortada).
    const r = await restaurarDesdeRespaldo(m.DB, r2.bucket, hoy());
    expect(r.llavesRotas).toBe(0);
    expect(await contar(m.DB, 'zz_grande')).toBe(45);
    expect(await disparadores(m.DB)).toEqual(antes);
  });

  it('después de la vuelta se puede copiar enseguida: el turno que venía dentro de la copia no bloquea', async () => {
    // La copia guarda su propio turno en `config` mientras copia, y esa fila viaja en la copia.
    const { m, r2 } = await baseConTablaGrande();
    await restaurarDesdeRespaldo(m.DB, r2.bucket, hoy());
    expect('terminada' in (await avanzarCopia(m.DB, r2.bucket, 'nueva', TODO))).toBe(true);
  });

  it('por la ruta: un paso por llamada, «enCurso» mientras falte, y «terminada» al final', async () => {
    const r2 = crearAlmacenPruebas();
    const m = mundo({ BUCKET: r2.bucket, RELOJ_SECRETO: SEC });
    const ana = await m.cuenta('cliente', 'Ana Original');
    expect(
      (await m.crudo('/datos/respaldo', { method: 'POST', headers: { 'x-reloj-secreto': SEC } }))
        .status,
    ).toBe(200);
    await m.DB.prepare("UPDATE usuarios SET nombre = 'Ana Cambiada' WHERE id = ?")
      .bind(ana.id)
      .run();
    const pedir = async (extra = '') =>
      (await (
        await m.crudo(`/datos/respaldo/restaurar?dia=${hoy()}${extra}`, {
          method: 'POST',
          headers: { 'x-reloj-secreto': SEC },
        })
      ).json()) as { ok: boolean; enCurso?: boolean; terminada?: boolean; llavesRotas?: number };
    let r = await pedir('&desdeCero=1');
    for (let i = 0; r.enCurso && i < 50; i++) r = await pedir();
    expect(r).toMatchObject({ ok: true, terminada: true, llavesRotas: 0 });
    expect(
      (
        await m.DB.prepare('SELECT nombre FROM usuarios WHERE id = ?')
          .bind(ana.id)
          .first<{ nombre: string }>()
      )?.nombre,
    ).toBe('Ana Original');
  });
});
