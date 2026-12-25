import {
  enlaceEstado,
  servicioEstado,
  consultaFirmada,
  recibirConsulta,
  esquemaEstado,
} from './estado';
import { esquemaCanal } from './canal';
import { emisorPiloto, receptorPiloto } from './transporte';
import { aE164 } from '../../../../packages/compartido/src/pais/telefono';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { it, expect } from 'vitest';
import { crearBasePruebas } from '../pruebas/d1';
import { mundo } from '../pruebas/ayuda';
import { sha256 } from '../cripto';
import { directorioPiloto, esquemaDirectorio } from './directorio';
import {
  esquemaPasaporte,
  esquemaVisitas,
  pasaportePiloto,
  visitasEnDestino,
  estadoEnGlobal,
} from './pasaporte';
import { pilotoColombia, selectorColombia } from './colombia';

it('cliente de Venezuela consulta Santa Marta sin mover dinero, con rechazo de otros destinos y cierre en origen', async () => {
  const ve = mundo(),
    global = crearBasePruebas(),
    co = crearBasePruebas(),
    mag = crearBasePruebas();
  const usuario = await ve.cuenta('cliente');
  const ref = await sha256(usuario.token);
  await global.exec(esquemaDirectorio);
  await global.exec(esquemaPasaporte);
  await co.exec(esquemaVisitas);
  await co.exec(
    readFileSync(
      new URL('../../../../scripts/zonas/santa-marta/catalogo.sql', import.meta.url),
      'utf8',
    ),
  );
  await mag.exec(
    readFileSync(
      new URL('../../../../scripts/zonas/santa-marta/magdalena.sql', import.meta.url),
      'utf8',
    ),
  );
  const dir = directorioPiloto(global, ve.DB, 'VE');
  const local = await ve.cuenta('restaurante');
  await ve.DB.prepare("UPDATE usuarios SET zona_id='VE-CAR-VALENCIA' WHERE id=?")
    .bind(usuario.id)
    .run();
  await ve.DB.prepare(
    "INSERT INTO restaurantes(id,dueno_id,nombre,zona_id) VALUES ('piloto',?,'Ensayo','VE-CAR-VALENCIA')",
  )
    .bind(local.id)
    .run();
  await ve.DB.prepare(
    `INSERT INTO pedidos (id,cliente_id,restaurante_id,estado,lineas_json,subtotal,envio,servicio,cargo_pequeno,propina,total,comision,pago_restaurante,pago_repartidor,complemento,ganancia,plan,direccion,zona_id)
  VALUES ('anterior',?,'piloto','entregado','[]',100,0,0,0,0,100,0,0,0,0,0,'inicial','Ensayo','VE-CAR-VALENCIA')`,
  )
    .bind(usuario.id)
    .run();
  await ve.DB.prepare(
    "INSERT INTO libro(id,cuenta_id,bolsillo,pais,moneda,monto,concepto) VALUES('ensayo',?,'prepago','VE','USD',1234,'carga')",
  )
    .bind(usuario.id)
    .run();
  const identidad = await dir.inscribir(ref);
  await global.exec(esquemaCanal);
  const claves = { VE: await sha256(crypto.randomUUID()), CO: await sha256(crypto.randomUUID()) };
  const canal = emisorPiloto(
    'CO',
    claves.CO,
    ref,
    receptorPiloto(global, pasaportePiloto(global, dir.validar), 'CO', claves),
  );
  await global.exec(esquemaEstado);
  const receptorEstado = recibirConsulta(
    global,
    'CO',
    claves,
    estadoEnGlobal(global, 'CO', dir.validar),
  );
  const visitas = visitasEnDestino(
    co,
    'CO',
    canal,
    consultaFirmada('CO', claves.CO, ref, enlaceEstado(servicioEstado(receptorEstado))),
  );
  const token = await visitas.abrir(await pasaportePiloto(global, dir.validar).emitir(ref, 'CO'));
  const consultar = pilotoColombia(co, mag, visitas);
  const centro = [11.24348, -74.20835] as const;
  const seleccion = {
    pais: 'CO',
    departamento: '47',
    ciudad: '47001',
    lat: centro[0],
    lng: centro[1],
  };
  await expect(selectorColombia(consultar)(token, seleccion)).rejects.toThrow('Destino');
  const elegir = selectorColombia(consultar, true);
  for (const cambio of [{ pais: 'VE' }, { departamento: '11' }, { ciudad: '11001' }, { lat: NaN }])
    await expect(elegir(token, { ...seleccion, ...cambio })).rejects.toThrow();
  expect(await elegir(token, seleccion)).toMatchObject({ aceptaPedidos: false, moneda: 'COP' });
  expect(await consultar(token, '47001', ...centro)).toMatchObject({
    paisServicio: 'CO',
    departamento: 'Magdalena',
    moneda: 'COP',
    zonaHoraria: 'America/Bogota',
    dentroDelBorrador: true,
    aceptaPedidos: false,
  });
  expect((await consultar(token, '47001', 10.16, -68)).dentroDelBorrador).toBe(false);
  await expect(consultar(token, '11001', ...centro)).rejects.toThrow();
  await expect(pilotoColombia(co, undefined, visitas)(token, '47001', ...centro)).rejects.toThrow();
  await expect(pilotoColombia(co, co, visitas)(token, '47001', ...centro)).rejects.toThrow();
  for (const db of [co, mag])
    expect(await db.prepare('SELECT COUNT(*) n FROM libro').first('n')).toBe(0);
  expect(aE164('300 123 4567', 'CO')).toBe('+573001234567');
  expect(aE164('123', 'CO')).toBeNull();
  await expect(consultar(token, '47001', NaN, NaN)).rejects.toThrow('Coordenadas');
  expect((await visitas.consultar(token)).globalId).toBe(identidad);
  expect((await dir.validar(ref))?.globalId).toBe(identidad);
  expect(
    await ve.DB.prepare('SELECT zona_id FROM usuarios WHERE id=?')
      .bind(usuario.id)
      .first('zona_id'),
  ).toBe('VE-CAR-VALENCIA');
  expect(
    await ve.DB.prepare('SELECT id,estado FROM pedidos WHERE cliente_id=?')
      .bind(usuario.id)
      .first(),
  ).toEqual({ id: 'anterior', estado: 'entregado' });
  expect(
    await ve.DB.prepare('SELECT monto,moneda FROM libro WHERE cuenta_id=?')
      .bind(usuario.id)
      .first(),
  ).toEqual({ monto: 1234, moneda: 'USD' });
  for (const db of [co, mag])
    expect(await db.prepare('SELECT COUNT(*) n FROM pedidos').first('n')).toBe(0);
  await co.prepare("UPDATE piloto_ciudades SET nombre='Otra'").run();
  await expect(consultar(token, '47001', ...centro)).rejects.toThrow('Catálogo incompatible');
  await co.prepare("UPDATE piloto_ciudades SET nombre='Santa Marta'").run();
  const otra = await visitas.abrir(await pasaportePiloto(global, dir.validar).emitir(ref, 'CO'));
  let lecturas = 0;
  const tardia = pilotoColombia(co, mag, {
    ...visitas,
    consultar: async (t) => {
      const resultado = await visitas.consultar(t);
      if (++lecturas === 1) await visitas.cerrar(t);
      return resultado;
    },
  });
  await expect(tardia(otra, '47001', ...centro)).rejects.toThrow('Pase no disponible');
  await mag.prepare("UPDATE piloto_cobertura SET poligono='[]'").run();
  await expect(consultar(token, '47001', ...centro)).rejects.toThrow('Área sin validar');
  await ve.llamar('POST', '/datos/cuentas/salir', undefined, usuario.token);
  await expect(consultar(token, '47001', ...centro)).rejects.toThrow('Pase no disponible');
});
