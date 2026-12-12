import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto as conductorDeEjemplo } from './pruebas/conductorMoto';
import { olvidarSaludPanico, saludPanicoZonas } from './panicoZona';
import { abrirZonasDeConductores } from './zonasAutomaticas';
import { alSaberseLaCiudad } from './ciudadConductor';
import type { Env } from './env';

/**
 * C-PANICO-ANTES-DE-ACTIVAR (6 dic 2026, Gerencia) — todos los países. El 6 dic VE-AGUABLANCA,
 * VE-CAJASECA y VE-NUEVABOLIVIA se abrieron con conductores y sin responsable de pánico: la salud dio
 * 503 y frenó toda publicación. El aviso tiene que llegar ANTES: encender una ciudad con conductores
 * reales sin responsable se frena pidiendo el teléfono; aprobar, cambiar de ciudad o abrir una ciudad
 * sola nunca frena al conductor. Desde el 11 dic (C-PANICO-SIN-COPIA) la zona ya NO hereda el número
 * de otra ciudad: nadie pone el teléfono de una persona sin su permiso; el pánico va al equipo central.
 */
const ZONA = 'US-FL-MIAMI';
const CERCA = 'US-FL-FTLAUD';
const ORIGEN = { lat: 25.7617, lng: -80.1918 };
const TELEFONO = '+1 305 555 0100';

afterEach(() => vi.unstubAllGlobals());

/** Correo de verdad: los @ejemplo.com no cuentan como conductores reales. */
async function conductorReal(m: ReturnType<typeof mundo>, zona = ZONA) {
  const c = await conductorDeEjemplo(m, ORIGEN, zona);
  await m.DB.prepare('UPDATE usuarios SET correo = ? WHERE id = ?')
    .bind(`real.${c.id.slice(0, 8)}@gmail.com`, c.id)
    .run();
  return c;
}

async function preparar() {
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const salud = async () => {
    olvidarSaludPanico();
    return saludPanicoZonas(m.DB);
  };
  return { m, admin, salud };
}

async function zonaCercanaConResponsable(m: ReturnType<typeof mundo>) {
  await m.DB.prepare(
    `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, responsable_nombre, responsable_telefono)
     VALUES (?, 'Fort Lauderdale', 'US', 'USD', 'America/New_York', 26.12, -80.14, 15, 1, 'Responsable Cerca', '+13055550199')`,
  )
    .bind(CERCA)
    .run();
}

const zona = (m: ReturnType<typeof mundo>, id = ZONA) =>
  m.DB.prepare(
    'SELECT activa, responsable_nombre, responsable_telefono, responsable_heredado_de FROM zonas WHERE id = ?',
  )
    .bind(id)
    .first<{
      activa: number;
      responsable_nombre: string;
      responsable_telefono: string;
      responsable_heredado_de: string;
    }>();

describe('C-PANICO-ANTES-DE-ACTIVAR · encender una ciudad', () => {
  it('con conductores reales y sin responsable, no se enciende: pide el teléfono (y con él, sí)', async () => {
    const { m, admin, salud } = await preparar();
    await m.DB.prepare('UPDATE zonas SET activa = 0 WHERE id = ?').bind(ZONA).run();
    await conductorReal(m);
    const r = await m.llamar('PATCH', `/datos/admin/zonas/${ZONA}`, { activa: true }, admin.token);
    expect(r.estado).toBe(409);
    expect(r.datos.campo).toBe('responsableTelefono');
    expect(r.datos.error).toBe(
      'This zone has no panic contact: add one before activating drivers.',
    );
    expect((await zona(m))?.activa).toBe(0);
    expect(await salud()).toBe('ok');
    // Con el teléfono en el mismo pedido, se enciende y la salud sigue en verde.
    const ok = await m.llamar(
      'PATCH',
      `/datos/admin/zonas/${ZONA}`,
      { activa: true, responsableNombre: 'Responsable Zona', responsableTelefono: TELEFONO },
      admin.token,
    );
    expect(ok.estado).toBe(200);
    expect(ok.datos.sinResponsablePanico).toBe(false);
    expect((await zona(m))?.activa).toBe(1);
    expect(await salud()).toBe('ok');
  });

  it('con conductores reales, borrarle el teléfono a la zona encendida también se frena', async () => {
    const { m, admin, salud } = await preparar();
    await m.llamar(
      'PATCH',
      `/datos/admin/zonas/${ZONA}`,
      { responsableTelefono: TELEFONO },
      admin.token,
    );
    await conductorReal(m);
    const r = await m.llamar(
      'PATCH',
      `/datos/admin/zonas/${ZONA}`,
      { responsableTelefono: '' },
      admin.token,
    );
    expect(r.estado).toBe(409);
    expect((await zona(m))?.responsable_telefono).toBe('+13055550100');
    expect(await salud()).toBe('ok');
  });

  it('el alta y edición de Ciudades tampoco la enciende con conductores sin responsable', async () => {
    const { m, admin } = await preparar();
    await m.DB.prepare('UPDATE zonas SET activa = 0 WHERE id = ?').bind(ZONA).run();
    await conductorReal(m);
    const r = await m.llamar(
      'PUT',
      '/datos/admin/zonas',
      {
        id: ZONA,
        nombre: 'Miami',
        pais: 'US',
        lat: 25.76,
        lng: -80.19,
        radioKm: 20,
        region: 'FL',
        activa: true,
      },
      admin.token,
    );
    expect(r.estado).toBe(409);
    expect(r.datos.campo).toBe('responsableTelefono');
    expect((await zona(m))?.activa).toBe(0);
  });

  it('sin conductores reales todavía, se enciende y la respuesta avisa que falta el responsable', async () => {
    const { m, admin } = await preparar();
    await m.DB.prepare('UPDATE zonas SET activa = 0 WHERE id = ?').bind(ZONA).run();
    const r = await m.llamar('PATCH', `/datos/admin/zonas/${ZONA}`, { activa: true }, admin.token);
    expect(r.estado).toBe(200);
    expect(r.datos.sinResponsablePanico).toBe(true);
  });
});

describe('C-PANICO-ANTES-DE-ACTIVAR y C-PANICO-SIN-COPIA · al conductor nunca se le frena y nadie recibe un número ajeno', () => {
  it('aprobar su vehículo en una zona sin responsable: queda aprobado y la zona NO recibe el número de otra ciudad', async () => {
    const { m, admin, salud } = await preparar();
    await zonaCercanaConResponsable(m);
    const c = await conductorReal(m);
    await m.DB.prepare("UPDATE vehiculos SET estado = 'suspendido' WHERE conductor_id = ?")
      .bind(c.id)
      .run();
    // Antes de aprobarlo, la ficha ya avisa que su zona no tiene responsable.
    const antes = await m.llamar(
      'GET',
      `/datos/admin/conductores/${c.id}/panico-zona`,
      undefined,
      admin.token,
    );
    expect(antes.datos).toMatchObject({ zona: { id: ZONA }, sinResponsable: true });
    const v = await m.DB.prepare('SELECT id FROM vehiculos WHERE conductor_id = ?')
      .bind(c.id)
      .first<{ id: string }>();
    const r = await m.llamar(
      'PUT',
      `/datos/admin/vehiculos/${v!.id}`,
      { estado: 'aprobado' },
      admin.token,
    );
    expect(r.estado).toBe(200);
    // Sin copia: su pánico va al equipo central; la salud lo marca hasta que el equipo ponga el suyo.
    expect(await zona(m)).toMatchObject({ responsable_telefono: '', responsable_heredado_de: '' });
    expect(await salud()).toBe('error');
    const despues = await m.llamar(
      'GET',
      `/datos/admin/conductores/${c.id}/panico-zona`,
      undefined,
      admin.token,
    );
    expect(despues.datos).toMatchObject({ sinResponsable: true, heredadoDe: '' });
    const seg = await m.llamar('GET', '/datos/admin/panico/sin-atender', undefined, admin.token);
    expect(seg.datos.zonasResponsableHeredado).toEqual([]);
    // Con el número de la zona (puesto por el equipo, con permiso de su dueño), la salud vuelve.
    await m.llamar(
      'PATCH',
      `/datos/admin/zonas/${ZONA}`,
      { responsableTelefono: TELEFONO },
      admin.token,
    );
    expect(await salud()).toBe('ok');
  });

  it('cuando su ciudad se vuelve real (registro, ubicación, elegirla o conectarse), la zona no copia nada', async () => {
    const { m, salud } = await preparar();
    await zonaCercanaConResponsable(m);
    const c = await conductorReal(m);
    await alSaberseLaCiudad({} as Env, m.DB, c.id);
    expect(await zona(m)).toMatchObject({ responsable_telefono: '', responsable_heredado_de: '' });
    expect(await salud()).toBe('error');
  });

  it('el equipo lo cambia de ciudad a una sin responsable: se cambia igual y no se copia ningún número', async () => {
    const { m, admin } = await preparar();
    await zonaCercanaConResponsable(m);
    await m.DB.prepare(
      "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES ('US-FL-HOMEST', 'Homestead', 'US', 'USD', 'America/New_York', 25.47, -80.47, 15, 1)",
    ).run();
    const c = await conductorReal(m, CERCA);
    await m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
      .bind(c.id)
      .run();
    const destinos = await m.llamar(
      'GET',
      `/datos/admin/conductores/${c.id}/ciudades-destino`,
      undefined,
      admin.token,
    );
    const homestead = (
      destinos.datos.ciudades as { id: string; sinResponsablePanico: boolean }[]
    ).find((z) => z.id === 'US-FL-HOMEST');
    expect(homestead?.sinResponsablePanico).toBe(true);
    const r = await m.llamar(
      'PUT',
      `/datos/admin/conductores/${c.id}/ciudad`,
      { zonaId: 'US-FL-HOMEST', motivo: 'Vive en Homestead' },
      admin.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos.responsableHeredadoDe).toBe('');
    expect((await zona(m, 'US-FL-HOMEST'))?.responsable_telefono ?? '').toBe('');
  });

  it('una ciudad que se abre sola con conductores no recibe el número de la más cercana', async () => {
    const { m } = await preparar();
    await zonaCercanaConResponsable(m);
    const c = await conductorReal(m);
    // Hialeah, lejos de toda zona de la prueba: se abre sola.
    await m.DB.prepare(
      "UPDATE usuarios SET lugar_pais = 'US', lugar_ciudad = 'Hialeah', lugar_lat = 27.5, lugar_lng = -81.5, zona_id = NULL WHERE id = ?",
    )
      .bind(c.id)
      .run();
    await m.DB.prepare("UPDATE repartidores SET zona_id = 'US-HIALEAH' WHERE usuario_id = ?")
      .bind(c.id)
      .run();
    const { creadas } = await abrirZonasDeConductores(m.DB);
    expect(creadas.map((z) => z.id)).toEqual(['US-HIALEAH']);
    expect(await zona(m, 'US-HIALEAH')).toMatchObject({
      responsable_telefono: '',
      responsable_heredado_de: '',
    });
  });
});
