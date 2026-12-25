import { describe, expect, it } from 'vitest';
import { CASA, mundoPago } from '../pruebas/pagoComidaVe';

/**
 * C-CUPON-COMIDA (25 dic 2026) — Venezuela (pago directo al restaurante). El cupón de comida paga la
 * COMIDA, que Divoox ya le compró al restaurante: al cliente no se le pide pago móvil, el
 * restaurante ve «pagado por Divoox» y el cliente solo le paga la carrera al repartidor. Antes, un
 * regalo dejaba el total del cliente en cero y aun así le pedía pagarle la comida al restaurante.
 */
async function mundo() {
  const m = await mundoPago();
  const lote = await m.e.m.llamar(
    'POST',
    '/datos/admin/cupones-comida',
    { restauranteId: m.r.rid, valor: 900, cantidad: 3, nota: 'Prueba piloto' },
    m.e.admin.token,
  );
  expect(lote.estado).toBe(201);
  const codigos = lote.datos.codigos as string[];
  const pedir = (cupon: string, cantidad = 2) =>
    m.e.m.llamar(
      'POST',
      '/datos/pedidos',
      {
        restauranteId: m.r.rid,
        lineas: [{ platoId: m.r.platoId, cantidad }],
        propinaCentavos: 0,
        direccion: 'Calle de ejemplo 1',
        ...CASA,
        metodoPago: 'efectivo',
        cupon,
      },
      m.e.cliente.token,
    );
  const pago = (id: string) =>
    m.e.m.DB.prepare('SELECT estado, monto, confirmado_por FROM pagos_comida WHERE pedido_id = ?')
      .bind(id)
      .first<{ estado: string; monto: number; confirmado_por: string | null }>();
  return { ...m, codigos, pedir, pago };
}

describe('C-CUPON-COMIDA: el cupón paga la comida y el cliente solo paga la carrera', () => {
  it('nacen códigos distintos, de un solo uso y solo para ese restaurante', async () => {
    const { e, codigos } = await mundo();
    expect(new Set(codigos).size).toBe(3);
    const lista = await e.m.llamar('GET', '/datos/admin/cupones-comida', undefined, e.admin.token);
    expect(lista.datos.cupones.map((c: { estado: string }) => c.estado)).toEqual([
      'libre',
      'libre',
      'libre',
    ]);
  });

  it('con la comida cubierta entera: nadie le pide pago móvil al cliente y solo paga la carrera', async () => {
    const { e, codigos, pedir, pago } = await mundo();
    const p = await pedir(codigos[0]!);
    expect(p.estado).toBe(201);
    const d = p.datos.desglose;
    const envio = d.envio as number;
    expect(envio).toBeGreaterThan(0);
    // El cliente paga en total la carrera: la comida (900) la pagó Divoox.
    expect(d.totalCliente).toBe(envio);
    expect(d.pagoRestaurante).toBe(900);
    const id = String(p.datos.pedidoId);
    expect(await pago(id)).toEqual({
      estado: 'confirmado',
      monto: 0,
      confirmado_por: 'divoox:cupon-comida',
    });
    const lista = await e.m.llamar('GET', '/datos/admin/cupones-comida', undefined, e.admin.token);
    const usado = lista.datos.cupones.find((c: { codigo: string }) => c.codigo === codigos[0]);
    expect(usado).toMatchObject({ estado: 'apartado', pedidoId: id, cubierto: 900 });
  });

  it('el carrito lo valida al escribirlo y dice cuánto cubre', async () => {
    const { e, r, codigos } = await mundo();
    const v = await e.m.llamar(
      'POST',
      '/datos/cupones/validar',
      { codigo: codigos[0]!.toLowerCase(), restauranteId: r.rid, subtotal: 450, envio: 150 },
      e.cliente.token,
    );
    expect(v.estado).toBe(200);
    // Un plato de 450 con un cupón de 900: cubre solo lo que vale la comida.
    expect(v.datos).toEqual({ codigo: codigos[0], descuento: 450, tipo: 'cupon_comida' });
  });

  it('el recorrido: el restaurante acepta, el repartidor la toma y nadie espera un pago móvil', async () => {
    const m = await mundo();
    const rep = await m.conductor();
    const p = await m.pedir(m.codigos[0]!);
    const id = p.datos.pedidoId as string;
    expect((await m.aceptarRest(id)).estado).toBe(200);
    const oferta = (await m.ofertas(rep)).find((o) => o.id === id);
    // El repartidor cobra en mano la carrera entera; la comida no se cobra a nadie.
    expect(oferta?.enManoCobro?.monto).toBe(p.datos.desglose.envio);
    expect((await m.tomar(id, rep)).estado).toBe(200);
    // Sigue confirmado: al tomarla el repartidor no se le piden datos de pago al cliente.
    expect(await m.pago(id)).toMatchObject({ estado: 'confirmado', monto: 0 });
    const delRest = await m.e.m.llamar(
      'GET',
      '/datos/restaurante/pedidos',
      undefined,
      m.r.dueno.token,
    );
    const fila = (
      delRest.datos.pedidos as { id: string; pagoComida: Record<string, unknown> }[]
    ).find((x) => x.id === id);
    expect(fila?.pagoComida).toMatchObject({
      estado: 'confirmado',
      comida: 0,
      pagadoPorDivoox: 900,
    });
    // El restaurante lo marca listo sin tocar «Me llegó».
    expect((await m.listo(id)).estado).toBe(200);
  });

  it('el mismo código no sirve dos veces', async () => {
    const { codigos, pedir } = await mundo();
    expect((await pedir(codigos[0]!)).estado).toBe(201);
    const otra = await pedir(codigos[0]!);
    expect(otra.estado).toBe(409);
    // La cuenta de prueba pide en inglés: el motivo llega traducido.
    expect(otra.datos.error).toBe('That coupon has already been used.');
  });

  it('si pide de más, la diferencia de la comida se la paga al restaurante', async () => {
    const { codigos, pedir, pago } = await mundo();
    const p = await pedir(codigos[1]!, 3);
    expect(p.estado).toBe(201);
    const id = String(p.datos.pedidoId);
    // Tres platos son 1350; el cupón cubre 900 y quedan 450 por pagarle al restaurante.
    expect(await pago(id)).toMatchObject({ estado: 'esperando_conductor', monto: 450 });
  });

  it('si el pedido se cancela, el cupón vuelve a servir', async () => {
    const { e, codigos, pedir } = await mundo();
    const p = await pedir(codigos[2]!);
    const id = String(p.datos.pedidoId);
    await e.m.DB.prepare("UPDATE pedidos SET estado = 'cancelado' WHERE id = ?").bind(id).run();
    const otra = await pedir(codigos[2]!);
    expect(otra.datos.error).toBeUndefined();
    expect(otra.estado).toBe(201);
  });

  it('un cupón de otro restaurante se rechaza con su nombre', async () => {
    const { e, r, codigos, pedir } = await mundo();
    await e.m.DB.prepare(
      "UPDATE cupones_comida SET restaurante_id = 'otro-restaurante' WHERE codigo = ?",
    )
      .bind(codigos[0])
      .run();
    const p = await pedir(codigos[0]!);
    expect(p.estado).toBe(409);
    expect(p.datos.error).toBe('This coupon is for a different restaurant.');
    expect(r.rid).not.toBe('otro-restaurante');
  });
});
