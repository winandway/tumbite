/**
 * C-PAQUETE-SIN-PIEZAS-AJENAS (30 dic 2026): lo que en las piezas comunes no es de la app de clientes de
 * iPhone (que solo lleva viajes en Moto y en Carro) va detrás de esta bandera. Aquí siempre es «no». Al
 * compilar esa app, `plugins/poda-variante.cjs` la vuelve «sí» y borra del paquete las ramas y los textos
 * que ya no se usan. Nadie la cambia con la app abierta: no mira el aparato, la tienda ni la cuenta.
 */
export const SOLO_VIAJES = false as boolean;
