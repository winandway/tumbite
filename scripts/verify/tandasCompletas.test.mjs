import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { revisarTandas } from './tandas-completas.mjs';

/** C-VERIFY-PARALELO (9 dic 2026): las pruebas de la nube corren en tandas y ninguna se puede perder. */
// eslint-disable-next-line security/detect-non-literal-fs-filename -- archivos fijos del repositorio
const leer = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const compuerta = leer('.github/workflows/compuerta.yml');

describe('C-VERIFY-PARALELO: tandas completas', () => {
  const base = {
    tandas: 3,
    informes: ['blob-1-3.json', 'blob-2-3.json', 'blob-3-3.json'],
    esperados: ['a.test.ts', 'b.test.ts', 'c.test.ts'],
    corridos: ['c.test.ts', 'a.test.ts', 'b.test.ts'],
  };

  it('con todas las tandas y todos los archivos, no hay fallos', () => {
    expect(revisarTandas(base)).toEqual([]);
  });

  it('una tanda que no subió su informe deja la verificación en rojo', () => {
    const f = revisarTandas({ ...base, informes: ['blob-1-3.json', 'blob-3-3.json'] });
    expect(f).toEqual(['falta el informe de la tanda blob-2-3.json']);
  });

  it('un archivo de prueba que no corrió en ninguna tanda deja la verificación en rojo', () => {
    const f = revisarTandas({ ...base, corridos: ['a.test.ts', 'c.test.ts'] });
    expect(f).toEqual(['archivo de prueba que no corrió en ninguna tanda: b.test.ts']);
  });

  it('un informe de otro reparto (otro número de tandas) no cuenta', () => {
    const f = revisarTandas({ ...base, informes: [...base.informes, 'blob-4-4.json'] });
    expect(f).toContain('informe que no corresponde a ninguna tanda: blob-4-4.json');
  });

  it('una lista de pruebas vacía nunca pasa por buena', () => {
    expect(revisarTandas({ ...base, esperados: [], corridos: [] })).toContain(
      'la lista de archivos de prueba salió vacía',
    );
  });

  it('el flujo reparte en N tandas, cada una con «--shard=i/N», y el candado espera esas N', () => {
    const lista = /tanda: \[([\d, ]+)\]/
      .exec(compuerta)?.[1]
      .split(',')
      .map((n) => Number(n));
    expect(lista).toBeTruthy();
    const n = lista.length;
    expect(lista).toEqual(Array.from({ length: n }, (_, i) => i + 1));
    expect(compuerta).toContain(`--shard=\${{ matrix.tanda }}/${n} `);
    expect(compuerta).toContain(`node scripts/verify/tandas-completas.mjs ${n} .vitest/blob`);
    // Cada tanda guarda su informe (aunque falle) y el trabajo que junta las espera a todas.
    expect(compuerta).toMatch(/if-no-files-found: error/);
    expect(compuerta).toMatch(/cobertura:\n\s+needs: pruebas/);
    expect(compuerta).toMatch(/--merge-reports --coverage/);
  });

  it('la compuerta en paralelo hace TODO lo de la compuerta de siempre', () => {
    const pkg = JSON.parse(leer('package.json'));
    expect(pkg.scripts['verify:completo']).toBe(
      'npm run typecheck && npm run lint && npm run test && npm run build && npm run audit',
    );
    expect(pkg.scripts.test).toBe('vitest run --coverage');
    for (const paso of [
      'run: npm run typecheck',
      'run: npm run lint',
      'npx vitest run --coverage',
      'run: npm run build',
      'run: npm run audit',
      '/tmp/gitleaks git --redact',
      'run: npx playwright test',
    ])
      expect(compuerta).toContain(paso);
  });

  it('main, las ramas y el sitio de pruebas compartido usan la misma compuerta', () => {
    // C-VERIFY-EN-LA-NUBE (12 dic 2026): «verify» corre con el empuje de toda rama de trabajo, así que la
    // vista previa ya no repite la compuerta (eran 13 máquinas más por empuje haciendo lo mismo).
    for (const f of ['verify.yml', 'pruebas-rama.yml']) {
      const y = leer(`.github/workflows/${f}`);
      expect(y).toContain('uses: ./.github/workflows/compuerta.yml');
    }
    for (const f of ['verify.yml', 'vista-previa-rama.yml', 'pruebas-rama.yml'])
      // Ninguna vuelve a correr las pruebas en serie en una sola máquina.
      expect(leer(`.github/workflows/${f}`)).not.toMatch(/run: npm run test\b/);
    // Toda rama que abre vista previa («fase-*») tiene su verify completo con el mismo empuje.
    expect(leer('.github/workflows/verify.yml')).toMatch(
      /push:\n\s+branches: \[main, 'fase-\*', 'claude\/\*\*'\]/,
    );
    // En el sitio de pruebas COMPARTIDO no se publica nada que no pasó la compuerta.
    expect(leer('.github/workflows/pruebas-rama.yml')).toMatch(/pruebas:\n\s+needs: compuerta/);
  });

  it('una tanda sola no mide los umbrales; el total sí', () => {
    const config = leer('vitest.config.mts');
    expect(config).toContain(
      '...(process.env.DIVOOX_TANDA ? { reporter: [], thresholds: undefined } : {}),',
    );
    expect(compuerta).toMatch(/DIVOOX_TANDA: \$\{\{ matrix\.tanda \}\}/);
    // El trabajo que junta NO lleva DIVOOX_TANDA: ahí se exigen todos los umbrales.
    const juntar = compuerta.slice(compuerta.indexOf('cobertura:'));
    expect(juntar).not.toContain('DIVOOX_TANDA');
  });
});
