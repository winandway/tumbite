import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { avisoParaPersonas } from './validar';

/**
 * C-ERROR-EN-PALABRAS (24 dic 2026, Richard, prueba en teléfono real) — todos los países.
 * En la billetera de Driver salió «Too small: expected string to have >=6 characters» al canjear un
 * código corto. En rojo antes: el mensaje de fábrica del validador llegaba tal cual a la pantalla.
 */
describe('C-ERROR-EN-PALABRAS', () => {
  it('el mensaje de fábrica del validador nunca llega a la persona', () => {
    const casos = [
      z.object({ codigo: z.string().min(6) }).safeParse({ codigo: 'abc' }),
      z.object({ codigo: z.string().max(2) }).safeParse({ codigo: 'abcdef' }),
      z.object({ monto: z.number() }).safeParse({ monto: 'x' }),
      z.object({ monto: z.number() }).safeParse({}),
      z.object({ medio: z.enum(['a', 'b']) }).safeParse({ medio: 'c' }),
      z.object({ n: z.number().int().min(1) }).safeParse({ n: 0 }),
    ];
    for (const r of casos) {
      expect(r.success).toBe(false);
      const fabrica = r.error?.issues[0]?.message;
      expect(avisoParaPersonas(fabrica, 'es')).toBe(
        'Falta un dato o está mal escrito. Revísalo e inténtalo de nuevo.',
      );
      expect(avisoParaPersonas(fabrica, 'en')).toBe(
        'Something is missing or not written correctly. Check it and try again.',
      );
    }
  });

  it('los avisos escritos por nosotros pasan tal cual', () => {
    expect(avisoParaPersonas('El monto no es válido.', 'es')).toBe('El monto no es válido.');
  });

  it('Driver dice claro que el código de recarga está incompleto, sin ir al servidor', () => {
    const inicio = readFileSync(join(__dirname, '../../repartidor/src/Inicio.tsx'), 'utf8');
    const canjear = inicio.slice(
      inicio.indexOf('async function canjear()'),
      inicio.indexOf("'/datos/repartidor/recargar'"),
    );
    expect(canjear).toContain('tg.prepago.codigoCorto');
  });
});
