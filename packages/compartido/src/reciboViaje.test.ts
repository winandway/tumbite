import { describe, expect, it } from 'vitest';
import {
  type ReciboViaje,
  fechaDeRecibo,
  numeroDeRecibo,
  reciboComoTexto,
  reciboParaMostrar,
} from './reciboViaje';

/**
 * C-RECIBO-UNA-SOLA-PIEZA (25 dic 2026) — todos los países. La pieza única del «Recibo de viaje»:
 * lo que dice el recibo (total, regalo, saldo, lo pagado de verdad, la leyenda) sale de aquí para la
 * página, el PDF, el correo y la impresora.
 */
const BASE: ReciboViaje = {
  id: 'abcd1234-0000-4000-8000-000000000000',
  servicio: 'moto',
  categoria: 'estandar',
  estado: 'terminado',
  metodoPago: 'efectivo',
  origen: 'Punto de recogida',
  destino: 'Punto de destino',
  fecha: '2026-12-25 18:05:00',
  zonaHoraria: 'America/Caracas',
  pais: 'VE',
  total: 314,
  moneda: 'USD',
  regalo: null,
  saldoDivoox: 0,
  desglose: { base: 50, distancia: 197, tiempo: 67, total: 314 },
  enManoLocal: null,
  propina: 0,
  distanciaM: 9000,
  duracionS: 780,
  conductor: {
    nombre: 'Conductor',
    vehiculo: { marca: 'Marca', modelo: 'Modelo', color: 'Negro', placa: 'XX000XX' },
  },
};
const valor = (r: ReciboViaje, tipo: string) =>
  reciboParaMostrar(r, 'es')
    .lineas.filter((l) => l.tipo === tipo)
    .map((l) => l.valor);

describe('C-RECIBO-UNA-SOLA-PIEZA: la pieza única del recibo', () => {
  it('sin regalo: desglose en orden, el total y nada más', () => {
    const m = reciboParaMostrar(BASE, 'es');
    expect(m.titulo).toBe('Recibo de viaje');
    expect(m.numero).toBe('ABCD1234');
    expect(m.lineas.map((l) => l.etiqueta)).toEqual([
      'Tarifa base',
      'Distancia',
      'Tiempo',
      'Total',
    ]);
    expect(valor(BASE, 'total')).toEqual(['$3.14']);
    expect(valor(BASE, 'pagado')).toEqual([]);
    expect(m.pagado).toBe(314);
    expect(m.leyenda).toBe('Este recibo no es una factura fiscal.');
  });

  it('con regalo y saldo: el total, lo que cubrió cada uno y lo que se pagó de verdad', () => {
    const r = { ...BASE, regalo: { codigo: 'R', monto: 100 }, saldoDivoox: 50 };
    expect(valor(r, 'total')).toEqual(['$3.14']);
    expect(valor(r, 'descuento')).toEqual(['-$1.00', '-$0.50']);
    expect(valor(r, 'pagado')).toEqual(['$1.64']);
    expect(reciboParaMostrar(r, 'es').pagado).toBe(164);
  });

  it('el regalo que cubre todo dice «Gratis»; la propina se suma al total', () => {
    expect(valor({ ...BASE, regalo: { codigo: 'R', monto: 1000 } }, 'pagado')).toEqual(['Gratis']);
    expect(valor({ ...BASE, propina: 200 }, 'total')).toEqual(['$5.14']);
  });

  it('la fecha va en la hora de la ciudad; la distancia en millas en EE. UU.', () => {
    expect(fechaDeRecibo('2026-12-25 18:05:00', 'America/Caracas', 'es')).toMatch(/14:05/);
    expect(fechaDeRecibo('2026-12-25 18:05:00', null, 'es')).toMatch(/18:05 UTC$/);
    expect(fechaDeRecibo('2026-12-25 18:05:00', 'Zona/Inventada', 'es')).toMatch(/UTC$/);
    const dato = (r: ReciboViaje, i: 'es' | 'en') =>
      reciboParaMostrar(r, i).datos.find((d) => /Distanc/.test(d.etiqueta))?.valor;
    expect(dato(BASE, 'es')).toBe('9.0 km');
    expect(dato({ ...BASE, pais: 'US' }, 'en')).toBe('5.6 mi');
  });

  it('el pagado en mano en bolívares va con su tasa', () => {
    const m = reciboParaMostrar(
      { ...BASE, enManoLocal: { moneda: 'VES', monto: 157000, tasa: 500, fecha: '2026-12-25' } },
      'es',
    );
    expect(m.enMano?.tasa).toBe('Tasa 500 del 2026-12-25');
    expect(m.enMano?.valor).toMatch(/1\.570,00/);
  });

  it('el texto para impresora de 58 mm nunca pasa de 32 letras y dice lo mismo', () => {
    const r = {
      ...BASE,
      origen: 'Avenida Bolívar Norte con calle 137, urbanización La Viña, Valencia',
      regalo: { codigo: 'R', monto: 100 },
      conductor: {
        nombre: 'Maximiliano',
        vehiculo: {
          marca: 'Chevrolet',
          modelo: 'Silverado',
          color: 'Blanco perla',
          placa: 'XX000XX',
        },
      },
    };
    for (const idioma of ['es', 'en'] as const) {
      const texto = reciboComoTexto(r, idioma);
      expect(Math.max(...texto.split('\n').map((l) => l.length))).toBeLessThanOrEqual(32);
      for (const l of reciboParaMostrar(r, idioma).lineas) expect(texto).toContain(l.valor);
      expect(texto).toContain('XX000XX');
    }
    expect(numeroDeRecibo('ab-cd')).toBe('ABCD');
  });
});
