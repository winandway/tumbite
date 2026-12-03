/* eslint-disable security/detect-non-literal-fs-filename -- carpetas temporales de la propia prueba */
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { trabajadoresLocales } from '../../vitest.config.mts';

/**
 * C-COMPUERTA-EN-FILA (2 dic 2026, Gerencia): dos compuertas que arrancan a la vez en la misma máquina
 * corren una DESPUÉS de la otra (nunca juntas), la segunda dice que espera su turno, y una compuerta
 * que ya tiene el turno puede llamar a otra (el pre-push llama a `npm run verify`) sin esperarse a sí
 * misma.
 */
const EN_FILA = join(import.meta.dirname, 'en-fila.mjs');
const carpetas = [];
afterEach(() => {
  for (const d of carpetas.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Corre en-fila con un candado de prueba; devuelve su código y lo que imprimió. */
function correr(candado, comando, args, extra = {}) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [EN_FILA, comando, ...args], {
      env: {
        ...process.env,
        DIVOOX_COMPUERTA_CANDADO: candado,
        DIVOOX_COMPUERTA_ESPERA_MS: '100',
        DIVOOX_COMPUERTA_TOMADA: '',
        ...extra,
      },
    });
    let salida = '';
    p.stdout.on('data', (d) => (salida += d));
    p.stderr.on('data', (d) => (salida += d));
    p.on('exit', (codigo) => resolve({ codigo, salida }));
  });
}

/** Un «trabajo» que anota cuándo empieza y cuándo termina, y tarda 600 ms. */
const trabajo = (registro, nombre) => [
  '-e',
  `const f=require('fs');f.appendFileSync(${JSON.stringify(registro)},'${nombre}+'+Date.now()+'\\n');setTimeout(()=>{f.appendFileSync(${JSON.stringify(registro)},'${nombre}-'+Date.now()+'\\n')},600)`,
];

describe('C-COMPUERTA-EN-FILA', () => {
  it('dos compuertas a la vez corren una después de la otra, y la segunda avisa que espera', async () => {
    const d = mkdtempSync(join(tmpdir(), 'compuerta-'));
    carpetas.push(d);
    const candado = join(d, 'candado.lock');
    const registro = join(d, 'registro.txt');
    const [a, b] = await Promise.all([
      correr(candado, process.execPath, trabajo(registro, 'A')),
      correr(candado, process.execPath, trabajo(registro, 'B')),
    ]);
    expect(a.codigo).toBe(0);
    expect(b.codigo).toBe(0);
    const marcas = readFileSync(registro, 'utf8').trim().split('\n');
    // Nunca dos «empieza» seguidos: la segunda empieza solo cuando la primera terminó.
    expect(marcas.map((m) => m.slice(1, 2))).toEqual(['+', '-', '+', '-']);
    expect(marcas[0]?.[0]).toBe(marcas[1]?.[0]);
    expect(`${a.salida}${b.salida}`).toMatch(
      /esperando turno de la compuerta \(otra sesión está verificando/,
    );
  }, 20_000);

  it('dentro de una compuerta con turno, otra compuerta corre directo (no se espera a sí misma)', async () => {
    const d = mkdtempSync(join(tmpdir(), 'compuerta-'));
    carpetas.push(d);
    const candado = join(d, 'candado.lock');
    const adentro = `node ${JSON.stringify(EN_FILA)} node -e "console.log('adentro ok')"`;
    const r = await correr(candado, 'sh', ['-c', adentro]);
    expect(r.codigo).toBe(0);
    expect(r.salida).toContain('adentro ok');
  }, 20_000);

  it('el código de salida del comando se respeta (una compuerta que falla, falla) y el candado se suelta', async () => {
    const d = mkdtempSync(join(tmpdir(), 'compuerta-'));
    carpetas.push(d);
    const candado = join(d, 'candado.lock');
    expect((await correr(candado, process.execPath, ['-e', 'process.exit(3)'])).codigo).toBe(3);
    // Si no se hubiera soltado, esta esperaría para siempre.
    expect((await correr(candado, process.execPath, ['-e', 'process.exit(0)'])).codigo).toBe(0);
  }, 20_000);

  it('en la Mac las pruebas usan la mitad de los núcleos, con un tope de 4 procesos', () => {
    expect(trabajadoresLocales(16)).toBe(4);
    expect(trabajadoresLocales(6)).toBe(3);
    expect(trabajadoresLocales(1)).toBe(1);
  });
});
