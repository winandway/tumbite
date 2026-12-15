import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: módulo de Node sin tipos (el mismo que usa `npm run pre-entrega`)
import { columnasSinMigrar } from '../../../scripts/esquema-cruce.mjs';
import { COLUMNAS } from './esquema';

/**
 * C-PRE-ENTREGA (15 dic 2026, Richard por Gerencia): el 15 dic una columna nueva de una tabla que ya
 * existía (`gerente_contacto.atiende_operador_id`) quedó en schema.sql y en el canario generado pero
 * NO en COLUMNAS de esquema.ts; el despliegue falló en el semáforo y se perdieron horas de la fila
 * única. C-COLUMNA-NUEVA-MIGRADA solo miraba las tablas que existían el 3 dic. Esta mira contra lo que
 * corre de verdad: el schema.sql de origin/main. Falla en rojo aunque nadie corra el comando.
 */
const SQL = (cols: string) => `CREATE TABLE IF NOT EXISTS t (\n  id TEXT PRIMARY KEY${cols}\n);`;

describe('C-PRE-ENTREGA · el cruce de esquema', () => {
  it('detecta una columna nueva en una tabla que ya existía y no tiene su migración', () => {
    const base = SQL('');
    const nuevo = SQL(',\n  extra TEXT');
    expect(columnasSinMigrar(nuevo, base, new Set())).toEqual(['t.extra']);
    expect(columnasSinMigrar(nuevo, base, new Set(['t.extra']))).toEqual([]);
  });

  it('una tabla nueva nace completa y no pide migración', () => {
    const nuevo = `${SQL('')}\nCREATE TABLE IF NOT EXISTS u (\n  id TEXT PRIMARY KEY,\n  x TEXT\n);`;
    expect(columnasSinMigrar(nuevo, SQL(''), new Set())).toEqual([]);
  });

  it('en este cambio, toda columna nueva de una tabla de origin/main está en COLUMNAS de esquema.ts', (ctx) => {
    let base: string;
    try {
      base = execFileSync('git', ['show', 'origin/main:schema.sql'], {
        cwd: join(__dirname, '..', '..', '..'),
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
    } catch {
      // Sin origin/main a la vista (copia suelta): lo cubre C-COLUMNA-NUEVA-MIGRADA y `npm run pre-entrega`.
      ctx.skip();
      return;
    }
    const nuevo = readFileSync(join(__dirname, '..', '..', '..', 'schema.sql'), 'utf8');
    const migradas = new Set((COLUMNAS as [string, string, string][]).map(([t, c]) => `${t}.${c}`));
    expect(columnasSinMigrar(nuevo, base, migradas)).toEqual([]);
  });
});
