import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { expect, it } from 'vitest';
import { crearBasePruebas } from '../pruebas/d1';
import { sha256 } from '../cripto';
import globalWorker from './global.worker';

const salud = () =>
  new Request('https://divoox-global-pruebas.divoox-global.workers.dev/datos/ensayo/salud');
const esquema = readFileSync(
  new URL('../../../../scripts/celdas/global-pruebas.sql', import.meta.url),
  'utf8',
);
async function entorno() {
  const GLOBAL = crearBasePruebas(':memory:');
  const valor = () => sha256(crypto.randomUUID());
  return {
    GLOBAL,
    ENTORNO: 'ensayo-20dic',
    ESTADO_CO: await valor(),
    SONDA_CO: await valor(),
    ESTADO_VE: await valor(),
  };
}
it('conserva el rechazo a otros entornos incluso con base ausente', async () => {
  const e = await entorno();
  expect((await globalWorker.fetch(salud(), { ...e, ENTORNO: 'produccion' })).status).toBe(403);
});
it('detecta la pérdida de Global y vuelve a verde al restaurar dos veces el esquema sin habilitar servicios', async () => {
  const e = await entorno();
  const caida = await globalWorker.fetch(salud(), e);
  expect(caida.status).toBe(503);
  expect(await caida.text()).toBe('');
  expect(caida.headers.get('cache-control')).toContain('no-store');
  await e.GLOBAL.exec(esquema);
  await e.GLOBAL.exec(esquema);
  expect((await globalWorker.fetch(salud(), e)).status).toBe(204);
  expect(
    await e.GLOBAL.prepare('SELECT sum(activo) activos FROM piloto_servicios').first('activos'),
  ).toBe(0);
});
it('rechaza un catálogo parcial o ajeno sin revelar su nombre ni el error SQL', async () => {
  const e = await entorno();
  await e.GLOBAL.exec(esquema);
  await e.GLOBAL.exec('DELETE FROM piloto_versiones');
  expect((await globalWorker.fetch(salud(), e)).status).toBe(503);
  await e.GLOBAL.exec(esquema);
  await e.GLOBAL.exec('DROP TABLE piloto_consultas');
  const r = await globalWorker.fetch(salud(), e);
  expect(r.status).toBe(503);
  expect(await r.text()).toBe('');
});

it('detecta la falta de revocación por revisión y preserva la identidad al reparar el esquema', async () => {
  const e = await entorno();
  await e.GLOBAL.exec(esquema);
  const id = crypto.randomUUID();
  await e.GLOBAL.prepare("INSERT INTO piloto_directorio(identidad,pais,usuario) VALUES(?,'VE',?)")
    .bind(id, id)
    .run();
  await e.GLOBAL.exec('DROP TRIGGER piloto_cambia_estado');
  expect((await globalWorker.fetch(salud(), e)).status).toBe(503);
  await e.GLOBAL.exec(esquema);
  await e.GLOBAL.prepare('UPDATE piloto_directorio SET activo=0 WHERE identidad=?').bind(id).run();
  expect(
    await e.GLOBAL.prepare('SELECT revision FROM piloto_directorio WHERE identidad=?')
      .bind(id)
      .first('revision'),
  ).toBe(2);
  expect((await globalWorker.fetch(salud(), e)).status).toBe(204);
});
