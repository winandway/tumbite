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

async function ciudad(
  servicio: 'moto' | 'carro' = 'moto',
  piloto?: { version?: string; listado?: boolean; edad?: number; apagado?: boolean },
) {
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
  if (piloto) {
    if (!piloto.apagado)
      await m.DB.prepare("INSERT INTO config(clave,valor) VALUES('espera_gps_driver_235_v1',?)")
        .bind(
          JSON.stringify({
            conductores: piloto.listado === false ? [] : [c.id],
            edad: piloto.edad,
          }),
        )
        .run();
    const cabecera = piloto.version ?? 'repartidor/0.1.235 android';
    const aceptado = await m.llamar(
      'POST',
      '/datos/conductor/operaciones/' + id + '/aceptar',
      {},
      c.token,
      {
        'idempotency-key': crypto.randomUUID(),
        ...(cabecera ? { 'x-tumbite-app': cabecera } : {}),
      },
    );
    expect(aceptado.estado).toBe(200);
  } else expect(await c.paso(id, 'aceptar')).toBe(200);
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
  return { m, admin, cliente, c, id, cot, pin, viaje, paso, ir, estado };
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

it.each([
  ['repartidor/0.1.235 android', true, false, true],
  ['repartidor/0.1.233 android', true, false, false],
  ['repartidor/0.1.235 ios', true, false, false],
  ['', true, false, false],
  ['repartidor/0.1.235 android', false, false, false],
  ['repartidor/0.1.235 android', true, true, false],
] as const)(
  'Piloto 235 en la aceptación %s listado %s apagado %s',
  async (version, listado, apagado, esperado) => {
    const { m, c, id, paso, ir } = await ciudad('carro', { version, listado, apagado });
    const fija = async () =>
      Boolean(
        await m.DB.prepare('SELECT 1 FROM proteccion_llegada WHERE operacion_id=?')
          .bind(id)
          .first(),
      );
    expect(await fija()).toBe(esperado);
    await m.DB.prepare(
      "INSERT OR REPLACE INTO config(clave,valor) VALUES('espera_gps_driver_235_v1',?)",
    )
      .bind(JSON.stringify({ conductores: esperado ? [] : [c.id] }))
      .run();
    await ir(ORIGEN);
    expect((await paso('llegue')).estado).toBe(200);
    expect(await fija()).toBe(esperado);
  },
);
it('Llegada segura: lejos queda pendiente y ni el tiempo ni el conductor validan la espera', async () => {
  const e = await ciudad('moto', {});
  await e.m.DB.prepare('UPDATE viajes SET pin_requerido=0 WHERE operacion_id=?').bind(e.id).run();
  await e.ir(A_2_KM);
  expect((await e.paso('llegue')).estado).toBe(200);
  await e.m.DB.prepare(
    "UPDATE viajes SET llego_en=datetime('now','-35 minutes') WHERE operacion_id=?",
  )
    .bind(e.id)
    .run();
  expect((await e.paso('no-se-presento')).estado).toBe(409);
  expect((await e.paso('iniciar', { conPasajero: true })).estado).toBe(409);
  expect(await e.estado()).toBe('conductor_llego');
  const confirmar = () =>
    e.m.llamar('POST', '/datos/viajes/' + e.id + '/confirmar-llegada', {}, e.cliente.token);
  expect((await confirmar()).estado).toBe(200);
  expect((await confirmar()).estado).toBe(200);
  const { observar } = await import('../seguimientoLlegada');
  await observar(e.m.DB, e.c.id, { ...A_2_KM, precision: 10 }, Math.floor(Date.now() / 1000));
  expect(
    await e.m.DB.prepare('SELECT en_punto_en FROM llegadas_viaje WHERE operacion_id=?')
      .bind(e.id)
      .first('en_punto_en'),
  ).toBeTruthy();
  expect((await e.paso('no-se-presento')).estado).toBe(409);
});

it('Llegada protegida: no valida una coordenada vieja, recupera sin abrir la app y pausa al salir', async () => {
  const e = await ciudad('moto', {});
  const { m, c, id, cliente } = e,
    db = m.DB;
  const { observar } = await import('../seguimientoLlegada');
  await e.ir(ORIGEN);
  await db
    .prepare(
      "UPDATE repartidores SET ubicacion_en=datetime('now','-59 seconds') WHERE usuario_id=?",
    )
    .bind(c.id)
    .run();
  expect((await e.paso('llegue')).estado).toBe(200);
  const ver = async () =>
    (await m.llamar('GET', '/datos/viajes/' + id, undefined, cliente.token)).datos.viaje;
  expect((await ver()).espera).toBeNull();
  const ahora = Math.floor(Date.now() / 1000);
  await observar(db, c.id, { ...ORIGEN, precision: 10 }, ahora);
  expect((await ver()).espera).not.toBeNull();
  await observar(db, c.id, { ...A_600_M, precision: 15 }, ahora);
  expect((await ver()).espera).toBeNull();
  expect((await e.paso('no-se-presento')).estado).toBe(409);
});

it.each([59, 60, 61])(
  'Llegada sin conexión con %i s de retraso: nunca acredita espera por reenvío',
  async (segundos) => {
    const e = await ciudad('moto', {});
    await e.ir(ORIGEN);
    const hechoEn = Date.now() - segundos * 1000;
    expect(
      (
        await e.paso('llegue', {
          sinSenal: {
            hechoEn,
            enviadoEn: hechoEn + segundos * 1000,
            lectura: { ...ORIGEN, tomadaEn: hechoEn, precisionM: 8, simulada: true },
          },
        })
      ).estado,
    ).toBe(200);
    expect(
      await e.m.DB.prepare('SELECT lejos FROM llegadas_viaje WHERE operacion_id=?')
        .bind(e.id)
        .first('lejos'),
    ).toBe(1);
  },
);

it.each([
  [false, false],
  [true, false],
  [false, true],
])('Corte de GPS entre avisos con inicio %s y cancelación %s', async (iniciar, cancelar) => {
  const e = await ciudad('carro', {});
  const { m, c, id, cliente } = e;
  await m.DB.prepare('UPDATE viajes SET pin_requerido=0 WHERE operacion_id=?').bind(id).run();
  await e.ir(ORIGEN);
  expect((await e.paso('llegue')).estado).toBe(200);
  const { observar } = await import('../seguimientoLlegada');
  const ahora = Math.floor(Date.now() / 1000);
  await observar(m.DB, c.id, { ...ORIGEN, precision: 10 }, ahora);
  const ver = async () =>
    (await m.llamar('GET', '/datos/viajes/' + id, undefined, cliente.token)).datos.viaje.espera;
  expect(await ver()).not.toBeNull();
  await m.DB.prepare(
    "UPDATE viajes SET llego_en=datetime('now','-193 seconds') WHERE operacion_id=?",
  )
    .bind(id)
    .run();
  await m.DB.prepare(
    "UPDATE llegadas_viaje SET en_punto_en=datetime('now','-193 seconds') WHERE operacion_id=? AND en_punto_en IS NOT NULL",
  )
    .bind(id)
    .run();
  await m.DB.prepare(
    "UPDATE repartidores SET ubicacion_en=datetime('now','-193 seconds') WHERE usuario_id=?",
  )
    .bind(c.id)
    .run();
  await m.DB.prepare(
    'UPDATE proteccion_llegada SET ultimo_gps=unixepoch()-193 WHERE operacion_id=?',
  )
    .bind(id)
    .run();
  expect(await ver()).toBeNull();
  expect((await e.paso('no-se-presento')).estado).toBe(409);
  if (cancelar) {
    const v = (await m.llamar('GET', '/datos/viajes/' + id, undefined, cliente.token)).datos.viaje;
    expect(v.cancelacion).toMatchObject({ cargo: 0, motivo: 'sin_avance' });
    const r = await m.llamar('POST', '/datos/viajes/' + id + '/cancelar', {}, cliente.token, {
      'idempotency-key': 'cancelar-corte-gps',
    });
    expect(r.estado).toBe(200);
    expect(r.datos.cargo).toBe(0);
    expect(await e.estado()).toBe('cancelado');
    expect((await m.llamar('DELETE', '/datos/cuentas/yo', undefined, cliente.token)).estado).toBe(
      200,
    );
    for (const tabla of ['proteccion_llegada']) {
      expect(
        await m.DB.prepare('SELECT 1 FROM ' + tabla + ' WHERE operacion_id=?')
          .bind(id)
          .first(),
      ).toBeNull();
    }
    return;
  }
  if (iniciar) {
    expect((await e.paso('iniciar', { conPasajero: true })).estado).toBe(200);
    expect(await e.estado()).toBe('en_curso');
    return;
  }
  const enviar = async (edadMs: number, simulada = false) => {
    const r = await m.llamar(
      'POST',
      '/datos/repartidor/ubicaciones',
      {
        viajeId: id,
        puntos: [{ ...ORIGEN, precision: 10, edadMs, enviadaEn: Date.now(), simulada }],
      },
      c.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  };
  await observar(
    m.DB,
    c.id,
    { ...ORIGEN, precision: 10 },
    Math.floor(Date.now() / 1000),
    'viaje-anterior',
  );
  expect(await ver()).toBeNull();
  await enviar(61000);
  await enviar(0, true);
  expect(await ver()).toBeNull();
  await enviar(0);
  expect((await ver()).segundos).toBeLessThan(3);
  expect(await e.estado()).toBe('conductor_llego');
});

it.each([3, 4, 5])(
  'Llegada protegida a %i km no reconoce el reenvío histórico como presencia',
  async (km) => {
    const e = await ciudad('carro', {}),
      { m, c, id, cliente } = e;
    await m.DB.prepare('UPDATE viajes SET pin_requerido=0 WHERE operacion_id=?').bind(id).run();
    await e.ir({ ...ORIGEN, lat: ORIGEN.lat + km / 111.195 });
    expect((await e.paso('llegue')).estado).toBe(200);
    const consultar = async () =>
      (await m.llamar('GET', '/datos/viajes/' + id, undefined, cliente.token)).datos.viaje;
    expect((await consultar()).espera).toBeNull();
    expect((await e.paso('iniciar', { conPasajero: true })).estado).toBe(409);
    const envio = Date.now() - 180000;
    await m.DB.prepare(
      "UPDATE repartidores SET ubicacion_en=datetime('now','-5 minutes') WHERE usuario_id=?",
    )
      .bind(c.id)
      .run();
    const r = await m.llamar(
      'POST',
      '/datos/repartidor/ubicaciones',
      {
        viajeId: id,
        puntos: [{ lat: ORIGEN.lat, lng: ORIGEN.lng, precision: 8, enviadaEn: envio, edadMs: 20 }],
      },
      c.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({ lecturaVieja: true, guardado: false });
    expect((await consultar()).cancelacion.cargo).toBe(0);
    expect(await e.estado()).toBe('conductor_llego');
    expect((await consultar()).espera).toBeNull();
    expect((await e.paso('no-se-presento')).estado).toBe(409);
    const confirma = await m.llamar(
      'POST',
      '/datos/viajes/' + id + '/confirmar-llegada',
      {},
      cliente.token,
    );
    expect(confirma.datos.empezo).toBe(true);
    expect((await e.paso('iniciar', { conPasajero: true })).estado).toBe(200);
  },
);

it('antes de Llegué, un lote de hace tres minutos tampoco se convierte en una ficha fresca', async () => {
  const e = await ciudad('carro', {});
  const { m, c, id, cliente } = e;
  await e.ir(A_600_M);
  await m.DB.prepare(
    "UPDATE repartidores SET ubicacion_en=datetime('now','-5 minutes') WHERE usuario_id=?",
  )
    .bind(c.id)
    .run();
  const envio = Date.now() - 180_000;
  const r = await m.llamar(
    'POST',
    '/datos/repartidor/ubicaciones',
    {
      viajeId: id,
      puntos: [{ lat: ORIGEN.lat, lng: ORIGEN.lng, precision: 8, enviadaEn: envio, edadMs: 20 }],
    },
    c.token,
  );
  expect((await e.paso('llegue')).estado).toBe(200);
  const v = (await m.llamar('GET', '/datos/viajes/' + id, undefined, cliente.token)).datos.viaje;
  expect(v.espera).toBeNull();
  expect(v.cancelacion.cargo).toBe(0);
  expect(r.datos).toMatchObject({ lecturaVieja: true, guardado: false });
  expect(await e.estado()).toBe('conductor_llego');
  const fresca = await m.llamar(
    'POST',
    '/datos/repartidor/ubicaciones',
    {
      viajeId: id,
      puntos: [
        { lat: ORIGEN.lat, lng: ORIGEN.lng, precision: 8, enviadaEn: Date.now(), edadMs: 0 },
      ],
    },
    c.token,
  );
  expect(fresca.datos.guardado).toBe(true);
  const actual = (await m.llamar('GET', '/datos/viajes/' + id, undefined, cliente.token)).datos
    .viaje;
  expect(actual.espera.segundos).toBeLessThan(3);
  expect((await e.paso('no-se-presento')).estado).toBe(409);
  expect(await e.estado()).toBe('conductor_llego');
});

// C-LLEGUE-QUIETO. La ficha de un conductor quieto se renueva cada minuto,
// pero al marcar la llegada solo valen los últimos 30 segundos.
describe('C-LLEGUE-QUIETO', () => {
  async function recogida(segundos = 40, km = 0, activa = true) {
    const e = await ciudad('carro', { apagado: !activa });
    const { m, c, id, cliente } = e;
    await m.DB.prepare(
      "UPDATE viajes SET pin_requerido=0,asignado_en=datetime('now','-9 seconds') WHERE operacion_id=?",
    )
      .bind(id)
      .run();
    // La regla se fijó al aceptar. Desplazar también su reloj en esta asignación sintética.
    await m.DB.prepare(
      'UPDATE proteccion_llegada SET asignado_en=(SELECT asignado_en FROM viajes WHERE operacion_id=?1) WHERE operacion_id=?1',
    )
      .bind(id)
      .run();
    const lat = ORIGEN.lat + km / 111.195;
    const ubicar = async () =>
      m.DB.prepare(
        "UPDATE repartidores SET lat=?,lng=?,ubicacion_en=datetime('now',?) WHERE usuario_id=?",
      )
        .bind(lat + 0.0000167, ORIGEN.lng + 0.0000017, `-${segundos} seconds`, c.id)
        .run();
    await ubicar();
    const enviar = (punto: object) =>
      m.llamar('POST', '/datos/repartidor/ubicacion', punto, c.token);
    const boton = (enviadaEn = Date.now()) => ({
      lat: lat + 0.0000002,
      lng: ORIGEN.lng + 0.0000031,
      precision: 3.125999927520752,
      simulada: false,
      viajeId: id,
      enviadaEn,
      leidaEn: enviadaEn - 54,
      edadMs: 54,
    });
    const consultar = async () =>
      (await m.llamar('GET', '/datos/viajes/' + id, undefined, cliente.token)).datos.viaje;
    const llegada = () =>
      m.DB.prepare(
        'SELECT l.lejos,l.precision_m,l.cargo_monto,l.cargo_estado,coalesce(v.distancia_m_real,0) metros FROM llegadas_viaje l JOIN viajes v USING(operacion_id) WHERE l.operacion_id=?',
      )
        .bind(id)
        .first();
    return { ...e, enviar, boton, consultar, llegada, ubicar };
  }

  it.each([
    [190, 210, 4, false],
    [210, 190, 4, true],
    [190, 190, 110, false],
  ] as const)(
    'radio de %i a %i m con precisión de %i m',
    async (antes, ahora, precision, cerca) => {
      const e = await recogida(80, antes / 1000);
      const t = Date.now();
      const previa = {
        lat: ORIGEN.lat + antes / 111195,
        lng: ORIGEN.lng,
        precision: 4,
        simulada: false,
        viajeId: e.id,
        instanteGps: t - 6000,
        enviadaEn: t,
        edadMs: 6000,
      };
      expect((await e.enviar(previa)).datos.guardado).toBe(true);
      const actual = { ...e.boton(), lat: ORIGEN.lat + ahora / 111195, lng: ORIGEN.lng, precision };
      expect((await e.enviar(actual)).datos.guardado).toBe(true);
      expect((await e.paso('llegue')).estado).toBe(200);
      expect(Boolean((await e.consultar()).espera)).toBe(cerca);
      expect(await e.llegada()).toMatchObject({
        lejos: cerca ? 0 : 1,
        precision_m: precision,
        cargo_monto: null,
        cargo_estado: null,
        metros: 0,
      });
      expect((await e.enviar(previa)).datos.guardado).toBe(false);
      expect((await e.enviar(actual)).datos.guardado).toBe(false);
      expect(Boolean((await e.consultar()).espera)).toBe(cerca);
      expect((await e.paso('no-se-presento')).estado).toBe(409);
      expect(await e.estado()).toBe('conductor_llego');
    },
  );

  it('la repetición del botón previo o su lote no reabre una espera denegada', async () => {
    const e = await recogida(40, 0.19);
    const cerca = { ...e.boton(Date.now() - 500), lat: ORIGEN.lat + 190 / 111195, precision: 4 };
    const lejos = { ...e.boton(), lat: ORIGEN.lat + 210 / 111195, precision: 4 };
    expect((await e.enviar(cerca)).datos.guardado).toBe(true);
    expect((await e.enviar(lejos)).datos.guardado).toBe(true);
    expect((await e.paso('llegue')).estado).toBe(200);
    expect((await e.consultar()).espera).toBeNull();
    expect((await e.enviar(cerca)).datos.guardado).toBe(false);
    expect((await e.consultar()).espera).toBeNull();
    const { viajeId, ...punto } = cerca;
    const lote = await e.m.llamar(
      'POST',
      '/datos/repartidor/ubicaciones',
      { viajeId, puntos: [punto] },
      e.c.token,
    );
    expect(lote.datos.guardado).toBe(false);
    expect((await e.consultar()).espera).toBeNull();
    expect((await e.consultar()).cancelacion.cargo).toBe(0);
    expect((await e.paso('no-se-presento')).estado).toBe(409);
  });

  it('en el límite de 30 s sigue vigente la captura real al ejecutar el gesto', async () => {
    const e = await recogida(30);
    const r = await e.enviar(e.boton(Date.now() + 161));
    expect(r.datos.guardado).toBe(true);
    await new Promise((resolver) => setTimeout(resolver, 1100));
    expect((await e.paso('llegue')).estado).toBe(200);
    expect((await e.consultar()).espera.segundos).toBeLessThan(3);
  });

  it.each([
    ['A+B', 0],
    ['lote', 0],
    ['232/233', 0],
    ['A+B', 107],
    ['lote', 107],
    ['232/233', 107],
  ] as const)(
    'un reenvío de %s del mismo segundo con reloj adelantado %i ms no inicia la espera',
    async (forma, adelanto) => {
      const e = await recogida();
      await new Promise((resolver) => setTimeout(resolver, (1650 - (Date.now() % 1000)) % 1000));
      const t = Date.now() + adelanto - (adelanto ? 54 : 300);
      const punto = () => {
        const ahora = Date.now() + adelanto;
        return {
          lat: ORIGEN.lat + 2 / 111195,
          lng: ORIGEN.lng,
          precision: 4,
          edadMs: ahora - t,
          enviadaEn: ahora,
          ...(forma === '232/233' ? {} : { instanteGps: t }),
        };
      };
      expect((await e.enviar({ ...punto(), viajeId: e.id })).datos.guardado).toBe(false);
      expect((await e.paso('llegue')).estado).toBe(200);
      expect((await e.consultar()).espera).toBeNull();
      const intento =
        forma === 'lote'
          ? await e.m.llamar(
              'POST',
              '/datos/repartidor/ubicaciones',
              { viajeId: e.id, puntos: [punto()] },
              e.c.token,
            )
          : await e.enviar({ ...punto(), viajeId: e.id });
      expect(intento.estado).toBe(200);
      expect((await e.consultar()).espera).toBeNull();
      expect((await e.paso('no-se-presento')).estado).toBe(409);
      const ahora = Date.now() + adelanto;
      await e.enviar({
        ...punto(),
        viajeId: e.id,
        enviadaEn: ahora,
        edadMs: 0,
        instanteGps: ahora,
      });
      expect((await e.consultar()).espera.segundos).toBeLessThan(3);
    },
  );

  it.each([
    ['A+B', 107],
    ['lote', 107],
    ['232/233', 107],
    ['A+B', 161],
    ['lote', 161],
    ['232/233', 161],
  ] as const)(
    'reenvío literal tras 250 ms con %s y reloj adelantado %i ms',
    async (forma, adelanto) => {
      const e = await recogida();
      const enviadaEn = Date.now() + adelanto;
      const original = {
        lat: ORIGEN.lat + 2 / 111195,
        lng: ORIGEN.lng,
        precision: 4,
        edadMs: 54,
        enviadaEn,
        ...(forma === '232/233' ? {} : { instanteGps: enviadaEn - 54 }),
      };
      const entregar = (punto: object) =>
        forma === 'lote'
          ? e.m.llamar(
              'POST',
              '/datos/repartidor/ubicaciones',
              { viajeId: e.id, puntos: [punto] },
              e.c.token,
            )
          : e.enviar({ ...punto, viajeId: e.id });
      expect((await entregar(original)).datos.guardado).toBe(false);
      expect((await e.paso('llegue')).estado).toBe(200);
      expect((await e.consultar()).espera).toBeNull();
      await new Promise((resolver) => setTimeout(resolver, 250));
      expect((await entregar(original)).datos.guardado).toBe(false);
      expect((await e.consultar()).espera).toBeNull();
      expect((await e.paso('no-se-presento')).estado).toBe(409);
      const actual = Date.now() + adelanto;
      await entregar({
        ...original,
        enviadaEn: actual,
        ...(forma === '232/233' ? {} : { instanteGps: actual - 54 }),
      });
      expect((await e.consultar()).espera.segundos).toBeLessThan(3);
      expect(await e.llegada()).toMatchObject({ cargo_monto: null, cargo_estado: null, metros: 0 });
    },
  );

  it.each([190, 210])('sin precisión no aumenta el radio a %i m', async (metros) => {
    const e = await recogida(61, metros / 1000);
    expect((await e.enviar({ ...e.boton(), precision: null })).datos.guardado).toBe(true);
    expect((await e.paso('llegue')).estado).toBe(200);
    expect(Boolean((await e.consultar()).espera)).toBe(metros <= 200);
    expect(await e.llegada()).toMatchObject({
      precision_m: null,
      cargo_monto: null,
      cargo_estado: null,
    });
    expect((await e.paso('no-se-presento')).estado).toBe(409);
  });

  it('una posición nativa 70 ms anterior no reabre la espera', async () => {
    const e = await recogida(70, 0.19);
    const t = Date.now();
    const nativa = {
      lat: ORIGEN.lat + 190 / 111195,
      lng: ORIGEN.lng,
      precision: 4,
      simulada: false,
      viajeId: e.id,
      instanteGps: t - 124,
      enviadaEn: t,
      edadMs: 124,
    };
    expect((await e.enviar(nativa)).datos.guardado).toBe(true);
    expect(
      (await e.enviar({ ...e.boton(t), lat: ORIGEN.lat + 210 / 111195, precision: 4 })).datos
        .guardado,
    ).toBe(true);
    expect((await e.paso('llegue')).estado).toBe(200);
    expect((await e.consultar()).espera).toBeNull();
    await e.enviar(nativa);
    expect((await e.consultar()).espera).toBeNull();
  });

  it.each([
    'sesión',
    'reasignación',
    'ficha anterior',
    'sin GPS',
    'lote',
    'sin viaje',
    'imprecisa',
    'reenvío en lote',
    'reenvío sin viaje',
    'nativo nuevo',
  ])('exige contexto y captura nueva · %s', async (caso) => {
    const e = await recogida(caso === 'ficha anterior' ? 18 : 61);
    const { id, m, c } = e;
    const punto = e.boton(Date.now() - (caso === 'reasignación' ? 3500 : 0));
    const { viajeId, ...sin } = punto;
    const lote = () =>
      m.llamar('POST', '/datos/repartidor/ubicaciones', { viajeId, puntos: [sin] }, c.token);
    if (caso === 'sin GPS')
      await m.DB.prepare(
        'UPDATE repartidores SET lat=NULL,lng=NULL,ubicacion_en=NULL WHERE usuario_id=?',
      )
        .bind(c.id)
        .run();
    if (caso === 'sesión') {
      expect((await e.enviar(punto)).datos.guardado).toBe(true);
      const correo = await m.DB.prepare('SELECT correo FROM usuarios WHERE id=?')
        .bind(c.id)
        .first('correo');
      const entrada = await m.llamar('POST', '/datos/cuentas/entrar', {
        correo,
        clave: 'clave-segura-1',
      });
      expect(entrada.estado).toBe(200);
      c.token = entrada.datos.token;
    }
    if (caso === 'reasignación') {
      expect((await e.enviar(punto)).datos.guardado).toBe(true);
      await m.DB.prepare(
        "UPDATE viajes SET asignado_en=datetime('now','-1 second') WHERE operacion_id=?",
      )
        .bind(id)
        .run();
      // La regla se fijó al aceptar. Desplazar también su reloj en esta asignación sintética.
      await m.DB.prepare(
        'UPDATE proteccion_llegada SET asignado_en=(SELECT asignado_en FROM viajes WHERE operacion_id=?1) WHERE operacion_id=?1',
      )
        .bind(id)
        .run();
    }
    if (caso === 'lote') await lote();
    if (caso === 'sin viaje') await e.enviar(sin);
    if (caso === 'imprecisa') await e.enviar({ ...e.boton(Date.now() - 1800), precision: 110 });
    expect((await e.paso('llegue')).estado).toBe(200);
    expect((await e.consultar()).espera).toBeNull();
    if (caso === 'reenvío en lote') await lote();
    if (caso === 'reenvío sin viaje') await e.enviar(sin);
    if (caso === 'nativo nuevo') {
      await new Promise((resolver) => setTimeout(resolver, 20));
      const t = Date.now();
      await e.enviar({
        ...ORIGEN,
        precision: 4,
        viajeId,
        instanteGps: t - 15,
        enviadaEn: t,
        edadMs: 15,
      });
    }
    expect(Boolean((await e.consultar()).espera)).toBe(caso === 'nativo nuevo');
    expect((await e.paso('no-se-presento')).estado).toBe(409);
    expect(await e.estado()).toBe('conductor_llego');
    expect(await e.llegada()).toMatchObject({ cargo_monto: null, cargo_estado: null, metros: 0 });
    expect(
      await m.DB.prepare('SELECT COUNT(*) n FROM deudas_pasajero WHERE operacion_id=?')
        .bind(id)
        .first('n'),
    ).toBe(0);
  });

  it.each(['232/233', 'A+B'])(
    'la cola de %s solo recupera con un punto posterior al gesto',
    async (motor) => {
      const e = await recogida(40);
      const antes = Date.now();
      expect((await e.paso('llegue')).estado).toBe(200);
      for (const offset of [-35000, -2500, 1500]) {
        if (offset > 0) await new Promise((resolver) => setTimeout(resolver, offset + 110));
        const enviadaEn = Date.now(),
          captura = antes + offset;
        const punto = {
          lat: ORIGEN.lat,
          lng: ORIGEN.lng,
          precision: 4,
          enviadaEn,
          edadMs: enviadaEn - captura + (motor === 'A+B' ? 1 : 0),
          ...(motor === 'A+B' ? { instanteGps: captura } : {}),
        };
        const r = await e.m.llamar(
          'POST',
          '/datos/repartidor/ubicaciones',
          { viajeId: e.id, puntos: [punto] },
          e.c.token,
        );
        expect(r.estado).toBe(200);
        const v = await e.consultar();
        expect(Boolean(v.espera)).toBe(offset > 0);
        if (offset > 0) expect(v.espera.segundos).toBeLessThan(3);
        expect(v.cancelacion.cargo).toBe(0);
        expect((await e.paso('no-se-presento')).estado).toBe(409);
      }
    },
  );

  it.each([20, 31, 40, 59, 60])(
    'con ficha de %i s el botón acredita ahora sin esperar otro latido',
    async (s) => {
      const e = await recogida(s);
      // Mismo orden, distancias y precisión del emulador. Solo el aviso del botón es puntual.
      if (s === 40) {
        const enviadaEn = Date.now() - 8000;
        const nativa = await e.enviar({
          lat: ORIGEN.lat + 0.0000049,
          lng: ORIGEN.lng + 0.000002,
          precision: 3.947000026702881,
          simulada: false,
          viajeId: e.id,
          enviadaEn,
          instanteGps: enviadaEn - 17,
          edadMs: 17,
        });
        expect(nativa.datos.guardado).toBe(false);
      }
      const punto = e.boton();
      const aviso = await e.enviar(punto);
      expect(aviso.estado).toBe(200);
      expect(aviso.datos.guardado).toBe(true);
      expect((await e.enviar(punto)).datos.guardado).toBe(false);
      expect((await e.enviar(e.boton(Date.now() + 1))).datos.guardado).toBe(false);
      expect((await e.paso('llegue')).estado).toBe(200);
      expect((await e.consultar()).espera.segundos).toBeLessThan(3);
      expect(await e.llegada()).toMatchObject({
        lejos: 0,
        precision_m: 3,
        cargo_monto: null,
        cargo_estado: null,
        metros: 0,
      });
      expect((await e.paso('no-se-presento')).estado).toBe(409);
      expect(await e.estado()).toBe('conductor_llego');
    },
  );

  it('mantiene el ahorro de escrituras si la ficha aún es válida o no hay regla', async () => {
    // Asignado hace nueve segundos. La ficha de seis segundos es de este viaje.
    for (const e of [await recogida(6), await recogida(40, 0, false)]) {
      expect((await e.enviar(e.boton())).datos.guardado).toBe(false);
    }
  });

  it('un aviso ya registrado no renueva otra vez la ficha ni anticipa la espera', async () => {
    const e = await recogida();
    const punto = e.boton();
    expect((await e.enviar(punto)).datos.guardado).toBe(true);
    await e.ubicar();
    expect((await e.enviar(punto)).datos.guardado).toBe(false);
    expect((await e.paso('llegue')).estado).toBe(200);
    expect((await e.consultar()).espera).toBeNull();
  });

  it('sin prueba válida no se inicia la espera ni se cancela ni se cobra', async () => {
    const e = await recogida();
    const punto = e.boton();
    const { viajeId, ...sinViaje } = punto;
    expect((await e.enviar({ ...punto, viajeId: 'otro-viaje' })).estado).toBe(409);
    for (const p of [
      sinViaje,
      { ...punto, precision: undefined },
      { ...punto, precision: 101 },
      { ...punto, simulada: true },
      e.boton(Date.now() - 31000),
      e.boton(Date.now() - 15000),
      { ...punto, leidaEn: undefined },
      { ...punto, instanteGps: punto.leidaEn },
    ])
      expect((await e.enviar(p)).datos.guardado).toBe(false);
    const lote = await e.m.llamar(
      'POST',
      '/datos/repartidor/ubicaciones',
      { viajeId, puntos: [sinViaje] },
      e.c.token,
    );
    expect(lote.datos.guardado).toBe(false);
    expect((await e.paso('llegue')).estado).toBe(200);
    const v = await e.consultar();
    expect(v.espera).toBeNull();
    expect(v.cancelacion.cargo).toBe(0);
    expect((await e.paso('no-se-presento')).estado).toBe(409);
    expect(await e.llegada()).toMatchObject({
      lejos: 1,
      cargo_monto: null,
      cargo_estado: null,
      metros: 0,
    });
    expect(await e.estado()).toBe('conductor_llego');
  });

  it.each([3, 5])('quieto a %i km el botón no acredita la llegada', async (km) => {
    const e = await recogida(40, km);
    expect((await e.enviar(e.boton())).datos.guardado).toBe(false);
    expect((await e.paso('llegue')).estado).toBe(200);
    expect((await e.consultar()).espera).toBeNull();
    expect((await e.paso('no-se-presento')).estado).toBe(409);
    expect(await e.llegada()).toMatchObject({
      lejos: 1,
      cargo_monto: null,
      cargo_estado: null,
      metros: 0,
    });
  });
});

describe('C-ESPERA-ACREDITADA: una lectura nueva nunca completa huecos anteriores', () => {
  afterEach(() => vi.restoreAllMocks());
  async function preparar(
    edad = 30,
    caso?: 'lejos' | 'antigua' | 'al escribir' | 'inicio diferido' | 'latido lento',
  ) {
    const e = await ciudad('carro', { edad });
    const { m, c, id, cliente } = e;
    const { observar } = await import('../seguimientoLlegada');
    const db = m.DB;
    await db.prepare('UPDATE viajes SET pin_requerido=0 WHERE operacion_id=?').bind(id).run();
    // Solo se simula la hora de esta SQLite en memoria y de su observador.
    // Una fracción binaria fija de día en la que julianday perdía el segundo 301 y el 480.
    const inicio = Math.ceil(Date.now() / 675000) * 675 + 4;
    let ahora = inicio;
    const reloj = (segundos: number) => {
      ahora = inicio + segundos;
    };
    vi.spyOn(Date, 'now').mockImplementation(() => ahora * 1000);
    const original = db.prepare.bind(db);
    vi.spyOn(db, 'prepare').mockImplementation((sql: string) => {
      if (
        caso === 'latido lento' &&
        ahora === inicio + 35 &&
        sql.includes('FROM ubicaciones_recientes m')
      )
        reloj(37);
      if (caso === 'al escribir' && sql.includes('INSERT INTO llegadas_viaje')) reloj(1);
      if (caso === 'inicio diferido' && sql.includes('UPDATE viajes SET iniciado_en = MAX('))
        reloj(361);
      const fecha = new Date(ahora * 1000).toISOString().slice(0, 19).replace('T', ' ');
      return original(
        sql.replaceAll('unixepoch()', "unixepoch('now')").replaceAll("'now'", "'" + fecha + "'"),
      );
    });
    async function ficha() {
      await e.ir(ORIGEN);
      await db
        .prepare(
          "INSERT INTO ubicaciones_recientes(usuario_id,lat,lng,precision_m,creado_en) VALUES(?,?,?,5,datetime('now'))",
        )
        .bind(c.id, ORIGEN.lat, ORIGEN.lng)
        .run();
    }
    await db
      .prepare("UPDATE viajes SET asignado_en=datetime('now','-60 seconds') WHERE operacion_id=?")
      .bind(id)
      .run();
    // La regla se fijó al aceptar. Desplazar también su reloj en esta asignación sintética.
    await db
      .prepare(
        'UPDATE proteccion_llegada SET asignado_en=(SELECT asignado_en FROM viajes WHERE operacion_id=?1) WHERE operacion_id=?1',
      )
      .bind(id)
      .run();
    if (caso === 'antigua' || caso === 'al escribir') reloj(-29);
    await ficha();
    reloj(0);
    if (caso === 'lejos') await e.ir(A_600_M);
    expect((await e.paso('llegue')).estado).toBe(200);
    // Los disparadores del esquema usan el reloj interno de SQLite. Sincronizar sus dos marcas.
    await db
      .prepare("UPDATE viajes SET llego_en=datetime('now') WHERE operacion_id=?")
      .bind(id)
      .run();
    await db
      .prepare('UPDATE ofertas_operacion SET km=1 WHERE operacion_id=? AND conductor_id=?')
      .bind(id, c.id)
      .run();
    const ver = async () =>
      (await m.llamar('GET', '/datos/viajes/' + id, undefined, cliente.token)).datos.viaje;
    const driver = async () =>
      (await m.llamar('GET', '/datos/conductor/operaciones/actual', undefined, c.token)).datos
        .operacion;
    const punto = async (s: number, retraso = 0) => {
      reloj(s);
      await observar(db, c.id, { ...ORIGEN, precision: 5 }, inicio + s - retraso, id);
    };
    const cerrar = async (s: number, datos: object = {}) => {
      reloj(s);
      await ficha();
      expect((await e.paso('iniciar', { conPasajero: true, ...datos })).estado).toBe(200);
      await db
        .prepare("UPDATE viajes SET iniciado_en=datetime('now') WHERE operacion_id=?")
        .bind(id)
        .run();
      await punto(s + 5);
      await e.ir(DESTINO);
      expect((await e.paso('terminar')).estado).toBe(200);
      return db
        .prepare('SELECT total_final_centavos FROM viajes WHERE operacion_id=?')
        .bind(id)
        .first<number>('total_final_centavos');
    };
    return { e, db, ver, driver, punto, ficha, cerrar, reloj, inicio };
  }
  it.each(['ubicacion', 'ubicaciones'])(
    'el latido de %s capturado hace 29 s no acredita espera si pasan otros 2 s en la base',
    async (ruta) => {
      const { e, db, reloj, ver, inicio } = await preparar(30, 'latido lento');
      reloj(35);
      // Forzar una renovación ordinaria de ficha con el mismo latido.
      await db
        .prepare(
          "UPDATE repartidores SET ubicacion_en=datetime('now','-120 seconds') WHERE usuario_id=?",
        )
        .bind(e.c.id)
        .run();
      const punto = {
        lat: ORIGEN.lat,
        lng: ORIGEN.lng,
        precision: 5,
        edadMs: 29000,
        enviadaEn: Date.now(),
      };
      const r = await e.m.llamar(
        'POST',
        '/datos/repartidor/' + ruta,
        ruta === 'ubicacion' ? { ...punto, viajeId: e.id } : { puntos: [punto], viajeId: e.id },
        e.c.token,
      );
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      expect(Date.now()).toBe((inicio + 37) * 1000);
      expect(
        await db
          .prepare('SELECT unixepoch(ubicacion_en) AS t FROM repartidores WHERE usuario_id=?')
          .bind(e.c.id)
          .first('t'),
      ).toBe(inicio + 6);
      expect
        .soft(
          await db
            .prepare('SELECT ultimo_gps FROM proteccion_llegada WHERE operacion_id=?')
            .bind(e.id)
            .first('ultimo_gps'),
        )
        .toBe(inicio);
      expect((await ver()).espera).toBeNull();
    },
  );

  it('333 s entre llegada e inicio acreditan 149 s y cero recargo, aun con duplicados y posición tardía', async () => {
    const { e, ver, driver, punto, cerrar, reloj } = await preparar();
    for (const s of [28, 59, 164, 255]) await punto(s);
    reloj(301);
    expect.soft((await ver()).espera).toBeNull();
    expect.soft((await driver()).segundos_esperando).toBeNull();
    await punto(331, 31);
    await Promise.all([punto(332), punto(332)]);
    await punto(333, 8);
    expect.soft((await ver()).espera?.segundos).toBe(149);
    expect.soft((await driver()).segundos_esperando).toBe(149);
    expect.soft(await cerrar(333)).toBe(e.cot.total);
  });
  it.each([
    [30, 30],
    [31, 30],
    [120, 30],
    [150, 30],
    [151, 0],
  ])('frontera de %i segundos', async (s, esperado) => {
    const { punto, ver } = await preparar();
    await punto(s);
    expect((await ver()).espera?.segundos).toBe(esperado);
  });
  it('la regla de cada ciudad limita el tramo y el silencio no acredita ausencia al reaparecer', async () => {
    const { punto, ver, e, ficha } = await preparar(10);
    for (const s of [120, 240, 360, 480, 600]) await punto(s);
    await ficha();
    expect.soft((await ver()).espera?.segundos).toBe(50);
    expect((await e.paso('no-se-presento')).estado).toBe(409);
  });
  it.each([
    [300, 0],
    [301, 50],
  ])('con GPS continuo conserva el segundo %i al cerrar', async (s, extra) => {
    const { e, punto, ver, cerrar } = await preparar();
    for (let t = 20; t < s; t += 20) await punto(t);
    await punto(s);
    expect.soft((await ver()).espera?.segundos).toBe(s);
    expect(await cerrar(s)).toBe(e.cot.total + extra);
  });

  it.each(['cancelar', 'no-se-presento'])(
    'conserva la aproximación y descuenta 120 s de huecos al %s',
    async (accion) => {
      const { e, db, punto, ver, ficha } = await preparar();
      for (const t of [90, 180]) await punto(t);
      for (let t = 200; t <= 600; t += 20) await punto(t);
      await ficha();
      const v = await ver();
      expect.soft(v.espera?.segundos).toBe(480);
      // 1 km + 60 s de camino + 480 s válidos de espera. Sin los 120 s de huecos.
      const justo = TARIFA.porKm + TARIFA.porMinuto * 9;
      if (accion === 'cancelar') {
        expect.soft(v.cancelacion.cargo).toBe(justo);
        const r = await e.m.llamar(
          'POST',
          '/datos/viajes/' + e.id + '/cancelar',
          {},
          e.cliente.token,
          { 'idempotency-key': 'cancelacion-espera-presencia' },
        );
        expect(r.estado).toBe(200);
        expect.soft(r.datos.cargo).toBe(justo);
      } else {
        expect((await e.paso('no-se-presento')).estado).toBe(200);
      }
      expect(
        await db
          .prepare('SELECT monto FROM deudas_pasajero WHERE operacion_id=?')
          .bind(e.id)
          .first<number>('monto'),
      ).toBe(justo);
    },
  );
  it('el segundo 480 con presencia continua admite ausencia y el 479 la impide', async () => {
    const { e, punto, ver, ficha } = await preparar();
    for (let t = 20; t < 480; t += 20) await punto(t);
    await punto(479);
    await ficha();
    expect((await e.paso('no-se-presento')).estado).toBe(409);
    await punto(480);
    await ficha();
    expect.soft((await ver()).espera?.segundos).toBe(480);
    expect((await e.paso('no-se-presento')).estado).toBe(200);
  });

  it('un GPS de 29 s al llegar conserva solo 1 s de vigencia', async () => {
    const { reloj, punto, ver } = await preparar(30, 'antigua');
    reloj(2);
    expect.soft((await ver()).espera).toBeNull();
    expect.soft((await ver()).cancelacion.cargo).toBe(0);
    await punto(50);
    expect((await ver()).espera?.segundos).toBe(1);
  });
  it('la posición que confirma una llegada pendiente conserva su edad y nunca suma la demora', async () => {
    const { punto, ver, reloj } = await preparar(30, 'lejos');
    await punto(90, 2);
    expect.soft((await ver()).espera?.segundos).toBe(0);
    reloj(119);
    expect.soft((await ver()).espera).toBeNull();
    await punto(128);
    expect((await ver()).espera?.segundos).toBe(28);
  });
  it('la confirmación del pasajero habilita el inicio sin acreditar GPS inexistente ni resucitar lo previo', async () => {
    const { e, punto, reloj, ver } = await preparar(30, 'lejos');
    reloj(600);
    const confirma = await e.m.llamar(
      'POST',
      '/datos/viajes/' + e.id + '/confirmar-llegada',
      {},
      e.cliente.token,
    );
    expect(confirma.datos.empezo).toBe(true);
    expect((await ver()).espera).toBeNull();
    expect((await ver()).cancelacion.cargo).toBe(0);
    await punto(625);
    expect((await ver()).espera?.segundos).toBe(0);
    await punto(650);
    expect((await ver()).espera?.segundos).toBe(25);
  });
  const diferido = (t: number, demora: number) => {
    const hechoEn = (t - demora) * 1000;
    return {
      sinSenal: {
        hechoEn,
        enviadoEn: t * 1000,
        lectura: { ...ORIGEN, tomadaEn: hechoEn, precisionM: 5, simulada: false },
      },
    };
  };
  it('un inicio a los 295 s recibido al segundo 305 no añade espera ni modifica el reloj del viaje', async () => {
    const { e, punto, inicio, cerrar } = await preparar();
    for (let t = 20; t <= 280; t += 20) await punto(t);
    await punto(294);
    expect(await cerrar(305, diferido(inicio + 305, 10))).toBe(e.cot.total);
  });
  it.each([10, 60])(
    'la autorización de ausencia no se completa por los %i s que tardó en enviarse',
    async (demora) => {
      const { e, punto, inicio, ficha } = await preparar();
      for (let t = 20; t <= 480; t += 20) await punto(t);
      await punto(485);
      await ficha();
      expect((await e.paso('no-se-presento', diferido(inicio + 485, demora))).estado).toBe(409);
      expect(await e.estado()).toBe('conductor_llego');
    },
  );

  it('un conductor quieto conserva los 480 s comprobados y solo 30 del último latido de 120 s', async () => {
    const { e, punto, reloj, ficha, ver } = await preparar();
    for (let t = 20; t <= 480; t += 20) await punto(t);
    reloj(600);
    await ficha();
    expect((await e.paso('no-se-presento')).estado).toBe(409);
    expect((await ver()).espera).toBeNull();
    await punto(600);
    expect((await ver()).espera?.segundos).toBe(510);
  });
  it('un arranque sin señal vigente no recupera el recargo con datos posteriores', async () => {
    const { e, punto, cerrar } = await preparar();
    for (let s = 20; s <= 320; s += 20) await punto(s);
    expect(await cerrar(360)).toBe(e.cot.total);
  });
  it('una salida y un regreso no reviven el reloj anterior ni permiten una ausencia', async () => {
    const { e, punto, reloj, ver, ficha, inicio } = await preparar();
    const { observar } = await import('../seguimientoLlegada');
    for (let s = 20; s <= 480; s += 20) await punto(s);
    reloj(481);
    await observar(e.m.DB, e.c.id, { ...A_600_M, precision: 5 }, inicio + 481, e.id);
    await punto(482);
    await ficha();
    expect((await ver()).espera).toBeNull();
    expect((await e.paso('no-se-presento')).estado).toBe(409);
  });

  it('cruzar el segundo al guardar la llegada no rejuvenece una lectura antigua', async () => {
    const { db, e, ver, reloj, inicio } = await preparar(30, 'al escribir');
    expect
      .soft(
        await db
          .prepare('SELECT ultimo_gps FROM proteccion_llegada WHERE operacion_id=?')
          .bind(e.id)
          .first('ultimo_gps'),
      )
      .toBe(inicio - 29);
    reloj(2);
    expect((await ver()).espera).toBeNull();
  });
  it('cruzar el segundo al asentar un inicio diferido no añade el primer minuto de cobro', async () => {
    const { e, db, punto, reloj, inicio } = await preparar(30, 'inicio diferido');
    for (let t = 20; t <= 280; t += 20) await punto(t);
    await punto(299);
    reloj(360);
    const paso = await e.paso('iniciar', { conPasajero: true, ...diferido(inicio + 360, 60) });
    expect(paso.estado, JSON.stringify(paso.datos)).toBe(200);
    reloj(365);
    await e.ir(DESTINO);
    expect((await e.paso('terminar')).estado).toBe(200);
    expect(
      await db
        .prepare('SELECT total_final_centavos FROM viajes WHERE operacion_id=?')
        .bind(e.id)
        .first('total_final_centavos'),
    ).toBe(e.cot.total);
  });
});

it('Piloto 235: si falla la lectura de la regla, aún no se ha tomado ninguna reserva', async () => {
  const regalos = await import('../regalosDivoox');
  const reglas = await import('../llegadaSegura');
  const tomar = vi.spyOn(regalos, 'tomarRegaloConductor');
  const consulta = vi
    .spyOn(reglas, 'pilotoEspera')
    .mockRejectedValueOnce(new Error('Fallo de lectura de prueba'));
  try {
    await expect(ciudad('carro', {})).rejects.toThrow();
    expect(consulta).toHaveBeenCalledOnce();
    expect(tomar).not.toHaveBeenCalled();
  } finally {
    tomar.mockRestore();
    consulta.mockRestore();
  }
});

it('Piloto 235: repetir o perder la aceptación nunca cambia la regla de la persona asignada', async () => {
  const { m, id, c } = await ciudad('carro', {});
  const leer = () =>
    m.DB.prepare('SELECT * FROM proteccion_llegada WHERE operacion_id=?').bind(id).first();
  const anterior = await leer();
  expect(anterior).toMatchObject({ conductor_id: c.id });
  const { aceptarOperacion } = await import('../operaciones');
  for (const conductorId of [c.id, 'otro-conductor']) {
    const r = await aceptarOperacion(m.DB, {
      operacionId: id,
      conductorId,
      vehiculoId: 'otro',
      clave: 'otra-oferta',
      esperaGps: '{}',
    });
    expect(r.resultado).not.toBe('tomada');
    expect(await leer()).toEqual(anterior);
  }
});

it('Driver 233 conserva la hora del gesto en la ficha aunque se confirme después', async () => {
  const e = await ciudad('carro', { version: 'repartidor/0.1.233 android' });
  await e.ir(A_600_M);
  expect((await e.paso('llegue')).estado).toBe(200);
  await e.m.DB.prepare(
    "UPDATE llegadas_viaje SET en_punto_en=datetime('now','+5 seconds') WHERE operacion_id=?",
  )
    .bind(e.id)
    .run();
  const { SQL_RELOJ_LLEGADA } = await import('../esperaProtegida');
  const fila = await e.m.DB.prepare(
    `SELECT v.llego_en, ${SQL_RELOJ_LLEGADA} AS ficha FROM viajes v WHERE operacion_id=?`,
  )
    .bind(e.id)
    .first<{ llego_en: string; ficha: string }>();
  expect(fila?.ficha).toEqual(fila?.llego_en);
});
