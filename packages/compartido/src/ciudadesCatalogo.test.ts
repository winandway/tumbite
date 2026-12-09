import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  csvPenetracion,
  ejePorDefecto,
  errorCiudadEnIdioma,
  leerFilaCiudad,
  ordenarCiudades,
  sumaPorEje,
  ciudadDeLugar,
  leerImportacionCiudades,
  municipioCoincide,
  penetracionEscrita,
  penetracionPorCiudad,
} from './ciudadesCatalogo';

/**
 * C-CIUDADES-MUNICIPIOS (8 dic 2026) — Venezuela. La lista de Richard se lee tal cual, el municipio
 * escrito corto («Revenga») se casa con el del catálogo de lugares («José Rafael Revenga») y cada cuenta
 * cae en UNA sola ciudad.
 */
const ARAGUA = JSON.parse(
  readFileSync(join(__dirname, 'ciudadesCatalogo.aragua.json'), 'utf8'),
) as unknown[];

describe('C-CIUDADES-MUNICIPIOS: el catálogo de ciudades', () => {
  it('la lista de Aragua de Richard entra entera, con el código del estado y la zona elegida', () => {
    const r = leerImportacionCiudades(ARAGUA, { zonaPorDefecto: 'VE-ARA-MARACAY' });
    expect(r.errores).toEqual([]);
    expect(r.ciudades).toHaveLength(18);
    expect(r.ciudades[0]).toMatchObject({
      id: 'VE-D-girardot-maracay',
      estadoCodigo: 'D',
      estado: 'Aragua',
      habitantes: 475000,
      prioridad: 1,
      zonaId: 'VE-ARA-MARACAY',
    });
    expect(r.ciudades.find((c) => c.ciudad === 'Barbacoas')?.municipio).toBe('Urdaneta');
  });

  it('cada fila rota dice su número y su porqué; las buenas no se pierden', () => {
    const r = leerImportacionCiudades([
      {
        estado: 'Aragua',
        ciudad: 'Cagua',
        municipio: 'Sucre',
        habitantes_estimados: 1,
        prioridad: 2,
      },
      { estado: 'Atlántida', ciudad: 'X', municipio: 'Y', habitantes_estimados: 1, prioridad: 2 },
      { estado: 'Aragua', ciudad: 'Z', municipio: 'Sucre', habitantes_estimados: -4, prioridad: 2 },
      { estado: 'Aragua', ciudad: 'W', municipio: '', habitantes_estimados: 1, prioridad: 2 },
    ]);
    expect(r.ciudades.map((c) => c.ciudad)).toEqual(['Cagua']);
    expect(r.errores.map((e) => e.fila)).toEqual([2, 3, 4]);
    expect(leerImportacionCiudades({ hola: 1 }).errores[0]?.error).toMatch(/lista de ciudades/);
  });

  it('el municipio corto se casa con el largo, sin acentos, por palabras completas', () => {
    expect(municipioCoincide('Revenga', 'José Rafael Revenga')).toBe(true);
    expect(municipioCoincide('Costa de Oro', 'Ocumare de La Costa de Oro')).toBe(true);
    expect(municipioCoincide('José Ángel Lamas', 'José Angel Lamas')).toBe(true);
    expect(municipioCoincide('Sucre', 'Sucreña')).toBe(false);
    expect(municipioCoincide('Libertador', 'Girardot')).toBe(false);
  });

  it('cada cuenta cae en UNA ciudad: el municipio exacto gana al contenido y el nombre de la ciudad desempata', () => {
    const { ciudades } = leerImportacionCiudades([
      {
        estado: 'Carabobo',
        ciudad: 'Valencia',
        municipio: 'Valencia',
        habitantes_estimados: 900,
        prioridad: 1,
      },
      {
        estado: 'Carabobo',
        ciudad: 'Tocuyito',
        municipio: 'Libertador',
        habitantes_estimados: 200,
        prioridad: 1,
      },
      {
        estado: 'Carabobo',
        ciudad: 'Independencia',
        municipio: 'Libertador',
        habitantes_estimados: 50,
        prioridad: 2,
      },
    ]);
    expect(ciudadDeLugar(ciudades, 'G', 'Libertador', 'Independencia')?.ciudad).toBe(
      'Independencia',
    );
    // Un pueblo de Libertador que no está en el catálogo va a la más poblada del municipio.
    expect(ciudadDeLugar(ciudades, 'G', 'Libertador', 'Las Manzanas')?.ciudad).toBe('Tocuyito');
    expect(ciudadDeLugar(ciudades, 'G', 'Guacara', 'Guacara')).toBeNull();
    expect(ciudadDeLugar(ciudades, 'D', 'Valencia', 'Valencia')).toBeNull();
    const filas = penetracionPorCiudad(ciudades, [
      {
        estado: 'G',
        municipio: 'Libertador',
        ciudad: 'Las Manzanas',
        clientes: 2,
        conductores: 1,
        comercios: 0,
        verificados: 1,
        pendientes: 0,
      },
      {
        estado: 'G',
        municipio: 'Valencia',
        ciudad: 'Valencia',
        clientes: 9,
        conductores: 0,
        comercios: 0,
        verificados: 0,
        pendientes: 0,
      },
    ]);
    expect(filas.find((f) => f.ciudad === 'Tocuyito')).toMatchObject({
      registrados: 3,
      verificados: 1,
      penetracion: 1.5,
    });
    expect(filas.find((f) => f.ciudad === 'Valencia')).toMatchObject({
      registrados: 9,
      penetracion: 1,
    });
    expect(filas.find((f) => f.ciudad === 'Independencia')).toMatchObject({
      registrados: 0,
      penetracion: 0,
    });
  });

  it('la penetración se escribe con sus decimales y nunca «0 %» si hay alguien', () => {
    expect(penetracionEscrita(1.5, 'es')).toBe('1,5 %');
    expect(penetracionEscrita(0.04, 'en')).toBe('0.04 %');
    expect(penetracionEscrita(0, 'es')).toBe('0 %');
    expect(penetracionEscrita(0.0002, 'es')).toBe('menos de 0,001 %');
    expect(penetracionEscrita(null, 'es')).toBe('—');
  });

  it('los errores de la importación se leen en inglés en el panel en inglés', () => {
    const { errores } = leerImportacionCiudades([
      { estado: 'Ohio', ciudad: 'X', municipio: 'Y', habitantes_estimados: 1, prioridad: 1 },
      { estado: 'Aragua', ciudad: 'X', municipio: 'Y', habitantes_estimados: 1, prioridad: 7 },
    ]);
    expect(errores.map((e) => errorCiudadEnIdioma(e.error, 'en'))).toEqual([
      '“Ohio” is not a state of this country.',
      'Priority goes from 1 to 3.',
    ]);
    expect(errorCiudadEnIdioma('La prioridad va del 1 al 3.', 'es')).toBe(
      'La prioridad va del 1 al 3.',
    );
  });

  it('cada prioridad de Aragua y Carabobo trae su eje; un eje escrito manda', () => {
    const fila = {
      estado: 'Carabobo',
      ciudad: 'Guacara',
      municipio: 'Guacara',
      habitantes_estimados: 1,
      prioridad: 2,
    };
    const r = leerFilaCiudad(fila);
    expect(r.ok && r.ciudad.eje).toBe('Eje Oriental e Industrial');
    const propio = leerFilaCiudad({ ...fila, eje: 'Ruta 1' });
    expect(propio.ok && propio.ciudad.eje).toBe('Ruta 1');
    const otroEstado = leerFilaCiudad({ ...fila, estado: 'Lara' });
    expect(otroEstado.ok && otroEstado.ciudad.eje).toBe('');
    expect(ejePorDefecto('VE', 'D', 3)).toBe('Costa, Montaña y Sur');
  });

  it('suma habitantes por eje, ordena por habitantes o prioridad y exporta el CSV sin fórmulas', () => {
    const base = leerImportacionCiudades([
      {
        estado: 'Aragua',
        ciudad: 'Maracay',
        municipio: 'Girardot',
        habitantes_estimados: 400,
        prioridad: 1,
      },
      {
        estado: 'Aragua',
        ciudad: 'Turmero',
        municipio: 'Santiago Mariño',
        habitantes_estimados: 600,
        prioridad: 1,
      },
      {
        estado: 'Aragua',
        ciudad: 'Cagua',
        municipio: 'Sucre',
        habitantes_estimados: 900,
        prioridad: 2,
        eje: '=HYPERLINK("x")',
      },
    ]).ciudades;
    const filas = penetracionPorCiudad(base, [
      {
        estado: 'D',
        municipio: 'Girardot',
        ciudad: 'Maracay',
        clientes: 4,
        conductores: 0,
        comercios: 0,
        verificados: 0,
        pendientes: 0,
      },
    ]);
    expect(sumaPorEje(filas)).toEqual([
      {
        eje: 'Gran Maracay',
        prioridad: 1,
        ciudades: 2,
        habitantes: 1000,
        registrados: 4,
        penetracion: 0.4,
      },
      {
        eje: '=HYPERLINK("x")',
        prioridad: 2,
        ciudades: 1,
        habitantes: 900,
        registrados: 0,
        penetracion: 0,
      },
    ]);
    expect(ordenarCiudades(filas, 'habitantes').map((f) => f.ciudad)).toEqual([
      'Cagua',
      'Turmero',
      'Maracay',
    ]);
    expect(ordenarCiudades(filas, 'prioridad').map((f) => f.ciudad)).toEqual([
      'Turmero',
      'Maracay',
      'Cagua',
    ]);
    expect(ordenarCiudades(filas, 'habitantes', true).map((f) => f.ciudad)).toEqual([
      'Maracay',
      'Turmero',
      'Cagua',
    ]);
    const csv = csvPenetracion(filas, 'es')
      .replace(/^\uFEFF/, '')
      .split('\r\n');
    expect(csv[0]).toBe(
      'Estado,Ciudad,Municipio,Eje,Prioridad,Zona,Habitantes estimados,Clientes,Conductores,Comercios,Registrados,Penetración (%),Verificados,Pendientes',
    );
    expect(csv).toContain('Aragua,Maracay,Girardot,Gran Maracay,1,,400,4,0,0,4,1,0,0');
    // Una celda que empieza con «=» no se vuelve fórmula en la hoja de cálculo.
    expect(csv.find((l) => l.includes('Cagua'))).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csvPenetracion(filas, 'en').split('\r\n')[0]).toContain('Estimated population');
  });
});
