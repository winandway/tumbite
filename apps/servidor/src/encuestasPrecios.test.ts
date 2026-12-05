import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';

const ZONA = 'US-FL-MIAMI';
const PUNTO = { lat: 25.79, lng: -80.13 };
const TARIFA = { base: 150, porKm: 60, porMinuto: 12, minimo: 400 };

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const equipo = (metodo: string, ruta: string, cuerpo?: object) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  for (const servicio of ['moto', 'carro']) {
    await equipo('PUT', `/datos/admin/servicios/${servicio}`, { estado: 'disponible' });
    await equipo('PUT', `/datos/admin/servicios/${servicio}/zonas/${ZONA}`, {
      estado: 'disponible',
    });
    const r = await equipo('POST', '/datos/admin/viajes/tarifas', {
      servicio,
      zona: ZONA,
      tarifa: TARIFA,
      motivo: 'Tarifa de prueba',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  }
  const gerente = await m.cuenta('repartidor', 'Gerente Ejemplo');
  const g = await equipo('POST', '/datos/admin/gerentes-zona', {
    usuarioId: gerente.id,
    zonaId: ZONA,
  });
  expect(g.estado, JSON.stringify(g.datos)).toBe(201);
  return { m, gerente };
}

type Fila = { id: string; aFavor: number; enContra: number; sugierenMoto: number | null };

describe('C-TABULADOR-ENCUESTA · el Gerente pone, el equipo vota, el Gerente aprueba', () => {
  it('sin aprobar no se cobra nada; al aprobar, la ruta y su precio quedan en la app', async () => {
    const { m, gerente } = await escenario();
    const creada = await m.llamar(
      'POST',
      '/datos/gerente-zona/tabulador/encuestas',
      {
        zona: ZONA,
        filas: [
          { lugar: 'Sector Encuesta', grupo: 'Prueba', moto: 500, carro: 900, ...PUNTO },
          { lugar: 'Sector Sin Punto', moto: 600, carro: 950 },
        ],
      },
      gerente.token,
    );
    expect(creada.estado, JSON.stringify(creada.datos)).toBe(201);
    const token = creada.datos.encuesta.token as string;
    const publica = await m.llamar('GET', `/datos/tabulador/encuesta/${token}`);
    expect(publica.estado).toBe(200);
    expect(publica.datos.filas).toHaveLength(2);
    const fila = publica.datos.filas.find(
      (f: { lugar: string }) => f.lugar === 'Sector Encuesta',
    ) as { id: string };
    const antes = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM rutas_precio_zona WHERE zona_id = ? AND hasta_nombre LIKE 'Sector %'",
    )
      .bind(ZONA)
      .first<{ n: number }>();
    expect(antes?.n).toBe(0);

    const voto = await m.llamar('POST', `/datos/tabulador/encuesta/${token}/votos`, {
      nombre: 'Votante Uno',
      telefono: '0414-111-2233',
      votos: [{ fila: fila.id, deAcuerdo: false, sugeridoMoto: 450, sugeridoCarro: 800 }],
    });
    expect(voto.estado, JSON.stringify(voto.datos)).toBe(200);

    const detalle = await m.llamar(
      'GET',
      `/datos/gerente-zona/tabulador/encuestas/${creada.datos.encuesta.id}`,
      undefined,
      gerente.token,
    );
    expect(detalle.estado).toBe(200);
    const f = (detalle.datos.filas as Fila[]).find((x) => x.id === fila.id)!;
    expect(f).toMatchObject({ aFavor: 0, enContra: 1, sugierenMoto: 450, sugierenCarro: 800 });

    const aprob = await m.llamar(
      'POST',
      `/datos/gerente-zona/tabulador/encuestas/${creada.datos.encuesta.id}/aprobar`,
      {},
      gerente.token,
    );
    expect(aprob.estado, JSON.stringify(aprob.datos)).toBe(200);
    expect(aprob.datos).toMatchObject({ aplicadas: 1, sinPunto: 1, faltan: 1 });
    const rutas = await m.DB.prepare(
      "SELECT servicio_id, precio, revisar FROM rutas_precio_zona WHERE zona_id = ? AND hasta_nombre = 'Sector Encuesta' ORDER BY servicio_id",
    )
      .bind(ZONA)
      .all<{ servicio_id: string; precio: number; revisar: number }>();
    expect(rutas.results).toEqual([
      { servicio_id: 'carro', precio: 900, revisar: 0 },
      { servicio_id: 'moto', precio: 500, revisar: 0 },
    ]);
  });

  it('el enlace de votar no cambia precios y solo vota gente de la encuesta', async () => {
    const { m, gerente } = await escenario();
    const creada = await m.llamar(
      'POST',
      '/datos/gerente-zona/tabulador/encuestas',
      { zona: ZONA, filas: [{ lugar: 'Sector Voto', moto: 500, carro: 900, ...PUNTO }] },
      gerente.token,
    );
    const token = creada.datos.encuesta.token as string;
    const otro = await m.llamar('POST', `/datos/tabulador/encuesta/${token}/votos`, {
      nombre: 'Ajeno',
      telefono: '0414-000-0000',
      votos: [{ fila: '00000000-0000-0000-0000-000000000000', deAcuerdo: true }],
    });
    expect(otro.estado).toBe(200);
    expect(otro.datos.guardados).toBe(0);
    const noExiste = await m.llamar('GET', '/datos/tabulador/encuesta/NoExiste12345');
    expect(noExiste.estado).toBe(404);
  });
});
