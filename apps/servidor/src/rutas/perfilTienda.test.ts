import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { enDosMonedas } from './perfilTienda';

/**
 * C-PERFIL-TIENDA (29 nov 2026, Richard; caso Villa Recarga) — todos los países. El perfil de una
 * tienda en Verificaciones → «Divoox Merchant»: cabecera, contadores, productos con su precio en
 * dólares y bolívares, filtros por categoría y estado, y pedidos sin datos del cliente.
 * Comprobado en ROJO: sin la ruta, el panel no tenía de dónde leer los productos (404); con el filtro
 * de estado ignorado, «Agotados» traía los disponibles; sin la tasa, los bolívares salían vacíos.
 */
async function preparar(tipo = 'mercado') {
  const m = mundo({});
  const admin = await m.cuenta('admin');
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km) VALUES ('VE-ZZ-PERFIL', 'Ciudad Perfil', 'VE', 'USD', 'America/Caracas', 8.3, -62.7, 30)",
  ).run();
  await m.DB.prepare(
    "INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-1 day'), 'bcv', 100)",
  ).run();
  const negocio = await m.cuenta('restaurante', 'Negocio Ejemplo');
  const rid = 'tienda-perfil';
  await m.DB.prepare(
    "INSERT INTO restaurantes (id, dueno_id, nombre, estado, zona_id, tipo_comercio, imagen) VALUES (?, ?, 'Tienda Ejemplo', 'pendiente', 'VE-ZZ-PERFIL', ?, '')",
  )
    .bind(rid, negocio.id, tipo)
    .run();
  const producto = async (
    id: string,
    nombre: string,
    categoria: string,
    precio: number,
    disponible: number,
    imagen = '',
  ) => {
    await m.DB.prepare(
      'INSERT INTO catalogo_productos (id, comercio_id, sku, nombre_es, categoria1, imagen) VALUES (?, ?, ?, ?, ?, ?)',
    )
      .bind(id, rid, `SKU-${id}`, nombre, categoria, imagen)
      .run();
    await m.DB.prepare(
      'INSERT INTO catalogo_ofertas (comercio_id, producto_id, precio, disponible, existencias) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(rid, id, precio, disponible, disponible ? 12 : 0)
      .run();
  };
  return { m, admin, negocio, rid, producto };
}

describe('C-PERFIL-TIENDA: el perfil de la tienda en el panel', () => {
  it('convierte el precio a las dos monedas con la tasa del país', () => {
    expect(enDosMonedas(250, 'USD', 100)).toEqual({ usd: 250, bs: 25_000 });
    expect(enDosMonedas(25_000, 'VES', 100)).toEqual({ usd: 250, bs: 25_000 });
    expect(enDosMonedas(250, 'USD', null)).toEqual({ usd: 250, bs: null });
    expect(enDosMonedas(250, 'COP', 100)).toEqual({ usd: null, bs: null });
  });

  it('la cabecera y los contadores salen de la tienda real', async () => {
    const s = await preparar();
    await s.producto('a', 'Harina', 'Despensa', 250, 1, '/media/fotos/tienda-perfil/a.webp');
    await s.producto('b', 'Arroz', 'Despensa', 180, 0);
    await s.producto('c', 'Jabón', 'Limpieza', 90, 1);
    const r = await s.m.llamar(
      'GET',
      `/datos/admin/kyc/negocio/${s.negocio.id}/perfil`,
      undefined,
      s.admin.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos.cabecera).toMatchObject({
      nombre: 'Tienda Ejemplo',
      tipo: 'mercado',
      zona: { id: 'VE-ZZ-PERFIL', nombre: 'Ciudad Perfil' },
      tienda: { id: s.rid, estado: 'pendiente' },
    });
    expect(r.datos.contadores).toMatchObject({
      productos: 3,
      disponibles: 2,
      agotados: 1,
      sinFoto: 2,
      categorias: 2,
    });
    expect(r.datos.tasa).toMatchObject({ bsPorUsd: 100 });
  });

  it('los productos traen USD y Bs, y se filtran por categoría, estado y búsqueda', async () => {
    const s = await preparar();
    await s.producto('a', 'Harina', 'Despensa', 250, 1);
    await s.producto('b', 'Arroz', 'Despensa', 180, 0);
    await s.producto('c', 'Jabón', 'Limpieza', 90, 1);
    const url = `/datos/admin/kyc/negocio/${s.negocio.id}/productos`;
    const todos = await s.m.llamar('GET', url, undefined, s.admin.token);
    expect(todos.estado).toBe(200);
    expect(todos.datos.total).toBe(3);
    const harina = todos.datos.productos.find((p: { nombre: string }) => p.nombre === 'Harina');
    expect(harina).toMatchObject({ precioUsd: 250, precioBs: 25_000, existencias: 12 });
    expect(todos.datos.categorias).toEqual([
      { nombre: 'Despensa', n: 2 },
      { nombre: 'Limpieza', n: 1 },
    ]);
    const agotados = await s.m.llamar('GET', `${url}?estado=agotado`, undefined, s.admin.token);
    expect(agotados.datos.productos.map((p: { nombre: string }) => p.nombre)).toEqual(['Arroz']);
    const limpieza = await s.m.llamar('GET', `${url}?categoria=Limpieza`, undefined, s.admin.token);
    expect(limpieza.datos.productos.map((p: { nombre: string }) => p.nombre)).toEqual(['Jabón']);
    const busca = await s.m.llamar('GET', `${url}?q=har`, undefined, s.admin.token);
    expect(busca.datos.productos.map((p: { nombre: string }) => p.nombre)).toEqual(['Harina']);
  });

  it('un restaurante muestra sus platos con la misma forma', async () => {
    const s = await preparar('restaurante');
    await s.m.DB.prepare(
      "INSERT INTO platos (id, restaurante_id, nombre_es, categoria, precio_centavos, disponible) VALUES ('p1', ?, 'Arepa', 'Desayunos', 300, 1)",
    )
      .bind(s.rid)
      .run();
    const r = await s.m.llamar(
      'GET',
      `/datos/admin/kyc/negocio/${s.negocio.id}/productos`,
      undefined,
      s.admin.token,
    );
    expect(r.datos.productos).toEqual([
      expect.objectContaining({ nombre: 'Arepa', categoria: 'Desayunos', precioBs: 30_000 }),
    ]);
  });

  it('sin tienda todavía, el perfil responde vacío (no un error)', async () => {
    const m = mundo({});
    const admin = await m.cuenta('admin');
    const negocio = await m.cuenta('restaurante', 'Negocio Sin Tienda');
    const r = await m.llamar(
      'GET',
      `/datos/admin/kyc/negocio/${negocio.id}/perfil`,
      undefined,
      admin.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos.cabecera.tienda).toBeNull();
    expect(r.datos.contadores.productos).toBe(0);
    const p = await m.llamar(
      'GET',
      `/datos/admin/kyc/negocio/${negocio.id}/productos`,
      undefined,
      admin.token,
    );
    expect(p.datos.productos).toEqual([]);
  });

  it('solo el equipo lo ve: una cuenta de cliente recibe 403', async () => {
    const s = await preparar();
    const cliente = await s.m.cuenta('cliente');
    const r = await s.m.llamar(
      'GET',
      `/datos/admin/kyc/negocio/${s.negocio.id}/productos`,
      undefined,
      cliente.token,
    );
    expect(r.estado).toBe(403);
  });

  it('los pedidos salen sin datos del cliente', async () => {
    const s = await preparar();
    const cliente = await s.m.cuenta('cliente');
    await s.m.DB.prepare(
      `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion)
       VALUES ('pedido-abc12345', ?, ?, 'entregado', '[{"cantidad":2},{"cantidad":1}]', 500, 100, 50, 0, 0, 650, 0, 500, 100, 0, 50, 'inicial', 'Calle Ejemplo')`,
    )
      .bind(cliente.id, s.rid)
      .run();
    const r = await s.m.llamar(
      'GET',
      `/datos/admin/kyc/negocio/${s.negocio.id}/pedidos`,
      undefined,
      s.admin.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos.pedidos).toEqual([
      expect.objectContaining({ estado: 'entregado', total: 650, articulos: 3 }),
    ]);
    expect(JSON.stringify(r.datos)).not.toContain(cliente.id);
  });
});
