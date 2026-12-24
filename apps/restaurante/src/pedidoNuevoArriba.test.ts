import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const fuente = readFileSync(join(__dirname, 'Inicio.tsx'), 'utf8');

/**
 * C-PEDIDO-NUEVO-ARRIBA (24 dic 2026, Richard, prueba en teléfono real) — todos los países · Merchant.
 * Sonaba la alarma y el pedido quedaba debajo de la tarjeta del local, la cuenta de cobro, el saldo y
 * los contadores: había que deslizar para verlo. «Si tiene las manos ocupadas… le va a ser difícil».
 * En rojo antes: el bloque del pedido nuevo iba después de esas tarjetas y nada subía la pantalla.
 */
describe('C-PEDIDO-NUEVO-ARRIBA: el pedido nuevo es lo primero que se ve', () => {
  it('el bloque del pedido nuevo va antes que la tarjeta del local, la cuenta, el saldo y los contadores', () => {
    const columna = fuente.slice(fuente.indexOf('const columnaNuevos = ('));
    const orden = [
      '{bloqueNuevos}',
      '{tarjetaRestaurante}',
      '<CuentaCobroRestaurante',
      '<SaldoRestaurante',
      '{contadores}',
    ].map((x) => columna.indexOf(x));
    expect(orden.every((i) => i > 0)).toBe(true);
    expect(orden).toEqual([...orden].sort((a, b) => a - b));
  });

  it('con un pedido esperando, los avisos de arriba pasan abajo', () => {
    expect(fuente).toContain('{conPedidoNuevo ? null : avisosDeArriba}');
    expect(fuente).toContain('{conPedidoNuevo ? avisosDeArriba : null}');
  });

  it('al llegar un pedido que no se había visto, vuelve a Inicio y sube al principio', () => {
    const efecto = fuente.slice(
      fuente.indexOf('const nuevosVistos'),
      fuente.indexOf('}, [idsNuevos]);'),
    );
    expect(efecto).toContain("setVista('inicio')");
    expect(efecto).toContain('setDetalleId(null)');
    expect(efecto).toContain('scrollTo({ y: 0, animated: true })');
    expect(fuente).toContain('ref={subir}');
  });
});
