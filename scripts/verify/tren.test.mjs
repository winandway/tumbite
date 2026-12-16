import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { esRamaDeTren, veredictoTren } from './tren.mjs';

/**
 * C-TREN-VERDE-ANTES-DE-MAIN (7 dic 2026): el 7 dic el tren subió dos veces a main con la compuerta
 * local en verde y el verify de la nube en rojo (pantallas nuevas sin sus fotos de referencia y una
 * tabla que se salía a 375 px). Producción no publicó. Ahora el tren solo sube con su verify verde.
 */
const SHA = '00040c6245aa00000000000000000000000000aa';
const corrida = (o) => ({
  name: 'verify',
  status: 'completed',
  conclusion: 'success',
  headSha: SHA,
  headBranch: 'fase-tren-16dic',
  ...o,
});

describe('C-TREN-VERDE-ANTES-DE-MAIN', () => {
  it('EN ROJO: sin verify de la nube sobre ese commit, el tren no sube', () => {
    expect(veredictoTren([], SHA).ok).toBe(false);
    expect(veredictoTren([corrida({ name: 'candado-visual' })], SHA).ok).toBe(false);
  });

  it('EN ROJO: un verify en rojo o todavía corriendo no deja subir', () => {
    expect(veredictoTren([corrida({ conclusion: 'failure' })], SHA).ok).toBe(false);
    expect(veredictoTren([corrida({ status: 'in_progress', conclusion: '' })], SHA).ok).toBe(false);
  });

  it('EN ROJO: el verde de OTRO commit (el de antes de regenerar las fotos) no cuenta', () => {
    expect(veredictoTren([corrida({ headSha: 'b'.repeat(40) })], SHA).ok).toBe(false);
  });

  it('con el verify verde sobre ese mismo commit, sube', () => {
    expect(veredictoTren([corrida({})], SHA)).toEqual({ ok: true, falta: [] });
  });

  it('la rama del tren se llama fase-tren-* para que la nube le corra el candado visual', () => {
    expect(esRamaDeTren('fase-tren-4')).toBe(true);
    expect(esRamaDeTren('tren-1')).toBe(false);
    expect(esRamaDeTren('main')).toBe(false);
    const visual = readFileSync(
      join(process.cwd(), '.github', 'workflows', 'candado-visual.yml'),
      'utf8',
    );
    expect(visual).toContain("'fase-*'");
  });

  it('subir empuja a main exactamente el commit que salió verde', () => {
    const guion = readFileSync(join(process.cwd(), 'scripts', 'verify', 'tren.mjs'), 'utf8');
    expect(guion).toContain('if (!v.ok)');
    expect(guion).toContain('`${sha}:refs/heads/main`');
  });
});
