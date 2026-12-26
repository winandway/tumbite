import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { olvidarPaisesDePuntos } from '../destinoEnElPais';
import { CODIGO_CONFIRMAR_LEJOS } from './viajeSinPin';
import { CODIGO_PRECIO_PUNTO_REAL } from './pinMataMapa';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026, orden de Richard) — todos los países, Moto, Carro y
 * todo viaje de pasajeros. Quien marcó «Llegué» en la recogida y olvidó iniciar no pierde plata al
 * iniciar tarde; y si va rodando sin iniciar, a los 500 m se enteran el equipo y el pasajero, una vez.
 * Ficha: docs/investigaciones-rea/2026-12-26-inicio-de-viaje-sin-codigo.md.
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
/** Un punto a `m` metros de la recogida: al norte (hacia el destino) o al sur (negativo). */
const aMetros = (m: number) => ({ lat: ORIGEN.lat + m / 111_195, lng: ORIGEN.lng });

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

async function viajeAceptado(servicio: 'moto' | 'carro' = 'moto') {
  const m = mundo(
    { GOOGLE_PLACES_KEY: 'llave-de-prueba-de-google-places-0001' },
    { host: 'staging.tumbite.com' },
  );
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Ana Pasajera');
  for (const ruta of [
    `/datos/admin/servicios/${servicio}`,
    `/datos/admin/servicios/${servicio}/zonas/${ZONA}`,
  ])
    await m.llamar('PUT', ruta, { estado: 'disponible' }, admin.token);
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    { servicio, zona: ZONA, tarifa: TARIFA, motivo: 'Tarifa de prueba' },
    admin.token,
  );
  const c = await conductorDeMoto(m, ORIGEN, ZONA, servicio);
  const cot = (
    await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio, origen: ORIGEN, destino: DESTINO },
      cliente.token,
    )
  ).datos.cotizacion as { id: string; total: number };
  const r = await m.llamar(
    'POST',
    '/datos/viajes',
    { cotizacionId: cot.id, metodoPago: 'efectivo' },
    cliente.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const id = r.datos.viaje.id as string;
  expect(await c.paso(id, 'aceptar')).toBe(200);
  let n = 0;
  const paso = async (nombre: string, cuerpo: unknown = {}) => {
    n++;
    const res = await m.crudo(`/datos/conductor/operaciones/${id}/${nombre}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${c.token}`,
        'content-type': 'application/json',
        'idempotency-key': `inicio-olvidado-${nombre}-${n}`,
      },
      body: JSON.stringify(cuerpo),
    });
    return {
      estado: res.status,
      datos: (await res.json().catch(() => ({}))) as { error?: string; codigo?: string },
    };
  };
  /** Mueve la ficha del conductor sin pasar por su app (el salto grande no es de esta prueba). */
  const ir = (p: { lat: number; lng: number }) =>
    m.DB.batch([
      m.DB.prepare(
        "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
      ).bind(p.lat, p.lng, c.id),
      m.DB.prepare('DELETE FROM ubicaciones_recientes WHERE usuario_id = ?').bind(c.id),
    ]);
  /** Una lectura del GPS como la manda Driver. */
  const lectura = async (p: { lat: number; lng: number }, precision = 10, segundos = 20) => {
    // Como si hubieran pasado `segundos` desde la anterior (en las pruebas todo es el mismo instante).
    await m.DB.batch([
      m.DB.prepare(
        'UPDATE ubicaciones_recientes SET creado_en = datetime(creado_en, ?) WHERE usuario_id = ?',
      ).bind(`-${segundos} seconds`, c.id),
      m.DB.prepare(
        'UPDATE repartidores SET ubicacion_en = datetime(ubicacion_en, ?) WHERE usuario_id = ?',
      ).bind(`-${segundos} seconds`, c.id),
    ]);
    return m.llamar(
      'POST',
      '/datos/repartidor/ubicacion',
      { ...p, precision, viajeId: id },
      c.token,
    );
  };
  const total = async () =>
    (
      await m.DB.prepare(
        'SELECT q.total FROM viajes v JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id WHERE v.operacion_id = ?',
      )
        .bind(id)
        .first<{ total: number }>()
    )?.total;
  const alertas = async (tipo: string) =>
    (
      await m.DB.prepare('SELECT detalle FROM alertas_regalo WHERE operacion_id = ? AND tipo = ?')
        .bind(id, tipo)
        .all<{ detalle: string }>()
    ).results;
  const avisosAlPasajero = async () =>
    (
      await m.DB.prepare(
        "SELECT titulo_es, cuerpo_es, titulo_en FROM avisos_enviados WHERE usuario_id = ? AND json_extract(datos_json, '$.paso') = 'sin_iniciar'",
      )
        .bind(cliente.id)
        .all<{ titulo_es: string; cuerpo_es: string; titulo_en: string }>()
    ).results;
  const estado = async () =>
    (
      await m.DB.prepare('SELECT estado FROM viajes WHERE operacion_id = ?')
        .bind(id)
        .first<{ estado: string }>()
    )?.estado;
  return { m, cliente, c, id, cot, paso, ir, lectura, total, alertas, avisosAlPasajero, estado };
}

describe('Quien llegó a la recogida e inicia tarde cobra lo acordado', { timeout: 30_000 }, () => {
  it.each(['moto', 'carro'] as const)(
    '%s: «Llegué» en la recogida, rueda 3 km e inicia: precio intacto y nota de inicio tarde',
    async (servicio) => {
      const e = await viajeAceptado(servicio);
      await e.ir(ORIGEN);
      expect((await e.paso('llegue')).estado).toBe(200);
      await e.ir(aMetros(3000));
      // La confirmación de siempre a más de 1 km sigue.
      expect((await e.paso('iniciar', { conPasajero: false })).datos.codigo).toBe(
        CODIGO_CONFIRMAR_LEJOS,
      );
      const r = await e.paso('iniciar', { conPasajero: true });
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      expect(await e.estado()).toBe('en_curso');
      expect(await e.total()).toBe(e.cot.total);
      const propuesta = await e.m.DB.prepare(
        'SELECT precio_estado, total_nuevo FROM inicios_viaje WHERE operacion_id = ?',
      )
        .bind(e.id)
        .first<{ precio_estado: string | null; total_nuevo: number | null }>();
      expect(propuesta?.total_nuevo ?? null).toBeNull();
      expect((await e.alertas('inicio_tarde'))[0]?.detalle).toContain('inicio tarde');
    },
  );

  it('una Driver vieja, sin la pregunta, tampoco queda trabada ni pierde precio', async () => {
    const e = await viajeAceptado();
    await e.ir(ORIGEN);
    expect((await e.paso('llegue')).estado).toBe(200);
    await e.ir(aMetros(3000));
    expect((await e.paso('iniciar')).estado).toBe(200);
    expect(await e.total()).toBe(e.cot.total);
  });

  it('«Llegué» a 2 km (nunca estuvo en la recogida): siguen la confirmación y el precio desde el punto real', async () => {
    const e = await viajeAceptado();
    await e.ir(aMetros(-2000));
    expect((await e.paso('llegue')).estado).toBe(200);
    expect((await e.paso('iniciar', { conPasajero: false })).datos.codigo).toBe(
      CODIGO_CONFIRMAR_LEJOS,
    );
    expect((await e.paso('iniciar', { conPasajero: true })).datos.codigo).toBe(
      CODIGO_PRECIO_PUNTO_REAL,
    );
    expect(await e.estado()).toBe('conductor_llego');
  });
});

describe(
  'Rueda sin iniciar: a los 500 m se enteran el equipo y el pasajero',
  { timeout: 30_000 },
  () => {
    it('una sola alerta y un solo aviso, aunque siga rodando; y el viaje NO se inicia solo', async () => {
      const e = await viajeAceptado();
      await e.ir(ORIGEN);
      expect((await e.paso('llegue')).estado).toBe(200);
      await e.lectura(aMetros(300));
      expect(await e.alertas('rodando_sin_iniciar')).toHaveLength(0);
      for (const metros of [600, 900, 1300]) await e.lectura(aMetros(metros));
      const al = await e.alertas('rodando_sin_iniciar');
      expect(al).toHaveLength(1);
      expect(al[0]?.detalle).toMatch(/sin iniciar/i);
      const avisos = await e.avisosAlPasajero();
      expect(avisos).toHaveLength(1);
      expect(avisos[0]?.titulo_es).toBe('¿Ya vas en el vehículo?');
      expect(avisos[0]?.titulo_en).toBe('Are you in the vehicle?');
      expect(await e.estado()).toBe('conductor_llego');
    });

    it('un salto del GPS no avisa a nadie: hacen falta dos lecturas seguidas rodando', async () => {
      const e = await viajeAceptado();
      await e.ir(ORIGEN);
      expect((await e.paso('llegue')).estado).toBe(200);
      await e.lectura(ORIGEN);
      await e.lectura(aMetros(700), 10, 30);
      expect(await e.alertas('rodando_sin_iniciar')).toHaveLength(0);
      expect(await e.avisosAlPasajero()).toHaveLength(0);
      await e.lectura(ORIGEN, 10, 30);
      expect(await e.alertas('rodando_sin_iniciar')).toHaveLength(0);
    });

    it('lejos pero caminando o parado tampoco', async () => {
      const e = await viajeAceptado();
      await e.ir(ORIGEN);
      expect((await e.paso('llegue')).estado).toBe(200);
      await e.ir(aMetros(700));
      for (const metros of [700, 720, 740, 760]) await e.lectura(aMetros(metros));
      expect(await e.alertas('rodando_sin_iniciar')).toHaveLength(0);
    });

    it('con el viaje iniciado no avisa nada', async () => {
      const e = await viajeAceptado();
      await e.ir(ORIGEN);
      expect((await e.paso('llegue')).estado).toBe(200);
      expect((await e.paso('iniciar', { conPasajero: false })).estado).toBe(200);
      await e.lectura(aMetros(900));
      expect(await e.alertas('rodando_sin_iniciar')).toHaveLength(0);
      expect(await e.avisosAlPasajero()).toHaveLength(0);
    });

    it('«Llegué» lejos y todavía va hacia la recogida: no es un viaje olvidado', async () => {
      const e = await viajeAceptado();
      await e.ir(aMetros(-2000));
      expect((await e.paso('llegue')).estado).toBe(200);
      await e.lectura(aMetros(-1200));
      expect(await e.alertas('rodando_sin_iniciar')).toHaveLength(0);
    });

    it('una lectura imprecisa no cuenta', async () => {
      const e = await viajeAceptado();
      await e.ir(ORIGEN);
      expect((await e.paso('llegue')).estado).toBe(200);
      await e.lectura(aMetros(700), 400);
      expect(await e.alertas('rodando_sin_iniciar')).toHaveLength(0);
    });

    it('Driver recibe dónde se marcó «Llegué» (para la pantalla y el recordatorio)', async () => {
      const e = await viajeAceptado();
      await e.ir(aMetros(-600));
      expect((await e.paso('llegue')).estado).toBe(200);
      const op = (
        await e.m.llamar('GET', '/datos/conductor/operaciones/actual', undefined, e.c.token)
      ).datos.operacion;
      expect(op.llegada).toEqual({
        lat: expect.closeTo(aMetros(-600).lat, 4),
        lng: ORIGEN.lng,
        lejos: true,
        enPunto: false,
      });
    });
  },
);
