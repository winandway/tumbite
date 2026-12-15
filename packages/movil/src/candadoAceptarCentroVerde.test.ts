import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-ACEPTAR-CENTRO-VERDE (14 dic 2026, Richard por Gerencia) — todos los países. «Aceptar» de cada oferta
 * (viaje, envío, carga y pedido), justo debajo de «Ganas» y en el centro de la tarjeta: verde vivo
 * #22c55e, letras negras en negrita y borde azul de 2 px. «Que esté como salido y cuando lo toca se
 * hunda… acolchonado»: canto de 4 px verde oscuro en reposo; al presionar baja 3 px, el canto
 * desaparece y se oscurece, en 80 ms, con una vibración corta y ligera. «Rechazar» es texto gris pequeño.
 */
const raiz = join(import.meta.dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');
const kit = leer('packages/movil/src/driverKit.tsx');
const boton = kit.slice(kit.indexOf('export function BotonAceptarDriver')).slice(0, 4000);

describe('C-ACEPTAR-CENTRO-VERDE', () => {
  it('verde vivo, letras negras en negrita y borde azul de 2 px', () => {
    expect(kit).toMatch(/verdeVivo: '#22c55e'/);
    expect(kit).toMatch(/azul: '#1d3c5a'/);
    expect(boton).toContain('borderWidth: 2');
    expect(boton).toContain('borderColor: DI.azul');
    expect(boton).toMatch(/hundido \? DI\.verdeHundido : DI\.verdeVivo/);
    expect(boton).toContain("color: '#000000'");
    expect(boton).toContain("fontWeight: '800'");
  });
  it('en relieve y se hunde: canto de 4 px, baja 3 px en 80 ms y vibra', () => {
    expect(kit).toMatch(/verdeCanto: '#15803d'/);
    expect(boton).toContain('top: 4');
    expect(boton).toContain('opacity: hundido ? 0 : 1');
    expect(boton).toContain('toValue: abajo ? 3 : 0');
    expect(boton).toContain('duration: 80');
    expect(boton).toContain('vibrarLigero()');
    const v = leer('packages/movil/src/vibrarLigero.ts');
    expect(v).toContain('ImpactFeedbackStyle.Light');
    expect(v).toContain('vibrate?.(12)');
  });
  for (const archivo of [
    'apps/repartidor/src/viajes/OfertaViaje.tsx',
    'apps/repartidor/src/grandes/Oferta.tsx',
  ])
    it(`${archivo}: usa el «Aceptar» verde y lo que gana va centrado`, () => {
      const s = leer(archivo);
      expect(s).toMatch(/<BotonAceptarDriver[^>]*testID="oferta-aceptar"/);
      expect(s.slice(s.indexOf('arriba={'), s.indexOf('aceptar={'))).toMatch(/centrado/);
    });
  it('«Rechazar» es texto gris pequeño, sin ícono', () => {
    const r = kit.slice(kit.indexOf('export function RechazarDriver')).slice(0, 1400);
    expect(r).not.toContain('<Icono');
    expect(r).toContain('fontSize: 13');
    expect(r).toContain('DI.grisSuave');
  });
});
