import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { escribirMetodoPago } from './metodosPagoZona';

/**
 * C-METODOS-PAGO-POR-ZONA (26 dic 2026, Richard por Gerencia) — todos los países. Una ciudad puede
 * apagar una forma de pago de su país para los viajes: lo apagado no se ofrece al cotizar ni se acepta
 * al pedir; nunca queda sin ninguna; no puede sumar una que su país no tiene; y otra ciudad no cambia.
 */
const ZONA = 'US-FL-MIAMI';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const TARIFA = { base: 300, porKm: 120, porMinuto: 25, minimo: 800 };

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Pasajera');
  for (const [ruta, cuerpo] of [
    ['/datos/admin/servicios/carro', { estado: 'disponible' }],
    [`/datos/admin/servicios/carro/zonas/${ZONA}`, { estado: 'disponible' }],
  ] as const)
    expect((await m.llamar('PUT', ruta, cuerpo, admin.token)).estado).toBe(200);
  expect(
    (
      await m.llamar(
        'POST',
        '/datos/admin/viajes/tarifas',
        { servicio: 'carro', zona: ZONA, tarifa: TARIFA, motivo: 'Tarifa de prueba' },
        admin.token,
      )
    ).estado,
  ).toBeLessThan(300);
  await conductorDeMoto(m, ORIGEN, ZONA, 'carro');
  const cotizar = async () =>
    (
      await m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
        cliente.token,
      )
    ).datos.cotizacion as {
      id: string;
      metodosPago: string[];
      disponibles: Record<string, boolean>;
    };
  const poner = (metodo: string, activo: boolean, zona = ZONA) =>
    m.llamar('PUT', `/datos/admin/zonas/${zona}/metodos-pago`, { metodo, activo }, admin.token);
  return { m, admin, cliente, cotizar, poner };
}

describe('C-METODOS-PAGO-POR-ZONA', () => {
  it('sin tocar nada, la ciudad cobra como su país', async () => {
    const { m, admin, cotizar } = await escenario();
    expect((await cotizar()).metodosPago).toEqual(['efectivo', 'tarjeta']);
    const v = await m.llamar(
      'GET',
      `/datos/admin/zonas/${ZONA}/metodos-pago`,
      undefined,
      admin.token,
    );
    expect(v.datos.metodos).toEqual([
      { metodo: 'efectivo', activo: true },
      { metodo: 'tarjeta', activo: true },
    ]);
  });

  it('con la tarjeta apagada en la ciudad, no se ofrece al cotizar ni se acepta al pedir; el efectivo sigue', async () => {
    const { m, cliente, cotizar, poner } = await escenario();
    const r = await poner('tarjeta', false);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.metodos).toEqual([
      { metodo: 'efectivo', activo: true },
      { metodo: 'tarjeta', activo: false },
    ]);
    const cot = await cotizar();
    expect(cot.metodosPago).toEqual(['efectivo']);
    expect(Object.keys(cot.disponibles)).toEqual(['efectivo']);
    const conTarjeta = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'tarjeta' },
      cliente.token,
    );
    expect(conTarjeta.estado).toBe(422);
    expect(conTarjeta.datos).toMatchObject({
      campo: 'metodoPago',
    });
    const enEfectivo = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo' },
      cliente.token,
    );
    expect(enEfectivo.estado, JSON.stringify(enEfectivo.datos)).toBe(201);
  });

  it('nunca queda sin ninguna, no suma una que su país no tiene, y se vuelve a encender', async () => {
    const { m, admin, cotizar, poner } = await escenario();
    expect((await poner('tarjeta', false)).estado).toBe(200);
    expect((await poner('efectivo', false)).estado).toBe(409);
    // Sin carrera: la sentencia misma se niega, sin pasar por la comprobación previa de la ruta
    // (como llegaría el segundo de dos apagados a la vez), y no deja anotación de algo que no pasó.
    const zona = { id: ZONA, pais: 'US' };
    expect(await escribirMetodoPago(m.DB, zona, 'efectivo', false, admin.id, true)).toBe(false);
    const apagadas = await m.DB.prepare(
      'SELECT COUNT(*) AS n FROM metodos_pago_zona WHERE zona_id = ? AND activo = 0',
    )
      .bind(ZONA)
      .first<{ n: number }>();
    expect(apagadas?.n).toBe(1);
    expect((await poner('pago_movil', true)).estado).toBe(422);
    expect((await poner('no_existe', true)).estado).toBe(422);
    expect((await poner('tarjeta', false, 'NO-EXISTE')).estado).toBe(404);
    expect((await cotizar()).metodosPago).toEqual(['efectivo']);
    expect((await poner('tarjeta', true)).estado).toBe(200);
    expect((await cotizar()).metodosPago).toEqual(['efectivo', 'tarjeta']);
    const rastro = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'zona.metodo_pago' AND objeto = ?",
    )
      .bind(ZONA)
      .first<{ n: number }>();
    expect(rastro?.n).toBe(2);
  });

  it('solo el equipo lo mueve', async () => {
    const { m, cliente } = await escenario();
    const r = await m.llamar(
      'PUT',
      `/datos/admin/zonas/${ZONA}/metodos-pago`,
      { metodo: 'tarjeta', activo: false },
      cliente.token,
    );
    expect(r.estado).toBe(403);
  });
});
