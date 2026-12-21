import { expect, it, vi, afterEach } from 'vitest';
import { readFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { copyFileSync } from 'node:fs';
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
  const anterior = crearBasePruebas(join(dir,'anterior.sqlite'));
  await anterior.exec(readFileSync('schema.sql','utf8'));
  const previo = await import(/* @vite-ignore */ pathToFileURL(fichero).href);
  await previo.prepararSQLiteLocal(anterior,'pruebas');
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
  const definiciones="SELECT name,sql FROM sqlite_schema ORDER BY name";
  expect((await db.prepare(definiciones).all()).results).toEqual((await anterior.prepare(definiciones).all()).results);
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
  copyFileSync(fichero, fichero + '.frio.mjs');
  const { default: frio } = cargar(fichero + '.frio.mjs');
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
        previa, migracion: llamadas.length,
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
