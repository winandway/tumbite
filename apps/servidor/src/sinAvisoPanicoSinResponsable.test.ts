import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto as conductorDeEjemplo } from './pruebas/conductorMoto';
import { abrirZonasDeConductores } from './zonasAutomaticas';
import { alSaberseLaCiudad } from './ciudadConductor';
import type { Env } from './env';

/**
 * C-SIN-AVISO-PANICO-SIN-RESPONSABLE (15 dic 2026, orden de Richard: «quitar del panel todo aviso o
 * alerta de pánico sin responsable… no lo quiere ver más») — todos los países. Retira el freno de
 * C-PANICO-ANTES-DE-ACTIVAR (6 dic): encender una ciudad con conductores reales y sin responsable de
 * pánico, o borrarle el teléfono, ya NO se rechaza ni pide el celular; la respuesta no trae ninguna
 * marca de «sin responsable» y la salud no se pone en rojo. El pánico real de esa zona sigue llegando
 * al equipo central (C-PANICO-CENTRAL, probado en panicoZona.test.ts). Sigue C-PANICO-SIN-COPIA: la
 * zona no hereda el número de otra ciudad.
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
  /** La salud del sitio: nunca trae una pieza por zonas sin responsable de pánico. */
  const salud = async () => {
    const s = await m.llamar('GET', '/datos/salud');
    return {
      pieza: (s.datos.piezas as Record<string, unknown>).panicoZonas,
      detalle: (s.datos.detalles as Record<string, unknown> | undefined)?.panicoZonas,
    };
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

describe('C-SIN-AVISO-PANICO-SIN-RESPONSABLE · encender una ciudad no se frena', () => {
  it('con conductores reales y sin responsable, se enciende sin pedir el teléfono ni avisar', async () => {
    const { m, admin, salud } = await preparar();
    await m.DB.prepare('UPDATE zonas SET activa = 0 WHERE id = ?').bind(ZONA).run();
    await conductorReal(m);
    const r = await m.llamar('PATCH', `/datos/admin/zonas/${ZONA}`, { activa: true }, admin.token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos).not.toHaveProperty('sinResponsablePanico');
    expect((await zona(m))?.activa).toBe(1);
    expect(await salud()).toEqual({ pieza: undefined, detalle: undefined });
  });

  it('con conductores reales, borrarle el teléfono a la zona encendida tampoco se frena', async () => {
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
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos).not.toHaveProperty('sinResponsablePanico');
    expect((await zona(m))?.responsable_telefono).toBe('');
    expect(await salud()).toEqual({ pieza: undefined, detalle: undefined });
  });

  it('el alta y edición de Ciudades la enciende con conductores aunque no tenga responsable', async () => {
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
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos).not.toHaveProperty('sinResponsablePanico');
    expect((await zona(m))?.activa).toBe(1);
  });
});

describe('C-PANICO-SIN-COPIA · al conductor nunca se le frena y nadie recibe un número ajeno', () => {
  it('aprobar su vehículo en una zona sin responsable: queda aprobado y la zona NO recibe el número de otra ciudad', async () => {
    const { m, admin, salud } = await preparar();
    await zonaCercanaConResponsable(m);
    const c = await conductorReal(m);
    await m.DB.prepare("UPDATE vehiculos SET estado = 'suspendido' WHERE conductor_id = ?")
      .bind(c.id)
      .run();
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
    // Sin copia: su pánico va al equipo central, sin aviso en la salud ni en el panel.
    expect(await zona(m)).toMatchObject({ responsable_telefono: '', responsable_heredado_de: '' });
    expect(await salud()).toEqual({ pieza: undefined, detalle: undefined });
    const seg = await m.llamar('GET', '/datos/admin/panico/sin-atender', undefined, admin.token);
    expect(seg.datos.zonasResponsableHeredado).toEqual([]);
    expect(seg.datos).not.toHaveProperty('zonasSinResponsable');
    // La ficha del conductor ya no tiene aviso de pánico de su zona.
    const ficha = await m.llamar(
      'GET',
      `/datos/admin/conductores/${c.id}/panico-zona`,
      undefined,
      admin.token,
    );
    expect(ficha.estado).not.toBe(200);
    expect(ficha.datos).not.toHaveProperty('sinResponsable');
  });

  it('cuando su ciudad se vuelve real (registro, ubicación, elegirla o conectarse), la zona no copia nada', async () => {
    const { m, salud } = await preparar();
    await zonaCercanaConResponsable(m);
    const c = await conductorReal(m);
    await alSaberseLaCiudad({} as Env, m.DB, c.id);
    expect(await zona(m)).toMatchObject({ responsable_telefono: '', responsable_heredado_de: '' });
    expect(await salud()).toEqual({ pieza: undefined, detalle: undefined });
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
    const homestead = (destinos.datos.ciudades as Record<string, unknown>[]).find(
      (z) => z.id === 'US-FL-HOMEST',
    );
    expect(homestead).toBeTruthy();
    expect(homestead).not.toHaveProperty('sinResponsablePanico');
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
