import { describe, expect, it } from 'vitest';
import { esquemaPaqueteEnvio } from '@tumbite/compartido';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';

/**
 * C-ENVIO-A-NOMBRE-DE (17 dic 2026, todos los países · servidor, cliente y Driver): al buscar una
 * compra ya pagada, el conductor llega a la tienda y dice «vengo a buscar la lámpara de María
 * Molina». Por eso el envío guarda el nombre y apellido de la persona a cuyo nombre está la compra
 * y Driver se lo enseña en la recogida. Estándar: DoorDash Drive («pickup name») y Uber Connect.
 */
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Tienda de lámparas' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Casa del cliente' };
const TARIFA = { base: 200, porKm: 90, porMinuto: 10, minimo: 600, valorMaximo: 10_000 };
const PAQUETE = {
  descripcion: 'Una lámpara de mesa',
  valorDeclarado: 5_000,
  destinatario: { nombre: 'Lucía Destino', telefono: '3055550177' },
  sinProhibidos: true,
};

describe('C-ENVIO-A-NOMBRE-DE', () => {
  it('el esquema acepta el nombre de la compra y exige que sea un nombre de verdad', () => {
    expect(esquemaPaqueteEnvio.safeParse({ ...PAQUETE, aNombreDe: 'María Molina' }).success).toBe(
      true,
    );
    expect(esquemaPaqueteEnvio.safeParse({ ...PAQUETE, aNombreDe: 'M' }).success).toBe(false);
    // Las apps viejas no lo mandan: no se rompen.
    expect(esquemaPaqueteEnvio.safeParse(PAQUETE).success).toBe(true);
  });

  it('se guarda y Driver lo recibe en la recogida', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const cliente = await m.cuenta('cliente', 'Paula Remitente');
    await m.llamar('PUT', '/datos/admin/servicios/envios', { estado: 'disponible' }, admin.token);
    await m.llamar(
      'PUT',
      '/datos/admin/servicios/envios/zonas/US-FL-MIAMI',
      { estado: 'disponible' },
      admin.token,
    );
    await m.llamar(
      'POST',
      '/datos/admin/viajes/tarifas',
      { servicio: 'envios', zona: 'US-FL-MIAMI', tarifa: TARIFA, motivo: 'Tarifa de prueba' },
      admin.token,
    );
    const cond = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'envios');
    const cot = (
      await m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio: 'envios', origen: ORIGEN, destino: DESTINO },
        cliente.token,
      )
    ).datos.cotizacion;
    const r = await m.llamar(
      'POST',
      '/datos/viajes',
      {
        cotizacionId: cot.id,
        metodoPago: 'efectivo',
        paquete: { ...PAQUETE, aNombreDe: '  María Molina ' },
      },
      cliente.token,
    );
    expect(r.estado).toBe(201);
    const id = r.datos.viaje.id as string;
    expect(await cond.paso(id, 'aceptar')).toBe(200);
    const actual = (
      await m.llamar('GET', '/datos/conductor/operaciones/actual', undefined, cond.token)
    ).datos.operacion;
    expect(actual.paquete_a_nombre_de).toBe('María Molina');
    expect(actual.paquete_destinatario).toBe('Lucía Destino');
  });
});
