import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * C-ALARMA-APPS-SIN-SUBIR (1 dic 2026, regla de Richard: «todo lo que se haga se manda a revisión de
 * inmediato») — todos los países. Heriberto no veía «Mi equipo» en su Driver de Google Play porque lo
 * nuevo solo se publicó en la web. La alarma diaria suena en rojo si main tiene cambios de una app con
 * más de un día que no están en la última versión mandada a la tienda.
 */
const raiz = (f: string) => fileURLToPath(new URL(`../../../${f}`, import.meta.url).href);
type Cambio = { commit: string; fecha: string; titulo: string };
type Alarma = {
  appsAtrasadas: (
    c: Record<string, Cambio[]>,
    ahora?: Date,
  ) => { app: string; pendientes: number; masViejo?: Cambio }[];
  mensaje: (a: ReturnType<Alarma['appsAtrasadas']>) => string;
  CARPETAS_APP: Record<string, string[]>;
};
const ahora = new Date('2026-12-01T12:00:00Z');
const c = (fecha: string, titulo = 'feat(driver): Mi equipo'): Cambio => ({
  commit: 'a'.repeat(40),
  fecha,
  titulo,
});

describe('C-ALARMA-APPS-SIN-SUBIR', () => {
  it('suena por la app con cambios de más de un día sin subir, y no por lo de hoy', async () => {
    const a = (await import(raiz('scripts/tiendas/alarma-apps-sin-subir.mjs'))) as Alarma;
    const r = a.appsAtrasadas(
      {
        repartidor: [c('2026-12-01T10:00:00Z'), c('2026-11-30T09:00:00Z')],
        cliente: [c('2026-12-01T08:00:00Z')],
        restaurante: [],
      },
      ahora,
    );
    expect(r.map((x) => x.app)).toEqual(['repartidor']);
    expect(r[0]?.pendientes).toBe(2);
    expect(a.mensaje(r)).toMatch(/^🔴 Divoox Driver: 2 cambio\(s\) de main sin mandar a revisión/);
    expect(a.mensaje([])).toMatch(/todo lo de main/);
  });

  it('cada app mira su carpeta y las piezas compartidas', async () => {
    const a = (await import(raiz('scripts/tiendas/alarma-apps-sin-subir.mjs'))) as Alarma;
    for (const app of ['repartidor', 'cliente', 'restaurante'])
      expect(a.CARPETAS_APP[app]).toEqual(
        expect.arrayContaining(['packages/movil/', 'packages/compartido/']),
      );
  });

  it('la subida a Play anota sola la versión y el commit, y el trabajo diario corre la alarma', () => {
    const registro = JSON.parse(
      readFileSync(raiz('scripts/tiendas/versiones-subidas.json'), 'utf8'),
    );
    for (const app of ['repartidor', 'cliente', 'restaurante'])
      expect(registro[app].commit).toMatch(/^[0-9a-f]{40}$/);
    const subir = readFileSync(raiz('scripts/tiendas/publicar-google-play.mjs'), 'utf8');
    expect(subir).toContain('anotarVersionSubida(');
    const y = readFileSync(raiz('.github/workflows/alarma-tiendas.yml'), 'utf8');
    expect(y).toMatch(/schedule:/);
    expect(y).toContain('node scripts/tiendas/alarma-apps-sin-subir.mjs');
    expect(y).toContain('Apps sin subir a la tienda');
  });
});
