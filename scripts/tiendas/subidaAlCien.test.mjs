import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * C-VERSION-SOLA (22 dic 2026, Richard: «eso es para las 3 aplicaciones… Después de 3 descargas debe
 * de forzar a todo el mundo»). La versión que ya usan tres personas pasa a ser la MÍNIMA de Driver,
 * Divoox y Merchant. Con un lanzamiento escalonado, Google Play todavía no se la ofrece al resto y
 * quedarían frente a la pantalla de actualizar sin nada que instalar: las tres salen al 100 %.
 */
const GUION = 'scripts/tiendas/publicar-google-play.mjs';

describe('C-VERSION-SOLA: la subida a Google Play es siempre al 100 %', () => {
  it('el guion no arma un lanzamiento escalonado', () => {
    const codigo = readFileSync(GUION, 'utf8');
    expect(codigo).not.toMatch(/userFraction/);
    expect(codigo).not.toMatch(/['"]inProgress['"]/);
    expect(codigo).toMatch(/status: 'completed'/);
  });

  it('con FRACCION se niega antes de tocar Google Play', () => {
    const r = spawnSync(
      process.execPath,
      [GUION, 'com.windoce.tumbite', 'no-existe.aab', '0.0.1'],
      {
        env: { ...process.env, FRACCION: '0.2', HOME: '/nonexistent-divoox' },
        encoding: 'utf8',
      },
    );
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/100 %/);
  });
});

describe('C-VERSION-SOLA: las tres apps esperan lo que está en curso antes de obligar', () => {
  const LAYOUTS = {
    'apps/cliente/src/app/_layout.tsx': 'cliente',
    'apps/cliente/src/app-viajes/_layout.tsx': 'cliente',
    'apps/restaurante/src/app/_layout.tsx': 'restaurante',
  };
  it.each(Object.entries(LAYOUTS))(
    '%s usa la pantalla que espera y el flujo de Google Play',
    (archivo, app) => {
      const codigo = readFileSync(archivo, 'utf8');
      expect(codigo).toContain(
        `<AvisoVersionQueEspera app="${app}" actualizarDentro={actualizarConPlay} />`,
      );
      expect(codigo).not.toMatch(/<AvisoVersion app=/);
      expect(codigo).toContain("from '@tumbite/actualizar-play'");
    },
  );
  it.each(['apps/cliente', 'apps/restaurante', 'apps/repartidor'])(
    '%s enlaza el módulo de actualizar dentro de la app',
    (app) => {
      const paquete = JSON.parse(readFileSync(`${app}/package.json`, 'utf8'));
      expect(paquete.dependencies['@tumbite/actualizar-play']).toBeTruthy();
    },
  );
});

describe('C-VERSION-SOLA: la pantalla que espera no bloquea mientras la sesión carga', () => {
  it('AvisoVersionQueEspera pregunta con la sesión cargada', () => {
    const codigo = readFileSync('packages/movil/src/AvisoVersion.tsx', 'utf8');
    expect(codigo).toMatch(
      /trabajoEnCursoSegunSesion\(\{ cargando, conUsuario: Boolean\(usuario\) \}/,
    );
  });
  it('Driver también pregunta con la sesión cargada', () => {
    const codigo = readFileSync('apps/repartidor/src/app/_layout.tsx', 'utf8');
    expect(codigo).toMatch(
      /trabajoEnCursoSegunSesion\(\{ cargando, conUsuario: Boolean\(usuario\) \}/,
    );
  });
});
