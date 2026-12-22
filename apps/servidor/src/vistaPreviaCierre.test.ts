import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error módulo .mjs sin tipos (lo usa el guion de vistas previas)
import * as reglas from '../../../scripts/vista-previa/reglas.mjs';

/**
 * C-VISTAS-PREVIAS-CERRADAS (22 dic 2026, Gerencia): la cuenta de Cloudflare admite 500 Workers y cada
 * rama abre el suyo. El cierre solo corría al BORRAR una rama, y los trenes fusionan sin borrarla: el
 * 22 dic había 500 de 500 (403 vistas previas de ramas ya enteras en main) y ninguna vista previa nueva
 * abría. Además, la lista de ramas solo miraba «fase-*» y daba por borradas las de «claude/fase-…».
 */
type Worker = { id: string; modified_on?: string };
type Plan = { cerrar: string[]; pendientes: number; libres: number; alarma: boolean };
const r = reglas as {
  planCierreVistas: (
    workers: Worker[],
    o: {
      vivas: string[];
      existentes: string[];
      ahora?: number;
      tope?: number;
      margen?: number;
      maximo?: number;
    },
  ) => Plan;
  TOPE_WORKERS: number;
  MARGEN_WORKERS: number;
  QUIETA_S: number;
  ALMACEN: string;
};

const AHORA = Date.parse('2026-12-22T12:00:00Z');
const hace = (horas: number) => new Date(AHORA - horas * 3600_000).toISOString();
const raiz = join(import.meta.dirname, '..', '..', '..');
const guion = readFileSync(join(raiz, 'scripts/vista-previa/vista-previa.mjs'), 'utf8');
const poda = readFileSync(join(raiz, '.github/workflows/vista-previa-podar.yml'), 'utf8');

describe('C-VISTAS-PREVIAS-CERRADAS: la poda cierra los Workers de ramas cerradas', () => {
  const base = { ahora: AHORA, tope: 10, margen: 2 };

  it('cierra la vista previa de una rama entera en main y la de una rama borrada', () => {
    const plan = r.planCierreVistas(
      [
        { id: 'divoox-preview-fusionada', modified_on: hace(30) },
        { id: 'divoox-preview-borrada', modified_on: hace(1) },
      ],
      { ...base, vivas: [], existentes: ['divoox-preview-fusionada'] },
    );
    expect(plan.cerrar.sort()).toEqual(['divoox-preview-borrada', 'divoox-preview-fusionada']);
  });

  it('nunca cierra la de una rama abierta, aunque lleve días quieta', () => {
    const plan = r.planCierreVistas([{ id: 'divoox-preview-abierta', modified_on: hace(500) }], {
      ...base,
      vivas: ['divoox-preview-abierta'],
      existentes: ['divoox-preview-abierta'],
    });
    expect(plan.cerrar).toEqual([]);
  });

  it('una rama entera en main recién publicada espera su gracia (rama nueva sin cambios propios)', () => {
    const w = (h: number) => [{ id: 'divoox-preview-nueva', modified_on: hace(h) }];
    const o = { ...base, vivas: [], existentes: ['divoox-preview-nueva'] };
    const gracia = r.QUIETA_S / 3600;
    expect(r.planCierreVistas(w(gracia - 0.5), o).cerrar).toEqual([]);
    expect(r.planCierreVistas(w(gracia + 0.5), o).cerrar).toEqual(['divoox-preview-nueva']);
    // Sin fecha conocida, con la rama viva en origin: no se cierra por una duda.
    expect(r.planCierreVistas([{ id: 'divoox-preview-nueva' }], o).cerrar).toEqual([]);
  });

  it('nunca toca un Worker que no sea de vista previa ni el almacén compartido', () => {
    const plan = r.planCierreVistas(
      [
        { id: 'tumbite-reloj', modified_on: hace(900) },
        { id: 'tumbite-reloj-produccion', modified_on: hace(900) },
        { id: 'tumbite-tiempo-real', modified_on: hace(900) },
        { id: 'yadominios-web', modified_on: hace(900) },
        { id: r.ALMACEN, modified_on: hace(900) },
      ],
      { ...base, vivas: [], existentes: [] },
    );
    expect(plan.cerrar).toEqual([]);
  });

  it('cierra las más viejas primero, con tope por vuelta, y avisa si quedan pocos lugares', () => {
    const workers = Array.from({ length: 9 }, (_, i) => ({
      id: `divoox-preview-r${i}`,
      modified_on: hace(10 + i),
    }));
    const plan = r.planCierreVistas(workers, { ...base, vivas: [], existentes: [], maximo: 3 });
    expect(plan.cerrar).toEqual(['divoox-preview-r8', 'divoox-preview-r7', 'divoox-preview-r6']);
    expect(plan.pendientes).toBe(6);
    expect(plan.libres).toBe(10 - 9 + 3);
    expect(plan.alarma).toBe(false);
    const lleno = r.planCierreVistas(workers, {
      ...base,
      vivas: workers.map((w) => w.id),
      existentes: workers.map((w) => w.id),
    });
    expect(lleno).toMatchObject({ cerrar: [], libres: 1, alarma: true });
  });

  it('el tope y el margen son los de la cuenta: 500 Workers, alarma con menos de 50 libres', () => {
    expect(r.TOPE_WORKERS).toBe(500);
    expect(r.MARGEN_WORKERS).toBe(50);
  });

  it('el guion mira TODAS las ramas de origin (también «claude/fase-…»), no solo «fase-*»', () => {
    expect(guion).not.toContain("'refs/heads/fase-*'");
    expect(guion).toContain("'+refs/heads/*:refs/remotes/origin/*'");
    // La fecha de cada rama sale de git, no de una llamada a GitHub por rama.
    expect(guion).not.toMatch(/repos\/\$\{repo\}\/branches\//);
  });

  it('la poda programada cierra las vistas previas y tiene la llave de Cloudflare', () => {
    expect(guion).toMatch(/const vistas = await podarVistas\(sk, \{ ensayo, ramas \}\)/);
    expect(guion).toMatch(/vistas\.alarma \|\| vistas\.fallos/);
    // Lo cerrado se comprueba en la cuenta: wrangler puede decir error y haber borrado, o al revés.
    expect(guion).toContain('sigue en la cuenta después de cerrarla');
    expect(guion).not.toContain('`worker ${nombre}: no existía`');
    expect(poda).toContain('CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_TOKEN_VISTAS_PREVIAS }}');
  });
});
