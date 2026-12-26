import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { filasDeCuenta } from './filasDeCuenta';

describe('C-CUENTA-SIN-SALTO · las filas de Cuenta no saltan bajo el dedo', () => {
  const base = { abrioMas: false, esperaVencida: false };
  it('mientras no se sabe qué le falta, las filas guardan su lugar y no se pintan', () => {
    expect(filasDeCuenta({ ...base, registroIncompleto: null })).toBe('reservadas');
  });
  it('con el registro sin terminar van plegadas; con el registro completo, a la vista', () => {
    expect(filasDeCuenta({ ...base, registroIncompleto: true })).toBe('plegadas');
    expect(filasDeCuenta({ ...base, registroIncompleto: false })).toBe('abiertas');
  });
  it('sin señal nadie se queda sin menú: pasada la espera, las filas salen', () => {
    expect(filasDeCuenta({ ...base, registroIncompleto: null, esperaVencida: true })).toBe(
      'abiertas',
    );
  });
  it('quien tocó «Más opciones» las ve siempre', () => {
    expect(filasDeCuenta({ registroIncompleto: true, abrioMas: true, esperaVencida: false })).toBe(
      'abiertas',
    );
  });
  it('la pantalla de Cuenta usa esta pieza y pide «qué te falta» también al entrar a Cuenta', () => {
    const s = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
    expect(s).toMatch(/filasDeCuenta\(\{/);
    expect(s).toMatch(/filasCuenta === 'reservadas'/);
    // Sin esto, «todavía no se sabe» vuelve a leerse como «registro completo» y la fila salta.
    expect(s).toMatch(/registroIncompleto: faltas === null \? null : registroIncompleto/);
    // Si las filas salieron por la espera, se quedan abiertas; y la espera cuenta desde Cuenta.
    expect(s).toMatch(/setEsperaFaltasVencida\(true\);\s+setMasPerfil\(true\);/);
    expect(s).toMatch(
      /if \(vista !== 'cuenta' \|\| faltas !== null \|\| esperaFaltasVencida\) return;/,
    );
    expect(s).not.toMatch(/\{!registroIncompleto \|\| masPerfil \? \(/);
    expect(s).toMatch(/vista !== 'inicio' && vista !== 'datos' && vista !== 'cuenta'/);
  });
});
