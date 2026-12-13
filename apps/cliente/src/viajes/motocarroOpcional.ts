/**
 * C-IPHONE-SOLO-VIAJES y C-MOTOCARRO: la tarjeta del Motocarro no viaja en la variante «viajes» (la
 * del iPhone lleva solo Moto y Carro). Igual que «Carga y mudanzas» (`cargaOpcional.ts`): la condición
 * es la variable de compilación escrita aquí mismo, y el empaquetador descarta el módulo entero.
 */
type Modulo = typeof import('./OpcionMotocarro');

export const OpcionMotocarro: Modulo['OpcionMotocarro'] | null =
  process.env.EXPO_PUBLIC_DIVOOX_VARIANTE === 'viajes'
    ? null
    : // eslint-disable-next-line @typescript-eslint/no-require-imports -- carga condicional al compilar
      (require('./OpcionMotocarro') as Modulo).OpcionMotocarro;
