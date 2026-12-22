import { it, expect } from 'vitest';
import { mundo } from './pruebas/agentesMundo';
import { abrirPedido } from './pedidosReemplazo';
it('C-FICHA-ZONA busca sin acentos, explica la pausa, separa el retiro y respeta la revocación', async () => {
  const m = await mundo();
  const a = await m.agente();
  const c = await m.conductor('Conductor Ágil', 165);
  const buscar = () => m.como(a.cookie, 'POST', 'drivers/search', { texto: 'agil' });
  expect((await buscar()).datos.personas).toEqual([expect.objectContaining({ id: c.id })]);
  await abrirPedido(m.DB, {
    conductorId: c.id,
    clave: 'foto_frente',
    motivo: 'Envía el frente',
    bloquear: true,
    actorId: m.e.admin.id,
  });
  const ruta = 'drivers/' + c.id + '/case';
  const r = await m.como(a.cookie, 'GET', ruta);
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  expect(r.datos.pedidos).toMatchObject([{ clave: 'foto_frente', bloquea: true }]);
  expect(r.datos.pago).toMatchObject({ estado: 'solicitar' });
  expect(JSON.stringify(r.datos)).not.toMatch(/\/datos\/admin|identificador|cedula_numero/);
  expect((await m.como(a.cookie, 'GET', 'drivers/inexistente/case')).estado).toBe(404);
  expect((await m.como(a.cookie, 'GET', 'admin/kyc/' + c.id + '/foto/selfie')).estado).toBe(403);
  for (const permiso of ['ficha.pago', 'ficha.estado']) {
    expect(
      (
        await m.admin('PUT', 'permisos-gerentes', {
          tipo: 'gerente',
          id: a.id,
          permiso,
          activo: false,
        })
      ).estado,
    ).toBe(200);
    expect((await m.como(a.cookie, 'GET', ruta)).datos.pago).toBeUndefined();
  }
  expect((await buscar()).estado).toBe(403);
});
it('encuentra al conductor por celular, cédula y código sin devolver su cédula', async () => {
  const m = await mundo();
  const a = await m.agente();
  const c = await m.conductor('Registro local');
  await m.DB.prepare("INSERT INTO datos_documento(usuario_id,numero) VALUES (?,'V-00000000')")
    .bind(c.id)
    .run();
  await m.DB.prepare("UPDATE repartidores SET codigo='AB1234' WHERE usuario_id=?").bind(c.id).run();
  for (const texto of [c.telefono, '00000000', 'ab1234']) {
    const r = await m.como(a.cookie, 'POST', 'drivers/search', { texto });
    expect(r.datos.personas).toMatchObject([{ id: c.id }]);
    expect(JSON.stringify(r.datos)).not.toContain('00000000');
  }
});
it('busca en toda la ciudad incluso después de las primeras doscientas personas', async () => {
  const m = await mundo();
  const a = await m.agente();
  const c = await m.conductor('Zona último');
  await m.DB.prepare(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<200)
INSERT INTO usuarios(id,nombre,correo,rol,clave_hash,zona_id)
SELECT 'fila-'||i,'Zona anterior '||i,'fila'||i||'@example.invalid','repartidor','-',zona_id FROM n,repartidores WHERE usuario_id=?`,
  )
    .bind(c.id)
    .run();
  const r = await m.como(a.cookie, 'POST', 'drivers/search', { texto: 'zona', desde: 200 });
  expect(r.datos.personas).toMatchObject([{ id: c.id }]);
});
it('busca cuentas locales con pistas del panel y protege los datos y la zona', async () => {
  const m = await mundo();
  const a = await m.agente();
  const c = await m.conductor('Ágil Local');
  const cliente = await m.e.m.cuenta('cliente', 'Ágil Cliente');
  const otro = await m.e.m.cuenta('cliente', 'Ágil Externo');
  const buscar = async (texto: string) =>
    (await m.como(a.cookie, 'POST', 'drivers/search', { texto, cuentas: true })).datos.personas;
  await m.DB.prepare(
    "UPDATE usuarios SET zona_id=(SELECT zona_id FROM agentes WHERE id=?),telefono='0000007890', correo='local@example.invalid' WHERE id=?",
  )
    .bind(a.id, cliente.id)
    .run();
  await m.DB.prepare("UPDATE usuarios SET zona_id='otra' WHERE id=?").bind(otro.id).run();
  const personas = await buscar('agil');
  expect(personas).toHaveLength(2);
  expect(personas).toContainEqual(expect.objectContaining({ id: cliente.id, rol: 'cliente' }));
  expect(personas).toContainEqual(expect.objectContaining({ id: c.id, rol: 'repartidor' }));
  expect(JSON.stringify(personas)).not.toContain('0000007890');
  for (const texto of ['tel:7890', 'id:' + cliente.id, 'correo:local@example.invalid']) {
    expect(await buscar(texto)).toMatchObject([{ id: cliente.id }]);
  }
  expect(await buscar('id:' + otro.id)).toEqual([]);
  expect((await m.como(a.cookie, 'GET', 'drivers/' + cliente.id + '/case')).estado).toBe(404);
});
