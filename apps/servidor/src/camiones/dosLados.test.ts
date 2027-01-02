import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { describe, expect, it } from 'vitest';
import {
  CARGA,
  type Camionero,
  type Escena,
  MANANA,
  contratar,
  escena,
  paso,
} from '../pruebas/camiones';
import { jpegConGps } from '../pruebas/fotoConGps';
import { olvidarQuienLoTome } from '../servicioSinOferta';

/**
 * C-CAMIONES-DOS-LADOS (27 dic 2026, orden de Gerencia) — Venezuela, visible desde cualquier país.
 * Lo de prueba y lo real no se mezclan, en ninguna puerta y en las dos direcciones. Caracas hace de
 * ciudad de verdad; «Zona de ensayo (test)» está pegada a ella, para que la cercanía no ayude a la regla.
 */
const ENSAYO = 'VE-ZZ-ENSAYO';
const FUERA = [
  ['US-MI-NOVI-P', 'Novi (pruebas)', 'US'],
  ['US-MI-DETROIT-P', 'Detroit', 'US'],
  ['CO-BOG-P', 'Bogotá', 'CO'],
] as const;
type Cuenta = Awaited<ReturnType<Escena['m']['cuenta']>>;
type Yo = (metodo: string, ruta: string, cuerpo?: unknown) => ReturnType<Escena['m']['llamar']>;

const zonaDeCuenta = (s: Escena, id: string, zona: string | null) =>
  s.m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(zona, id).run();
/** El GPS: está conectado en esa zona ahora. Su ciudad base no se mueve (C-CAMION-CIUDAD-BASE). */
const zonaDeFicha = (s: Escena, id: string, zona: string) =>
  s.m.DB.prepare(
    "UPDATE repartidores SET zona_id = ?, conectado = 1, ubicacion_en = datetime('now') WHERE usuario_id = ?",
  )
    .bind(zona, id)
    .run();
const baseDe = (s: Escena, id: string, zona: string) =>
  s.m.DB.prepare('UPDATE repartidores SET zona_base_id = ? WHERE usuario_id = ?')
    .bind(zona, id)
    .run();
const como =
  (s: Escena, c: Cuenta): Yo =>
  (metodo, ruta, cuerpo) =>
    s.m.llamar(metodo, ruta, cuerpo, c.token);

async function losDosLados() {
  const s = await escena();
  await s.encender();
  await s.comision();
  for (const [id, nombre, pais] of [[ENSAYO, 'Zona de ensayo (test)', 'VE'], ...FUERA])
    await s.m.DB.prepare(
      `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES (?, ?, ?, 'USD', 'America/Caracas', ?, ?, 1, 1)`,
    )
      .bind(id, nombre, pais, pais === 'VE' ? CCS.lat + 0.3 : 42, CCS.lng)
      .run();
  const r = await s.equipo('PUT', `/datos/admin/camiones/zonas/${ENSAYO}`, { activo: true });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  olvidarQuienLoTome(s.m.DB);

  const real = await s.camionero('Ana Real');
  await zonaDeCuenta(s, real.id, CCS.id);
  const prueba = await s.camionero('Beto Ensayo');
  await zonaDeCuenta(s, prueba.id, ENSAYO);
  await zonaDeFicha(s, prueba.id, ENSAYO);
  await baseDe(s, prueba.id, ENSAYO);
  const cliente = await s.m.cuenta('cliente', 'Cora Ensayo');
  await zonaDeCuenta(s, cliente.id, ENSAYO);
  return {
    s,
    real: { camion: real, zona: CCS.id as string, yo: s.yo as Yo, cliente: s.cliente as Cuenta },
    prueba: { camion: prueba, zona: ENSAYO, yo: como(s, cliente), cliente },
  };
}
type Lado = Awaited<ReturnType<typeof losDosLados>>['real'];

const publicar = (yo: Yo, zonaId: string, extra: object = {}) =>
  yo('POST', '/datos/camiones/cargas', { ...CARGA, zonaId, ...extra });
async function cargaDe(l: Lado) {
  const r = await publicar(l.yo, l.zona);
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  return r.datos.id as string;
}
const responder = (c: Camionero, carga: string) =>
  c.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, { precio: 4_000 });
const proponer = (c: Camionero, carga: string) =>
  c.yo('POST', `/datos/conductor/camiones/cargas/${carga}/acuerdo`, {
    queLleva: CARGA.queLleva,
    recoger: CARGA.recoger,
    entregar: CARGA.entregar,
    dia: MANANA,
    precio: 4_000,
  });
const avisados = async (s: Escena, carga: string) =>
  (
    await s.m.DB.prepare(
      'SELECT DISTINCT conductor_id AS id FROM camiones_avisos WHERE carga_id = ?',
    )
      .bind(carga)
      .all<{ id: string }>()
  ).results.map((x) => x.id);
const ciudadesQueVe = async (yo: Yo) =>
  (
    (await yo('GET', '/datos/camiones/ciudades')).datos.ciudades as {
      id: string;
      camiones: number;
    }[]
  )
    .map((x) => [x.id, x.camiones])
    .sort();
async function subirFoto(s: Escena, camion: string) {
  const f = await s.m.crudo(`/datos/admin/vehiculos/${camion}/galeria?subida=foto-de-los-lados`, {
    method: 'POST',
    headers: { authorization: `Bearer ${s.admin.token}`, 'content-type': 'image/jpeg' },
    body: jpegConGps() as BodyInit,
  });
  expect(f.status).toBe(201);
  return ((await f.json()) as { id: string }).id;
}

describe('C-CAMIONES-DOS-LADOS: cada puerta, en las dos direcciones', () => {
  it('ciudades, número de camiones, directorio y aviso: cada uno ve solo los de su lado', async () => {
    const { s, real, prueba } = await losDosLados();
    for (const [mio, otro] of [
      [real, prueba],
      [prueba, real],
    ] as const) {
      expect(await ciudadesQueVe(mio.yo)).toEqual([[mio.zona, 1]]);
      const suyo = await mio.yo('GET', `/datos/camiones?zona=${mio.zona}`);
      expect((suyo.datos.camiones as { id: string }[]).map((x) => x.id)).toEqual([
        mio.camion.camion,
      ]);
      const ajeno = await mio.yo('GET', `/datos/camiones?zona=${otro.zona}`);
      expect(ajeno.datos).toMatchObject({ abierto: false, camiones: [] });
      expect((await mio.yo('GET', `/datos/camiones/${mio.camion.camion}`)).estado).toBe(200);
      expect((await mio.yo('GET', `/datos/camiones/${otro.camion.camion}`)).estado).toBe(404);
    }
    expect(s).toBeTruthy();
  });

  it('la foto por su enlace: solo su lado, y la de prueba nunca queda en una caché de todos', async () => {
    const { s, real, prueba } = await losDosLados();
    const ver = (camion: string, foto: string, quien?: Cuenta) =>
      s.m.crudo(`/datos/camiones/${camion}/fotos/${foto}`, {
        headers: quien ? { authorization: `Bearer ${quien.token}` } : {},
      });
    const suya = real.camion.camion;
    const deEnsayo = prueba.camion.camion;
    const [fReal, fEnsayo] = [await subirFoto(s, suya), await subirFoto(s, deEnsayo)];
    expect((await ver(suya, fReal)).headers.get('cache-control')).toContain('public');
    expect((await ver(suya, fReal, real.cliente)).status).toBe(200);
    expect((await ver(suya, fReal, prueba.cliente)).status).toBe(404);
    expect((await ver(deEnsayo, fEnsayo)).status).toBe(404);
    expect((await ver(deEnsayo, fEnsayo, real.cliente)).status).toBe(404);
    const bien = await ver(deEnsayo, fEnsayo, prueba.cliente);
    expect([bien.status, bien.headers.get('cache-control')]).toEqual([200, 'private, no-store']);
  });

  it('publicar, pedir un camión y cambiar la ciudad: nunca al otro lado; el aviso suena solo en el suyo', async () => {
    const { s, real, prueba } = await losDosLados();
    for (const [mio, otro] of [
      [real, prueba],
      [prueba, real],
    ] as const) {
      expect((await publicar(mio.yo, otro.zona)).estado).toBe(409);
      expect(
        (await publicar(mio.yo, mio.zona, { camionId: otro.camion.camion })).estado,
      ).toBeGreaterThanOrEqual(400);
      const carga = await cargaDe(mio);
      expect(await avisados(s, carga)).toEqual([mio.camion.id]);
      const cambio = await mio.yo('PUT', `/datos/camiones/cargas/${carga}`, {
        ...CARGA,
        zonaId: otro.zona,
      });
      expect(cambio.estado).toBe(409);
      // Pedir ese camión por su id: le llega a él y a nadie más.
      const directa = await publicar(mio.yo, mio.zona, { camionId: mio.camion.camion });
      expect(directa.estado, JSON.stringify(directa.datos)).toBe(201);
      expect(await avisados(s, directa.datos.id)).toEqual([mio.camion.id]);
    }
  });

  it('el conductor: lista, ganancia, precio, chat y acuerdo de una carga del otro lado, nada', async () => {
    const { real, prueba } = await losDosLados();
    for (const [mio, otro] of [
      [real, prueba],
      [prueba, real],
    ] as const) {
      const [suya, ajena] = [await cargaDe(mio), await cargaDe(otro)];
      const c = mio.camion;
      const lista = (await c.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas;
      const ids = (lista as { id: string }[]).map((x) => x.id);
      expect(ids).toContain(suya);
      expect(ids).not.toContain(ajena);
      const reparto = async (id: string) =>
        (await c.yo('GET', `/datos/conductor/camiones/cargas/${id}/reparto?precio=4000`)).estado;
      expect([await reparto(suya), await reparto(ajena)]).toEqual([200, 404]);
      expect((await responder(c, ajena)).estado).toBe(409);
      expect((await proponer(c, ajena)).estado).toBe(409);
      expect((await c.yo('GET', `/datos/conductor/camiones/cargas/${ajena}/chat`)).estado).toBe(
        403,
      );
      expect((await responder(c, suya)).estado).toBe(200);
      expect((await proponer(c, suya)).estado).toBe(201);
    }
  });

  it('un chat empezado se corta para los dos si uno cambia de lado, y vuelve si regresa', async () => {
    const { s, real } = await losDosLados();
    const carga = await cargaDe(real);
    const c = real.camion;
    expect((await responder(c, carga)).estado).toBe(200);
    const delConductor = async () =>
      (
        await c.yo('POST', `/datos/conductor/camiones/cargas/${carga}/chat`, {
          texto: 'Buenos días',
        })
      ).estado;
    const delCliente = async () =>
      (await real.yo('POST', `/datos/camiones/cargas/${carga}/chat/${c.id}`, { texto: 'Buen día' }))
        .estado;
    expect([await delConductor(), await delCliente()]).toEqual([201, 201]);
    await zonaDeCuenta(s, real.cliente.id, ENSAYO);
    expect([await delConductor(), await delCliente()]).toEqual([403, 404]);
    await zonaDeCuenta(s, real.cliente.id, null);
    expect([await delConductor(), await delCliente()]).toEqual([201, 201]);
  });

  it('un precio y un acuerdo de antes de cambiar de lado: no se ven, no se aceptan y no apartan nada', async () => {
    const { s, real } = await losDosLados();
    const carga = await cargaDe(real);
    const c = real.camion;
    expect((await responder(c, carga)).estado).toBe(200);
    const p = await proponer(c, carga);
    expect(p.estado, JSON.stringify(p.datos)).toBe(201);
    const aceptar = () =>
      real.yo('POST', `/datos/camiones/acuerdos/${p.datos.acuerdo.id as string}/aceptar`);
    const precios = async () => {
      const d = (await real.yo('GET', `/datos/camiones/cargas/${carga}`)).datos;
      const mias = (await real.yo('GET', '/datos/camiones/cargas/mias')).datos.cargas;
      return [d.respuestas.length, (mias as { respuestas: number }[])[0]?.respuestas];
    };
    expect(await precios()).toEqual([1, 1]);
    const saldo = await s.saldo(c.id);
    await zonaDeCuenta(s, c.id, ENSAYO);
    expect(await precios()).toEqual([0, 0]);
    expect((await aceptar()).estado).toBe(409);
    expect(await s.saldo(c.id)).toBe(saldo);
    // Con los dos del mismo lado, el mismo acuerdo se acepta.
    await zonaDeCuenta(s, c.id, CCS.id);
    expect((await aceptar()).estado).toBe(200);
    expect(await precios()).toEqual([1, 1]);
    // Y ya contratado, su precio se sigue viendo aunque cambie de lado.
    await zonaDeCuenta(s, c.id, ENSAYO);
    expect(await precios()).toEqual([1, 1]);
  });

  it('un flete ya contratado se termina aunque una cuenta cambie de lado: chat, pasos y pago', async () => {
    const { s, real } = await losDosLados();
    const c = real.camion;
    const { carga, acuerdo } = await contratar(s, c);
    await zonaDeCuenta(s, real.cliente.id, ENSAYO);
    expect(
      (await real.yo('POST', `/datos/camiones/cargas/${carga}/chat/${c.id}`, { texto: 'Hola' }))
        .estado,
    ).toBe(201);
    for (const p of ['recogida', 'en-viaje', 'entregado', 'pago-recibido'])
      expect((await paso(c, acuerdo, p)).estado, p).toBe(200);
    const vivos = (await real.yo('GET', '/datos/camiones/contratos/vivo')).datos.contratos;
    expect((vivos as { id: string }[]).map((x) => x.id)).toEqual([acuerdo]);
  });
});

describe('C-CAMIONES-DOS-LADOS: si hay duda, la cuenta es real', () => {
  it('sin zona, sin cuenta, desde Estados Unidos, Colombia o «Novi (pruebas)»: ven y publican igual', async () => {
    const { s, real } = await losDosLados();
    expect(await ciudadesQueVe((m, r, c) => s.m.llamar(m, r, c))).toEqual([[CCS.id, 1]]);
    for (const zona of [null, CCS.id, ...FUERA.map(([id]) => id)]) {
      const c = await s.m.cuenta('cliente', 'Contrata Desde Fuera');
      await zonaDeCuenta(s, c.id, zona);
      const yo = como(s, c);
      expect(await ciudadesQueVe(yo), String(zona)).toEqual([[CCS.id, 1]]);
      const p = await publicar(yo, CCS.id);
      expect(p.estado, String(zona)).toBe(201);
      expect(await avisados(s, p.datos.id), String(zona)).toEqual([real.camion.id]);
      expect((await publicar(yo, ENSAYO)).estado, String(zona)).toBe(409);
    }
  });

  it('con la cuenta en una ciudad de verdad y la ficha en la de prueba, el conductor es real', async () => {
    const { s, real, prueba } = await losDosLados();
    const carga = await cargaDe(real);
    expect((await responder(prueba.camion, carga)).estado).toBe(409);
    // Su cuenta ya es de Caracas; su ficha sigue en la de ensayo.
    await zonaDeCuenta(s, prueba.camion.id, CCS.id);
    expect((await responder(prueba.camion, carga)).estado).toBe(200);
    // Y así no recibe ni contesta lo de prueba.
    const deEnsayo = await cargaDe(prueba);
    expect(await avisados(s, deEnsayo)).toEqual([]);
    expect((await responder(prueba.camion, deEnsayo)).estado).toBe(409);
  });

  it('quien viaja no cambia de lado: el GPS mueve la ficha, no la cuenta', async () => {
    const { s, real, prueba } = await losDosLados();
    const carga = await cargaDe(real);
    const viajero = prueba.camion;
    const foto = await subirFoto(s, viajero.camion);
    // Conectado en otro país, y dentro de la ciudad de verdad: sigue siendo de prueba.
    for (const zona of ['US-MI-DETROIT-P', CCS.id]) {
      await zonaDeFicha(s, viajero.id, zona);
      expect((await responder(viajero, carga)).estado, zona).toBe(409);
      expect(await avisados(s, await cargaDe(real)), zona).toEqual([real.camion.id]);
      expect(await ciudadesQueVe(real.yo), zona).toEqual([[CCS.id, 1]]);
      const lista = (await real.yo('GET', `/datos/camiones?zona=${CCS.id}`)).datos.camiones;
      expect((lista as { id: string }[]).map((x) => x.id)).toEqual([real.camion.camion]);
      expect((await real.yo('GET', `/datos/camiones/${viajero.camion}`)).estado).toBe(404);
      const f = await s.m.crudo(`/datos/camiones/${viajero.camion}/fotos/${foto}`, {});
      expect(f.status, zona).toBe(404);
    }
    // Y el de verdad que cruza a otro país sigue contestando lo real.
    await zonaDeFicha(s, real.camion.id, 'US-MI-DETROIT-P');
    expect((await responder(real.camion, carga)).estado).toBe(200);
  });

  it('el equipo ve los dos lados en el panel', async () => {
    const { s, real, prueba } = await losDosLados();
    await cargaDe(real);
    await cargaDe(prueba);
    const zonas = (await s.equipo('GET', '/datos/admin/camiones')).datos.zonas as {
      id: string;
      camiones: number;
      cargasAbiertas: number;
    }[];
    for (const id of [CCS.id, ENSAYO])
      expect(zonas.find((z) => z.id === id)).toMatchObject({ camiones: 1, cargasAbiertas: 1 });
  });
});
