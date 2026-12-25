import { it, expect, vi } from 'vitest';
import { sha256 } from '../cripto';
import { crearBasePruebas } from '../pruebas/d1';
import { esquemaCanal } from './canal';
import { esquemaPasaporte, pasaportePiloto } from './pasaporte';
import { emisorPiloto, receptorPiloto } from './transporte';

async function escenario() {
  const global = crearBasePruebas();
  await global.exec(esquemaCanal);
  await global.exec(esquemaPasaporte);
  const ref = await sha256('sesion interna');
  const claves = { VE: await sha256(crypto.randomUUID()), CO: await sha256(crypto.randomUUID()) };
  const flujo = pasaportePiloto(global, async () => ({
    revision: 1,
    rol: 'cliente',
    globalId: 'ensayo',
    pais: 'VE',
    vence: Date.now() + 120000,
  }));
  const recibir = receptorPiloto(global, flujo, 'CO', claves);
  const pase = await flujo.emitir(ref, 'CO');
  return { global, ref, claves, flujo, recibir, pase };
}
it('no acepta otro país, otra llave, otra sesión ni otro pase, y solo admite un canje concurrente', async () => {
  const { global, ref, claves, flujo, recibir, pase } = await escenario();
  expect(() => receptorPiloto(global, flujo, 'CO', { VE: claves.VE, CO: claves.VE })).toThrow();
  expect(() => emisorPiloto('CO', '', ref, recibir)).toThrow();
  for (const abrir of [
    emisorPiloto('VE', claves.VE, ref, recibir),
    emisorPiloto('CO', claves.VE, ref, recibir),
    emisorPiloto('CO', claves.CO, await sha256('otra'), recibir),
    emisorPiloto('CO', claves.CO, ref, (s) => recibir({ ...s, pase: 'a'.repeat(43) })),
  ]) {
    await expect(abrir(pase)).rejects.toThrow('Canal');
  }
  await emisorPiloto('CO', claves.CO, ref, async (s) => {
    const r = await Promise.allSettled([recibir(s), recibir(s)]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    await expect(recibir(s)).rejects.toThrow('Canal');
    return { globalId: 'ensayo', paisServicio: 'CO', rol: 'cliente' };
  })(pase);
});
it('rechaza un comprobante vencido sin consumir el pase aún vigente', async () => {
  const { ref, claves, recibir, pase } = await escenario();
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    await emisorPiloto('CO', claves.CO, ref, async (s) => {
      vi.setSystemTime(Date.now() + 31000);
      await expect(recibir(s)).rejects.toThrow('Canal');
      return emisorPiloto('CO', claves.CO, ref, recibir)(pase);
    })(pase);
  } finally {
    vi.useRealTimers();
  }
});
