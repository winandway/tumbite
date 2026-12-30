import { SOLO_VIAJES } from './variante';

/**
 * Servicios del inicio del cliente («como los grandes», 18 oct 2026). El servidor manda el catálogo
 * con el estado de cada servicio en la ciudad (GET /datos/servicios); la app lo pinta en ESTE
 * orden, dictado por Richard: lo que ya se vende primero, después lo que viene. Un servicio que el
 * servidor agregue y la app no conozca va al final, por su «orden» de la base.
 */
const TODOS_LOS_SERVICIOS = [
  'comida',
  'moto',
  'carro',
  // C-MOTOCARRO (13 dic 2026): la moto de tres ruedas cerrada, junto a Moto y Carro.
  'motocarro',
  'envios',
  'mercado',
  'farmacia',
  'licores',
  // C-AGUA-RECARGA (9 dic 2026): agua en botellón (recarga de ida y vuelta o venta del lleno).
  'agua',
  // C-AMBULANCIA (17 dic 2026): directorio de ambulancias privadas de la zona (llamar al dueño).
  'ambulancia',
  'mas',
] as const;
/** C-PAQUETE-SIN-PIEZAS-AJENAS: la app de solo viajes no lleva la lista de los demás servicios. */
export const ORDEN_SERVICIOS = (
  SOLO_VIAJES ? ['moto', 'carro'] : TODOS_LOS_SERVICIOS
) as typeof TODOS_LOS_SERVICIOS;
export type IdServicio = (typeof ORDEN_SERVICIOS)[number];

export type EstadoServicio = 'disponible' | 'proximamente' | 'suspendido' | 'no_disponible_zona';
export type AccionServicio =
  'abrir' | 'muy_pronto' | 'en_pausa' | 'no_disponible_zona' | 'actualizar_app';

/** Lo que devuelve GET /datos/servicios por cada servicio. */
export type ServicioCatalogo = {
  id: string;
  nombre: string;
  descripcion: string;
  icono: string;
  orden: number;
  estado: EstadoServicio;
  accion: AccionServicio;
};
export type RespuestaServicios = {
  zona: { id: string; nombre: string } | null;
  servicios: ServicioCatalogo[];
  /**
   * C-CAMIONES-CLASIFICADOS: viene solo cuando hay Camiones en alguna ciudad (se contrata desde
   * cualquier país). `banner`: si sale «Contrata camiones» en el carrusel del inicio. `desdeFuera`: la
   * persona no está en Venezuela, según la red (un servidor viejo no lo manda).
   */
  camiones?: { banner: boolean; desdeFuera?: boolean };
};

export function ordenarServicios<T extends { id: string; orden: number }>(lista: T[]): T[] {
  const puesto = new Map<string, number>(ORDEN_SERVICIOS.map((id, i) => [id, i]));
  return [...lista].sort(
    (a, b) =>
      (puesto.get(a.id) ?? ORDEN_SERVICIOS.length) - (puesto.get(b.id) ?? ORDEN_SERVICIOS.length) ||
      a.orden - b.orden ||
      a.id.localeCompare(b.id),
  );
}

/**
 * C-EXPLORAR (30 oct 2026), como la pestaña «Services» de Uber y «Browse» de DoorDash: «Más» muestra
 * todos los servicios en grupos (viajes, pedidos, envíos), en el orden de siempre. Lo que el código no
 * conoce va al final, en «otros».
 */
export const GRUPOS_EXPLORAR = [
  { id: 'viajes', servicios: ['moto', 'carro', 'motocarro'] },
  { id: 'pedidos', servicios: ['comida', 'mercado', 'farmacia', 'licores', 'agua'] },
  { id: 'envios', servicios: ['envios'] },
] as const;

export function agruparServicios<T extends { id: string; orden: number }>(
  lista: T[],
): { id: string; servicios: T[] }[] {
  const usados = new Set<string>(['mas']);
  const grupos = GRUPOS_EXPLORAR.map((g) => {
    const ids = g.servicios as readonly string[];
    const servicios = ordenarServicios(lista.filter((s) => ids.includes(s.id)));
    servicios.forEach((s) => usados.add(s.id));
    return { id: g.id as string, servicios };
  });
  const otros = ordenarServicios(lista.filter((s) => !usados.has(s.id)));
  return [...grupos, { id: 'otros', servicios: otros }].filter((g) => g.servicios.length);
}

/**
 * C-SOLO-LO-TERMINADO (3 nov 2026, Richard: «no ponga pronto… vamos a mostrar lo que esté
 * terminado»): la portada y «Más» enseñan solo lo que se puede usar ya. Comida va siempre (es la
 * puerta de entrada); lo que viene no se muestra hasta que el servidor lo abra en la ciudad.
 */
export function serviciosTerminados<T extends { id: string; orden: number; accion: string }>(
  lista: T[],
): T[] {
  return ordenarServicios(
    lista.filter((s) => s.id === 'comida' || (s.id !== 'mas' && s.accion === 'abrir')),
  );
}

/** «Más» solo tiene sentido si hay algo más que Comida para elegir. */
export function hayMasServicios(lista: { id: string; orden: number; accion: string }[]): boolean {
  return serviciosTerminados(lista).length > 1;
}
