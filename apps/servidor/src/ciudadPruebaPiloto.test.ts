import { describe, expect, it } from 'vitest';
import { textoCiudadAbierta } from './lugarEspera';
import { correoApertura } from './aperturaZona';

const CARACAS = { id: 'VE-CARACAS', nombre: 'Caracas' };

/**
 * C-CIUDAD-EN-PRUEBA-PILOTO (30 dic 2026, Richard): al abrir una ciudad, el conductor sabe que es una
 * prueba piloto con muy pocos clientes. Nunca se le promete trabajo.
 */
describe('C-CIUDAD-EN-PRUEBA-PILOTO · el aviso al conductor cuando se abre su ciudad', () => {
  const avisos = (i: 'es' | 'en') => [
    textoCiudadAbierta('repartidor', 'Ana Ejemplo', CARACAS, i),
    correoApertura('repartidor', 'Ana Ejemplo', CARACAS, i).texto,
  ];

  it('en español: piloto, pocos clientes, sin garantía, publicidad detenida, y que sí puede conectarse', () => {
    for (const t of avisos('es')) {
      expect(t).toContain('prueba piloto en Caracas');
      expect(t).toContain('muy pocos clientes');
      expect(t).toContain('no podemos garantizarte trabajo');
      expect(t).toContain('La publicidad para traer clientes está detenida');
      expect(t).toContain('Sí puedes abrir Divoox Driver, conectarte y trabajar');
      expect(t).not.toMatch(/empieza a recibir viajes|abrimos Divoox|ya llegó a/);
    }
  });

  it('en inglés dice lo mismo', () => {
    for (const t of avisos('en')) {
      expect(t).toContain('pilot test in Caracas');
      expect(t).toContain('very few customers');
      expect(t).toContain('cannot guarantee you work');
      expect(t).not.toMatch(/start taking trips|now open/);
    }
  });

  it('lo importante cabe en el aviso del celular, que corta el resto', () => {
    const corto = textoCiudadAbierta(
      'repartidor',
      'Ana Ejemplo',
      { id: 'VE-NUEVABOLIVIA', nombre: 'Nueva Bolivia' },
      'es',
    ).slice(0, 140);
    expect(corto).toContain('prueba piloto');
    expect(corto).toContain('muy pocos clientes');
  });

  it('en una ciudad abierta del todo no se dice prueba piloto, y tampoco se promete trabajo', () => {
    const valencia = { id: 'VE-CAR-VALENCIA', nombre: 'Valencia' };
    for (const i of ['es', 'en'] as const) {
      const correo = correoApertura('repartidor', 'Ana Ejemplo', valencia, i);
      for (const t of [
        textoCiudadAbierta('repartidor', 'Ana Ejemplo', valencia, i),
        correo.texto,
        correo.asunto,
      ])
        expect(t).not.toMatch(/piloto|pilot|detenida|on hold/i);
      expect(correo.texto).toMatch(/depende de los clientes|depends on the customers/);
    }
  });
});
