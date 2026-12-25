import { describe, expect, it } from 'vitest';
import { caja, validarPoligono } from '@tumbite/compartido';
import {
  santaMarta as z,
  contextoSantaMarta,
} from '../../../../packages/compartido/src/pilotoSantaMarta';
import { mundo } from '../pruebas/ayuda';
import { cobertura } from '../territorio';

// Solo en la base temporal de mundo(). Nunca se ejecuta en una publicación.
async function ensayo() {
  const m = mundo();
  const cliente = await m.cuenta('cliente');
  const db = m.DB;
  const c = contextoSantaMarta(z.lat, z.lng);
  const b = caja(z.poligono);
  const preparar = () =>
    db.batch([
      db
        .prepare(
          'INSERT INTO zonas(id,nombre,pais,moneda,zona_horaria,lat,lng,radio_km,activa) VALUES (?,?,?,?,?,?,?,0,0) ON CONFLICT(id) DO NOTHING',
        )
        .bind(z.id, z.nombre, z.pais, c.moneda, c.zonaHoraria, z.lat, z.lng),
      db
        .prepare(
          "INSERT INTO areas(id,zona_id,nombre,estado,poligono,min_lat,max_lat,min_lng,max_lng) VALUES (?,?,?,'borrador',?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
        )
        .bind(
          z.areaId,
          z.id,
          z.nombre,
          JSON.stringify(z.poligono),
          b.minLat,
          b.maxLat,
          b.minLng,
          b.maxLng,
        ),
    ]);
  await preparar();
  return { m, db, cliente, preparar };
}

describe('Santa Marta · ensayo aislado', () => {
  it('usa la configuración colombiana sin ofrecer pedidos', () => {
    expect(validarPoligono(z.poligono)).toBeNull();
    expect(contextoSantaMarta(z.lat, z.lng)).toMatchObject({
      paisServicio: 'CO',
      moneda: 'COP',
      zonaHoraria: 'America/Bogota',
      prefijo: '57',
      dentroDelBorrador: true,
      aceptaPedidos: false,
    });
    expect(contextoSantaMarta(11.248, -74.214).dentroDelBorrador).toBe(true);
    expect(contextoSantaMarta(10.18, -68.0).dentroDelBorrador).toBe(false);
    expect(() => contextoSantaMarta(NaN, 0)).toThrow();
    expect(() => contextoSantaMarta(0, 0, [])).toThrow();
  });
  it('repetir el ensayo no duplica ni abre la zona', async () => {
    const { db, preparar } = await ensayo();
    await preparar();
    expect(
      await db
        .prepare(
          "SELECT COUNT(*) AS n FROM zonas z JOIN areas a ON z.id=a.zona_id WHERE z.id=? AND z.activa=0 AND a.estado='borrador'",
        )
        .bind(z.id)
        .first('n'),
    ).toBe(1);
    expect((await cobertura(db, z.lat, z.lng)).estado).not.toBe('dentro');
  });
  it('simula apertura, exclusión y pausa con el motor real de cobertura', async () => {
    const { db } = await ensayo();
    await db.prepare("UPDATE areas SET estado='activa' WHERE id=?").bind(z.areaId).run();
    expect((await cobertura(db, z.lat, z.lng)).estado).toBe('proximamente');
    await db.prepare('UPDATE zonas SET activa=1 WHERE id=?').bind(z.id).run();
    expect(await cobertura(db, z.lat, z.lng)).toMatchObject({
      estado: 'dentro',
      zona: { id: z.id, moneda: 'COP' },
    });
    expect((await cobertura(db, 11.2, -74.22)).estado).toBe('fuera');
    await db.prepare("UPDATE areas SET estado='pausada' WHERE id=?").bind(z.areaId).run();
    expect((await cobertura(db, z.lat, z.lng)).estado).toBe('pausada');
  });
  it('la consulta de cobertura conserva el perfil y la sesión en la misma base', async () => {
    const { db, m, cliente } = await ensayo();
    const perfil = () => m.llamar('GET', '/datos/cuentas/perfil', undefined, cliente.token);
    const antes = await perfil();
    expect(antes.estado).toBe(200);
    await cobertura(db, z.lat, z.lng);
    const despues = await perfil();
    expect(despues.estado).toBe(200);
    expect(despues.datos).toEqual(antes.datos);
  });
});

it('acepta el contorno de ensayo y rechaza puntos hacia fuera de cada lado', () => {
  let dentro = 0,
    fuera = 0;
  for (const [i, [x, y]] of z.poligono.entries()) {
    const [x2, y2] = z.poligono[(i + 1) % z.poligono.length]!;
    for (let k = 1; k < 100; k++) {
      const lng = x + ((x2 - x) * k) / 100,
        lat = y + ((y2 - y) * k) / 100;
      if (contextoSantaMarta(lat, lng).dentroDelBorrador) dentro++;
      if (
        !contextoSantaMarta(lat + (lat - z.lat) * 0.0001, lng + (lng - z.lng) * 0.0001)
          .dentroDelBorrador
      )
        fuera++;
    }
  }
  expect([dentro, fuera]).toEqual([594, 594]);
});
