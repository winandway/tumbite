import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-TOQUE-ESTABLE (3 dic 2026, recogerCompleto repetido en la nube; todos los países). En el
 * mostrador, con un PIN equivocado, «El PIN no es correcto» salía y la siguiente consulta de pedidos
 * (cada pocos segundos) lo borraba: la persona no alcanzaba a leerlo. El error de una acción es de
 * la acción; la consulta de fondo solo borra el suyo.
 */
const fuente = readFileSync(join(__dirname, 'Inicio.tsx'), 'utf8');
// Hasta el cierre del useCallback (en una línea o, con varias dependencias, en la suya).
const desde = fuente.indexOf('const cargar = useCallback(');
const fin = /\n {2}\);\n|\}, \[api\]\);/.exec(fuente.slice(desde));
const cargar = desde < 0 || !fin ? '' : fuente.slice(desde, desde + fin.index);

describe('el error de una acción no lo borra la consulta de fondo', () => {
  it('cargar no toca el error de las acciones', () => {
    expect(cargar.length).toBeGreaterThan(50);
    expect(cargar).not.toMatch(/\bsetError\(/);
    expect(cargar).toMatch(/setErrorCarga\(''\)/);
  });

  it('la pantalla muestra los dos: el de la acción y el de la carga', () => {
    expect(fuente).toMatch(/\{error \? \(/);
    expect(fuente).toMatch(/\{errorCarga && errorCarga !== error \? \(/);
  });
});
