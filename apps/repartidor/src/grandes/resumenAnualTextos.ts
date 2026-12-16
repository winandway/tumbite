import { type Idioma, enIdioma } from '@tumbite/compartido';

/**
 * C-RESUMEN-ANUAL-POR-PAIS (16 dic 2026, auditor de tiendas en la ficha de Venezuela): «Tu año» decía
 * «lleva tu propio registro de millas» a un conductor de El Vigía. Como en el resto de Driver, la unidad
 * la decide el país (usaMillas): millas en EE. UU., kilómetros en el resto. El consejo del registro
 * para los impuestos es de Estados Unidos (1099): solo va con millas.
 */
const T = {
  es: {
    base: 'Entregas, distancia y lo que ganaste por mes. La distancia es una estimación: del restaurante a la dirección del cliente, en línea recta.',
    impuestos: ' Para tus impuestos, lleva también tu propio registro de millas.',
    mi: 'millas',
    km: 'km',
  },
  en: {
    base: 'Deliveries, distance and what you earned each month. The distance is an estimate: from the restaurant to the customer’s address, in a straight line.',
    impuestos: ' For taxes, keep your own mileage log too.',
    mi: 'miles',
    km: 'km',
  },
};

export function textosResumenAnual(idioma: Idioma, millas: boolean) {
  const t = enIdioma(T, idioma);
  return { ayuda: millas ? t.base + t.impuestos : t.base, unidad: millas ? t.mi : t.km };
}
