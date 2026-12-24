import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const inicio = readFileSync(join(__dirname, 'Inicio.tsx'), 'utf8');
const pantalla = readFileSync(join(__dirname, 'ConfirmarCancelar.tsx'), 'utf8');

/**
 * C-CANCELAR-CON-SEGUNDA-PANTALLA (24 dic 2026, Richard) — todos los países · Merchant.
 * Cancelar un pedido nunca es un toque: botón pequeño y gris, y una segunda pantalla donde lo
 * grande es seguir con el pedido, cancelar va debajo y una X cierra sin hacer nada.
 * En rojo antes: no había botón a la vista y la confirmación era el aviso del sistema.
 */
describe('C-CANCELAR-CON-SEGUNDA-PANTALLA', () => {
  it('el pedido nuevo trae un botón de cancelar pequeño y gris, debajo de aceptar', () => {
    const bloque = inicio.slice(
      inicio.indexOf('const aceptarBloque'),
      inicio.indexOf('// ---------- Inicio'),
    );
    expect(bloque.indexOf('testID="pedido-cancelar"')).toBeGreaterThan(
      bloque.indexOf('tr.aceptarPedido'),
    );
    const enlace = bloque.slice(bloque.indexOf('testID="pedido-cancelar"'));
    expect(enlace).toContain("color: '#666B73'");
    expect(enlace).toContain('fontSize: 13');
  });

  it('tocar cancelar solo abre la segunda pantalla: no llama al servidor', () => {
    const rechazar = inicio.slice(
      inicio.indexOf('function rechazar('),
      inicio.indexOf('if (rest === null)'),
    );
    expect(rechazar).toContain('setPorCancelar(p.id)');
    expect(rechazar).not.toContain('/rechazar');
    expect(inicio).not.toContain('Alert.alert');
  });

  it('la segunda pantalla tiene X, seguir con el pedido arriba y cancelar de verdad debajo', () => {
    const orden = [
      'confirmar-cancelar-cerrar',
      'confirmar-cancelar-seguir',
      'confirmar-cancelar-si',
    ].map((x) => pantalla.indexOf(`testID="${x}"`));
    expect(orden.every((i) => i > 0)).toBe(true);
    expect(orden).toEqual([...orden].sort((a, b) => a - b));
    expect(pantalla).toContain('¿Seguro que quieres cancelar este pedido?');
    expect(pantalla).toContain('Are you sure you want to cancel this order?');
  });

  it('solo el botón de cancelar de la segunda pantalla llama a rechazar', () => {
    expect(inicio.split('/rechazar`').length - 1).toBe(1);
    const uso = inicio.slice(
      inicio.indexOf('<ConfirmarCancelar'),
      inicio.indexOf('{detalle ? (\n        <CabeceraInterna'),
    );
    expect(uso.slice(uso.indexOf('alCancelar='))).toContain('/rechazar`');
  });
});
