import { spawn, spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import {
  BUCLE_CPU,
  MEMORIA_LIBRE_MINIMA_MB,
  corridaVerde,
  leerOpciones,
  memoriaLibreMb,
  memoriaPermitida,
} from './con-carga.mjs';

/** C-PRUEBA-AGUANTA-CARGA: la utilidad que corre pruebas con la Mac cargada. */
describe('C-PRUEBA-AGUANTA-CARGA · con-carga', () => {
  it('lee sus opciones y pasa el resto a vitest', () => {
    expect(leerOpciones(['--veces', '5', '--', 'a.test.ts', '-t', 'x'], 18)).toEqual({
      veces: 5,
      procesos: 14,
      memoria: 0,
      informe: null,
      vitest: ['a.test.ts', '-t', 'x'],
    });
    expect(() => leerOpciones(['--veces', '0'])).toThrow();
    expect(() => leerOpciones(['--esperas', '9'])).toThrow();
  });

  it('nunca ocupa memoria si no quedan libres los MB mínimos', () => {
    const vm = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                                   65536.
Pages inactive:                               65536.`;
    expect(memoriaLibreMb(vm)).toBe(2048);
    expect(memoriaPermitida(0, 100)).toBe(true);
    expect(memoriaPermitida(1024, MEMORIA_LIBRE_MINIMA_MB + 1024)).toBe(true);
    expect(memoriaPermitida(1025, MEMORIA_LIBRE_MINIMA_MB + 1024)).toBe(false);
  });

  it('una corrida con errores sueltos cuenta como roja aunque salga con 0', () => {
    expect(corridaVerde(0, 'Tests 3 passed')).toBe(true);
    expect(corridaVerde(1, 'Tests 1 failed')).toBe(false);
    expect(corridaVerde(0, 'Unhandled Rejection\nTypeError: x')).toBe(false);
    expect(corridaVerde(0, '⎯⎯ Unhandled Errors ⎯⎯')).toBe(false);
  });

  it('si el guion muere a mitad de una corrida, la carga se apaga sola', async () => {
    // Un padre que lanza el bucle, dice su número y se muere sin despedirse.
    const padre = spawn(
      process.execPath,
      [
        '-e',
        `const h=require('node:child_process').spawn(process.execPath,['-e',${JSON.stringify(BUCLE_CPU)}],{stdio:'ignore',detached:true});h.unref();console.log(h.pid);process.exit(0)`,
      ],
      { stdio: ['ignore', 'pipe', 'ignore'] },
    );
    const pid = Number(
      await new Promise((r) => padre.stdout.on('data', (d) => r(String(d).trim()))),
    );
    const vivo = () => spawnSync('kill', ['-0', String(pid)]).status === 0;
    let apagado = false;
    for (let i = 0; i < 50 && !apagado; i++) {
      await new Promise((r) => setTimeout(r, 100));
      apagado = !vivo();
    }
    if (!apagado) process.kill(pid, 'SIGKILL');
    expect(apagado).toBe(true);
  });
});
