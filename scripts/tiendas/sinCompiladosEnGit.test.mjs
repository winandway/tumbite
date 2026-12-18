import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

// Candado C-SIN-COMPILADOS-EN-GIT: lo que genera Gradle dentro de un módulo nativo no va al
// repositorio (cientos de archivos de salida que cambian en cada compilación).
describe('los compilados de Android no van en git', () => {
  it('ningún módulo tiene guardada su carpeta build ni .gradle', () => {
    const guardados = execFileSync('git', ['ls-files', 'packages'], { encoding: 'utf8' })
      .split('\n')
      .filter((ruta) => /\/android\/(build|\.gradle)\//.test(ruta));
    expect(guardados.slice(0, 5)).toEqual([]);
  });
});
