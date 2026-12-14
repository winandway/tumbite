import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-RESPUESTA-ILEGIBLE (14 dic 2026) — todos los países · Driver. Caso real (Valencia, Driver 0.1.96):
 * el inicio mostraba «TypeError: Cannot read property 'bloqueFlex' of null» en rojo. Sin estado, el
 * inicio no lee nada de él y muestra un mensaje amable con «Intentar de nuevo».
 */
const inicio = readFileSync(join(__dirname, 'Inicio.tsx'), 'utf8');

describe('C-RESPUESTA-ILEGIBLE en el inicio de Driver', () => {
  it('sin estado no se lee ninguna propiedad: es un error amable', () => {
    const i = inicio.indexOf("api.pedir<Estado | null>('GET', '/datos/repartidor/estado')");
    expect(i).toBeGreaterThan(0);
    const tramo = inicio.slice(i, i + 900);
    expect(tramo).toContain('if (!s) throw new ErrorApi(mensajeError(null)');
    expect(tramo.indexOf('if (!s) throw')).toBeLessThan(tramo.indexOf('s.bloqueFlex'));
    expect(inicio).toContain('setErrorCarga(mensajeError(x));');
  });

  it('el error de carga trae «Intentar de nuevo», que vuelve a cargar', () => {
    expect(inicio).toContain('testID="inicio-reintentar"');
    expect(inicio).toContain('texto={t.reintentar}');
    expect(inicio).toContain("reintentar: 'Intentar de nuevo',");
    expect(inicio).toContain("reintentar: 'Try again',");
  });
});
