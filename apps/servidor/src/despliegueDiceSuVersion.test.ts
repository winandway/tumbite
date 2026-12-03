import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: módulo de Node sin tipos (el mismo que genera la lista)
import { columnasDelEsquema } from '../../../scripts/generar-columnas.mjs';
import { COLUMNAS } from './esquema';

/**
 * C-DEPLOY-DICE-SU-VERSION y C-ESQUEMA-COMPLETO (3 dic 2026). Dos cosas que confundieron una
 * mañana entera:
 * - El commit de las ramas de despliegue decía «deploy: <punta de main al arrancar>», no la versión
 *   que de verdad se compiló: yapanel-build decía 227d853 y llevaba 856ff60 adentro. Ahora dice la
 *   versión compilada.
 * - lista_espera.avisado_en quedó en el CREATE de schema.sql sin estar en COLUMNAS: las bases que ya
 *   tenían la tabla nunca la recibían, la salud de pruebas quedó en 503 y no se publicó nada más.
 */
const raiz = new URL('../../../', import.meta.url);
const leer = (ruta: string) => readFileSync(fileURLToPath(new URL(ruta, raiz).href), 'utf8');

describe('C-DEPLOY-DICE-SU-VERSION', () => {
  it('los dos despliegues (pruebas y producción) nombran la versión compilada', () => {
    const y = leer('.github/workflows/publicar.yml');
    expect(y.match(/full_commit_message: 'deploy: \$\{\{ env\.VERSION \}\}'/g)).toHaveLength(2);
  });
});

describe('C-ESQUEMA-COMPLETO: la lista de espera', () => {
  it('cada columna de lista_espera agregada después de crearla está también en COLUMNAS', () => {
    const cols: string[] = columnasDelEsquema(leer('schema.sql')).lista_espera;
    // Las columnas con que nació la tabla (antes de C-DISPONIBLE-MUNDO, 10 nov 2026).
    const originales = new Set([
      'id',
      'tipo',
      'zona_id',
      'nombre',
      'correo',
      'telefono',
      'ciudad',
      'codigo_postal',
      'negocio',
      'vehiculo',
      'idioma',
      'creado_en',
    ]);
    const migradas = new Set(COLUMNAS.filter(([t]) => t === 'lista_espera').map(([, c]) => c));
    expect(cols.filter((c) => !originales.has(c) && !migradas.has(c))).toEqual([]);
  });
});
