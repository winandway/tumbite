import { describe, expect, it } from 'vitest';
import { fotoAlConectarEncendidaPara, normalizarConfigFotoAlConectar } from '../fotoAlConectar';
import { mundo } from '../pruebas/ayuda';

/**
 * C-SIN-FOTO-AL-CONECTAR (15 dic 2026, Richard por Gerencia): un conductor tocó «Conectarme» para aceptar
 * una carrera cercana, la app le pidió una foto y perdió la carrera. «Elimínalo de raíz; déjalo en una
 * palanca apagada». Con la palanca apagada (lo normal), una persona con sesión válida NUNCA ve una foto al
 * conectarse.
 */
const CONECTAR = { conectado: true, lat: 25.77, lng: -80.19 };

async function conductor(extra: Record<string, unknown> = { SELFIE_CONTROL_SIEMPRE: '1' }) {
  const m = mundo(extra);
  const rep = await m.cuenta('repartidor', 'Conductor de ejemplo');
  const conectar = () => m.llamar('POST', '/datos/repartidor/conectar', CONECTAR, rep.token);
  const pendientes = async () =>
    (
      await m.DB.prepare(
        'SELECT id FROM selfies_control WHERE usuario_id = ? AND tomada_en IS NULL',
      )
        .bind(rep.id)
        .all<{ id: string }>()
    ).results;
  const encender = (config: object) =>
    m.DB.prepare("INSERT INTO config (clave, valor) VALUES ('foto_al_conectar', ?)")
      .bind(JSON.stringify(config))
      .run();
  return { m, rep, conectar, pendientes, encender };
}

describe('C-SIN-FOTO-AL-CONECTAR · apagada (lo normal): nadie ve una foto al conectarse', () => {
  it('aunque el azar diga que sí (siempre) y la última foto sea vieja, se conecta y no queda nada pendiente', async () => {
    const c = await conductor();
    await c.m.DB.prepare(
      "INSERT INTO selfies_control (id, usuario_id, pedida_en, tomada_en) VALUES ('vieja', ?, datetime('now','-90 days'), datetime('now','-90 days'))",
    )
      .bind(c.rep.id)
      .run();
    const r = await c.conectar();
    expect(r.estado).toBe(200);
    expect(await c.pendientes()).toHaveLength(0);
  });

  it('una foto que ya estaba pendiente deja de frenarlo y su app ya no la muestra', async () => {
    const c = await conductor({ SELFIE_CONTROL_SIEMPRE: '0' });
    await c.m.DB.prepare("INSERT INTO selfies_control (id, usuario_id) VALUES ('pend', ?)")
      .bind(c.rep.id)
      .run();
    expect((await c.conectar()).estado).toBe(200);
    const estado = await c.m.llamar('GET', '/datos/repartidor/estado', undefined, c.rep.token);
    expect(estado.datos.selfieControlPendiente).toBe(false);
    expect(estado.datos.selfieControlFalta).toBeNull();
  });

  it('volver tras muchos días tampoco la pide', async () => {
    const c = await conductor({ SELFIE_CONTROL_SIEMPRE: '0' });
    await c.m.DB.prepare(
      "UPDATE repartidores SET ubicacion_en = datetime('now','-40 days') WHERE usuario_id = ?",
    )
      .bind(c.rep.id)
      .run();
    expect((await c.conectar()).estado).toBe(200);
    expect(await c.pendientes()).toHaveLength(0);
  });
});

describe('C-SIN-FOTO-AL-CONECTAR · encendida para su país: vuelve la regla de sospecha', () => {
  it('con la palanca general encendida se pide otra vez (409 selfie)', async () => {
    const c = await conductor();
    await c.encender({ activo: true, paises: {} });
    const r = await c.conectar();
    expect(r.estado).toBe(409);
    expect(r.datos.campo).toBe('selfie');
  });

  it('encendida solo para otro país NO toca a este conductor', async () => {
    const c = await conductor();
    await c.encender({ activo: false, paises: { VE: true } });
    expect((await c.conectar()).estado).toBe(200);
  });

  it('el país manda sobre la palanca general', () => {
    const cfg = normalizarConfigFotoAlConectar({ activo: true, paises: { ve: false, US: true } });
    expect(fotoAlConectarEncendidaPara(cfg, 'VE')).toBe(false);
    expect(fotoAlConectarEncendidaPara(cfg, 'US')).toBe(true);
    expect(fotoAlConectarEncendidaPara(cfg, 'PE')).toBe(true);
    expect(fotoAlConectarEncendidaPara(normalizarConfigFotoAlConectar({}), 'VE')).toBe(false);
  });
});

describe('C-SIN-FOTO-AL-CONECTAR · la palanca en el panel de control', () => {
  it('nace apagada, se enciende por país y deja su bitácora', async () => {
    const c = await conductor();
    const admin = await c.m.cuenta('admin', 'Soporte Divoox');
    const antes = await c.m.llamar('GET', '/datos/admin/foto-al-conectar', undefined, admin.token);
    expect(antes.estado).toBe(200);
    expect(antes.datos.config).toEqual({ activo: false, paises: {} });
    const r = await c.m.llamar(
      'PUT',
      '/datos/admin/foto-al-conectar',
      { paises: { ve: true } },
      admin.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos.config).toEqual({ activo: false, paises: { VE: true } });
    const bitacora = await c.m.DB.prepare(
      "SELECT despues_json FROM auditoria_admin WHERE accion = 'foto_al_conectar.config'",
    ).all<{ despues_json: string }>();
    expect(bitacora.results).toHaveLength(1);
  });

  it('un conductor no puede tocarla', async () => {
    const c = await conductor();
    const r = await c.m.llamar(
      'PUT',
      '/datos/admin/foto-al-conectar',
      { activo: true },
      c.rep.token,
    );
    expect(r.estado).toBeGreaterThanOrEqual(401);
    expect(r.estado).toBeLessThan(500);
  });
});
