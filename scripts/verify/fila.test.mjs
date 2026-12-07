import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  avisoEspera,
  delante,
  dueno,
  meToca,
  sacarTurno,
  soltar,
  soltarTurno,
  tomar,
  turnosVivos,
  vivo,
} from './fila.mjs';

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

/** C-FILA-POR-LLEGADA (6 dic 2026): entra quien llegó primero, no quien pregunta más seguido. */
describe('C-FILA-POR-LLEGADA', () => {
  it('entra el que llegó primero aunque el otro pregunte más', () => {
    const c = nuevo();
    const primero = sacarTurno(c, { pid: process.ppid, carpeta: '/x/urgente' }, 1000);
    const segundo = sacarTurno(c, { pid: process.pid, carpeta: '/x/otra' }, 2000);
    for (let i = 0; i < 20; i++) expect(meToca(c, segundo)).toBe(false);
    expect(meToca(c, primero)).toBe(true);
    expect(delante(c, segundo)).toBe(1);
    soltarTurno(c, primero);
    expect(meToca(c, segundo)).toBe(true);
  });

  it('el turno de un proceso muerto se borra solo y no frena a nadie', () => {
    const c = nuevo();
    const muerto = 2_147_483_000;
    sacarTurno(c, { pid: muerto, carpeta: '/x/vieja' }, 500);
    const mio = sacarTurno(c, { pid: process.pid, carpeta: '/x/nueva' }, 900);
    expect(meToca(c, mio)).toBe(true);
    expect(turnosVivos(c)).toEqual([mio]);
  });
});

/** C-FILA-SOLTAR-SOLO-LO-SUYO (6 dic 2026): quien sale nunca borra un candado que se está tomando. */
describe('C-FILA-SOLTAR-SOLO-LO-SUYO', () => {
  it('un candado recién creado, todavía sin dueño escrito, no lo suelta nadie', () => {
    const c = nuevo();
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta temporal de la prueba
    mkdirSync(c); // otra sesión acaba de crearlo y aún no escribe dueno.json
    expect(soltar(c, process.pid)).toBe(false);
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta temporal de la prueba
    expect(existsSync(c)).toBe(true);
  });
});
