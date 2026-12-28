import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { AJUSTES_MOTOR_DE_FABRICA, usaMotorNativo, type AjustesMotor } from './motorRastreo';

/**
 * C-RASTREO-NATIVO (28 dic 2026; todos los países · servidor). El interruptor del motor nativo de Driver:
 * apagado de fábrica, y encendible por lista de conductores o de zonas, sin publicar.
 */
const RUTA = '/datos/repartidor/motor-rastreo';
const ADMIN = '/datos/admin/motor-rastreo';

async function mesa() {
  const m = mundo();
  const rep = await m.cuenta('repartidor', 'Repartidor Prueba');
  const admin = await m.cuenta('admin', 'Soporte Prueba');
  const zona = async (id: string) =>
    (
      await m.DB.prepare('SELECT zona_id FROM repartidores WHERE usuario_id = ?')
        .bind(id)
        .first<{ zona_id: string | null }>()
    )?.zona_id ?? null;
  const poner = (a: Partial<AjustesMotor>) =>
    m.llamar('PUT', ADMIN, { ...AJUSTES_MOTOR_DE_FABRICA, ...a }, admin.token);
  const pregunta = async (token = rep.token) => m.llamar('GET', RUTA, undefined, token);
  return { m, rep, admin, zona, poner, pregunta };
}

describe('C-RASTREO-NATIVO · la regla del interruptor', () => {
  const quien = { conductorId: 'conductor-1', zonaId: 'zona-1' };
  it('de fábrica está apagado', () => {
    expect(AJUSTES_MOTOR_DE_FABRICA.modo).toBe('apagado');
    expect(usaMotorNativo(AJUSTES_MOTOR_DE_FABRICA, quien)).toBe(false);
  });
  it('apagado gana aunque el conductor y su zona estén en las listas', () => {
    expect(
      usaMotorNativo({ modo: 'apagado', conductores: ['conductor-1'], zonas: ['zona-1'] }, quien),
    ).toBe(false);
  });
  it('por lista: entra el conductor nombrado o el de una zona nombrada; nadie más', () => {
    const a: AjustesMotor = { modo: 'listas', conductores: ['conductor-1'], zonas: ['zona-9'] };
    expect(usaMotorNativo(a, quien)).toBe(true);
    expect(usaMotorNativo(a, { conductorId: 'conductor-2', zonaId: 'zona-9' })).toBe(true);
    expect(usaMotorNativo(a, { conductorId: 'conductor-2', zonaId: 'zona-1' })).toBe(false);
    expect(usaMotorNativo(a, { conductorId: 'conductor-2', zonaId: null })).toBe(false);
  });
  it('las listas vacías no encienden a nadie', () => {
    expect(usaMotorNativo({ modo: 'listas', conductores: [], zonas: [] }, quien)).toBe(false);
  });
});

describe('C-RASTREO-NATIVO · la ruta que pregunta Driver', () => {
  it('sin nada guardado contesta que no', async () => {
    const { pregunta } = await mesa();
    const r = await pregunta();
    expect(r.estado).toBe(200);
    expect(r.datos).toEqual({ nativo: false });
  });

  it('con el conductor en la lista contesta que sí, y a otro conductor que no', async () => {
    const { m, rep, poner, pregunta } = await mesa();
    expect((await poner({ modo: 'listas', conductores: [rep.id] })).estado).toBe(200);
    expect((await pregunta()).datos).toEqual({ nativo: true });
    const otro = await m.cuenta('repartidor', 'Otro Repartidor');
    expect((await pregunta(otro.token)).datos).toEqual({ nativo: false });
  });

  it('con su zona en la lista contesta que sí; al apagar, que no, sin borrar las listas', async () => {
    const { m, rep, zona, poner, pregunta } = await mesa();
    // La ficha del conductor nace con su primera pregunta; se le pone una zona que existe.
    await m.llamar('GET', '/datos/repartidor/estado', undefined, rep.token);
    const z =
      (await zona(rep.id)) ??
      (await m.DB.prepare('SELECT id FROM zonas LIMIT 1').first<{ id: string }>())!.id;
    await m.DB.prepare('UPDATE repartidores SET zona_id = ? WHERE usuario_id = ?')
      .bind(z, rep.id)
      .run();
    expect(await zona(rep.id)).toBe(z);
    await poner({ modo: 'listas', zonas: [z] });
    expect((await pregunta()).datos).toEqual({ nativo: true });
    await poner({ modo: 'apagado', zonas: [z] });
    expect((await pregunta()).datos).toEqual({ nativo: false });
  });

  it('lo guardado ilegible vale como apagado', async () => {
    const { m, pregunta } = await mesa();
    await m.DB.prepare(
      "INSERT INTO config (clave, valor) VALUES ('motor_rastreo_nativo', 'no es json')",
    ).run();
    expect((await pregunta()).datos).toEqual({ nativo: false });
  });

  it('sin sesión no entra, y un cliente tampoco', async () => {
    const { m, pregunta } = await mesa();
    expect((await m.llamar('GET', RUTA)).estado).toBe(401);
    const cliente = await m.cuenta('cliente', 'Cliente Prueba');
    expect((await pregunta(cliente.token)).estado).toBe(403);
  });

  it('presupuesto: una sola consulta a la base, y ninguna escritura', async () => {
    const { m, rep } = await mesa();
    const sentencias: string[] = [];
    const base = m.DB as unknown as { prepare(sql: string): unknown };
    const original = base.prepare.bind(base);
    base.prepare = (sql: string) => {
      sentencias.push(sql);
      return original(sql);
    };
    const r = await m.llamar('GET', RUTA, undefined, rep.token);
    base.prepare = original;
    expect(r.estado).toBe(200);
    const propias = sentencias.filter((s) =>
      /motor_rastreo_nativo|zona_id FROM repartidores/.test(s),
    );
    expect(propias).toHaveLength(1);
    expect(sentencias.filter((s) => /^\s*(INSERT|UPDATE|DELETE)/i.test(s))).toHaveLength(0);
  });
});

describe('C-RASTREO-NATIVO · la escritura es del equipo', () => {
  it('el equipo lo lee y lo cambia, queda en la auditoría, y un conductor no puede', async () => {
    const { m, rep, admin, poner } = await mesa();
    expect((await m.llamar('GET', ADMIN, undefined, admin.token)).datos).toMatchObject({
      ajustes: AJUSTES_MOTOR_DE_FABRICA,
    });
    const r = await poner({ modo: 'listas', conductores: [rep.id, rep.id] });
    expect(r.datos).toMatchObject({
      ajustes: { modo: 'listas', conductores: [rep.id], zonas: [] },
    });
    const rastro = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'motor_rastreo_ajustes'",
    ).first<{ n: number }>();
    expect(rastro?.n).toBe(1);
    expect((await m.llamar('PUT', ADMIN, AJUSTES_MOTOR_DE_FABRICA, rep.token)).estado).toBe(403);
    expect((await m.llamar('GET', ADMIN, undefined, rep.token)).estado).toBe(403);
  });

  it('rechaza un modo que no existe y listas desmedidas', async () => {
    const { m, admin } = await mesa();
    const mal = await m.llamar(
      'PUT',
      ADMIN,
      { modo: 'todos', conductores: [], zonas: [] },
      admin.token,
    );
    expect(mal.estado).toBe(400);
    const largas = await m.llamar(
      'PUT',
      ADMIN,
      {
        modo: 'listas',
        conductores: Array.from({ length: 501 }, (_, i) => `conductor-${i}`),
        zonas: [],
      },
      admin.token,
    );
    expect(largas.estado).toBe(400);
  });
});
