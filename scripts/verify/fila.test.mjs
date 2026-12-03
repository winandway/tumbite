import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { avisoEspera, dueno, soltar, tomar, vivo } from './fila.mjs';

/** C-VERIFY-EN-FILA: un solo verify a la vez en la máquina, y nunca un candado trabado. */
const carpetas = [];
const nuevo = () => {
  const d = mkdtempSync(join(tmpdir(), 'fila-verify-'));
  carpetas.push(d);
  return join(d, 'divoox-verify.lock');
};
afterEach(() => {
  for (const d of carpetas.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('C-VERIFY-EN-FILA', () => {
  it('el segundo espera mientras el primero verifica, y entra cuando lo suelta', () => {
    const c = nuevo();
    expect(tomar(c, { pid: process.pid, carpeta: '/x/tableros' })).toBe(true);
    expect(tomar(c, { pid: process.pid + 1, carpeta: '/x/agentes' })).toBe(false);
    expect(avisoEspera(dueno(c))).toMatch(
      /^esperando turno de la compuerta \(otra sesión está verificando: tableros/,
    );
    expect(soltar(c, process.pid)).toBe(true);
    expect(tomar(c, { pid: process.pid, carpeta: '/x/agentes' })).toBe(true);
  });

  it('un candado de un proceso que murió se limpia solo', () => {
    const c = nuevo();
    const muerto = 2_147_483_000;
    expect(vivo(muerto)).toBe(false);
    expect(tomar(c, { pid: muerto, carpeta: '/x/vieja' })).toBe(true);
    expect(tomar(c, { pid: process.pid, carpeta: '/x/nueva' })).toBe(true);
    expect(dueno(c)?.carpeta).toBe('/x/nueva');
  });

  it('nadie suelta el candado de otro', () => {
    const c = nuevo();
    tomar(c, { pid: process.pid, carpeta: '/x/uno' });
    expect(soltar(c, process.pid + 1)).toBe(false);
    expect(dueno(c)?.pid).toBe(process.pid);
  });
});
