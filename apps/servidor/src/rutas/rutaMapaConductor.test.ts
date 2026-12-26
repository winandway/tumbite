import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { PIEZAS_DE_OPERACION } from '../aprobadosNoElegibles';
import {
  FALLOS_TRAZO_PARA_AVISAR,
  PARTE_FALLOS_TRAZO_PARA_AVISAR,
  MASCARA_RUTA_MAPA,
  TOPE_RUTAS_MAPA_DIA,
  claveContadorFallosTrazo,
  claveContadorRutasMapa,
  etapaDelViaje,
} from '../rutaMapaConductor';

/**
 * C-RUTA-AL-PASAJERO (17 dic 2026) — todos los países · servidor. Al aceptar, Driver pide la línea por
 * las calles de su etapa (recogida, parada, destino) para dibujarla de una vez en el mapa de Google.
 * Lo que no se puede romper: solo del viaje que es suyo; sin tráfico (plan básico de Google); tope
 * propio por día separado del de las cotizaciones; sin línea nunca es un error; nada se guarda.
 */
const LLAVE = 'k'.repeat(30);
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Parada de taxis' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Casa' };
const TARIFA = { base: 300, porKm: 120, porMinuto: 25, minimo: 800, cargoCancelacion: 500 };
const LINEA = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';

afterEach(() => vi.unstubAllGlobals());

type Llamada = { url: string; cuerpo: Record<string, unknown>; cabeceras: Record<string, string> };
function googleDeMentira(
  responder: () => Response = () =>
    new Response(
      JSON.stringify({
        routes: [{ distanceMeters: 2300, duration: '420s', polyline: { encodedPolyline: LINEA } }],
      }),
      { status: 200 },
    ),
) {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('routes.googleapis.com')) {
      llamadas.push({
        url: u,
        cuerpo: JSON.parse(String(init?.body)) as Record<string, unknown>,
        cabeceras: init?.headers as Record<string, string>,
      });
      return responder();
    }
    return new Response('{}', { status: 200 });
  });
  return llamadas;
}

async function escenario(extra: Record<string, unknown> = { GOOGLE_ROUTES_KEY: LLAVE }) {
  const m = mundo(extra, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Marta Pérez');
  await m.llamar('PUT', '/datos/admin/servicios/moto', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    '/datos/admin/servicios/moto/zonas/US-FL-MIAMI',
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    { servicio: 'moto', zona: 'US-FL-MIAMI', tarifa: TARIFA, motivo: 'Tarifa de prueba' },
    admin.token,
  );
  const luis = await conductorDeMoto(m, { lat: ORIGEN.lat, lng: ORIGEN.lng });
  const cot = (
    await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
      cliente.token,
    )
  ).datos.cotizacion as { id: string };
  const v = await m.llamar(
    'POST',
    '/datos/viajes',
    { cotizacionId: cot.id, metodoPago: 'efectivo' },
    cliente.token,
  );
  expect(v.estado).toBe(201);
  const id = v.datos.viaje.id as string;
  expect(await luis.paso(id, 'aceptar')).toBe(200);
  return { m, luis, id, cliente };
}
type E = Awaited<ReturnType<typeof escenario>>;

const ruta = (e: E, id = e.id, lat = 25.755, lng = -80.19, token = e.luis.token) =>
  e.m.llamar(
    'GET',
    `/datos/conductor/operaciones/${id}/ruta-mapa?lat=${lat}&lng=${lng}`,
    undefined,
    token,
  );

describe('C-RUTA-AL-PASAJERO · al aceptar, la ruta hasta el pasajero', () => {
  it('recién aceptado: la línea de la recogida, pedida a Google sin tráfico y con la máscara mínima', async () => {
    const e = await escenario();
    const g = googleDeMentira();
    const r = await ruta(e);
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({
      etapa: 'recogida',
      puntos: LINEA,
      distanciaM: 2300,
      duracionS: 420,
    });
    expect(g).toHaveLength(1);
    const c = g[0]!;
    // Del conductor a la recogida, nunca al destino.
    expect(c.cuerpo.origin).toEqual({
      location: { latLng: { latitude: 25.755, longitude: -80.19 } },
    });
    expect(c.cuerpo.destination).toEqual({
      location: { latLng: { latitude: ORIGEN.lat, longitude: ORIGEN.lng } },
    });
    // Sin tráfico: plan básico de Google; con tráfico se cobraría como «Pro».
    expect(c.cuerpo.routingPreference).toBe('TRAFFIC_UNAWARE');
    expect(JSON.stringify(c.cuerpo)).not.toContain('departureTime');
    expect(c.cabeceras['X-Goog-FieldMask']).toBe(MASCARA_RUTA_MAPA);
    expect(MASCARA_RUTA_MAPA).toBe(
      'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
    );
    expect(r.res.headers.get('cache-control')).toContain('no-store');
  });

  it('con el pasajero a bordo, la etapa es el destino', async () => {
    const e = await escenario();
    expect(await e.luis.paso(e.id, 'llegue')).toBe(200);
    const pin = (
      await e.m.DB.prepare('SELECT pin_recogida FROM viajes WHERE operacion_id = ?')
        .bind(e.id)
        .first<{ pin_recogida: string }>()
    )?.pin_recogida;
    expect(await e.luis.paso(e.id, 'iniciar', { pin })).toBe(200);
    const g = googleDeMentira();
    const r = await ruta(e);
    expect(r.datos.etapa).toBe('destino');
    expect(g[0]!.cuerpo.destination).toEqual({
      location: { latLng: { latitude: DESTINO.lat, longitude: DESTINO.lng } },
    });
  });

  it('solo del viaje que es suyo: otro conductor, un viaje inventado o sin ubicación no piden nada a Google', async () => {
    const e = await escenario();
    const g = googleDeMentira();
    const otro = await conductorDeMoto(e.m, { lat: 25.756, lng: -80.19 });
    expect((await ruta(e, e.id, 25.755, -80.19, otro.token)).estado).toBe(404);
    expect((await ruta(e, 'no-existe')).estado).toBe(404);
    const sinUbicacion = await e.m.llamar(
      'GET',
      `/datos/conductor/operaciones/${e.id}/ruta-mapa`,
      undefined,
      e.luis.token,
    );
    expect(sinUbicacion.estado).toBe(422);
    expect((await ruta(e, e.id, 999, 0)).estado).toBe(422);
    expect(g).toHaveLength(0);
  });

  it('un cliente no puede pedirla', async () => {
    const e = await escenario();
    const g = googleDeMentira();
    const intruso = e.cliente;
    expect((await ruta(e, e.id, 25.755, -80.19, intruso.token)).estado).toBe(403);
    expect(g).toHaveLength(0);
  });

  it('sin llave, con Google caído o sin ruta: 200 con puntos nulos (la app deja la línea recta)', async () => {
    const sinLlave = await escenario({});
    const g0 = googleDeMentira();
    const a = await ruta(sinLlave);
    expect(a.estado).toBe(200);
    expect(a.datos.puntos).toBeNull();
    expect(g0).toHaveLength(0);

    const e = await escenario();
    googleDeMentira(() => new Response('{}', { status: 403 }));
    const b = await ruta(e);
    expect(b.estado).toBe(200);
    expect(b.datos.puntos).toBeNull();
    googleDeMentira(() => new Response(JSON.stringify({ routes: [] }), { status: 200 }));
    expect((await ruta(e)).datos.puntos).toBeNull();
    vi.stubGlobal('fetch', async () => {
      throw new Error('sin red');
    });
    expect((await ruta(e)).datos.puntos).toBeNull();
  });

  it('C-TRAZO-AVISA: cada fallo real se anota; con varios, la salud pasa a rojo y avisa (sin tumbar el sitio)', async () => {
    const e = await escenario();
    const admin = await e.m.cuenta('admin', 'Soporte Divoox');
    const salud = async () =>
      (await e.m.llamar('GET', '/datos/salud', undefined, admin.token)).datos as {
        ok: boolean;
        piezas: Record<string, string>;
        trazo: { consultasHoy: number; fallosHoy: number; tope: number };
      };
    const fallos = async () =>
      Number(
        (
          await e.m.DB.prepare('SELECT n FROM contadores WHERE clave = ?')
            .bind(claveContadorFallosTrazo())
            .first<{ n: number }>()
        )?.n ?? 0,
      );
    // Una línea que sí llegó no anota nada.
    googleDeMentira();
    expect((await ruta(e)).datos.puntos).not.toBeNull();
    expect(await fallos()).toBe(0);
    expect((await salud()).piezas.trazo).toBe('ok');
    // Google caído: la app del conductor dibuja la recta de respaldo. Queda anotado, una fila por día.
    googleDeMentira(() => new Response('{}', { status: 500 }));
    for (let i = 1; i < FALLOS_TRAZO_PARA_AVISAR; i++) await ruta(e);
    expect(await fallos()).toBe(FALLOS_TRAZO_PARA_AVISAR - 1);
    expect((await salud()).piezas.trazo).toBe('ok');
    await ruta(e);
    const s = await salud();
    expect(s.piezas.trazo).toBe('error');
    expect(s.trazo.fallosHoy).toBe(FALLOS_TRAZO_PARA_AVISAR);
    // Si Google se recupera y los fallos pasan a ser pocos frente a lo pedido, vuelve a verde sola.
    await e.m.DB.prepare('UPDATE contadores SET n = ? WHERE clave = ?')
      .bind(FALLOS_TRAZO_PARA_AVISAR * PARTE_FALLOS_TRAZO_PARA_AVISAR + 1, claveContadorRutasMapa())
      .run();
    expect((await salud()).piezas.trazo).toBe('ok');
    // Es un aviso de operación: no tumba el sitio.
    expect(PIEZAS_DE_OPERACION.has('trazo')).toBe(true);
  });

  it('C-TRAZO-AVISA: muy lejos, el tope del día y la falta de llave no cuentan como fallo', async () => {
    const sinLlave = await escenario({});
    await ruta(sinLlave);
    expect(
      await sinLlave.m.DB.prepare('SELECT COUNT(*) AS n FROM contadores WHERE clave = ?')
        .bind(claveContadorFallosTrazo())
        .first<{ n: number }>(),
    ).toEqual({ n: 0 });
    const e = await escenario();
    googleDeMentira();
    await e.m.DB.prepare('INSERT INTO contadores (clave, n) VALUES (?, ?)')
      .bind(claveContadorRutasMapa(), TOPE_RUTAS_MAPA_DIA)
      .run();
    await ruta(e);
    expect(
      await e.m.DB.prepare('SELECT COUNT(*) AS n FROM contadores WHERE clave = ?')
        .bind(claveContadorFallosTrazo())
        .first<{ n: number }>(),
    ).toEqual({ n: 0 });
    const admin = await e.m.cuenta('admin', 'Soporte Divoox');
    expect(
      (await e.m.llamar('GET', '/datos/salud', undefined, admin.token)).datos.piezas.trazo,
    ).toBe('tope');
  });

  it('tope propio por día: al llegar, ya no se pide a Google; y no gasta el tope de las cotizaciones', async () => {
    const e = await escenario();
    const g = googleDeMentira();
    await e.m.DB.prepare('INSERT INTO contadores (clave, n) VALUES (?, ?)')
      .bind(claveContadorRutasMapa(), TOPE_RUTAS_MAPA_DIA)
      .run();
    const r = await ruta(e);
    expect(r.estado).toBe(200);
    expect(r.datos.puntos).toBeNull();
    expect(g).toHaveLength(0);
    // El contador de las cotizaciones es otro.
    expect(claveContadorRutasMapa()).not.toMatch(/^rutas-calles:/);
  });

  it('cada consulta sube UN contador del día (una fila, nunca una por consulta)', async () => {
    const e = await escenario();
    googleDeMentira();
    await ruta(e);
    await ruta(e);
    const filas = await e.m.DB.prepare('SELECT clave, n FROM contadores WHERE clave LIKE ?')
      .bind('rutas-mapa:%')
      .all<{ clave: string; n: number }>();
    expect(filas.results).toEqual([{ clave: claveContadorRutasMapa(), n: 2 }]);
  });

  it('un conductor no puede pasar de 12 consultas cada 10 minutos', async () => {
    const e = await escenario();
    googleDeMentira();
    for (let i = 0; i < 12; i++) expect((await ruta(e)).estado).toBe(200);
    expect((await ruta(e)).estado).toBe(429);
  });

  it('muy lejos (otra ciudad) no se pide', async () => {
    const e = await escenario();
    const g = googleDeMentira();
    const r = await ruta(e, e.id, 8.62, -71.65);
    expect(r.datos.puntos).toBeNull();
    expect(g).toHaveLength(0);
  });
});

describe('C-RUTA-AL-PASAJERO · qué etapa toca', () => {
  const viaje = (estado: string) => ({
    estado,
    origen: { lat: 1, lng: 1 },
    destino: { lat: 3, lng: 3 },
  });
  it('antes de subir: la recogida; ya a bordo: la parada que toca o, sin paradas, el destino', () => {
    expect(etapaDelViaje(viaje('asignado'), [])).toEqual({
      etapa: 'recogida',
      hacia: { lat: 1, lng: 1 },
    });
    expect(etapaDelViaje(viaje('conductor_llego'), []).etapa).toBe('recogida');
    expect(etapaDelViaje(viaje('en_curso'), []).etapa).toBe('destino');
    const paradas = [
      { lat: 2, lng: 2, estado: 'visitada' },
      { lat: 2.5, lng: 2.5, estado: 'pendiente' },
    ];
    expect(etapaDelViaje(viaje('en_curso'), paradas)).toEqual({
      etapa: 'parada',
      hacia: { lat: 2.5, lng: 2.5 },
    });
    expect(etapaDelViaje(viaje('en_curso'), [{ lat: 2, lng: 2, estado: 'visitada' }]).etapa).toBe(
      'destino',
    );
  });
});
