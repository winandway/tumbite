import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { rotuloClienteFijo, textoOfertaConfianza } from './agendaFijos';

/**
 * C-VIAJE-DIRECTO (17 dic 2026): el conductor sabe de un vistazo que el pasajero que tiene al lado
 * lo pidió con su código, y tiene su código y su QR a la mano en Cuenta.
 */
describe('C-VIAJE-DIRECTO en Driver', () => {
  it('la oferta dice «Viaje directo: Marta» y que cobre solo el precio de Divoox', () => {
    const o = { deConfianza: true, directo: true, clienteNombre: 'Marta' };
    expect(rotuloClienteFijo(o, 'es')).toBe('Viaje directo: Marta');
    expect(rotuloClienteFijo(o, 'en')).toBe('Direct ride: Marta');
    expect(textoOfertaConfianza(o, 'es')[0]).toContain('cobra solo el precio de Divoox');
    expect(textoOfertaConfianza(o, 'en')[0]).toContain('charge only the Divoox price');
    // El cliente fijo de siempre sigue igual.
    expect(rotuloClienteFijo({ deConfianza: true, clienteNombre: 'Marta' }, 'es')).toBe(
      'Cliente fijo: Marta',
    );
  });
  it('«Mi código para pasajeros» está en Cuenta y muestra el número grande y el QR', () => {
    const cuenta = readFileSync(join(__dirname, '..', 'rediseno', 'CuentaDriver.tsx'), 'utf8');
    expect(cuenta).toContain("alIr('miCodigo')");
    const p = readFileSync(join(__dirname, '..', 'grandes', 'MiCodigoPasajeros.tsx'), 'utf8');
    expect(p).toContain('testID="mi-codigo-numero"');
    expect(p).toMatch(/fontSize: 64/);
    expect(p).toContain('<CodigoQR texto={enlace}');
    expect(p).toContain("'/datos/repartidor/codigo-pasajeros'");
    const inicio = readFileSync(join(__dirname, '..', 'Inicio.tsx'), 'utf8');
    expect(inicio).toContain("vista === 'miCodigo'");
  });
});
