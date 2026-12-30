import { describe, expect, it } from 'vitest';
import { viajeDeEstaApp } from '../variante';
import { rutaDeViajes } from './rutas';
import { servicioEnZona } from './servicioEnZona';

const con = (accion: string) => ({ servicios: [{ id: 'moto', accion }] }) as never;

describe('C-IPHONE-SOLO-VIAJES: el inicio dice si en la zona no hay Moto o Carro', () => {
  it('abierto, en pausa y sin servicio salen de lo que responde el servidor', () => {
    expect(servicioEnZona(con('abrir'), 'moto', true)).toBe('abierto');
    expect(servicioEnZona(con('actualizar_app'), 'moto', true)).toBe('abierto');
    expect(servicioEnZona(con('en_pausa'), 'moto', true)).toBe('en_pausa');
    expect(servicioEnZona(con('no_disponible'), 'moto', true)).toBe('sin_servicio');
  });
  it('sin respuesta o sin saber dónde está la persona no se afirma nada', () => {
    expect(servicioEnZona(null, 'moto', true)).toBe('abierto');
    expect(servicioEnZona(con('no_disponible'), 'moto', false)).toBe('abierto');
    expect(servicioEnZona(con('no_disponible'), 'carro', true)).toBe('abierto');
  });
  it('un enlace de otro servicio va al inicio con su aviso; Moto, Carro y uno sin dato abren', () => {
    expect(rutaDeViajes('/ride?servicio=envios')).toBe('/?aviso=otro-servicio');
    for (const r of ['/ride?servicio=moto', '/ride?servicio=carro', '/ride'])
      expect(rutaDeViajes(r)).toBe(r);
    expect(viajeDeEstaApp('envios')).toBe(true); // la completa muestra todos
    expect(viajeDeEstaApp('envios', ['moto', 'carro'])).toBe(false);
  });
});
