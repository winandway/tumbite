import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { expect, it } from 'vitest';
import { crearBasePruebas } from '../pruebas/d1';
import { sha256 } from '../cripto';
import { destinoEnsayo, validarOrigenEnsayo } from './internacional';
import { esquemaVisitas, pasaportePiloto, visitasPiloto } from './pasaporte';

const sql = readFileSync(
  new URL('../../../../scripts/celdas/global-pruebas.sql', import.meta.url),
  'utf8',
);
async function preparar(pais: 'VE' | 'CO' = 'VE') {
  const global = crearBasePruebas(':memory:');
  const local = crearBasePruebas(':memory:');
  await global.exec(sql);
  await local.exec(esquemaVisitas);
  const ref = await sha256(crypto.randomUUID());
  const identidad = crypto.randomUUID();
  const destino: 'VE' | 'CO' = pais === 'VE' ? 'CO' : 'VE';
  const residencia = pais === 'VE' ? 'VE-CAR' : 'CO-MAG';
  const region = destino === 'VE' ? 'VE-CAR' : 'CO-MAG';
  const vence = Date.now() + 3600000;
  await global.batch([
    global
      .prepare("INSERT INTO piloto_directorio(identidad,pais,usuario) VALUES(?,?,'origen')")
      .bind(identidad, pais),
    global.prepare('INSERT INTO piloto_residencias VALUES(?,?)').bind(identidad, residencia),
    global
      .prepare(
        'INSERT INTO piloto_sesiones_origen(referencia,identidad,revision,vence) VALUES(?,?,1,?)',
      )
      .bind(ref, identidad, vence),
  ]);
  const validar = validarOrigenEnsayo(global);
  const flujo = pasaportePiloto(global, validar);
  const visitas = visitasPiloto(global, local, destino, validar);
  const activar = () =>
    global.prepare('UPDATE piloto_servicios SET activo=1 WHERE pais=?').bind(destino).run();
  const abrir = async () => visitas.abrir(await flujo.emitir(ref, destino));
  return {
    global,
    ref,
    identidad,
    destino,
    region,
    residencia,
    vence,
    validar,
    flujo,
    visitas,
    activar,
    abrir,
  };
}

it('revierte el esquema completo en una transacción SQLite local', async () => {
  const db = crearBasePruebas(':memory:');
  await db.exec('BEGIN;' + sql + 'ROLLBACK;');
  expect(
    await db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name LIKE 'piloto_%'").first('n'),
  ).toBe(0);
});
it('reaplica v1 sin duplicar ni reactivar servicios y verifica relaciones', async () => {
  const { global, ref, activar, validar, vence } = await preparar();
  expect(await validar(ref)).toBeNull();
  await activar();
  await global.exec(sql);
  expect(await global.prepare('SELECT COUNT(*) n FROM piloto_versiones').first('n')).toBe(1);
  expect(
    await global.prepare('SELECT COUNT(*) n FROM piloto_servicios WHERE activo=1').first('n'),
  ).toBe(2);
  expect(await global.prepare('PRAGMA integrity_check').first('integrity_check')).toBe('ok');
  expect(await global.prepare('PRAGMA foreign_key_check').first()).toBeNull();
  await expect(
    global.exec("INSERT INTO piloto_residencias VALUES('ausente','VE-CAR')"),
  ).rejects.toThrow();
  expect(await validar(ref)).toMatchObject({ pais: 'VE', revision: 1 });
  expect(await validarOrigenEnsayo(global, () => vence)(ref)).toBeNull();
  expect(await validar('')).toBeNull();
  await global.exec("INSERT INTO piloto_versiones VALUES(2,'divoox-global-pruebas')");
  expect(await validar(ref)).toBeNull();
});
it.each(['VE', 'CO'] as const)(
  'residente %s, visita temporal simultánea y retorno',
  async (pais) => {
    const { global, ref, identidad, destino, region, residencia, visitas, activar, abrir } =
      await preparar(pais);
    // Simulación de validación de sesión nacional, independiente del otro país.
    const origen = crearBasePruebas(':memory:');
    await origen.exec('CREATE TABLE nacional(ref TEXT PRIMARY KEY, identidad TEXT NOT NULL)');
    await origen.prepare('INSERT INTO nacional VALUES(?,?)').bind(ref, identidad).run();
    const enCasa = destinoEnsayo(
      pais,
      async (token) => {
        const id = await origen
          .prepare('SELECT identidad FROM nacional WHERE ref=?')
          .bind(token)
          .first<string>('identidad');
        if (!id) throw Error();
        return { globalId: id, paisServicio: pais, rol: 'cliente' };
      },
      async () => true,
      true,
    );
    const visitante = destinoEnsayo(destino, visitas.consultar, async () => true, true);
    const antes = await enCasa(ref, residencia);
    expect(antes.moneda).toBe(pais === 'VE' ? 'USD' : 'COP');
    await expect(abrir()).rejects.toThrow();
    await activar();
    const [a, b] = await Promise.all([abrir(), abrir()]);
    expect(a).not.toBe(b);
    const visita = await visitante(a, region);
    expect(visita).toEqual({
      globalId: identidad,
      paisServicio: destino,
      territorio: region,
      moneda: destino === 'VE' ? 'USD' : 'COP',
      comercial: false,
    });
    await visitas.cerrar(a);
    await expect(visitante(a, region)).rejects.toThrow();
    expect(await visitante(b, region)).toEqual(visita);
    await visitas.cerrar(b);
    await global.exec('UPDATE piloto_servicios SET activo=0');
    expect(await enCasa(ref, residencia)).toEqual(antes);
    expect(
      await global.prepare('SELECT territorio FROM piloto_residencias').first('territorio'),
    ).toBe(residencia);
  },
);
it('cambio explícito de residencia conserva identidad y revoca visitas sin repetir la decisión', async () => {
  const { global, ref, identidad, validar, visitas, activar, abrir } = await preparar();
  await activar();
  const token = await abrir();
  const cambio = (revision: number) =>
    global
      .prepare("INSERT INTO piloto_cambios_aprobados VALUES('ensayo',?,?,'CO-MAG','destino')")
      .bind(identidad, revision)
      .run();
  await expect(cambio(2)).rejects.toThrow();
  expect(await validar(ref)).not.toBeNull();
  await cambio(1);
  await expect(cambio(1)).rejects.toThrow();
  expect(await validar(ref)).toBeNull();
  await expect(visitas.consultar(token)).rejects.toThrow();
  expect(
    await global
      .prepare(
        'SELECT identidad,pais,territorio,revision FROM piloto_directorio JOIN piloto_residencias USING(identidad)',
      )
      .first(),
  ).toEqual({ identidad, pais: 'CO', territorio: 'CO-MAG', revision: 2 });
});
it.each([
  'UPDATE piloto_directorio SET activo=0',
  'UPDATE piloto_directorio SET activo=0; UPDATE piloto_directorio SET activo=1',
  'UPDATE piloto_sesiones_origen SET revocada=1',
  'UPDATE piloto_servicios SET activo=0',
])('deniega al cambiar el estado en Global · %s', async (sql) => {
  const { global, visitas, activar, abrir } = await preparar();
  await activar();
  const token = await abrir();
  await global.exec(sql);
  await expect(visitas.consultar(token)).rejects.toThrow();
});
it('rechaza país, región y servicio incorrectos, desconexión y revocación en curso', async () => {
  const { global, visitas, activar, abrir } = await preparar('CO');
  await activar();
  const token = await abrir();
  const servicio = (zona: () => Promise<boolean>, activo?: boolean) =>
    destinoEnsayo('VE', visitas.consultar, zona, activo);
  expect(() => destinoEnsayo('US' as 'VE', visitas.consultar, async () => true)).toThrow();
  await expect(servicio(async () => true)(token, 'VE-CAR')).rejects.toThrow();
  await expect(servicio(async () => true, true)(token, 'CO-MAG')).rejects.toThrow();
  await expect(servicio(async () => true, true)('', 'VE-CAR')).rejects.toThrow();
  await expect(
    destinoEnsayo('CO', visitas.consultar, async () => true, true)(token, 'CO-MAG'),
  ).rejects.toThrow();
  await expect(servicio(async () => false, true)(token, 'VE-CAR')).rejects.toThrow();
  await expect(
    servicio(async () => {
      throw Error('desconexión');
    }, true)(token, 'VE-CAR'),
  ).rejects.toThrow('Operación de ensayo no disponible');
  await expect(
    servicio(async () => {
      await global.exec('UPDATE piloto_sesiones_origen SET revocada=1');
      return true;
    }, true)(token, 'VE-CAR'),
  ).rejects.toThrow();
});
it('deniega si cambia la identidad entre la lectura y la respuesta regional', async () => {
  let intento = 0;
  const resolver = destinoEnsayo(
    'VE',
    async () => ({ globalId: String(++intento), paisServicio: 'VE', rol: 'cliente' }),
    async () => true,
    true,
  );
  await expect(resolver('sintetico', 'VE-CAR')).rejects.toThrow();
});
