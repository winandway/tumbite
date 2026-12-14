import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-REGALO-COMERCIO-TARJETA-UNA-VEZ (14 dic 2026, Richard por Gerencia, tras ver el inicio de Villa
 * Recarga en Merchant; todos los países). La tarjeta grande del regalo sale UNA vez en Inicio, con su
 * botón para cerrarla, y se marca vista en el servidor; después el saldo de regalo es una línea
 * discreta en «Más». Nunca una tarjeta fija en el inicio. La web tiene su prueba de pantalla
 * (TarjetaRegaloWeb.test.tsx); aquí se cuida que Merchant use las piezas correctas.
 */
const leer = (...p: string[]) => readFileSync(join(__dirname, ...p), 'utf8');
const inicio = leer('Inicio.tsx');
const mas = leer('Mas.tsx');
const driverInicio = leer('..', '..', 'repartidor', 'src', 'Inicio.tsx');
const driverCuenta = leer('..', '..', 'repartidor', 'src', 'rediseno', 'CuentaDriver.tsx');
const pieza = leer('..', '..', '..', 'packages', 'movil', 'src', 'TarjetaRegalo.tsx');

describe('C-REGALO-COMERCIO-TARJETA-UNA-VEZ · Merchant', () => {
  it('Inicio y Más no pintan la tarjeta fija', () => {
    expect(inicio).not.toMatch(/<TarjetaRegaloCuenta quien="comercio"/);
    expect(mas).not.toMatch(/<TarjetaRegaloCuenta quien="comercio"/);
  });

  it('Inicio la muestra una vez; Más lleva la línea del saldo', () => {
    expect(inicio).toMatch(/<TarjetaRegaloUnaVez\b/);
    expect(mas).toMatch(/<LineaSaldoRegalo\b/);
  });

  it('C-REGALO-TARJETA-UNA-VEZ · Driver: igual, una vez en Inicio y una línea en Cuenta', () => {
    expect(driverInicio).not.toMatch(/<TarjetaRegalo regalo=/);
    expect(driverCuenta).not.toMatch(/<TarjetaRegalo regalo=/);
    expect(driverInicio).toMatch(/<TarjetaRegaloUnaVezVista\b[^>]*quien="conductor"/);
    expect(driverCuenta).toMatch(/<LineaSaldoRegaloVista\b[^>]*quien="conductor"/);
  });

  it('la pieza respeta «vista», la marca en el servidor y se puede cerrar', () => {
    const una = pieza.slice(pieza.indexOf('export function TarjetaRegaloUnaVezVista'));
    expect(una.length).toBeGreaterThan(100);
    expect(una).toMatch(/regalo\.vista/);
    expect(una).toMatch(/'\/datos\/cuentas\/yo\/regalo\/vista'/);
    expect(una).toMatch(/Cerrar la tarjeta regalo/);
    expect(pieza).toMatch(/lineaSaldoRegalo\(/);
  });
});
