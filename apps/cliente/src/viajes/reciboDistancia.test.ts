import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type ReciboViaje, reciboParaMostrar, textoDistancia } from '@tumbite/compartido';

/**
 * C-RECIBO-VIAJE con C-DISTANCIA-POR-PAIS (26 dic 2026, visto en el emulador con un viaje de Detroit)
 * — todos los países. El recibo dentro de la app decía «1.7 km» y su PDF «1.1 mi»: la app elegía la
 * unidad por el idioma y el PDF por el país. La distancia del recibo la decide el país del viaje, con
 * la misma pieza en la app, el PDF, el correo y la página: millas en Estados Unidos, kilómetros en el
 * resto. Datos neutros.
 */
const pantalla = readFileSync(join(__dirname, 'MisViajes.tsx'), 'utf8');
const textos = readFileSync(join(__dirname, 'textos.ts'), 'utf8');

const recibo = (pais: string): ReciboViaje => ({
  id: 'viaje-ejemplo-0001',
  servicio: 'moto',
  categoria: null,
  estado: 'terminado',
  metodoPago: 'efectivo',
  origen: 'Origen de ejemplo',
  destino: 'Destino de ejemplo',
  fecha: '2026-12-26 14:05:00',
  pais,
  total: 400,
  moneda: 'USD',
  desglose: {},
  propina: 0,
  distanciaM: 1700,
  duracionS: 420,
  conductor: null,
});
const distanciaDelPdf = (pais: string, idioma: 'es' | 'en') =>
  reciboParaMostrar(recibo(pais), idioma).datos.find((d) => /Distanc/.test(d.etiqueta))?.valor;

describe('C-RECIBO-VIAJE: la distancia del recibo la decide el país, igual en la app y en el PDF', () => {
  it('un viaje de Estados Unidos va en millas aunque la app esté en español', () => {
    expect(textoDistancia(1.7, 'es', 'US')).toBe('1.1 mi');
    expect(distanciaDelPdf('US', 'es')).toBe('1.1 mi');
  });

  it('un viaje de Venezuela va en kilómetros aunque la app esté en inglés', () => {
    expect(textoDistancia(1.7, 'en', 'VE')).toBe('1.7 km');
    expect(distanciaDelPdf('VE', 'en')).toBe('1.7 km');
  });

  it('la pantalla usa la pieza única con el país del viaje, y no queda ninguna unidad por idioma', () => {
    expect(pantalla).toContain('textoDistancia(r.distanciaM / 1000, idioma, r.pais)');
    expect(pantalla).not.toContain('t.km(');
    expect(pantalla).toMatch(/pais\?: string \| null;/);
    expect(textos).not.toMatch(/km: \(m: number\)/);
  });
});
