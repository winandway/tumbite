import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TIPOS_COMERCIO } from '@tumbite/compartido';
import { datosAltaRapida, faltaEnAlta, tiposDelAlta } from './altaRapidaLogica';

/** C-ALTA-NATIVA (14 dic 2026): el negocio se crea con tres datos, sin salir de la app. */
const BASE = { tipo: '', nombre: '', direccion: '', lat: '', lng: '', telefono: '' };

describe('C-ALTA-NATIVA: alta del negocio con tres datos', () => {
  it('pide solo qué vende, el nombre y la dirección', () => {
    expect(faltaEnAlta(BASE)).toBe('tipo');
    expect(faltaEnAlta({ ...BASE, tipo: 'restaurante' })).toBe('nombre');
    expect(faltaEnAlta({ ...BASE, tipo: 'agua', nombre: 'Agua Clara' })).toBe('direccion');
    // C-ALTA-CON-PUNTO: la dirección escrita a mano no basta: hay que tocar la sugerencia.
    expect(
      faltaEnAlta({ ...BASE, tipo: 'agua', nombre: 'Agua Clara', direccion: 'Av. Bolívar 10' }),
    ).toBe('punto');
    expect(
      faltaEnAlta({
        ...BASE,
        tipo: 'agua',
        nombre: 'Agua Clara',
        direccion: 'Av. Bolívar 10',
        lat: '8.29',
        lng: '-62.73',
      }),
    ).toBeNull();
  });

  it('el cuerpo pasa el esquema del servidor, con el punto solo si vino de una sugerencia', () => {
    const d = datosAltaRapida({
      ...BASE,
      tipo: 'restaurante',
      nombre: ' Pizzería La Esquina ',
      direccion: 'Av. Bolívar Norte, Valencia',
      lat: '10.18',
      lng: '-68.0',
    });
    expect(d).toMatchObject({
      nombre: 'Pizzería La Esquina',
      tipoComercio: 'restaurante',
      lat: 10.18,
      lng: -68,
      telefono: '',
    });
    const sinPunto = datosAltaRapida({
      ...BASE,
      tipo: 'mercado',
      nombre: 'Mercado Ejemplo',
      direccion: 'Calle 5, El Vigía',
      lat: '10.1',
    });
    expect(sinPunto.lat).toBeNull();
    expect(sinPunto.lng).toBeNull();
  });
});

/**
 * C-MERCHANT-SIN-DORMIDOS (14 dic 2026, rechazo 5.6 de Apple a Divoox Merchant) — todos los países.
 * El alta solo ofrece los tipos que el servidor dice abiertos; un tipo de tienda cerrado no pasa,
 * con su motivo (nunca un botón apagado sin explicar).
 */
describe('C-MERCHANT-SIN-DORMIDOS: tipos de tienda con el servicio apagado', () => {
  const LLENO = {
    ...BASE,
    nombre: 'Mercado Ejemplo',
    direccion: 'Av. Bolívar 10',
    lat: '8.29',
    lng: '-62.73',
  };
  it('con solo restaurantes abiertos, un mercado no pasa y un restaurante sí', () => {
    expect(faltaEnAlta({ ...LLENO, tipo: 'mercado' }, ['restaurante'])).toBe('tipoCerrado');
    expect(faltaEnAlta({ ...LLENO, tipo: 'restaurante' }, ['restaurante'])).toBeNull();
    expect(faltaEnAlta({ ...LLENO, tipo: 'agua' }, ['restaurante', 'agua'])).toBeNull();
  });
  it('se pintan solo los tipos abiertos; sin respuesta del servidor, solo el restaurante', () => {
    expect(tiposDelAlta(['restaurante'])).toEqual(['restaurante']);
    expect(tiposDelAlta(null)).toEqual(['restaurante']);
    expect(tiposDelAlta(['agua', 'restaurante'])).toEqual(['restaurante', 'agua']);
    expect(tiposDelAlta([...TIPOS_COMERCIO])).toEqual([...TIPOS_COMERCIO]);
  });
  it('la pantalla pide la lista al servidor, pinta solo esa y explica por qué faltan tipos', () => {
    const s = readFileSync(join(__dirname, 'AltaRapida.tsx'), 'utf8');
    expect(s).toContain("'/datos/mi-restaurante/tipos'");
    expect(s).toMatch(/tiposDelAlta\(abiertos\)\.map\(/);
    expect(s).not.toMatch(/TIPOS_COMERCIO\.map\(/);
    expect(s).toContain('TEXTOS_TIPO_COMERCIO_CERRADO');
  });
});
