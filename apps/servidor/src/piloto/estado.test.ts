import { it, expect, vi } from 'vitest';
import { crearBasePruebas } from '../pruebas/d1';
import { sha256 } from '../cripto';
import {
  enlaceEstado,
  servicioEstado,
  consultaFirmada,
  recibirConsulta,
  esquemaEstado,
  limpiarConsultas,
} from './estado';
import {
  estadoEnGlobal,
  esquemaPasaporte,
  pasaportePiloto,
  esquemaVisitas,
  visitasEnDestino,
} from './pasaporte';

async function escenario() {
  const global = crearBasePruebas(),
    local = crearBasePruebas();
  await global.exec(esquemaPasaporte);
  await global.exec(esquemaEstado);
  await local.exec(esquemaVisitas);
  const ref = await sha256(crypto.randomUUID()),
    claves = { CO: await sha256(crypto.randomUUID()), VE: await sha256(crypto.randomUUID()) };
  const validar = async () => ({
    globalId: 'prueba',
    pais: 'VE' as const,
    rol: 'cliente',
    revision: 1,
    vence: Date.now() + 100000,
  });
  const flujo = pasaportePiloto(global, validar);
  const estado = estadoEnGlobal(global, 'CO', validar);
  const receptor = recibirConsulta(global, 'CO', claves, estado);
  const pase = await flujo.emitir(ref, 'CO');
  const canjear = (p: string) => flujo.canjear(p, 'CO', ref);
  return { global, local, ref, claves, receptor, pase, canjear };
}
it('separa servicio, sesión y operación, y admite una sola copia simultánea', async () => {
  const { global, ref, claves, receptor, pase, canjear } = await escenario();
  await canjear(pase);
  const h = await sha256(pase);
  for (const f of [
    consultaFirmada('VE', claves.VE, ref, receptor),
    consultaFirmada('CO', claves.VE, ref, receptor),
    consultaFirmada('CO', claves.CO, await sha256('otra'), receptor),
  ])
    await expect(f(h)).rejects.toThrow();
  let prueba = '';
  const r = await consultaFirmada('CO', claves.CO, ref, async (s) => {
    prueba = s;
    const intentos = await Promise.allSettled([receptor(s), receptor(s)]);
    expect(intentos.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    const uno = intentos.find((x) => x.status === 'fulfilled');
    if (!uno) throw Error();
    return uno.value;
  })(h);
  expect(r).toEqual({ globalId: 'prueba', rol: 'cliente', paisServicio: 'CO' });
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(Date.now() + 31000);
    expect((await limpiarConsultas(global)).meta.changes).toBe(2);
    await expect(receptor(prueba)).rejects.toThrow();
  } finally {
    vi.useRealTimers();
  }
});
it('el cierre local durante la consulta invalida la respuesta', async () => {
  const { local, ref, claves, receptor, pase, canjear } = await escenario();
  let token = '';
  const consulta = consultaFirmada('CO', claves.CO, ref, async (s) => {
    const r = await receptor(s);
    await visitas.cerrar(token);
    return r;
  });
  const visitas = visitasEnDestino(local, 'CO', canjear, consulta);
  token = await visitas.abrir(pase);
  await expect(visitas.consultar(token)).rejects.toThrow();
});
it('no admite redirecciones ni respuestas reutilizables y cancela la espera a los tres segundos', async () => {
  const preparar = servicioEstado(async () => {
    throw new Error('privado');
  });
  const sinPermiso = await preparar(
    new Request('https://global.invalid/datos/ensayo/estado', { method: 'POST' }),
  );
  expect(sinPermiso.status).toBe(401);
  expect(await sinPermiso.text()).toBe('');
  for (const respuesta of [
    Response.redirect('https://otro.invalid'),
    Response.json({ globalId: 'otro', paisServicio: 'CO', rol: 'cliente' }),
  ]) {
    await expect(enlaceEstado(async () => respuesta)('ficticio')).rejects.toThrow(
      'Pase no disponible',
    );
  }
  vi.useFakeTimers();
  try {
    let cancelada = false;
    const lento = enlaceEstado(
      (req) =>
        new Promise<Response>(() => {
          req.signal.addEventListener('abort', () => {
            cancelada = true;
          });
        }),
    );
    const ver = expect(lento('ficticio')).rejects.toThrow('Pase no disponible');
    await vi.advanceTimersByTimeAsync(3000);
    await ver;
    expect(cancelada).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});
