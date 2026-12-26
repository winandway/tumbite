import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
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
