import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cambioDatos, casillaDe, centavosDe, falloDatos, falloRetiro } from './logica';

describe('C-RETIRO-PAGO-MOVIL: la pantalla avisa antes de mandar', () => {
  const v = { monto: '20', banco: '0102', cedula: 'V-12345678', telefono: '0414-0000001' };
  it('con todo bien no hay fallo', () => {
    expect(falloRetiro(v, 'VE', 100, 3_000)).toBeNull();
  });
  it('señala la casilla que falta', () => {
    expect(falloRetiro({ ...v, banco: '' }, 'VE', 100, 3_000)).toBe('banco');
    expect(falloRetiro({ ...v, cedula: 'x' }, 'VE', 100, 3_000)).toBe('cedula');
    expect(falloRetiro({ ...v, telefono: '0212' }, 'VE', 100, 3_000)).toBe('telefono');
    expect(falloRetiro({ ...v, monto: '0.5' }, 'VE', 100, 3_000)).toBe('monto');
    expect(falloRetiro({ ...v, monto: '31' }, 'VE', 100, 3_000)).toBe('monto');
  });
  it('lee el monto con coma o punto, en centavos enteros', () => {
    expect(centavosDe('30,50')).toBe(3_050);
    expect(centavosDe('30.5')).toBe(3_050);
    expect(centavosDe('abc')).toBeNull();
  });
});

describe('C-RETIRO-CORREGIR-DATOS: el conductor corrige su retiro en proceso', () => {
  const actual = { banco: '0102', cedula: 'V-123456789', telefono: '0414-0000001' };
  it('señala la casilla que está mal, sin pedir el monto', () => {
    expect(falloDatos(actual, 'VE')).toBeNull();
    expect(falloDatos({ ...actual, banco: '' }, 'VE')).toBe('banco');
    expect(falloDatos({ ...actual, cedula: '12' }, 'VE')).toBe('cedula');
    expect(falloDatos({ ...actual, telefono: '0212' }, 'VE')).toBe('telefono');
  });
  it('sin ningún cambio no hay nada que guardar', () => {
    expect(cambioDatos({ ...actual }, actual)).toBe(false);
    expect(cambioDatos({ ...actual, cedula: 'V-12345678' }, actual)).toBe(true);
  });
  it('lleva el aviso del servidor a su casilla', () => {
    expect(casillaDe('cedula')).toBe('cedula');
    expect(casillaDe('monto')).toBeNull();
    expect(casillaDe(undefined)).toBeNull();
  });
  it('la pantalla usa las casillas con su tipo, manda la corrección y enseña el motivo de lo devuelto', () => {
    const leer = (f: string) => readFileSync(join(import.meta.dirname, f), 'utf8');
    const forma = leer('CorregirDatos.tsx');
    expect(forma).not.toMatch(/<TextInput\b/);
    expect(forma).toMatch(/tipo="documento"/);
    expect(forma).toMatch(/tipo="celular"/);
    expect(forma).toContain("'PATCH'");
    const pantalla = leer('RetiroPagoMovil.tsx');
    expect(pantalla).toContain('<CorregirDatos');
    expect(pantalla).toMatch(/r\.devuelto && r\.motivo/);
  });
});
