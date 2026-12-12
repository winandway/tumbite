// C-IPHONE-SOLO-VIAJES (11 dic 2026, Richard por Gerencia): la app de clientes para iPhone se compila
// SIEMPRE en la variante «viajes» (solo Moto y Carro). Android conserva la completa. Esta es la única
// pieza que decide la variante de cada compilación; los guiones de compilar la suman a su entorno.
export const VARIANTE_VIAJES = 'viajes';

/** La variante con que se compila una app para una plataforma (null: la completa). */
export function varianteDe(app, plataforma) {
  return app === 'cliente' && plataforma === 'ios' ? VARIANTE_VIAJES : null;
}

/** Las variables que la compilación necesita para esa variante. */
export function entornoDeVariante(app, plataforma) {
  const v = varianteDe(app, plataforma);
  return v ? { EXPO_PUBLIC_DIVOOX_VARIANTE: v } : {};
}
