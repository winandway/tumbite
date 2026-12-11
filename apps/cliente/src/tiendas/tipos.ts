import type { Plan } from '@tumbite/compartido';
import { urlFoto } from '@tumbite/movil';

/** Lo que el servidor manda de las tiendas (C-TIENDAS-VITRINA). */
export type TiendaCerca = {
  id: string;
  nombre: string;
  direccion: string;
  imagen: string | null;
  tipo: string;
  abierto: boolean;
  productos: number;
  minutos: number;
  distanciaKm: number | null;
};
export type FichaTienda = {
  id: string;
  nombre: string;
  direccion: string;
  lat: number | null;
  lng: number | null;
  imagen: string | null;
  tipo: string;
  abierto: boolean;
  plan: Plan;
  moneda: string;
  /** C-ALCOHOL-HORARIO: fuera de la hora legal, el alcohol no se puede agregar. */
  alcohol?: { ok: boolean; abre?: string };
  /** C-AGUA-RECARGA: recargadora o distribuidora de agua en botellón (null si no lo es). */
  agua?: { modo: 'recarga' | 'venta'; maxBotellones: number; tramos: number } | null;
};
export type ProductoTienda = {
  id: string;
  nombre: string;
  nombreEs: string;
  nombreEn: string;
  marca: string | null;
  tamano: string | null;
  unidadTamano: string | null;
  categoria: string | null;
  imagen: string | null;
  vendidoPor: 'each' | 'weight';
  unidadPeso: string | null;
  restriccion: string;
  precio: number;
  precioAntes: number | null;
  precioEstimado: number;
};
export type ResultadoBusqueda = ProductoTienda & {
  tiendaId: string;
  tienda: string;
  abierto: boolean;
  distanciaKm: number | null;
};

/** Foto del producto: la subida a Divoox o la dirección segura que puso la tienda en su planilla. */
export const fotoProducto = (ruta: string | null | undefined) =>
  ruta?.startsWith('https://') ? ruta : urlFoto(ruta);

/** «Brand · 500 mL» para debajo del nombre («each» se dice «unid.» o «ct», como en las tiendas). */
export const detalleProducto = (p: ProductoTienda, idioma: 'es' | 'en' = 'es') => {
  const unidad = p.unidadTamano === 'each' ? (idioma === 'en' ? 'ct' : 'unid.') : p.unidadTamano;
  return [p.marca, p.tamano && `${p.tamano}${unidad ? ` ${unidad}` : ''}`]
    .filter(Boolean)
    .join(' · ');
};
