import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-AGUA-RECARGA (9 dic 2026) — todos los países. Mientras el repartidor lleva los vacíos (o los
 * devuelve), en Divoox Driver manda el panel de la recarga: no aparecen «Entrega en», «Estás en la
 * puerta» ni el deslizador de la entrega de siempre. Se vio en las capturas del 9 dic.
 */
const INICIO = readFileSync(join(__dirname, '..', 'Inicio.tsx'), 'utf8');

describe('C-AGUA-RECARGA: la pantalla del Driver con los vacíos', () => {
  it('la entrega de siempre se esconde hasta tener los botellones llenos', () => {
    const plano = INICIO.replace(/\s+/g, ' ');
    expect(plano).toContain(
      "{rc && ['ir_cliente', 'vacios_recogidos', 'sin_recarga'].includes( rc.etapa, ) ? null :",
    );
  });

  it('una tienda de agua no dice «Comida» ni lleva el dibujo de la comida', () => {
    const progreso = readFileSync(join(__dirname, '..', 'piezas', 'Progreso.tsx'), 'utf8');
    expect(progreso).toContain("tipoComercio === 'agua'");
    expect(INICIO).toContain('tipoComercio={activo.restaurante.tipo}');
    expect(INICIO).toContain('conMenu(activo.restaurante.tipo) ?');
    const operacion = readFileSync(
      join(__dirname, '..', '..', '..', 'servidor', 'src', 'rutas', 'operacion.ts'),
      'utf8',
    );
    expect(operacion).toContain("tipo: String(f.restaurante_tipo ?? 'restaurante')");
  });
});
