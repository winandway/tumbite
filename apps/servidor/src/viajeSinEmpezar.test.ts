import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MINUTOS_ESPERA_TRABADA } from '@tumbite/compartido';
import { detectarTrabadas } from './cuentasTrabadas';
import { olvidarPaisesDePuntos } from './destinoEnElPais';
import { type Mundo, mundo } from './pruebas/agentesMundo';
import { EL_VIGIA } from './pruebas/comidaVe';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { MINUTOS_RECORDAR_INICIO, recordarViajesSinEmpezar } from './viajeSinEmpezar';
import type { Env } from './env';

/**
 * C-VIAJE-SIN-EMPEZAR (14 dic 2026, orden de Gerencia) — todos los países, Moto, Carro, Envíos y
 * Camiones. Caso real (viaje 595c9cac, Valencia): el conductor tocó «Llegué», se encontró con el
 * pasajero y viajaron sin meter el código ni deslizar «Empezar». Más de una hora en «llegó», sin
 * registrar el viaje ni el cobro, y nada lo detectaba.
 */
const ORIGEN = { lat: EL_VIGIA.lat, lng: EL_VIGIA.lng, direccion: 'Calle de ejemplo, entrada' };
const DESTINO = {
  lat: EL_VIGIA.lat + 0.02,
  lng: EL_VIGIA.lng + 0.02,
  direccion: 'Avenida de ejemplo',
};
const TARIFA = {
  base: 300,
  porKm: 120,
  porMinuto: 25,
  minimo: 800,
  porMinutoEspera: 50,
  cargoNoSePresento: 200,
};

beforeEach(() => {
  olvidarPaisesDePuntos();
  vi.stubGlobal('fetch', async (url: string | URL | Request) => {
    const u = String(url instanceof Request ? url.url : url);
    if (u.includes('places:searchNearby'))
      return Response.json({
        places: [{ addressComponents: [{ shortText: 'VE', types: ['country'] }] }],
      });
    return Response.json({ id: 'x', client_secret: 'cs' });
  });
});
afterEach(() => vi.unstubAllGlobals());

type Gerente = Awaited<ReturnType<Mundo['agente']>>;

/** El Gerente de El Vigía, con fondo para venderle saldo al conductor (en Venezuela la comisión es prepaga). */
async function gerenteDeLaZona(m: Mundo) {
  expect((await m.ciudad()).estado).toBe(200);
  const g = await m.agente('Gerente Ejemplo');
  expect((await m.fondo(g.id, 40_000)).estado).toBe(200);
  return g;
}

/** Un viaje de moto con «Llegué» marcado hace `minutos`, en la zona del Gerente. */
async function esperando(m: Mundo, gerente: Gerente, minutos: number) {
  const e = m.e.m;
  const admin = m.e.admin;
  const cliente = await e.cuenta('cliente', 'Ana Pasajera');
  await e.llamar('PUT', '/datos/admin/servicios/moto', { estado: 'disponible' }, admin.token);
  await e.llamar(
    'PUT',
    `/datos/admin/servicios/moto/zonas/${EL_VIGIA.id}`,
    { estado: 'disponible' },
    admin.token,
  );
  const t = await e.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    { servicio: 'moto', zona: EL_VIGIA.id, tarifa: TARIFA, motivo: 'Tarifa de prueba' },
    admin.token,
  );
  expect(t.estado, JSON.stringify(t.datos)).toBeLessThan(300);
  const c = await conductorDeMoto(e, ORIGEN, EL_VIGIA.id, 'moto');
  await e.DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
    .bind('+584147770099', '584147770099', c.id)
    .run();
  expect(
    (await m.como(gerente.cookie, 'POST', 'drivers/find', { telefono: '0414-7770099' })).estado,
  ).toBe(200);
  const venta = await m.como(gerente.cookie, 'POST', 'sales', {
    conductorId: c.id,
    monto: 2_000,
    idem: 'venta-viaje-sin-empezar',
  });
  expect(venta.estado, JSON.stringify(venta.datos)).toBe(201);
  const cot = await e.llamar(
    'POST',
    '/datos/viajes/cotizar',
    { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
    cliente.token,
  );
  expect(cot.estado, JSON.stringify(cot.datos)).toBe(201);
  const r = await e.llamar(
    'POST',
    '/datos/viajes',
    { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
    cliente.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const id = r.datos.viaje.id as string;
  expect(await c.paso(id, 'aceptar')).toBe(200);
  expect(await c.paso(id, 'llegue')).toBe(200);
  await e.DB.prepare("UPDATE viajes SET llego_en = datetime('now', ?) WHERE operacion_id = ?")
    .bind(`-${minutos} minutes`, id)
    .run();
  const estado = async () =>
    (
      await e.DB.prepare('SELECT estado FROM viajes WHERE operacion_id = ?')
        .bind(id)
        .first<{ estado: string }>()
    )?.estado;
  return { id, conductor: c, estado };
}

/** Los avisos guardados en la campana de una persona (lo que le llegó). */
const avisosDe = async (m: Mundo, usuario: string) =>
  (
    await m.e.m.DB.prepare('SELECT titulo_es AS titulo FROM avisos_enviados WHERE usuario_id = ?')
      .bind(usuario)
      .all<{ titulo: string }>()
  ).results.map((a) => a.titulo);

/** Lo que el viaje dejó en el libro, sin los identificadores (para comparar dos viajes). */
async function huellaDelLibro(m: Mundo, id: string, conductorId: string) {
  const { results } = await m.e.m.DB.prepare(
    `SELECT bolsillo, concepto, monto, cuenta_id = ?2 AS del_conductor FROM libro
      WHERE referencia LIKE '%' || ?1 || '%' ORDER BY bolsillo, concepto, monto`,
  )
    .bind(id, conductorId)
    .all();
  return results;
}

describe('C-VIAJE-SIN-EMPEZAR: el viaje que no empieza se recuerda, se ve y se puede cerrar con su pago', () => {
  it(`a los ${MINUTOS_RECORDAR_INICIO} minutos de «Llegué», al conductor y al pasajero les llega «¿Ya se encontraron?», una sola vez`, async () => {
    const m = await mundo();
    const g = await gerenteDeLaZona(m);
    const v = await esperando(m, g, MINUTOS_RECORDAR_INICIO - 1);
    const env = { DB: m.e.m.DB } as unknown as Env;
    const cliente = (await m.e.m.DB.prepare('SELECT cliente_id FROM operaciones WHERE id = ?')
      .bind(v.id)
      .first<{ cliente_id: string }>())!.cliente_id;
    expect(await recordarViajesSinEmpezar(env, m.e.m.DB)).toBe(0);
    await m.e.m.DB.prepare("UPDATE viajes SET llego_en = datetime('now', ?) WHERE operacion_id = ?")
      .bind(`-${MINUTOS_RECORDAR_INICIO + 1} minutes`, v.id)
      .run();
    expect(await recordarViajesSinEmpezar(env, m.e.m.DB)).toBe(1);
    expect(await avisosDe(m, v.conductor.id)).toContain('¿Ya se encontraron?');
    expect(await avisosDe(m, cliente)).toContain('¿Ya se encontraron?');
    // Nunca dos veces el mismo viaje.
    expect(await recordarViajesSinEmpezar(env, m.e.m.DB)).toBe(0);
  });

  it(`a los ${MINUTOS_ESPERA_TRABADA} minutos el viaje sale como trabado (Operación y el panel del Gerente)`, async () => {
    expect(MINUTOS_ESPERA_TRABADA).toBe(15);
    const m = await mundo();
    const g = await gerenteDeLaZona(m);
    const v = await esperando(m, g, MINUTOS_ESPERA_TRABADA + 1);
    const t = await detectarTrabadas(m.e.m.DB, []);
    expect(t.find((x) => x.referencia === v.id)?.motivo).toBe('viaje_trabado');
  });

  it('el equipo cierra como HECHO el viaje que sí ocurrió y el conductor recibe lo mismo que si lo hubiera terminado él', async () => {
    // Viaje normal: el conductor lo empieza con el código y lo termina.
    const m1 = await mundo();
    const v1 = await esperando(m1, await gerenteDeLaZona(m1), 1);
    const pin = async (m: Mundo, id: string) =>
      (await m.e.m.DB.prepare('SELECT pin_recogida AS p FROM viajes WHERE operacion_id = ?')
        .bind(id)
        .first<{ p: string }>())!.p;
    expect(await v1.conductor.paso(v1.id, 'iniciar', { pin: await pin(m1, v1.id) })).toBe(200);
    expect(await v1.conductor.paso(v1.id, 'terminar')).toBe(200);
    const normal = await huellaDelLibro(m1, v1.id, v1.conductor.id);
    expect(normal.length).toBeGreaterThan(0);

    // El mismo viaje, que nunca se empezó en la app: una hora en «llegó» y lo cierra el equipo.
    const m2 = await mundo();
    const v2 = await esperando(m2, await gerenteDeLaZona(m2), 60);
    const ruta = `/datos/admin/viajes/${v2.id}/cerrar-hecho-con-pago`;
    // Soporte entra a la ruta (como «cerrar sin empezar»), pero sin el permiso de aprobar dinero, no.
    const ayuda = await m2.e.m.cuenta('admin', 'Soporte Ayuda');
    await m2.e.m.llamar(
      'PUT',
      `/datos/admin/equipo/${ayuda.id}`,
      { perfil: 'soporte' },
      m2.e.admin.token,
    );
    const sinPermiso = await m2.e.m.llamar(
      'POST',
      ruta,
      { motivo: 'Viajaron sin empezar el viaje en la app.', autorizacion: 'Richard, 14 dic' },
      ayuda.token,
    );
    expect(sinPermiso.estado).toBe(403);
    expect(await v2.estado()).toBe('conductor_llego');
    // Sin motivo ni autorización, no.
    expect((await m2.e.m.llamar('POST', ruta, {}, m2.e.admin.token)).estado).toBe(400);
    const r = await m2.e.m.llamar(
      'POST',
      ruta,
      {
        motivo: 'Viajaron sin empezar el viaje en la app; el pasajero lo confirmó en el chat.',
        autorizacion: 'Richard, por Gerencia, 14 dic 2026',
      },
      m2.e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await v2.estado()).toBe('terminado');
    // Lo mismo en el libro, y la hora de espera NO se cobró.
    expect(await huellaDelLibro(m2, v2.id, v2.conductor.id)).toEqual(normal);
    expect(r.datos.totalFinal).toBe(
      (await m1.e.m.DB.prepare(
        'SELECT total_final_centavos AS t FROM viajes WHERE operacion_id = ?',
      )
        .bind(v1.id)
        .first<{ t: number }>())!.t,
    );
    // Queda en la auditoría con el motivo y quién lo autorizó.
    const a = await m2.e.m.DB.prepare(
      "SELECT despues_json AS detalle FROM auditoria_admin WHERE accion = 'viaje.cerrar_hecho_con_pago'",
    ).first<{ detalle: string }>();
    expect(a?.detalle).toContain('Richard, por Gerencia');
    // Una segunda vez no hace nada.
    expect(
      (
        await m2.e.m.llamar(
          'POST',
          ruta,
          { motivo: 'Otra vez el mismo viaje, por error.', autorizacion: 'Richard' },
          m2.e.admin.token,
        )
      ).estado,
    ).toBe(409);
  });
});
