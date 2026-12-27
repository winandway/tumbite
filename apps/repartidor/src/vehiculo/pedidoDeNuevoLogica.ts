/**
 * C-PEDIDO-SE-SUBE (26 dic 2026) — todos los países. Lo que el equipo le pide de nuevo de su vehículo:
 * qué filas se pintan y cómo se llaman. Sin React para probarlo en node.
 */
import {
  type Idioma,
  filaSeguro,
  nombrePapelCarroceria,
  nombrePapelPais,
} from '@tumbite/compartido';
import type { FaltaServidor } from '../piezas/queTeFaltaLogica';
import { esDeCarga } from './tiposVehiculo';

/** El vehículo y las piezas que se abren (la primera es la del aviso tocado). */
export type PedidoAbierto = { vehiculoId: string; claves: string[] };

/** El documento con el que se sube cada pedido (el «vehículo» entero es su foto del frente). */
export const tipoDelPedido = (clave: string): string =>
  clave === 'vehiculo' ? 'foto_frente' : clave;

/** Lo pedido que dice el servidor, con la pieza del aviso de primera si se vino por uno. */
export function pedidoAbierto(
  faltas: readonly FaltaServidor[] | null | undefined,
  clave?: string,
): PedidoAbierto | null {
  const conPedido = (faltas ?? []).filter((f) => f.pedido && f.vehiculoId);
  const f = conPedido.find((x) => clave && x.pedido?.claves.includes(clave)) ?? conPedido[0];
  if (!f?.pedido || !f.vehiculoId) return null;
  const claves = f.pedido.claves;
  const primero = clave && claves.includes(clave) ? [clave] : [];
  return { vehiculoId: f.vehiculoId, claves: [...new Set([...primero, ...claves])] };
}

/**
 * ¿Lleva un viaje, un pedido o una ruta, o le suena una oferta? Se mira solo `trabajando`: `enCurso`
 * también es verdadero para quien está conectado y libre, y a ese sí se le abre lo pedido.
 */
export const llevaTrabajo = (t: { enCurso?: boolean; trabajando: boolean }): boolean =>
  t.trabajando;

/**
 * Qué hacer con un aviso ya tocado: `abrir` lo pedido, `esperar` a saber en qué está (app recién
 * abierta) o `descartar`. Con un viaje, un pedido, una ruta o una oferta no se abre: taparía el mapa.
 * Lo pedido sigue en la tarjeta del inicio para cuando termine.
 */
export const pasoDelToque = (p: {
  interrumpido: boolean;
  cargado: boolean;
}): 'abrir' | 'esperar' | 'descartar' =>
  p.interrumpido ? 'descartar' : p.cargado ? 'abrir' : 'esperar';

/** De un aviso tocado, la pieza del vehículo que se le pidió. null si es otro aviso. */
export function piezaDelToque(d: Record<string, unknown> | null | undefined): string | null {
  return d?.tipo === 'papeles_vehiculo'
    ? typeof d.documento === 'string'
      ? d.documento
      : ''
    : null;
}

/** El nombre de la fila, en palabras: nunca la clave cruda. */
export function nombreDeLoPedido(
  tipo: string,
  v: { tipo: string; carroceria?: string },
  pais: string | null | undefined,
  textos: Record<string, string>,
  idioma: Idioma,
): string {
  const en = idioma === 'en';
  if (tipo === 'foto_interior' && v.tipo === 'carro' && esDeCarga(v.carroceria))
    return en ? 'Photo of the cargo area' : 'Foto del cajón de carga';
  return (
    filaSeguro(tipo, pais, en)?.nombre ??
    nombrePapelCarroceria(tipo, en ? 'en' : 'es') ??
    nombrePapelPais(pais, v.tipo === 'carro' ? 'carro' : 'moto', tipo, idioma) ??
    new Map(Object.entries(textos)).get(tipo) ??
    (en ? 'Vehicle document' : 'Papel de tu vehículo')
  );
}
