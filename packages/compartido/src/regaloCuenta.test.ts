import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { textosRegalo } from './regaloCuenta';

/**
 * C-REGALO-TODAS (1 dic 2026, Richard): la tarjeta regalo dice «Tienes 5 USD de regalo» y, si todavía
 * no puede usarlo, qué le falta. Está en Inicio y en Cuenta de la app de clientes y de Driver.
 */
const raiz = join(__dirname, '..', '..', '..');
describe('C-REGALO-TODAS · la tarjeta regalo', () => {
  it('dice el regalo y lo que falta, en los dos idiomas', () => {
    const listo = textosRegalo(
      { monto: 500, moneda: 'USD', estado: 'listo', falta: [] },
      'es',
      'cliente',
    );
    expect(listo.titulo).toBe('Tienes 5 USD de regalo');
    expect(listo.detalle).toMatch(/Ya está en tu saldo/);
    const porUsar = textosRegalo(
      { monto: 500, moneda: 'USD', estado: 'por_usar', falta: ['vehiculo_aprobado', 'documento'] },
      'es',
      'conductor',
    );
    expect(porUsar.detalle).toBe(
      'Ya está en tu saldo. Para usarlo te falta que aprobemos tu vehículo y subir tu documento.',
    );
    const recibir = textosRegalo(
      { monto: 500, moneda: 'USD', estado: 'por_recibir', falta: ['confirmar_celular'] },
      'en',
      'cliente',
    );
    expect(recibir.titulo).toBe('You have 5 USD as a gift');
    expect(recibir.detalle).toMatch(/confirm your phone/);
  });

  it('va en Inicio y en Cuenta de las dos apps', () => {
    for (const [archivo, pieza] of [
      ['apps/cliente/src/Inicio.tsx', 'TarjetaRegaloCuenta'],
      ['apps/cliente/src/app/account.tsx', 'TarjetaRegaloCuenta'],
      ['apps/repartidor/src/Inicio.tsx', 'TarjetaRegalo'],
      ['apps/repartidor/src/rediseno/CuentaDriver.tsx', 'TarjetaRegalo'],
    ])
      expect(readFileSync(join(raiz, archivo!), 'utf8'), archivo).toContain(`<${pieza} `);
  });
});
