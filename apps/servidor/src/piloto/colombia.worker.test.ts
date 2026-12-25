import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { it, expect } from 'vitest';
import { crearBasePruebas } from '../pruebas/d1';
import { sha256 } from '../cripto';
import worker from './colombia.worker';

const ruta = 'https://divoox-co-pruebas.divoox-colombia.workers.dev/datos/ensayo/salud';
const sql = (archivo: string) =>
  readFileSync(new URL('../../../../scripts/' + archivo, import.meta.url), 'utf8');
async function preparar() {
  const CATALOGO = crearBasePruebas(':memory:'),
    MAGDALENA = crearBasePruebas(':memory:');
  await CATALOGO.exec(sql('zonas/santa-marta/catalogo.sql'));
  await CATALOGO.exec(sql('celdas/co-consultas.sql'));
  await MAGDALENA.exec(sql('zonas/santa-marta/magdalena.sql'));
  return {
    CATALOGO,
    MAGDALENA,
    ENTORNO: 'ensayo-20dic',
    ESTADO_CO: await sha256(crypto.randomUUID()),
    SONDA_CO: await sha256(crypto.randomUUID()),
  };
}
it('Colombia exige bases separadas, enlazadas y con registro de consultas', async () => {
  const e = await preparar();
  for (const env of [
    { ...e, MAGDALENA: e.CATALOGO },
    { ...e, CATALOGO: e.MAGDALENA, MAGDALENA: e.CATALOGO },
    { ...e, MAGDALENA: undefined } as unknown as typeof e,
  ]) {
    const r = await worker.fetch(new Request(ruta), env);
    expect(r.status).toBe(503);
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(r.body).toBeNull();
  }
  await e.CATALOGO.exec('DROP TABLE piloto_consultas');
  expect((await worker.fetch(new Request(ruta), e)).status).toBe(503);
});
it('exige catálogo y cobertura coincidentes y vuelve a estar disponible tras recuperar el área', async () => {
  const e = await preparar();
  const salud = async () => (await worker.fetch(new Request(ruta), e)).status;
  await e.MAGDALENA.exec("UPDATE piloto_cobertura SET poligono='[]'");
  expect(await salud()).toBe(503);
  await e.MAGDALENA.exec('DELETE FROM piloto_cobertura;' + sql('zonas/santa-marta/magdalena.sql'));
  expect(await salud()).toBe(204);
  await e.CATALOGO.exec('DELETE FROM piloto_ciudades');
  expect(await salud()).toBe(503);
});
it('atiende 300 sondeos locales en 10 tandas y no registra visitas ni acepta otro dominio', async () => {
  const e = await preparar();
  for (let i = 0; i < 10; i++) {
    const lote = await Promise.all(
      Array.from({ length: 30 }, () => worker.fetch(new Request(ruta), e)),
    );
    expect(lote.filter((r) => r.status === 204)).toHaveLength(30);
  }
  expect(
    (await worker.fetch(new Request(ruta.replace('divoox-co-pruebas', 'otro')), e)).status,
  ).toBe(403);
  expect(await e.CATALOGO.prepare('SELECT count(*) n FROM piloto_consultas').first()).toEqual({
    n: 0,
  });
});
