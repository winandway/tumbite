import { describe, expect, it } from 'vitest';
import { asegurarCodigoRepartidor, zonaRealDe } from './cuentaPais';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { EL_VIGIA, abrirComida, escenarioVe } from './pruebas/comidaVe';
import { repararCiudadMiami } from './reparacionCiudadMiami';

/**
 * C-NUNCA-MIAMI-POR-DEFECTO (11 dic 2026, Richard; todos los países). En producción, 7 conductores de
 * Valencia y Maracay tenían la fila en Miami (el valor por defecto de la tabla) con la cuenta en su
 * ciudad; uno mandó su ubicación fuera de toda zona y Miami pasó a ser «su ciudad»: ID US-MIA, «bono
 * no le toca» y pánico de Miami.
 */
const MIAMI = 'US-FL-MIAMI';
const envDe = (m: { DB: D1Database }) => ({ DB: m.DB }) as unknown as Env;
// Valencia (Venezuela): en las pruebas no cae dentro de ninguna zona.
const FUERA = { lat: 10.18, lng: -68.0 };

async function preparar() {
  const e = await escenarioVe();
  expect((await abrirComida(e)).estado).toBe(201);
  const c = await e.m.cuenta('repartidor', 'Conductor Venezolano');
  const q = (sql: string, ...v: unknown[]) =>
    e.m.DB.prepare(sql)
      .bind(...v)
      .run();
  const ciudadDeLaCuenta = () =>
    q('UPDATE usuarios SET zona_id = ? WHERE id = ?', EL_VIGIA.id, c.id);
  const fila = () =>
    e.m.DB.prepare('SELECT zona_id, zona_base_id, codigo FROM repartidores WHERE usuario_id = ?')
      .bind(c.id)
      .first<{ zona_id: string; zona_base_id: string | null; codigo: string | null }>();
  /** El estado que quedó en producción: fila en Miami, con ubicación fuera de toda zona y su ID. */
  const romper = async () => {
    await q('INSERT OR IGNORE INTO repartidores (usuario_id) VALUES (?)', c.id);
    await q(
      `UPDATE repartidores SET zona_id = ?, zona_base_id = ?, lat = ?, lng = ?, ubicacion_en = datetime('now'),
         ciudad_elegida_en = NULL, codigo = 'US-MIA-000020' WHERE usuario_id = ?`,
      MIAMI,
      MIAMI,
      FUERA.lat,
      FUERA.lng,
      c.id,
    );
  };
  return { e, c, q, fila, ciudadDeLaCuenta, romper };
}

describe('una cuenta con ciudad nunca queda con la fila en Miami', { timeout: 20_000 }, () => {
  it('la ficha que crea el panel al listar nace con la ciudad de la cuenta', async () => {
    const t = await preparar();
    await t.ciudadDeLaCuenta();
    const r = await t.e.m.llamar('GET', '/datos/admin/repartidores', undefined, t.e.admin.token);
    expect(r.estado).toBe(200);
    expect((await t.fila())?.zona_id).toBe(EL_VIGIA.id);
  });

  it('la ficha sin ciudad indicada (perfil) también nace con la de la cuenta', async () => {
    const t = await preparar();
    await t.ciudadDeLaCuenta();
    await t.q("INSERT INTO repartidores (usuario_id, dato_perfil) VALUES (?, '')", t.c.id);
    expect((await t.fila())?.zona_id).toBe(EL_VIGIA.id);
  });

  it('si la cuenta recibe su ciudad después, la fila la sigue', async () => {
    const t = await preparar();
    await t.q('INSERT INTO repartidores (usuario_id) VALUES (?)', t.c.id);
    expect((await t.fila())?.zona_id).toBe(MIAMI);
    await t.ciudadDeLaCuenta();
    expect((await t.fila())?.zona_id).toBe(EL_VIGIA.id);
  });

  it('mandar ubicación fuera de toda zona no convierte el Miami por defecto en ciudad', async () => {
    const t = await preparar();
    await t.romper();
    // Sin ciudad en la cuenta: sin ciudad.
    expect(await zonaRealDe(t.e.m.DB, t.c.id)).toBeNull();
    // Con ciudad en la cuenta: la de la cuenta.
    await t.q('UPDATE usuarios SET zona_id = ? WHERE id = ?', EL_VIGIA.id, t.c.id);
    await t.romper();
    expect((await zonaRealDe(t.e.m.DB, t.c.id))?.zonaId).toBe(EL_VIGIA.id);
  });

  it('quien de verdad está en Miami sigue en Miami', async () => {
    const t = await preparar();
    await t.q('INSERT INTO repartidores (usuario_id) VALUES (?)', t.c.id);
    await t.q(
      "UPDATE repartidores SET lat = 25.77, lng = -80.19, ubicacion_en = datetime('now') WHERE usuario_id = ?",
      t.c.id,
    );
    expect((await zonaRealDe(t.e.m.DB, t.c.id))?.zonaId).toBe(MIAMI);
  });
});

describe('reparación de los que ya quedaron en Miami', { timeout: 20_000 }, () => {
  it('pone la ciudad de su cuenta, corrige el ID guardando el anterior y no toca dinero; una vez', async () => {
    const t = await preparar();
    await t.ciudadDeLaCuenta();
    await t.romper();
    await t.q(
      "INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, placa_estado, anio, plazas, estado) VALUES ('v-m', ?, 'moto', 'Divoox', 'M150', 'Negro', 'AB1C23', '', 2022, 1, 'aprobado')",
      t.c.id,
    );
    const dinero = () =>
      t.e.m.DB.prepare('SELECT COUNT(*) AS n FROM movimientos').first<{ n: number }>();
    const antes = await dinero();

    const r = await repararCiudadMiami(envDe(t.e.m), t.e.m.DB);
    expect(r).toMatchObject({ reparados: 1, terminada: true });
    const f = await t.fila();
    expect(f?.zona_id).toBe(EL_VIGIA.id);
    expect(f?.zona_base_id).toBe(EL_VIGIA.id);
    expect(f?.codigo).toMatch(/^VE-/);
    expect(
      await t.e.m.DB.prepare(
        "SELECT usuario_id FROM codigos_repartidor_anteriores WHERE codigo = 'US-MIA-000020'",
      ).first(),
    ).toEqual({ usuario_id: t.c.id });
    expect(
      await t.e.m.DB.prepare(
        "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'conductor.ciudad_reparada' AND objeto = ?",
      )
        .bind(`conductor:${t.c.id}`)
        .first(),
    ).toEqual({ n: 1 });
    expect(await dinero()).toEqual(antes);
    expect(await repararCiudadMiami(envDe(t.e.m), t.e.m.DB)).toBeNull();
  });

  it('el ID de otro país se corrige aunque la ubicación ya hubiera movido la fila', async () => {
    const t = await preparar();
    await t.ciudadDeLaCuenta();
    await t.q(
      'INSERT INTO repartidores (usuario_id, zona_id, codigo) VALUES (?, ?, ?)',
      t.c.id,
      EL_VIGIA.id,
      'US-MIA-000021',
    );
    expect(await repararCiudadMiami(envDe(t.e.m), t.e.m.DB)).toMatchObject({ reparados: 1 });
    expect((await t.fila())?.codigo).toMatch(/^VE-/);
  });

  it('no toca a quien de verdad es de Miami ni a quien eligió su ciudad', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor', 'Conductor Miami');
    await m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(MIAMI, c.id).run();
    await m.DB.prepare(
      "INSERT INTO repartidores (usuario_id, zona_id, ubicacion_en, lat, lng) VALUES (?, ?, datetime('now'), 25.77, -80.19)",
    )
      .bind(c.id, MIAMI)
      .run();
    await asegurarCodigoRepartidor(m.DB, c.id);
    expect(await repararCiudadMiami(envDe(m), m.DB)).toMatchObject({
      reparados: 0,
      terminada: true,
    });
  });
});

describe('el panel puede corregirlo', { timeout: 20_000 }, () => {
  it('con papeles del país de la cuenta, confirmar su ciudad no es un cambio de país', async () => {
    const t = await preparar();
    await t.ciudadDeLaCuenta();
    await t.romper();
    await t.q(
      "INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, placa_estado, anio, plazas, estado) VALUES ('v-m', ?, 'moto', 'Divoox', 'M150', 'Negro', 'AB1C23', '', 2022, 1, 'aprobado')",
      t.c.id,
    );
    const r = await t.e.m.llamar(
      'PUT',
      `/datos/admin/conductores/${t.c.id}/ciudad`,
      { zonaId: EL_VIGIA.id, motivo: 'Vive en El Vigía' },
      t.e.admin.token,
    );
    expect(r.estado).toBe(200);
    const f = await t.fila();
    expect(f?.zona_id).toBe(EL_VIGIA.id);
    expect(f?.codigo).toMatch(/^VE-/);
  });

  it('sin ciudad en la cuenta, el país sale de su celular y no del Miami por defecto', async () => {
    const t = await preparar();
    await t.q("UPDATE usuarios SET telefono = '+584244160000' WHERE id = ?", t.c.id);
    await t.romper();
    await t.q(
      "INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, placa_estado, anio, plazas, estado) VALUES ('v-m', ?, 'moto', 'Divoox', 'M150', 'Negro', 'AB1C23', '', 2022, 1, 'aprobado')",
      t.c.id,
    );
    const r = await t.e.m.llamar(
      'PUT',
      `/datos/admin/conductores/${t.c.id}/ciudad`,
      { zonaId: EL_VIGIA.id, motivo: 'Vive en El Vigía' },
      t.e.admin.token,
    );
    expect(r.estado).toBe(200);
    expect((await t.fila())?.zona_id).toBe(EL_VIGIA.id);
  });
});
