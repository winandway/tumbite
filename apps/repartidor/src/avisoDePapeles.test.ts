import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { esAvisoDePapeles } from '@tumbite/movil/src/avisosPrimerPlanoRegla';

/**
 * C-AVISO-DE-PAPELES-ABRE-PAPELES (25 dic 2026) — todos los países. Tocar en el celular un aviso de
 * papeles abre «Tus papeles». El servidor los manda con `tipo: 'papeles'`; Driver no tenía regla para
 * ese tipo y el toque no llevaba a ninguna parte.
 */
const RAIZ = join(__dirname, '..', '..', '..');
const leer = (ruta: string) => readFileSync(join(RAIZ, ruta), 'utf8');
function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const r = join(dir, n);
    if (statSync(r).isDirectory()) return archivos(r);
    return /\.ts$/.test(n) && !/\.test\.ts$/.test(n) ? [r] : [];
  });
}

describe('C-AVISO-DE-PAPELES-ABRE-PAPELES', () => {
  it('reconoce el aviso de papeles y no confunde los demás', () => {
    expect(esAvisoDePapeles({ tipo: 'papeles' })).toBe(true);
    expect(esAvisoDePapeles({ tipo: 'papeles', documento: 'licencia' })).toBe(true);
    expect(esAvisoDePapeles({ tipo: 'papeles', paso: 'cara' })).toBe(true);
    expect(esAvisoDePapeles({ tipo: 'oferta_operacion', operacionId: 'x' })).toBe(false);
    expect(esAvisoDePapeles({ tipo: 'aviso_general', avisoId: 'x' })).toBe(false);
    expect(esAvisoDePapeles({})).toBe(false);
    expect(esAvisoDePapeles(null)).toBe(false);
  });

  it('el servidor sigue mandando esos avisos con el tipo que Driver reconoce', () => {
    const conTipo = archivos(join(RAIZ, 'apps', 'servidor', 'src')).filter((f) =>
      /datos: \{ tipo: 'papeles'/.test(readFileSync(f, 'utf8')),
    );
    // Pedir un papel de nuevo, la activación, el plazo y la verificación: si desaparecen todos, el
    // tipo cambió de nombre y esta regla quedó hablando sola.
    expect(conTipo.length).toBeGreaterThanOrEqual(4);
  });

  it('al tocarlo, Driver abre «Tus papeles» con los papeles leídos de nuevo', () => {
    const inicio = leer('apps/repartidor/src/Inicio.tsx');
    const toque = inicio.slice(
      inicio.indexOf('const alTocarAviso = useCallback('),
      inicio.indexOf('useToqueAviso(alTocarAviso);'),
    );
    expect(toque).toMatch(
      /if \(esAvisoDePapeles\(d\)\) \{[\s\S]{0,160}void recargarPapeles\(\);\s*setVista\('papeles'\);\s*return;/,
    );
    // Va antes de las demás reglas: un aviso de papeles no cae en otra pantalla.
    expect(toque.indexOf('esAvisoDePapeles(d)')).toBeLessThan(toque.indexOf("'aviso_general'"));
    // La función que relee los papeles viaja en las dependencias (si no, se usaría una vieja).
    expect(toque).toMatch(/\[api, idioma, recargarPapeles, cargarFaltas\]/);
  });
});
