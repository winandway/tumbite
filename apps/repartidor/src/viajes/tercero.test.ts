import { describe, expect, it } from 'vitest';
import { TEXTOS_TERCERO, lineasOfertaTercero, textosTercero } from './tercero';

/** C-VIAJE-TERCERO: lo que Driver dice cuando el viaje es para otra persona. */
describe('C-VIAJE-TERCERO · Driver', () => {
  it('sin persona no hay franja', () => {
    expect(lineasOfertaTercero(null, 'es')).toBeNull();
  });
  it('pagado: el conductor no cobra nada', () => {
    const l = lineasOfertaTercero({ nombre: 'Rosa', pagado: true, cobrarEfectivo: false }, 'es');
    expect(l).toEqual({
      pasajero: 'Pasajero: Rosa (viaje para otra persona)',
      pago: 'Pagado',
      pagado: true,
    });
    expect(textosTercero('es').yaPagado('Rosa')).toBe('Ya está pagado. No le cobres nada a Rosa.');
  });
  it('efectivo: cobra a quien pidió, que está en el punto (nunca a la persona)', () => {
    const l = lineasOfertaTercero(
      { nombre: 'Rosa', pagado: false, cobrarEfectivo: true },
      'es',
      'Carmen',
    );
    expect(l?.pago).toBe('Cobrar en efectivo al subir. Paga Carmen, que estará en el punto.');
    expect(l?.pagado).toBe(false);
    expect(
      lineasOfertaTercero({ nombre: 'Rosa', pagado: false, cobrarEfectivo: true }, 'en')?.pago,
    ).toMatch(/requester pays/);
  });
  it('los dos idiomas tienen los mismos textos', () => {
    expect(Object.keys(TEXTOS_TERCERO.en).sort()).toEqual(Object.keys(TEXTOS_TERCERO.es).sort());
  });
});
