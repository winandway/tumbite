import { it, expect, describe, vi, afterEach } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { vigenteEspecial } from './tarifasEspeciales';
const admin = '/datos/admin/tarifas-especiales',
  local = '/datos/gerente-zona/tarifas-especiales';
async function escenario(
  flags: Record<string, string> = {
    TARIFAS_ESPECIALES_NACIONAL: '1',
    TARIFAS_ESPECIALES_ZONA: '1',
  },
) {
  const m = mundo(flags, { host: 'staging.tumbite.com' });
  const a = await m.cuenta('admin', 'Soporte Divoox');
  const g = await m.cuenta('repartidor', 'Gerente Ejemplo');
  const zona = 'US-FL-MIAMI';
  await m.DB.prepare(
    "INSERT INTO zonas(id,pais,nombre,zona_horaria,lat,lng,activa) VALUES ('US-CA-TEST','US','Costa oeste','America/Los_Angeles',34,-118,1)",
  ).run();
  const r = await m.llamar(
    'POST',
    '/datos/admin/gerentes-zona',
    { usuarioId: g.id, zonaId: zona },
    a.token,
  );
  expect(r.estado).toBe(201);
  const tarifa = { zona, porcentaje: 35, desde: '2099-12-24T11:00', hasta: '2099-12-24T18:00' };
  const crear = (c: object) => m.llamar('POST', local, c, g.token);
  const ver = async (hora: string, z = zona) =>
    (await vigenteEspecial(m.DB, z, new Date(hora)))?.porcentaje ?? 0;
  return { m, a, g, tarifa, crear, ver };
}
afterEach(() => {
  vi.restoreAllMocks();
});
describe('Tarifas especiales', () => {
  it('24 y 25 de diciembre de 2026 en Venezuela, sin activación anticipada', async () => {
    const { m, a } = await escenario();
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-22T12:00Z'));
    await m.DB.prepare(
      "INSERT INTO zonas(id,pais,nombre,zona_horaria,lat,lng,activa) VALUES ('VE-TEST','VE','Zona de prueba','America/Caracas',8,-71,1)",
    ).run();
    const ordenes: [[string, string, number], [string, string, number], [string, string, number]] =
      [
        ['24T11:00', '24T18:00', 35],
        ['24T18:00', '25T00:00', 70],
        ['25T00:00', '26T00:00', 30],
      ];
    for (const [desde, hasta, porcentaje] of ordenes) {
      const r = await m.llamar(
        'POST',
        admin,
        { pais: 'VE', porcentaje, desde: '2026-12-' + desde, hasta: '2026-12-' + hasta },
        a.token,
      );
      expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    }
    const valor = async (h: string) =>
      (await vigenteEspecial(m.DB, 'VE-TEST', new Date('2026-12-' + h + '-04:00')))?.porcentaje ??
      0;
    expect(await valor('24T10:59')).toBe(0);
    expect(await valor('24T11:00')).toBe(35);
    expect(await valor('24T18:00')).toBe(70);
    expect(await valor('25T00:00')).toBe(30);
    expect(await valor('26T00:00')).toBe(0);
  });

  it('Navidad local con franjas consecutivas y fin exclusivo', async () => {
    const { tarifa, crear, ver, m, g } = await escenario();
    const r = await crear(tarifa);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(
      (await crear({ ...tarifa, porcentaje: 70, desde: tarifa.hasta, hasta: '2099-12-25T00:00' }))
        .estado,
    ).toBe(201);
    expect(
      (
        await crear({
          ...tarifa,
          porcentaje: 30,
          desde: '2099-12-25T00:00',
          hasta: '2099-12-26T00:00',
        })
      ).estado,
    ).toBe(201);
    expect(await ver('2099-12-24T15:59Z')).toBe(0);
    expect(await ver('2099-12-24T16:00Z')).toBe(35);
    expect(await ver('2099-12-24T23:00Z')).toBe(70);
    expect(await ver('2099-12-25T05:00Z')).toBe(30);
    expect(await ver('2099-12-26T05:00Z')).toBe(0);
    const lista = await m.llamar('GET', local, undefined, g.token);
    expect(lista.datos.historial).toHaveLength(3);
    expect((await m.llamar('POST', local + '/cancelar', { id: r.datos.id }, g.token)).estado).toBe(
      200,
    );
    expect(await ver('2099-12-24T16:00Z')).toBe(0);
  });
  it('impide aumentos fuera de la zona y no deja una orden nacional a medias', async () => {
    const { tarifa, crear, m, a, g, ver } = await escenario();
    expect((await crear({ ...tarifa, zona: 'US-CA-TEST' })).estado).toBe(403);
    for (const porcentaje of [0, -1, 101, 10.5])
      expect((await crear({ ...tarifa, porcentaje })).estado).toBeGreaterThanOrEqual(400);
    expect((await crear({ ...tarifa, hasta: tarifa.desde })).estado).toBe(422);
    expect((await crear(tarifa)).estado).toBe(201);
    const pais = { pais: 'US', porcentaje: 100, desde: tarifa.desde, hasta: tarifa.hasta };
    expect((await m.llamar('POST', admin, pais, g.token)).estado).toBe(403);
    expect((await m.llamar('POST', admin, pais, a.token)).estado).toBe(409);
    expect(await ver('2099-12-24T19:00Z', 'US-CA-TEST')).toBe(0);
  });
  it('Año Nuevo por país con dos husos, sin que el gerente pueda anularlo', async () => {
    const { m, a, g, ver } = await escenario();
    const r = await m.llamar(
      'POST',
      admin,
      { pais: 'US', porcentaje: 100, desde: '2099-12-31T22:00', hasta: '2100-01-01T03:00' },
      a.token,
    );
    expect(r.estado).toBe(201);
    expect((await m.llamar('POST', local + '/cancelar', { id: r.datos.id }, g.token)).estado).toBe(
      409,
    );
    expect(await ver('2100-01-01T03:00Z')).toBe(100);
    expect(await ver('2100-01-01T03:00Z', 'US-CA-TEST')).toBe(0);
    expect(await ver('2100-01-01T06:00Z', 'US-CA-TEST')).toBe(100);
    expect(await ver('2100-01-01T08:00Z')).toBe(0);
  });
});

it('sin habilitación se puede consultar, pero ni un gerente ni el administrador programan aumentos', async () => {
  const { m, a, g, crear, tarifa } = await escenario({});
  const nacional = { pais: 'US', porcentaje: 35, hasta: tarifa.hasta };
  expect((await crear(tarifa)).estado).toBe(403);
  expect((await m.llamar('POST', admin, nacional, a.token)).estado).toBe(403);
  for (const [url, token] of [
    [local, g.token],
    [admin, a.token],
  ] as const) {
    const r = await m.llamar('GET', url, undefined, token);
    expect(r.datos).toMatchObject({ puedeProgramar: false, historial: [] });
  }
});
it('habilitar al administrador no habilita a los gerentes', async () => {
  const { m, a, crear, tarifa } = await escenario({ TARIFAS_ESPECIALES_NACIONAL: '1' });
  expect((await crear(tarifa)).estado).toBe(403);
  expect(
    (await m.llamar('POST', admin, { pais: 'US', porcentaje: 35, hasta: tarifa.hasta }, a.token))
      .estado,
  ).toBe(201);
});
