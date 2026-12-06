import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';

/**
 * C-ENCARGOS (6 dic 2026, orden de Richard vía Gerencia): retirar una compra YA PAGADA en cualquier
 * comercio y llevarla al cliente, sobre el motor de Envíos. El cliente solo paga el traslado.
 * Decisiones: notas compartidas «encargos-y-viaje-tercero-6dic.md», parte A.
 */
const COMERCIO = { lat: 25.7617, lng: -80.1918, direccion: 'Pastelería de ejemplo, Calle 1' };
const CASA = { lat: 25.79, lng: -80.13, direccion: 'Dirección de entrega' };
const TARIFA = { base: 200, porKm: 90, porMinuto: 10, minimo: 600, valorMaximo: 10_000 };
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42,
  0x60, 0x82,
]);
const ENCARGO = {
  comercio: { nombre: 'Pastelería de ejemplo' },
  queRetirar: 'Torta de chocolate de 2 kg, caja blanca',
  aNombreDe: 'Carmen Zurbarán',
  numeroPedido: '4817',
  yaPagado: true,
};

async function encender(host = 'staging.tumbite.com') {
  const m = mundo({}, { host });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Encargo');
  const s = await m.llamar(
    'PUT',
    '/datos/admin/servicios/encargos',
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'PUT',
    '/datos/admin/servicios/encargos/zonas/US-FL-MIAMI',
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    { servicio: 'encargos', zona: 'US-FL-MIAMI', tarifa: TARIFA, motivo: 'Tarifa de prueba' },
    admin.token,
  );
  return { m, cliente, estado: s.estado };
}

async function pedir(e: Awaited<ReturnType<typeof encender>>, encargo: object | null = ENCARGO) {
  const cot = await e.m.llamar(
    'POST',
    '/datos/viajes/cotizar',
    { servicio: 'encargos', origen: COMERCIO, destino: CASA },
    e.cliente.token,
  );
  expect(cot.estado, JSON.stringify(cot.datos)).toBe(201);
  return e.m.llamar(
    'POST',
    '/datos/viajes',
    {
      cotizacionId: cot.datos.cotizacion.id,
      metodoPago: 'efectivo',
      ...(encargo ? { encargo } : {}),
    },
    e.cliente.token,
  );
}

const fotoDelConductor = (
  e: Awaited<ReturnType<typeof encender>>,
  token: string,
  ruta: string,
  body: Uint8Array = PNG,
) =>
  e.m.crudo(ruta, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'image/png' },
    body: body as BodyInit,
  });

afterEach(() => vi.unstubAllGlobals());

/** Los avisos al celular salen por Expo: aquí se contestan «ok» sin red. */
function sinExpo() {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('exp.host')) {
      const n = (JSON.parse(String(init?.body)) as unknown[]).length;
      return new Response(
        JSON.stringify({ data: Array.from({ length: n }, () => ({ status: 'ok' })) }),
        { status: 200 },
      );
    }
    return new Response('{}', { status: 200 });
  });
}

describe('Divoox Encargos (C-ENCARGOS)', () => {
  it('en producción no se enciende (servicio en prueba)', async () => {
    expect((await encender('divoox.com')).estado).not.toBe(200);
  });

  it('pide qué retirar y la casilla «Ya está pagado»; «a nombre de» sale del cliente si no se escribe', async () => {
    const e = await encender();
    expect((await pedir(e, null)).estado).toBe(422);
    expect((await pedir(e, { ...ENCARGO, yaPagado: false })).estado).toBe(400);
    expect((await pedir(e, { ...ENCARGO, queRetirar: 'x' })).estado).toBe(400);
    const r = await pedir(e, { ...ENCARGO, aNombreDe: undefined, numeroPedido: undefined });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const actual = (
      await e.m.llamar('GET', '/datos/viajes/actual?servicio=encargos', undefined, e.cliente.token)
    ).datos;
    expect(actual.encargo).toMatchObject({ aNombreDe: 'Paula Encargo', numeroPedido: null });
  });

  it('de punta a punta: código de retiro, «Lo tengo» con la foto del producto que ve el cliente y entrega con PIN', async () => {
    const e = await encender();
    const cond = await conductorDeMoto(e.m, COMERCIO, 'US-FL-MIAMI', 'encargos');
    const r = await pedir(e);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const id = r.datos.viaje.id as string;
    const actual = (
      await e.m.llamar('GET', '/datos/viajes/actual?servicio=encargos', undefined, e.cliente.token)
    ).datos;
    // El cliente ve su código de retiro (4 cifras) y su PIN de entrega.
    const codigo = actual.encargo.codigoRetiro as string;
    expect(codigo).toMatch(/^\d{4}$/);
    expect(actual.encargo).toMatchObject({
      comercio: 'Pastelería de ejemplo',
      queRetirar: 'Torta de chocolate de 2 kg, caja blanca',
      aNombreDe: 'Carmen Zurbarán',
      numeroPedido: '4817',
      loTiene: false,
    });
    const pin = actual.paquete.pinEntrega as string;
    expect(pin).toMatch(/^\d{4}$/);
    expect(await cond.paso(id, 'aceptar')).toBe(200);
    // Driver en el comercio: a nombre de quién, el número de pedido y el código, en grande.
    const op = (
      await e.m.llamar('GET', '/datos/conductor/operaciones/actual', undefined, cond.token)
    ).datos;
    expect(op.operacion?.encargo ?? op.encargo).toMatchObject({
      aNombreDe: 'Carmen Zurbarán',
      numeroPedido: '4817',
      codigoRetiro: codigo,
      comercio: 'Pastelería de ejemplo',
    });
    expect(await cond.paso(id, 'llegue')).toBe(200);
    // El cliente todavía no tiene foto del producto.
    const sinFoto = await e.m.crudo(`/datos/viajes/${id}/foto/producto`, {
      headers: { authorization: `Bearer ${e.cliente.token}` },
    });
    expect(sinFoto.status).toBe(404);
    // Sin foto del producto no hay «Lo tengo».
    expect(await cond.paso(id, 'iniciar', {})).toBe(409);
    expect(
      (await fotoDelConductor(e, cond.token, `/datos/conductor/operaciones/${id}/foto-paquete`))
        .status,
    ).toBe(201);
    expect(await cond.paso(id, 'iniciar', {})).toBe(200);
    // El cliente ve la foto al instante; otra persona, no.
    const conFoto = await e.m.crudo(`/datos/viajes/${id}/foto/producto`, {
      headers: { authorization: `Bearer ${e.cliente.token}` },
    });
    expect(conFoto.status).toBe(200);
    const otro = await e.m.cuenta('cliente', 'Otra Persona');
    const ajena = await e.m.crudo(`/datos/viajes/${id}/foto/producto`, {
      headers: { authorization: `Bearer ${otro.token}` },
    });
    expect(ajena.status).toBe(404);
    const enCamino = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token))
      .datos;
    expect(enCamino.encargo.loTiene).toBe(true);
    // Entrega con el PIN de siempre.
    expect(await cond.paso(id, 'terminar', { pinEntrega: pin === '0000' ? '1111' : '0000' })).toBe(
      409,
    );
    expect(await cond.paso(id, 'terminar', { pinEntrega: pin })).toBe(200);
    const fin = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token)).datos;
    expect(fin.viaje.estado).toBe('terminado');
  });

  it('con la foto en la puerta autorizada, se entrega con la foto y sin PIN; sin autorizar, el PIN sigue', async () => {
    const e = await encender();
    const cond = await conductorDeMoto(e.m, COMERCIO, 'US-FL-MIAMI', 'encargos');
    const r = await pedir(e, { ...ENCARGO, fotoEnPuerta: true });
    expect(r.estado).toBe(201);
    const id = r.datos.viaje.id as string;
    expect(await cond.paso(id, 'aceptar')).toBe(200);
    expect(await cond.paso(id, 'llegue')).toBe(200);
    await fotoDelConductor(e, cond.token, `/datos/conductor/operaciones/${id}/foto-paquete`);
    expect(await cond.paso(id, 'iniciar', {})).toBe(200);
    // Sin la foto de la puerta todavía, hace falta el PIN.
    expect(await cond.paso(id, 'terminar', {})).toBe(400);
    expect(
      (
        await fotoDelConductor(
          e,
          cond.token,
          `/datos/conductor/operaciones/${id}/foto-paquete?momento=entrega`,
        )
      ).status,
    ).toBe(201);
    expect(await cond.paso(id, 'terminar', {})).toBe(200);
    const ver = await e.m.crudo(`/datos/viajes/${id}/foto/entrega`, {
      headers: { authorization: `Bearer ${e.cliente.token}` },
    });
    expect(ver.status).toBe(200);
  });

  it('«No me lo entregaron»: foto del lugar obligatoria, el viaje termina, se cobra lo justo y se avisa al cliente', async () => {
    sinExpo();
    const e = await encender();
    const cond = await conductorDeMoto(e.m, COMERCIO, 'US-FL-MIAMI', 'encargos');
    const r = await pedir(e);
    const id = r.datos.viaje.id as string;
    // Antes de llegar al comercio no se puede.
    expect(await cond.paso(id, 'aceptar')).toBe(200);
    const antes = await fotoDelConductor(
      e,
      cond.token,
      `/datos/conductor/operaciones/${id}/no-entregado?motivo=no_pagado`,
    );
    expect(antes.status).toBe(409);
    expect(await cond.paso(id, 'llegue')).toBe(200);
    // Sin foto del lugar, no.
    const sinFoto = await fotoDelConductor(
      e,
      cond.token,
      `/datos/conductor/operaciones/${id}/no-entregado?motivo=no_pagado`,
      new Uint8Array(),
    );
    expect(sinFoto.status).toBe(400);
    // Motivo que no existe, no.
    const malo = await fotoDelConductor(
      e,
      cond.token,
      `/datos/conductor/operaciones/${id}/no-entregado?motivo=otro`,
    );
    expect(malo.status).toBe(400);
    // El conductor esperó 10 minutos en el comercio y recorrió el camino hasta él.
    await e.m.DB.prepare(
      "UPDATE viajes SET llego_en = datetime('now', '-10 minutes') WHERE operacion_id = ?",
    )
      .bind(id)
      .run();
    const ok = await fotoDelConductor(
      e,
      cond.token,
      `/datos/conductor/operaciones/${id}/no-entregado?motivo=no_pagado`,
    );
    expect(ok.status, await ok.clone().text()).toBe(200);
    const fin = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token)).datos;
    expect(fin.viaje.estado).toBe('cancelado');
    expect(fin.encargo).toMatchObject({ noEntregado: true, motivo: 'no_pagado' });
    // La cancelación justa: espera más allá de la gratis, una sola vez.
    const deuda = await e.m.DB.prepare(
      'SELECT motivo, monto FROM deudas_pasajero WHERE operacion_id = ?',
    )
      .bind(id)
      .all<{ motivo: string; monto: number }>();
    expect(deuda.results).toHaveLength(1);
    expect(deuda.results[0]?.monto).toBeGreaterThan(0);
    // El cliente recibe el aviso.
    const aviso = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM avisos_enviados WHERE usuario_id = ? AND json_extract(datos_json, '$.paso') = 'no_entregado'",
    )
      .bind(e.cliente.id)
      .first<{ n: number }>();
    expect(aviso?.n).toBe(1);
    // Repetirlo no cobra dos veces.
    const otra = await fotoDelConductor(
      e,
      cond.token,
      `/datos/conductor/operaciones/${id}/no-entregado?motivo=no_pagado`,
    );
    expect(otra.status).toBe(409);
  });
});
