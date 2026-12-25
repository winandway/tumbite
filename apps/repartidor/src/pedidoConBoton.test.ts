import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { piezasPedidas } from './verificacionPedidos';

/**
 * C-PEDIDO-CON-BOTON (25 dic 2026, Gerencia) — todos los países. Con la identidad ya aprobada, lo que
 * el equipo pide de nuevo tiene su botón en Driver: los papeles se leen de nuevo al abrirlos y al
 * volver a la app, y la pantalla de identidad de siempre muestra la foto pedida con su motivo.
 */
const leer = (ruta: string) => readFileSync(join(__dirname, ruta), 'utf8');

describe('C-PEDIDO-CON-BOTON en Driver', () => {
  it('de lo pedido salen la cédula por delante y la cara, una vez cada una', () => {
    expect(
      piezasPedidas([
        { clave: 'cedula', motivo: 'Borrosa' },
        { clave: 'cara', motivo: 'Con gorra' },
        { clave: 'cedula', motivo: 'Otra vez' },
        { clave: 'licencia', motivo: 'Vencida' },
      ]),
    ).toEqual([
      { pieza: 'doc_frente', motivo: 'Borrosa' },
      { pieza: 'selfie', motivo: 'Con gorra' },
    ]);
    expect(piezasPedidas(undefined)).toEqual([]);
    expect(piezasPedidas([])).toEqual([]);
  });

  it('«Tus papeles» se lee de nuevo cada vez que se abre, no solo la primera', () => {
    const inicio = leer('Inicio.tsx');
    const abrir = inicio.slice(
      inicio.indexOf("const abrirPapeles = (desde: 'inicio' | 'datos') => {"),
      inicio.indexOf('const papelesLeidosEn'),
    );
    expect(abrir).toMatch(/void recargarPapeles\(\);\s*setVista\('papeles'\);/);
    expect(abrir).not.toMatch(/if \(!papeles\.v\)/);
  });

  it('al volver a la app se releen, con un mínimo de dos minutos entre lecturas', () => {
    const inicio = leer('Inicio.tsx');
    expect(inicio).toMatch(
      /if \(e !== 'active' \|\| Date\.now\(\) - papelesLeidosEn\.current < 120_000\) return;\s*papelesLeidosEn\.current = Date\.now\(\);\s*void recargarPapeles\(\);/,
    );
  });

  it('la pantalla de identidad muestra lo pedido con su botón aunque esté aprobada', () => {
    const pantalla = leer('Verificacion.tsx');
    expect(pantalla).toContain('setPedidas(piezasPedidas(r.pedidos));');
    expect(pantalla).toMatch(/\{listo && pedidas\.length \? \(/);
    expect(pantalla).toMatch(/alTocar=\{\(\) => void tomar\(p\.pieza\)\}/);
    expect(pantalla).toContain('testID={`kyc-pedido-${p.pieza}`}');
    // En los dos idiomas.
    expect(pantalla).toContain("pedidoTitulo: 'Te pedimos esta foto otra vez'");
    expect(pantalla).toContain("pedidoTitulo: 'We need this photo again'");
  });
});
