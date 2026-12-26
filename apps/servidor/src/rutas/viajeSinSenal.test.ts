import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MARCA_CARGO_SIN_PRUEBA, huellaCodigo } from '@tumbite/compartido';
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

async function ciudad() {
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
  expect(await c.paso(id, 'aceptar')).toBe(200);
  // El viaje se aceptó hace una hora (la hora real de un paso nunca queda antes del paso anterior).
  await m.DB.prepare(
    "UPDATE viajes SET asignado_en = datetime('now', '-60 minutes') WHERE operacion_id = ?",
  )
    .bind(id)
    .run();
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
  return { m, c, id, cot, pin, paso, ir, fila, guardado };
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
    });
  },
);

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
