import { it, expect, describe, vi, afterEach } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { aplicarEspecial, vigenteEspecial } from './tarifasEspeciales';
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
    (await vigenteEspecial(m.DB, z, new Date(hora), 'moto'))?.porcentaje ?? 0;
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
      (await vigenteEspecial(m.DB, 'VE-TEST', new Date('2026-12-' + h + '-04:00'), 'moto'))
        ?.porcentaje ?? 0;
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

it('13 tramos nacionales VE · Caracas · solo Moto y Carro, sin apilar ni duplicar', async () => {
  const { m, a, g } = await escenario({ TARIFAS_ESPECIALES_NACIONAL: '1' });
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-22T21:05Z'));
  const tramos = [
    { pais: 'VE', porcentaje: 10, desde: '2026-12-24T12:00', hasta: '2026-12-24T13:00' },
    { pais: 'VE', porcentaje: 20, desde: '2026-12-24T13:00', hasta: '2026-12-24T14:00' },
    { pais: 'VE', porcentaje: 30, desde: '2026-12-24T14:00', hasta: '2026-12-24T15:00' },
    { pais: 'VE', porcentaje: 40, desde: '2026-12-24T15:00', hasta: '2026-12-24T16:00' },
    { pais: 'VE', porcentaje: 50, desde: '2026-12-24T16:00', hasta: '2026-12-24T17:00' },
    { pais: 'VE', porcentaje: 60, desde: '2026-12-24T17:00', hasta: '2026-12-24T18:00' },
    { pais: 'VE', porcentaje: 70, desde: '2026-12-24T18:00', hasta: '2026-12-25T00:00' },
    { pais: 'VE', porcentaje: 60, desde: '2026-12-25T00:00', hasta: '2026-12-25T01:00' },
    { pais: 'VE', porcentaje: 50, desde: '2026-12-25T01:00', hasta: '2026-12-25T02:00' },
    { pais: 'VE', porcentaje: 40, desde: '2026-12-25T02:00', hasta: '2026-12-25T03:00' },
    { pais: 'VE', porcentaje: 30, desde: '2026-12-25T03:00', hasta: '2026-12-25T22:00' },
    { pais: 'VE', porcentaje: 20, desde: '2026-12-25T22:00', hasta: '2026-12-25T23:00' },
    { pais: 'VE', porcentaje: 10, desde: '2026-12-25T23:00', hasta: '2026-12-26T00:00' },
  ];
  for (let i = 0; i < 38; i++) {
    const pais = i === 37 ? 'CO' : 'VE';
    await m.DB.prepare(
      'INSERT INTO zonas(id,pais,nombre,zona_horaria,lat,lng,activa) VALUES (?,?,?,?,8,-71,1)',
    )
      .bind('TEST-' + i, pais, 'Zona ' + i, pais === 'VE' ? 'America/Caracas' : 'America/Bogota')
      .run();
  }
  const crear = (d: (typeof tramos)[number]) => m.llamar('POST', admin, d, a.token);
  expect((await m.llamar('GET', local, undefined, g.token)).datos.puedeProgramar).toBe(false);
  const ids = new Set<string>();
  for (const t of tramos) {
    const r = await crear(t);
    expect(r.estado).toBe(201);
    expect(r.datos.zonas).toBe(37);
    ids.add(r.datos.id);
  }
  expect(ids.size).toBe(13);
  expect((await crear(tramos[0]!)).estado).toBe(409);
  const l = await m.llamar('GET', admin, undefined, a.token);
  expect(l.datos.historial).toHaveLength(13);
  expect(
    await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM tarifas_especiales WHERE pais='VE' AND nacional=1 AND inicio>?",
    )
      .bind(Date.now())
      .first('n'),
  ).toBe(481);
  const buscar = (ms: number, servicio: string, z = 0) =>
    vigenteEspecial(m.DB, 'TEST-' + z, new Date(ms), servicio);
  const momento = (s: string) => Date.parse(s + ':00-04:00');
  expect(await buscar(Date.now(), 'moto')).toBeNull();
  for (const [i, t] of tramos.entries()) {
    const inicio = momento(t.desde),
      fin = momento(t.hasta);
    const previo = tramos[i - 1]?.porcentaje ?? 0;
    const siguiente = tramos[i + 1]?.porcentaje ?? 0;
    for (const servicio of ['moto', 'carro']) {
      for (const [ms, pct] of [
        [inicio - 1, previo],
        [inicio, t.porcentaje],
        [fin - 1, t.porcentaje],
        [fin, siguiente],
      ] as const) {
        const e = await buscar(ms, servicio);
        expect(e?.porcentaje ?? 0).toBe(pct);
        if (e)
          expect(
            aplicarEspecial({ total: 500 } as Parameters<typeof aplicarEspecial>[0], e).total,
          ).toBe(500 + 5 * pct);
      }
      expect(await buscar(inicio, servicio, 37)).toBeNull();
    }
    for (const servicio of ['envios', 'carga', 'motocarga', 'motocarro'])
      expect(await buscar(inicio, servicio)).toBeNull();
  }
  for (const id of ids)
    expect((await m.llamar('POST', admin + '/cancelar', { id }, a.token)).estado).toBe(200);
  expect(await buscar(momento(tramos[0]!.desde), 'moto')).toBeNull();
}, 30000);
