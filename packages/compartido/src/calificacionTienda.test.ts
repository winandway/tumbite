import { describe, expect, it } from 'vitest';
import { textosRecarga } from './agua';
import { listaEtiquetas } from './etiquetasCalificacion';

/**
 * C-CALIFICAR-TIENDA (11 dic 2026, visto en la prueba del agua en la vista previa) — todos los países.
 * Al calificar un pedido de agua se preguntaba por «La comida», y entregado seguía «de regreso».
 */
describe('C-CALIFICAR-TIENDA: calificar una tienda no habla de comida', () => {
  it('ni en los elogios ni en los motivos, en los dos idiomas', () => {
    for (const para of ['restaurante', 'repartidor'] as const)
      for (const tipo of ['elogios', 'motivos'] as const) {
        const lista = listaEtiquetas(para, tipo, true);
        expect(lista.length).toBeGreaterThan(0);
        const texto = lista.map(([, t]) => `${t.es} | ${t.en}`).join(' | ');
        expect(texto).not.toMatch(
          /comida|plato|sabroso|sabía|porci|caliente|fría|food|flavor|taste|hot|cold|portion/i,
        );
      }
  });

  it('un restaurante sigue leyendo lo de siempre', () => {
    expect(listaEtiquetas('restaurante', 'elogios').map(([c]) => c)).toContain('sabor');
    expect(listaEtiquetas('repartidor', 'elogios')[2]![1].es).toBe('Cuidó la comida');
  });

  it('entregada, la recarga ya no dice «de regreso»', () => {
    expect(textosRecarga('es').etapa('llenos')).toBe('Llenos, de regreso');
    expect(textosRecarga('es').etapa('llenos', 'entregado')).toBe('Entregados');
    expect(textosRecarga('en').etapa('llenos', 'entregado')).toBe('Delivered');
  });
});
