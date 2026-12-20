import {
  enlaceEstado,
  servicioEstado,
  consultaFirmada,
  recibirConsulta,
  esquemaEstado,
} from './estado';
import { esquemaCanal } from './canal';
import { emisorPiloto, receptorPiloto } from './transporte';
import { it, expect } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { crearBasePruebas } from '../pruebas/d1';
import { sha256 } from '../cripto';
import { anotarLibro, saldoLibro } from '../internacional/libro';
import { directorioPiloto, esquemaDirectorio } from './directorio';
import {
  esquemaVisitas,
  esquemaPasaporte,
  pasaportePiloto,
  visitasEnDestino,
  estadoEnGlobal,
} from './pasaporte';

it.each(['VE', 'CO'] as const)(
  'origen %s, operación de ensayo local, caída global, revocación y regreso',
  async (pais) => {
    const destino = pais === 'VE' ? 'CO' : 'VE';
    const moneda = pais === 'VE' ? 'USD' : 'COP';
    const divisa = destino === 'CO' ? 'COP' : 'USD';
    const origen = mundo(),
      global = crearBasePruebas(),
      local = crearBasePruebas();
    await global.exec(esquemaDirectorio);
    await global.exec(esquemaPasaporte);
    await local.exec(esquemaVisitas);
    const u = await origen.cuenta('cliente');
    const ref = await sha256(u.token);
    const directorio = directorioPiloto(global, origen.DB, pais);
    const id = await directorio.inscribir(ref);
    expect(await directorio.inscribir(ref)).toBe(id);
    const flujo = pasaportePiloto(global, directorio.validar);
    await global.exec(esquemaCanal);
    const claves = { VE: await sha256(crypto.randomUUID()), CO: await sha256(crypto.randomUUID()) };
    const canjear = emisorPiloto(
      destino,
      claves[destino],
      ref,
      receptorPiloto(global, flujo, destino, claves),
    );
    await global.exec(esquemaEstado);
    const receptorEstado = recibirConsulta(
      global,
      destino,
      claves,
      estadoEnGlobal(global, destino, directorio.validar),
    );
    const visitas = visitasEnDestino(
      local,
      destino,
      canjear,
      consultaFirmada(destino, claves[destino], ref, enlaceEstado(servicioEstado(receptorEstado))),
    );
    const abrir = async () => visitas.abrir(await flujo.emitir(ref, destino));
    const a = await abrir(),
      b = await abrir(),
      pendiente = await flujo.emitir(ref, destino);
    expect((await visitas.consultar(a)).globalId).toBe(id);
    const cuenta = { cuentaId: id, bolsillo: 'prepago' as const, concepto: 'ensayo' };
    await anotarLibro(origen.DB, { ...cuenta, pais, moneda, monto: 200, referencia: 'inicio' });
    const importe = destino === 'CO' ? 10000 : 100;
    const movimiento = { ...cuenta, pais: destino, moneda: divisa };
    await anotarLibro(local, { ...movimiento, monto: importe, referencia: 'carga' });
    await anotarLibro(local, { ...movimiento, monto: -importe, referencia: 'uso' });
    expect(await saldoLibro(local, id, 'prepago', destino, divisa)).toBe(0);
    await anotarLibro(local, { ...movimiento, monto: importe, referencia: 'cancelacion' });
    expect(await saldoLibro(local, id, 'prepago', destino, divisa)).toBe(importe);
    expect(await saldoLibro(local, id, 'prepago', pais, moneda)).toBe(0);
    const perfil = () => origen.llamar('GET', '/datos/cuentas/perfil', undefined, u.token);
    await global.exec('ALTER TABLE piloto_pases RENAME TO fuera_de_servicio');
    await expect(visitas.consultar(a)).rejects.toThrow();
    expect((await perfil()).estado).toBe(200);
    await global.exec('ALTER TABLE fuera_de_servicio RENAME TO piloto_pases');
    await expect(directorioPiloto(global, origen.DB, destino).cerrarVisitas(ref)).rejects.toThrow();
    expect((await visitas.consultar(a)).globalId).toBe(id);
    await directorio.cerrarVisitas(ref);
    await directorio.cerrarVisitas(ref);
    for (const token of [a, b]) await expect(visitas.consultar(token)).rejects.toThrow();
    await expect(visitas.abrir(pendiente)).rejects.toThrow();
    expect((await perfil()).estado).toBe(200);
    expect(await saldoLibro(origen.DB, id, 'prepago', pais, moneda)).toBe(200);
    expect(await saldoLibro(origen.DB, id, 'prepago', destino, divisa)).toBe(0);
  },
);
