import { describe, expect, it } from 'vitest';
import { motivoEnFrase } from './motivoEnFrase';
import { textoPedido } from './rutas/activacion';

/**
 * C-MOTIVO-SIN-DOBLE-PUNTO (23 dic 2026) — todos los países. El aviso de una recarga rechazada salía
 * con doble punto: «…: Revisa la referencia.. Corrígelo y envíalo de nuevo.».
 */
describe('C-MOTIVO-SIN-DOBLE-PUNTO: el motivo dentro de una frase lleva un solo cierre', () => {
  it('quita el punto final del motivo y pone uno solo', () => {
    expect(motivoEnFrase('Revisa la referencia.')).toBe('Revisa la referencia.');
    expect(motivoEnFrase('Revisa la referencia..')).toBe('Revisa la referencia.');
    expect(motivoEnFrase('  Revisa la referencia .  ')).toBe('Revisa la referencia.');
    expect(motivoEnFrase('No aparece en mi banco')).toBe('No aparece en mi banco.');
  });

  it('respeta «?», «!», «…» y «...» sin sumarles un punto', () => {
    expect(motivoEnFrase('¿Seguro que es de Banesco?')).toBe('¿Seguro que es de Banesco?');
    expect(motivoEnFrase('¡El monto no cuadra!')).toBe('¡El monto no cuadra!');
    expect(motivoEnFrase('Llegó otro monto…')).toBe('Llegó otro monto…');
    expect(motivoEnFrase('Llegó otro monto...')).toBe('Llegó otro monto...');
  });

  it('el aviso de «envía de nuevo» tampoco suma un punto al motivo, en los dos idiomas', () => {
    const r = textoPedido(
      { es: 'tu licencia', en: 'your license' },
      'La foto salió borrosa.',
      3,
      false,
    );
    expect(r.es.cuerpo).toContain('Motivo: La foto salió borrosa. Tienes 3 días');
    expect(r.en.cuerpo).toContain('Reason: La foto salió borrosa. You have 3 days');
    const q = textoPedido({ es: 'tu licencia', en: 'your license' }, '¿Es la vigente?', 3, true);
    for (const c of [r.es.cuerpo, r.en.cuerpo, q.es.cuerpo, q.en.cuerpo])
      expect(c).not.toMatch(/\.\.|\?\./);
  });
});
