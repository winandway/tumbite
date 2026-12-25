import { sign } from 'hono/jwt';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { expect, it } from 'vitest';
import { crearBasePruebas } from '../pruebas/d1';
import { sha256 } from '../cripto';
import { pasaportePiloto } from './pasaporte';
import { validarOrigenEnsayo } from './internacional';
import { comprobarColombia, colombiaEnsayo, globalEnsayo } from './servidores';
import globalWorker from './global.worker';
import coWorker from './colombia.worker';

const sql = (ruta: string) =>
  readFileSync(new URL('../../../../scripts/' + ruta, import.meta.url), 'utf8');
const azar = () => sha256(crypto.randomUUID());
async function iniciar() {
  const GLOBAL = crearBasePruebas(':memory:'),
    CATALOGO = crearBasePruebas(':memory:'),
    MAGDALENA = crearBasePruebas(':memory:');
  await GLOBAL.exec(sql('celdas/global-pruebas.sql'));
  await CATALOGO.exec(sql('zonas/santa-marta/catalogo.sql'));
  await MAGDALENA.exec(sql('zonas/santa-marta/magdalena.sql'));
  for (let i = 0; i < 2; i++) await CATALOGO.exec(sql('celdas/co-consultas.sql'));
  const ref = await azar();
  await GLOBAL.exec(
    "UPDATE piloto_servicios SET activo=1 WHERE pais='CO';INSERT INTO piloto_directorio(identidad,pais,usuario) VALUES('sim-ensayo-20dic','VE','ficticio'); INSERT INTO piloto_residencias VALUES('sim-ensayo-20dic','VE-CAR')",
  );
  await GLOBAL.prepare("INSERT INTO piloto_sesiones_origen VALUES(?,'sim-ensayo-20dic',1,?,0)")
    .bind(ref, Date.now() + 120000)
    .run();
  const flujo = pasaportePiloto(GLOBAL, validarOrigenEnsayo(GLOBAL));
  const pase = await flujo.emitir(ref, 'CO');
  await flujo.canjear(pase, 'CO', ref);
  const huella = await sha256(pase);
  const canal = { ENTORNO: 'ensayo-20dic', SONDA_CO: await azar(), ESTADO_CO: await azar() };
  const g = { ...canal, GLOBAL, ESTADO_VE: await azar() },
    c = { ...canal, CATALOGO, MAGDALENA };
  const visitar = (enviar: (r: Request) => Promise<Response>) =>
    comprobarColombia(c.SONDA_CO, ref, huella, enviar);
  return { g, c, visitar, ref, huella };
}
it('conecta módulos de ensayo por HTTPS inyectado, rechaza repeticiones y vuelve a consultar tras la lectura', async () => {
  const { g, c, visitar } = await iniciar();
  let llamadas = 0;
  const estado = async (r: Request) => {
    expect(r.url).toBe(
      'https://divoox-global-pruebas.divoox-global.workers.dev/datos/ensayo/estado',
    );
    expect(r.redirect).toBe('manual');
    llamadas++;
    return globalWorker.fetch(r, g);
  };
  await expect(
    visitar(async (r) => {
      const par = await Promise.all([
        colombiaEnsayo(r, c, estado),
        colombiaEnsayo(r.clone(), c, estado),
      ]);
      expect(par.map((x) => x.status).sort()).toEqual([204, 403]);
      return par.find((x) => x.status === 204)!;
    }),
  ).resolves.toBe(true);
  expect(llamadas).toBe(2);
  await expect(
    visitar((r) =>
      colombiaEnsayo(r, c, async (req) => {
        const res = await estado(req);
        await g.GLOBAL.exec('UPDATE piloto_sesiones_origen SET revocada=1');
        return res;
      }),
    ),
  ).rejects.toThrow();
});
it('cierra ante errores, mezcla de entornos, destinos no permitidos, llaves rotadas o pérdida de una base', async () => {
  const { g, c, visitar } = await iniciar();
  const salud = new Request(
    'https://divoox-co-pruebas.divoox-colombia.workers.dev/datos/ensayo/salud',
  );
  expect((await coWorker.fetch(salud, c)).status).toBe(204);
  expect((await globalEnsayo(salud, g)).status).toBe(403);
  const estado = (r: Request) => globalEnsayo(r, g);
  for (const otro of [
    { ...c, ENTORNO: 'produccion' },
    { ...c, SONDA_CO: await azar() },
    { ...c, ESTADO_CO: await azar() },
    { ...c, MAGDALENA: c.CATALOGO },
    { ...c, CATALOGO: crearBasePruebas(':memory:') },
    { ...c, MAGDALENA: crearBasePruebas(':memory:') },
  ]) {
    await expect(visitar((r) => colombiaEnsayo(r, otro, estado))).rejects.toThrow();
  }
  await expect(
    visitar((r) =>
      colombiaEnsayo(r, c, async () => {
        throw Error('desconexión');
      }),
    ),
  ).rejects.toThrow();
  await expect(visitar((r) => colombiaEnsayo(r, c, estado))).resolves.toBe(true);
  await visitar(async (r) => {
    const rechazo = await coWorker.fetch(new Request(r.url, { method: 'POST' }), c);
    expect(rechazo.status).toBe(403);
    expect(await rechazo.text()).toBe('');
    expect(rechazo.headers.has('Access-Control-Allow-Origin')).toBe(false);
    return colombiaEnsayo(r, c, estado);
  });
});
it('Global inicia una sola sonda autorizada y Colombia valida por separado el viaje de ensayo', async () => {
  const { g, c, ref, huella } = await iniciar();
  const OPERADOR = await azar(),
    env = { ...g, OPERADOR },
    aud = 'https://divoox-global-pruebas.divoox-global.workers.dev/datos/ensayo/sonda';
  const emitir = async (pais = 'CO', iat = Math.floor(Date.now() / 1000)) => {
    const t = await sign(
      {
        iss: 'operador-ensayo',
        aud,
        pais,
        sub: ref,
        huella,
        jti: crypto.randomUUID(),
        iat,
        exp: iat + 30,
      },
      OPERADOR,
      'HS256',
    );
    return new Request(aud, { method: 'POST', headers: { Authorization: 'Bearer ' + t } });
  };
  const red = (r: Request) => colombiaEnsayo(r, c, (q) => globalWorker.fetch(q, g));
  const r = await emitir();
  expect((await globalEnsayo(r, g, red)).status).toBe(403);
  expect((await globalEnsayo(await emitir('VE'), env, red)).status).toBe(403);
  expect(
    (await globalEnsayo(await emitir('CO', Math.floor(Date.now() / 1000) - 40), env, red)).status,
  ).toBe(403);
  const par = await Promise.all([globalEnsayo(r, env, red), globalEnsayo(r.clone(), env, red)]);
  expect(par.map((x) => x.status).sort()).toEqual([204, 403]);
  await g.GLOBAL.exec('UPDATE piloto_sesiones_origen SET revocada=1');
  expect((await globalEnsayo(await emitir(), env, red)).status).toBe(403);
});

it('distingue el cuerpo ausente del flujo vacío y rechaza datos y origen en los tres saltos', async () => {
  const { g, c, ref, huella } = await iniciar();
  const env = {
    ...g,
    OPERADOR: await azar(),
    DIAGNOSTICO_HASTA: String(Math.floor(Date.now() / 1000) + 120),
  };
  const aud = 'https://divoox-global-pruebas.divoox-global.workers.dev/datos/ensayo/sonda';
  const iat = Math.floor(Date.now() / 1000);
  const token = await sign(
    {
      iss: 'operador-ensayo',
      aud,
      sub: ref,
      huella,
      iat,
      exp: iat + 30,
      pais: 'CO',
      jti: crypto.randomUUID(),
    },
    env.OPERADOR,
    'HS256',
  );
  const req = (body: string | null, extra: Record<string, string> = {}) =>
    new Request(aud, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Length': '0', ...extra },
      body,
    });
  const vaciar = (r: Request) =>
    new Request(r.url, {
      method: 'POST',
      headers: { Authorization: r.headers.get('Authorization')!, 'Content-Length': '0' },
      body: new Uint8Array(0),
    });
  const red = (r: Request) => colombiaEnsayo(vaciar(r), c, (q) => globalEnsayo(vaciar(q), env));
  for (const r of [
    req('x'),
    req(null, { 'Content-Length': '1' }),
    req(null, { Origin: 'https://example.invalid' }),
    req(null, { 'Transfer-Encoding': 'chunked' }),
  ]) {
    const res = await globalEnsayo(r, env, red);
    expect(res.status).toBe(403);
    expect(await res.text()).toBe('');
  }
  expect((await globalEnsayo(req(null), { ...env, OPERADOR: await azar() }, red)).status).toBe(403);
  expect((await globalEnsayo(req(null), { ...env, OPERADOR: undefined }, red)).status).toBe(403);
  expect(
    (await globalEnsayo(req(null), { ...env, DIAGNOSTICO_HASTA: '1', OPERADOR: undefined }, red))
      .status,
  ).toBe(403);
  expect(
    (
      await globalEnsayo(
        req(null),
        { ...env, OPERADOR: undefined, GLOBAL: crearBasePruebas(':memory:') },
        red,
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await globalEnsayo(
        req(null),
        { ...env, OPERADOR: undefined, DIAGNOSTICO_HASTA: String(iat + 600) },
        red,
      )
    ).status,
  ).toBe(403);
  expect((await globalEnsayo(vaciar(req(null)), env, red)).status).toBe(204);
  expect((await globalEnsayo(req(null), env, red)).status).toBe(403);
  const rows = await g.GLOBAL.prepare(
    "SELECT resultado,total FROM piloto_auditoria WHERE servicio='sonda' ORDER BY resultado",
  ).all();
  expect(rows.results).toEqual([
    { resultado: 'configuracion', total: 1 },
    { resultado: 'cuerpo', total: 3 },
    { resultado: 'entrada', total: 1 },
    { resultado: 'firma', total: 1 },
    { resultado: 'registro', total: 1 },
  ]);
});
