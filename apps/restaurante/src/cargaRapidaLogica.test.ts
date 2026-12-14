import { describe, expect, it } from 'vitest';
import { leerPlanillaMenu, leerPlanillaProductos } from '@tumbite/compartido';
import {
  RAPIDO_VACIO,
  cuerpoPlatoRapido,
  faltaEnRapido,
  filasDeLeidos,
  filasIncompletas,
  planillaDeRevision,
} from './cargaRapidaLogica';

/**
 * C-CARTA-FACIL (14 dic 2026) — todos los países. Solo el nombre y el precio son obligatorios, y lo
 * revisado de la foto de la carta se publica de una sola vez con la planilla que el servidor ya lee.
 */
describe('C-CARTA-FACIL: carga rápida', () => {
  it('solo pide nombre y precio', () => {
    expect(faltaEnRapido({ ...RAPIDO_VACIO, nombre: 'Arepa', precio: '2.50' }, 'USD')).toBeNull();
    expect(faltaEnRapido({ ...RAPIDO_VACIO, nombre: 'A', precio: '2' }, 'USD')).toBe('nombre');
    expect(faltaEnRapido({ ...RAPIDO_VACIO, nombre: 'Arepa', precio: '' }, 'VES')).toBe('precio');
    // Sin foto, sin descripción, sin categoría: se guarda igual.
    const c = cuerpoPlatoRapido(
      { ...RAPIDO_VACIO, nombre: ' Arepa ', precio: '2.50' },
      'USD',
      'es',
    );
    expect(c).toEqual({
      nombreEs: 'Arepa',
      nombreEn: '',
      descripcionEs: '',
      descripcionEn: '',
      precioCentavos: 250,
      imagen: null,
    });
    expect(
      cuerpoPlatoRapido({ ...RAPIDO_VACIO, nombre: 'Taco', precio: '3' }, 'USD', 'en').nombreEn,
    ).toBe('Taco');
  });

  it('lo leído de la carta se revisa sin inventar precios', () => {
    const f = filasDeLeidos(
      [
        {
          nombre: 'Pizza margarita',
          precio: 850,
          descripcion: 'Tomate y queso',
          categoria: 'Pizzas',
        },
        { nombre: 'Jugo natural', precio: null, categoria: 'Bebidas' },
      ],
      'USD',
    );
    expect(f[0]).toMatchObject({ nombre: 'Pizza margarita', precio: '8.50', incluir: true });
    expect(f[1]!.precio).toBe('');
    expect(filasIncompletas(f, 'USD')).toBe(1);
  });

  it('la planilla de un restaurante la acepta el lector del servidor, fila por fila', () => {
    const filas = filasDeLeidos(
      [
        {
          nombre: 'Pizza, la "especial"',
          precio: 1250,
          descripcion: 'Con todo',
          categoria: 'Pizzas',
        },
        { nombre: 'Jugo', precio: null },
        { nombre: 'Tequeños', precio: 500 },
      ],
      'VES',
    );
    filas[2]!.incluir = false;
    const { csv, cuantos } = planillaDeRevision(filas, 'menu', 'VES');
    expect(cuantos).toBe(1);
    const r = leerPlanillaMenu(csv, 'es', 'VES');
    expect(r.errores).toEqual([]);
    expect(r.validos.map((v) => v.plato)).toEqual([
      expect.objectContaining({
        nombreEs: 'Pizza, la "especial"',
        descripcionEs: 'Con todo',
        categoria: 'Pizzas',
        precioCentavos: 1250,
        disponible: true,
      }),
    ]);
  });

  it('la planilla de una tienda la acepta el lector del servidor, con categoría General si falta', () => {
    const filas = filasDeLeidos([{ nombre: 'Botellón de agua 20 L', precio: 150 }], 'USD');
    const { csv } = planillaDeRevision(filas, 'tienda', 'USD', 'PRUEBA');
    const r = leerPlanillaProductos(csv, 'es');
    expect(r.errores).toEqual([]);
    expect(r.validas).toHaveLength(1);
    expect(JSON.stringify(r.validas[0])).toContain('General');
    expect(JSON.stringify(r.validas[0])).toContain('150');
  });
});
