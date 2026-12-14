import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-GRUPO-SOLO-CONDUCTORES (14 dic 2026, emergencia por orden de Richard) — todos los países · app
 * Divoox y su web. Los clientes entraban a los grupos de WhatsApp de conductores y gerentes porque la
 * app de clientes mostraba la bienvenida con «Entrar al grupo» y «Grupo de tu zona». La app de clientes
 * no muestra ni pide el grupo de la zona. Si algún día hay un grupo de clientes, será otro enlace aparte.
 */
describe('C-GRUPO-SOLO-CONDUCTORES en la app de clientes', () => {
  it('ninguna pantalla de la app ni de la web de clientes muestra o pide el grupo de la zona', () => {
    const archivos: string[] = [];
    const recorrer = (d: string) => {
      for (const n of readdirSync(d)) {
        const r = join(d, n);
        if (statSync(r).isDirectory()) recorrer(r);
        else if (/\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n)) archivos.push(r);
      }
    };
    recorrer(__dirname);
    expect(archivos.length).toBeGreaterThan(50);
    const conGrupo = archivos.filter((a) =>
      /BienvenidaGrupoZona|FilaGrupoZona|useGrupoZona|abrirGrupoZona|grupo-zona|\.grupoZona\(/.test(
        readFileSync(a, 'utf8'),
      ),
    );
    expect(conGrupo.map((a) => a.slice(__dirname.length + 1))).toEqual([]);
  });
});
