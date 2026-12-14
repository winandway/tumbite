import { afterEach, describe, expect, it, vi } from 'vitest';
import { serviciosImplementados } from './esquema';
import { RESTAURANTE_BASE } from './pruebas/ayuda';
import { EL_VIGIA, escenarioVe } from './pruebas/comidaVe';

/**
 * C-AGUA-PRODUCCION (14 dic 2026, Richard: «sí» a encender el agua en Guayana) — todos los países;
 * la primera ciudad es Puerto Ordaz y San Félix. El agua en botellón deja de ser «solo pruebas»: el
 * código de producción la atiende y cada ciudad se enciende aparte desde el superadmin. Y el cliente
 * solo ve el agua cuando la ciudad tiene una recargadora LISTA: aprobada, de tipo agua y con al menos
 * un botellón con precio. Una recargadora a medio armar no deja al cliente frente a una pantalla vacía.
 */
afterEach(() => vi.unstubAllGlobals());

const RECARGADORA = { lat: 8.6225, lng: -71.651 };

async function escena() {
  // Producción de verdad: el dominio público.
  const e = await escenarioVe('divoox.com');
  // En producción la ciudad no se abre desde aquí (Comida pide el visto bueno de Richard): ya existe.
  await e.m.DB.prepare(
    `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES (?, ?, 'VE', 'USD', ?, ?, ?, ?, 1)`,
  )
    .bind(
      EL_VIGIA.id,
      EL_VIGIA.nombre,
      EL_VIGIA.zonaHoraria,
      EL_VIGIA.lat,
      EL_VIGIA.lng,
      EL_VIGIA.radioKm,
    )
    .run();
  const dueno = await e.m.cuenta('restaurante', 'Dueño Recargadora');
  const r = await e.m.llamar(
    'PUT',
    '/datos/mi-restaurante',
    {
      ...RESTAURANTE_BASE,
      nombre: 'Recargadora de ejemplo',
      direccion: 'Avenida principal',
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
  const estadoAgua = async () => {
    const s = await e.m.llamar(
      'GET',
      `/datos/servicios?lat=${EL_VIGIA.lat}&lng=${EL_VIGIA.lng}`,
      undefined,
      e.cliente.token,
    );
    return (s.datos.servicios as { id: string; estado: string }[]).find((x) => x.id === 'agua')
      ?.estado;
  };
  return { ...e, dueno, rid, estadoAgua };
}

describe('C-AGUA-PRODUCCION', () => {
  it('el código de producción atiende el agua (antes solo el sitio de pruebas)', () => {
    expect(serviciosImplementados('produccion').has('agua')).toBe(true);
  });

  it('el superadmin enciende el agua en una ciudad de producción por sus rutas', async () => {
    const e = await escena();
    const general = await e.m.llamar(
      'PUT',
      '/datos/admin/servicios/agua',
      { estado: 'disponible' },
      e.admin.token,
    );
    expect(general.estado).toBe(200);
    const zona = await e.m.llamar(
      'PUT',
      `/datos/admin/servicios/agua/zonas/${EL_VIGIA.id}`,
      { estado: 'disponible', motivo: 'Agua en la ciudad' },
      e.admin.token,
    );
    expect(zona.estado).toBe(200);
    expect(zona.datos.zona.estado).toBe('disponible');
  });

  it('el cliente no ve el agua mientras la recargadora no tenga un botellón con precio', async () => {
    const e = await escena();
    await e.m.llamar('PUT', '/datos/admin/servicios/agua', { estado: 'disponible' }, e.admin.token);
    await e.m.llamar(
      'PUT',
      `/datos/admin/servicios/agua/zonas/${EL_VIGIA.id}`,
      { estado: 'disponible', motivo: '' },
      e.admin.token,
    );
    // Aprobada y de tipo agua, pero sin precios: sin agua para el cliente.
    expect(await e.estadoAgua()).not.toBe('disponible');
    const guardar = await e.m.llamar(
      'PUT',
      '/datos/mi-restaurante/agua',
      { modo: 'recarga', tamanos: [{ id: '20l', precio: 150, disponible: true }] },
      e.dueno.token,
    );
    expect(guardar.estado).toBe(200);
    expect(await e.estadoAgua()).toBe('disponible');
    // Si apaga su único botellón, el agua se vuelve a esconder.
    await e.m.DB.prepare(`UPDATE catalogo_ofertas SET disponible = 0 WHERE comercio_id = ?`)
      .bind(e.rid)
      .run();
    expect(await e.estadoAgua()).not.toBe('disponible');
  });
});
