/**
 * C-IPHONE-SOLO-VIAJES: «Carga y mudanzas» no viaja en la variante «viajes». La condición es la
 * variable de compilación escrita aquí mismo: al empaquetar queda en un valor fijo y el empaquetador
 * descarta la rama y, con ella, el módulo entero. `revisar-paquete-viajes.mjs` lo comprueba en el
 * paquete ya armado.
 */
type Modulo = typeof import('./CargaYMudanzas');

export const CargaYMudanzas: Modulo['CargaYMudanzas'] | null =
  process.env.EXPO_PUBLIC_DIVOOX_VARIANTE === 'viajes'
    ? null
    : // eslint-disable-next-line @typescript-eslint/no-require-imports -- carga condicional al compilar
      (require('./CargaYMudanzas') as Modulo).CargaYMudanzas;
