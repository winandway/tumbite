import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { diaDelTelefono, diaDelTelefonoDeServidor } from '@tumbite/compartido';

/**
 * C-SIN-FORMATEADOR-POR-SEGUNDO (15 dic 2026) — todos los países · Driver.
 * Con REA en ejecución: Driver conectado gastaba 35-100 % de CPU, con la pila en
 * hermes.intl.DateTimeFormat.<init>, y a los 40 s en el fondo Android lo dio por colgado y mató el
 * rastreo. La pantalla de inicio creaba un formateador de fecha por cada movimiento de la billetera
 * en cada redibujo. Rojo comprobado: con `toLocaleDateString('en-CA')` de vuelta en Inicio, falla.
 */
const raiz = join(__dirname, '../../..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');

describe('C-SIN-FORMATEADOR-POR-SEGUNDO', () => {
  it('el día del teléfono sale igual que en-CA, sin Intl', () => {
    for (const d of [new Date(2026, 0, 1, 0, 0), new Date(2026, 11, 31, 23, 59), new Date()])
      expect(diaDelTelefono(d)).toBe(d.toLocaleDateString('en-CA'));
    const servidor = '2026-12-15 03:30:00';
    expect(diaDelTelefonoDeServidor(servidor)).toBe(
      new Date('2026-12-15T03:30:00Z').toLocaleDateString('en-CA'),
    );
  });

  it('la pantalla de inicio y los resúmenes no crean formateadores para comparar días', () => {
    for (const archivo of [
      'apps/repartidor/src/Inicio.tsx',
      'apps/repartidor/src/grandes/resumenPeriodo.ts',
      'apps/repartidor/src/grandes/Ganancias.tsx',
    ])
      expect(leer(archivo), archivo).not.toMatch(/toLocaleDateString\('en-CA'\)/);
    // La lista de hoy solo se recalcula cuando cambian la billetera o el día.
    expect(leer('apps/repartidor/src/Inicio.tsx')).toMatch(
      /const deHoy = useMemo\(\s*\(\) =>[\s\S]{0,200}diaDelTelefonoDeServidor/,
    );
  });

  it('ningún bucle de animación corre en el hilo de JavaScript (60 veces por segundo sin parar)', () => {
    // Medido en el emulador (15 dic): la barra «buscando ofertas» movía `left` desde JavaScript
    // todo el tiempo que el conductor estaba conectado.
    const archivos = ['apps/repartidor/src', 'packages/movil/src'].flatMap((carpeta) =>
      (readdirSync(join(raiz, carpeta), { recursive: true }) as string[])
        .filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f))
        .map((f) => join(carpeta, f)),
    );
    const malos = archivos.filter((f) =>
      /Animated\.loop\(\s*Animated\.timing\([\s\S]{0,300}?useNativeDriver:\s*false/s.test(leer(f)),
    );
    expect(malos).toEqual([]);
  });
});
