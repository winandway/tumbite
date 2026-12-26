import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { olvidarPaisesDePuntos } from '../destinoEnElPais';
import { CODIGO_PIN_PARA_INICIAR, CODIGO_PRECIO_PUNTO_REAL } from './pinMataMapa';

/**
 * C-PIN-MATA-MAPA (8 dic 2026, orden de Richard) — todos los países, Moto, Carro y todo viaje de
 * pasajeros. Caso real: un estudiante pidió una moto desde su salón en la universidad; al motorizado
 * no lo dejan entrar y la app le exigía estar en el punto marcado. Con el PIN correcto del pasajero
 * el viaje empieza a cualquier distancia (también sin «Llegué»); sin PIN o con un PIN errado siguen
 * las reglas de antes. A más de 1 km, el precio sale desde el punto real y el pasajero lo acepta.
 * Ficha: docs/investigaciones-rea/2026-12-08-pin-mata-mapa.md.
 */
const ZONA = 'US-FL-MIAMI';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Universidad, salón 12' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Residencia estudiantil' };
const TARIFA = {
  base: 300,
  porKm: 120,
  porMinuto: 25,
  minimo: 800,
  porMinutoEspera: 50,
  cargoNoSePresento: 200,
};
/** Unos 600 m al norte de la recogida (la entrada del campus). */
const A_600_M = { lat: ORIGEN.lat + 0.0054, lng: ORIGEN.lng };
/** Unos 2 km al sur (lejos del punto marcado, fuera del camino al destino). */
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

async function ciudad(servicio: 'moto' | 'carro' = 'moto') {
  const m = mundo(
    { GOOGLE_PLACES_KEY: 'llave-de-prueba-de-google-places-0001' },
    { host: 'staging.tumbite.com' },
  );
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Ana Estudiante');

  await m.llamar(
    'PUT',
    `/datos/admin/servicios/${servicio}`,
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'PUT',
    `/datos/admin/servicios/${servicio}/zonas/${ZONA}`,
    { estado: 'disponible' },
    admin.token,
  );
  const t = await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    { servicio, zona: ZONA, tarifa: TARIFA, motivo: 'Tarifa de prueba' },
    admin.token,
  );
  expect(t.estado).toBeLessThan(300);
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
  // Viaje con código creado antes de retirar la preferencia.
  await m.DB.prepare('UPDATE viajes SET pin_requerido=1 WHERE operacion_id=?').bind(id).run();
  expect(await c.paso(id, 'aceptar')).toBe(200);
  const viaje = async () =>
    (await m.llamar('GET', `/datos/viajes/${id}`, undefined, cliente.token)).datos.viaje as {
      pin: string | null;
      pinRequerido: boolean;
      estado: string;
      recogidaReal: { totalActual: number; totalNuevo: number; distanciaM: number } | null;
    };
  const pin = (await viaje()).pin as string;
  /** Un paso del conductor desde donde está de verdad (sin moverlo al punto). */
  let n = 0;
  const paso = async (nombre: string, cuerpo: unknown = {}) => {
    n++;
    const res = await m.crudo(`/datos/conductor/operaciones/${id}/${nombre}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${c.token}`,
        'content-type': 'application/json',
        'idempotency-key': `pin-mata-mapa-${nombre}-${n}`,
      },
      body: JSON.stringify(cuerpo),
    });
    return {
      estado: res.status,
      datos: (await res.json().catch(() => ({}))) as {
        error?: string;
        campo?: string;
        codigo?: string;
      },
    };
  };
  const ir = (p: { lat: number; lng: number }) =>
    m.DB.prepare(
      "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(p.lat, p.lng, c.id)
      .run();
  const estado = async () =>
    (
      await m.DB.prepare('SELECT estado FROM viajes WHERE operacion_id = ?')
        .bind(id)
        .first<{ estado: string }>()
    )?.estado;
  return { m, cliente, c, id, cot, pin, viaje, paso, ir, estado };
}

describe('C-PIN-MATA-MAPA: con el PIN del pasajero el mapa no bloquea', { timeout: 30_000 }, () => {
  it('a 600 m del punto y sin «Llegué»: con el PIN correcto empieza; con uno errado sigue bloqueado', async () => {
    const e = await ciudad();
    await e.ir(A_600_M);
    // Sin PIN: no empieza, y Driver sabe que tiene que pedirlo.
    const sinPin = await e.paso('iniciar');
    expect(sinPin.estado).toBe(409);
    expect(sinPin.datos.codigo).toBe(CODIGO_PIN_PARA_INICIAR);
    // PIN errado lejos: sigue bloqueado y cuenta el intento.
    const errado = await e.paso('iniciar', { pin: e.pin === '0000' ? '1111' : '0000' });
    expect(errado.estado).toBe(409);
    expect(errado.datos.campo).toBe('pin');
    expect(await e.estado()).toBe('asignado');
    // PIN correcto a 600 m: el viaje empieza, con el mismo precio.
    const bien = await e.paso('iniciar', { pin: e.pin });
    expect(bien.estado, JSON.stringify(bien.datos)).toBe(200);
    expect(await e.estado()).toBe('en_curso');
    const inicio = await e.m.DB.prepare(
      'SELECT con_pin, distancia_recogida_m, lat FROM inicios_viaje WHERE operacion_id = ?',
    )
      .bind(e.id)
      .first<{ con_pin: number; distancia_recogida_m: number; lat: number }>();
    expect(inicio?.con_pin).toBe(1);
    expect(inicio?.distancia_recogida_m).toBeGreaterThan(550);
    expect(inicio?.distancia_recogida_m).toBeLessThan(650);
    expect(inicio?.lat).toBeCloseTo(A_600_M.lat, 5);
    const total = await e.m.DB.prepare(
      'SELECT q.total FROM viajes v JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id WHERE v.operacion_id = ?',
    )
      .bind(e.id)
      .first<{ total: number }>();
    expect(total?.total).toBe(e.cot.total);
    const alerta = await e.m.DB.prepare(
      "SELECT detalle FROM alertas_regalo WHERE tipo = 'inicio_fuera_recogida' AND operacion_id = ?",
    )
      .bind(e.id)
      .first<{ detalle: string }>();
    expect(alerta?.detalle).toContain('sin marcar «Llegué»');
  });

  it('C-VIAJE-SIN-PIN: un viaje sin código no muestra PIN; lejos de 1 km Driver confirma que va con el pasajero', async () => {
    const e = await ciudad('carro');
    await e.m.DB.prepare('UPDATE viajes SET pin_requerido = 0 WHERE operacion_id = ?')
      .bind(e.id)
      .run();
    const v = await e.viaje();
    expect(v.pin).toBeNull();
    expect(v.pinRequerido).toBe(false);
    await e.ir(ORIGEN);
    expect((await e.paso('llegue')).estado).toBe(200);
    await e.ir(A_2_KM);
    const sinConfirmar = await e.paso('iniciar', { conPasajero: false });
    expect(sinConfirmar.estado).toBe(409);
    expect(sinConfirmar.datos.codigo).toBe('CONFIRMAR_LEJOS');
    // Miami: en millas (C-DISTANCIA-POR-PAIS).
    expect(JSON.stringify(sinConfirmar.datos)).toContain('0.6 miles');
    expect(JSON.stringify(sinConfirmar.datos)).not.toContain('km');
    // Un código escrito de más no cuenta: sin código no hay nada que comprobar.
    expect((await e.paso('iniciar', { pin: '0000', conPasajero: false })).datos.codigo).toBe(
      'CONFIRMAR_LEJOS',
    );
    expect(await e.estado()).toBe('conductor_llego');
  });

  it('a más de 1 km el precio sale desde el punto real y el pasajero lo acepta antes de empezar', async () => {
    const e = await ciudad();
    await e.ir(A_2_KM);
    const primero = await e.paso('iniciar', { pin: e.pin });
    expect(primero.estado).toBe(409);
    expect(primero.datos.codigo).toBe(CODIGO_PRECIO_PUNTO_REAL);
    expect(JSON.stringify(primero.datos)).toContain('0.6 miles');
    expect(await e.estado()).toBe('asignado');
    const v = await e.viaje();
    expect(v.recogidaReal?.totalActual).toBe(e.cot.total);
    expect(v.recogidaReal?.totalNuevo).toBeGreaterThan(e.cot.total);
    expect(v.recogidaReal?.distanciaM).toBeGreaterThan(1900);
    // Repetir sin respuesta del pasajero no cuenta como intento del PIN.
    expect((await e.paso('iniciar', { pin: e.pin })).datos.codigo).toBe(CODIGO_PRECIO_PUNTO_REAL);
    const total = Number(v.recogidaReal?.totalNuevo);
    // El pasajero confirma con el precio que vio.
    const mal = await e.m.llamar(
      'POST',
      `/datos/viajes/${e.id}/recogida-real`,
      { aceptar: true, totalVisto: total - 1 },
      e.cliente.token,
    );
    expect(mal.estado).toBe(409);
    const ok = await e.m.llamar(
      'POST',
      `/datos/viajes/${e.id}/recogida-real`,
      { aceptar: true, totalVisto: total },
      e.cliente.token,
    );
    expect(ok.estado, JSON.stringify(ok.datos)).toBe(200);
    expect((await e.viaje()).recogidaReal).toBeNull();
    const despues = await e.paso('iniciar', { pin: e.pin });
    expect(despues.estado, JSON.stringify(despues.datos)).toBe(200);
    expect(await e.estado()).toBe('en_curso');
    const f = await e.m.DB.prepare(
      `SELECT v.origen_lat, q.total, (SELECT COUNT(*) FROM cambios_viaje c WHERE c.operacion_id = v.operacion_id AND c.tipo = 'recogida') AS cambios
         FROM viajes v JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id WHERE v.operacion_id = ?`,
    )
      .bind(e.id)
      .first<{ origen_lat: number; total: number; cambios: number }>();
    expect(f?.total).toBe(total);
    expect(f?.origen_lat).toBeCloseTo(A_2_KM.lat, 5);
    expect(f?.cambios).toBe(1);
    const intentos = await e.m.DB.prepare('SELECT intentos_pin FROM viajes WHERE operacion_id = ?')
      .bind(e.id)
      .first<{ intentos_pin: number }>();
    expect(intentos?.intentos_pin).toBe(0);
  });

  it('si el pasajero no acepta el precio desde lejos, el viaje no empieza desde ahí', async () => {
    const e = await ciudad();
    await e.ir(A_2_KM);
    expect((await e.paso('iniciar', { pin: e.pin })).datos.codigo).toBe(CODIGO_PRECIO_PUNTO_REAL);
    const no = await e.m.llamar(
      'POST',
      `/datos/viajes/${e.id}/recogida-real`,
      { aceptar: false },
      e.cliente.token,
    );
    expect(no.estado).toBe(200);
    const r = await e.paso('iniciar', { pin: e.pin });
    expect(r.estado).toBe(409);
    expect(r.datos.error).toMatch(/no aceptó|didn’t accept/);
    // Cerca del punto (menos de 1 km) empieza con el mismo precio.
    await e.ir(A_600_M);
    expect((await e.paso('iniciar', { pin: e.pin })).estado).toBe(200);
  });

  it('«Estoy afuera» le llega al conductor como mensaje del viaje', async () => {
    const e = await ciudad();
    const r = await e.m.llamar(
      'POST',
      `/datos/viajes/${e.id}/aviso-conductor`,
      { tipo: 'afuera' },
      e.cliente.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const msj = await e.m.DB.prepare('SELECT texto FROM mensajes_viaje WHERE operacion_id = ?')
      .bind(e.id)
      .first<{ texto: string }>();
    expect(msj?.texto).toMatch(/^(Estoy afuera, en la entrada|I’m outside, at the entrance)\.$/);
    const raro = await e.m.llamar(
      'POST',
      `/datos/viajes/${e.id}/aviso-conductor`,
      { tipo: 'otro' },
      e.cliente.token,
    );
    expect(raro.estado).toBe(400);
  });
});

/**
 * C-LLEGUE-LEJOS (9 dic 2026, orden de Richard: a él le pasó en un carro; el GPS del pasajero lo
 * ponía a unos 500 m metido en un monte y la app decía «No has llegado al punto»). «Llegué» se acepta
 * lejos, el pasajero recibe su aviso y ve la cuenta regresiva. Candado contra el fraude: con «Llegué»
 * lejos y sin PIN, el cobro por «no se presentó» no sale solo: queda en revisión.
 */
describe(
  'C-LLEGUE-LEJOS: «Llegué» lejos del punto, con el cobro en revisión',
  { timeout: 30_000 },
  () => {
    const deudas = async (e: Awaited<ReturnType<typeof ciudad>>) =>
      (
        await e.m.DB.prepare('SELECT COUNT(*) AS n FROM deudas_pasajero WHERE operacion_id = ?')
          .bind(e.id)
          .first<{ n: number }>()
      )?.n;
    const esperarDiezMinutos = (e: Awaited<ReturnType<typeof ciudad>>) =>
      e.m.DB.prepare(
        "UPDATE viajes SET llego_en = datetime('now', '-10 minutes') WHERE operacion_id = ?",
      )
        .bind(e.id)
        .run();

    it('a 600 m del punto «Llegué» pasa, pero al pasajero NO se le dice que llegó ni que corre la espera', async () => {
      const e = await ciudad('carro');
      await e.ir(A_600_M);
      const r = await e.paso('llegue');
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      expect(await e.estado()).toBe('conductor_llego');
      const v = (await e.m.llamar('GET', `/datos/viajes/${e.id}`, undefined, e.cliente.token)).datos
        .viaje as {
        espera: unknown;
        llegadaLejos: { metros: number | null; enVivo: boolean } | null;
      };
      // C-LLEGUE-LEJOS-HONESTO: sin cuenta de la espera; en su lugar, a cuántos metros está.
      expect(v.espera).toBeNull();
      expect(v.llegadaLejos?.enVivo).toBe(true);
      expect(v.llegadaLejos?.metros).toBeGreaterThan(500);
      expect(v.llegadaLejos?.metros).toBeLessThan(700);
      const aviso = await e.m.DB.prepare(
        `SELECT titulo_es, cuerpo_es FROM avisos_enviados WHERE usuario_id = ?
          AND json_extract(datos_json, '$.paso') = 'llego'`,
      )
        .bind(e.cliente.id)
        .first<{ titulo_es: string; cuerpo_es: string }>();
      expect(aviso?.titulo_es).toBe('Tu conductor dice que llegó');
      expect(aviso?.cuerpo_es).toMatch(/Está a 0\.\d mi de tu punto/);
      expect(aviso?.cuerpo_es).not.toContain('se cobra la espera');
    });

    it('«Llegué» en el punto: el pasajero sí ve «llegó» y la cuenta de la espera', async () => {
      const e = await ciudad('carro');
      await e.ir(ORIGEN);
      expect((await e.paso('llegue')).estado).toBe(200);
      const v = (await e.m.llamar('GET', `/datos/viajes/${e.id}`, undefined, e.cliente.token)).datos
        .viaje as { espera: { segundos: number; gratisS: number; porMinuto: number } | null };
      expect(v.espera).toEqual({ segundos: expect.any(Number), gratisS: 300, porMinuto: 50 });
      expect((v as { llegadaLejos?: unknown }).llegadaLejos).toBeNull();
      const aviso = await e.m.DB.prepare(
        `SELECT titulo_es, cuerpo_es FROM avisos_enviados WHERE usuario_id = ?
          AND json_extract(datos_json, '$.paso') = 'llego'`,
      )
        .bind(e.cliente.id)
        .first<{ titulo_es: string; cuerpo_es: string }>();
      expect(aviso?.titulo_es).toBe('Tu conductor ya llegó');
      expect(aviso?.cuerpo_es).toContain('se cobra la espera');
    });

    it('C-LLEGUE-LEJOS-HONESTO: «Ya lo veo» hace correr la espera desde ese momento, y el cobro sale normal', async () => {
      const e = await ciudad('carro');
      await e.ir(A_600_M);
      expect((await e.paso('llegue')).estado).toBe(200);
      // Pasaron 10 minutos desde el «Llegué» lejos: la cuenta NO los suma.
      await esperarDiezMinutos(e);
      const antes = (await e.m.llamar('GET', `/datos/viajes/${e.id}`, undefined, e.cliente.token))
        .datos.viaje as { espera: unknown; llegadaLejos: unknown };
      expect(antes.espera).toBeNull();
      expect(antes.llegadaLejos).not.toBeNull();
      const ok = await e.m.llamar(
        'POST',
        `/datos/viajes/${e.id}/confirmar-llegada`,
        {},
        e.cliente.token,
      );
      expect(ok.estado, JSON.stringify(ok.datos)).toBe(200);
      const despues = (await e.m.llamar('GET', `/datos/viajes/${e.id}`, undefined, e.cliente.token))
        .datos.viaje as {
        espera: { segundos: number } | null;
        llegadaLejos: unknown;
      };
      expect(despues.llegadaLejos).toBeNull();
      expect(despues.espera?.segundos).toBeLessThan(30);
      // Segunda vez: no reinicia la cuenta.
      const otra = await e.m.llamar(
        'POST',
        `/datos/viajes/${e.id}/confirmar-llegada`,
        {},
        e.cliente.token,
      );
      expect(otra.datos.empezo).toBe(false);
      // El pasajero dijo que lo ve: si después no sale, «no se presentó» cobra como siempre.
      await e.ir(ORIGEN);
      await e.m.DB.prepare(
        "UPDATE llegadas_viaje SET en_punto_en = datetime('now', '-10 minutes') WHERE operacion_id = ?",
      )
        .bind(e.id)
        .run();
      expect((await e.paso('no-se-presento')).estado).toBe(200);
      expect(await deudas(e)).toBe(1);
    });

    it('C-LLEGUE-LEJOS-HONESTO: si el GPS del conductor ya lo pone en el punto, la espera corre sola', async () => {
      const e = await ciudad('carro');
      await e.ir(A_600_M);
      expect((await e.paso('llegue')).estado).toBe(200);
      await e.ir(ORIGEN);
      const v = (await e.m.llamar('GET', `/datos/viajes/${e.id}`, undefined, e.cliente.token)).datos
        .viaje as { espera: { segundos: number } | null; llegadaLejos: unknown };
      expect(v.llegadaLejos).toBeNull();
      expect(v.espera?.segundos).toBeLessThan(30);
    });

    it('«Ya lo veo» solo con el conductor ya marcado como llegado, y solo el dueño del viaje', async () => {
      const e = await ciudad('carro');
      const antes = await e.m.llamar(
        'POST',
        `/datos/viajes/${e.id}/confirmar-llegada`,
        {},
        e.cliente.token,
      );
      expect(antes.estado).toBe(409);
      const otro = await e.m.cuenta('cliente', 'Otra Persona');
      const ajeno = await e.m.llamar(
        'POST',
        `/datos/viajes/${e.id}/confirmar-llegada`,
        {},
        otro.token,
      );
      expect(ajeno.estado).toBe(404);
    });

    it('«Llegué» lejos y sin PIN: «no se presentó» no cobra solo, queda en revisión', async () => {
      const e = await ciudad();
      await e.ir(A_600_M);
      expect((await e.paso('llegue')).estado).toBe(200);
      // Vuelve al punto (C-NO-SHOW-EN-EL-PUNTO) y espera de más: igual no se cobra solo.
      await e.ir(ORIGEN);
      await esperarDiezMinutos(e);
      const r = await e.paso('no-se-presento');
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      expect(await deudas(e)).toBe(0);
      const fila = await e.m.DB.prepare(
        'SELECT cargo_estado, cargo_monto, cargo_motivo FROM llegadas_viaje WHERE operacion_id = ?',
      )
        .bind(e.id)
        .first<{ cargo_estado: string; cargo_monto: number; cargo_motivo: string }>();
      expect(fila).toEqual({
        cargo_estado: 'revision',
        cargo_monto: 200,
        cargo_motivo: 'no_se_presento',
      });
    });

    it('«Llegué» en el punto: «no se presentó» se cobra como siempre', async () => {
      const e = await ciudad();
      await e.ir(ORIGEN);
      expect((await e.paso('llegue')).estado).toBe(200);
      await esperarDiezMinutos(e);
      expect((await e.paso('no-se-presento')).estado).toBe(200);
      expect(await deudas(e)).toBe(1);
    });
  },
);
