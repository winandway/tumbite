import { describe, expect, it } from 'vitest';
import { baseSinSubir, conBasesConReintento, crearEntrada, envDeCelda } from './celdas';
import { asegurarEsquema } from './esquema';
import type { Env } from './env';
import { carabobo } from './pruebas/carabobo';
import { crearBasePruebas } from './pruebas/d1';
import { fotoDeLoGlobal, replicarGlobales } from './replicaGlobal';
import { SUBEN_A_LA_CENTRAL, tablaQueSube } from './subeALaCentral';
import { TABLAS_GLOBALES } from './mudanza';

/**
 * C-ESTADO-ESCRIBE-GLOBAL-SUBE (1 ene 2027) — Venezuela. Comprobado en ROJO: sin subir el cambio, la
 * réplica devolvía el precio que el Gerente acababa de aprobar y volvía a encender el regalo lleno.
 */
const RUTA = `INSERT INTO rutas_precio_zona(id,zona_id,servicio_id,moneda,hasta_lat,hasta_lng,hasta_radio_km,hasta_nombre,precio)
  VALUES('r1','VE-CAR-VALENCIA','moto','USD',10,-68,1,'Ensayo',300)`;

describe('C-ESTADO-ESCRIBE-GLOBAL-SUBE', { timeout: 120_000 }, () => {
  it('lo que se escribe en el estado llega a la central y la réplica no lo devuelve', async () => {
    const { m, CAR, mudar } = await carabobo();
    await m.DB.prepare(RUTA).run();
    await mudar();
    const env = { ...m.extra, DB: m.DB } as unknown as Env;
    const e = envDeCelda(env, 'VE-CAR');
    if ('error' in e) throw new Error(e.error);
    const db = conBasesConReintento(e.env).DB!;
    const precio = (b: D1Database) =>
      b.prepare("SELECT precio FROM rutas_precio_zona WHERE id='r1'").first('precio');
    expect(await precio(CAR)).toBe(300);

    // Un cambio suelto, uno en lote (con una sentencia que no es global) y uno que devuelve la fila.
    const r = await db
      .prepare("UPDATE rutas_precio_zona SET precio = ? WHERE id = 'r1'")
      .bind(450)
      .run();
    expect(r.meta.changes).toBe(1);
    expect(await precio(m.DB)).toBe(450);
    const lote = await db.batch([
      db.prepare("INSERT INTO config (clave, valor) VALUES ('ia_prueba', '1')"),
      db.prepare("UPDATE rutas_precio_zona SET precio = 500 WHERE id = 'r1'"),
      db.prepare("INSERT INTO rutas_precio_noche (ruta_id, precio) VALUES ('r1', 700)"),
    ]);
    expect(lote).toHaveLength(3);
    expect(await precio(m.DB)).toBe(500);
    expect(
      await m.DB.prepare("SELECT precio FROM rutas_precio_noche WHERE ruta_id='r1'").first(
        'precio',
      ),
    ).toBe(700);
    expect(
      await db
        .prepare("UPDATE rutas_precio_zona SET precio = 510 WHERE id='r1' RETURNING precio")
        .first('precio'),
    ).toBe(510);

    await replicarGlobales(m.DB, CAR);
    expect(await precio(CAR)).toBe(510);

    // Borrar también sube.
    await db.prepare("DELETE FROM rutas_precio_noche WHERE ruta_id = 'r1'").run();
    expect(
      await m.DB.prepare("SELECT 1 AS si FROM rutas_precio_noche WHERE ruta_id='r1'").first(),
    ).toBeNull();

    // Si el equipo cambió el precio en la central a la vez, el suyo manda: nunca se deshace.
    await m.DB.prepare("UPDATE rutas_precio_zona SET precio = 999 WHERE id='r1'").run();
    await db.prepare("UPDATE rutas_precio_zona SET precio = 520 WHERE id='r1'").run();
    expect(await precio(m.DB)).toBe(999);

    // El esquema y las semillas del arranque corren sin subir nada.
    await baseSinSubir(db).prepare("UPDATE rutas_precio_zona SET precio = 1 WHERE id='r1'").run();
    expect(await precio(CAR)).toBe(1);
    expect(await precio(m.DB)).toBe(999);
  });

  it('solo suben tablas globales, y una semilla nunca sube', () => {
    for (const t of SUBEN_A_LA_CENTRAL) expect(TABLAS_GLOBALES, t).toContain(t);
    expect(tablaQueSube('INSERT OR IGNORE INTO zonas (id) VALUES (1)')).toBeNull();
    expect(tablaQueSube('SELECT * FROM zonas')).toBeNull();
    expect(tablaQueSube('  UPDATE zonas SET activa = 1')).toBe('zonas');
    expect(tablaQueSube('DELETE FROM rutas_precio_noche WHERE ruta_id = ?')).toBe(
      'rutas_precio_noche',
    );
  });

  it('C-REPLICA-UNA-LECTURA: la central se lee una vez para todos los estados de la vuelta', async () => {
    const central = crearBasePruebas();
    await asegurarEsquema(central, null, 'DB');
    let lecturas = 0;
    const contada = new Proxy(central, {
      get(t, p) {
        if (p === 'prepare')
          return (sql: string) => {
            if (/FROM "zonas"/.test(sql)) lecturas++;
            return t.prepare(sql);
          };
        const v = Reflect.get(t, p, t) as unknown;
        return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(t) : v;
      },
    });
    const a = crearBasePruebas();
    const b = crearBasePruebas();
    const entrada = crearEntrada({ fetch: () => Response.json({ ok: true }) });
    await entrada.fetch(
      new Request('https://staging.tumbite.com/datos/reloj', { method: 'POST' }),
      {
        DB: contada,
        DB_VE_CARABOBO: a,
        DB_VE_ARAGUA: b,
        CELDAS_ENCENDIDAS: 'VE-CAR,VE-ARA',
      } as unknown as Env,
      {} as ExecutionContext,
    );
    expect(lecturas).toBe(1);
    expect((await fotoDeLoGlobal(central)).tablas.length).toBeGreaterThan(50);
  });
});
