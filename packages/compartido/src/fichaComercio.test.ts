import { describe, expect, it } from 'vitest';
import {
  fichaComercio,
  guiaProductos,
  mensajeComercio,
  type ClaveFaltaComercio,
} from './fichaComercio';

/**
 * C-MIS-COMERCIOS (1 dic 2026) — todos los países. La ficha de lo que le falta a un comercio del
 * equipo del Gerente: qué, dónde (con el botón real de Divoox Merchant) y la frase, en los dos
 * idiomas; el WhatsApp lleva la guía de la plantilla de Excel si le faltan productos.
 */
const CLAVES: ClaveFaltaComercio[] = [
  'sin_tienda',
  'en_revision',
  'rechazado',
  'pausado',
  'sin_productos',
  'sin_saldo',
  'sin_primer_pedido',
];

describe('C-MIS-COMERCIOS · ficha del comercio', () => {
  it('toda falta tiene qué, dónde y frase en español y en inglés', () => {
    for (const idioma of ['es', 'en'] as const)
      for (const c of CLAVES) {
        const f = fichaComercio(c, idioma);
        expect(f.que, `${c} ${idioma}`).toBeTruthy();
        expect(f.donde, `${c} ${idioma}`).toBeTruthy();
        expect(f.frase, `${c} ${idioma}`).toBeTruthy();
      }
    expect(fichaComercio('en_revision', 'es').loHaceDivoox).toBe(true);
    expect(fichaComercio('sin_tienda', 'es').donde).toContain('«Completar mi negocio»');
    expect(fichaComercio('sin_saldo', 'es').donde).toContain('«Recargar saldo»');
    expect(fichaComercio('sin_saldo', 'en').donde).toContain('“Top up balance”');
  });

  it('la guía de la plantilla: menú para restaurantes, catálogo para las demás tiendas', () => {
    expect(guiaProductos('restaurante', 'es')).toBe(
      'https://divoox.com/es/docs/restaurants/menu-spreadsheet',
    );
    expect(guiaProductos('supermercado', 'en')).toBe(
      'https://divoox.com/docs/restaurants/store-catalog',
    );
  });

  it('el WhatsApp numera lo que le toca, lleva la guía si faltan productos y omite lo de Divoox', () => {
    const m = mensajeComercio('Villa Ejemplo', ['en_revision', 'sin_productos'], 'tienda', 'es');
    expect(m).toMatch(/^Hola, Villa Ejemplo\. Soy tu Gerente de Zona en Divoox\./);
    expect(m).toContain('1) Sube tus productos');
    expect(m).toContain('https://divoox.com/es/docs/restaurants/store-catalog');
    expect(m).not.toContain('2) ');
    expect(m).not.toMatch(/revisando/);
    expect(mensajeComercio('Ana', [], 'restaurante', 'en')).toBe(
      'Hi, Ana. I’m your Zone Manager on Divoox. Can I help you with anything?',
    );
  });
});
