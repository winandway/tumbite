import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-SIN-FORMATEADOR-POR-SEGUNDO (15 dic 2026): los formateadores de fecha se reutilizan en las tres
 * apps (en Hermes de Android cada uno nuevo cuesta mucho: CPU alta y «no responde» en el fondo).
 * Rojo comprobado: sin instalar la pieza, «no crea formateadores nuevos» falla.
 */
const original = {
  dtf: Intl.DateTimeFormat,
  fecha: Date.prototype.toLocaleDateString,
  hora: Date.prototype.toLocaleTimeString,
  todo: Date.prototype.toLocaleString,
};
// Cuenta cada formateador creado de verdad (lo que en Hermes cuesta caro).
let creados = 0;
const Real = Intl.DateTimeFormat;
const Contador = new Proxy(Real, {
  construct(objetivo, args) {
    creados++;
    return Reflect.construct(objetivo, args) as object;
  },
  apply(objetivo, _esto, args) {
    creados++;
    return Reflect.apply(objetivo, undefined, args) as unknown;
  },
});
Object.defineProperty(Intl, 'DateTimeFormat', {
  value: Contador,
  configurable: true,
  writable: true,
});
await import('./fechasRapidas');

const FECHAS = [
  new Date(Date.UTC(2026, 11, 15, 3, 7, 9)),
  new Date(Date.UTC(2027, 0, 1, 23, 59, 1)),
];
const IDIOMAS = [undefined, 'en-US', 'es', 'es-VE', 'en-CA', ['es-US', 'en']];
const OPCIONES: (Intl.DateTimeFormatOptions | undefined)[] = [
  undefined,
  {},
  { hour: 'numeric', minute: '2-digit' },
  { weekday: 'short', day: 'numeric', month: 'short' },
  { dateStyle: 'medium', timeStyle: 'short' },
  { dateStyle: 'long' },
  { timeStyle: 'short' },
  { timeZone: 'America/Caracas', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' },
  { timeZone: 'America/Detroit', year: 'numeric', month: '2-digit', day: '2-digit' },
  { month: 'long' },
];

describe('C-SIN-FORMATEADOR-POR-SEGUNDO: fechas iguales, sin formateadores nuevos', () => {
  it('toLocaleDateString, toLocaleTimeString y toLocaleString dan lo mismo que antes', () => {
    for (const d of FECHAS)
      for (const i of IDIOMAS)
        for (const o of OPCIONES) {
          const llamar = (f: typeof original.fecha) => {
            try {
              return f.call(d, i, o);
            } catch (e) {
              return `error ${(e as Error).name}`;
            }
          };
          expect(llamar(Date.prototype.toLocaleDateString)).toBe(llamar(original.fecha));
          expect(llamar(Date.prototype.toLocaleTimeString)).toBe(llamar(original.hora));
          expect(llamar(Date.prototype.toLocaleString)).toBe(llamar(original.todo));
        }
    expect(new Date('x').toLocaleDateString()).toBe(original.fecha.call(new Date('x')));
  });

  it('new Intl.DateTimeFormat da lo mismo, sigue siendo un DateTimeFormat y una zona mala lanza', () => {
    for (const i of IDIOMAS)
      for (const o of OPCIONES) {
        const nuevo = new Intl.DateTimeFormat(i, o);
        const viejo = new original.dtf(i, o);
        expect(nuevo.format(FECHAS[0])).toBe(viejo.format(FECHAS[0]));
        expect(nuevo.resolvedOptions()).toEqual(viejo.resolvedOptions());
        expect(nuevo).toBeInstanceOf(Intl.DateTimeFormat);
        expect(nuevo).toBeInstanceOf(original.dtf);
      }
    // Sin «new», como lo permite el estándar.
    expect(Intl.DateTimeFormat('en-US').format(FECHAS[0])).toBe(
      original.dtf('en-US').format(FECHAS[0]),
    );
    expect(() => new Intl.DateTimeFormat('en-US', { timeZone: 'Marte/Base' })).toThrow(RangeError);
    expect(Intl.DateTimeFormat.supportedLocalesOf(['es'])).toEqual(
      original.dtf.supportedLocalesOf(['es']),
    );
  });

  it('repetir la misma fecha con las mismas opciones no crea formateadores nuevos', () => {
    const d = new Date(Date.UTC(2026, 11, 15, 3, 7, 9));
    d.toLocaleTimeString('es-US', { hour: 'numeric', minute: '2-digit' });
    const antes = creados;
    for (let n = 0; n < 500; n++) {
      d.toLocaleTimeString('es-US', { hour: 'numeric', minute: '2-digit' });
      new Intl.DateTimeFormat('en-US', { timeZone: 'America/Caracas' }).format(d);
      Intl.DateTimeFormat().resolvedOptions();
    }
    expect(creados - antes).toBeLessThanOrEqual(2);
  });

  it('se instala al cargar @tumbite/movil, antes que todo lo demás', () => {
    const indice = readFileSync(join(__dirname, 'index.ts'), 'utf8')
      .split('\n')
      .filter((l) => l.trim() && !l.trim().startsWith('//'));
    expect(indice[0]).toBe("import './fechasRapidas';");
  });
});
