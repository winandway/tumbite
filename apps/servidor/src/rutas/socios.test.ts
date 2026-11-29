import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { firmaSocio, precioDeSocio } from './socios';

/**
 * C-QRBOTT-SYNC (29 nov 2026, Richard; caso Villa Recarga) — todos los países. Una tienda con QRBott
 * se conecta con una llave de socio de Divoox: su catálogo llega solo, sin duplicar; las bajas se
 * agotan; los pedidos salen con el id de QRBott; la llave se revoca. Comprobado en ROJO: sin buscar
 * por el id de QRBott, la segunda sincronización duplicaba cada producto; sin revocar, la llave vieja
 * seguía entrando.
 */
const PRODUCTOS = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    nombre: 'Agua potable 20 L',
    categoria: 'Agua',
    precioUsd: 1.5,
    existencia: -1,
    ventaPor: 'unidad',
    imagen: 'https://ejemplo.invalid/agua.webp',
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    nombre: 'Hielo 5 kg',
    categoria: 'Hielo',
    precioUsd: 2,
    precioAntesUsd: 2.5,
    existencia: 8,
  },
  { id: 'malo', nombre: '', precioUsd: -3 },
];

async function preparar() {
  const m = mundo({});
  const admin = await m.cuenta('admin');
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km) VALUES ('VE-ZZ-SOCIO', 'Ciudad Socio', 'VE', 'USD', 'America/Caracas', 8.3, -62.7, 30)",
  ).run();
  const negocio = await m.cuenta('restaurante', 'Negocio Ejemplo');
  await m.DB.prepare("UPDATE usuarios SET zona_id = 'VE-ZZ-SOCIO' WHERE id = ?")
    .bind(negocio.id)
    .run();
  const conectar = (cuerpo: Record<string, unknown> = { tipo: 'tienda' }) =>
    m.llamar(
      'POST',
      `/datos/admin/kyc/negocio/${negocio.id}/conexiones/qrbott`,
      cuerpo,
      admin.token,
    );
  const socio = (metodo: string, ruta: string, llave: string, cuerpo?: unknown) =>
    m.crudo(`/datos/v1/socios/${ruta}`, {
      method: metodo,
      headers: { 'x-api-key': llave, 'content-type': 'application/json' },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
  return { m, admin, negocio, conectar, socio };
}

describe('C-QRBOTT-SYNC: la tienda con QRBott sincroniza sola', () => {
  it('el precio en dólares de QRBott pasa a la moneda de la tienda', () => {
    expect(precioDeSocio(1.5, 'USD', null)).toBe(150);
    expect(precioDeSocio(1.5, 'VES', 100)).toBe(15_000);
    expect(() => precioDeSocio(1.5, 'COP', null)).toThrow();
  });

  it('conectar crea la tienda (si falta) y una llave que se muestra una sola vez', async () => {
    const s = await preparar();
    const sinTipo = await s.conectar({});
    expect(sinTipo.estado).toBe(400);
    const r = await s.conectar();
    expect(r.estado).toBe(201);
    expect(String(r.datos.llave)).toMatch(/^dvx_socio_/);
    const guardada = await s.m.DB.prepare(
      'SELECT COUNT(*) AS n FROM claves_restaurante WHERE huella = ?',
    )
      .bind(r.datos.llave)
      .first<{ n: number }>();
    expect(guardada?.n).toBe(0);
    const tienda = await s.socio('GET', 'tienda', r.datos.llave);
    expect(tienda.status).toBe(200);
    expect(((await tienda.json()) as { store: { type: string } }).store.type).toBe('tienda');
    const estado = await s.m.llamar(
      'GET',
      `/datos/admin/kyc/negocio/${s.negocio.id}/conexiones`,
      undefined,
      s.admin.token,
    );
    expect(estado.datos.qrbott).toMatchObject({ estado: 'esperando' });
  });

  it('el catálogo llega sin duplicar, con errores por producto, y las bajas se agotan', async () => {
    const s = await preparar();
    const { llave } = (await s.conectar()).datos as { llave: string };
    const r1 = await s.socio('PUT', 'productos', llave, { productos: PRODUCTOS });
    expect(r1.status).toBe(200);
    expect(await r1.json()).toMatchObject({ creados: 2, actualizados: 0, errores: 1 });
    const cambio = [{ ...PRODUCTOS[0], precioUsd: 1.75 }];
    const r2 = await s.socio('PUT', 'productos', llave, { productos: cambio });
    expect(await r2.json()).toMatchObject({ creados: 0, actualizados: 1 });
    const lista = await s.m.llamar(
      'GET',
      `/datos/admin/kyc/negocio/${s.negocio.id}/productos`,
      undefined,
      s.admin.token,
    );
    expect(lista.datos.total).toBe(2);
    const agua = lista.datos.productos.find((p: { nombre: string }) => p.nombre.startsWith('Agua'));
    expect(agua).toMatchObject({
      precio: 175,
      existencias: null,
      disponible: true,
      origen: 'qrbott',
    });
    const hielo = lista.datos.productos.find((p: { nombre: string }) =>
      p.nombre.startsWith('Hielo'),
    );
    expect(hielo).toMatchObject({ precio: 200, precioAntes: 250, existencias: 8 });
    const bajas = await s.socio('POST', 'productos/bajas', llave, { ids: [PRODUCTOS[1]!.id] });
    expect(await bajas.json()).toEqual({ agotados: 1 });
    const estado = await s.m.llamar(
      'GET',
      `/datos/admin/kyc/negocio/${s.negocio.id}/conexiones`,
      undefined,
      s.admin.token,
    );
    expect(estado.datos.qrbott).toMatchObject({ estado: 'conectada', productos: 2 });
  });

  it('los pedidos salen con el id del producto en QRBott', async () => {
    const s = await preparar();
    const { llave } = (await s.conectar()).datos as { llave: string };
    await s.socio('PUT', 'productos', llave, { productos: PRODUCTOS.slice(0, 1) });
    const rid = (await s.m.DB.prepare('SELECT id FROM restaurantes WHERE dueno_id = ?')
      .bind(s.negocio.id)
      .first<{ id: string }>())!.id;
    const pid = (await s.m.DB.prepare(
      'SELECT producto_id FROM catalogo_origen WHERE comercio_id = ?',
    )
      .bind(rid)
      .first<{ producto_id: string }>())!.producto_id;
    const cliente = await s.m.cuenta('cliente');
    await s.m.DB.prepare(
      `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion)
       VALUES ('pedido-socio-1', ?, ?, 'pagado', ?, 150, 0, 0, 0, 0, 150, 0, 150, 0, 0, 0, 'inicial', 'Calle Ejemplo')`,
    )
      .bind(
        cliente.id,
        rid,
        JSON.stringify([{ productoId: pid, nombreEs: 'Agua potable 20 L', cantidad: 2 }]),
      )
      .run();
    const r = await s.socio('GET', 'pedidos', llave);
    expect(r.status).toBe(200);
    const d = (await r.json()) as {
      orders: { items: { productId: string; quantity: number }[] }[];
    };
    expect(d.orders[0]!.items[0]).toMatchObject({ productId: PRODUCTOS[0]!.id, quantity: 2 });
    expect(JSON.stringify(d)).not.toContain(cliente.id);
  });

  it('desconectar revoca la llave; otra llave inventada no entra', async () => {
    const s = await preparar();
    const { llave } = (await s.conectar()).datos as { llave: string };
    const nueva = (await s.conectar()).datos as { llave: string };
    expect((await s.socio('GET', 'tienda', llave)).status).toBe(401);
    const fuera = await s.m.llamar(
      'POST',
      `/datos/admin/kyc/negocio/${s.negocio.id}/conexiones/qrbott/desconectar`,
      {},
      s.admin.token,
    );
    expect(fuera.estado).toBe(200);
    expect((await s.socio('GET', 'tienda', nueva.llave)).status).toBe(401);
    expect((await s.socio('GET', 'tienda', 'dvx_socio_inventada')).status).toBe(401);
  });

  it('un restaurante no se conecta (su menú vive en Divoox Merchant)', async () => {
    const s = await preparar();
    await s.m.DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre, zona_id, tipo_comercio) VALUES ('rest-socio', ?, 'Restaurante Ejemplo', 'VE-ZZ-SOCIO', 'restaurante')",
    )
      .bind(s.negocio.id)
      .run();
    expect((await s.conectar()).estado).toBe(409);
  });

  it('cursor del catálogo, estados con el nombre de QRBott y el cambio de estado firmado', async () => {
    const s = await preparar();
    const { llave } = (await s.conectar()).datos as { llave: string };
    await s.socio('PUT', 'productos', llave, {
      productos: PRODUCTOS.slice(0, 1),
      cursor: '2026-11-29T20:00:00Z',
    });
    const t = (await (await s.socio('GET', 'tienda', llave)).json()) as { catalogCursor: string };
    expect(t.catalogCursor).toBe('2026-11-29T20:00:00Z');
    const rid = (await s.m.DB.prepare('SELECT id FROM restaurantes WHERE dueno_id = ?')
      .bind(s.negocio.id)
      .first<{ id: string }>())!.id;
    const cliente = await s.m.cuenta('cliente');
    await s.m.DB.prepare(
      `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion)
       VALUES ('pedido-socio-2', ?, ?, 'pagado', '[]', 150, 0, 0, 0, 0, 150, 0, 150, 0, 0, 0, 'inicial', 'Calle Ejemplo')`,
    )
      .bind(cliente.id, rid)
      .run();
    const lista = (await (await s.socio('GET', 'pedidos', llave)).json()) as {
      orders: { statusQrbott: string }[];
    };
    expect(lista.orders[0]!.statusQrbott).toBe('nuevo');
    const cuerpo = JSON.stringify({ estado: 'en_proceso', prepMinutes: 10 });
    const enviar = (firma: string) =>
      s.m.crudo('/datos/v1/socios/pedidos/pedido-socio-2/estado', {
        method: 'POST',
        headers: { 'x-api-key': llave, 'x-firma': firma, 'content-type': 'application/json' },
        body: cuerpo,
      });
    expect((await enviar('firma-falsa')).status).toBe(401);
    const bien = await enviar(await firmaSocio(cuerpo, llave));
    expect(bien.status).toBe(200);
    const p = await s.m.DB.prepare("SELECT estado FROM pedidos WHERE id = 'pedido-socio-2'").first<{
      estado: string;
    }>();
    expect(p?.estado).toBe('aceptado');
  });
});
