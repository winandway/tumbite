import { directorioPiloto, esquemaDirectorio } from './directorio';
import { it, expect } from 'vitest';
import { crearBasePruebas } from '../pruebas/d1';
import { sha256 } from '../cripto';
import {
  limpiarPiloto,
  esquemaVisitas,
  visitasPiloto,
  esquemaPasaporte,
  pasaportePiloto,
} from './pasaporte';

async function escenario() {
  const global = crearBasePruebas();
  await global.exec(esquemaPasaporte);
  let t = 100000;
  const huella = await sha256('sesion-sintetica');
  const cuenta = {
    revision: 1,
    globalId: 'cliente-piloto',
    rol: 'cliente',
    pais: 'VE' as const,
    vence: 500000,
  };
  let activa = true;
  const flujo = pasaportePiloto(
    global,
    async (ref) => (ref === huella && activa ? cuenta : null),
    () => t,
  );
  return {
    global,
    flujo,
    huella,
    cuenta,
    revocar: () => {
      activa = false;
    },
    avanzar: (n: number) => {
      t += n;
    },
  };
}
it('canje único, sin exportar el saldo, la sesión ni cambiar la residencia', async () => {
  const { global, flujo, huella, cuenta } = await escenario();
  const pase = await flujo.emitir(huella, 'CO');
  expect(await global.prepare('SELECT huella FROM piloto_pases').first('huella')).toBe(
    await sha256(pase),
  );
  await expect(flujo.canjear(pase, 'VE')).rejects.toThrow();
  const intentos = await Promise.allSettled([flujo.canjear(pase, 'CO'), flujo.canjear(pase, 'CO')]);
  expect(intentos.filter((i) => i.status === 'fulfilled')).toEqual([
    {
      status: 'fulfilled',
      value: { globalId: cuenta.globalId, paisServicio: 'CO', rol: 'cliente' },
    },
  ]);
  expect(cuenta.pais).toBe('VE');
});
it('respeta una sesión cerrada después de emitir', async () => {
  const { flujo, huella, revocar } = await escenario();
  const p = await flujo.emitir(huella, 'CO');
  revocar();
  await expect(flujo.canjear(p, 'CO')).rejects.toThrow();
});
it('vence al minuto o antes si vence el origen', async () => {
  for (const vida of [30000, 60000]) {
    const { flujo, huella, avanzar, cuenta } = await escenario();
    if (vida === 30000) cuenta.vence = 130000;
    const p = await flujo.emitir(huella, 'CO');
    avanzar(vida);
    await expect(flujo.canjear(p, 'CO')).rejects.toThrow();
  }
});
it.each(['admin', 'restaurante', 'repartidor', 'gerente'])('no traslada el rol %s', async (rol) => {
  const { flujo, huella, cuenta } = await escenario();
  cuenta.rol = rol;
  await expect(flujo.emitir(huella, 'CO')).rejects.toThrow();
});
it('rechaza el cambio de titular entre la emisión y el canje', async () => {
  const { flujo, huella, cuenta } = await escenario();
  const p = await flujo.emitir(huella, 'CO');
  cuenta.globalId = 'otro';
  await expect(flujo.canjear(p, 'CO')).rejects.toThrow();
});

it('tres bases aisladas: el cierre real en origen invalida un pase todavía sin canjear', async () => {
  const { mundo } = await import('../pruebas/ayuda');
  const origen = mundo();
  const usuario = await origen.cuenta('cliente');
  const registro = crearBasePruebas();
  const destino = crearBasePruebas();
  await registro.exec(esquemaPasaporte);
  await destino.exec(esquemaVisitas);
  const referencia = await sha256(usuario.token);
  await registro.exec(esquemaDirectorio);
  const { validar, inscribir } = directorioPiloto(registro, origen.DB, 'VE');
  expect(await validar(referencia)).toBeNull();
  const [globalId, segundo] = await Promise.all([inscribir(referencia), inscribir(referencia)]);
  expect(segundo).toBe(globalId);
  expect(await directorioPiloto(registro, origen.DB, 'CO').validar(referencia)).toBeNull();
  const flujo = pasaportePiloto(registro, validar);
  const visitas = visitasPiloto(registro, destino, 'CO', validar);
  const pase = await flujo.emitir(referencia, 'CO');
  const token = await visitas.abrir(pase);
  expect(token).not.toBe(usuario.token);
  await expect(visitas.consultar(token)).resolves.toEqual({
    globalId,
    paisServicio: 'CO',
    rol: 'cliente',
  });
  await expect(visitas.abrir(pase)).rejects.toThrow();
  await expect(visitas.consultar(usuario.token)).rejects.toThrow();
  await expect(visitasPiloto(registro, destino, 'VE', validar).consultar(token)).rejects.toThrow();
  expect(await destino.prepare('SELECT COUNT(*) FROM sesiones').first('COUNT(*)')).toBe(0);
  expect(
    (await origen.llamar('GET', '/datos/cuentas/perfil', undefined, usuario.token)).estado,
  ).toBe(200);
  const otro = await flujo.emitir(referencia, 'CO');
  expect(
    (await origen.llamar('POST', '/datos/cuentas/salir', undefined, usuario.token)).estado,
  ).toBe(200);
  await expect(visitas.consultar(token)).rejects.toThrow();
  await expect(flujo.canjear(otro, 'CO')).rejects.toThrow('Pase no disponible');
  await expect(flujo.emitir(referencia, 'CO')).rejects.toThrow();
});

it('la visita sobrevive al canje, pero exige origen disponible y vence a los quince minutos', async () => {
  let t = 100000;
  const global = crearBasePruebas(),
    local = crearBasePruebas();
  await global.exec(esquemaPasaporte);
  await local.exec(esquemaVisitas);
  let disponible = true;
  const validar = async () => {
    if (!disponible) throw new Error('sin conexión');
    return { revision: 1, globalId: 'prueba', pais: 'CO' as const, rol: 'cliente', vence: 2000000 };
  };
  const registro = pasaportePiloto(global, validar, () => t);
  const visitas = visitasPiloto(global, local, 'VE', validar, () => t);
  const abrir = async () => visitas.abrir(await registro.emitir(await sha256('prueba'), 'VE'));
  const token = await abrir();
  const otro = await abrir();
  await visitas.cerrar(otro);
  await expect(visitas.consultar(otro)).rejects.toThrow();
  t += 60000;
  disponible = false;
  await expect(visitas.consultar(token)).rejects.toThrow();
  disponible = true;
  expect((await visitas.consultar(token)).paisServicio).toBe('VE');
  t += 840000;
  await expect(visitas.consultar(token)).rejects.toThrow();
});

it('la suspensión global corta una visita, incluso si se intenta volver a inscribir la sesión', async () => {
  const { mundo } = await import('../pruebas/ayuda');
  const origen = mundo();
  const u = await origen.cuenta('cliente');
  const ref = await sha256(u.token);
  const global = crearBasePruebas(),
    local = crearBasePruebas();
  await global.exec(esquemaDirectorio);
  await global.exec(esquemaPasaporte);
  await local.exec(esquemaVisitas);
  const directorio = directorioPiloto(global, origen.DB, 'VE');
  const id = await directorio.inscribir(ref);
  const flujo = pasaportePiloto(global, directorio.validar);
  const visitas = visitasPiloto(global, local, 'CO', directorio.validar);
  const token = await visitas.abrir(await flujo.emitir(ref, 'CO'));
  expect((await visitas.consultar(token)).globalId).toBe(id);
  await global.prepare('UPDATE piloto_directorio SET activo=0 WHERE identidad=?').bind(id).run();
  await expect(visitas.consultar(token)).rejects.toThrow();
  await expect(directorio.inscribir(ref)).rejects.toThrow();
  await expect(flujo.emitir(ref, 'CO')).rejects.toThrow();
});

it('limita emisiones concurrentes por identidad, incluso tras canje', async () => {
  const { flujo, huella, avanzar } = await escenario();
  const resultados = await Promise.allSettled(
    Array.from({ length: 8 }, () => flujo.emitir(huella, 'CO')),
  );
  const pases = resultados.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  expect(pases).toHaveLength(3);
  await flujo.canjear(pases[0]!, 'CO');
  await expect(flujo.emitir(huella, 'CO')).rejects.toThrow();
  avanzar(60000);
  expect(await flujo.emitir(huella, 'CO')).toHaveLength(43);
});

it('limpia pases vencidos sin invalidar visitas activas y admite repetir la limpieza', async () => {
  const { global, flujo, huella, cuenta } = await escenario();
  const local = crearBasePruebas();
  await local.exec(esquemaVisitas);
  let t = 100000;
  cuenta.vence = 2000000;
  const visitas = visitasPiloto(
    global,
    local,
    'CO',
    async () => cuenta,
    () => t,
  );
  const token = await visitas.abrir(await flujo.emitir(huella, 'CO'));
  await flujo.emitir(huella, 'CO');
  t += 60000;
  expect(await limpiarPiloto(global, local, t)).toEqual({ pases: 1, visitas: 0 });
  expect((await visitas.consultar(token)).globalId).toBe(cuenta.globalId);
  t += 900000;
  expect(await limpiarPiloto(global, local, t)).toEqual({ pases: 1, visitas: 1 });
  expect(await limpiarPiloto(global, local, t)).toEqual({ pases: 0, visitas: 0 });
  await expect(visitas.consultar(token)).rejects.toThrow();
});

it.each(['VE', 'CO'] as const)(
  'reactivar %s no recupera pases ni visitas anteriores',
  async (pais) => {
    const { mundo } = await import('../pruebas/ayuda');
    const origen = mundo(),
      global = crearBasePruebas(),
      local = crearBasePruebas();
    const destino = pais === 'VE' ? 'CO' : 'VE';
    const usuario = await origen.cuenta('cliente');
    const ref = await sha256(usuario.token);
    await global.exec(esquemaDirectorio);
    await global.exec(esquemaPasaporte);
    await local.exec(esquemaVisitas);
    const dir = directorioPiloto(global, origen.DB, pais);
    const identidad = await dir.inscribir(ref);
    const flujo = pasaportePiloto(global, dir.validar);
    const visitas = visitasPiloto(global, local, destino, dir.validar);
    const anterior = await visitas.abrir(await flujo.emitir(ref, destino));
    const pendiente = await flujo.emitir(ref, destino);
    for (const activo of [0, 1])
      await global
        .prepare('UPDATE piloto_directorio SET activo=? WHERE identidad=?')
        .bind(activo, identidad)
        .run();
    await expect(visitas.consultar(anterior)).rejects.toThrow();
    await expect(visitas.abrir(pendiente)).rejects.toThrow();
    const nueva = await visitas.abrir(await flujo.emitir(ref, destino));
    expect((await visitas.consultar(nueva)).globalId).toBe(identidad);
    await expect(dir.cerrarVisitas('invalida')).rejects.toThrow();
    await dir.cerrarVisitas(ref);
    await expect(visitas.consultar(nueva)).rejects.toThrow();
    expect((await dir.validar(ref))?.globalId).toBe(identidad);
  },
);
