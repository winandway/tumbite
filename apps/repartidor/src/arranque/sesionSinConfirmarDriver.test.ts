import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * T2 (23 dic 2026, Gerencia) — todos los países · Driver. La sesión guardada por una versión anterior
 * (sin la persona) se confirma con el servidor antes de abrir. Sin señal no se confirmaba y Driver
 * mostraba «Entrar», como si se hubiera cerrado la sesión: el conductor creía que lo habían sacado.
 * Ahora, como Divoox y Merchant (ConSesion), ofrece reintentar y la sesión sigue guardada.
 * Vista en ROJO antes del arreglo.
 */
describe('Driver · arranque sin señal con sesión de una versión anterior', () => {
  it('no manda a «Entrar»: muestra «No pudimos confirmar tu sesión» con reintentar', () => {
    const codigo = readFileSync(join(__dirname, '..', 'app', 'index.tsx'), 'utf8');
    expect(codigo).toMatch(/const \{[^}]*sinConfirmar[^}]*\} = useSesion\(\)/);
    expect(codigo).toMatch(/if \(!usuario && sinConfirmar\) return <SesionSinConfirmar \/>;/);
    // Va antes de elegir entre la app y «Entrar».
    expect(codigo.indexOf('<SesionSinConfirmar />')).toBeLessThan(
      codigo.indexOf('return usuario ?'),
    );
  });
});
