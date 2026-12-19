import { sha256 } from './cripto';
import { CAJAS_ESTADOS } from '../../../packages/compartido/src/cajasEstados';
import { expect, it, vi, afterEach } from 'vitest';
import { app } from './app';
import { crearEntrada, celdaDelToken, olvidarCatalogoZonas } from './celdas';
import type { Env } from './env';
import { crearBasePruebas } from './pruebas/d1';
import { crearAlmacenPruebas } from './pruebas/r2';
import { TERRITORIOS_VE } from './territorios';
import { respaldarBase, restaurarDesdeRespaldo } from './respaldo';

afterEach(() => {
  vi.unstubAllGlobals();
  olvidarCatalogoZonas();
});
it('registra en las 25 bases de ensayo y restaura cada libro solo en su destino', async () => {
  vi.stubGlobal('fetch', async () => new Response('{}'));
  const central = crearBasePruebas();
  const bases = TERRITORIOS_VE.map((t) => {
    // Coordenadas sintéticas. Dependencias Federales aún no tiene selector de residencia.
    const caja = CAJAS_ESTADOS['VE-' + t.iso];
    if (!caja && t.iso !== 'W') throw new Error(t.iso);
    const [a, b, c, d] = caja ?? [11.95, 11.95, -66.67, -66.67];
    return { ...t, db: crearBasePruebas(), lat: (a + b) / 2, lng: (c + d) / 2 };
  });
  const env = {
    DB: central,
    ...Object.fromEntries(bases.map((t) => [t.base, t.db])),
    CELDAS_ENCENDIDAS: bases.map((t) => t.celda).join(','),
  } as Env;
  const ejecucion = {
    waitUntil: () => undefined,
    passThroughOnException: () => undefined,
    props: {},
  } as unknown as ExecutionContext;
  const entrada = crearEntrada(app);
  expect(bases).toHaveLength(25);
  for (const db of [central, ...bases.map((t) => t.db)]) {
    if (
      !(await db.prepare("SELECT name FROM pragma_table_info('zonas') WHERE name='region'").first())
    )
      await db.prepare("ALTER TABLE zonas ADD COLUMN region TEXT NOT NULL DEFAULT ''").run();
    await db.batch(
      bases.map((t) =>
        db
          .prepare(
            "INSERT INTO zonas (id,nombre,pais,moneda,zona_horaria,lat,lng,radio_km,activa,region) VALUES (?,?,'VE','USD','America/Caracas',?, ?, 2,1,?)",
          )
          .bind(t.celda + '-TEST', t.nombre, t.lat, t.lng, t.iso),
      ),
    );
  }
  for (const [i, t] of bases.entries()) {
    const correo = 'piloto-' + t.iso.toLowerCase() + '@ejemplo.com';
    const req = new Request('https://staging.tumbite.com/datos/cuentas/registro', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.88.0.' + (i + 1) },
      body: JSON.stringify({
        nombre: 'Persona Ejemplo',
        correo,
        clave: 'clave-segura-1',
        rol: 'cliente',
        idioma: 'es',
        lugar:
          t.iso === 'W'
            ? undefined
            : {
                pais: 'VE',
                estado: t.iso,
                municipio: t.nombre,
                ciudad: t.nombre,
                lugarId: 'gn:' + (3600000 + i),
                lat: t.lat,
                lng: t.lng,
              },
      }),
    });
    if (t.iso === 'W')
      Object.defineProperty(req, 'cf', {
        value: { latitude: String(t.lat), longitude: String(t.lng) },
      });
    const res = await entrada.fetch(req, env, ejecucion);
    expect(res.status, t.celda + ' ' + (res.status === 201 ? '' : await res.clone().text())).toBe(
      201,
    );
    const datos = (await res.json()) as { token: string; usuario: { id: string } };
    expect(celdaDelToken(datos.token), t.celda).toBe(t.celda);
    const id = datos.usuario.id;
    expect(
      await t.db.prepare('SELECT id FROM usuarios WHERE correo=?').bind(correo).first('id'),
    ).toBe(id);
    // Reutilizar el identificador de una sesión ya emitida como token legado.
    const antiguo = 'antigua-' + t.iso;
    const huella = await sha256(antiguo);
    const sesion = await t.db
      .prepare('SELECT id FROM sesiones WHERE usuario_id=?')
      .bind(id)
      .first<string>('id');
    expect(sesion).toBeTruthy();
    await t.db.prepare('UPDATE sesiones SET id=? WHERE id=?').bind(huella, sesion).run();
    await central
      .prepare('INSERT INTO sesiones_en_celda(id,celda) VALUES(?,?)')
      .bind(huella, t.celda)
      .run();
    const yo = () =>
      entrada.fetch(
        new Request('https://staging.tumbite.com/datos/cuentas/yo', {
          headers: { authorization: 'Bearer ' + antiguo, 'cf-connecting-ip': '10.88.1.' + (i + 1) },
        }),
        env,
        ejecucion,
      );
    expect((await yo()).status, t.celda).toBe(200);
    await central
      .prepare("UPDATE sesiones_en_celda SET celda='CENTRAL' WHERE id=?")
      .bind(huella)
      .run();
    expect((await yo()).status, t.celda).toBe(401);
    await central
      .prepare('UPDATE sesiones_en_celda SET celda=? WHERE id=?')
      .bind(t.celda, huella)
      .run();
    expect((await yo()).status, t.celda).toBe(200);
    await t.db
      .prepare(
        "INSERT INTO libro (id,cuenta_id,bolsillo,pais,moneda,monto,concepto) VALUES (?,?,'prepago','VE','USD',?,'carga')",
      )
      .bind(t.iso, id, 100 + i)
      .run();
  }
  for (const [i, t] of bases.entries()) {
    const almacen = crearAlmacenPruebas().bucket;
    const dia = new Date().toISOString().slice(0, 10);
    const copia = await respaldarBase(t.db, almacen);
    const nueva = crearBasePruebas();
    await app.request('/datos/salud', {}, { DB: nueva });
    const vuelta = await restaurarDesdeRespaldo(nueva, almacen, dia);
    expect(vuelta, t.celda).toMatchObject({ tablas: copia.tablas, filas: copia.filas });
    expect(await nueva.prepare('SELECT COUNT(*) FROM sesiones').first('COUNT(*)')).toBe(0);
    expect(
      (
        await nueva
          .prepare(
            "SELECT correo,monto,moneda FROM libro JOIN usuarios ON usuarios.id=cuenta_id WHERE concepto='carga'",
          )
          .all()
      ).results,
    ).toEqual([
      { correo: 'piloto-' + t.iso.toLowerCase() + '@ejemplo.com', monto: 100 + i, moneda: 'USD' },
    ]);
    expect(await nueva.prepare('PRAGMA integrity_check').first('integrity_check')).toBe('ok');
    expect((await nueva.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  }
}, 180000);
