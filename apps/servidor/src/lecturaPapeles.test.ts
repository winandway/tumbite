import { describe, expect, it } from 'vitest';
import { datosDelTitulo, lecturaDocDePapel } from './kycSimple';
import { type LecturaPapel, fotoAutoDePapel, titularCoincide } from './lecturaPapeles';
import { entradaDeFicha } from './robotIdentidad';
import type { DocKyc } from './kycSimple';

/**
 * C-LECTURA-PAPELES (16 dic 2026, decisión de Gerencia): lo de «Tus papeles» y el título del vehículo
 * pasan por la lectura automática en la vuelta del robot; el dueño del título se compara con el
 * conductor y, si no es él, lo decide una persona.
 */
const lectura = (x: Partial<LecturaPapel> = {}): LecturaPapel => ({
  docId: 'd1',
  tipo: 'registro',
  color: 'verde',
  clase: 'registro',
  confianza: 92,
  legible: true,
  vence: null,
  numero: null,
  nombre: null,
  titular: 'GUILLEN JONAS DANIEL',
  coincide: 'si',
  ...x,
});

describe('C-LECTURA-PAPELES: el dueño del título', () => {
  it('es el conductor aunque el orden y los acentos cambien', () => {
    expect(titularCoincide('GUILLEN JONAS DANIEL', ['Jonas Daniel Guillén', ''])).toBe('si');
    expect(titularCoincide('Jonás Guillén', ['', 'JONAS DANIEL GUILLEN'])).toBe('si');
  });

  it('otro nombre, un solo nombre o un apellido de más: dueño distinto', () => {
    expect(titularCoincide('MARIA GUILLEN', ['Jonas Daniel Guillén'])).toBe('no');
    expect(titularCoincide('GUILLEN', ['Jonas Daniel Guillén'])).toBe('no');
    expect(titularCoincide('JONAS GUILLEN PEREZ', ['Jonas Guillén'])).toBe('no');
  });

  it('sin dueño leído: sin_titular (lo mira una persona)', () => {
    expect(titularCoincide('', ['Jonas Guillén'])).toBe('sin_titular');
    expect(titularCoincide('  - ', ['Jonas Guillén'])).toBe('sin_titular');
  });
});

describe('C-LECTURA-PAPELES: la ficha', () => {
  it('el título cruza su placa con la escrita y con la de la foto de la placa', () => {
    const fotoPlaca = new Map([['foto_placa', { placaLeida: 'AB1C2D' }]]);
    const t = datosDelTitulo(lectura(), { id: 'd1', placaLeida: 'ab1-c2d' }, fotoPlaca, {
      placa: 'AB1 C2D',
    });
    expect(t.placaTitulo).toEqual({ escrita: true, foto: true });
    expect(t.titular).toEqual({ nombre: 'GUILLEN JONAS DANIEL', coincide: 'si' });
    const otra = datosDelTitulo(lectura(), { id: 'd1', placaLeida: 'AB1C2D' }, new Map(), {
      placa: 'ZZ9',
    });
    expect(otra.placaTitulo).toEqual({ escrita: false, foto: false });
    expect(datosDelTitulo(undefined, { id: 'd1' }, new Map(), null)).toEqual({});
  });

  it('una licencia vencida por su fecha se ve vencida', () => {
    expect(lecturaDocDePapel(lectura({ vence: '2026-01-01' }), '2026-12-16').vencido).toBe(true);
    expect(lecturaDocDePapel(lectura({ vence: '2029-01-01' }), '2026-12-16').vencido).toBe(false);
  });

  it('otra clase de documento en la casilla cuenta como «otro documento»', () => {
    expect(fotoAutoDePapel(lectura({ clase: 'placa' }), 'registro', 'registro').otraClase).toBe(
      true,
    );
    expect(fotoAutoDePapel(lectura(), 'registro', 'registro').otraClase).toBe(false);
  });

  it('el robot ve la licencia del otro vehículo como «licencia_otra», decidible y no opcional', () => {
    const otra: DocKyc = {
      clave: 'licencia',
      tipoLicencia: 'licencia_moto',
      estado: 'revision',
      quien: 'equipo',
      opcional: true,
      frena: false,
      fotos: [],
      ia: null,
      motivo: '',
      accion: { tipo: 'papel', id: 'p1' },
    };
    const e = entradaDeFicha(
      { documentos: [otra] },
      {
        hoy: '2026-12-16',
        cedulaRepetida: false,
        caraParecida: false,
        cruces: 0,
        yaPedidos: [],
        conVehiculo: true,
      },
    );
    expect(e.documentos[0]).toMatchObject({
      clave: 'licencia_otra',
      opcional: false,
      decidible: true,
    });
  });
});
