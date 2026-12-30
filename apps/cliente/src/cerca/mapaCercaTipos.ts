import type { ReactNode } from 'react';
import type { MarcaCerca } from '@tumbite/compartido';
import type { Punto } from '../ubicacion';

export type PropsMapaCerca = {
  /** Dónde está la persona (o la recogida que eligió). */
  yo: Punto;
  /** Con destino, el mapa lo encuadra y une los dos puntos. */
  destino?: Punto | null;
  motos: readonly Punto[];
  carros: readonly Punto[];
  alto: number;
  /** Lo que lee el lector de pantalla. */
  etiqueta: string;
  /** La píldora negra de arriba («La más cercana llega en unos 2 min»). */
  pastilla?: ReactNode;
  /** De lado a lado, sin esquinas redondas (la cabecera de «Pedir viaje»). */
  aSangre?: boolean;
};

export type MarcaDelMapa = Punto & { id: string; marca: MarcaCerca };

/** Todo lo que se dibuja, en orden (los vehículos debajo; tú y tu destino, encima). */
export function marcasDelMapa(
  p: Pick<PropsMapaCerca, 'yo' | 'destino' | 'motos' | 'carros'>,
): MarcaDelMapa[] {
  // El id es el lugar en la lista, nunca un conductor: el servidor no manda ninguno.
  return [
    ...p.carros.map((x, i) => ({ ...x, id: `carro-${i}`, marca: 'carro' as const })),
    ...p.motos.map((x, i) => ({ ...x, id: `moto-${i}`, marca: 'moto' as const })),
    { ...p.yo, id: 'yo', marca: 'yo' as const },
    ...(p.destino ? [{ ...p.destino, id: 'destino', marca: 'destino' as const }] : []),
  ];
}

export const claveDeMarcas = (l: readonly MarcaDelMapa[]) =>
  l.map((m) => `${m.id}:${m.lat},${m.lng}`).join('|');
