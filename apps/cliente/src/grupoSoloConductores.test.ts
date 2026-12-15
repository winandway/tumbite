import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-GRUPO-SOLO-CONDUCTORES (14 dic 2026, emergencia por orden de Richard) y C-GRUPOS-POR-PUBLICO (el
 * mismo día) — todos los países · app Divoox y su web. Los clientes entraban a los grupos de
 * conductores porque esta app mostraba el grupo de la zona. Ahora cada público tiene su grupo aparte:
 * esta app solo pide y muestra el de CLIENTES (`rol="cliente"`), y el servidor nunca le da otro.
 */
const archivos = (): string[] => {
  const lista: string[] = [];
  const recorrer = (d: string) => {
    for (const n of readdirSync(d)) {
      const r = join(d, n);
      if (statSync(r).isDirectory()) recorrer(r);
      else if (/\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n)) lista.push(r);
    }
  };
  recorrer(__dirname);
  return lista;
};

describe('C-GRUPOS-POR-PUBLICO en la app de clientes', () => {
  it('cada pieza del grupo de la zona se usa SOLO con el público de clientes', () => {
    const todos = archivos();
    expect(todos.length).toBeGreaterThan(50);
    const usos: string[] = [];
    const mal: string[] = [];
    for (const a of todos) {
      const t = readFileSync(a, 'utf8');
      for (const m of t.matchAll(/<(BienvenidaGrupoZona|FilaGrupoZona)\b[^>]*>/g)) {
        usos.push(m[0]);
        if (!/rol="cliente"/.test(m[0])) mal.push(`${a.slice(__dirname.length + 1)}: ${m[0]}`);
      }
    }
    expect(mal).toEqual([]);
    // La bienvenida (las dos entradas de la app) y la fila de la cuenta (las dos cuentas).
    expect(usos.length).toBe(4);
  });
});
