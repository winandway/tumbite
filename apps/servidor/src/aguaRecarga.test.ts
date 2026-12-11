import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_BOTELLONES_VIAJE,
  TRAMOS_RECARGA,
  calcularEnvio,
  paradasRecarga,
} from '@tumbite/compartido';
import { RESTAURANTE_BASE } from './pruebas/ayuda';
import { TARIFAS_COMIDA_VE_CLASICAS, abrirComida, escenarioVe } from './pruebas/comidaVe';
import { CASA } from './pruebas/pagoComidaVe';

/**
 * C-AGUA-RECARGA (9 dic 2026) — todos los países; Venezuela primero (El Vigía de pruebas).
 * La recarga de agua en botellón es UN pedido con tres paradas llevado por UN repartidor:
 * 1) recoge los vacíos en la casa del cliente (foto o código), 2) los deja en la recargadora y ella
 * los marca llenos, 3) los entrega llenos con la foto y el deslizador de siempre. El envío y el pago
 * mínimo del repartidor cubren los dos tramos. La base rechaza un salto de etapa fuera de la lista.
 */
const RECARGADORA = { lat: 8.6225, lng: -71.651 };

async function escena() {
  const e = await escenarioVe();
  expect((await abrirComida(e)).estado).toBe(201);
  const dueno = await e.m.cuenta('restaurante', 'Dueño Recargadora');
  const r = await e.m.llamar(
    'PUT',
    '/datos/mi-restaurante',
    {
      ...RESTAURANTE_BASE,
      nombre: 'Recargadora El Vigía',
      direccion: 'Avenida Bolívar, El Vigía, Mérida',
      ...RECARGADORA,
      categoria: 'Agua',
      telefono: '+584141234567',
      tipoComercio: 'agua',
    },
    dueno.token,
  );
  expect(r.estado).toBe(201);
  const rid = r.datos.restaurante.id as string;
  await e.m.llamar(
    'PATCH',
    `/datos/admin/restaurantes/${rid}`,
    { estado: 'aprobado' },
    e.admin.token,
  );
  const conf = await e.m.llamar('GET', '/datos/mi-restaurante/agua', undefined, dueno.token);
  expect(conf.datos).toMatchObject({ esAgua: true, modo: 'recarga', maxBotellones: 4 });
  expect(conf.datos.modos).toEqual(['recarga', 'venta']);
  const guardar = await e.m.llamar(
    'PUT',
    '/datos/mi-restaurante/agua',
    {
      modo: 'recarga',
      tamanos: [
        { id: '20l', precio: 150, disponible: true },
        { id: '12l', precio: 0, disponible: false },
      ],
    },
    dueno.token,
  );
  expect(guardar.estado).toBe(200);
  await e.m.abrir(dueno.token);
  const tienda = await e.m.llamar('GET', `/datos/tiendas/${rid}`, undefined, e.cliente.token);
  expect(tienda.datos.tienda.agua).toEqual({
    modo: 'recarga',
    maxBotellones: MAX_BOTELLONES_VIAJE,
    tramos: TRAMOS_RECARGA,
  });
  const prods = await e.m.llamar(
    'GET',
    `/datos/tiendas/${rid}/productos`,
    undefined,
    e.cliente.token,
  );
  expect(prods.datos.productos).toHaveLength(1);
  const producto = prods.datos.productos[0] as { id: string; nombre: string };
  expect(producto.nombre).toMatch(/Refill|Recarga/);
  const rep = await e.m.cuenta('repartidor', 'Repartidor El Vigía');
  // Como un conductor de verdad en Venezuela: identidad, conectado cerca y con saldo para trabajar.
  await e.m.DB.prepare("INSERT OR IGNORE INTO kyc (usuario_id, selfie) VALUES (?, 'kyc/selfie')")
    .bind(rep.id)
    .run();
  expect(
    (
      await e.m.llamar(
        'POST',
        '/datos/repartidor/conectar',
        { conectado: true, lat: 8.6222, lng: -71.6508 },
        rep.token,
      )
    ).estado,
  ).toBe(200);
  const punto = await e.m.llamar(
    'POST',
    '/datos/admin/puntos-venta',
    { nombre: 'Punto de ejemplo', pais: 'VE', usuarioId: e.admin.id, moneda: 'USD' },
    e.admin.token,
  );
  await e.m.llamar(
    'POST',
    `/datos/admin/puntos-venta/${punto.datos.punto.id}/fondo`,
    { monto: 2000, comprobante: 'transferencia-equipo-001' },
    e.admin.token,
  );
  const vale = await e.m.llamar(
    'POST',
    '/datos/punto-venta/codigos',
    { monto: 1000 },
    e.admin.token,
  );
  expect(
    (
      await e.m.llamar(
        'POST',
        '/datos/repartidor/recargar',
        { codigo: vale.datos.codigo },
        rep.token,
      )
    ).estado,
  ).toBe(200);
  const pedir = (cantidad: number, extra: Record<string, unknown> = {}) =>
    e.m.llamar(
      'POST',
      '/datos/pedidos',
      {
        restauranteId: rid,
        lineas: [{ platoId: producto.id, cantidad }],
        propinaCentavos: 0,
        direccion: 'Calle de ejemplo 1',
        ...CASA,
        metodoPago: 'efectivo',
        ...extra,
      },
      e.cliente.token,
    );
  const recarga = (id: string) =>
    e.m.DB.prepare('SELECT * FROM recargas_pedido WHERE pedido_id = ?')
      .bind(id)
      .first<{ etapa: string; codigo: string; botellones: number }>();
  const paso = (id: string, nombre: string, cuerpo: unknown) =>
    e.m.llamar('POST', `/datos/repartidor/pedidos/${id}/recarga/${nombre}`, cuerpo, rep.token);
  return { e, dueno, rid, rep, pedir, recarga, paso };
}

describe('C-AGUA-RECARGA · agua en botellón con ida y vuelta (Venezuela)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('de 1 a 4 botellones, siempre a domicilio, y el envío cubre los dos tramos', async () => {
    const { e, pedir, recarga } = await escena();
    expect((await pedir(5)).estado).toBe(422);
    expect((await pedir(2, { entrega: 'recoger' })).estado).toBe(422);
    const p = await pedir(2);
    expect(p.estado).toBe(201);
    const id = p.datos.pedidoId as string;
    expect(await recarga(id)).toMatchObject({ etapa: 'ir_cliente', botellones: 2 });
    const f = (await e.m.DB.prepare(
      'SELECT envio, pago_repartidor, distancia_km FROM pedidos WHERE id = ?',
    )
      .bind(id)
      .first<{ envio: number; pago_repartidor: number; distancia_km: number | null }>())!;
    const unTramo = calcularEnvio(TARIFAS_COMIDA_VE_CLASICAS, f.distancia_km);
    expect(Number(f.envio)).toBe(unTramo * TRAMOS_RECARGA);
    expect(Number(f.pago_repartidor)).toBeGreaterThanOrEqual(
      TARIFAS_COMIDA_VE_CLASICAS.pagoMinimoRepartidor * TRAMOS_RECARGA,
    );
    // El cliente ve su código; la recargadora no.
    const seg = await e.m.llamar(
      'GET',
      `/datos/pedidos/${id}/seguimiento`,
      undefined,
      e.cliente.token,
    );
    expect(seg.datos.pedido.recarga).toMatchObject({ etapa: 'ir_cliente', botellones: 2 });
    expect(seg.datos.pedido.recarga.codigo).toMatch(/^\d{4}$/);
  });

  it('las tres paradas de punta a punta con un solo repartidor', async () => {
    const { e, dueno, rep, pedir, recarga, paso } = await escena();
    const id = (await pedir(3)).datos.pedidoId as string;
    await e.m.llamar(
      'POST',
      `/datos/restaurante/pedidos/${id}/aceptar`,
      { minutos: 15 },
      dueno.token,
    );
    const ofertas = await e.m.llamar('GET', '/datos/repartidor/ofertas', undefined, rep.token);
    expect(ofertas.datos.ofertas.map((o: { id: string }) => o.id)).toContain(id);
    expect(
      (await e.m.llamar('POST', `/datos/repartidor/ofertas/${id}/aceptar`, {}, rep.token)).estado,
    ).toBe(200);
    const est = await e.m.llamar('GET', '/datos/repartidor/estado', undefined, rep.token);
    expect(est.datos.activo.recarga).toMatchObject({ etapa: 'ir_cliente', botellones: 3 });
    expect(est.datos.activo.recarga.codigo).toBeUndefined();

    // Sin los vacíos, la recargadora no puede marcarlos llenos ni el repartidor «llegar» a ella.
    expect(
      (await e.m.llamar('POST', `/datos/restaurante/pedidos/${id}/listo`, {}, dueno.token)).estado,
    ).toBe(409);
    expect((await paso(id, 'entregue', RECARGADORA)).estado).toBe(409);
    const lista = await e.m.llamar('GET', '/datos/restaurante/pedidos', undefined, dueno.token);
    const enLista = lista.datos.pedidos.find((x: { id: string }) => x.id === id);
    expect(enLista.recarga).toMatchObject({ etapa: 'ir_cliente' });
    expect(enLista.recarga.codigo).toBeUndefined();

    // Parada 1: en la puerta, con el código que dicta el cliente.
    expect((await paso(id, 'llegue', CASA)).datos).toMatchObject({ llegue: true });
    expect((await paso(id, 'vacios-codigo', { ...CASA, codigo: '99999' })).estado).toBe(400);
    const codigo = (await recarga(id))!.codigo;
    const otro = codigo === '0000' ? '1111' : '0000';
    expect((await paso(id, 'vacios-codigo', { ...CASA, codigo: otro })).estado).toBe(422);
    expect((await paso(id, 'vacios-codigo', { ...CASA, codigo })).datos).toMatchObject({
      etapa: 'vacios_recogidos',
    });
    // El cliente ya no puede cancelar: sus botellones van en camino.
    expect(
      (await e.m.llamar('POST', `/datos/pedidos/${id}/recarga/cancelar`, {}, e.cliente.token))
        .estado,
    ).toBe(409);

    // Parada 2: en la recargadora (lejos no cuenta) y ella los marca llenos.
    expect((await paso(id, 'entregue', CASA)).estado).toBe(409);
    expect((await paso(id, 'entregue', RECARGADORA)).datos).toMatchObject({
      etapa: 'en_recargadora',
    });
    expect(
      (await e.m.llamar('POST', `/datos/restaurante/pedidos/${id}/listo`, {}, dueno.token)).estado,
    ).toBe(200);
    expect((await recarga(id))!.etapa).toBe('llenos');

    // Parada 3: recibe los llenos y los entrega con la foto de siempre.
    // Pago en mano clásico: el repartidor paga la recarga en el local y el cliente se la paga a él.
    const local = await e.m.llamar(
      'GET',
      `/datos/repartidor/pedidos/${id}/pago-local`,
      undefined,
      rep.token,
    );
    const monto = local.datos.montoEsperado as number;
    expect(
      (
        await e.m.llamar(
          'POST',
          `/datos/repartidor/pedidos/${id}/pago-local`,
          { montoPagado: monto, importeTicket: monto, metodo: 'efectivo' },
          rep.token,
        )
      ).estado,
    ).toBe(201);
    const sale = await e.m.recoger(id, rep.token, dueno.token);
    expect(sale.estado).toBe(200);
    expect((await e.m.entregar(id, rep.token, CASA)).estado).toBe(200);
    const fin = (await e.m.DB.prepare('SELECT estado FROM pedidos WHERE id = ?')
      .bind(id)
      .first<{ estado: string }>())!;
    expect(fin.estado).toBe('entregado');
    expect(
      paradasRecarga('llenos', 'entregado', 'es', { comercio: 'X', botellones: 3 }).map(
        (p) => p.estado,
      ),
    ).toEqual(['hecha', 'hecha', 'hecha']);
  });

  it('la dirección de una recarga no se cambia: se buscan y se devuelven en la misma puerta', async () => {
    const { e, pedir } = await escena();
    const id = (await pedir(2)).datos.pedidoId as string;
    const r = await e.m.llamar(
      'PATCH',
      `/datos/pedidos/${id}/direccion`,
      { direccion: 'Otra calle 45, casa 2', lat: 8.62, lng: -71.65 },
      e.cliente.token,
    );
    expect(r.estado).toBe(409);
  });

  it('las paradas que ve el cliente siguen la etapa: con los llenos, la dos ya está hecha', () => {
    const estados = (etapa: string, pedido: string) =>
      paradasRecarga(etapa, pedido, 'es', { comercio: 'X', botellones: 2 }).map((p) => p.estado);
    expect(estados('ir_cliente', 'aceptado')).toEqual(['ahora', 'pendiente', 'pendiente']);
    expect(estados('vacios_recogidos', 'aceptado')).toEqual(['hecha', 'ahora', 'pendiente']);
    expect(estados('en_recargadora', 'aceptado')).toEqual(['hecha', 'ahora', 'pendiente']);
    expect(estados('llenos', 'listo')).toEqual(['hecha', 'hecha', 'ahora']);
    expect(estados('llenos', 'en_camino')).toEqual(['hecha', 'hecha', 'ahora']);
  });

  it('sin recarga: el repartidor devuelve los vacíos, el cliente no paga y el viaje se le paga', async () => {
    const { e, dueno, rep, pedir, recarga, paso } = await escena();
    const id = (await pedir(1)).datos.pedidoId as string;
    await e.m.llamar(
      'POST',
      `/datos/restaurante/pedidos/${id}/aceptar`,
      { minutos: 15 },
      dueno.token,
    );
    await e.m.llamar('GET', '/datos/repartidor/ofertas', undefined, rep.token);
    expect(
      (await e.m.llamar('POST', `/datos/repartidor/ofertas/${id}/aceptar`, {}, rep.token)).estado,
    ).toBe(200);
    const codigo = (await recarga(id))!.codigo;
    expect((await paso(id, 'vacios-codigo', { ...CASA, codigo })).estado).toBe(200);
    expect((await paso(id, 'entregue', RECARGADORA)).estado).toBe(200);
    expect(
      (
        await e.m.llamar(
          'POST',
          `/datos/restaurante/pedidos/${id}/recarga/sin-recarga`,
          { motivo: 'Sin agua en la planta' },
          dueno.token,
        )
      ).estado,
    ).toBe(200);
    expect((await recarga(id))!.etapa).toBe('sin_recarga');
    // Lejos de la casa no se cierra.
    expect(
      (await e.m.foto(`/datos/repartidor/pedidos/${id}/recarga/devueltos`, rep.token, RECARGADORA))
        .estado,
    ).toBe(409);
    expect(
      (await e.m.foto(`/datos/repartidor/pedidos/${id}/recarga/devueltos`, rep.token, CASA)).estado,
    ).toBe(200);
    expect((await recarga(id))!.etapa).toBe('cancelada');
    const p = (await e.m.DB.prepare('SELECT estado FROM pedidos WHERE id = ?')
      .bind(id)
      .first<{ estado: string }>())!;
    expect(p.estado).toBe('cancelado');
    // La recargadora no tenía saldo prepago: el viaje queda como caso para el equipo, nunca en silencio.
    const caso = await e.m.DB.prepare(
      "SELECT tipo, monto_esperado FROM incidencias_dinero WHERE pedido_id = ? AND tipo = 'recarga_sin_saldo_comercio'",
    )
      .bind(id)
      .first<{ tipo: string; monto_esperado: number }>();
    expect(Number(caso?.monto_esperado)).toBeGreaterThan(0);
    // El cliente ve las tres paradas con la devolución.
    const seg = await e.m.llamar(
      'GET',
      `/datos/pedidos/${id}/seguimiento`,
      undefined,
      e.cliente.token,
    );
    expect(seg.datos.pedido.recarga).toMatchObject({ etapa: 'cancelada', fotoDevueltos: true });
  });

  it('el cliente cancela gratis antes de que salga un repartidor; la base no acepta saltos', async () => {
    const { e, pedir, recarga } = await escena();
    const id = (await pedir(1)).datos.pedidoId as string;
    expect(
      (await e.m.llamar('POST', `/datos/pedidos/${id}/recarga/cancelar`, {}, e.cliente.token))
        .estado,
    ).toBe(200);
    expect(await recarga(id)).toMatchObject({ etapa: 'cancelada' });
    const otro = (await pedir(1)).datos.pedidoId as string;
    await expect(
      e.m.DB.prepare("UPDATE recargas_pedido SET etapa = 'llenos' WHERE pedido_id = ?")
        .bind(otro)
        .run(),
    ).rejects.toThrow(/transicion_de_recarga_no_permitida/);
  });
});
