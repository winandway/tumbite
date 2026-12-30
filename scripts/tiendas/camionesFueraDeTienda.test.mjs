import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { configSinCamiones } from './guardia-nube.mjs';

const raiz = join(import.meta.dirname, '../..');

/** Lo que apps/repartidor/app.config.js le entrega a Expo con ese entorno. */
function configDeDriver(env) {
  const limpio = { ...process.env };
  delete limpio.DIVOOX_CAMIONES;
  delete limpio.EAS_BUILD_PROFILE;
  return spawnSync(
    process.execPath,
    [
      '-e',
      "const c=require('./app.config.js')({config:require('./app.json').expo});process.stdout.write(JSON.stringify(c))",
    ],
    { cwd: join(raiz, 'apps/repartidor'), env: { ...limpio, ...env }, encoding: 'utf8' },
  );
}

/** C-CAMIONES-FUERA-DE-TIENDA (28 dic 2026) — todos los países, Driver de Android. */
describe('C-CAMIONES-FUERA-DE-TIENDA · la variable llega al paquete', () => {
  it('DIVOOX_CAMIONES=0 llega como extra.camiones en falso, sin perder lo demás', () => {
    const normal = JSON.parse(configDeDriver({}).stdout);
    const sin = JSON.parse(configDeDriver({ DIVOOX_CAMIONES: '0' }).stdout);
    expect(sin).toEqual({ ...normal, extra: { ...normal.extra, camiones: false } });
    expect(configSinCamiones(JSON.stringify(sin))).toBe(true);
  });

  it('sin la variable, o con 1, no cambia nada, tampoco en la copia de pruebas', () => {
    for (const env of [{}, { DIVOOX_CAMIONES: '1' }, { EAS_BUILD_PROFILE: 'pruebas' }]) {
      const { stdout } = configDeDriver(env);
      expect(JSON.parse(stdout).extra ?? {}).not.toHaveProperty('camiones');
      expect(configSinCamiones(stdout)).toBe(false);
    }
  });

  it('un valor que no se entiende para la compilación en vez de salir con Camiones', () => {
    const r = configDeDriver({ DIVOOX_CAMIONES: 'no' });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('NO SE COMPILA');
  });
});
