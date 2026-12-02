import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cierraPorSesionTerminada } from './sesionBorrado';

/**
 * C-BORRAR-SIN-CARRERA (2 dic 2026, prueba inestable de Merchant en la nube) — todos los países y las
 * tres apps. Al borrar la cuenta, una consulta en el aire volvía con «sesión terminada» y la app
 * mostraba «Tu sesión terminó» en vez de «Tu cuenta quedó borrada».
 */
const leer = (ruta: string) => readFileSync(join(__dirname, '..', '..', '..', ruta), 'utf8');

describe('C-BORRAR-SIN-CARRERA', () => {
  it('la regla: el 401 de la llave de ahora cierra la sesión, salvo mientras se borra la cuenta', () => {
    expect(cierraPorSesionTerminada({ llaveVencida: 'a', token: 'a', borrandoCuenta: false })).toBe(
      true,
    );
    expect(cierraPorSesionTerminada({ llaveVencida: 'a', token: 'a', borrandoCuenta: true })).toBe(
      false,
    );
    // Una respuesta vieja (de otra llave) nunca cierra la sesión nueva.
    expect(cierraPorSesionTerminada({ llaveVencida: 'a', token: 'b', borrandoCuenta: false })).toBe(
      false,
    );
    expect(
      cierraPorSesionTerminada({ llaveVencida: null, token: 'a', borrandoCuenta: false }),
    ).toBe(false);
  });

  it('la sesión usa la regla y la ventana de borrar avisa ANTES de pedir el borrado', () => {
    const sesion = leer('packages/movil/src/sesion.tsx');
    expect(sesion).toContain('cierraPorSesionTerminada({ llaveVencida, token, borrandoCuenta');
    const ventana = leer('packages/movil/src/OpcionesCuenta.tsx');
    const aviso = ventana.indexOf('borrandoCuenta(true)');
    const pedido = ventana.indexOf("api.pedir('DELETE', `/datos/cuentas/yo");
    expect(aviso).toBeGreaterThan(-1);
    expect(aviso).toBeLessThan(pedido);
    // Si el borrado falla, la sesión vuelve a cerrarse sola cuando vence.
    expect(ventana).toContain('borrandoCuenta(false)');
  });
});
