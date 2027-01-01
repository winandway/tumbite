/* eslint-disable security/detect-unsafe-regex -- lee el código del propio repositorio */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import {
  CONFIG_COLA_DE_ZONA,
  CONFIG_DE_CADA_BASE,
  CONFIG_DE_UNA_FILA,
  CONFIG_MARCAS,
  copiarConfigDeFilas,
  copiarMarcasDeConfig,
  pasarColasDeZona,
} from './clavesDeConfig';
import { CONFIG_GLOBAL } from './mudanza';
import { crearBasePruebas } from './pruebas/d1';
import { replicarGlobales } from './replicaGlobal';

/**
 * C-CONFIG-CON-DESTINO (1 ene 2027) — Venezuela. Comprobado en ROJO: sin estas listas faltaban en la base
 * del estado los porcentajes de los Gerentes, los topes de saldo y las marcas de reparaciones ya hechas.
 */
const RAIZ = fileURLToPath(new URL('.', import.meta.url).href);
const archivos = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory()
      ? f.name === 'pruebas'
        ? []
        : archivos(join(d, f.name))
      : /\.ts$/.test(f.name) && !/\.test\.ts$/.test(f.name)
        ? [join(d, f.name)]
        : [],
  );

/** Las claves escritas en el código: en el SQL de `config` o en una constante de un archivo que la usa. */
function clavesDelCodigo(): Map<string, string> {
  const r = new Map<string, string>();
  for (const a of archivos(RAIZ)) {
    const t = readFileSync(a, 'utf8');
    if (!/\b(INTO|FROM|UPDATE) config\b/.test(t)) continue;
    const poner = (k: string | undefined) => {
      const limpia = (k ?? '').replace(/\$\{[^}]*\}.*$/, '').replace(/%$/, '');
      if (/^[a-z][a-z0-9_:.-]{3,}$/.test(limpia)) r.set(limpia, a.slice(RAIZ.length));
    };
    for (const m of t.matchAll(/\b(?:INTO|FROM|UPDATE) config\b[\s\S]{0,260}/g)) {
      const trozo = m[0].split(';')[0] ?? '';
      for (const k of trozo.matchAll(/clave\s*(?:=|LIKE)\s*'([^']+)'/g)) poner(k[1]);
      poner(/VALUES\s*\(\s*'([^']+)'/.exec(trozo)?.[1]);
      poner(/\.bind\(\s*['`]([^'`]+)['`]/.exec(trozo)?.[1]);
    }
    for (const m of t.matchAll(
      /const (?:CLAVE|MARCA|PREFIJO|CONFIG|LLAVE)[A-Z0-9_]*(?::[^=\n]+)?\s*=\s*['`]([^'`\n]+)['`]/g,
    ))
      poner(m[1]);
  }
  return r;
}

/** Constantes con nombre de clave que no son de `config`. */
const NO_SON_CONFIG = new Set(['solucion:', 'camion-']);

it('cada clave de config del código tiene su destino en UNA sola lista', () => {
  const listas = [
    CONFIG_GLOBAL,
    CONFIG_MARCAS,
    CONFIG_DE_UNA_FILA,
    CONFIG_COLA_DE_ZONA,
    CONFIG_DE_CADA_BASE,
  ];
  const claves = clavesDelCodigo();
  expect(claves.size).toBeGreaterThan(80);
  const malas = [...claves].flatMap(([k, a]) => {
    if (NO_SON_CONFIG.has(k)) return [];
    const n = listas.filter((l) => l.some((r) => r.test(k))).length;
    return n === 1 ? [] : [`${k} (${a}): en ${n} listas`];
  });
  expect(malas).toEqual([]);
});

it('las marcas, los ajustes de una fila y los pedidos por ciudad llegan a donde les toca', async () => {
  const central = crearBasePruebas();
  const celda = crearBasePruebas();
  const pon = (db: D1Database, clave: string, valor = '1') =>
    db
      .prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)')
      .bind(clave, valor)
      .run();
  const lee = (db: D1Database, clave: string) =>
    db.prepare('SELECT valor FROM config WHERE clave = ?').bind(clave).first('valor');
  await pon(central, 'reparacion:pais:v2', 'hecha');
  await pon(central, 'reloj_marca', 'central');
  await pon(central, 'tabulador_flota:s1', 'suya');
  await pon(central, 'tabulador_flota:s2', 'de otro estado');
  await pon(central, 'zona_activar:VE-CAR-VALENCIA', '{}');
  await pon(central, 'zona_activar:VE-MER-ELVIGIA', '{}');
  await pon(central, 'gerentes:porcentajes', '{"x":1}');
  await pon(central, 'zona_exige_panico:VE-CAR-VALENCIA', 'si');

  await copiarMarcasDeConfig(central, celda);
  expect(await lee(celda, 'reparacion:pais:v2')).toBe('hecha');
  expect(await lee(celda, 'reloj_marca')).toBeNull();

  await copiarConfigDeFilas(central, celda, new Set(['s1']));
  expect(await lee(celda, 'tabulador_flota:s1')).toBe('suya');
  expect(await lee(celda, 'tabulador_flota:s2')).toBeNull();

  const pasadas = await pasarColasDeZona(central, async (z) =>
    z.startsWith('VE-CAR-') ? celda : null,
  );
  expect(pasadas).toBe(1);
  expect(await lee(celda, 'zona_activar:VE-CAR-VALENCIA')).toBe('{}');
  expect(await lee(central, 'zona_activar:VE-CAR-VALENCIA')).toBeNull();
  expect(await lee(central, 'zona_activar:VE-MER-ELVIGIA')).toBe('{}');

  await replicarGlobales(central, celda);
  expect(await lee(celda, 'gerentes:porcentajes')).toBe('{"x":1}');
  expect(await lee(celda, 'zona_exige_panico:VE-CAR-VALENCIA')).toBe('si');
  await central.prepare("DELETE FROM config WHERE clave LIKE 'zona_exige_panico:%'").run();
  await replicarGlobales(central, celda);
  expect(await lee(celda, 'zona_exige_panico:VE-CAR-VALENCIA')).toBeNull();
});
