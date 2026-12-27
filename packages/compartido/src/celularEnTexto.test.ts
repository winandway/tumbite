import { describe, expect, it } from 'vitest';
import { completaCelular, taparCelulares, traeCelular } from './celularEnTexto';

// C-CAMIONES-CLASIFICADOS (26 dic 2026, Richard) — Venezuela. El aviso amarillo del chat de Camiones
// sale cuando alguien escribe un celular, en cualquiera de sus formas, y no por un precio ni una cédula.
describe('detector de celulares en el chat (C-CAMIONES-CLASIFICADOS)', () => {
  it.each([
    '04140000000',
    'Escríbeme al 0414 000 00 00.',
    '0414-000-0000',
    '0414.000.00.00',
    '(0414) 000 0000',
    '+58 414 000 0000',
    '58414 0000000',
    '0058 414 000 00 00',
    '+58 0414 0000000',
    '4140000000',
    // Los seis prefijos de hoy.
    '0412 000 0000',
    '0422 000 0000',
    '0424 000 0000',
    '0416 000 0000',
    '0426 000 0000',
    // Uno que todavía no existe: el detector no depende de una lista cerrada.
    '0432 000 0000',
  ])('avisa con «%s»', (texto) => {
    expect(traeCelular(texto)).toBe(true);
  });

  it.each([
    'cero cuatro catorce, cero cero cero, cero cero, cero cero',
    'cero cuatro uno cuatro cero cero cero cero cero cero cero',
    'cuatro catorce 000 00 00',
    'cero4catorce 0000000',
    'o414 ooo oo oo',
    'cero cuatro veinticuatro, cuarenta y dos, cero cero, cero cero cero',
  ])('avisa con el número escrito en letras: «%s»', (texto) => {
    expect(traeCelular(texto)).toBe(true);
  });

  it.each([
    'Te lo llevo por 180 dólares',
    'Son 43.200,00 bolívares a la tasa del día',
    'Mi cédula es V-12.345.678',
    'Son 3.500 kg y diez cajas, el lunes 28 a las 7',
    'Cuenta 0102 0000 0000 0000 0000',
    'Queda a 560 km, unas 9 horas',
    'Uno solo, o dos viajes si no cabe',
    'Tengo cuatro neveras y catorce cajas',
    '',
  ])('no avisa con «%s»', (texto) => {
    expect(traeCelular(texto)).toBe(false);
  });

  it('avisa cuando el número llega partido en dos mensajes seguidos de la misma persona', () => {
    expect(completaCelular('anota: 0414 000', '00 00')).toBe(true);
    expect(completaCelular('son 180', 'dólares')).toBe(false);
    // Si uno de los dos ya lo traía entero, el aviso salió en ese mensaje: no se repite.
    expect(completaCelular('0414 000 00 00', 'ese es')).toBe(false);
  });

  it('tapa los dígitos del celular y deja lo demás como estaba', () => {
    expect(taparCelulares('Escríbeme al 0414 000 00 00, son 180 dólares')).toBe(
      'Escríbeme al •••• ••• •• ••, son 180 dólares',
    );
    expect(taparCelulares('Son 180 dólares')).toBe('Son 180 dólares');
  });
});
