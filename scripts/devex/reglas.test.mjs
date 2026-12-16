// C-ARRANQUE-SESION y la regla «CÓMO SE TRABAJA SIN CUELLO DE BOTELLA»: lo que la sostiene vive en el
// repositorio, no en la memoria de una sesión. Si alguien quita una pieza, esta prueba se pone en rojo.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const leer = (r) => readFileSync(join(RAIZ, r), 'utf8');

describe('la regla sin cuello de botella está en el repositorio', () => {
  it('CLAUDE.md tiene la sección y nombra cada herramienta', () => {
    const t = leer('CLAUDE.md');
    expect(t).toContain('## CÓMO SE TRABAJA SIN CUELLO DE BOTELLA');
    for (const h of [
      'ganchos.mjs',
      'candados.mjs',
      'novedades.mjs',
      'instalar.mjs',
      'arranque.mjs',
      'copias.mjs',
      'eventos.mjs',
    ])
      expect(t).toContain(h);
  });
  it('cada herramienta y su candado existen', () => {
    for (const h of [
      'ganchos',
      'gancho',
      'candados',
      'novedades',
      'instalar',
      'arranque',
      'copias',
      'eventos',
      'estado-mac',
    ])
      expect(existsSync(join(RAIZ, 'scripts/devex', `${h}.mjs`)), h).toBe(true);
    for (const c of [
      'C-GANCHOS-CENTRALES',
      'C-CANDADOS-UN-ARCHIVO',
      'C-NOVEDADES-UN-ARCHIVO',
      'C-INSTALACION-PROPIA',
      'C-ARRANQUE-SESION',
      'C-ESTADO-MAC',
      'C-COPIAS-LIMPIEZA-EN-SECO',
      'C-MEDICION-DEVEX',
    ])
      expect(existsSync(join(RAIZ, 'docs/candados', `${c}.md`)), c).toBe(true);
  });
  it('la instalación nunca deja a husky pisar la ruta central', () => {
    expect(JSON.parse(leer('package.json')).scripts.prepare).toBe(
      'node scripts/devex/ganchos.mjs preparar',
    );
  });
  it('git une solo los dos índices generados', () => {
    const t = leer('.gitattributes');
    expect(t).toMatch(/^CANDADOS\.md merge=candados$/m);
    expect(t).toMatch(/^apps\/servidor\/src\/novedadesConductores\.ts merge=novedades$/m);
  });
  it('cada sesión corre el arranque al empezar', () => {
    const ajustes = JSON.parse(leer('.claude/settings.json'));
    const comandos = (ajustes.hooks?.SessionStart ?? [])
      .flatMap((h) => h.hooks ?? [])
      .map((h) => h.command);
    expect(comandos.some((c) => c.includes('scripts/devex/arranque.mjs'))).toBe(true);
  });
});
