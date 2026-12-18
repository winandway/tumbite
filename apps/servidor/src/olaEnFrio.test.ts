import { CIUDAD_PRUEBAS_VENEZUELA as CCS, rutasArranqueDriver } from '@tumbite/compartido';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  TABLAS_SIN_DISPARADORES,
  agrupador,
  esLecturaComun,
  olvidarLecturasComunes,
} from './agrupador';
import { mundo } from './pruebas/ayuda';
import { crearBasePruebas } from './pruebas/d1';
import { sembrarVolumen } from './pruebas/lecturas';
import { contadorDeLlamadas } from './pruebas/llamadas';
import { ORIGEN_CCS, abrirCaracas, conductorListoEn } from './pruebas/motoVe';

/**
 * C-OLA-EN-FRIO (18 dic 2026, Gerencia) — todos los países · servidor. Trescientos conductores que abren
 * Driver en el mismo minuto pedían 300 veces lo que es igual para toda su zona (configuración, zona,
 * tarifas, servicios, Gerentes). El arranque lo lee una vez por base cada 30 s y una sola vez por
 * petición lo repetido; lo que cobra o despacha sigue leyendo la base.
 */
afterEach(() => vi.unstubAllGlobals());

const sentencias = (ll: { sentencias: unknown[] }[]) =>
  ll.reduce((n, l) => n + l.sentencias.length, 0);

describe('C-OLA-EN-FRIO · lo común de la zona se lee una vez para todas las aperturas', () => {
  it('solo cuentan como comunes las lecturas que tocan únicamente tablas comunes', () => {
    expect(esLecturaComun('SELECT valor FROM config WHERE clave = ?')).toBe(true);
    expect(
      esLecturaComun('SELECT * FROM tarifas_viaje WHERE servicio_id = ? AND zona_id = ?'),
    ).toBe(true);
    expect(
      esLecturaComun('SELECT z.pais FROM zonas z JOIN gerentes_zona g ON g.zona_id = z.id'),
    ).toBe(true);
    // Cualquier tabla de la persona o de dinero la deja fuera.
    expect(
      esLecturaComun(
        'SELECT z.pais FROM usuarios u JOIN zonas z ON z.id = u.zona_id WHERE u.id = ?',
      ),
    ).toBe(false);
    expect(esLecturaComun('SELECT COALESCE(SUM(monto), 0) FROM libro WHERE cuenta_id = ?')).toBe(
      false,
    );
    expect(
      esLecturaComun(
        'SELECT z.pais, EXISTS (SELECT 1 FROM campana_cupos k WHERE k.zona_id = ?) FROM zonas z',
      ),
    ).toBe(false);
  });

  it('otra petición no vuelve a leer lo común; un cambio del equipo lo olvida en el acto', async () => {
    const DB = crearBasePruebas();
    await DB.prepare("INSERT OR REPLACE INTO config (clave, valor) VALUES ('x', 'uno')").run();
    const contador = contadorDeLlamadas(DB);
    const leer = (db: D1Database) =>
      db.prepare('SELECT valor FROM config WHERE clave = ?').bind('x').first<{ valor: string }>();
    const a = await contador.medir(() => leer(agrupador(contador.db, { memoria: true })));
    expect(a.r?.valor).toBe('uno');
    expect(a.llamadas).toHaveLength(1);
    const b = await contador.medir(() => leer(agrupador(contador.db, { memoria: true })));
    expect(b.r?.valor).toBe('uno');
    expect(b.llamadas).toHaveLength(0);
    // Sin memoria (lo que cobra o despacha), siempre la base.
    const c = await contador.medir(() => leer(agrupador(contador.db)));
    expect(c.llamadas).toHaveLength(1);
    await DB.prepare("UPDATE config SET valor = 'dos' WHERE clave = 'x'").run();
    olvidarLecturasComunes();
    const d = await contador.medir(() => leer(agrupador(contador.db, { memoria: true })));
    expect(d.r?.valor).toBe('dos');
    expect(d.llamadas).toHaveLength(1);
  });

  it('dentro de una petición, lo repetido se lee una vez; una escritura lo olvida', async () => {
    const DB = crearBasePruebas();
    await DB.exec(
      "CREATE TABLE gente (id TEXT PRIMARY KEY, n INTEGER); INSERT INTO gente VALUES ('a', 1)",
    );
    const contador = contadorDeLlamadas(DB);
    const { r, llamadas } = await contador.medir(async () => {
      const db = agrupador(contador.db, { memoria: true });
      const leer = () =>
        db.prepare('SELECT n FROM gente WHERE id = ?').bind('a').first<{ n: number }>();
      const uno = await leer();
      const dos = await leer();
      await db.prepare("UPDATE gente SET n = 2 WHERE id = 'a'").run();
      const tres = await leer();
      return [uno?.n, dos?.n, tres?.n];
    });
    expect(r).toEqual([1, 1, 2]);
    expect(sentencias(llamadas)).toBe(3);
  });

  it('una escritura en una tabla sin disparadores olvida solo lo que la nombra; otra, todo', async () => {
    const DB = crearBasePruebas();
    await DB.exec(
      "PRAGMA foreign_keys = OFF; CREATE TABLE gente (id TEXT PRIMARY KEY, n INTEGER); INSERT INTO gente VALUES ('a', 1)",
    );
    const contador = contadorDeLlamadas(DB);
    const { r, llamadas } = await contador.medir(async () => {
      const db = agrupador(contador.db, { memoria: true });
      const gente = () =>
        db.prepare('SELECT n FROM gente WHERE id = ?').bind('a').first<{ n: number }>();
      const codigo = () =>
        db.prepare('SELECT codigo FROM codigos_referido WHERE usuario_id = ?').bind('u').first();
      await gente();
      await codigo();
      // Escribe en codigos_referido: gente sigue en la memoria, el código se vuelve a leer.
      await db
        .prepare('INSERT OR IGNORE INTO codigos_referido (usuario_id, codigo) VALUES (?, ?)')
        .bind('u', 'CONDUCABCDE')
        .run();
      const g1 = await gente();
      const c1 = await codigo();
      // Escribe en otra tabla (podría tener disparadores): se olvida todo.
      await db.prepare("UPDATE gente SET n = 2 WHERE id = 'a'").run();
      const g2 = await gente();
      // Una escritura con RETURNING que sale por first() también olvida.
      await db.prepare("UPDATE gente SET n = 3 WHERE id = 'a' RETURNING n").first();
      const g3 = await gente();
      return [g1?.n, (c1 as { codigo?: string } | null)?.codigo, g2?.n, g3?.n];
    });
    expect(r).toEqual([1, 'CONDUCABCDE', 2, 3]);
    // gente, código, insert, código otra vez, update, gente, update con RETURNING, gente.
    expect(sentencias(llamadas)).toBe(8);
  });

  it('las tablas que se olvidan por separado no tienen disparadores en el esquema entero', async () => {
    const m = mundo();
    await m.llamar('GET', '/datos/version'); // arma el esquema completo, con sus disparadores
    const { results } = await m.DB.prepare(
      `SELECT name, tbl_name FROM sqlite_master WHERE type = 'trigger' AND lower(tbl_name) IN (${[
        ...TABLAS_SIN_DISPARADORES,
      ]
        .map(() => '?')
        .join(', ')})`,
    )
      .bind(...TABLAS_SIN_DISPARADORES)
      .all();
    expect(results).toEqual([]);
  });

  it('la segunda apertura de la zona contesta lo mismo con al menos un 15 % menos de sentencias', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    let contador!: ReturnType<typeof contadorDeLlamadas>;
    const m = mundo(
      {},
      { host: 'staging.tumbite.com', envolver: (db) => (contador = contadorDeLlamadas(db)).db },
    );
    await sembrarVolumen(m.DB);
    await m.llamar('GET', '/datos/version');
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    await m.hacerDueno(admin.id);
    const cliente = await m.cuenta('cliente', 'Pasajero Caracas');
    const e = { m, admin, cliente } as never;
    await abrirCaracas(e);
    const ana = (
      await conductorListoEn(e, {
        zonaId: CCS.id,
        origen: ORIGEN_CCS,
        saldo: 2000,
        nombre: 'Conductor Ana',
      })
    ).rep;
    const luis = (
      await conductorListoEn(e, {
        zonaId: CCS.id,
        origen: ORIGEN_CCS,
        saldo: 2000,
        nombre: 'Conductor Luis',
      })
    ).rep;
    const rutas = rutasArranqueDriver({ avisoIa: 1 });
    const q = `/datos/conductor/arranque?${rutas.map((r) => `r=${encodeURIComponent(r)}`).join('&')}`;
    olvidarLecturasComunes();
    const primera = await contador.medir(() => m.llamar('GET', q, undefined, ana.token));
    const segunda = await contador.medir(() => m.llamar('GET', q, undefined, luis.token));
    expect(primera.r.estado).toBe(200);
    expect(segunda.r.estado).toBe(200);
    const antes = sentencias(primera.llamadas);
    const despues = sentencias(segunda.llamadas);
    expect(despues, `${antes} → ${despues}`).toBeLessThanOrEqual(Math.floor(antes * 0.85));
    // Lo mismo que cada ruta por separado (sin memoria).
    const datos = segunda.r.datos.rutas as Record<string, { estado: number; datos: unknown }>;
    for (const r of rutas) {
      const sola = await m.llamar('GET', r, undefined, luis.token);
      expect(datos[r]?.estado, r).toBe(sola.estado);
      expect(datos[r]?.datos, r).toEqual(sola.datos);
    }
  }, 300_000);
});
