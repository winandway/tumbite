import { expect, it, vi, afterEach } from 'vitest';
import { readFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

import { crearBasePruebas } from '../../../apps/servidor/src/pruebas/d1';
import { contadorDeLlamadas } from '../../../apps/servidor/src/pruebas/llamadas';
import { entornoDeHost } from '@tumbite/compartido';

afterEach(() => vi.unstubAllGlobals());
it('comprueba el paquete compilado de Global y prepara solo SQLite local', async () => {
  const nombre = 'divoox-preview-f13-global';
  const host = nombre + '.divoox-global.workers.dev';
  expect(entornoDeHost(host)).toBeNull();
  const dir = mkdtempSync(join(tmpdir(), 'divoox-f13-'));
  const db = crearBasePruebas(join(dir, 'nuevo.sqlite'));
  await db.exec(readFileSync('schema.sql', 'utf8'));
  // Vitest transforma las funciones al importar. La huella tiene que salir del JS original.
  const fichero = join(process.cwd(), 'scripts/escala/global/.dist-worker/worker.mjs');
  const cargar = createRequire(import.meta.url);
  const { prepararSQLiteLocal, default: worker } = cargar(fichero);
  const anterior = crearBasePruebas(join(dir, 'anterior.sqlite'));
  await anterior.exec(readFileSync('schema.sql', 'utf8'));
  const previo = await import(/* @vite-ignore */ pathToFileURL(fichero).href);
  await previo.prepararSQLiteLocal(anterior, 'pruebas');
  const sql = "SELECT valor FROM config WHERE clave='esquema_huella'";
  const previa = await anterior.prepare(sql).first('valor');
  const simuladorRuta = '../simulador.mjs';
  const { simulador } = await import(simuladorRuta);
  const red = vi.fn(async () => new Response('{}'));
  vi.stubGlobal('fetch', red);
  const contador = contadorDeLlamadas(db);
  const clave = crypto.randomUUID();
  const env = { DB: contador.db, LLAVE_F13: clave, VISTA_PREVIA_BASE: nombre };
  const control = '/f13/comprobar';
  const llamar = (
    ruta: string,
    opts: RequestInit = { headers: { 'x-carga-sondeo': clave } },
    origen = 'https://' + host,
  ) => worker.fetch(new Request(origen + ruta, opts), env, { waitUntil: () => {} });
  expect((await llamar(control, {})).status).toBe(403);
  expect((await llamar(control, undefined, 'https://divoox.com')).status).toBe(403);
  expect(
    (
      await llamar('/datos/interno/diagnostico/sql', {
        method: 'POST',
        headers: { 'x-carga-sondeo': clave, authorization: 'Bearer carga-arranque-000001' },
      })
    ).status,
  ).toBe(403);
  expect((await llamar(control)).status).toBe(503);
  const { llamadas } = await contador.medir(() => prepararSQLiteLocal(contador.db, 'pruebas'));
  const definiciones = 'SELECT name,sql FROM sqlite_schema ORDER BY name';
  expect((await db.prepare(definiciones).all()).results).toEqual(
    (await anterior.prepare(definiciones).all()).results,
  );
  await db.exec(
    "CREATE TABLE f13_aislamiento(id INTEGER PRIMARY KEY,destino TEXT,modo TEXT);INSERT INTO f13_aislamiento VALUES(1,'divoox-preview-f13-global','sintetico')",
  );
  for (const [k, v] of [
    ['vista_previa_base', nombre],
    ['pregunta_corta', JSON.stringify({ driver: { modo: 'todas', ciudades: [] } })],
  ])
    await db.prepare('INSERT OR REPLACE INTO config(clave,valor) VALUES(?,?)').bind(k, v).run();
  expect((await llamar(control)).status).toBe(200);
  await db.exec("UPDATE f13_aislamiento SET destino='ajena'");
  expect((await llamar(control)).status).toBe(503);
  await db.exec("UPDATE f13_aislamiento SET destino='divoox-preview-f13-global'");
  const { sembrar } = simulador((q: string) => db.exec(q), null, clave);
  await sembrar(300);
  // Copia anterior al GPS y a las escrituras de la primera apertura.
  await db.exec("VACUUM INTO '" + join(dir, 'semilla.sqlite').replaceAll("'", "''") + "'");
  const { default: frio } = cargar(
    join(process.cwd(), 'scripts/escala/global/.dist-worker/entrada.mjs'),
  );
  const { agrupar } = cargar(
    join(process.cwd(), 'scripts/escala/global/.dist-worker/lecturas.mjs'),
  );
  const agrupada = agrupar(contador.db);
  const prueba = await contador.medir(() =>
    Promise.all(
      Array.from({ length: 40 }, (_, k) => agrupada.prepare('SELECT ? AS id').bind(k).first('id')),
    ),
  );
  expect(prueba.r).toEqual(Array.from({ length: 40 }, (_, k) => k));
  expect(prueba.llamadas).toHaveLength(2);
  await db.exec('CREATE TEMP TABLE f13_escritura (n INTEGER)');
  const escritura = await contador.medir(() =>
    agrupada.prepare('INSERT INTO f13_escritura VALUES (1)').run(),
  );
  expect(escritura.llamadas).toHaveLength(1);
  expect(await db.prepare('SELECT COUNT(*) n FROM f13_escritura').first('n')).toBe(1);
  const controlLote = async (servidor: typeof frio) =>
    contador.medir(async () =>
      Promise.all(
        Array.from({ length: 20 }, async () =>
          servidor.fetch(
            new Request('https://' + host + control, { headers: { 'x-carga-sondeo': clave } }),
            env,
            {},
          ),
        ),
      ),
    );
  const antes = await controlLote(worker);
  const despues = await controlLote(frio);
  expect(antes.r.every((r) => r.status === 200)).toBe(true);
  expect(despues.r.every((r) => r.status === 200)).toBe(true);
  expect(despues.llamadas.length).toBeLessThan(antes.llamadas.length);
  console.log('TANDAS_F13', antes.llamadas.length, despues.llamadas.length);
  const marcaSql = 'SELECT destino,modo,id FROM f13_aislamiento WHERE id=1';
  const breve = agrupar(contador.db, true);
  await agrupada.prepare(marcaSql).first();
  expect((await contador.medir(() => breve.prepare(marcaSql).first())).llamadas).toHaveLength(0);
  await db.exec("UPDATE f13_aislamiento SET destino='ajena'");
  expect((await frio.fetch(new Request('https://' + host + control, {
    headers: { 'x-carga-sondeo': clave },
  }), env, { waitUntil: () => {} })).status).toBe(503);
  await db.exec("UPDATE f13_aislamiento SET destino='divoox-preview-f13-global'");
  await agrupada.prepare(marcaSql).first();
  await new Promise(r => setTimeout(r, 800));
  expect((await contador.medir(() => breve.prepare(marcaSql).first())).llamadas).toHaveLength(1);
  await new Promise(r => setTimeout(r, 800));
  const peticiones: Record<string, number> = {};
  const enviar = async (ruta: string, init: RequestInit) => {
    const r = await frio.fetch(new Request('https://' + host + ruta, init), env, {
      waitUntil: () => {},
    });
    peticiones[ruta.split('?')[0] + ' ' + r.status] =
      (peticiones[ruta.split('?')[0] + ' ' + r.status] ?? 0) + 1;
    return r;
  };
  const { escalon } = simulador(null, enviar, clave);
  const primera = await contador.medir(() =>
    enviar('/datos/pregunta-corta?app=driver', {
      headers: {
        'x-carga-sondeo': clave,
        authorization: 'Bearer carga-arranque-000001',
        'x-tumbite-app': 'repartidor/99.0.0',
      },
    }),
  );
  const nuevo = await escalon('nuevo', 1, 0);
  const viejo = await escalon('viejo', 1, 0);
  process.stdout.write(
    'F13D1 ' +
      JSON.stringify({
        dir,
        previa,
        migracion: llamadas.length,
        primera: primera.llamadas.length,
        estado: primera.r.status,
        nuevo: nuevo.datosEnPantalla,
        viejo: viejo.datosEnPantalla,
        fallos: Object.keys(peticiones).filter((k) => !k.endsWith(' 200')),
        red: red.mock.calls.length,
      }) +
      '\n',
  );
  expect(primera.r.status).toBe(200);
  expect(primera.llamadas.length).toBeLessThanOrEqual(50);
  expect(nuevo.datosEnPantalla).toEqual({ bien: 40, mal: 0 });
  expect(viejo.datosEnPantalla).toEqual({ bien: 40, mal: 0 });
  expect(red).not.toHaveBeenCalled();
  expect(await db.prepare('PRAGMA integrity_check').first('integrity_check')).toBe('ok');
}, 60000);
