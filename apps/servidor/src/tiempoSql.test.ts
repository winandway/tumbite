import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { minutosSql, segundosSql } from './tiempoSql';

/**
 * C-TIEMPOS-EXACTOS (6 dic 2026, orden de Gerencia) — todos los países. Los segundos y minutos entre
 * dos fechas salen exactos en el borde: con `CAST((julianday(b) - julianday(a)) * 86400 AS INTEGER)`,
 * 301 segundos justos daban 300 (la espera de un viaje no cobraba su minuto empezado) y 2 minutos
 * justos daban 1 (el pánico perdía una vuelta).
 */
const db = new DatabaseSync(':memory:');
const valor = (sql: string, ...p: string[]) =>
  Number((db.prepare(`SELECT ${sql} AS v`).get(...p) as { v: number }).v);
const fecha = (ms: number) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
const BASE = Date.UTC(2026, 11, 6, 12, 0, 0);

describe('C-TIEMPOS-EXACTOS · segundos y minutos exactos en el borde', () => {
  it('cada segundo de una hora: N segundos justos son N, y N minutos justos son N', () => {
    for (let s = 0; s < 3600; s++) {
      const a = fecha(BASE + s * 1000);
      for (const d of [1, 59, 60, 119, 120, 180, 181, 240, 300, 301, 360, 600]) {
        const b = fecha(BASE + (s + d) * 1000);
        expect(valor(segundosSql('?1', '?2'), a, b), `${a} → ${b}`).toBe(d);
        expect(valor(minutosSql('?1', '?2'), a, b), `${a} → ${b}`).toBe(Math.floor(d / 60));
      }
    }
  });

  it('sigue truncando como antes: 59,9 s son 59 s, y al revés da negativo', () => {
    expect(
      valor(segundosSql('?1', '?2'), '2026-12-06 12:00:00.000', '2026-12-06 12:00:59.900'),
    ).toBe(59);
    expect(valor(minutosSql('?1', '?2'), '2026-12-06 12:00:00', '2026-12-06 12:02:59')).toBe(2);
    expect(valor(segundosSql('?1', '?2'), '2026-12-06 12:05:01', '2026-12-06 12:00:00')).toBe(-301);
    expect(
      valor(
        segundosSql('?1', "COALESCE(?2, '2026-12-06 12:00:10')"),
        '2026-12-06 12:00:00',
        null as never,
      ),
    ).toBe(10);
    // Sin fecha de inicio no hay cuenta (NULL), como antes.
    expect(
      db.prepare(`SELECT ${segundosSql('?1', '?2')} AS v`).get(null, '2026-12-06 12:00:00'),
    ).toEqual({ v: null });
  });

  it('ningún archivo del servidor vuelve a truncar una resta de julianday (se usa tiempoSql.ts)', () => {
    const raiz = import.meta.dirname;
    const malos: string[] = [];
    const recorrer = (dir: string) => {
      for (const n of readdirSync(dir)) {
        const p = join(dir, n);
        if (statSync(p).isDirectory()) {
          if (n !== 'node_modules') recorrer(p);
          continue;
        }
        if (!n.endsWith('.ts') || n.endsWith('.test.ts') || n === 'tiempoSql.ts') continue;
        const texto = readFileSync(p, 'utf8');
        // Una resta de julianday multiplicada y truncada sin ROUND: el fallo de coma flotante.
        for (const m of texto.matchAll(
          /CAST\(\(julianday\([\s\S]{0,400}?\* *(86400|1440|24)\b[^)]*AS INTEGER\)/g,
        ))
          if (!m[0].includes('ROUND')) malos.push(`${relative(raiz, p)}: ${m[0].slice(0, 80)}`);
      }
    };
    recorrer(raiz);
    expect(malos).toEqual([]);
  });
});
