import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARGA, MANANA, escena } from '../pruebas/camiones';
import { URL_RUTAS, claveContadorRutas } from '../rutaPorCalles';
import {
  TOPE_RUTAS_CAMIONES_CLIENTE_DIA,
  TOPE_RUTAS_CAMIONES_DIA,
  claveRutasCamiones,
} from './referencia';

/**
 * C-CAMIONES-REFERENCIA (26 dic 2026, orden de Richard por Gerencia) — Venezuela. El rango por kilómetro:
 * una guía que ven los dos, apagada de fábrica, con la comisión de la ciudad encima y sin inventar nada.
 */
const PUNTOS = { recogerLat: 10.5, recogerLng: -66.91, entregarLat: 10.24, entregarLng: -67.59 };
const KM_100 = { distanceMeters: 100_000, duration: '5400s' };

afterEach(() => vi.unstubAllGlobals());

async function conRuta(
  o: { encendido?: boolean; comision?: number | null; ruta?: object | null } = {},
) {
  const s = await escena({ rutas: true });
  let consultas = 0;
  const google = { ruta: o.ruta === undefined ? KM_100 : o.ruta };
  vi.stubGlobal('fetch', async (url: string | URL | Request) => {
    if (String(url) !== URL_RUTAS) return new Response('{}', { status: 200 });
    consultas++;
    return Response.json({ routes: google.ruta ? [google.ruta] : [] });
  });
  await s.encender();
  if (o.comision === null)
    await s.m.DB.prepare('UPDATE politicas_financieras SET activa = 0').run();
  else await s.comision(o.comision ?? 1500);
  if (o.encendido !== false)
    expect(
      (await s.equipo('PUT', '/datos/admin/camiones/config', { precioReferencia: true })).estado,
    ).toBe(200);
  const ver = async (carga: string) => (await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos;
  type Conductor = Awaited<ReturnType<typeof s.camionero>>;
  const leToca = async (c: Conductor) =>
    (await c.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas[0];
  const contador = async (clave: string) =>
    (
      await s.m.DB.prepare('SELECT n FROM contadores WHERE clave = ?')
        .bind(clave)
        .first<{ n: number }>()
    )?.n ?? 0;
  return { s, google, ver, leToca, contador, consultas: () => consultas };
}
// 100 km: el conductor recibe de 2 a 3 dólares por kilómetro; con el 15 %, el cliente paga 235 a 353.
const RANGO = { km: 100, desde: 23_500, hasta: 35_300, moneda: 'USD' };
const PARA_EL = { ...RANGO, recibes: { desde: 20_000, hasta: 30_000 } };

describe('C-CAMIONES-REFERENCIA', () => {
  it('apagado de fábrica: ni se dice nada ni se le pregunta a Google', async () => {
    const x = await conRuta({ encendido: false });
    expect((await x.ver(await x.s.publicar(PUNTOS))).referencia).toBeNull();
    expect(x.consultas()).toBe(0);
  });

  it('encendido, los dos ven lo que paga el cliente, y solo el conductor lo que le queda', async () => {
    const x = await conRuta();
    const ana = await x.s.camionero('Ana Camionera');
    const carga = await x.s.publicar(PUNTOS);
    expect((await x.ver(carga)).referencia).toEqual(RANGO);
    expect((await x.leToca(ana)).referencia).toEqual(PARA_EL);
    // Mirar no vuelve a preguntar.
    expect(x.consultas()).toBe(1);
  });

  it('usa la comisión de la ciudad: con el 10 %, para que reciba 200 se pagan 222', async () => {
    const x = await conRuta({ comision: 1000 });
    expect((await x.ver(await x.s.publicar(PUNTOS))).referencia).toMatchObject({
      desde: 22_200,
      hasta: 33_300,
    });
  });

  it('sin comisión puesta no se inventa un cero: no sale el rango', async () => {
    const x = await conRuta({ comision: null });
    expect((await x.ver(await x.s.publicar(PUNTOS))).referencia).toBeNull();
  });

  it.each([2_000, 20_000])(
    'si la comisión lleva un tope (%i), no sale el rango',
    async (maximo) => {
      const x = await conRuta({ comision: null });
      const r = await x.s.equipo('POST', '/datos/admin/finanzas/politicas', {
        nombre: 'Comisión con tope de prueba',
        servicio: 'car',
        tipoCuenta: 'conductor',
        pais: 'VE',
        ciudad: CCS.id,
        modalidad: 'prepago',
        moneda: 'USD',
        regla: { tipo: 'porcentaje', pb: 1500, maximo },
        prioridad: 60,
        motivo: 'Orden de prueba',
        revisionLegalAprobada: true,
        revisionLegalNota: 'Revisión legal de prueba',
      });
      expect(r.estado, JSON.stringify(r.datos)).toBe(201);
      expect((await x.ver(await x.s.publicar(PUNTOS))).referencia).toBeNull();
    },
  );

  it('nunca frena un precio: el conductor puede pedir mucho menos o mucho más', async () => {
    const x = await conRuta();
    const ana = await x.s.camionero('Ana Camionera');
    const carga = await x.s.publicar(PUNTOS);
    for (const precio of [500, 900_000])
      expect(
        (await ana.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, { precio }))
          .estado,
      ).toBe(200);
  });

  it('sin puntos, sin ruta o con una ruta absurda se publica igual y no se dice nada', async () => {
    const x = await conRuta({ ruta: null });
    expect((await x.ver(await x.s.publicar())).referencia).toBeNull();
    expect(x.consultas()).toBe(0);
    expect((await x.ver(await x.s.publicar(PUNTOS))).referencia).toBeNull();
    x.google.ruta = { distanceMeters: 9_000_000, duration: '5400s' };
    expect((await x.ver(await x.s.publicar(PUNTOS))).referencia).toBeNull();
  });

  it('para un solo camión, el mismo rango; con una pickup o una van no se dice nada a ninguno', async () => {
    const x = await conRuta();
    const ana = await x.s.camionero('Ana Camionera', 2_000, 'camion_mudanza');
    const beto = await x.s.camionero('Beto Pickup', 2_000, 'pickup');
    const paraAna = await x.s.publicar({ ...PUNTOS, camionId: ana.camion });
    expect((await x.ver(paraAna)).referencia).toEqual(RANGO);
    expect((await x.leToca(ana)).referencia).toEqual(PARA_EL);
    const cora = await x.s.camionero('Cora Van', 2_000, 'van');
    for (const c of [beto, cora]) {
      const suya = await x.s.publicar({ ...PUNTOS, camionId: c.camion });
      expect((await x.ver(suya)).referencia).toBeNull();
      await x.s.yo('POST', `/datos/camiones/cargas/${suya}/cerrar`, {});
    }
    // Y en una carga para todos, ellos tampoco lo ven.
    await x.s.publicar(PUNTOS);
    for (const c of [beto, cora]) {
      const { cargas } = (await c.yo('GET', '/datos/conductor/camiones/cargas')).datos;
      expect(cargas.length).toBeGreaterThan(0);
      for (const g of cargas) expect(g.referencia).toBeNull();
    }
  });

  it('cambiar un lugar mide otra vez; cambiar lo que lleva, no; publicarla otra vez, tampoco', async () => {
    const x = await conRuta();
    const carga = await x.s.publicar(PUNTOS);
    const cambiar = (extra: object) =>
      x.s.yo('PUT', `/datos/camiones/cargas/${carga}`, { ...CARGA, ...PUNTOS, ...extra });
    expect((await cambiar({ queLleva: 'Otra cosa distinta' })).estado).toBe(200);
    expect(x.consultas()).toBe(1);
    x.google.ruta = { distanceMeters: 200_000, duration: '10800s' };
    expect((await cambiar({ entregarLng: -68.0 })).estado).toBe(200);
    expect(x.consultas()).toBe(2);
    expect((await x.ver(carga)).referencia.km).toBe(200);
    // Cambia a un lugar sin ruta: la vieja no se queda puesta.
    x.google.ruta = null;
    expect((await cambiar({ entregarLng: -68.1 })).estado).toBe(200);
    expect((await x.ver(carga)).referencia).toBeNull();
    x.google.ruta = KM_100;
    const otra = await x.s.publicar(PUNTOS);
    const antes = x.consultas();
    await x.s.yo('POST', `/datos/camiones/cargas/${otra}/cerrar`, {});
    const r = await x.s.yo('POST', `/datos/camiones/cargas/${otra}/repetir`, { dia: MANANA });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect((await x.ver(r.datos.id)).referencia).toEqual(RANGO);
    expect(x.consultas()).toBe(antes);
  });

  it('gasta del cupo que comparte con los viajes, con topes suyos más chicos', async () => {
    const x = await conRuta();
    await x.s.publicar(PUNTOS);
    for (const clave of [
      claveContadorRutas(),
      claveRutasCamiones(),
      claveRutasCamiones(x.s.cliente.id),
    ])
      expect(await x.contador(clave), clave).toBe(1);
    const llenar = (clave: string, n: number) =>
      x.s.m.DB.prepare('INSERT OR REPLACE INTO contadores (clave, n) VALUES (?, ?)')
        .bind(clave, n)
        .run();
    // Con su tope lleno, ni pregunta ni le quita cupo a los viajes; la carga sale igual.
    await llenar(claveRutasCamiones(x.s.cliente.id), TOPE_RUTAS_CAMIONES_CLIENTE_DIA);
    await x.s.publicar(PUNTOS);
    await llenar(claveRutasCamiones(x.s.cliente.id), 0);
    await llenar(claveRutasCamiones(), TOPE_RUTAS_CAMIONES_DIA);
    await x.s.publicar(PUNTOS);
    expect(x.consultas()).toBe(1);
    expect(await x.contador(claveContadorRutas())).toBe(1);
  });
});
