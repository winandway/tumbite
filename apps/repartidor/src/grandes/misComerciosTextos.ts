import {
  type ClaveFaltaComercio,
  type Idioma,
  enIdioma,
  formatearMonto,
} from '@tumbite/compartido';

/**
 * C-MIS-COMERCIOS (1 dic 2026): los textos de «Mis comercios» y el estado de cada comercio en una
 * línea, sin piezas de pantalla (se prueban solos). La pantalla es MisComercios.tsx.
 */
export type ComercioEquipo = {
  usuarioId: string;
  nombre: string;
  telefono: string | null;
  telefonoVerificado: boolean;
  tienda: { id: string; nombre: string; estado: string; tipo: string } | null;
  productos: number;
  pedidos: number;
  saldo: { disponible: number; moneda: string; sinSaldo: boolean } | null;
  faltan: { clave: ClaveFaltaComercio; quien: 'comercio' | 'divoox' }[];
};

export const T = {
  es: {
    titulo: (n: number) => `Mis comercios (${n})`,
    sinComercios:
      'Todavía no hay comercios en tu equipo. Cuando un restaurante, supermercado o cualquier negocio se registre en Divoox Merchant con tu código, aparece aquí al instante.',
    verificado: 'Teléfono verificado',
    sinTienda: 'Sin comercio creado',
    estado: {
      aprobado: 'Aprobado',
      pendiente: 'En revisión',
      rechazado: 'Rechazado',
      pausado: 'En pausa',
    } as Record<string, string>,
    productos: (n: number) => (n === 1 ? '1 producto' : `${n} productos`),
    sinProductos: 'Sin productos',
    saldo: (m: string) => `Saldo ${m}`,
    primerPedido: 'Ya recibió pedidos',
    sinPedidos: 'Sin primer pedido',
    listo: 'Todo en orden: ya vende en Divoox.',
    donde: 'Dónde:',
    dile: 'Dile:',
    loHaceDivoox: 'No tiene que hacer nada: lo revisa Divoox.',
    guia: 'Guía de la plantilla de Excel',
    whatsapp: 'WhatsApp',
    llamar: 'Llamar',
    sinCelular: 'Sin celular en su cuenta',
  },
  en: {
    titulo: (n: number) => `My businesses (${n})`,
    sinComercios:
      'No businesses on your team yet. When a restaurant, supermarket or any business signs up in Divoox Merchant with your code, it shows up here right away.',
    verificado: 'Verified phone',
    sinTienda: 'Business not created yet',
    estado: {
      aprobado: 'Approved',
      pendiente: 'In review',
      rechazado: 'Rejected',
      pausado: 'Paused',
    } as Record<string, string>,
    productos: (n: number) => (n === 1 ? '1 product' : `${n} products`),
    sinProductos: 'No products',
    saldo: (m: string) => `Balance ${m}`,
    primerPedido: 'Has received orders',
    sinPedidos: 'No first order yet',
    listo: 'All set: already selling on Divoox.',
    donde: 'Where:',
    dile: 'Tell them:',
    loHaceDivoox: 'Nothing to do: Divoox reviews it.',
    guia: 'Excel template guide',
    whatsapp: 'WhatsApp',
    llamar: 'Call',
    sinCelular: 'No phone on their account',
  },
};

/** El estado en una línea: aprobado, productos, saldo y primer pedido. */
export function estadoComercio(c: ComercioEquipo, idioma: Idioma): string[] {
  const t = enIdioma(T, idioma);
  if (!c.tienda) return [t.sinTienda];
  const partes = [
    new Map(Object.entries(t.estado)).get(c.tienda.estado) ?? c.tienda.estado,
    c.productos > 0 ? t.productos(c.productos) : t.sinProductos,
  ];
  if (c.saldo) {
    let monto = '—';
    try {
      monto = formatearMonto(c.saldo.disponible, c.saldo.moneda, idioma);
    } catch {
      // Moneda sin formato conocido: se muestra la raya.
    }
    partes.push(t.saldo(monto));
  }
  partes.push(c.pedidos > 0 ? t.primerPedido : t.sinPedidos);
  return partes;
}
