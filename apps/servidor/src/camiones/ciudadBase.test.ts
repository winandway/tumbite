import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { describe, expect, it } from 'vitest';
import { type Camionero, type Escena, MANANA, escena } from '../pruebas/camiones';
import type { Env } from '../env';
import { jpegConGps } from '../pruebas/fotoConGps';
import { olvidarQuienLoTome } from '../servicioSinOferta';
import { avisarRotcPorVencer } from './papelesCamion';

/**
 * C-CAMION-CIUDAD-BASE (1 ene 2027) — Venezuela. El GPS mueve `repartidores.zona_id` al conectarse y ahí
 * se queda. Un camión desconectado cuenta en su ciudad base; conectado, donde está, sin perder las cargas
 * de su base. El viaje se hace por la ruta de verdad (`/datos/repartidor/conectar`).
 */
const LEJOS = { id: 'VE-MON-MATURIN', nombre: 'Maturín', lat: 9.7457, lng: -63.1832 };
const OTRA = { id: 'VE-CAR-VALENCIA-P', nombre: 'Valencia', lat: 10.162, lng: -68.0077 };
const ENSAYO = { id: 'VE-ZZ-ENSAYO', nombre: 'Ensayo (test)', lat: 8.1, lng: -66 };
type Ciudad = typeof LEJOS;

const sql = (s: Escena, q: string, ...v: unknown[]) =>
  s.m.DB.prepare(q)
    .bind(...v)
    .run();
async function abrir(s: Escena, z: Ciudad) {
  await sql(
    s,
    `INSERT OR REPLACE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES (?, ?, 'VE', 'USD', 'America/Caracas', ?, ?, 25, 1)`,
    z.id,
    z.nombre,
    z.lat,
    z.lng,
  );
  const r = await s.equipo('PUT', `/datos/admin/camiones/zonas/${z.id}`, { activo: true });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  olvidarQuienLoTome(s.m.DB);
}
async function montar() {
  const s = await escena();
  await s.encender();
  await abrir(s, LEJOS);
  return { s, ana: await s.camionero('Ana Viajera') };
}
const ficha = (s: Escena, id: string) =>
  s.m.DB.prepare('SELECT zona_id, zona_base_id, conectado FROM repartidores WHERE usuario_id = ?')
    .bind(id)
    .first<{ zona_id: string; zona_base_id: string | null; conectado: number }>();
async function conectarEn(s: Escena, c: Camionero, z: Ciudad) {
  // La última ubicación queda atrás: la nueva es más reciente.
  await sql(
    s,
    "UPDATE repartidores SET ubicacion_en = datetime('now', '-1 minute') WHERE usuario_id = ?",
    c.id,
  );
  const r = await c.yo('POST', '/datos/repartidor/conectar', {
    conectado: true,
    lat: z.lat,
    lng: z.lng,
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  expect(await ficha(s, c.id)).toMatchObject({ zona_id: z.id, conectado: 1 });
}
const desconectar = async (c: Camionero) =>
  expect((await c.yo('POST', '/datos/repartidor/conectar', { conectado: false })).estado).toBe(200);

/** En cuántos camiones dice cada puerta que hay en esa ciudad: la lista, el número y el panel. */
async function cuentan(s: Escena, zonaId: string) {
  const lista = await s.yo('GET', `/datos/camiones?zona=${zonaId}`);
  const ciudades = await s.yo('GET', '/datos/camiones/ciudades');
  const panel = await s.equipo('GET', '/datos/admin/camiones');
  const de = (l: { id: string; camiones: number }[]) => l.find((z) => z.id === zonaId)?.camiones;
  return [lista.datos.camiones.length, de(ciudades.datos.ciudades), de(panel.datos.zonas)];
}
const avisado = async (s: Escena, c: Camionero, extra: object) => {
  const carga = await s.publicar(extra);
  const f = await s.m.DB.prepare(
    "SELECT 1 AS si FROM camiones_avisos WHERE carga_id = ? AND conductor_id = ? AND canal = 'aviso'",
  )
    .bind(carga, c.id)
    .first();
  return f !== null;
};
const susCargas = async (c: Camionero) =>
  (await c.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas.map(
    (g: { id: string }) => g.id,
  );
const zonaDeFicha = async (c: Camionero) =>
  (await c.yo('GET', '/datos/conductor/camiones/ficha')).datos.zona?.id;

describe('C-CAMION-CIUDAD-BASE: en qué ciudad cuenta un camión', () => {
  it('se desconectó de viaje: vuelve a contar en su ciudad base y deja de salir en la otra', async () => {
    const { s, ana } = await montar();
    await conectarEn(s, ana, LEJOS);
    await desconectar(ana);
    // El GPS dejó su ficha en la otra ciudad: de ahí venía el fallo.
    expect(await ficha(s, ana.id)).toMatchObject({
      zona_id: LEJOS.id,
      zona_base_id: CCS.id,
      conectado: 0,
    });
    expect(await cuentan(s, CCS.id)).toEqual([1, 1, 1]);
    expect(await cuentan(s, LEJOS.id)).toEqual([0, 0, 0]);
    expect((await s.yo('GET', `/datos/camiones/${ana.camion}`)).datos.camion).toMatchObject({
      zonaId: CCS.id,
      conectado: false,
    });
    expect(await avisado(s, ana, { zonaId: LEJOS.id })).toBe(false);
    expect(await susCargas(ana)).toEqual([]);
    expect(await avisado(s, ana, {})).toBe(true);
    expect(await susCargas(ana)).toHaveLength(1);
    expect(await zonaDeFicha(ana)).toBe(CCS.id);
  });

  it('conectado de viaje: se ve donde está, y le llegan las cargas de ahí y las de su base', async () => {
    const { s, ana } = await montar();
    await conectarEn(s, ana, LEJOS);
    expect(await cuentan(s, LEJOS.id)).toEqual([1, 1, 1]);
    expect(await cuentan(s, CCS.id)).toEqual([0, 0, 0]);
    expect(await avisado(s, ana, { zonaId: LEJOS.id })).toBe(true);
    expect(await avisado(s, ana, {})).toBe(true);
    // Sin el aviso también le salen en la lista: son de sus dos ciudades.
    await sql(s, 'DELETE FROM camiones_avisos');
    expect(await susCargas(ana)).toHaveLength(2);
    expect(await zonaDeFicha(ana)).toBe(LEJOS.id);
    // Las dos son de su ciudad: ninguna cuenta como avisada «de fuera».
    const f = await s.m.DB.prepare('SELECT SUM(avisados_fuera) AS n FROM camiones_cargas').first<{
      n: number;
    }>();
    expect(f?.n).toBe(0);
  });

  it('con Camiones apagado donde está conectado, sigue viendo y contestando las de su base', async () => {
    const { s, ana } = await montar();
    await conectarEn(s, ana, LEJOS);
    await s.equipo('PUT', `/datos/admin/camiones/zonas/${LEJOS.id}`, { activo: false });
    olvidarQuienLoTome(s.m.DB);
    expect((await ana.yo('GET', '/datos/conductor/camiones/ficha')).datos.abierto).toBe(true);
    expect((await ana.yo('GET', '/datos/conductor/camiones/cargas')).datos.abierto).toBe(true);
    const carga = await s.publicar();
    const r = await ana.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, {
      precio: 4_000,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  });

  it('conectado sin señal cuenta como desconectado: en su base', async () => {
    const { s, ana } = await montar();
    await conectarEn(s, ana, LEJOS);
    await sql(
      s,
      "UPDATE repartidores SET ubicacion_en = datetime('now', '-30 minutes') WHERE usuario_id = ?",
      ana.id,
    );
    expect(await cuentan(s, CCS.id)).toEqual([1, 1, 1]);
    expect(await cuentan(s, LEJOS.id)).toEqual([0, 0, 0]);
  });

  it('sin ciudad base guardada vale la de su cuenta y, sin ninguna, la de su ficha', async () => {
    const { s, ana } = await montar();
    await sql(
      s,
      'UPDATE repartidores SET zona_id = ?, zona_base_id = NULL, conectado = 0 WHERE usuario_id = ?',
      LEJOS.id,
      ana.id,
    );
    await sql(s, 'UPDATE usuarios SET zona_id = ? WHERE id = ?', CCS.id, ana.id);
    expect(await cuentan(s, CCS.id)).toEqual([1, 1, 1]);
    expect(await avisado(s, ana, {})).toBe(true);
    await sql(s, 'UPDATE usuarios SET zona_id = NULL WHERE id = ?', ana.id);
    expect(await cuentan(s, LEJOS.id)).toEqual([1, 1, 1]);
    expect(await avisado(s, ana, { zonaId: LEJOS.id })).toBe(true);
  });

  it('la cercanía y la ciudad de destino también miran su base, no dónde se desconectó', async () => {
    const { s, ana } = await montar();
    await abrir(s, OTRA);
    await conectarEn(s, ana, LEJOS);
    await desconectar(ana);
    const entrega = (z: Ciudad) => ({
      zonaId: OTRA.id,
      entregar: 'Mercado viejo',
      entregarLat: z.lat,
      entregarLng: z.lng,
    });
    await s.equipo('PUT', '/datos/admin/camiones/config', { radioCercaKm: 20 });
    expect(await avisado(s, ana, entrega(LEJOS))).toBe(false);
    expect(await avisado(s, ana, entrega({ ...LEJOS, ...CCS }))).toBe(true);
    // Con el radio más grande, su base queda cerca de Valencia.
    await s.equipo('PUT', '/datos/admin/camiones/config', { radioCercaKm: 200 });
    expect(await avisado(s, ana, { zonaId: OTRA.id })).toBe(true);
  });

  it('cambiar la ciudad de una carga vuelve a contar los de fuera por su base', async () => {
    const { s, ana } = await montar();
    await conectarEn(s, ana, LEJOS);
    await desconectar(ana);
    const carga = await s.publicar();
    const ver = async () =>
      (await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos.avisadosFuera;
    expect(await ver()).toBe(0);
    const cuerpo = {
      queLleva: 'Una nevera y dos camas',
      recoger: 'Calle 1, Maturín',
      entregar: 'Calle 2, Caracas',
      dia: MANANA,
    };
    const r = await s.yo('PUT', `/datos/camiones/cargas/${carga}`, { ...cuerpo, zonaId: LEJOS.id });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await ver()).toBe(1);
  });

  it('lo de prueba no cruza: un camión de prueba que se desconectó en una ciudad real vuelve a su ensayo', async () => {
    const { s, ana } = await montar();
    await abrir(s, ENSAYO);
    const probador = await s.m.cuenta('cliente', 'Cora Ensayo');
    await sql(s, 'UPDATE usuarios SET zona_id = ? WHERE id = ?', ENSAYO.id, probador.id);
    const ve = async (zona: string) =>
      (await s.m.llamar('GET', `/datos/camiones?zona=${zona}`, undefined, probador.token)).datos
        .camiones.length;
    for (const cuenta of [ENSAYO.id, null]) {
      await sql(s, 'UPDATE usuarios SET zona_id = ? WHERE id = ?', cuenta, ana.id);
      await sql(
        s,
        'UPDATE repartidores SET zona_id = ?, zona_base_id = ?, conectado = 0 WHERE usuario_id = ?',
        LEJOS.id,
        ENSAYO.id,
        ana.id,
      );
      expect((await cuentan(s, LEJOS.id)).slice(0, 2)).toEqual([0, 0]);
      expect(await avisado(s, ana, { zonaId: LEJOS.id })).toBe(false);
      expect(await ve(ENSAYO.id)).toBe(1);
      expect(await ve(LEJOS.id)).toBe(0);
    }
  });

  it('la foto de su aviso se abre aunque su ficha haya quedado en otra zona', async () => {
    const { s, ana } = await montar();
    await abrir(s, ENSAYO);
    const r = await s.m.crudo(
      `/datos/admin/vehiculos/${ana.camion}/galeria?subida=foto-de-la-base`,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${s.admin.token}`, 'content-type': 'image/jpeg' },
        body: jpegConGps() as BodyInit,
      },
    );
    expect(r.status).toBe(201);
    const { id } = (await r.json()) as { id: string };
    await sql(
      s,
      'UPDATE repartidores SET zona_id = ?, conectado = 0 WHERE usuario_id = ?',
      ENSAYO.id,
      ana.id,
    );
    expect((await s.m.crudo(`/datos/camiones/${ana.camion}/fotos/${id}`, {})).status).toBe(200);
  });

  it('el aviso del ROTC por vencer sale de día en su ciudad base', async () => {
    const { s, ana } = await montar();
    await sql(s, "UPDATE zonas SET zona_horaria = 'Asia/Tokyo' WHERE id = ?", LEJOS.id);
    await sql(
      s,
      'UPDATE repartidores SET zona_id = ?, conectado = 0 WHERE usuario_id = ?',
      LEJOS.id,
      ana.id,
    );
    await sql(
      s,
      `INSERT INTO camiones_permisos (id, vehiculo_id, conductor_id, tipo, archivo, clave, estado, vence_en)
       VALUES ('rotc-base', ?, ?, 'rotc', 'application/pdf', 'doc', 'aprobado', '2027-03-20')`,
      ana.camion,
      ana.id,
    );
    // Las once de la mañana en Venezuela; medianoche en la otra.
    const ahora = new Date('2027-03-15T15:00:00Z');
    expect(await avisarRotcPorVencer(s.m.extra as unknown as Env, s.m.DB, ahora)).toBe(1);
  });
});
