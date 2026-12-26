import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';

/**
 * C-TRABADAS-FOTO-Y-OTRO (26 dic 2026, medido por Gerencia: 54 casos en «Necesitan a una persona» con
 * la foto del vehículo Y otro motivo) — todos los países.
 *
 * La causa: quien estaba en la lista SOLO por la foto (no puede trabajar) se daba por «puede trabajar»
 * en las cinco horas de cada seis en que no le tocaba la regla cara, porque «ya estaba en la lista».
 * Así ganaba «sin avisos» o «nunca se ha conectado», motivos que solo son de quien sí puede.
 *
 * La regla única va simulada (`pueden`): aquí se prueba a quién se le pide y qué se hace con ella.
 */
const pueden = new Set<string>();
const consultados: string[] = [];
vi.mock('./puedeTrabajar', async (original) => ({
  ...(await original<typeof import('./puedeTrabajar')>()),
  veredictosTrabajo: vi.fn(async (_db: D1Database, ids: readonly string[]) => {
    consultados.push(...ids);
    return new Map(ids.map((id) => [id, { servicios: pueden.has(id) ? ['moto'] : [] } as never]));
  }),
}));
const { TANDAS_REGLA_TRABADAS, detectarTrabadas, revisarCuentasTrabadas, tandaDeConductor } =
  await import('./cuentasTrabadas');
const { seguirTrabadas } = await import('./trabadasAuto');

type M = ReturnType<typeof mundo>;
const ZONA = 'VE-MER-ELVIGIA';
let n = 0;
beforeEach(() => {
  pueden.clear();
  consultados.length = 0;
});

/** Identidad aprobada, sin celular para avisos, nunca conectado y con la moto guardada sin foto. */
async function conductor(m: M, identidad = 'aprobado') {
  const c = await m.cuenta('repartidor', 'Conductor de Ejemplo');
  const poner = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  await poner(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, 'El Vigía', 'VE', 'VES', 'America/Caracas', 8.6, -71.65, 20, 1)",
    ZONA,
  );
  await poner(
    `INSERT INTO repartidores (usuario_id, conectado, zona_id) VALUES (?, 0, ?)
     ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
    c.id,
    ZONA,
  );
  await poner(
    `INSERT INTO kyc (usuario_id, estado, enviado_en) VALUES (?, ?, datetime('now', '-3 days'))
     ON CONFLICT(usuario_id) DO UPDATE SET estado = excluded.estado`,
    c.id,
    identidad,
  );
  await poner(
    `INSERT INTO vehiculos (id, conductor_id, tipo, placa, placa_estado, estado, creado_en)
     VALUES (?, ?, 'moto', ?, 'L', 'registrado', datetime('now', '-3 days'))`,
    `veh-${c.id}`,
    c.id,
    `AB${++n}CD`,
  );
  return c.id;
}

const hora = (h: number) => new Date(Date.UTC(2026, 11, 26, h, 20));
/** La vuelta de las :20 de esa hora: detecta y guarda. */
const vuelta = async (m: M, h: number) =>
  revisarCuentasTrabadas(undefined, m.DB, await detectarTrabadas(m.DB, undefined, hora(h)));
const abiertos = async (m: M, id: string) =>
  (
    await m.DB.prepare(
      'SELECT motivo FROM cuentas_trabadas WHERE conductor_id = ? AND resuelta_en IS NULL ORDER BY motivo',
    )
      .bind(id)
      .all<{ motivo: string }>()
  ).results.map((f) => f.motivo);
const caso = (m: M, id: string) =>
  m.DB.prepare(
    'SELECT estado, porque, avisos, causa FROM trabadas_seguimiento WHERE conductor_id = ? AND cerrado_en IS NULL',
  )
    .bind(id)
    .first();
async function menu(m: M, token: string) {
  const r = await m.llamar('GET', '/datos/panel/avisos', undefined, token);
  return (
    (r.datos.menu as { clave: string; cantidad: number }[]).find(
      (x) => x.clave === 'stuck-accounts',
    )?.cantidad ?? 0
  );
}
/** Una hora en la que a este conductor NO le toca la regla cara. */
const fueraDeTurno = (id: string) => (tandaDeConductor(id) + 1) % TANDAS_REGLA_TRABADAS;

describe('C-TRABADAS-FOTO-Y-OTRO · quien está por la foto no se da por «puede trabajar»', () => {
  it('sin poder trabajar, a ninguna hora gana «sin avisos» ni «nunca se ha conectado»', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const id = await conductor(m);
    for (let h = 0; h < TANDAS_REGLA_TRABADAS * 2; h++) {
      await vuelta(m, h);
      expect(await abiertos(m, id), `a las ${h}`).toEqual(['vehiculo_sin_fotos']);
    }
  });

  it('los que ya quedaron con motivos falsos se arreglan en la vuelta siguiente y dejan de contar en el menú, sin escribirles', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const id = await conductor(m);
    const h = fueraDeTurno(id);
    await vuelta(m, h);
    await seguirTrabadas(undefined, m.DB);
    for (const motivo of ['sin_avisos', 'nunca_conectado'])
      await m.DB.prepare(
        "INSERT OR IGNORE INTO cuentas_trabadas (id, conductor_id, motivo, desde) VALUES (?, ?, ?, datetime('now'))",
      )
        .bind(`falso-${motivo}`, id, motivo)
        .run();
    expect(await menu(m, admin.token)).toBe(1);
    // Antes de la vuelta que lo aclara, el caso no se mueve: escribirle sería decirle algo falso.
    await seguirTrabadas(undefined, m.DB);
    expect(await caso(m, id)).toMatchObject({ estado: 'necesita_persona', porque: null });
    await vuelta(m, h);
    await seguirTrabadas(undefined, m.DB);
    expect(await abiertos(m, id)).toEqual(['vehiculo_sin_fotos']);
    expect(await caso(m, id)).toMatchObject({ estado: 'necesita_persona', avisos: 0 });
    expect(await menu(m, admin.token)).toBe(0);
  });

  it('cuando ya puede trabajar, el motivo de la foto se cierra solo en su tanda y su caso vuelve a la fila de avisos', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const id = await conductor(m);
    await vuelta(m, tandaDeConductor(id));
    await seguirTrabadas(undefined, m.DB);
    expect(await caso(m, id)).toMatchObject({ estado: 'necesita_persona', porque: null });
    pueden.add(id);
    for (let h = 0; h < TANDAS_REGLA_TRABADAS; h++) await vuelta(m, h);
    expect(await abiertos(m, id)).toEqual(['nunca_conectado', 'sin_avisos']);
    expect(await menu(m, admin.token)).toBe(1);
    await seguirTrabadas(undefined, m.DB);
    expect(await caso(m, id)).toMatchObject({
      estado: 'en_espera',
      porque: null,
      avisos: 0,
      causa: 'nunca_conectado',
    });
    expect(await menu(m, admin.token)).toBe(0);
  });

  it('presupuesto: a los de la foto la regla cara se les pasa por tandas, y sin cambios no se escribe nada', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const ids: string[] = [];
    for (let i = 0; i < 24; i++) ids.push(await conductor(m));
    // Sin la identidad aprobada: ya está en la lista por la foto y nunca se le pide la regla cara.
    const sinAprobar = await conductor(m, 'pendiente');
    await vuelta(m, 0);
    await seguirTrabadas(undefined, m.DB);
    expect(await abiertos(m, sinAprobar)).toEqual(['vehiculo_sin_fotos']);
    const cambios = async () =>
      (await m.DB.prepare('SELECT total_changes() AS n').first<{ n: number }>())?.n;
    const antes = await cambios();
    const repasados = new Set<string>();
    for (let h = 0; h < TANDAS_REGLA_TRABADAS; h++) {
      consultados.length = 0;
      await vuelta(m, h);
      await seguirTrabadas(undefined, m.DB);
      // Solo los de la tanda de esa hora, una vez cada uno.
      expect([...consultados].sort(), `a las ${h}`).toEqual(
        ids.filter((id) => tandaDeConductor(id) === h).sort(),
      );
      for (const id of consultados) repasados.add(id);
    }
    expect(repasados.size).toBe(ids.length);
    expect(repasados.has(sinAprobar)).toBe(false);
    expect(await abiertos(m, sinAprobar)).toEqual(['vehiculo_sin_fotos']);
    expect(await cambios()).toBe(antes);
  });
});
