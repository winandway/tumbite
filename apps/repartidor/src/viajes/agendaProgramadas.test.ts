import { describe, expect, it } from 'vitest';
import {
  type ProgramadaDriver,
  agendaPorDia,
  cuandoProgramada,
  lugarDe,
  tituloDiaProgramada,
} from './agendaProgramadas';
import type { SalidaAgenda } from './agendaFijos';

const prog = (id: string, iso: string): ProgramadaDriver => ({
  id,
  servicio: 'moto',
  categoria: 'estandar',
  programadoPara: iso,
  zonaHoraria: 'America/Caracas',
  origen: 'Calle 1',
  destino: 'Calle 2',
  precio: 500,
  comisionDivoox: 50,
  ganancia: 450,
  moneda: 'USD',
  metodoPago: 'efectivo',
  distanciaM: 3000,
  duracionS: 600,
  menor: false,
});

describe('C-PROGRAMADA-ANTICIPADA · Driver', () => {
  it('el día y la hora salen en la hora de SU ciudad, no la del teléfono', () => {
    // 02:30 UTC del 19 = 22:30 del 18 en Caracas.
    const c = cuandoProgramada('2026-12-19T02:30:00.000Z', 'America/Caracas', 'es');
    expect(c.fecha).toBe('2026-12-18');
    expect(c.dia).toMatch(/^Viernes, 18 de diciembre$/);
    expect(c.hora).toMatch(/10:30/);
    const en = cuandoProgramada('2026-12-19T02:30:00.000Z', 'America/Detroit', 'en');
    expect(en.dia).toBe('Friday, December 18');
    expect(en.hora).toMatch(/9:30\s?PM/);
  });

  it('de sector a sector cuando el servidor lo sabe; si no, la dirección', () => {
    expect(lugarDe({ ciudad: 'San Félix', sector: 'El Roble' }, 'Calle 1')).toBe(
      'San Félix · El Roble',
    );
    expect(lugarDe(null, 'Calle 1')).toBe('Calle 1');
  });

  it('una sola agenda: sus programadas y sus viajes fijos juntos, por día y por hora', () => {
    const fijo = {
      rutinaId: 'r1',
      fecha: '2026-12-18',
      sentido: 'ida',
      hora: '2026-12-18T12:00:00.000Z',
      zonaHoraria: 'America/Caracas',
      servicio: 'moto',
      cliente: 'Marta',
      menor: null,
      origen: 'Casa',
      destino: 'Colegio',
      metodoPago: 'efectivo',
      creada: false,
      noPuedo: false,
    } satisfies SalidaAgenda;
    const dias = agendaPorDia(
      [prog('b', '2026-12-18T20:00:00.000Z'), prog('a', '2026-12-19T15:00:00.000Z')],
      [fijo],
    );
    expect(dias.map((d) => d.fecha)).toEqual(['2026-12-18', '2026-12-19']);
    expect(dias[0]?.renglones.map((r) => r.tipo)).toEqual(['fijo', 'programada']);
  });

  it('«Hoy» y «Mañana» en la ciudad de la carrera', () => {
    const ahora = new Date('2026-12-18T15:00:00.000Z');
    expect(tituloDiaProgramada('2026-12-18', 'America/Caracas', 'es', ahora)).toBe('Hoy');
    expect(tituloDiaProgramada('2026-12-19', 'America/Caracas', 'en', ahora)).toBe('Tomorrow');
    expect(tituloDiaProgramada('2026-12-21', 'America/Caracas', 'es', ahora)).toBe(
      'Lunes, 21 de diciembre',
    );
  });
});

/**
 * C-PROGRAMADA-ANTICIPADA: cada dirección que pide «Carreras programadas» existe en el servidor. El
 * 17 dic, al renombrar el archivo de la lógica, un buscar-y-reemplazar cambió la dirección de la lista
 * por una que no existe y la pantalla quedaba vacía; lo atrapó el candado visual en la nube.
 */
describe('C-PROGRAMADA-ANTICIPADA: las direcciones de la pantalla existen en el servidor', () => {
  it('cada /datos/… de Programadas.tsx tiene su ruta declarada', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const { join } = await import('node:path');
    const pantalla = readFileSync(join(import.meta.dirname, 'Programadas.tsx'), 'utf8');
    const pedidas = [...pantalla.matchAll(/['`]\/datos(\/[^'`]+)['`]/g)].map((m) =>
      (m[1] ?? '').replace(/\$\{[^}]+\}/g, ':x'),
    );
    expect(pedidas.length).toBeGreaterThanOrEqual(4);
    const dirRutas = join(import.meta.dirname, '..', '..', '..', 'servidor', 'src', 'rutas');
    const declaradas = readdirSync(dirRutas)
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
      .flatMap((f) =>
        [
          ...readFileSync(join(dirRutas, f), 'utf8').matchAll(
            /\.(?:get|post|put|delete)\(\s*'([^']+)'/g,
          ),
        ].map((m) => m[1] ?? ''),
      );
    const coincide = (pedida: string, ruta: string) => {
      const a = pedida.split('/');
      const b = ruta.split('/');
      return a.length === b.length && a.every((s, i) => s === b[i] || b[i]?.startsWith(':'));
    };
    for (const p of pedidas)
      expect(
        declaradas.some((r) => coincide(p, r)),
        `la pantalla pide ${p} y el servidor no la tiene`,
      ).toBe(true);
  });
});
