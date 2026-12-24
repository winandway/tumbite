// Solo local. Ambos servicios salen exclusivamente hacia el otro Worker en memoria.
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { buildSync } from 'esbuild';
import { randomBytes, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { sign } from 'hono/jwt';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const scripts = new Map([
  ['GLOBAL', readFileSync('scripts/celdas/global-pruebas.sql', 'utf8')],
  [
    'CATALOGO',
    readFileSync('scripts/zonas/santa-marta/catalogo.sql', 'utf8') +
      '\n' +
      readFileSync('scripts/celdas/co-consultas.sql', 'utf8'),
  ],
  ['MAGDALENA', readFileSync('scripts/zonas/santa-marta/magdalena.sql', 'utf8')],
]);
function statements(k) {
  return JSON.parse(
    execFileSync(
      'python3',
      [
        '-I',
        '-c',
        `
import sqlite3,json,sys
sql=''
result=[]
for line in sys.stdin:
 if line.lstrip().startswith('--'):continue
 sql+=line
 if sqlite3.complete_statement(sql):
  result.append(sql.strip())
  sql=''
if sql.strip():raise ValueError("SQL incompleto")
print(json.dumps(result))
`,
      ],
      { input: scripts.get(k), encoding: 'utf8' },
    ),
  );
}
const key = () => randomBytes(32).toString('hex'),
  OPERADOR = key();
const shared = { ENTORNO: 'ensayo-20dic', ESTADO_CO: key(), SONDA_CO: key() };
const a = 'https://divoox-global-pruebas.divoox-global.workers.dev/datos/ensayo/',
  b = 'https://divoox-co-pruebas.divoox-colombia.workers.dev/datos/ensayo/';
const workers = ['global', 'colombia'].map((name, i) => ({
  name,
  modules: true,
  script: buildSync({
    entryPoints: ['apps/servidor/src/piloto/' + name + '.worker.ts'],
    bundle: true,
    write: false,
    format: 'esm',
    minify: true,
    conditions: ['workerd', 'worker'],
  }).outputFiles[0].text,
  compatibilityDate: '2026-10-01',
  bindings: i ? shared : { ...shared, OPERADOR, ESTADO_VE: key() },
  d1Databases: i ? ['CATALOGO', 'MAGDALENA'] : ['GLOBAL'],
  outboundService: i ? 'global' : 'colombia',
}));
const mf = new Miniflare(convertV4MiniflareOptions({ workers }));
async function go() {
  const db = new Map();
  for (const k of ['GLOBAL', 'CATALOGO', 'MAGDALENA']) {
    const d = await mf.getD1Database(k, k === 'GLOBAL' ? 'global' : 'colombia');
    db.set(k, d);
    for (const s of statements(k)) await d.prepare(s).run();
  }
  const g = await mf.getWorker('global'),
    c = await mf.getWorker('colombia');
  async function check(tag, promise, want) {
    const r = await promise;
    console.log(tag, r.status);
    assert.equal(r.status, want);
    await r.text();
  }
  await check('Global', g.fetch(a + 'salud'), 204);
  await check('Colombia', c.fetch(b + 'salud'), 204);
  const ref = key(),
    huella = key(),
    id = 'sim-ensayo-20dic',
    exp = Date.now() + 120000;
  const sql = (s) => db.get('GLOBAL').prepare(s).run();
  await sql("UPDATE piloto_servicios SET activo=1 WHERE pais='CO'");
  await sql(
    "INSERT INTO piloto_directorio(identidad,pais,usuario) VALUES('" + id + "','VE','ficticio')",
  );
  await sql("INSERT INTO piloto_residencias VALUES('" + id + "','VE-CAR')");
  await sql(
    "INSERT INTO piloto_sesiones_origen VALUES('" + ref + "','" + id + "',1," + exp + ',0)',
  );
  await sql(
    "INSERT INTO piloto_pases VALUES('" +
      huella +
      "','" +
      id +
      "',1,'" +
      ref +
      "','VE','CO'," +
      exp +
      ',1)',
  );
  const token = () => {
    const iat = Math.floor(Date.now() / 1000);
    return sign(
      {
        iss: 'operador-ensayo',
        aud: a + 'sonda',
        pais: 'CO',
        iat,
        exp: iat + 30,
        jti: randomUUID(),
        sub: ref,
        huella,
      },
      OPERADOR,
      'HS256',
    );
  };
  const probe = (t) =>
    g.fetch(a + 'sonda', { method: 'POST', headers: { Authorization: 'Bearer ' + t } });
  const t = await token();
  await check('ida-vuelta', probe(t), 204);
  await check('repetición', probe(t), 403);
  await sql('UPDATE piloto_sesiones_origen SET revocada=1');
  await check('revocado', probe(await token()), 403);
  await sql('DROP TRIGGER piloto_aplicar_cambio');
  await check('Global sin disparador', g.fetch(a + 'salud'), 503);
  await db.get('MAGDALENA').prepare("UPDATE piloto_cobertura SET poligono='[]'").run();
  await check('Colombia sin polígono', c.fetch(b + 'salud'), 503);
}
go()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => mf.dispose());
