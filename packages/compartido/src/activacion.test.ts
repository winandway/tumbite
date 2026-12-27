import { describe, expect, it } from 'vitest';
import { listaActivacion, pendientesActivacion, textoActivacion } from './activacion';

const completo = {
  telefono: '3055550100',
  lat: 25.77,
  lng: -80.19,
  turnos: 7,
  platosVendibles: 6,
  platosConFoto: 6,
  cobroConectado: true,
  portada: true,
  portadaExigida: true,
  cobroExigido: false,
};

describe('lista de activación del restaurante (C-ACTIVACION)', () => {
  it('con todo cargado está lista', () => {
    expect(listaActivacion(completo).lista).toBe(true);
  });
  it('sin teléfono, sin pin, sin horario o sin un plato vendible NO se abre', () => {
    expect(listaActivacion({ ...completo, telefono: '' }).lista).toBe(false);
    expect(listaActivacion({ ...completo, lat: null }).lista).toBe(false);
    expect(listaActivacion({ ...completo, turnos: 0 }).lista).toBe(false);
    expect(listaActivacion({ ...completo, platosVendibles: 0 }).lista).toBe(false);
  });
  it('sin pago directo al comercio, las fotos y la cuenta de cobro se recomiendan pero no bloquean', () => {
    const a = listaActivacion({ ...completo, platosConFoto: 0, cobroConectado: false });
    expect(a.lista).toBe(true);
    expect(a.items.filter((i) => !i.listo).map((i) => i.clave)).toEqual(['fotos', 'cobro']);
    expect(a.puntos?.filter((i) => !i.listo).map((i) => i.clave)).toEqual(['cobro', 'fotos']);
  });
  it('C-COMERCIO-LISTA-UNICA: sin foto de portada NO se abre, y la lista la nombra', () => {
    const a = listaActivacion({ ...completo, portada: false });
    expect(a.lista).toBe(false);
    expect(pendientesActivacion(a).map((i) => i.clave)).toEqual(['portada']);
    // A un comercio ya aprobado no se le traba el interruptor por la foto.
    expect(listaActivacion({ ...completo, portada: false, portadaExigida: false }).lista).toBe(
      true,
    );
  });
  it('C-COMERCIO-LISTA-UNICA: donde el cliente paga directo al comercio, sin cuenta NO se abre', () => {
    const a = listaActivacion({ ...completo, cobroConectado: false, cobroExigido: true });
    expect(a.lista).toBe(false);
    expect(pendientesActivacion(a).map((i) => i.clave)).toEqual(['cobro']);
    expect(listaActivacion({ ...completo, cobroExigido: true }).lista).toBe(true);
  });
  it('lo pendiente es solo lo obligatorio sin hacer; sin lista no hay nada pendiente', () => {
    const a = listaActivacion({ ...completo, platosConFoto: 0, cobroConectado: false });
    expect(pendientesActivacion(a)).toEqual([]);
    expect(pendientesActivacion(null)).toEqual([]);
  });
  it('ningún texto dice «recomendado» en un punto que bloquea', () => {
    const a = listaActivacion({ ...completo, cobroExigido: true });
    for (const i of (a.puntos ?? []).filter((x) => x.obligatorio))
      expect(textoActivacion(i.clave, 'es') + textoActivacion(i.clave, 'en')).not.toMatch(
        /recomendado|recommended/i,
      );
  });
  it('las apps ya instaladas reciben la forma de siempre: sin «portada» y en su orden', () => {
    const a = listaActivacion({ ...completo, portada: false });
    expect(a.items.map((i) => i.clave)).toEqual([
      'telefono',
      'direccion',
      'horario',
      'platos',
      'fotos',
      'cobro',
    ]);
    expect(a.puntos?.map((i) => i.clave)).toContain('portada');
    expect(a.lista).toBe(false);
  });
  it('la cuenta de cobro dice «(recomendado)» solo donde no bloquea', () => {
    expect(textoActivacion('cobro', 'es', false)).toMatch(/\(recomendado\)$/);
    expect(textoActivacion('cobro', 'en', false)).toMatch(/\(recommended\)$/);
    expect(textoActivacion('cobro', 'es', true)).not.toMatch(/recomendado/);
  });
  it('cada punto tiene su texto en los dos idiomas', () => {
    for (const i of listaActivacion(completo).puntos ?? []) {
      expect(textoActivacion(i.clave, 'es')).toBeTruthy();
      expect(textoActivacion(i.clave, 'en')).toBeTruthy();
    }
  });
});
