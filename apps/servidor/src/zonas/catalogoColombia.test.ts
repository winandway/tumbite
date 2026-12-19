import { URL } from 'node:url';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { santaMarta as z } from '../../../../packages/compartido/src/pilotoSantaMarta';
import { mundo } from '../pruebas/ayuda';

const nacional = readFileSync(
  new URL('../../../../scripts/zonas/santa-marta/catalogo.sql', import.meta.url),
  'utf8',
);
const regional = readFileSync(
  new URL('../../../../scripts/zonas/santa-marta/magdalena.sql', import.meta.url),
  'utf8',
);
it('reconstruye dos bases vacías y resuelve país, departamento, ciudad y área sin duplicar', () => {
  const co = new DatabaseSync(':memory:'),
    mag = new DatabaseSync(':memory:');
  try {
    for (let i = 0; i < 2; i++) {
      co.exec(nacional);
      mag.exec(regional);
    }
    expect(
      co.prepare('SELECT tipo, count(*) n FROM piloto_regiones GROUP BY tipo ORDER BY tipo').all(),
    ).toEqual([
      { tipo: 'departamento', n: 32 },
      { tipo: 'distrito', n: 1 },
    ]);
    expect(
      co.prepare('SELECT codigo FROM piloto_regiones WHERE base_pruebas IS NOT NULL').all(),
    ).toEqual([{ codigo: '47' }]);
    const enlace = co
      .prepare(
        'SELECT r.nombre departamento,r.base_pruebas,c.zona,c.estado FROM piloto_regiones r JOIN piloto_ciudades c ON c.region=r.codigo WHERE c.divipola=?',
      )
      .get(z.divipola);
    expect(enlace).toEqual({
      departamento: z.departamento,
      base_pruebas: 'divoox-co-magdalena-pruebas',
      zona: z.id,
      estado: 'borrador',
    });
    const fila = mag.prepare('SELECT * FROM piloto_cobertura WHERE zona=?').get(z.id);
    expect(fila).toMatchObject({
      ciudad: z.nombre,
      estado: 'borrador',
      moneda: 'COP',
      horario: 'America/Bogota',
    });
    expect(JSON.parse(String(fila?.poligono))).toEqual(z.poligono);
    expect(co.prepare('PRAGMA integrity_check').get()?.integrity_check).toBe('ok');
    expect(mag.prepare('PRAGMA integrity_check').get()?.integrity_check).toBe('ok');
  } finally {
    co.close();
    mag.close();
  }
});
it('rechaza una ciudad en otro departamento, una región inexistente y una apertura por error', () => {
  const co = new DatabaseSync(':memory:');
  try {
    co.exec(nacional);
    expect(() => co.exec("UPDATE piloto_ciudades SET region='05' WHERE divipola='47001'")).toThrow(
      /CHECK/,
    );
    expect(() =>
      co.exec(
        "INSERT INTO piloto_ciudades VALUES ('00001','00','Prueba','inexistente','borrador')",
      ),
    ).toThrow(/FOREIGN KEY/);
    expect(() => co.exec("UPDATE piloto_ciudades SET estado='activa'")).toThrow(/CHECK/);
  } finally {
    co.close();
  }
});
it('una sesión local de otra base no concede acceso por sí sola en Colombia', async () => {
  const origen = mundo();
  const cliente = await origen.cuenta('cliente');
  const destino = mundo();
  await destino.cuenta('cliente');
  const res = await destino.llamar('GET', '/datos/cuentas/perfil', undefined, cliente.token);
  expect(res.estado).toBe(401);
});
