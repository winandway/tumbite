import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TARIFAS_COMIDA_VENEZUELA, TOPES_COMIDA_VENEZUELA } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';

/**
 * C-ZONA-GUARDAR-SIN-PISAR (26 dic 2026, Gerencia) — todos los países. Volver a guardar una ciudad que ya
 * existe solo cambia lo que llega escrito: lo demás se queda como estaba. La moneda no cambia nunca por
 * ese camino (es dinero), y el estado se quita solo con una acción a propósito.
 */
const ID = 'US-IL-EJEMPLO';
const COLUMNAS =
  'nombre, moneda, zona_horaria AS hora, lat, lng, radio_km AS radio, activa, region, idioma, municipio';
const ANTES = {
  nombre: 'Ciudad de ejemplo',
  moneda: 'USD',
  hora: 'America/Chicago',
  lat: 41.9,
  lng: -87.6,
  radio: 17,
  activa: 1,
  region: 'IL',
  idioma: 'es',
  municipio: 'Cook County',
};

const ASSETS = {
  fetch: async (url: string) =>
    new Response(
      readFileSync(join(__dirname, '../../panel/public', new URL(url).pathname), 'utf8'),
    ),
};

async function escena() {
  const m = mundo({ ASSETS }, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const crear = (id: string, pais: string, moneda: string, region: string) =>
    m.DB.prepare(
      `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, region, idioma, municipio)
       VALUES (?, 'Ciudad de ejemplo', ?, ?, 'America/Chicago', 41.9, -87.6, 17, 1, ?, 'es', 'Cook County')`,
    )
      .bind(id, pais, moneda, region)
      .run();
  await crear(ID, 'US', 'USD', 'IL');
  const fila = (id = ID) =>
    m.DB.prepare(`SELECT ${COLUMNAS} FROM zonas WHERE id = ?`).bind(id).first();
  const guardar = (cuerpo: Record<string, unknown>) =>
    m.llamar('PUT', '/datos/admin/zonas', { id: ID, pais: 'US', ...cuerpo }, admin.token);
  const cambiar = (id: string, cuerpo: Record<string, unknown>, token = admin.token) =>
    m.llamar('PATCH', `/datos/admin/zonas/${id}`, cuerpo, token, { 'accept-language': 'es' });
  return { m, admin, crear, fila, guardar, cambiar };
}

describe('C-ZONA-GUARDAR-SIN-PISAR: guardar de nuevo una ciudad que ya existe', () => {
  it('solo cambia lo que llega escrito: nombre, punto, radio y hora se conservan', async () => {
    const e = await escena();
    const nada = await e.guardar({ nombre: '' });
    expect(nada.estado, JSON.stringify(nada.datos)).toBe(200);
    expect(await e.fila()).toEqual(ANTES);
    expect((await e.guardar({ nombre: 'Nombre nuevo' })).estado).toBe(200);
    expect(await e.fila()).toEqual({ ...ANTES, nombre: 'Nombre nuevo' });
    expect((await e.guardar({ radioKm: 25 })).estado).toBe(200);
    expect((await e.guardar({ lat: 42, lng: -88 })).estado).toBe(200);
    expect(await e.fila()).toEqual({
      ...ANTES,
      nombre: 'Nombre nuevo',
      radio: 25,
      lat: 42,
      lng: -88,
    });
  });

  it('la moneda no cambia: otra distinta se rechaza y no se guarda nada; la misma no estorba', async () => {
    const e = await escena();
    await e.crear('PE-EJ-DOLARES', 'PE', 'USD', 'ICA');
    const antes = await e.fila('PE-EJ-DOLARES');
    const r = await e.guardar({
      id: 'PE-EJ-DOLARES',
      pais: 'PE',
      nombre: 'Otro nombre',
      moneda: 'PEN',
    });
    expect(r.estado).toBe(409);
    expect(r.datos.campo).toBe('moneda');
    expect(await e.fila('PE-EJ-DOLARES')).toEqual(antes);
    expect((await e.guardar({ nombre: 'Con su moneda', moneda: 'usd' })).estado).toBe(200);
    expect(await e.fila()).toEqual({ ...ANTES, nombre: 'Con su moneda' });
  });

  it('una coordenada sola no mueve la ciudad: se dice y no se guarda nada', async () => {
    const e = await escena();
    const r = await e.guardar({ nombre: 'Otro nombre', lat: 10 });
    expect(r.estado).toBe(422);
    expect(await e.fila()).toEqual(ANTES);
  });

  it('una ciudad NUEVA sigue necesitando su nombre y su punto', async () => {
    const e = await escena();
    for (const falta of [
      { lat: 41, lng: -87 },
      { nombre: 'Nueva' },
      { nombre: 'Nueva', lng: -87 },
    ]) {
      expect((await e.guardar({ id: 'US-IL-NUEVA', ...falta })).estado).toBe(422);
      expect(await e.fila('US-IL-NUEVA')).toBeNull();
    }
  });

  it('el municipio que corrigió el equipo no se recalcula si la ciudad no se movió', async () => {
    const e = await escena();
    const VE = { id: 'VE-MER-EJEMPLO', pais: 'VE', lat: 8.616, lng: -71.6518 };
    await e.guardar({ ...VE, nombre: 'Ciudad de ejemplo VE' });
    const pcode = async () =>
      (
        await e.m.DB.prepare('SELECT municipio_pcode AS p FROM zonas WHERE id = ?')
          .bind(VE.id)
          .first<{ p: string }>()
      )?.p;
    expect(await pcode()).toBe('VE1401');
    expect((await e.cambiar(VE.id, { municipioPcode: 'VE1407' })).estado).toBe(200);
    expect((await e.guardar({ ...VE, nombre: 'Otro nombre' })).estado).toBe(200);
    expect(await pcode()).toBe('VE1407');
  });
});

describe('C-ZONA-GUARDAR-SIN-PISAR: quitar el estado a propósito', () => {
  it('con su acción se quita, queda en la auditoría, y un campo vacío no lo borra', async () => {
    const e = await escena();
    await e.guardar({ region: '' });
    expect(await e.fila()).toEqual(ANTES);
    const lista = await e.m.llamar('GET', '/datos/admin/zonas', undefined, e.admin.token);
    expect(lista.datos.zonas.find((z: { id: string }) => z.id === ID).region).toBe('IL');
    const r = await e.cambiar(ID, { quitarRegion: true });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await e.fila()).toEqual({ ...ANTES, region: '' });
    const aud = await e.m.DB.prepare(
      "SELECT actor_id, objeto, antes_json, despues_json FROM auditoria_admin WHERE accion = 'zonas.quitar_estado'",
    ).all();
    expect(aud.results).toEqual([
      {
        actor_id: e.admin.id,
        objeto: `zona:${ID}`,
        antes_json: '{"region":"IL"}',
        despues_json: '{"region":""}',
      },
    ]);
  });

  it('en Venezuela no se puede quitar (decide la base de sus cuentas), y un cliente nunca puede', async () => {
    const e = await escena();
    await e.crear('VE-EJ-EJEMPLO', 'VE', 'USD', 'L');
    const r = await e.cambiar('VE-EJ-EJEMPLO', { quitarRegion: true });
    expect(r.estado).toBe(409);
    expect(await e.fila('VE-EJ-EJEMPLO')).toMatchObject({ region: 'L' });
    const cliente = await e.m.cuenta('cliente', 'Persona de Ejemplo');
    expect((await e.cambiar(ID, { quitarRegion: true }, cliente.token)).estado).toBe(403);
    expect(await e.fila()).toEqual(ANTES);
  });
});

/** Lo que manda quien abre un servicio reescribiendo la ciudad, sin moneda ni radio. */
const REESCRITA = {
  nombre: 'Ciudad de ejemplo',
  lat: 41.9,
  lng: -87.6,
  zonaHoraria: 'America/Chicago',
};
const TARIFA = { base: 300, porKm: 100, porMinuto: 30, minimo: 700 };

describe('C-ZONA-GUARDAR-SIN-PISAR: abrir un servicio en una ciudad que ya existe', () => {
  const abrir = (
    e: Awaited<ReturnType<typeof escena>>,
    zona: Record<string, unknown>,
    mas: Record<string, unknown> = {},
  ) =>
    e.m.llamar(
      'POST',
      '/datos/admin/viajes/ciudades',
      { servicio: 'moto', zona, motivo: 'Prueba de apertura', ...mas },
      e.admin.token,
      { 'accept-language': 'es' },
    );
  /** Una de Perú que cobra en dólares, con su comisión en dólares aprobada solo en esta base. */
  const peruEnDolares = async (e: Awaited<ReturnType<typeof escena>>) => {
    await e.crear('PE-EJ-DOLARES', 'PE', 'USD', 'ICA');
    await e.m.DB.prepare(
      "UPDATE politicas_financieras SET revision_legal_aprobada = 1 WHERE pais = 'PE'",
    ).run();
  };

  it('Moto en una de Perú que cobra en dólares, con la moneda vacía: ni la moneda ni el radio cambian', async () => {
    const e = await escena();
    await peruEnDolares(e);
    const antes = await e.fila('PE-EJ-DOLARES');
    // Sin tarifa escrita: la de mercado de Perú va en soles y no se le pone a una ciudad en dólares.
    const r = await abrir(e, { id: 'PE-EJ-DOLARES', ...REESCRITA });
    expect(r.estado, JSON.stringify(r.datos)).toBe(422);
    expect(r.datos.campo).toBe('tarifa');
    await abrir(e, { id: 'PE-EJ-DOLARES', ...REESCRITA }, { tarifa: TARIFA });
    expect(await e.fila('PE-EJ-DOLARES')).toEqual(antes);
  });

  it('otra moneda se rechaza y no se guarda nada, ni la tarifa', async () => {
    const e = await escena();
    await peruEnDolares(e);
    const antes = await e.fila('PE-EJ-DOLARES');
    const r = await abrir(
      e,
      { id: 'PE-EJ-DOLARES', ...REESCRITA, nombre: 'Otro nombre', moneda: 'PEN' },
      { tarifa: TARIFA },
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(409);
    expect(r.datos.campo).toBe('moneda');
    expect(await e.fila('PE-EJ-DOLARES')).toEqual(antes);
    const tarifas = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM tarifas_viaje WHERE zona_id = 'PE-EJ-DOLARES'",
    ).first<{ n: number }>();
    expect(tarifas?.n).toBe(0);
  });

  it('Carro con solo el código: la ciudad queda igual, y solo cambia lo escrito', async () => {
    const e = await escena();
    const solo = await abrir(e, { id: ID }, { servicio: 'carro' });
    expect(solo.estado, JSON.stringify(solo.datos)).toBe(201);
    expect(solo.datos.zona).toEqual({ id: ID, pais: 'US', moneda: 'USD' });
    expect(await e.fila()).toEqual(ANTES);
    expect((await abrir(e, { id: ID, radioKm: 21 }, { servicio: 'carro' })).estado).toBe(201);
    expect(await e.fila()).toEqual({ ...ANTES, radio: 21 });
  });

  it('una ciudad con su tarifa: la lista la trae con la moneda de la ciudad, y reabrir la conserva', async () => {
    const e = await escena();
    await peruEnDolares(e);
    // Una tarifa propia en dólares, donde la de mercado (en soles) no sirve.
    await e.m.DB.prepare(
      `INSERT INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo,
         espera_gratis_s, por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion,
         cargo_no_se_presento, tope_dinamico_pb, redondeo, activa)
       VALUES ('t-propia', 'moto', 'PE-EJ-DOLARES', 'USD', 175, 46, 8, 325, 120, 5, 120, 100, 100, 10000, 5, 1)`,
    ).run();
    const leer = (zona: string) =>
      e.m.llamar(
        'GET',
        `/datos/admin/viajes/tarifas?servicio=moto&zona=${zona}`,
        undefined,
        e.admin.token,
      );
    const r = await leer('PE-EJ-DOLARES');
    expect(r.datos.ciudad).toEqual({ moneda: 'USD' });
    expect(r.datos.tarifas[0]).toMatchObject({ activa: true, base: 175 });
    expect((await leer('PE-EJ-NOEXISTE')).datos.ciudad).toBeNull();
    await abrir(e, { id: 'PE-EJ-DOLARES' });
    const activas = await e.m.DB.prepare(
      "SELECT id FROM tarifas_viaje WHERE zona_id = 'PE-EJ-DOLARES' AND activa = 1",
    ).all();
    expect(activas.results).toEqual([{ id: 't-propia' }]);
  });

  it('una ciudad NUEVA nace completa con lo de su país, y sin nombre ni punto no nace', async () => {
    const e = await escena();
    expect((await abrir(e, { id: 'VE-EJ-NUEVA' })).estado).toBe(422);
    expect(await e.fila('VE-EJ-NUEVA')).toBeNull();
    const r = await abrir(e, { id: 'VE-EJ-NUEVA', nombre: 'Nueva', lat: 9, lng: -70 });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(await e.fila('VE-EJ-NUEVA')).toMatchObject({
      nombre: 'Nueva',
      moneda: 'USD',
      hora: 'America/Caracas',
      radio: 25,
      activa: 1,
      idioma: 'es',
    });
  });

  it('Comida: conserva radio y moneda, y otra moneda se rechaza sin tocar el país', async () => {
    const e = await escena();
    const abrirComida = (zona: Record<string, unknown>) =>
      e.m.llamar(
        'POST',
        '/datos/admin/comida/ciudades',
        { zona, motivo: 'Prueba de apertura' },
        e.admin.token,
      );
    await e.crear('VE-EJ-EJEMPLO', 'VE', 'USD', 'L');
    const antes = await e.fila('VE-EJ-EJEMPLO');
    const config = () => e.m.llamar('GET', '/datos/admin/paises/VE', undefined, e.admin.token);
    const pais = (await config()).datos;
    const otra = await abrirComida({ id: 'VE-EJ-EJEMPLO', ...REESCRITA, moneda: 'VES' });
    expect(otra.estado, JSON.stringify(otra.datos)).toBe(409);
    expect(otra.datos.campo).toBe('moneda');
    expect((await config()).datos).toEqual(pais);
    const r = await abrirComida({ id: 'VE-EJ-EJEMPLO', ...REESCRITA });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(await e.fila('VE-EJ-EJEMPLO')).toEqual(antes);
    expect((await abrirComida({ id: 'VE-EJ-EJEMPLO' })).estado).toBe(201);
    expect(await e.fila('VE-EJ-EJEMPLO')).toEqual(antes);
  });

  it('Comida: una ciudad NUEVA sin radio escrito nace con 25 km, como antes', async () => {
    const e = await escena();
    const r = await e.m.llamar(
      'POST',
      '/datos/admin/comida/ciudades',
      {
        zona: { id: 'VE-EJ-NUEVA', nombre: 'Nueva', lat: 9, lng: -70 },
        motivo: 'Prueba de apertura',
      },
      e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(await e.fila('VE-EJ-NUEVA')).toMatchObject({ radio: 25 });
  });

  it('Comida en una de Perú que cobra en dólares no la pasa a soles', async () => {
    const e = await escena();
    await peruEnDolares(e);
    const antes = await e.fila('PE-EJ-DOLARES');
    await e.m.llamar(
      'POST',
      '/datos/admin/comida/ciudades',
      {
        zona: { id: 'PE-EJ-DOLARES', ...REESCRITA },
        tarifas: TARIFAS_COMIDA_VENEZUELA,
        topes: TOPES_COMIDA_VENEZUELA,
        motivo: 'Prueba de apertura',
      },
      e.admin.token,
    );
    expect(await e.fila('PE-EJ-DOLARES')).toEqual(antes);
  });
});

describe('C-ZONA-GUARDAR-SIN-PISAR: el país de una ciudad no cambia', () => {
  it('otro país por la API se rechaza y no se guarda nada', async () => {
    const e = await escena();
    const pais = () => e.m.DB.prepare('SELECT pais FROM zonas WHERE id = ?').bind(ID).first();
    const r = await e.guardar({ pais: 'VE', nombre: 'Otro nombre' });
    expect(r.estado, JSON.stringify(r.datos)).toBe(409);
    expect(r.datos.campo).toBe('pais');
    expect(await pais()).toEqual({ pais: 'US' });
    expect(await e.fila()).toEqual(ANTES);
  });

  it('una ciudad nueva sin radio nace con 30 km: lo decide el servidor', async () => {
    const e = await escena();
    const r = await e.guardar({ id: 'US-IL-NUEVA', nombre: 'Nueva', lat: 41, lng: -87 });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await e.fila('US-IL-NUEVA')).toMatchObject({ radio: 30 });
  });
});

describe('C-ZONA-HORA-ESTADO: la hora de una ciudad de Estados Unidos', () => {
  const horaDe = async (e: Awaited<ReturnType<typeof escena>>, id: string) =>
    (await e.fila(id))?.hora;

  it('nace con la de su estado desde Zonas y desde abrir un servicio; la escrita manda', async () => {
    const e = await escena();
    const punto = { nombre: 'Ciudad de ejemplo', lat: 34.7, lng: -86.6 };
    expect((await e.guardar({ id: 'US-AL-UNO', ...punto })).estado).toBe(200);
    expect(await horaDe(e, 'US-AL-UNO')).toBe('America/Chicago');
    const r = await e.m.llamar(
      'POST',
      '/datos/admin/viajes/ciudades',
      { servicio: 'carro', zona: { id: 'US-AL-DOS', ...punto }, motivo: 'Prueba' },
      e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(await horaDe(e, 'US-AL-DOS')).toBe('America/Chicago');
    await e.guardar({ id: 'US-AL-TRES', ...punto, zonaHoraria: 'America/New_York' });
    expect(await horaDe(e, 'US-AL-TRES')).toBe('America/New_York');
  });

  it('el caso de Huntsville: corregir solo la hora no cambia nada más', async () => {
    const e = await escena();
    await e.m.DB.prepare(
      `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, region, idioma, municipio)
       VALUES ('US-HUNTSVILLE', 'Huntsville', 'US', 'USD', 'America/New_York', 34.73, -86.59, 12, 1, 'AL', 'es', 'Madison County')`,
    ).run();
    const toda = () =>
      e.m.DB.prepare("SELECT * FROM zonas WHERE id = 'US-HUNTSVILLE'").first<
        Record<string, unknown>
      >();
    const antes = await toda();
    const r = await e.guardar({ id: 'US-HUNTSVILLE', zonaHoraria: 'America/Chicago' });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    // La fila entera: idioma, moneda, radio, punto, estado, encendido y todo lo demás.
    expect(await toda()).toEqual({ ...antes, zona_horaria: 'America/Chicago' });
  });

  it('una hora que no existe se rechaza por las tres puertas y no se guarda nada', async () => {
    const e = await escena();
    await e.crear('VE-EJ-EJEMPLO', 'VE', 'USD', 'L');
    const mala = { zonaHoraria: 'America/Huntsville' };
    const motivo = 'Prueba de hora';
    const respuestas = [
      await e.guardar(mala),
      await e.m.llamar(
        'POST',
        '/datos/admin/viajes/ciudades',
        { servicio: 'carro', zona: { id: ID, ...mala }, motivo },
        e.admin.token,
      ),
      await e.m.llamar(
        'POST',
        '/datos/admin/comida/ciudades',
        { zona: { id: 'VE-EJ-EJEMPLO', ...mala }, motivo },
        e.admin.token,
      ),
    ];
    for (const r of respuestas) {
      expect(r.estado, JSON.stringify(r.datos)).toBe(422);
      expect(r.datos.campo).toBe('zonaHoraria');
    }
    expect(await e.fila()).toEqual(ANTES);
  });
});
