import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * C-ENLACES-SIN-PRUEBAS-EN-PRODUCCION (30 nov 2026, todos los países): la compilación de tienda de las
 * tres apps no puede declarar el sitio de pruebas en sus enlaces (App Links de Android y Universal
 * Links del iPhone). Divoox Merchant 0.1.25 salió con staging.tumbite.com en su configuración y la
 * guardia de subida (C-FRANJA-SOLO-EN-PRUEBAS) la frenó. Las de pruebas sí lo llevan.
 */
const RAIZ = join(__dirname, '../../..');
const exigir = createRequire(__filename);
const PERFIL = process.env.EAS_BUILD_PROFILE;
const API = process.env.EXPO_PUBLIC_API_URL;

function configDe(app: string) {
  const ruta = join(RAIZ, 'apps', app, 'app.config.js');
  delete exigir.cache[exigir.resolve(ruta)];
  const base = JSON.parse(readFileSync(join(RAIZ, 'apps', app, 'app.json'), 'utf8')).expo;
  const hacer = exigir(ruta) as (o: { config: unknown }) => Record<string, unknown>;
  return JSON.stringify(hacer({ config: base }));
}

function reponer(clave: 'EAS_BUILD_PROFILE' | 'EXPO_PUBLIC_API_URL', valor: string | undefined) {
  if (typeof valor === 'string') process.env[clave] = valor;
  else delete process.env[clave];
}

afterEach(() => {
  reponer('EAS_BUILD_PROFILE', PERFIL);
  reponer('EXPO_PUBLIC_API_URL', API);
});

describe('C-ENLACES-SIN-PRUEBAS-EN-PRODUCCION', () => {
  for (const app of ['cliente', 'repartidor', 'restaurante']) {
    it(`${app}: la de tienda declara solo divoox.com; la de pruebas, también el sitio de pruebas`, () => {
      process.env.EAS_BUILD_PROFILE = 'production';
      process.env.EXPO_PUBLIC_API_URL = 'https://divoox.com';
      const tienda = configDe(app);
      expect(tienda).toContain('divoox.com');
      expect(tienda).not.toMatch(/staging\.tumbite/);
      process.env.EAS_BUILD_PROFILE = 'pruebas';
      process.env.EXPO_PUBLIC_API_URL = 'https://staging.tumbite.com';
      expect(configDe(app)).toMatch(/staging\.tumbite/);
    });
  }
});
