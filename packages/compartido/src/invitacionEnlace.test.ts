import { describe, expect, it } from 'vitest';
import { codigoDeEquipo, esEnlaceDeEmpresa, tokenDeEnlace } from './invitacionEnlace';

// C-INVITAR-LIDER-UN-PASO: Driver reconoce el enlace personal del líder invitado.
describe('tokenDeEnlace', () => {
  it('saca el token del enlace de la web o de la app', () => {
    expect(tokenDeEnlace('https://divoox.com/driver/?invitacion=EJEMPLO01EJEMPLO01EJ')).toBe(
      'EJEMPLO01EJEMPLO01EJ',
    );
    expect(
      tokenDeEnlace('tumbite-repartidor://registro?x=1&invitacion=EJEMPLO01EJEMPLO01EJ#a'),
    ).toBe('EJEMPLO01EJEMPLO01EJ');
  });
  it('sin enlace, o con uno raro, no hay invitación', () => {
    expect(tokenDeEnlace(null)).toBeNull();
    expect(tokenDeEnlace('https://divoox.com/driver/')).toBeNull();
    expect(tokenDeEnlace('https://divoox.com/driver/?invitacion=corto')).toBeNull();
  });

  // C-ENLACES-ABREN-APP: los enlaces de los correos y mensajes abren Driver con su dato puesto.
  it('el enlace del correo del líder, el código de equipo y el enlace de la empresa', () => {
    expect(tokenDeEnlace('https://divoox.com/driver/lead/EJEMPLO01EJEMPLO01EJ')).toBe(
      'EJEMPLO01EJEMPLO01EJ',
    );
    expect(codigoDeEquipo('https://divoox.com/join/ejemplo01')).toBe('EJEMPLO01');
    expect(codigoDeEquipo('https://divoox.com/driver/')).toBeNull();
    // C-EQUIPO-JOIN-WEB: la Driver web abierta desde la página del enlace.
    expect(codigoDeEquipo('https://divoox.com/driver/?equipo=ejemplo01')).toBe('EJEMPLO01');
    expect(codigoDeEquipo('https://divoox.com/driver/?x=1&equipo=EJEMPLO01#a')).toBe('EJEMPLO01');
    expect(codigoDeEquipo(null)).toBeNull();
    expect(esEnlaceDeEmpresa(`https://divoox.com/driver/join/${'E'.repeat(40)}`)).toBe(true);
    expect(esEnlaceDeEmpresa(`https://divoox.com/driver/fleet/${'E'.repeat(40)}`)).toBe(true);
    expect(esEnlaceDeEmpresa('https://divoox.com/driver/')).toBe(false);
  });
});
