import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// C-VIAJE-SIN-PIN (21 dic 2026, orden de Richard): en un viaje de pasajeros sin código, Driver
// marca «Llegué» y empieza con «Ya tengo al pasajero». Lejos de 1 km, pregunta antes de empezar.
const pantalla = readFileSync(join(__dirname, 'ViajeActivo.tsx'), 'utf8');
const textos = readFileSync(join(__dirname, 'textos.ts'), 'utf8');

describe('C-VIAJE-SIN-PIN en Driver', () => {
  it('sin código, el botón dice «Ya tengo al pasajero»', () => {
    expect(pantalla).toContain('const sinCodigo = !esEnvio && !conCodigo && !pinLejos;');
    expect(pantalla).toContain('sinCodigo ? t.deslizarIniciarSinCodigo : t.deslizarIniciar');
    expect(textos).toContain("iniciarSinCodigo: 'Ya tengo al pasajero · Iniciar viaje'");
    expect(textos).toContain("iniciarSinCodigo: 'Rider on board · Start ride'");
  });

  it('lejos de 1 km pregunta si el pasajero ya va y reenvía con conPasajero', () => {
    const i = pantalla.indexOf("x.datos?.codigo === 'CONFIRMAR_LEJOS'");
    expect(i).toBeGreaterThan(0);
    const bloque = pantalla.slice(i, i + 600);
    expect(bloque).toContain('t.confirmarLejos');
    expect(bloque).toContain('conPasajero: true');
    expect(textos.match(/confirmarLejos:/g)).toHaveLength(2);
  });

  it('sin código, el primer «Iniciar» manda conPasajero: false (así el servidor sabe que esta Driver pregunta)', () => {
    expect(pantalla).toContain('...(sinCodigo ? { conPasajero: false } : {}),');
  });
});
