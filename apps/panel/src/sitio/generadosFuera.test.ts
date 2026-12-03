import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CIUDADES_ABIERTAS_PUBLICADAS, PAISES_ABIERTOS_PUBLICADOS } from './paisesAbiertos';
import { TARIFAS_PUBLICADAS } from './tarifasCiudades';

/**
 * C-GENERADOS-FUERA (2 dic 2026, Gerencia): la compilación de la web pregunta a producción qué países y
 * ciudades están abiertos y sus precios (`scripts/estado-paises.mjs`). Antes reescribía
 * `paisesAbiertos.json` y `tarifasCiudades.json`, que están en el repositorio: cada compilación
 * ensuciaba la copia de trabajo y las pruebas de otras sesiones leían datos de producción y fallaban.
 * Ahora lo generado va a `src/sitio/generado/` (ignorado por git) y las pruebas usan los datos fijos.
 */
const PANEL = join(__dirname, '..', '..');
const RAIZ = join(PANEL, '..', '..');
const FIJO_PAISES = join(__dirname, 'paisesAbiertos.json');
const FIJO_TARIFAS = join(__dirname, 'tarifasCiudades.json');

describe('C-GENERADOS-FUERA', () => {
  it('compilar con lo que dice producción no toca ningún archivo del repositorio', async () => {
    const antes = [readFileSync(FIJO_PAISES, 'utf8'), readFileSync(FIJO_TARIFAS, 'utf8')];
    // Lo generado de verdad (de una compilación anterior) se devuelve al terminar.
    const generados = ['paisesAbiertos.json', 'tarifasCiudades.json'].map((n) => {
      const ruta = join(__dirname, 'generado', n);
      return { ruta, previo: existsSync(ruta) ? readFileSync(ruta, 'utf8') : null };
    });
    // Un «producción» falso con un país y una ciudad nuevos y sus precios.
    const servidor = createServer((req, res) => {
      res.setHeader('content-type', 'application/json');
      if (req.url === '/datos/web/paises')
        return res.end(
          JSON.stringify({
            paises: { ZZ: [{ id: 'moto', es: 'Moto', en: 'Moto' }] },
            ciudades: { ZZ: { 'ciudad-de-prueba': [{ id: 'moto', es: 'Moto', en: 'Moto' }] } },
          }),
        );
      res.statusCode = 404;
      res.end('{}');
    });
    await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', () => r()));
    const { port } = servidor.address() as { port: number };
    try {
      await new Promise<void>((resolve, reject) => {
        const p = spawn(process.execPath, [join(PANEL, 'scripts', 'estado-paises.mjs')], {
          cwd: PANEL,
          env: {
            ...process.env,
            DIVOOX_ESTADO_URL: `http://127.0.0.1:${port}`,
            DIVOOX_ESTADO_SIN_RED: '',
          },
          stdio: 'ignore',
        });
        p.on('exit', (c) => (c === 0 ? resolve() : reject(new Error(`salió con ${c}`))));
      });
    } finally {
      servidor.close();
    }
    expect([readFileSync(FIJO_PAISES, 'utf8'), readFileSync(FIJO_TARIFAS, 'utf8')]).toEqual(antes);
    // Lo de producción quedó en la carpeta ignorada.
    const generado = JSON.parse(
      readFileSync(join(__dirname, 'generado', 'paisesAbiertos.json'), 'utf8'),
    ) as { paises: Record<string, unknown> };
    expect(Object.keys(generado.paises)).toEqual(['ZZ']);
    const ignorado = execFileSync(
      'git',
      ['check-ignore', join(__dirname, 'generado', 'paisesAbiertos.json')],
      {
        cwd: RAIZ,
      },
    )
      .toString()
      .trim();
    expect(ignorado).toContain('generado');
    for (const g of generados)
      if (g.previo === null) rmSync(g.ruta, { force: true });
      else writeFileSync(g.ruta, g.previo);
  }, 30_000);

  it('las pruebas leen los datos fijos del repositorio, nunca lo generado', () => {
    const fijo = JSON.parse(readFileSync(FIJO_PAISES, 'utf8')) as {
      paises: unknown;
      ciudades?: unknown;
    };
    expect(PAISES_ABIERTOS_PUBLICADOS).toEqual(fijo.paises);
    expect(CIUDADES_ABIERTAS_PUBLICADAS).toEqual(fijo.ciudades ?? {});
    expect(TARIFAS_PUBLICADAS).toEqual(
      (JSON.parse(readFileSync(FIJO_TARIFAS, 'utf8')) as { tarifas: unknown }).tarifas,
    );
  });
});
