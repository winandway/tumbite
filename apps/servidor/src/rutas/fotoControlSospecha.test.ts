import { describe, expect, it } from 'vitest';
import { revisarAparatoDeConductor, saludFotosControl } from '../fotoControl';
import { mundo } from '../pruebas/ayuda';

/**
 * C-FOTO-CONTROL-SOSPECHA (14 dic 2026, Richard: «la foto que le pedimos no deberíamos de pedírsela tanto…
 * una vez al mes o de vez en cuando… Venezuela… a veces no hay internet… al menos que haya un evento
 * sospechoso») — todos los países. La foto de control se pide cada 30 días como mucho; antes de eso, solo
 * por un evento sospechoso, cada uno con su motivo. Una máquina nunca rechaza: la foto que no coincide
 * espera a una persona y el conductor no se conecta hasta entonces.
 */
const CONECTAR = { conectado: true, lat: 25.77, lng: -80.19 };

async function conductor(extra: Record<string, unknown> = { SELFIE_CONTROL_SIEMPRE: '1' }) {
  const m = mundo(extra);
  const rep = await m.cuenta('repartidor', 'Conductor de ejemplo');
  const conectar = () => m.llamar('POST', '/datos/repartidor/conectar', CONECTAR, rep.token);
  const pedidaHace = (dias: number, tomada = true) =>
    m.DB.prepare(
      `INSERT INTO selfies_control (id, usuario_id, pedida_en, tomada_en)
       VALUES (?, ?, datetime('now', ?), ${tomada ? "datetime('now', ?)" : 'NULL'})`,
    )
      .bind(crypto.randomUUID(), rep.id, `-${dias} days`, ...(tomada ? [`-${dias} days`] : []))
      .run();
  return { m, rep, conectar, pedidaHace };
}

describe('C-FOTO-CONTROL-SOSPECHA · la ventana es de 30 días', () => {
  it('con una foto de hace 10 días NO se pide otra (aunque el azar diga que sí)', async () => {
    const c = await conductor();
    await c.pedidaHace(10);
    expect((await c.conectar()).estado).toBe(200);
    const { results } = await c.m.DB.prepare(
      'SELECT 1 FROM selfies_control WHERE usuario_id = ? AND tomada_en IS NULL',
    )
      .bind(c.rep.id)
      .all();
    expect(results).toHaveLength(0);
  });

  it('con una foto de hace 40 días SÍ se pide, con su motivo', async () => {
    const c = await conductor();
    await c.pedidaHace(40);
    const r = await c.conectar();
    expect(r.estado).toBe(409);
    expect(r.datos.campo).toBe('selfie');
    const f = await c.m.DB.prepare(
      'SELECT motivo FROM selfies_control WHERE usuario_id = ? AND tomada_en IS NULL',
    )
      .bind(c.rep.id)
      .first<{ motivo: string }>();
    expect(f?.motivo).toBe('al_azar');
  });
});

describe('C-FOTO-CONTROL-SOSPECHA · un evento sospechoso la pide aunque haya una reciente', () => {
  it('un celular nuevo (con otros ya conocidos) deja la foto pedida y no se conecta hasta tomarla', async () => {
    const c = await conductor({ SELFIE_CONTROL_SIEMPRE: '0' });
    await c.pedidaHace(10);
    await c.m.DB.prepare("UPDATE kyc SET selfie = 'registro/yo' WHERE usuario_id = ?")
      .bind(c.rep.id)
      .run()
      .catch(() => undefined);
    await c.m.DB.prepare(
      "INSERT OR REPLACE INTO kyc (usuario_id, selfie) VALUES (?, 'registro/yo')",
    )
      .bind(c.rep.id)
      .run();
    await c.m.DB.prepare(
      "INSERT INTO aparatos_usuario (usuario_id, huella) VALUES (?, 'celular-viejo')",
    )
      .bind(c.rep.id)
      .run();
    // El mismo celular de siempre no la pide.
    expect(await revisarAparatoDeConductor(c.m.DB, c.rep.id, 'celular-viejo')).toBe(false);
    expect((await c.conectar()).estado).toBe(200);
    await c.m.llamar('POST', '/datos/repartidor/conectar', { conectado: false }, c.rep.token);
    // Uno nuevo, sí.
    expect(await revisarAparatoDeConductor(c.m.DB, c.rep.id, 'celular-nuevo')).toBe(true);
    const r = await c.conectar();
    expect(r.estado).toBe(409);
    expect(r.datos.campo).toBe('selfie');
    const f = await c.m.DB.prepare(
      'SELECT motivo FROM selfies_control WHERE usuario_id = ? AND tomada_en IS NULL',
    )
      .bind(c.rep.id)
      .first<{ motivo: string }>();
    expect(f?.motivo).toBe('aparato_nuevo');
  });

  it('la primera vez que se anota un celular no cuenta como sospechoso', async () => {
    const c = await conductor({ SELFIE_CONTROL_SIEMPRE: '0' });
    expect(await revisarAparatoDeConductor(c.m.DB, c.rep.id, 'primer-celular')).toBe(false);
  });
});

describe('C-FOTO-CONTROL-SOSPECHA · una máquina nunca rechaza: la que no coincide espera a una persona', () => {
  it('en duda: no se conecta, el estado lo explica y la persona la libera con «coincide»', async () => {
    const c = await conductor({ SELFIE_CONTROL_SIEMPRE: '0' });
    const admin = await c.m.cuenta('admin', 'Soporte Divoox');
    await c.m.DB.prepare(
      `INSERT INTO selfies_control (id, usuario_id, motivo, clave, tomada_en, lectura_ia, en_duda)
       VALUES ('sc-duda', ?, 'aparato_nuevo', 'k/c', datetime('now'), 'distinta', 1)`,
    )
      .bind(c.rep.id)
      .run();
    const r = await c.conectar();
    expect(r.estado).toBe(409);
    expect(r.datos.campo).toBe('selfie_revision');
    const estado = await c.m.llamar('GET', '/datos/repartidor/estado', undefined, c.rep.token);
    expect(estado.datos.selfieControlRevision).toBe('espera');
    // Está en la cola del equipo, que sabe que bloquea.
    const cola = await c.m.llamar('GET', '/datos/admin/kyc/controles', undefined, admin.token);
    expect(cola.datos.controles).toEqual([
      expect.objectContaining({
        cid: 'sc-duda',
        id: c.rep.id,
        motivo: 'aparato_nuevo',
        bloquea: true,
      }),
    ]);
    // La marca de la alarma cuenta las fotos en duda.
    const marca = await c.m.llamar('GET', '/datos/admin/kyc/marca', undefined, admin.token);
    expect(marca.datos.controlesEnDuda).toBe(1);
    // Una persona dice que es la misma: se conecta y sale de la cola.
    expect(
      (
        await c.m.llamar(
          'PATCH',
          `/datos/admin/kyc/${c.rep.id}/control/sc-duda`,
          { resultado: 'coincide' },
          admin.token,
        )
      ).estado,
    ).toBe(200);
    expect((await c.conectar()).estado).toBe(200);
    const despues = await c.m.llamar('GET', '/datos/admin/kyc/controles', undefined, admin.token);
    expect(despues.datos.controles).toHaveLength(0);
  });

  it('si la persona dice «no coincide», sigue sin conectarse y la app lo dice', async () => {
    const c = await conductor({ SELFIE_CONTROL_SIEMPRE: '0' });
    const admin = await c.m.cuenta('admin', 'Soporte Divoox');
    await c.m.DB.prepare(
      `INSERT INTO selfies_control (id, usuario_id, motivo, clave, tomada_en, en_duda)
       VALUES ('sc-no', ?, 'queja_identidad', 'k/c', datetime('now'), 1)`,
    )
      .bind(c.rep.id)
      .run();
    await c.m.llamar(
      'PATCH',
      `/datos/admin/kyc/${c.rep.id}/control/sc-no`,
      { resultado: 'no_coincide' },
      admin.token,
    );
    expect((await c.conectar()).estado).toBe(409);
    const estado = await c.m.llamar('GET', '/datos/repartidor/estado', undefined, c.rep.token);
    expect(estado.datos.selfieControlRevision).toBe('no_coincide');
  });

  it('una foto tomada sin que la comparación la pueda leer NO bloquea a nadie', async () => {
    const c = await conductor({ SELFIE_CONTROL_SIEMPRE: '0' });
    await c.m.DB.prepare(
      `INSERT INTO selfies_control (id, usuario_id, motivo, clave, tomada_en)
       VALUES ('sc-sin', ?, 'al_azar', 'k/c', datetime('now'))`,
    )
      .bind(c.rep.id)
      .run();
    expect((await c.conectar()).estado).toBe(200);
  });
});

describe('C-FOTO-CONTROL-SOSPECHA · canario', () => {
  it('una foto tomada y sin revisar hace más de una hora deja el canario atrasado', async () => {
    const c = await conductor({ SELFIE_CONTROL_SIEMPRE: '0' });
    expect(await saludFotosControl(c.m.DB)).toBe('ok');
    await c.m.DB.prepare(
      `INSERT INTO selfies_control (id, usuario_id, motivo, clave, tomada_en)
       VALUES ('sc-vieja', ?, 'aparato_nuevo', 'k/c', datetime('now', '-2 hours'))`,
    )
      .bind(c.rep.id)
      .run();
    expect(await saludFotosControl(c.m.DB)).toBe('atrasado');
  });

  it('las fotos de antes de la regla (sin motivo) no cuentan para el canario', async () => {
    const c = await conductor({ SELFIE_CONTROL_SIEMPRE: '0' });
    await c.m.DB.prepare(
      `INSERT INTO selfies_control (id, usuario_id, tomada_en) VALUES ('sc-antes', ?, datetime('now', '-9 days'))`,
    )
      .bind(c.rep.id)
      .run();
    expect(await saludFotosControl(c.m.DB)).toBe('ok');
  });
});
