import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { olvidarPaisesDePuntos } from '../destinoEnElPais';
import { evaluarViajeReal } from '../viajeReal';
import { medirViajeReal } from '../regalosDivoox';
import { CODIGO_CONFIRMAR_LEJOS, codigoPorPreferencia } from './viajeSinPin';
import { CODIGO_PRECIO_PUNTO_REAL } from './pinMataMapa';

/**
 * C-VIAJE-SIN-PIN (21 dic 2026, orden directa de Richard) — todos los países, Moto, Carro y todo
 * viaje de pasajeros. El pasajero ya no le da un código al conductor: el conductor marca «Llegué» y
 * «Ya tengo al pasajero · Iniciar viaje». El código queda como opción que el cliente enciende en su
 * perfil (como «Verify your rides» de Uber: en todos sus viajes o solo de noche). Las cuentas nacen
 * sin código y las que ya existían también quedan sin él. Al empezar, el pasajero puede avisar «No
 * estoy en el vehículo» y el viaje va a revisión. Ficha: docs/investigaciones-rea/2026-12-21-viaje-sin-pin.md.
 */
const ZONA = 'US-FL-MIAMI';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Calle 8, frente al parque' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Playa' };
const TARIFA = {
  base: 300,
  porKm: 120,
  porMinuto: 25,
  minimo: 800,
  porMinutoEspera: 50,
  cargoNoSePresento: 200,
};
/** Unos 2 km al sur (lejos del punto marcado). */
const A_2_KM = { lat: ORIGEN.lat - 0.018, lng: ORIGEN.lng };

beforeEach(() => {
  olvidarPaisesDePuntos();
  vi.stubGlobal('fetch', async (url: string | URL | Request) => {
    const u = String(url instanceof Request ? url.url : url);
    if (u.includes('places:searchNearby'))
      return Response.json({
        places: [{ addressComponents: [{ shortText: 'US', types: ['country'] }] }],
      });
    return Response.json({ id: 'x', client_secret: 'cs' });
  });
});
afterEach(() => vi.unstubAllGlobals());

async function ciudad(opciones: { modo?: 'siempre' | 'noche' } = {}) {
  const m = mundo(
    { GOOGLE_PLACES_KEY: 'llave-de-prueba-de-google-places-0001' },
    { host: 'staging.tumbite.com' },
  );
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Ana Pasajera');
  for (const ruta of ['/datos/admin/servicios/moto', `/datos/admin/servicios/moto/zonas/${ZONA}`])
    await m.llamar('PUT', ruta, { estado: 'disponible' }, admin.token);
  const t = await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    { servicio: 'moto', zona: ZONA, tarifa: TARIFA, motivo: 'Tarifa de prueba' },
    admin.token,
  );
  expect(t.estado).toBeLessThan(300);
  if (opciones.modo) {
    const r = await m.llamar(
      'PUT',
      '/datos/cuentas/codigo-viaje',
      { modo: opciones.modo },
      cliente.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  }
  const c = await conductorDeMoto(m, ORIGEN, ZONA, 'moto');
  const cot = (
    await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
      cliente.token,
    )
  ).datos.cotizacion as { id: string };
  const r = await m.llamar(
    'POST',
    '/datos/viajes',
    { cotizacionId: cot.id, metodoPago: 'efectivo' },
    cliente.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const id = r.datos.viaje.id as string;
  expect(await c.paso(id, 'aceptar')).toBe(200);
  const viaje = async () =>
    (await m.llamar('GET', `/datos/viajes/${id}`, undefined, cliente.token)).datos.viaje as {
      pin: string | null;
      pinRequerido: boolean;
      estado: string;
      noAbordo?: { puede: boolean; reportado: boolean } | null;
    };
  let n = 0;
  const paso = async (nombre: string, cuerpo: unknown = {}) => {
    n++;
    const res = await m.crudo(`/datos/conductor/operaciones/${id}/${nombre}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${c.token}`,
        'content-type': 'application/json',
        'idempotency-key': `viaje-sin-pin-${nombre}-${n}`,
      },
      body: JSON.stringify(cuerpo),
    });
    return {
      estado: res.status,
      datos: (await res.json().catch(() => ({}))) as { error?: string; codigo?: string },
    };
  };
  const ir = (p: { lat: number; lng: number }) =>
    m.DB.prepare(
      "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(p.lat, p.lng, c.id)
      .run();
  const estado = async () =>
    (await m.DB.prepare('SELECT estado, pin_requerido FROM viajes WHERE operacion_id = ?')
      .bind(id)
      .first<{ estado: string; pin_requerido: number }>()) ?? { estado: '', pin_requerido: -1 };
  return { m, cliente, c, id, viaje, paso, ir, estado };
}

describe('C-VIAJE-SIN-PIN: el viaje de pasajeros empieza sin código', { timeout: 30_000 }, () => {
  it('una cuenta nueva no tiene código: no lo ve, y «Llegué» + «Iniciar» empiezan sin escribirlo', async () => {
    const e = await ciudad();
    const pref = await e.m.llamar('GET', '/datos/cuentas/codigo-viaje', undefined, e.cliente.token);
    expect(pref.datos).toEqual({ modo: 'apagado' });
    expect((await e.estado()).pin_requerido).toBe(0);
    const v = await e.viaje();
    expect(v.pinRequerido).toBe(false);
    expect(v.pin).toBeNull();
    expect((await e.paso('llegue')).estado).toBe(200);
    // Un código escrito por una app vieja no cuenta ni traba: no hay código que comprobar.
    expect((await e.paso('iniciar', { pin: '0000' })).estado).toBe(200);
    expect((await e.estado()).estado).toBe('en_curso');
    const intentos = await e.m.DB.prepare(
      'SELECT COUNT(*) AS n FROM intentos_codigo_viaje WHERE operacion_id = ?',
    )
      .bind(e.id)
      .first<{ n: number }>();
    expect(intentos?.n).toBe(0);
  });

  it('con el código encendido en el perfil, el viaje lo pide como siempre', async () => {
    const e = await ciudad({ modo: 'siempre' });
    expect((await e.estado()).pin_requerido).toBe(1);
    const v = await e.viaje();
    expect(v.pinRequerido).toBe(true);
    expect(v.pin).toMatch(/^\d{4}$/);
    expect((await e.paso('llegue')).estado).toBe(200);
    expect((await e.paso('iniciar')).estado).toBe(400);
    expect((await e.paso('iniciar', { pin: v.pin })).estado).toBe(200);
  });

  it('el cliente enciende y apaga su código; solo acepta los tres modos', async () => {
    const m = mundo();
    const cli = await m.cuenta('cliente', 'Luis Pasajero');
    const poner = (modo: unknown) =>
      m.llamar('PUT', '/datos/cuentas/codigo-viaje', { modo }, cli.token);
    expect((await poner('noche')).estado).toBe(200);
    expect(
      (await m.llamar('GET', '/datos/cuentas/codigo-viaje', undefined, cli.token)).datos,
    ).toEqual({ modo: 'noche' });
    expect((await poner('apagado')).estado).toBe(200);
    expect(
      (await m.llamar('GET', '/datos/cuentas/codigo-viaje', undefined, cli.token)).datos,
    ).toEqual({ modo: 'apagado' });
    expect((await poner('a veces')).estado).toBe(400);
    // Nadie más que el propio cliente: sin sesión, no.
    expect((await m.llamar('PUT', '/datos/cuentas/codigo-viaje', { modo: 'siempre' })).estado).toBe(
      401,
    );
  });

  it('«solo de noche» pide el código de 9 p. m. a 6 a. m. en la hora de la ciudad', () => {
    const tz = 'America/New_York';
    expect(codigoPorPreferencia('apagado', new Date('2026-12-21T03:00:00Z'), tz)).toBe(false);
    expect(codigoPorPreferencia('siempre', new Date('2026-12-21T17:00:00Z'), tz)).toBe(true);
    // 22:00 en Nueva York (03:00 UTC) es de noche; 12:00 (17:00 UTC) es de día.
    expect(codigoPorPreferencia('noche', new Date('2026-12-21T03:00:00Z'), tz)).toBe(true);
    expect(codigoPorPreferencia('noche', new Date('2026-12-21T17:00:00Z'), tz)).toBe(false);
  });

  it('a más de 1 km del punto: Driver confirma que va con el pasajero, y el pasajero acepta el precio desde ahí', async () => {
    const e = await ciudad();
    expect((await e.paso('llegue')).estado).toBe(200);
    await e.ir(A_2_KM);
    const sinConfirmar = await e.paso('iniciar', { conPasajero: false });
    expect(sinConfirmar.estado).toBe(409);
    expect(sinConfirmar.datos.codigo).toBe(CODIGO_CONFIRMAR_LEJOS);
    // Con la confirmación, el precio desde el punto real lo acepta el pasajero en su app.
    const conPasajero = await e.paso('iniciar', { conPasajero: true });
    expect(conPasajero.estado, JSON.stringify(conPasajero.datos)).toBe(409);
    expect(conPasajero.datos.codigo).toBe(CODIGO_PRECIO_PUNTO_REAL);
    const propuesta = (
      (await e.m.llamar('GET', `/datos/viajes/${e.id}`, undefined, e.cliente.token)).datos
        .viaje as {
        recogidaReal: { totalNuevo: number } | null;
      }
    ).recogidaReal;
    expect(propuesta?.totalNuevo).toBeGreaterThan(0);
    expect(
      (
        await e.m.llamar(
          'POST',
          `/datos/viajes/${e.id}/recogida-real`,
          { aceptar: true, totalVisto: propuesta?.totalNuevo },
          e.cliente.token,
        )
      ).estado,
    ).toBe(200);
    expect((await e.paso('iniciar', { conPasajero: true })).estado).toBe(200);
    expect((await e.estado()).estado).toBe('en_curso');
    // El sí del pasajero queda guardado: la recogida pasó al punto real con su precio.
    const cambio = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM cambios_viaje WHERE operacion_id = ? AND tipo = 'recogida' AND actor = 'cliente'",
    )
      .bind(e.id)
      .first<{ n: number }>();
    expect(cambio?.n).toBe(1);
  });

  it('a más de 1 km con el mismo precio (precio de la zona): empieza con la confirmación y queda la alerta', async () => {
    const e = await ciudad();
    expect((await e.paso('llegue')).estado).toBe(200);
    await e.ir(A_2_KM);
    await e.m.DB.prepare(
      `UPDATE cotizaciones_viaje SET desglose_json = json_set(COALESCE(desglose_json, '{}'), '$.precioZona', 1)
        WHERE operacion_id = ?`,
    )
      .bind(e.id)
      .run();
    expect((await e.paso('iniciar', { conPasajero: false })).datos.codigo).toBe(
      CODIGO_CONFIRMAR_LEJOS,
    );
    expect((await e.paso('iniciar', { conPasajero: true })).estado).toBe(200);
    const al = await e.m.DB.prepare(
      "SELECT detalle FROM alertas_regalo WHERE operacion_id = ? AND tipo = 'inicio_fuera_recogida'",
    )
      .bind(e.id)
      .first<{ detalle: string }>();
    expect(al?.detalle).toContain('sin código');
    expect(al?.detalle).toContain('Ya tengo al pasajero');
  });

  it('una Driver de antes (sin la pregunta) no queda trabada a más de 1 km: su «Iniciar» cuenta como confirmación y queda la alerta', async () => {
    const e = await ciudad();
    expect((await e.paso('llegue')).estado).toBe(200);
    await e.ir(A_2_KM);
    await e.m.DB.prepare(
      `UPDATE cotizaciones_viaje SET desglose_json = json_set(COALESCE(desglose_json, '{}'), '$.precioZona', 1)
        WHERE operacion_id = ?`,
    )
      .bind(e.id)
      .run();
    // Driver 0.1.160 y anteriores no conocen «¿Tu pasajero ya va contigo?»: no mandan `conPasajero`.
    const r = await e.paso('iniciar', {});
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect((await e.estado()).estado).toBe('en_curso');
    const al = await e.m.DB.prepare(
      "SELECT detalle FROM alertas_regalo WHERE operacion_id = ? AND tipo = 'inicio_fuera_recogida'",
    )
      .bind(e.id)
      .first<{ detalle: string }>();
    expect(al?.detalle).toContain('sin código');
    expect(al?.detalle).toContain('Driver sin la pregunta');
  });

  it('sin «Llegué» y sin código no se salta al viaje: primero se marca la llegada', async () => {
    const e = await ciudad();
    const r = await e.paso('iniciar');
    expect(r.estado).toBe(409);
    // C-INGLES-PRINCIPAL: el mensaje llega traducido («I’ve arrived») si la app pide inglés.
    expect(r.datos.error).toMatch(/Llegué|I’ve arrived/);
    expect((await e.estado()).estado).toBe('asignado');
  });

  it('«No estoy en el vehículo»: queda el reporte, la alerta y el aviso; solo el pasajero y con el viaje en curso', async () => {
    const e = await ciudad();
    const reportar = (token: string) =>
      e.m.llamar('POST', `/datos/viajes/${e.id}/no-estoy-en-el-vehiculo`, {}, token);
    // Antes de empezar no hay nada que reportar.
    expect((await reportar(e.cliente.token)).estado).toBe(409);
    expect((await e.paso('llegue')).estado).toBe(200);
    expect((await e.paso('iniciar')).estado).toBe(200);
    expect((await e.viaje()).noAbordo).toEqual({ puede: true, reportado: false });
    const otro = await e.m.cuenta('cliente', 'Otra Persona');
    expect((await reportar(otro.token)).estado).toBe(404);
    expect((await reportar(e.cliente.token)).estado).toBe(200);
    // Dos toques no duplican nada.
    expect((await reportar(e.cliente.token)).estado).toBe(200);
    const filas = await e.m.DB.prepare(
      'SELECT COUNT(*) AS n FROM reportes_no_abordo WHERE operacion_id = ?',
    )
      .bind(e.id)
      .first<{ n: number }>();
    expect(filas?.n).toBe(1);
    const al = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM alertas_regalo WHERE operacion_id = ? AND tipo = 'pasajero_no_abordo'",
    )
      .bind(e.id)
      .first<{ n: number }>();
    expect(al?.n).toBe(1);
    expect((await e.viaje()).noAbordo).toEqual({ puede: true, reportado: true });
    const aviso = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM avisos_enviados WHERE usuario_id = ? AND titulo_es LIKE '%no está en el vehículo%'",
    )
      .bind(e.c.id)
      .first<{ n: number }>();
    expect(aviso?.n).toBe(1);
  });

  it('la medida del regalo lee el aviso: sin aviso no hay motivo, con aviso «pasajero_no_abordo»', async () => {
    const e = await ciudad();
    expect((await e.paso('llegue')).estado).toBe(200);
    expect((await e.paso('iniciar')).estado).toBe(200);
    const medir = async () =>
      (await medirViajeReal(e.m.DB, { operacionId: e.id, conductorId: e.c.id, alTerminar: false }))
        ?.motivos ?? [];
    expect(await medir()).not.toContain('pasajero_no_abordo');
    const r = await e.m.llamar(
      'POST',
      `/datos/viajes/${e.id}/no-estoy-en-el-vehiculo`,
      {},
      e.cliente.token,
    );
    expect(r.estado).toBe(200);
    expect(await medir()).toContain('pasajero_no_abordo');
  });

  it('un viaje que el pasajero reportó no se paga solo con dinero de Divoox (va a revisión)', () => {
    const real = {
      cotizadaM: 5000,
      cotizadaS: 600,
      recorridoM: 5200,
      duracionS: 640,
      alDestinoM: 40,
      pasajeroCerca: 0,
      pasajeroLejos: 0,
    };
    expect(evaluarViajeReal(real)).toEqual([]);
    expect(evaluarViajeReal({ ...real, pasajeroNoAbordo: true })).toEqual(['pasajero_no_abordo']);
  });
});
