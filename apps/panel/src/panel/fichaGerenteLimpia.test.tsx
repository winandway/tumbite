import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CajaDeAgente } from './SuperAgentesExtra';
import { TEXTOS_PROMO_ADMIN } from './SuperPromoGerente';
import { TEXTOS_CARGAR_SALDO } from './CargarSaldoGerente';

/**
 * C-FICHA-GERENTE-LIMPIA (8 dic 2026, Richard: «horrible de feo») — todos los países. En la «Caja del
 * Gerente de Zona» de su ficha, el número grande de Hoy, Esta semana y Este mes es SOLO lo vendido; el
 * efectivo y el pago móvil van debajo en letra pequeña. Nunca una frase larga dentro del número grande.
 */
const sumas = (vendido: number, efectivo: number, pagoMovil: number) => ({
  vendido,
  efectivo,
  pagoMovil,
});
const dinero = (c: number) => `$${(c / 100).toFixed(2)}`;

describe('C-FICHA-GERENTE-LIMPIA', () => {
  it('el número grande de cada tarjeta es un monto solo; el detalle va aparte y pequeño', () => {
    render(
      <CajaDeAgente
        idioma="es"
        agenteId="a1"
        dinero={dinero}
        alCambiar={() => undefined}
        datos={{
          caja: {
            hoy: sumas(1000, 0, 1000),
            semana: sumas(2500, 500, 2000),
            mes: sumas(9000, 4000, 5000),
            comision: { definida: true, bp: 1000, semana: 100 },
            porLiquidar: 900,
          },
          liquidaciones: [],
          cierres: [],
        }}
      />,
    );
    const caja = screen.getByTestId('agente-caja-equipo');
    const grandes = [...caja.querySelectorAll('.flex-kpi strong')].map((e) => e.textContent);
    expect(grandes).toEqual(['$10.00', '$25.00', '$90.00', '$1.00', '$9.00']);
    for (const g of grandes) expect(g).toMatch(/^\$[\d,.]+$/);
    const detalles = [...caja.querySelectorAll('.flex-kpi .flex-kpi-detalle')].map(
      (e) => e.textContent,
    );
    expect(detalles).toEqual([
      'Efectivo $0.00 · Pago móvil $10.00',
      'Efectivo $5.00 · Pago móvil $20.00',
      'Efectivo $40.00 · Pago móvil $50.00',
    ]);
  });

  it('el saldo para regalar se distingue del fondo y el botón de arriba dice «Cargar fondo»', () => {
    expect(TEXTOS_PROMO_ADMIN.es.tituloFicha).toBe('Saldo para regalar (no es el fondo)');
    expect(TEXTOS_PROMO_ADMIN.en.tituloFicha).toContain('not the float');
    expect(TEXTOS_CARGAR_SALDO.es.cargarFondo).toBe('Cargar fondo');
  });
});
