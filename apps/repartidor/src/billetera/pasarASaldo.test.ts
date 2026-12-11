import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { pasarASaldo, textosPasarASaldo } from './pasarASaldo';

/**
 * C-PASAR-A-SALDO-CONFIRMA (9 dic 2026, Gerencia; caso José Guerrero): «Pasar a mi saldo» pide
 * confirmación, dice que es para comisiones y que ya no se retira, y no se parece a «Retirar».
 * Comprobado en ROJO: sin la pieza, el botón movía el dinero al primer toque y era verde.
 */
describe('C-PASAR-A-SALDO-CONFIRMA', () => {
  it('si el conductor dice que no, no se mueve nada', async () => {
    const pedir = vi.fn(async () => ({ monto: 153 }));
    const r = await pasarASaldo({
      monto: '$1.53',
      idioma: 'es',
      confirmar: async () => false,
      pedir,
    });
    expect(r).toBeNull();
    expect(pedir).not.toHaveBeenCalled();
  });

  it('si dice que sí, pasa; la pregunta dice comisiones y que ya no se retira, en los dos idiomas', async () => {
    const preguntas: string[] = [];
    const confirmar = async (t: string) => {
      preguntas.push(t);
      return true;
    };
    const pedir = vi.fn(async () => ({ monto: 153 }));
    expect(await pasarASaldo({ monto: '$1.53', idioma: 'es', confirmar, pedir })).toEqual({
      monto: 153,
    });
    await pasarASaldo({ monto: '$1.53', idioma: 'en', confirmar, pedir });
    expect(preguntas[0]).toMatch(/comisiones/);
    expect(preguntas[0]).toMatch(/ya no se puede retirar/);
    expect(preguntas[0]).toContain('$1.53');
    expect(preguntas[1]).toMatch(/commissions/);
    expect(preguntas[1]).toMatch(/can no longer be withdrawn/);
    expect(textosPasarASaldo('es').boton).toBe('Pasar a mi saldo para comisiones');
  });

  it('la pantalla usa la pieza y el botón no va en verde como una acción de cobrar', () => {
    // Séptimo tren (11 dic 2026): el botón vive en la pieza única «Pasar a mi saldo» (C-GANANCIAS-A-SALDO).
    const fuente = readFileSync(new URL('../pasarASaldo/PasarASaldo.tsx', import.meta.url), 'utf8');
    const i = fuente.indexOf('textosPasarASaldo(idioma).boton');
    expect(i).toBeGreaterThan(0);
    const boton = fuente.slice(fuente.lastIndexOf('<Boton', i), fuente.indexOf('/>', i));
    expect(boton).not.toMatch(/\bexito\b/);
    expect(boton).toMatch(/\bsecundario\b/);
    // Antes de confirmar dice que ese dinero ya no se retira.
    expect(fuente).toMatch(/textosPasarASaldo\(idioma\)\.nota/);
    expect(textosPasarASaldo('es').nota).toMatch(/ya no se puede retirar/);
  });
});
