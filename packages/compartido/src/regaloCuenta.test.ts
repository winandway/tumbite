import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { textosRegalo } from './regaloCuenta';

/**
 * C-REGALO-TODAS y C-REGALO-PAGA-TRANSPORTE (1 dic 2026, Richard): la tarjeta regalo dice «Tienes
 * 5 USD de regalo», para qué sirve (el viaje o el envío; las comisiones del conductor o del comercio,
 * NUNCA la comida ni los productos) y, si todavía no puede usarlo, qué le falta.
 */
const raiz = join(__dirname, '..', '..', '..');
const r = (estado: 'listo' | 'por_usar' | 'por_recibir', falta: string[] = []) =>
  ({ monto: 500, moneda: 'USD', estado, falta }) as Parameters<typeof textosRegalo>[0];

describe('C-REGALO-PAGA-TRANSPORTE · lo que dice la tarjeta', () => {
  it('el cliente: paga el viaje o el envío, nunca la comida ni el pedido', () => {
    const es = textosRegalo(r('listo'), 'es', 'cliente');
    expect(es.titulo).toBe('Tienes 5 USD de regalo');
    expect(es.uso).toBe('Úsalo para pagar tu próximo viaje o el envío de tu comida.');
    const en = textosRegalo(r('listo'), 'en', 'cliente');
    expect(en.uso).toBe('Use it to pay for your next ride or your food delivery fee.');
    for (const t of [es.uso, en.uso]) {
      expect(t).not.toMatch(/pedido|order|paga(r)? (tu )?comida|productos?|products?/i);
    }
  });

  it('el conductor y el comercio: las comisiones de Divoox', () => {
    expect(textosRegalo(r('listo'), 'es', 'conductor').uso).toBe(
      'Cubre las comisiones de Divoox de tus próximos viajes.',
    );
    expect(textosRegalo(r('listo'), 'en', 'comercio').uso).toBe(
      'It covers the Divoox fees on your next sales.',
    );
  });

  it('lo que le falta, en palabras', () => {
    expect(
      textosRegalo(r('por_usar', ['vehiculo_aprobado', 'documento']), 'es', 'conductor').estado,
    ).toBe('Para usarlo te falta que aprobemos tu vehículo y subir tu documento.');
    expect(textosRegalo(r('por_recibir', ['confirmar_celular']), 'en', 'cliente').estado).toBe(
      'To receive it you still need to confirm your phone.',
    );
    expect(textosRegalo(r('listo'), 'es', 'cliente').estado).toBeNull();
  });

  it('va en Inicio y en Cuenta de las tres apps y en la web de comercios', () => {
    for (const archivo of [
      'apps/cliente/src/Inicio.tsx',
      'apps/cliente/src/app/account.tsx',
      'apps/repartidor/src/Inicio.tsx',
      'apps/repartidor/src/rediseno/CuentaDriver.tsx',
      'apps/panel/src/panel/TableroRestaurante.tsx',
      'apps/panel/src/panel/MiRestaurante.tsx',
    ])
      expect(readFileSync(join(raiz, archivo), 'utf8'), archivo).toMatch(/<TarjetaRegalo/);
  });

  // C-MERCHANT-SIN-DORMIDOS: en la app de comercios la tarjeta pasa por RegaloComercio (en iPhone no
  // se dibuja). Inicio y Más la usan, y la versión de Android sigue mostrando la tarjeta.
  it('en la app de comercios va por RegaloComercio, que en Android dibuja la tarjeta', () => {
    for (const archivo of ['apps/restaurante/src/Inicio.tsx', 'apps/restaurante/src/Mas.tsx'])
      expect(readFileSync(join(raiz, archivo), 'utf8'), archivo).toMatch(/<RegaloComercio/);
    expect(readFileSync(join(raiz, 'apps/restaurante/src/RegaloComercio.tsx'), 'utf8')).toMatch(
      /<TarjetaRegalo/,
    );
  });
});
