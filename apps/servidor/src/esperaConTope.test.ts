import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MINUTOS_ESPERA_TRABADA } from '@tumbite/compartido';
import { detectarTrabadas, revisarCuentasTrabadas } from './cuentasTrabadas';
import { olvidarPaisesDePuntos } from './destinoEnElPais';
import { type Mundo, mundo } from './pruebas/agentesMundo';
import { EL_VIGIA } from './pruebas/comidaVe';
import { conductorDeMoto } from './pruebas/conductorMoto';

/**
 * C-ESPERA-CON-TOPE (12 dic 2026, orden de Richard) — todos los países, Moto, Carro, Envíos y
 * Camiones. Caso real (Ciudad Guayana): un conductor quedó casi dos horas en «esperando al pasajero»,
 * sin poder tomar otro viaje, y nadie en la ciudad podía soltarlo. Regla: media hora con «Llegué»
 * marcado y el viaje sin empezar ya es un viaje trabado; lo ve el Gerente de SU zona y lo cierra él,
 * sin cargo para nadie.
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
    idem: 'venta-espera-con-tope',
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

describe('C-ESPERA-CON-TOPE: la espera del pasajero tiene tope y el Gerente de la zona la cierra', () => {
  it(`a los ${MINUTOS_ESPERA_TRABADA} minutos de «Llegué» sin empezar, el viaje sale como trabado; antes no`, async () => {
    const m = await mundo();
    const v = await esperando(m, await gerenteDeLaZona(m), MINUTOS_ESPERA_TRABADA - 10);
    expect(await detectarTrabadas(m.DB, [])).toEqual([]);
    await m.DB.prepare("UPDATE viajes SET llego_en = datetime('now', ?) WHERE operacion_id = ?")
      .bind(`-${MINUTOS_ESPERA_TRABADA + 1} minutes`, v.id)
      .run();
    expect(await detectarTrabadas(m.DB, [])).toEqual([
      expect.objectContaining({
        conductorId: v.conductor.id,
        motivo: 'viaje_trabado',
        referencia: v.id,
        zonaId: EL_VIGIA.id,
      }),
    ]);
  });

  it('seguimiento por incidente sin información interna ni contactos repetidos', async () => {
    const m = await mundo();
    const g = await gerenteDeLaZona(m);
    const v = await esperando(m, g, MINUTOS_ESPERA_TRABADA + 5);
    await revisarCuentasTrabadas(undefined, m.DB, await detectarTrabadas(m.DB, []));
    const leer = async () =>
      (await m.como(g.cookie, 'GET', 'team/stuck')).datos as {
        cuentas: { conductorId: string; incidentes: string[]; estado: string }[];
      };
    const caso = (await leer()).cuentas.find((x) => x.conductorId === v.conductor.id)!;
    expect(caso).toMatchObject({ estado: 'pendiente' });
    expect(Object.keys(caso).sort()).toEqual([
      'avisos',
      'conductorId',
      'estado',
      'incidentes',
      'motivos',
      'nombre',
    ]);
    const guardar = (incidentes: string[]) =>
      m.como(g.cookie, 'POST', `team/stuck/${v.conductor.id}/contact`, { incidentes });
    expect((await guardar(['ajeno'])).estado).toBe(409);
    for (let i = 0; i < 2; i++) expect((await guardar(caso.incidentes)).estado).toBe(200);
    expect((await leer()).cuentas).toContainEqual(
      expect.objectContaining({ estado: 'contactado' }),
    );
    expect(await v.estado()).not.toBe('cancelado');
    await m.DB.prepare(
      "UPDATE cuentas_trabadas SET resuelta_en=datetime('now') WHERE conductor_id=?",
    )
      .bind(v.conductor.id)
      .run();
    expect((await leer()).cuentas).toContainEqual(expect.objectContaining({ estado: 'resuelto' }));
    expect((await guardar(caso.incidentes)).estado).toBe(409);
    await revisarCuentasTrabadas(undefined, m.DB, await detectarTrabadas(m.DB, []));
    expect((await leer()).cuentas).toContainEqual(expect.objectContaining({ estado: 'pendiente' }));
  });

  it('C-EQUIPO-GRANDE-SE-BUSCA: el viaje trabado sale primero, aunque haya seguimientos más viejos', async () => {
    const m = await mundo();
    const g = await gerenteDeLaZona(m);
    const v = await esperando(m, g, MINUTOS_ESPERA_TRABADA + 5);
    await revisarCuentasTrabadas(undefined, m.DB, await detectarTrabadas(m.DB, []));
    const otro = await m.conductor('Otro Conductor', 0);
    await m.DB.prepare(
      `INSERT INTO cuentas_trabadas (id, conductor_id, motivo, referencia, zona_id, desde)
       VALUES ('vieja', ?, 'sin_conectarse', 'vieja', ?, '2020-01-01 00:00:00')`,
    )
      .bind(otro.id, EL_VIGIA.id)
      .run();
    const { cuentas } = (await m.como(g.cookie, 'GET', 'team/stuck')).datos;
    expect(cuentas.map((x: { conductorId: string }) => x.conductorId)).toEqual([
      v.conductor.id,
      otro.id,
    ]);
  });

  it('el Gerente de la zona lo cierra desde su panel: sin cargo, sin deuda y el conductor queda libre', async () => {
    const m = await mundo();
    const gerente = await gerenteDeLaZona(m);
    const v = await esperando(m, gerente, MINUTOS_ESPERA_TRABADA + 5);
    await revisarCuentasTrabadas(undefined, m.DB, await detectarTrabadas(m.DB, []));

    const lista = await m.como(gerente.cookie, 'GET', 'team/stuck');
    expect(JSON.stringify(lista.datos)).toContain(v.conductor.id);

    const r = await m.como(gerente.cookie, 'POST', `team/stuck/${v.conductor.id}/close-trip`);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await v.estado()).toBe('cancelado');
    const fila = await m.DB.prepare(
      `SELECT (SELECT COUNT(*) FROM deudas_pasajero d WHERE d.operacion_id = ?1) AS deudas,
              (SELECT COUNT(*) FROM conductor_ocupacion o WHERE o.conductor_id = ?2) AS ocupado,
              (SELECT despues_json FROM auditoria_admin a
                WHERE a.accion = 'viaje.cerrar_trabado' AND a.actor_id = ?3) AS firma`,
    )
      .bind(v.id, v.conductor.id, gerente.usuarioId)
      .first<{ deudas: number; ocupado: number; firma: string | null }>();
    expect(fila?.deudas).toBe(0);
    expect(fila?.ocupado).toBe(0);
    expect(fila?.firma).toContain('gerente_de_zona');
    // Otra vez: ya no hay nada que cerrar (y no cancela nada más).
    expect(
      (await m.como(gerente.cookie, 'POST', `team/stuck/${v.conductor.id}/close-trip`)).estado,
    ).toBe(409);
  });

  it('el Gerente de OTRA zona no lo cierra, y quien no es Gerente tampoco', async () => {
    const m = await mundo();
    // Otra zona de Venezuela, copia de El Vigía con su propio id y nombre.
    const cols = (
      await m.DB.prepare('PRAGMA table_info(zonas)').all<{ name: string }>()
    ).results.map((x) => x.name);
    const resto = cols.filter((x) => x !== 'id' && x !== 'nombre').join(', ');
    await m.DB.prepare(
      `INSERT INTO zonas (id, nombre, ${resto}) SELECT 'VE-PRU-ZONADOS', 'Zona Dos', ${resto} FROM zonas WHERE id = ?`,
    )
      .bind(EL_VIGIA.id)
      .run();
    const deOtra = await m.agente('Gerente de otra ciudad', 'VE-PRU-ZONADOS');
    const v = await esperando(m, await gerenteDeLaZona(m), MINUTOS_ESPERA_TRABADA + 5);
    await revisarCuentasTrabadas(undefined, m.DB, await detectarTrabadas(m.DB, []));
    expect((await m.como(deOtra.cookie, 'GET', 'team/stuck')).datos.cuentas).toEqual([]);
    const incidente = await m.DB.prepare('SELECT id FROM cuentas_trabadas WHERE conductor_id=?')
      .bind(v.conductor.id)
      .first<{ id: string }>();
    expect(
      (
        await m.como(deOtra.cookie, 'POST', `team/stuck/${v.conductor.id}/contact`, {
          incidentes: [incidente!.id],
        })
      ).estado,
    ).toBe(409);
    const r = await m.como(deOtra.cookie, 'POST', `team/stuck/${v.conductor.id}/close-trip`);
    expect(r.estado).toBe(409);
    expect(await v.estado()).toBe('conductor_llego');
    const sinSesion = await m.e.m.llamar(
      'POST',
      `/datos/agent/team/stuck/${v.conductor.id}/close-trip`,
    );
    expect(sinSesion.estado).toBe(401);
    expect(await v.estado()).toBe('conductor_llego');
  });

  it('«el viaje sí se hizo»: se cierra con su motivo y pasa a revisión, sin cobrar ni pagar nada solo', async () => {
    const m = await mundo();
    const gerente = await gerenteDeLaZona(m);
    const v = await esperando(m, gerente, MINUTOS_ESPERA_TRABADA + 5);
    await revisarCuentasTrabadas(undefined, m.DB, await detectarTrabadas(m.DB, []));
    // Quedó una propuesta de precio «desde aquí» sin responder (el caso real: 1,35 en vez de 4,16).
    await m.DB.prepare(
      "INSERT INTO inicios_viaje (operacion_id, precio_estado) VALUES (?, 'pendiente')",
    )
      .bind(v.id)
      .run();
    const antes = await m.DB.prepare(
      'SELECT COUNT(*) AS n, COALESCE(SUM(monto), 0) AS suma FROM movimientos',
    ).first<{ n: number; suma: number }>();

    const r = await m.como(gerente.cookie, 'POST', `team/stuck/${v.conductor.id}/close-trip`, {
      hecho: true,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const fila = await m.DB.prepare(
      `SELECT v.estado, v.motivo_transicion AS motivo,
              (SELECT precio_estado FROM inicios_viaje i WHERE i.operacion_id = v.operacion_id) AS propuesta,
              (SELECT detalle FROM alertas_regalo a
                WHERE a.operacion_id = v.operacion_id AND a.tipo = 'viaje_hecho_sin_iniciar') AS alerta,
              (SELECT COUNT(*) FROM conductor_ocupacion o WHERE o.conductor_id = ?2) AS ocupado,
              (SELECT COUNT(*) FROM deudas_pasajero d WHERE d.operacion_id = v.operacion_id) AS deudas
         FROM viajes v WHERE v.operacion_id = ?1`,
    )
      .bind(v.id, v.conductor.id)
      .first<Record<string, unknown>>();
    expect(fila).toMatchObject({
      estado: 'cancelado',
      motivo: 'cerrado_por_soporte_viaje_hecho',
      propuesta: 'rechazado',
      ocupado: 0,
      deudas: 0,
    });
    expect(String(fila?.alerta)).toMatch(
      /HECHO.*precio acordado 10\.42 USD.*No se cobró ni se pagó/,
    );
    // Ni un movimiento de dinero nuevo: lo decide el equipo al revisar.
    expect(
      await m.DB.prepare(
        'SELECT COUNT(*) AS n, COALESCE(SUM(monto), 0) AS suma FROM movimientos',
      ).first(),
    ).toEqual(antes);
  });

  it('desde la ficha del viaje el equipo lo cierra sin esperar a la lista; uno ya cerrado, no', async () => {
    const m = await mundo();
    const v = await esperando(m, await gerenteDeLaZona(m), 2);
    const ruta = `/datos/admin/viajes/${v.id}/cerrar-sin-empezar`;
    // Quien no es del equipo no lo cierra.
    expect((await m.e.m.llamar('POST', ruta, { hecho: false }, v.conductor.token)).estado).toBe(
      403,
    );
    // Sin cuerpo (como los paneles de antes) vale «no se hizo».
    const r = await m.e.m.llamar('POST', ruta, undefined, m.e.admin.token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await v.estado()).toBe('cancelado');
    expect(
      await m.DB.prepare(
        "SELECT COUNT(*) AS n FROM alertas_regalo WHERE tipo = 'viaje_hecho_sin_iniciar'",
      ).first(),
    ).toEqual({ n: 0 });
    expect((await m.e.m.llamar('POST', ruta, { hecho: false }, m.e.admin.token)).estado).toBe(409);
  });

  it('un viaje que ya está en curso no se cierra por esta vía', async () => {
    const m = await mundo();
    const v = await esperando(m, await gerenteDeLaZona(m), 2);
    const pin = (
      await m.DB.prepare('SELECT pin_recogida AS pin FROM viajes WHERE operacion_id = ?')
        .bind(v.id)
        .first<{ pin: string }>()
    )?.pin;
    expect(await v.conductor.paso(v.id, 'iniciar', { pin })).toBe(200);
    const r = await m.e.m.llamar(
      'POST',
      `/datos/admin/viajes/${v.id}/cerrar-sin-empezar`,
      { hecho: true },
      m.e.admin.token,
    );
    expect(r.estado).toBe(409);
    expect(await v.estado()).toBe('en_curso');
  });
});
