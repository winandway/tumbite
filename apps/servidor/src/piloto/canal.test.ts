import { it, expect } from 'vitest';
import { sha256 } from '../cripto';
import { crearBasePruebas } from '../pruebas/d1';
import { esquemaPasaporte, pasaportePiloto } from './pasaporte';
import { canalPiloto, esquemaCanal } from './canal';
it('niega servicios ajenos y canal caído, limita intentos concurrentes y audita sin pases ni referencias', async () => {
  const db = crearBasePruebas();
  await db.exec(esquemaPasaporte);
  await db.exec(esquemaCanal);
  let t = 100000;
  const sesion = await sha256('referencia interna de prueba');
  const flujo = pasaportePiloto(
    db,
    async () => ({
      globalId: 'persona-de-ensayo',
      revision: 1,
      pais: 'VE',
      rol: 'cliente',
      vence: 500000,
    }),
    () => t,
  );
  const pase = await flujo.emitir(sesion, 'CO');
  const abrir = canalPiloto(
    db,
    flujo,
    'CO',
    async () => ({ pais: 'CO', sesion }),
    () => t,
  );
  for (const validar of [
    async () => null,
    async () => ({ pais: 'VE' as const, sesion }),
    async () => {
      throw new Error('caída');
    },
  ])
    await expect(canalPiloto(db, flujo, 'CO', validar, () => t)(pase)).rejects.toThrow('Canal');
  await Promise.allSettled(Array.from({ length: 10 }, () => abrir('inválido')));
  await expect(abrir(pase)).rejects.toThrow('Canal');
  t = 120000;
  expect((await abrir(pase)).globalId).toBe('persona-de-ensayo');
  await expect(abrir(pase)).rejects.toThrow();
  const registros = (await db.prepare('SELECT * FROM piloto_auditoria').all()).results;
  expect(registros).toContainEqual({ ventana: 1, servicio: 'CO', resultado: 'limite', total: 3 });
  expect(registros).toContainEqual({ ventana: 2, servicio: 'CO', resultado: 'aceptado', total: 1 });
  for (const secreto of [sesion, pase, 'persona-de-ensayo'])
    expect(JSON.stringify(registros)).not.toContain(secreto);
});
