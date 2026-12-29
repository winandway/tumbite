import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MARCA_CARGO_SIN_PRUEBA, huellaCodigo } from '@tumbite/compartido';
import { vigente } from '../llegadaSegura';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { olvidarPaisesDePuntos } from '../destinoEnElPais';

/**
 * C-VIAJE-SIN-SENAL (12 dic 2026, orden de Richard: «que no vuelva a pasar más») — todos los países,
 * Moto, Carro, Envíos y Camiones. Caso real (Ciudad Guayana, viaje fijo de 4,16 USD): el conductor
 * llegó a una recogida sin internet, no pudo meter el código ni iniciar; llevó al pasajero y, ya con
 * señal a 11 km, el servidor le pedía volver al punto o le proponía cobrar 1,35 «desde aquí».
 * Regla: un paso guardado sin conexión se valida con la lectura del GPS de ESE momento.
 */
const ZONA = 'US-FL-MIAMI';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Barrio sin señal, entrada' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Avenida principal' };
const TARIFA = {
  base: 300,
  porKm: 120,
  porMinuto: 25,
  minimo: 800,
  porMinutoEspera: 50,
  cargoNoSePresento: 200,
};
/** Ya con señal, cerca del destino: a más de 6 km de la recogida. */
const LEJOS = { lat: DESTINO.lat - 0.002, lng: DESTINO.lng };
const MIN = 60_000;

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

async function ciudad(piloto = false) {
  const m = mundo(
    { GOOGLE_PLACES_KEY: 'llave-de-prueba-de-google-places-0001' },
    { host: 'staging.tumbite.com' },
  );
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Ana Pasajera');

  await m.llamar('PUT', '/datos/admin/servicios/moto', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    `/datos/admin/servicios/moto/zonas/${ZONA}`,
    { estado: 'disponible' },
    admin.token,
  );
  const t = await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    { servicio: 'moto', zona: ZONA, tarifa: TARIFA, motivo: 'Tarifa de prueba' },
    admin.token,
  );
  expect(t.estado).toBeLessThan(300);
  const c = await conductorDeMoto(m, ORIGEN, ZONA, 'moto');
  const cot = (
    await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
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
    await m.DB.prepare("INSERT INTO config(clave,valor) VALUES('espera_gps_driver_235_v1',?)")
      .bind(JSON.stringify({ conductores: [c.id] }))
      .run();
    expect(
      (
        await m.llamar('POST', '/datos/conductor/operaciones/' + id + '/aceptar', {}, c.token, {
          'x-tumbite-app': 'repartidor/0.1.235 android',
          'idempotency-key': crypto.randomUUID(),
        })
      ).estado,
    ).toBe(200);
  } else expect(await c.paso(id, 'aceptar')).toBe(200);
  // El viaje se aceptó hace una hora (la hora real de un paso nunca queda antes del paso anterior).
  await m.DB.prepare(
    "UPDATE viajes SET asignado_en = datetime('now', '-60 minutes') WHERE operacion_id = ?",
  )
    .bind(id)
    .run();
  if (piloto) {
    const vinculo = await m.DB.prepare(
      'UPDATE proteccion_llegada SET asignado_en=(SELECT asignado_en FROM viajes WHERE operacion_id=?1) WHERE operacion_id=?1 AND conductor_id=?2',
    )
      .bind(id, c.id)
      .run();
    expect(vinculo.meta.changes).toBe(1);
  }
  const pin = (
    (await m.llamar('GET', `/datos/viajes/${id}`, undefined, cliente.token)).datos.viaje as {
      pin: string;
    }
  ).pin;
  let n = 0;
  const paso = async (nombre: string, cuerpo: unknown = {}) => {
    n++;
    const res = await m.crudo(`/datos/conductor/operaciones/${id}/${nombre}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${c.token}`,
        'content-type': 'application/json',
        'idempotency-key': `sin-senal-${nombre}-${n}`,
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
  const fila = async () =>
    m.DB.prepare(
      `SELECT estado, CAST((julianday('now') - julianday(llego_en)) * 86400 AS INTEGER) AS hace_llego,
              CAST((julianday('now') - julianday(iniciado_en)) * 86400 AS INTEGER) AS hace_inicio,
              CAST((julianday(iniciado_en) - julianday(llego_en)) * 86400 AS INTEGER) AS espera
         FROM viajes WHERE operacion_id = ?`,
    )
      .bind(id)
      .first<{ estado: string; hace_llego: number; hace_inicio: number; espera: number }>();
  /** La prueba de un paso deslizado hace `minutos`, con la lectura tomada en `donde`. */
  const guardado = (
    minutos: number,
    donde: { lat: number; lng: number } | null,
    extra: Record<string, unknown> = {},
  ) => {
    const ahora = Date.now();
    const hechoEn = ahora - minutos * MIN;
    return {
      sinSenal: {
        hechoEn,
        enviadoEn: ahora,
        lectura: donde ? { ...donde, precisionM: 12, tomadaEn: hechoEn - 2000, ...extra } : null,
      },
    };
  };
  return { m, c, id, cot, pin, paso, ir, fila, guardado, cliente, admin };
}

describe(
  'C-VIAJE-SIN-SENAL: el paso guardado sin conexión se valida con su lectura',
  { timeout: 30_000 },
  () => {
    it('el caso de Guayana: llegó e inició sin señal en el punto; al sincronizar a kilómetros, el viaje empieza con su precio', async () => {
      const e = await ciudad();
      // Cuando vuelve la señal el conductor ya está lejos, con el pasajero a bordo.
      await e.ir(LEJOS);
      const llegue = await e.paso('llegue', e.guardado(40, ORIGEN));
      expect(llegue.estado, JSON.stringify(llegue.datos)).toBe(200);
      const inicio = await e.paso('iniciar', { pin: e.pin, ...e.guardado(30, ORIGEN) });
      expect(inicio.estado, JSON.stringify(inicio.datos)).toBe(200);
      const v = await e.fila();
      expect(v?.estado).toBe('en_curso');
      // Las horas son las de cuando deslizó, no las de cuando volvió la señal.
      expect(v?.hace_llego).toBeGreaterThan(39 * 60);
      expect(v?.hace_inicio).toBeGreaterThan(29 * 60);
      expect(v?.espera).toBeGreaterThan(9 * 60);
      expect(v?.espera).toBeLessThan(11 * 60);
      // La llegada y el inicio quedan en el punto (no «lejos») y el precio no se toca.
      const llegada = await e.m.DB.prepare(
        'SELECT lejos, distancia_m FROM llegadas_viaje WHERE operacion_id = ?',
      )
        .bind(e.id)
        .first<{ lejos: number; distancia_m: number }>();
      expect(llegada?.lejos).toBe(0);
      const ini = await e.m.DB.prepare(
        'SELECT distancia_recogida_m, precio_estado, con_pin FROM inicios_viaje WHERE operacion_id = ?',
      )
        .bind(e.id)
        .first<{ distancia_recogida_m: number; precio_estado: string | null; con_pin: number }>();
      expect(ini?.distancia_recogida_m).toBeLessThan(50);
      expect(ini?.precio_estado).toBeNull();
      expect(ini?.con_pin).toBe(1);
      // Queda marcado para la revisión del equipo, con su lectura y su demora.
      const pasos = await e.m.DB.prepare(
        'SELECT paso, calidad, distancia_m, demora_s FROM pasos_sin_senal WHERE operacion_id = ? ORDER BY id',
      )
        .bind(e.id)
        .all<{ paso: string; calidad: string; distancia_m: number; demora_s: number }>();
      expect(pasos.results.map((p) => p.paso)).toEqual(['llegue', 'iniciar']);
      expect(pasos.results.every((p) => p.calidad === 'ok' && p.distancia_m < 50)).toBe(true);
      const alertas = await e.m.DB.prepare(
        "SELECT COUNT(*) AS n FROM alertas_regalo WHERE tipo = 'paso_sin_senal' AND operacion_id = ?",
      )
        .bind(e.id)
        .first<{ n: number }>();
      expect(alertas?.n).toBe(2);
    });

    it('la hora real nunca retrocede más allá del paso anterior (un reloj mentiroso no regala espera)', async () => {
      const e = await ciudad();
      await e.ir(LEJOS);
      // Dice que llegó hace 5 horas, pero aceptó el viaje hace una: la llegada queda en la aceptación.
      expect((await e.paso('llegue', e.guardado(300, ORIGEN))).estado).toBe(200);
      const v = await e.fila();
      expect(v?.hace_llego).toBeGreaterThan(59 * 60);
      expect(v?.hace_llego).toBeLessThan(61 * 60);
    });

    it('sin el paso guardado sigue la regla de siempre: lejos y sin código no empieza', async () => {
      const e = await ciudad();
      await e.ir(ORIGEN);
      expect((await e.paso('llegue')).estado).toBe(200);
      await e.ir(LEJOS);
      const r = await e.paso('iniciar');
      expect(r.estado).toBeGreaterThanOrEqual(400);
      expect((await e.fila())?.estado).toBe('conductor_llego');
      // Un cuerpo `sinSenal` que llegó enseguida (sin demora real) no cambia nada.
      const ahora = Date.now();
      const enseguida = await e.paso('iniciar', {
        sinSenal: {
          hechoEn: ahora - 5000,
          enviadoEn: ahora,
          lectura: { ...ORIGEN, precisionM: 5, tomadaEn: ahora - 5000 },
        },
      });
      expect(enseguida.estado).toBeGreaterThanOrEqual(400);
      expect((await e.fila())?.estado).toBe('conductor_llego');
    });

    it('contra el fraude: una lectura vieja o simulada no prueba el punto, y el código errado sigue sin pasar', async () => {
      const e = await ciudad();
      await e.ir(LEJOS);
      // Lectura tomada 20 minutos antes de deslizar: no vale como prueba; «Llegué» pasa marcado lejos.
      const ahora = Date.now();
      const vieja = await e.paso('llegue', {
        sinSenal: {
          hechoEn: ahora - 10 * MIN,
          enviadoEn: ahora,
          lectura: { ...ORIGEN, precisionM: 5, tomadaEn: ahora - 30 * MIN },
        },
      });
      expect(vieja.estado).toBe(200);
      const llegada = await e.m.DB.prepare(
        'SELECT lejos FROM llegadas_viaje WHERE operacion_id = ?',
      )
        .bind(e.id)
        .first<{ lejos: number }>();
      expect(llegada?.lejos).toBe(1);
      // Ubicación simulada: tampoco vale; sin código no empieza… y con código errado tampoco.
      const errado = await e.paso('iniciar', {
        pin: e.pin === '0000' ? '1111' : '0000',
        ...e.guardado(5, ORIGEN, { simulada: true }),
      });
      expect(errado.estado).toBe(409);
      expect((await e.fila())?.estado).toBe('conductor_llego');
      // Con el código correcto empieza, y la calidad de la lectura queda escrita para el equipo.
      const bien = await e.paso('iniciar', {
        pin: e.pin,
        ...e.guardado(5, ORIGEN, { simulada: true }),
      });
      expect(bien.estado, JSON.stringify(bien.datos)).toBe(200);
      const pasos = await e.m.DB.prepare(
        'SELECT paso, calidad FROM pasos_sin_senal WHERE operacion_id = ? ORDER BY id',
      )
        .bind(e.id)
        .all<{ paso: string; calidad: string }>();
      expect(pasos.results).toEqual([
        { paso: 'llegue', calidad: 'lectura_vieja' },
        { paso: 'iniciar', calidad: 'simulada' },
      ]);
    });

    it('«no se presentó» guardado sin conexión no obliga a volver; sin lectura en el punto, el cargo queda en revisión', async () => {
      const e = await ciudad();
      await e.ir(LEJOS);
      expect((await e.paso('llegue', e.guardado(30, ORIGEN))).estado).toBe(200);
      // Con la lectura en el punto y la espera cumplida: pasa normal.
      const r = await e.paso('no-se-presento', e.guardado(10, null));
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      expect((await e.fila())?.estado).toBe('no_show');
      const cargo = await e.m.DB.prepare(
        'SELECT cargo_estado, cargo_motivo FROM llegadas_viaje WHERE operacion_id = ?',
      )
        .bind(e.id)
        .first<{ cargo_estado: string | null; cargo_motivo: string | null }>();
      expect(cargo?.cargo_estado).toBe('revision');
      expect(cargo?.cargo_motivo).toBe('no_se_presento');
      // C-CREDITO-SOLO-GRAVES: queda anotado con su propio tipo (hoy aviso: no apaga el crédito).
      const alerta = await e.m.DB.prepare(
        'SELECT tipo, detalle FROM alertas_regalo WHERE operacion_id = ? AND detalle LIKE ?',
      )
        .bind(e.id, '%No se presentó%')
        .first<{ tipo: string; detalle: string }>();
      expect(alerta?.tipo).toBe('cargo_sin_prueba');
      expect(alerta?.detalle).toContain(MARCA_CARGO_SIN_PRUEBA);
    });

    it('terminar guardado sin conexión usa la lectura del destino y no vuelve con una pregunta', async () => {
      const e = await ciudad();
      await e.ir(ORIGEN);
      expect((await e.paso('llegue')).estado).toBe(200);
      expect((await e.paso('iniciar', { pin: e.pin })).estado).toBe(200);
      // Vuelve la señal lejos del destino (ya se fue); la lectura guardada es la del destino.
      await e.ir(ORIGEN);
      const fin = await e.paso('terminar', {
        fueraDestino: 'preguntar',
        ...e.guardado(15, DESTINO),
      });
      expect(fin.estado, JSON.stringify(fin.datos)).toBe(200);
      const v = await e.m.DB.prepare(
        'SELECT estado, fin_fuera_destino, fin_distancia_destino_m FROM viajes WHERE operacion_id = ?',
      )
        .bind(e.id)
        .first<{
          estado: string;
          fin_fuera_destino: string | null;
          fin_distancia_destino_m: number;
        }>();
      expect(v?.estado).toBe('terminado');
      expect(v?.fin_fuera_destino).toBeNull();
      expect(v?.fin_distancia_destino_m).toBeLessThan(50);
    });

    it('el viaje del conductor trae la huella del código, nunca el código', async () => {
      const e = await ciudad();
      const r = await e.m.llamar(
        'GET',
        '/datos/conductor/operaciones/actual',
        undefined,
        e.c.token,
      );
      const op = r.datos.operacion as Record<string, unknown>;
      expect(op.codigo_huella).toBe(huellaCodigo(e.id, e.pin));
      expect(JSON.stringify(op)).not.toContain(`"${e.pin}"`);
      expect(op.pin_recogida).toBeUndefined();
    });
  },
);

/**
 * C-VIAJE-SIN-SENAL-COMPLETO (22 dic 2026, carrera de Richard en Novi sin internet) — todos los países.
 * El «terminar» llegó 41 minutos tarde: el viaje tomó bien su hora y su punto, pero el historial quedó
 * sin ubicación, la duración real nunca se escribió y los puntos del GPS de esos minutos no sumaron.
 */
describe(
  'C-VIAJE-SIN-SENAL-COMPLETO: el viaje sin internet queda con su hora, su punto, su duración y su recorrido',
  { timeout: 30_000 },
  () => {
    it('el historial del «terminar» guardado lleva el punto y la hora en que tocó, y el viaje su duración real', async () => {
      const e = await ciudad();
      await e.ir(ORIGEN);
      expect((await e.paso('llegue')).estado).toBe(200);
      expect((await e.paso('iniciar', { pin: e.pin })).estado).toBe(200);
      await e.m.DB.prepare(
        "UPDATE viajes SET iniciado_en = datetime('now', '-40 minutes') WHERE operacion_id = ?",
      )
        .bind(e.id)
        .run();
      // Sin internet: el servidor no sabe dónde está desde hace rato.
      await e.m.DB.prepare(
        "UPDATE repartidores SET ubicacion_en = datetime('now', '-30 minutes') WHERE usuario_id = ?",
      )
        .bind(e.c.id)
        .run();
      const fin = await e.paso('terminar', e.guardado(30, DESTINO));
      expect(fin.estado, JSON.stringify(fin.datos)).toBe(200);
      const ev = await e.m.DB.prepare(
        "SELECT datos_json FROM eventos_operacion WHERE operacion_id = ? AND estado_nuevo = 'terminado'",
      )
        .bind(e.id)
        .first<{ datos_json: string }>();
      const datos = JSON.parse(ev?.datos_json ?? '{}') as {
        lat: number | null;
        lng: number | null;
        hecho_en?: string;
        sin_senal_s?: number;
      };
      expect(datos.lat).toBeCloseTo(DESTINO.lat, 4);
      expect(datos.lng).toBeCloseTo(DESTINO.lng, 4);
      expect(datos.sin_senal_s).toBeGreaterThan(29 * 60);
      const hace = (Date.now() - Date.parse(`${String(datos.hecho_en).replace(' ', 'T')}Z`)) / MIN;
      expect(hace).toBeGreaterThan(29);
      expect(hace).toBeLessThan(31);
      const v = await e.m.DB.prepare('SELECT duracion_s_real FROM viajes WHERE operacion_id = ?')
        .bind(e.id)
        .first<{ duracion_s_real: number | null }>();
      // Inició hace 40 min y tocó «terminar» hace 30: diez minutos de viaje, no cincuenta.
      expect(v?.duracion_s_real).toBeGreaterThan(9 * 60);
      expect(v?.duracion_s_real).toBeLessThan(11 * 60);
    });

    it('los puntos guardados sin internet que llegan después del «terminar» suman al recorrido de ese viaje', async () => {
      const e = await ciudad();
      await e.ir(ORIGEN);
      expect((await e.paso('llegue')).estado).toBe(200);
      expect((await e.paso('iniciar', { pin: e.pin })).estado).toBe(200);
      await e.m.DB.prepare(
        "UPDATE viajes SET iniciado_en = datetime('now', '-40 minutes'), distancia_m_real = NULL WHERE operacion_id = ?",
      )
        .bind(e.id)
        .run();
      await e.m.DB.prepare(
        "UPDATE repartidores SET ubicacion_en = datetime('now', '-39 minutes') WHERE usuario_id = ?",
      )
        .bind(e.c.id)
        .run();
      // Primero llega el «terminar» guardado (tocado hace 5 minutos, en el destino)…
      expect((await e.paso('terminar', e.guardado(5, DESTINO))).estado).toBe(200);
      // …y después los puntos del camino, en orden, con su edad. El último es de después del final.
      const pasos = 6;
      const puntos = Array.from({ length: pasos + 1 }, (_, i) => ({
        lat: ORIGEN.lat + ((DESTINO.lat - ORIGEN.lat) * i) / pasos,
        lng: ORIGEN.lng + ((DESTINO.lng - ORIGEN.lng) * i) / pasos,
        precision: 10,
        edadMs: (35 - i * 5) * MIN,
        enviadaEn: Date.now(),
      }));
      puntos.push({ lat: 25.9, lng: -80.0, precision: 10, edadMs: 1 * MIN, enviadaEn: Date.now() });
      const r = await e.m.llamar(
        'POST',
        '/datos/repartidor/ubicaciones',
        { puntos, viajeId: e.id },
        e.c.token,
      );
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      const v = await e.m.DB.prepare('SELECT distancia_m_real FROM viajes WHERE operacion_id = ?')
        .bind(e.id)
        .first<{ distancia_m_real: number | null }>();
      // De la recogida al destino hay unos 6,7 km; el punto de después del final no cuenta.
      expect(v?.distancia_m_real).toBeGreaterThan(6000);
      expect(v?.distancia_m_real).toBeLessThan(7500);
      const reenvio = await e.m.llamar(
        'POST',
        '/datos/repartidor/ubicaciones',
        { puntos, viajeId: e.id },
        e.c.token,
      );
      expect(reenvio.estado).toBe(200);
      expect(await metrosDelViaje(e)).toBe(v?.distancia_m_real);
    });
  },
);

type Ciudad = Awaited<ReturnType<typeof ciudad>>;
async function metrosDelViaje(e: Ciudad) {
  const fila = await e.m.DB.prepare('SELECT distancia_m_real FROM viajes WHERE operacion_id = ?')
    .bind(e.id)
    .first<{ distancia_m_real: number | null }>();
  return Number(fila?.distancia_m_real);
}

async function viajeActivo() {
  const e = await ciudad();
  await e.ir(ORIGEN);
  expect((await e.paso('llegue')).estado).toBe(200);
  expect((await e.paso('iniciar', { pin: e.pin })).estado).toBe(200);
  return e;
}

async function envejecerSenal(e: Ciudad) {
  await e.m.DB.prepare(
    "UPDATE ubicaciones_recientes SET creado_en = datetime('now', '-180 seconds') WHERE usuario_id = ?",
  )
    .bind(e.c.id)
    .run();
  await e.m.DB.prepare(
    "UPDATE repartidores SET ubicacion_en = datetime('now', '-180 seconds') WHERE usuario_id = ?",
  )
    .bind(e.c.id)
    .run();
}

function vuelta(ahora: number) {
  return [0, 0.001, 0].map((dy, i) => ({
    lat: ORIGEN.lat + dy,
    lng: ORIGEN.lng,
    precision: 8,
    edadMs: 25000 - i * 10000,
    enviadaEn: ahora,
  }));
}

async function mandarLote(e: Ciudad, puntos: unknown[]) {
  const r = await e.m.llamar(
    'POST',
    '/datos/repartidor/ubicaciones',
    { puntos, viajeId: e.id },
    e.c.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  expect(r.datos).toMatchObject({ ok: true, recibidos: puntos.length });
  return r.datos;
}

describe('C-SALTO-TRAS-CORTE', { timeout: 30_000 }, () => {
  // Intervalos del banco Android, trasladados a la ciudad sintética de la prueba.
  async function preparar() {
    const e = await viajeActivo();
    await envejecerSenal(e);
    await e.m.DB.prepare(
      "UPDATE viajes SET llego_en=datetime('now','-6 minutes'), iniciado_en=datetime('now','-5 minutes') WHERE operacion_id=?",
    )
      .bind(e.id)
      .run();
    const t = Math.floor(Date.now() / 1000) * 1000;
    const reloj = vi.spyOn(Date, 'now').mockReturnValue(t + 523);
    const punto = (metros: number, instante: number, enviada: number, edadMs: number) => ({
      lat: ORIGEN.lat + metros / 111_195,
      lng: ORIGEN.lng,
      precision: 5,
      simulada: false,
      instanteGps: t + instante,
      enviadaEn: t + enviada,
      edadMs,
    });
    const lote = [
      punto(62, -191596, 641, 192235),
      { ...punto(62, -86_493, 641, 87134), precision: 100 },
    ];
    const actual = punto(846.09, 4568, 4577, 7);
    expect(actual.instanteGps - lote[1]!.instanteGps).toBe(91_061);
    const enviar = async (p: object, token = e.c.token) => {
      const r = await e.m.llamar(
        'POST',
        '/datos/repartidor/ubicacion',
        { viajeId: e.id, ...p },
        token,
      );
      expect(r.estado).toBe(200);
      return r.datos;
    };
    const ficha = () =>
      e.m.DB.prepare('SELECT lat FROM repartidores WHERE usuario_id=?')
        .bind(e.c.id)
        .first<number>('lat');
    return { e, t, reloj, punto, lote, actual, enviar, ficha };
  }
  afterEach(() => vi.restoreAllMocks());

  it.each([
    { caso: 'punto literal antes de 10 s', veces: [9], literal: true, lote: false },
    { caso: 'lote recalculado a los 10 s', veces: [10], literal: false, lote: true },
    { caso: 'punto recalculado a los 12 s', veces: [12], literal: false, lote: false },
    { caso: 'lote literal a los 12 s', veces: [12], literal: true, lote: true },
    { caso: 'punto literal varias veces', veces: [6, 10, 12], literal: true, lote: false },
    {
      caso: 'punto a los 12 s con desfase de −2 ms',
      veces: [12],
      literal: false,
      lote: false,
      delta: -2,
    },
    {
      caso: 'lote a los 12 s con desfase de +2 ms',
      veces: [12],
      literal: false,
      lote: true,
      delta: 2,
    },
    {
      caso: 'lote con prefijo repetido y fuera de orden',
      veces: [11, 12],
      literal: false,
      lote: true,
      invertido: true,
    },
    {
      caso: 'lote literal fuera de orden',
      veces: [11, 12],
      literal: true,
      lote: true,
      invertido: true,
    },
  ])('reenvío de $caso conserva la referencia en ambos sentidos', async (caso) => {
    for (const posible of [false, true]) {
      const { e, t, reloj, punto, enviar, ficha } = await preparar();
      const fin = posible ? 14 : 24;
      const base = -fin * 1000;
      const primera = punto(60, base - 20_000, base, 20_000);
      const previa = punto(0, base - 25_000, base, 25_000);
      const porLote = 'invertido' in caso && caso.invertido;
      reloj.mockReturnValue(t + base);
      const entrega = porLote ? await mandarLote(e, [previa, primera]) : await enviar(primera);
      expect(entrega.guardado).toBe(true);
      const db = e.m.DB;
      // SQLite tiene su propio reloj. La última entrega ocurre ahora, las anteriores se fechan en el pasado.
      await db
        .prepare(
          "UPDATE ubicaciones_recientes SET creado_en=datetime(?,'unixepoch') WHERE usuario_id=?",
        )
        .bind((t + base) / 1000, e.c.id)
        .run();
      await db
        .prepare("UPDATE repartidores SET ubicacion_en=datetime(?,'unixepoch') WHERE usuario_id=?")
        .bind((t + base) / 1000 - 20, e.c.id)
        .run();
      const muestra = () =>
        db
          .prepare(
            'SELECT id,creado_en FROM ubicaciones_recientes WHERE usuario_id=? ORDER BY id DESC LIMIT 1',
          )
          .bind(e.c.id)
          .first<{ id: number; creado_en: string }>();
      const original = await muestra();
      expect(original).not.toBeNull();
      for (const s of caso.veces) {
        const ahora = t + base + s * 1000;
        reloj.mockReturnValue(ahora);
        const delta = 'delta' in caso ? (caso.delta ?? 0) : 0;
        const repetir = (p: typeof primera) =>
          caso.literal ? p : { ...p, enviadaEn: ahora, edadMs: ahora - p.instanteGps + delta };
        const repetida = caso.lote
          ? await mandarLote(e, porLote ? [repetir(primera), repetir(previa)] : [repetir(primera)])
          : await enviar(repetir(primera));
        expect(repetida.guardado).toBe(false);
        expect.soft(await muestra()).toEqual(original);
        expect(await metrosDelViaje(e)).toBe(60);
      }
      reloj.mockReturnValue(t);
      const final = punto(480, posible ? 0 : -41_000, 0, posible ? 0 : 41_000);
      const r = caso.lote ? await mandarLote(e, [primera, final]) : await enviar(final);
      expect(r.guardado).toBe(posible);
      if (!posible) expect(r.salto).toBe(true);
      expect(await metrosDelViaje(e)).toBe(posible ? 480 : 60);
      expect(await ficha()).toBeCloseTo((posible ? final : primera).lat, 8);
      reloj.mockRestore();
    }
  });

  it.each(['edad', 'leidaEn'])(
    '232/233 con %s no renueva una muestra ni obtiene crédito de reloj nativo',
    async (formato) => {
      const { e, t, reloj, punto, enviar } = await preparar();
      const inicio = t - 14_000;
      const { lat, lng, precision, simulada } = punto(60, -34_000, -14_000, 20_000);
      const original = (enviadaEn: number) => ({
        lat,
        lng,
        precision,
        simulada,
        enviadaEn,
        ...(formato === 'edad' ? { edadMs: enviadaEn - (t - 34_000) } : { leidaEn: t - 34_000 }),
      });
      reloj.mockReturnValue(inicio);
      expect((await enviar(original(inicio))).guardado).toBe(true);
      const db = e.m.DB;
      await db
        .prepare(
          "UPDATE ubicaciones_recientes SET creado_en=datetime(?,'unixepoch') WHERE usuario_id=?",
        )
        .bind(inicio / 1000, e.c.id)
        .run();
      await db
        .prepare("UPDATE repartidores SET ubicacion_en=datetime(?,'unixepoch') WHERE usuario_id=?")
        .bind(inicio / 1000 - 20, e.c.id)
        .run();
      reloj.mockReturnValue(inicio + 12_000);
      expect((await enviar(original(inicio + 12_000))).guardado).toBe(false);
      expect(
        await db
          .prepare('SELECT count(*) AS n FROM ubicaciones_recientes WHERE usuario_id=?')
          .bind(e.c.id)
          .first<number>('n'),
      ).toBe(1);
      expect(
        await db
          .prepare(
            "SELECT json_extract(recorrido_marcas,'$.relojSalto') AS reloj FROM viajes WHERE operacion_id=?",
          )
          .bind(e.id)
          .first<string>('reloj'),
      ).toBeNull();
      expect(await metrosDelViaje(e)).toBe(60);
    },
  );

  it('en un viaje activo el punto y el lote mantienen las mismas sentencias que en 232/233', async () => {
    async function contar(nativo: boolean) {
      const { e, t, reloj, lote, actual, enviar } = await preparar();
      const prepararSql = vi.spyOn(e.m.DB, 'prepare');
      const formato = (p: typeof actual) => (nativo ? p : { ...p, instanteGps: undefined });
      const r = await mandarLote(e, lote.map(formato));
      expect(r.guardado).toBe(true);
      const loteSql = prepararSql.mock.calls.length;
      prepararSql.mockClear();
      reloj.mockReturnValue(t + 4437);
      const s = await enviar(formato({ ...actual, lat: ORIGEN.lat + 124 / 111_195 }));
      expect(s.guardado).toBe(true);
      const puntoSql = prepararSql.mock.calls.length;
      expect([r, s].some((resp) => 'relojSalto' in resp || 'referencia' in resp)).toBe(false);
      prepararSql.mockRestore();
      reloj.mockRestore();
      expect(await metrosDelViaje(e)).toBe(124);
      return { loteSql, puntoSql };
    }
    const anteriores = await contar(false);
    expect(anteriores.loteSql).toBeGreaterThan(0);
    expect(anteriores.puntoSql).toBeGreaterThan(0);
    expect(await contar(true)).toEqual(anteriores);
  });

  it.each(['punto', 'lote'])(
    '784 m en 91,061 s entre capturas se guardan al primer %s aunque lleguen casi juntas',
    async (forma) => {
      const { e, t, reloj, lote, actual, enviar, ficha } = await preparar();
      expect((await mandarLote(e, lote)).guardado).toBe(true);
      expect(await metrosDelViaje(e)).toBe(62);
      reloj.mockReturnValue(t + 4437);
      const r = forma === 'punto' ? await enviar(actual) : await mandarLote(e, [...lote, actual]);
      expect(r.salto).not.toBe(true);
      expect(r).toMatchObject({ guardado: true });
      expect(await ficha()).toBeCloseTo(actual.lat, 8);
      expect(await metrosDelViaje(e)).toBe(846);
      await enviar(actual);
      await mandarLote(e, [...lote, actual]);
      expect(await metrosDelViaje(e)).toBe(846);
    },
  );

  it('el tiempo esperando red no convierte un salto físico en un tramo real', async () => {
    const { e, t, reloj, punto, enviar } = await preparar();
    reloj.mockReturnValue(t - 24_477);
    expect((await enviar(punto(62, -26000, -24359, 1641))).guardado).toBe(true);
    // SQLite usa su propio reloj. Simular también allí los 25 segundos entre recepciones.
    await e.m.DB.prepare(
      "UPDATE ubicaciones_recientes SET creado_en=datetime(creado_en,'-25 seconds') WHERE usuario_id=?",
    )
      .bind(e.c.id)
      .run();
    await e.m.DB.prepare(
      "UPDATE repartidores SET ubicacion_en=datetime(ubicacion_en,'-25 seconds') WHERE usuario_id=?",
    )
      .bind(e.c.id)
      .run();
    reloj.mockReturnValue(t);
    expect(await enviar(punto(846, -22000, 120, 22120))).toMatchObject({
      guardado: false,
      salto: true,
    });
    expect(await metrosDelViaje(e)).toBe(62);
  });

  it.each([
    'sesión',
    'otro inicio',
    'otra muestra',
    'sin hora',
    'futuro',
    'edad incoherente',
    'histórica',
    'simulada',
  ])('no se concede intervalo adicional con %s', async (caso) => {
    const { e, t, reloj, lote, actual, enviar, ficha } = await preparar();
    expect((await mandarLote(e, lote)).guardado).toBe(true);
    let token = e.c.token;
    if (caso === 'sesión') {
      const correo = await e.m.DB.prepare('SELECT correo FROM usuarios WHERE id=?')
        .bind(e.c.id)
        .first('correo');
      const entrada = await e.m.llamar('POST', '/datos/cuentas/entrar', {
        correo,
        clave: 'clave-segura-1',
      });
      expect(entrada.estado).toBe(200);
      token = entrada.datos.token;
    }
    if (caso === 'otro inicio')
      await e.m.DB.prepare(
        "UPDATE viajes SET iniciado_en=datetime(iniciado_en,'+1 second') WHERE operacion_id=?",
      )
        .bind(e.id)
        .run();
    if (caso === 'otra muestra')
      await e.m.DB.prepare(
        'INSERT INTO ubicaciones_recientes(usuario_id,lat,lng,precision_m) SELECT usuario_id,lat,lng,5 FROM repartidores WHERE usuario_id=?',
      )
        .bind(e.c.id)
        .run();
    reloj.mockReturnValue(t + 4437);
    const r = await enviar(
      {
        ...actual,
        ...(caso === 'sin hora' ? { instanteGps: undefined } : {}),
        ...(caso === 'futuro' ? { instanteGps: t + 62400, enviadaEn: t + 62410 } : {}),
        ...(caso === 'edad incoherente' ? { edadMs: 35_000 } : {}),
        ...(caso === 'histórica' ? { instanteGps: t - 95_000, edadMs: 99_577 } : {}),
        ...(caso === 'simulada' ? { simulada: true } : {}),
      },
      token,
    );
    expect(r.guardado).toBe(false);
    expect(await ficha()).toBeCloseTo(lote[1]!.lat, 8);
    expect(await metrosDelViaje(e)).toBe(62);
  });
});

describe('C-UBICACION-DEL-PASO', { timeout: 30_000 }, () => {
  // Mismo contrato de ubicacionPuntual de Driver, sin importar Expo ni usar un reloj real de GPS.
  function punto(e: Ciudad, metros: number, ms: number) {
    return {
      lat: ORIGEN.lat + metros / 111_195,
      lng: ORIGEN.lng,
      precision: 5,
      simulada: false,
      leidaEn: ms,
      enviadaEn: ms,
      edadMs: 0,
      viajeId: e.id,
    };
  }

  async function enviar(e: Ciudad, p: ReturnType<typeof punto>) {
    const r = await e.m.llamar('POST', '/datos/repartidor/ubicacion', p, e.c.token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    return r.datos;
  }

  it.each(['asignado', 'conductor_llego', 'quieto', 'en_curso'] as const)(
    'reintentar el aviso de %s conserva 50 m, la vuelta y el último tramo real',
    async (estado) => {
      const e = await ciudad();
      await e.ir(ORIGEN);
      const t = Date.now() - 63_000;
      const salida = punto(e, 0, t);
      const avance = punto(e, 50, t + 21_000);
      if (estado !== 'asignado') expect((await e.paso('llegue')).estado).toBe(200);
      if (estado === 'en_curso') expect((await e.paso('iniciar', { pin: e.pin })).estado).toBe(200);
      if (estado !== 'quieto') await envejecerSenal(e);
      expect((await enviar(e, salida)).guardado).toBe(estado !== 'quieto');
      if (estado === 'asignado') expect((await e.paso('llegue')).estado).toBe(200);
      if (estado !== 'en_curso') expect((await e.paso('iniciar', { pin: e.pin })).estado).toBe(200);
      await envejecerSenal(e);
      expect((await enviar(e, avance)).guardado).toBe(true);
      expect(await metrosDelViaje(e)).toBe(50);
      // Se perdió el acuse. La red entrega de nuevo el mismo cuerpo tras haber avanzado.
      await envejecerSenal(e);
      const repetido = await enviar(e, salida);
      expect(await metrosDelViaje(e)).toBe(50);
      expect(repetido.guardado).toBe(false);
      const ficha = await e.m.DB.prepare('SELECT lat FROM repartidores WHERE usuario_id=?')
        .bind(e.c.id)
        .first<{ lat: number }>();
      expect(ficha?.lat).toBe(avance.lat);
      await envejecerSenal(e);
      expect((await enviar(e, punto(e, 0, t + 42_000))).guardado).toBe(true);
      expect(await metrosDelViaje(e)).toBe(100);
      await envejecerSenal(e);
      const final = punto(e, 50, t + 63_000);
      expect((await enviar(e, final)).guardado).toBe(true);
      expect(await metrosDelViaje(e)).toBe(150);
      await e.ir(DESTINO);
      expect((await e.paso('terminar')).estado).toBe(200);
      await envejecerSenal(e);
      await enviar(e, final);
      expect(await metrosDelViaje(e)).toBe(150);
    },
  );

  it('la regla se conserva al retirar el piloto pero nunca pasa a otra asignación', async () => {
    const e = await ciudad(true);
    await e.m.DB.exec(
      `UPDATE config SET valor='{"conductores":[]}' WHERE clave='espera_gps_driver_235_v1'`,
    );
    expect((await vigente(e.m.DB, e.id)).activa).toBe(true);
    await e.m.DB.prepare(
      "UPDATE viajes SET asignado_en=datetime(asignado_en,'+1 second') WHERE operacion_id=?",
    )
      .bind(e.id)
      .run();
    expect((await vigente(e.m.DB, e.id)).activa).toBe(false);
  });

  it('tras drenar las marcas, un cierre de servidor anterior sin huellas no guarda coordenadas', async () => {
    const e = await viajeActivo();
    await e.ir(DESTINO);
    await e.m.DB.prepare('UPDATE viajes SET recorrido_marcas=NULL WHERE operacion_id=?')
      .bind(e.id)
      .run();
    expect((await e.paso('terminar')).estado).toBe(200);
    expect(
      await e.m.DB.prepare('SELECT recorrido_marcas FROM viajes WHERE operacion_id=?')
        .bind(e.id)
        .first(),
    ).toEqual({ recorrido_marcas: null });
  });

  it('el aviso de recogida vencido tampoco suma metros al repetirse en curso', async () => {
    const e = await ciudad(true);
    await e.ir(ORIGEN);
    expect((await e.paso('llegue')).estado).toBe(200);
    const t = Date.now() - 45_000;
    const salida = punto(e, 0, t);
    expect((await enviar(e, salida)).lecturaVieja).toBe(true);
    expect((await e.paso('iniciar', { pin: e.pin })).estado).toBe(200);
    await envejecerSenal(e);
    expect((await enviar(e, punto(e, 50, t + 41_000))).guardado).toBe(true);
    expect(await metrosDelViaje(e)).toBe(50);
    await envejecerSenal(e);
    await enviar(e, salida);
    expect(await metrosDelViaje(e)).toBe(50);
  });

  it.each(['buscando', 'cancelado', 'no_show', 'sin_conductor'])(
    'al pasar a %s se retira la huella sin coordenadas de la recogida',
    async (estado) => {
      const e = await ciudad();
      await e.ir(ORIGEN);
      await enviar(e, punto(e, 0, Date.now()));
      const marcas = () =>
        e.m.DB.prepare('SELECT recorrido_marcas FROM viajes WHERE operacion_id=?')
          .bind(e.id)
          .first<string>('recorrido_marcas');
      const antes = JSON.parse((await marcas()) ?? 'null');
      expect(antes?.vistas).toHaveLength(1);
      expect(antes).not.toHaveProperty('ultimaAceptada');
      expect(antes).not.toHaveProperty('origenCierre');
      if (estado === 'no_show') expect((await e.paso('llegue')).estado).toBe(200);
      const cambiar = (a: string, actor: string) =>
        e.m.DB.prepare(
          'UPDATE viajes SET estado=?, ultimo_actor=?, ultima_clave=? WHERE operacion_id=?',
        )
          .bind(a, actor, 'prueba-' + a, e.id)
          .run();
      if (estado === 'sin_conductor') await cambiar('buscando', 'conductor');
      await cambiar(
        estado,
        estado === 'cancelado' ? 'cliente' : estado === 'sin_conductor' ? 'sistema' : 'conductor',
      );
      expect(await marcas()).toBeNull();
    },
  );

  it.each([-1, 1])(
    'un lote nativo con edad distinta por %i ms conserva la salida de 100 m',
    async (desfase) => {
      const e = await ciudad();
      await e.ir(ORIGEN);
      expect((await e.paso('llegue')).estado).toBe(200);
      const t = Date.now() - 42_000;
      const salida = punto(e, 0, t);
      await enviar(e, salida);
      expect((await e.paso('iniciar', { pin: e.pin })).estado).toBe(200);
      await envejecerSenal(e);
      await enviar(e, punto(e, 50, t + 21_000));
      expect(await metrosDelViaje(e)).toBe(50);
      await envejecerSenal(e);
      const fin = punto(e, 100, t + 42_000);
      const lote = [
        {
          lat: salida.lat,
          lng: salida.lng,
          instanteGps: t,
          enviadaEn: fin.enviadaEn,
          edadMs: 42_000 + desfase,
          precision: 5,
        },
        {
          lat: fin.lat,
          lng: fin.lng,
          instanteGps: fin.leidaEn,
          enviadaEn: fin.enviadaEn,
          edadMs: 0,
          precision: 5,
        },
      ];
      expect((await mandarLote(e, lote)).guardado).toBe(true);
      expect(await metrosDelViaje(e)).toBe(100);
      await mandarLote(
        e,
        lote.map((p) => ({ ...p, enviadaEn: p.enviadaEn + 2000, edadMs: p.edadMs + 2000 })),
      );
      expect(await metrosDelViaje(e)).toBe(100);
    },
  );

  it('un punto nativo o anterior no se registra como botón antes de la salida', async () => {
    const e = await ciudad();
    await e.ir(ORIGEN);
    const t = Date.now();
    const aviso = { lat: ORIGEN.lat, lng: ORIGEN.lng, precision: 8, viajeId: e.id };
    for (const reloj of [
      {},
      { leidaEn: t - 200, enviadaEn: t },
      { edadMs: 200, enviadaEn: t },
      { instanteGps: t - 199, edadMs: 200, enviadaEn: t },
    ]) {
      await envejecerSenal(e);
      const r = await e.m.llamar(
        'POST',
        '/datos/repartidor/ubicacion',
        { ...aviso, ...reloj },
        e.c.token,
      );
      expect(r.estado).toBe(200);
      expect(r.datos.guardado).toBe(true);
      expect(
        await e.m.DB.prepare('SELECT recorrido_marcas FROM viajes WHERE operacion_id=?')
          .bind(e.id)
          .first('recorrido_marcas'),
      ).toBeNull();
    }
  });

  it('el instante nativo no sustituye la edad ni rejuvenece una lectura antigua', async () => {
    const e = await viajeActivo();
    await envejecerSenal(e);
    const t = Date.now();
    const nativo = {
      lat: ORIGEN.lat,
      lng: ORIGEN.lng,
      precision: 5,
      viajeId: e.id,
      instanteGps: t,
      enviadaEn: t,
    };
    for (const campos of [
      { edadMs: 91_000 },
      { edadMs: 86_400_001 },
      { edadMs: -1 },
      {},
      { edadMs: 10, instanteGps: t - 180_000 },
      { edadMs: 10, instanteGps: t - 180_000, enviadaEn: t - 180_000 },
    ]) {
      const r = await e.m.llamar(
        'POST',
        '/datos/repartidor/ubicacion',
        { ...nativo, ...campos },
        e.c.token,
      );
      expect(r.estado).toBe(200);
      expect(r.datos).toMatchObject({ guardado: false, lecturaVieja: true });
    }
    expect(await metrosDelViaje(e)).toBe(0);
    const nueva = await e.m.llamar(
      'POST',
      '/datos/repartidor/ubicacion',
      { ...nativo, instanteGps: t - 100, edadMs: 101 },
      e.c.token,
    );
    expect(nueva.datos.guardado).toBe(true);
  });

  it('un lote con otra edad, el aviso de recogida y una lectura nueva solo aporta el avance', async () => {
    const e = await ciudad();
    await e.ir(ORIGEN);
    expect((await e.paso('llegue')).estado).toBe(200);
    const t = Date.now() - 42_000;
    const salida = punto(e, 0, t);
    await enviar(e, salida);
    expect((await e.paso('iniciar', { pin: e.pin })).estado).toBe(200);
    await envejecerSenal(e);
    await enviar(e, punto(e, 50, t + 21_000));
    expect(await metrosDelViaje(e)).toBe(50);
    await envejecerSenal(e);
    await mandarLote(e, [
      { lat: salida.lat, lng: salida.lng, enviadaEn: t + 42_000, edadMs: 42_000, precision: 5 },
      punto(e, 100, t + 42_000),
    ]);
    expect(await metrosDelViaje(e)).toBe(100);
  });
});

describe('C-KILOMETROS-UNICOS', { timeout: 30_000 }, () => {
  it('un reintento del mismo lote no cambia la distancia del viaje activo', async () => {
    const e = await viajeActivo();
    const puntos = vuelta(Date.now());
    expect(await metrosDelViaje(e)).toBe(0);
    await mandarLote(e, puntos);
    expect(await metrosDelViaje(e)).toBe(222);
    await mandarLote(e, puntos);
    expect(await metrosDelViaje(e)).toBe(222);
  });

  it('dos entregas simultáneas, reintento con otra edad y vuelta realmente nueva', async () => {
    const e = await viajeActivo();
    const ahora = Date.now();
    const puntos = vuelta(ahora);
    const reenvio = puntos.map((p) => ({ ...p, enviadaEn: ahora + 3000, edadMs: p.edadMs + 3000 }));
    await Promise.all([mandarLote(e, puntos), mandarLote(e, reenvio)]);
    expect(await metrosDelViaje(e)).toBe(222);
    await mandarLote(e, reenvio);
    expect(await metrosDelViaje(e)).toBe(222);
    await mandarLote(e, vuelta(ahora + 30_000));
    expect(await metrosDelViaje(e)).toBe(444);
  });

  it('una curva conserva ambos tramos y no suma también la diagonal', async () => {
    const e = await viajeActivo();
    await envejecerSenal(e);
    const ahora = Date.now();
    const a = { lat: ORIGEN.lat, lng: ORIGEN.lng, enviadaEn: ahora, edadMs: 30_000, precision: 8 };
    const b = { ...a, lat: a.lat + 0.001, edadMs: 10_000 };
    const c = { ...b, lng: b.lng + 0.001, edadMs: 0 };
    expect((await mandarLote(e, [a, b, c])).guardado).toBe(true);
    // En esta latitud son unos 111 metros hacia el norte y 100 hacia el este.
    expect(await metrosDelViaje(e)).toBe(211);
    await mandarLote(e, [a, b, c]);
    expect(await metrosDelViaje(e)).toBe(211);
  });

  it('respeta un solape parcial sin volver al punto anterior', async () => {
    const e = await viajeActivo();
    const ahora = Date.now();
    const a = { lat: ORIGEN.lat, lng: ORIGEN.lng, enviadaEn: ahora, edadMs: 30_000, precision: 8 };
    const b = { ...a, lat: a.lat + 0.001, edadMs: 20_000 };
    const c = { ...a, edadMs: 10_000 };
    const d = { ...a, lat: a.lat - 0.001, edadMs: 0 };
    await envejecerSenal(e);
    await mandarLote(e, [a, b, c]);
    expect(await metrosDelViaje(e)).toBe(222);
    await envejecerSenal(e);
    const r = await mandarLote(e, [b, c, d]);
    expect(r.guardado).toBe(true);
    expect(await metrosDelViaje(e)).toBe(333);
    await mandarLote(e, [a, b, c, d]);
    expect(await metrosDelViaje(e)).toBe(333);
  });

  it('un punto sin acuse vuelve con el siguiente en un lote y no se repite ni en la ruta individual', async () => {
    const e = await viajeActivo();
    const ahora = Date.now();
    const p = {
      lat: ORIGEN.lat + 0.001,
      lng: ORIGEN.lng,
      leidaEn: ahora,
      enviadaEn: ahora,
      precision: 8,
    };
    const q = { ...ORIGEN, enviadaEn: ahora + 10_000, edadMs: 0, precision: 8 };
    const individual = async () => {
      const r = await e.m.llamar(
        'POST',
        '/datos/repartidor/ubicacion',
        { ...p, viajeId: e.id },
        e.c.token,
      );
      expect(r.estado).toBe(200);
      expect(r.datos.ok).toBe(true);
    };
    await envejecerSenal(e);
    await individual();
    expect(await metrosDelViaje(e)).toBe(111);
    await envejecerSenal(e);
    const lote = [
      { lat: p.lat, lng: p.lng, enviadaEn: ahora + 10_000, edadMs: 10_000, precision: 8 },
      q,
    ];
    await mandarLote(e, lote);
    expect(await metrosDelViaje(e)).toBe(222);
    await envejecerSenal(e);
    await individual();
    expect(await metrosDelViaje(e)).toBe(222);
    await mandarLote(e, lote);
    expect(await metrosDelViaje(e)).toBe(222);
  });

  it('los mismos puntos contabilizados en curso no suman otra vez al llegar tras el cierre', async () => {
    const e = await viajeActivo();
    const puntos = vuelta(Date.now());
    await mandarLote(e, puntos);
    expect(await metrosDelViaje(e)).toBe(222);
    await e.m.DB.prepare(
      "UPDATE viajes SET iniciado_en = datetime('now', '-40 minutes') WHERE operacion_id = ?",
    )
      .bind(e.id)
      .run();
    await e.ir(DESTINO);
    expect((await e.paso('terminar')).estado).toBe(200);
    await e.ir(ORIGEN);
    await mandarLote(e, puntos);
    expect(await metrosDelViaje(e)).toBe(222);
  });
  it('si llega un cierre mientras se escribe la ficha, vuelve a validar el intervalo del viaje', async () => {
    const e = await viajeActivo();
    await envejecerSenal(e);
    await e.m.DB.prepare(
      "UPDATE viajes SET iniciado_en = datetime('now', '-40 minutes') WHERE operacion_id = ?",
    )
      .bind(e.id)
      .run();
    // Solo en SQLite de prueba. Un cierre atrasado entra exactamente antes de la suma.
    await e.m.DB.exec(`CREATE TRIGGER cierre_justo_al_guardar AFTER UPDATE OF lat ON repartidores
      BEGIN
        UPDATE viajes SET estado = 'terminado', ultima_clave = 'prueba-cierre-concurrente'
          WHERE estado = 'en_curso';
        -- El disparador del estado pone la hora de recepción. El cierre sin señal aplica su hora después.
        UPDATE viajes SET terminado_en = datetime('now', '-5 minutes')
          WHERE ultima_clave = 'prueba-cierre-concurrente';
      END`);
    const fuera = vuelta(Date.now());
    const respuesta = await mandarLote(e, fuera);
    expect(respuesta.guardado).toBe(true);
    expect((await e.fila())?.estado).toBe('terminado');
    expect(await metrosDelViaje(e)).toBe(0);
    const dentro = fuera.map((p) => ({ ...p, edadMs: p.edadMs + 10 * MIN }));
    await Promise.all([mandarLote(e, dentro), mandarLote(e, dentro)]);
    expect(await metrosDelViaje(e)).toBe(222);
  });
  it('las lecturas simuladas no cuentan ni bloquean lecturas válidas en una base local', async () => {
    const e = await viajeActivo();
    const puntos = vuelta(Date.now());
    const ficticio = await mandarLote(
      e,
      puntos.map((p) => ({ ...p, simulada: true })),
    );
    expect(ficticio).toMatchObject({ simulada: true, guardado: false });
    expect(await metrosDelViaje(e)).toBe(0);
    const marcas = await e.m.DB.prepare('SELECT recorrido_marcas FROM viajes WHERE operacion_id=?')
      .bind(e.id)
      .first();
    expect(marcas).toEqual({ recorrido_marcas: null });
    await mandarLote(e, puntos);
    expect(await metrosDelViaje(e)).toBe(222);
  });
  it('repetir un salto rechazado como prefijo no lo convierte en el origen del siguiente tramo', async () => {
    const e = await viajeActivo();
    const ahora = Date.now();
    const salto = {
      lat: ORIGEN.lat + 1,
      lng: ORIGEN.lng,
      precision: 8,
      enviadaEn: ahora,
      edadMs: 0,
    };
    await mandarLote(e, [{ ...salto, lat: ORIGEN.lat, enviadaEn: ahora - 10000 }]);
    expect(await mandarLote(e, [salto])).toMatchObject({ salto: true, guardado: false });
    await envejecerSenal(e);
    const nuevo = { ...salto, lat: ORIGEN.lat + 0.001, enviadaEn: ahora + 20000 };
    expect((await mandarLote(e, [salto, nuevo])).guardado).toBe(true);
    expect(await metrosDelViaje(e)).toBe(111);
  });
  async function viajeCerrado() {
    const e = await viajeActivo();
    await e.m.DB.prepare(
      "UPDATE viajes SET iniciado_en = datetime('now', '-40 minutes') WHERE operacion_id = ?",
    )
      .bind(e.id)
      .run();
    await e.m.DB.prepare(
      "UPDATE repartidores SET ubicacion_en = datetime('now', '-39 minutes') WHERE usuario_id = ?",
    )
      .bind(e.c.id)
      .run();
    expect((await e.paso('terminar', e.guardado(5, DESTINO))).estado).toBe(200);
    return e;
  }
  it.each([
    { transito: 10, captura: -5, metros: 111 },
    { transito: 40, captura: -5, metros: 111 },
    { transito: 10, captura: 5, metros: 0 },
    { transito: 40, captura: -5, incoherente: true, metros: 0 },
    { transito: 180, captura: -5, metros: 0 },
  ])(
    'lote nativo al cerrar con $transito s en tránsito y captura $captura s, solo suma $metros m',
    async ({ transito, captura, incoherente, metros }) => {
      const e = await viajeCerrado();
      const fin = Math.floor(Date.now() / 1000) * 1000 - transito * 1000;
      await e.m.DB.prepare(
        "UPDATE viajes SET terminado_en=datetime(?,'unixepoch') WHERE operacion_id=?",
      )
        .bind(fin / 1000, e.id)
        .run();
      const instanteGps = fin + captura * 1000;
      const enviadaEn = Math.max(fin, instanteGps);
      const p = {
        lat: ORIGEN.lat + 0.001,
        lng: ORIGEN.lng,
        precision: 8,
        instanteGps,
        enviadaEn,
        edadMs: incoherente ? 0 : enviadaEn - instanteGps,
      };
      await mandarLote(e, [p]);
      expect(await metrosDelViaje(e)).toBe(metros);
      await mandarLote(e, [p]);
      expect(await metrosDelViaje(e)).toBe(metros);
    },
  );
  it.each([
    { cerca: 'de la recogida', avance: 0, diferencia: 0.001, metros: 111 },
    { cerca: 'del salto rechazado', avance: 0, diferencia: 1.001, metros: 0 },
    {
      cerca: 'del último punto válido tras avanzar',
      avance: 0.002,
      diferencia: 0.001,
      metros: 333,
    },
  ])(
    'tras el cierre, repetir un salto y continuar cerca $cerca deja $metros m',
    async ({ avance, diferencia, metros }) => {
      const e = await viajeCerrado();
      const a = {
        lat: ORIGEN.lat + avance,
        lng: ORIGEN.lng,
        precision: 8,
        enviadaEn: Date.now(),
        edadMs: 20 * MIN,
      };
      const salto = { ...a, lat: a.lat + 1, edadMs: 19 * MIN };
      const b = { ...a, lat: a.lat + diferencia, edadMs: 18 * MIN };
      await mandarLote(e, [a, salto]);
      expect(await metrosDelViaje(e)).toBe(avance ? 222 : 0);
      await mandarLote(e, [salto]);
      await mandarLote(e, avance ? [a, salto, b] : [salto, b]);
      expect(await metrosDelViaje(e)).toBe(metros);
      await mandarLote(e, [a, salto, b]);
      expect(await metrosDelViaje(e)).toBe(metros);
    },
  );
  it.each([
    { entregas: ['AS', 'S', 'SB', 'ASB'], metros: [222, 222, 333, 333] },
    { entregas: ['A', 'B'], metros: [222, 333] },
    { entregas: ['P', 'A', 'B'], metros: [111, 222, 333] },
    { entregas: ['P', 'PA', 'AB'], metros: [111, 222, 333] },
    { entregas: ['PA', 'PS', 'PB'], metros: [222, 222, 333] },
  ])(
    'tras el cierre, los fragmentos $entregas continúan en el último punto aceptado',
    async ({ entregas, metros }) => {
      const e = await viajeCerrado();
      const ahora = Date.now();
      const punto = (dy: number, minutos: number) => ({
        lat: ORIGEN.lat + dy,
        lng: ORIGEN.lng,
        precision: 8,
        enviadaEn: ahora,
        edadMs: minutos * MIN,
      });
      const puntos = {
        P: punto(0.001, 21),
        A: punto(0.002, 20),
        S: punto(1.002, 19),
        B: punto(0.003, 18),
      };
      const mediciones = [];
      for (const envio of entregas) {
        await mandarLote(
          e,
          [...envio].map((id) => puntos[id as keyof typeof puntos]),
        );
        mediciones.push(await metrosDelViaje(e));
      }
      expect(mediciones).toEqual(metros);
    },
  );
  it.each([false, true])(
    'al cerrar, conserva A aunque cambie la ficha y llegue B sin A (salto previo %s)',
    async (conSalto) => {
      const e = await viajeActivo();
      const a = {
        lat: ORIGEN.lat + 0.002,
        lng: ORIGEN.lng,
        precision: 8,
        enviadaEn: Date.now(),
        edadMs: 0,
      };
      await mandarLote(e, [a]);
      expect(await metrosDelViaje(e)).toBe(222);
      await e.m.DB.prepare(
        "UPDATE viajes SET iniciado_en = datetime('now', '-40 minutes') WHERE operacion_id = ?",
      )
        .bind(e.id)
        .run();
      await e.m.DB.prepare(
        "UPDATE repartidores SET ubicacion_en = datetime('now', '-8 minutes') WHERE usuario_id = ?",
      )
        .bind(e.c.id)
        .run();
      expect((await e.paso('terminar', e.guardado(5, DESTINO))).estado).toBe(200);
      await e.ir({ lat: ORIGEN.lat + 0.005, lng: ORIGEN.lng });
      const b = { ...a, lat: ORIGEN.lat + 0.003, edadMs: 6 * MIN };
      const salto = { ...a, lat: a.lat + 1, edadMs: 7 * MIN };
      await mandarLote(e, conSalto ? [salto, b] : [b]);
      expect(await metrosDelViaje(e)).toBe(333);
      await mandarLote(e, [salto, b]);
      expect(await metrosDelViaje(e)).toBe(333);
    },
  );
  it('al corregir la hora real del cierre a 24 horas atrás se descarta incluso la ficha de ese intervalo', async () => {
    const e = await viajeActivo();
    await mandarLote(e, [
      { lat: ORIGEN.lat + 0.001, lng: ORIGEN.lng, precision: 8, enviadaEn: Date.now(), edadMs: 0 },
    ]);
    expect((await e.paso('terminar')).estado).toBe(200);
    const marcas = async () =>
      (
        await e.m.DB.prepare('SELECT recorrido_marcas FROM viajes WHERE operacion_id=?')
          .bind(e.id)
          .first<{ recorrido_marcas: string }>()
      )?.recorrido_marcas;
    expect(await marcas()).toContain('origenCierre');
    await e.m.DB.prepare(
      "UPDATE repartidores SET ubicacion_en = datetime('now', '-25 hours') WHERE usuario_id = ?",
    )
      .bind(e.c.id)
      .run();
    await e.m.DB.prepare(
      `UPDATE viajes SET iniciado_en = datetime('now', '-26 hours'),
      terminado_en = datetime('now', '-24 hours') WHERE operacion_id = ?`,
    )
      .bind(e.id)
      .run();
    expect(await marcas()).not.toContain('origenCierre');
  });
  it.each([24, 25])(
    'Terminar con %i horas de demora no guarda un punto ya vencido',
    async (horas) => {
      const e = await viajeActivo();
      await mandarLote(e, [
        {
          lat: ORIGEN.lat + 0.001,
          lng: ORIGEN.lng,
          precision: 8,
          enviadaEn: Date.now(),
          edadMs: 0,
        },
      ]);
      await e.m.DB.prepare(
        "UPDATE repartidores SET ubicacion_en = datetime('now', '-25 hours') WHERE usuario_id = ?",
      )
        .bind(e.c.id)
        .run();
      await e.m.DB.prepare(
        `UPDATE viajes SET asignado_en=datetime('now','-28 hours'), llego_en=datetime('now', '-27 hours'), iniciado_en = datetime('now', '-26 hours') WHERE operacion_id = ?`,
      )
        .bind(e.id)
        .run();
      expect((await e.paso('terminar', e.guardado(horas * 60, DESTINO))).estado).toBe(200);
      const v = await e.m.DB.prepare(
        `SELECT recorrido_marcas, terminado_en <= datetime('now','-1 day') AS vencido FROM viajes WHERE operacion_id = ?`,
      )
        .bind(e.id)
        .first<{ recorrido_marcas: string; vencido: number }>();
      expect(v?.vencido).toBe(1);
      expect(v?.recorrido_marcas).toContain('ultimaAceptada');
      expect(v?.recorrido_marcas).not.toContain('origenCierre');
    },
  );
  it('un cierre sin ficha de posición no se bloquea ni inventa una referencia', async () => {
    const e = await viajeActivo();
    await mandarLote(e, [
      { lat: ORIGEN.lat + 0.001, lng: ORIGEN.lng, precision: 8, enviadaEn: Date.now(), edadMs: 0 },
    ]);
    await e.m.DB.prepare(
      'UPDATE repartidores SET ubicacion_en = NULL, lat = NULL, lng = NULL WHERE usuario_id = ?',
    )
      .bind(e.c.id)
      .run();
    expect((await e.paso('terminar')).estado).toBe(200);
    const v = await e.m.DB.prepare(
      'SELECT estado, recorrido_marcas FROM viajes WHERE operacion_id=?',
    )
      .bind(e.id)
      .first<{ estado: string; recorrido_marcas: string }>();
    expect(v?.estado).toBe('terminado');
    expect(v?.recorrido_marcas).not.toContain('origenCierre');
  });
  it('la referencia tardía se sustituye sin historial y no sale en acuses, fichas, recibos ni historiales', async () => {
    const e = await viajeCerrado();
    const a = {
      lat: ORIGEN.lat + 0.0012345678,
      lng: ORIGEN.lng,
      precision: 8,
      enviadaEn: Date.now(),
      edadMs: 20 * MIN,
    };
    const b = { ...a, lat: ORIGEN.lat + 0.0022345678, edadMs: 19 * MIN };
    await mandarLote(e, [a]);
    const acuse = await mandarLote(e, [b]);
    const v = await e.m.DB.prepare('SELECT recorrido_marcas FROM viajes WHERE operacion_id=?')
      .bind(e.id)
      .first<{ recorrido_marcas: string }>();
    const lat = Number(b.lat.toFixed(6));
    expect(JSON.parse(v!.recorrido_marcas).origenCierre).toEqual({ lat, lng: b.lng });
    expect(v?.recorrido_marcas).not.toContain(String(Number(a.lat.toFixed(6))));
    const respuestas = [acuse];
    for (const [ruta, token] of [
      [`/datos/viajes/${e.id}`, e.cliente.token],
      ['/datos/viajes/historial', e.cliente.token],
      ['/datos/conductor/viajes/historial', e.c.token],
      [`/datos/viajes/${e.id}/recibo`, e.cliente.token],
      [`/datos/conductor/viajes/${e.id}/recibo`, e.c.token],
      [`/datos/admin/viajes/${e.id}`, e.admin.token],
    ] as const) {
      const r = await e.m.llamar('GET', ruta, undefined, token);
      expect(r.estado, ruta).toBe(200);
      respuestas.push(r.datos);
    }
    const texto = JSON.stringify(respuestas);
    expect(texto).not.toMatch(/recorrido_marcas|recorridoMarcas|origenCierre|ultimaAceptada/);
    expect(texto).not.toContain(String(lat));
  });
  it('el formato sin identificador reusa las marcas del viaje en curso', async () => {
    const e = await viajeActivo();
    const puntos = vuelta(Date.now());
    const primera = await e.m.llamar(
      'POST',
      '/datos/repartidor/ubicaciones',
      { puntos },
      e.c.token,
    );
    expect(primera.estado).toBe(200);
    expect(await metrosDelViaje(e)).toBe(222);
    await mandarLote(e, puntos);
    expect(await metrosDelViaje(e)).toBe(222);
  });
  it('la recta de un lote del viaje anterior no se pasa al siguiente viaje del conductor', async () => {
    const e = await viajeActivo();
    await e.m.DB.prepare(
      "UPDATE viajes SET iniciado_en = datetime('now', '-40 minutes') WHERE operacion_id = ?",
    )
      .bind(e.id)
      .run();
    expect(await e.c.paso(e.id, 'terminar')).toBe(200);
    const cotizar = await e.m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
      e.cliente.token,
    );
    const pedir = await e.m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cotizar.datos.cotizacion.id, metodoPago: 'efectivo' },
      e.cliente.token,
    );
    expect(pedir.estado, JSON.stringify(pedir.datos)).toBe(201);
    const siguiente = pedir.datos.viaje.id as string;
    expect(await e.c.paso(siguiente, 'aceptar')).toBe(200);
    expect(await e.c.paso(siguiente, 'llegue')).toBe(200);
    const pin = (await e.m.llamar('GET', `/datos/viajes/${siguiente}`, undefined, e.cliente.token))
      .datos.viaje.pin;
    expect(await e.c.paso(siguiente, 'iniciar', { pin })).toBe(200);
    await envejecerSenal(e);
    const puntos = vuelta(Date.now()).slice(0, 2);
    const r = await mandarLote(e, puntos);
    expect(r.guardado).toBe(true);
    expect(await metrosDelViaje(e)).toBe(111);
    expect(await metrosDelViaje({ ...e, id: siguiente })).toBe(0);
  });
});

/**
 * C-PASO-GUARDADO-ANTES (23 dic 2026, Gerencia, T6) — todos los países. La app guarda el paso en el
 * teléfono ANTES de salir a la red y lo manda por las dos vías con la MISMA clave: el envío directo y,
 * si este se demora o se pierde, la fila. El servidor nunca lo aplica dos veces, y la hora que vale
 * para la espera pagada es la de cuando deslizó.
 */
describe(
  'C-PASO-GUARDADO-ANTES: el mismo paso por las dos vías se aplica una sola vez',
  { timeout: 30_000 },
  () => {
    const mandar = async (
      e: Awaited<ReturnType<typeof ciudad>>,
      nombre: string,
      clave: string,
      cuerpo: unknown,
    ) => {
      const r = await e.m.crudo(`/datos/conductor/operaciones/${e.id}/${nombre}`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${e.c.token}`,
          'content-type': 'application/json',
          'idempotency-key': clave,
        },
        body: JSON.stringify(cuerpo),
      });
      return { estado: r.status, datos: (await r.json().catch(() => ({}))) as object };
    };

    it('«Llegué» llegó directo y la fila lo repite con la misma clave y su prueba: 200, una sola llegada y la hora no cambia', async () => {
      const e = await ciudad();
      await e.ir(ORIGEN);
      const primero = await mandar(e, 'llegue', 'paso-guardado-llegue-1', {});
      expect(primero.estado, JSON.stringify(primero.datos)).toBe(200);
      const antes = await e.m.DB.prepare('SELECT llego_en FROM viajes WHERE operacion_id = ?')
        .bind(e.id)
        .first<{ llego_en: string }>();
      // La respuesta se perdió: la fila lo repite con la misma clave, la prueba y 2 minutos de demora.
      const repetido = await mandar(e, 'llegue', 'paso-guardado-llegue-1', e.guardado(2, ORIGEN));
      expect(repetido.estado, JSON.stringify(repetido.datos)).toBe(200);
      const despues = await e.m.DB.prepare(
        `SELECT v.estado, v.llego_en,
                (SELECT COUNT(*) FROM llegadas_viaje l WHERE l.operacion_id = v.operacion_id) AS llegadas,
                (SELECT COUNT(*) FROM pasos_sin_senal p WHERE p.operacion_id = v.operacion_id) AS guardados
           FROM viajes v WHERE v.operacion_id = ?`,
      )
        .bind(e.id)
        .first<{ estado: string; llego_en: string; llegadas: number; guardados: number }>();
      expect(despues?.estado).toBe('conductor_llego');
      expect(despues?.llego_en).toBe(antes?.llego_en);
      expect(despues?.llegadas).toBe(1);
      expect(despues?.guardados).toBe(0);
    });

    it('«Llegué» que solo salió por la fila: la espera pagada corre desde que deslizó', async () => {
      const e = await ciudad();
      await e.ir(ORIGEN);
      const r = await mandar(e, 'llegue', 'paso-guardado-llegue-2', e.guardado(6, ORIGEN));
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      const v = await e.fila();
      expect(v?.estado).toBe('conductor_llego');
      expect(v?.hace_llego).toBeGreaterThan(5 * 60);
      expect(v?.hace_llego).toBeLessThan(7 * 60);
    });

    it('iniciar, terminar y «no se presentó» repetidos con la misma clave se aplican una sola vez', async () => {
      const cuentaPasos = (e: Awaited<ReturnType<typeof ciudad>>) =>
        e.m.DB.prepare(
          `SELECT (SELECT COUNT(*) FROM eventos_operacion WHERE operacion_id = ?1 AND tipo = 'transicion') AS pasos,
                  (SELECT COUNT(*) FROM pasos_sin_senal WHERE operacion_id = ?1) AS guardados,
                  (SELECT iniciado_en || '|' || COALESCE(terminado_en, '') FROM viajes WHERE operacion_id = ?1) AS horas`,
        )
          .bind(e.id)
          .first();
      const a = await ciudad();
      await a.ir(ORIGEN);
      expect((await mandar(a, 'llegue', 'repetido-llegue-1', {})).estado).toBe(200);
      for (const [nombre, cuerpo, donde] of [
        ['iniciar', { pin: a.pin }, ORIGEN],
        ['terminar', { fueraDestino: 'preguntar' }, DESTINO],
      ] as const) {
        await a.ir(donde);
        const primero = await mandar(a, nombre, `repetido-${nombre}-1`, cuerpo);
        expect(primero.estado, JSON.stringify(primero.datos)).toBe(200);
        const antes = await cuentaPasos(a);
        const otra = await mandar(a, nombre, `repetido-${nombre}-1`, {
          ...cuerpo,
          ...a.guardado(2, donde),
        });
        expect(otra.estado, JSON.stringify(otra.datos)).toBe(200);
        expect(await cuentaPasos(a)).toEqual(antes);
      }
      const b = await ciudad();
      await b.ir(ORIGEN);
      // Llegó hace 40 minutos: la espera gratis ya pasó.
      expect((await mandar(b, 'llegue', 'repetido-llegue-2', b.guardado(40, ORIGEN))).estado).toBe(
        200,
      );
      const no = await mandar(b, 'no-se-presento', 'repetido-no-show-1', {});
      expect(no.estado, JSON.stringify(no.datos)).toBe(200);
      const antes = await cuentaPasos(b);
      const otra = await mandar(b, 'no-se-presento', 'repetido-no-show-1', b.guardado(2, ORIGEN));
      expect(otra.estado, JSON.stringify(otra.datos)).toBe(200);
      expect(await cuentaPasos(b)).toEqual(antes);
    });

    it('la parada guardada sin conexión vale con su lectura y su hora; lejos sigue sin valer y repetida no cambia nada', async () => {
      const e = await ciudad();
      const PARADA = { lat: 25.775, lng: -80.16 };
      await e.ir(ORIGEN);
      expect((await mandar(e, 'llegue', 'parada-llegue-0', e.guardado(40, ORIGEN))).estado).toBe(
        200,
      );
      expect(
        (await mandar(e, 'iniciar', 'parada-iniciar-0', { pin: e.pin, ...e.guardado(35, ORIGEN) }))
          .estado,
      ).toBe(200);
      await e.m.DB.prepare(
        "INSERT INTO paradas_viaje (operacion_id, orden, lat, lng, direccion) VALUES (?, 1, ?, ?, 'Parada de prueba')",
      )
        .bind(e.id, PARADA.lat, PARADA.lng)
        .run();
      const parada = () =>
        e.m.DB.prepare(
          `SELECT estado, llego_en, salio_en,
                  CAST((julianday('now') - julianday(llego_en)) * 86400 AS INTEGER) AS hace,
                  CAST((julianday(salio_en) - julianday(llego_en)) * 86400 AS INTEGER) AS espera
             FROM paradas_viaje WHERE operacion_id = ?`,
        )
          .bind(e.id)
          .first<{ estado: string; hace: number; espera: number }>();
      await e.ir(LEJOS);
      // Deslizó lejos de la parada: igual que con señal, no vale.
      expect(
        (await mandar(e, 'paradas/1/llegue', 'parada-lejos-01', e.guardado(20, LEJOS))).estado,
      ).toBe(409);
      // Deslizó en la parada y la señal volvió cuando ya iba lejos: vale, con su hora.
      const r = await mandar(e, 'paradas/1/llegue', 'parada-llegue-1', e.guardado(20, PARADA));
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      const p = await parada();
      expect(p?.estado).toBe('en_parada');
      expect(p?.hace).toBeGreaterThan(19 * 60);
      expect(p?.hace).toBeLessThan(21 * 60);
      await mandar(e, 'paradas/1/llegue', 'parada-llegue-1', e.guardado(3, PARADA));
      expect((await parada())?.hace).toBeGreaterThan(19 * 60);
      expect(
        (await mandar(e, 'paradas/1/seguir', 'parada-seguir-1', e.guardado(12, null))).estado,
      ).toBe(200);
      const s = await parada();
      expect(s?.estado).toBe('visitada');
      expect(s?.espera).toBeGreaterThan(7 * 60);
      expect(s?.espera).toBeLessThan(9 * 60);
    });

    /** Un viaje en curso con paradas y con la ubicación del servidor lejos de todas. */
    async function conParadas(...puntos: { lat: number; lng: number }[]) {
      const e = await ciudad();
      await e.ir(ORIGEN);
      await mandar(e, 'llegue', 'paradas-llegue-0', e.guardado(40, ORIGEN));
      const r = await mandar(e, 'iniciar', 'paradas-iniciar-0', {
        pin: e.pin,
        ...e.guardado(35, ORIGEN),
      });
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      for (const [i, q] of puntos.entries())
        await e.m.DB.prepare(
          "INSERT INTO paradas_viaje (operacion_id, orden, lat, lng, direccion) VALUES (?, ?, ?, ?, 'Parada de prueba')",
        )
          .bind(e.id, i + 1, q.lat, q.lng)
          .run();
      await e.ir(LEJOS);
      const paradas = async () =>
        (
          await e.m.DB.prepare(
            "SELECT orden, estado, llego_en FROM paradas_viaje WHERE operacion_id = ? AND estado != 'quitada' ORDER BY orden",
          )
            .bind(e.id)
            .all<{ orden: number; estado: string; llego_en: string | null }>()
        ).results;
      return { e, paradas };
    }
    const P1 = { lat: 25.775, lng: -80.16 };
    const P2 = { lat: 25.78, lng: -80.15 };

    it.each([
      ['sin lectura', null],
      ['con una ubicación falsa', { simulada: true }],
      ['con una lectura vieja', { tomadaEn: 0 }],
    ])(
      'parada guardada %s y lejos: se cierra, pero no cobra ni un segundo de espera',
      async (_n, mala) => {
        const { e, paradas } = await conParadas(P1);
        const cuerpo = e.guardado(30, P1) as { sinSenal: { lectura: object | null } };
        cuerpo.sinSenal.lectura = mala && { ...cuerpo.sinSenal.lectura, ...mala };
        expect((await mandar(e, 'paradas/1/llegue', 'sin-prueba-1', cuerpo)).estado).toBe(200);
        expect(await paradas()).toEqual([{ orden: 1, estado: 'en_parada', llego_en: null }]);
        expect((await mandar(e, 'paradas/1/seguir', 'sin-prueba-2', {})).estado).toBe(200);
        const { paradasDe } = await import('./paradasViaje');
        expect((await paradasDe(e.m.DB, e.id)).map((q) => q.esperaS)).toEqual([null]);
        const alerta = await e.m.DB.prepare(
          "SELECT detalle FROM alertas_regalo WHERE operacion_id = ? AND tipo = 'paso_sin_senal' AND detalle LIKE '%no cobra espera%'",
        )
          .bind(e.id)
          .first();
        expect(alerta).not.toBeNull();
      },
    );

    it('sin señal: saltar la primera, llegar a la segunda, seguir y terminar. Nada se pierde aunque cambien los números', async () => {
      const { e, paradas } = await conParadas(P1, P2);
      const pasos = [
        ['paradas/1/saltar', { parada: { ...P1, despues: 1 }, ...e.guardado(20, P1) }],
        ['paradas/2/llegue', { parada: { ...P2, despues: 0 }, ...e.guardado(15, P2) }],
        ['paradas/2/seguir', { parada: { ...P2, despues: 0 }, ...e.guardado(12, P2) }],
      ] as const;
      for (const [i, [nombre, cuerpo]] of pasos.entries()) {
        const r = await mandar(e, nombre, `salto-${i}-abcdef`, cuerpo);
        expect(r.estado, `${nombre} ${JSON.stringify(r.datos)}`).toBe(200);
        // Repetido (la respuesta se perdió): igual, sin saltar ni cerrar otra.
        const antes = await paradas();
        expect((await mandar(e, nombre, `salto-${i}-abcdef`, cuerpo)).estado).toBe(200);
        expect(await paradas()).toEqual(antes);
      }
      expect((await paradas()).map((q) => q.estado)).toEqual(['visitada']);
      const fin = await mandar(e, 'terminar', 'salto-fin-abcdef', e.guardado(2, DESTINO));
      expect(fin.estado, JSON.stringify(fin.datos)).toBe(200);
    });
  },
);

it('GPS y llegada protegida: 20 puntos pendientes y 3 nuevos en pantalla apagada no duplican el recorrido', async () => {
  const e = await ciudad(true);
  const { m, id, c } = e;
  await e.ir(ORIGEN);
  expect((await e.paso('llegue')).estado).toBe(200);
  expect((await e.paso('iniciar', { pin: e.pin })).estado).toBe(200);
  await m.DB.prepare(
    "UPDATE viajes SET iniciado_en=datetime('now','-6 minutes') WHERE operacion_id=?",
  )
    .bind(id)
    .run();
  // Distancias sintéticas, sin guardar el trazado del laboratorio.
  const ahora = Date.now();
  const punto = (metros: number, edadMs: number, enviadaEn: number) => ({
    lat: ORIGEN.lat + metros / 111195,
    lng: ORIGEN.lng,
    edadMs,
    enviadaEn,
    precision: 5,
    simulada: false,
  });
  const grupos = [
    [punto(50, 12, ahora - 252000)],
    [punto(102, 12, ahora - 241000)],
    Array.from({ length: 23 }, (_, i) =>
      punto(102 + (809 * (i + 1)) / 23, (22 - i) * 10000 + 12, ahora),
    ),
  ];
  const metas = [50, 102, 911];
  for (const [i, puntos] of grupos.entries()) {
    const lapso = ['-21 seconds', '-11 seconds', '-241 seconds'][i]!;
    await m.DB.prepare(
      'UPDATE repartidores SET ubicacion_en=datetime(ubicacion_en,?) WHERE usuario_id=?',
    )
      .bind(lapso, c.id)
      .run();
    await m.DB.prepare(
      'UPDATE ubicaciones_recientes SET creado_en=datetime(creado_en,?) WHERE usuario_id=?',
    )
      .bind(lapso, c.id)
      .run();
    for (let intento = 0; intento < 2; intento++) {
      if (puntos.length === 1) {
        const r = await m.llamar(
          'POST',
          '/datos/repartidor/ubicacion',
          { ...puntos[0], viajeId: id },
          c.token,
        );
        expect(r.estado).toBe(200);
      } else await mandarLote(e, puntos);
      expect(await metrosDelViaje(e)).toBe(metas[i]);
    }
  }
  expect((await e.fila())?.estado).toBe('en_curso');
});
