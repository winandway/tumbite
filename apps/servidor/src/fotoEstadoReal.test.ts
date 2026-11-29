import { describe, expect, it } from 'vitest';
import { type FilaBandeja, filaDeBandeja } from './rutas/kycBandeja';

/**
 * C-FOTO-ESTADO-REAL (29 nov 2026, caso Villa Recarga: Aprobadas mostraba «Cara: a mano» en gris
 * con las cuatro fotos aprobadas dentro de la ficha; orden de Richard por Gerencia) — conductores y
 * negocios. Comprobado en ROJO con la regla de antes: el conductor aprobado sin comprobación
 * automática salía «a mano», el rechazado no salía en rojo y la foto que faltaba no aparecía.
 */
const fila = (x: Partial<FilaBandeja>): FilaBandeja =>
  ({
    id: 'u1',
    estado: 'pendiente',
    nombre: 'Persona',
    correo: 'p@ejemplo.com',
    rol: 'repartidor',
    con_doc_frente: 1,
    con_doc_reverso: 1,
    con_selfie: 1,
    con_local: 0,
    fotos: '[]',
    piezas_negocio: null,
    distancia: null,
    ...x,
  }) as FilaBandeja;
const etiquetas = (x: Partial<FilaBandeja>) =>
  filaDeBandeja(fila(x), 500).comprobaciones.map((c) => `${c.pieza}:${c.tono}:${c.motivo}`);

describe('C-FOTO-ESTADO-REAL · cada etiqueta dice el estado real de su foto', () => {
  it('el negocio aprobado (Villa Recarga): las cuatro fotos en verde «aprobada», ninguna «a mano»', () => {
    expect(etiquetas({ rol: 'restaurante', estado: 'aprobado', con_local: 1 })).toEqual([
      'doc_frente:hecho:aprobada',
      'doc_reverso:hecho:aprobada',
      'selfie:hecho:aprobada',
      'local:hecho:aprobada',
    ]);
  });

  it('el conductor aprobado sin comprobación automática: verde «aprobada», no «a mano»', () => {
    const e = etiquetas({ estado: 'aprobado' });
    expect(e.every((x) => x.endsWith(':hecho:aprobada'))).toBe(true);
  });

  it('rechazada en rojo; la foto obligatoria que no llegó, ámbar «falta»', () => {
    expect(etiquetas({ estado: 'rechazado' })).toContain('selfie:problema:rechazada');
    expect(etiquetas({ con_selfie: 0 })).toContain('selfie:pendiente:falta');
    expect(etiquetas({ rol: 'restaurante', con_local: 0 })).toContain('local:pendiente:falta');
  });

  it('lo decidido con su botón manda (también en el conductor) y lo pendiente nunca dice «a mano»', () => {
    const e = etiquetas({
      piezas_negocio: JSON.stringify({ doc_frente: 'aprobado', selfie: 'repetir' }),
    });
    expect(e).toContain('doc_frente:hecho:aprobada');
    expect(e).toContain('selfie:pendiente:repetir');
    expect(e.join(' ')).not.toMatch(/a_mano/);
    expect(e).toContain('doc_reverso:pendiente:por_revisar');
  });
});
