// C-FICHA-ES-US-PROPIA (16 dic 2026, auditor de tiendas): la ficha en español de Estados Unidos
// (es-US) lleva SUS capturas: pantallas en español con datos de Estados Unidos (Novi, tarjeta,
// dólares). Nunca las de Latinoamérica (bolívares, efectivo, saldo prepago): a un conductor o
// cliente de Estados Unidos le mostrarían lo que allá no existe (metadatos engañosos de Google Play).
// El gráfico destacado sí es el mismo del español.

/** Idioma de la ficha → carpeta de sus capturas y de su gráfico destacado. */
export const IDIOMAS_PLAY = new Map([
  ['en-US', { capturas: 'English', grafico: 'English' }],
  ['es-419', { capturas: 'Español', grafico: 'Español' }],
  ['es-ES', { capturas: 'Español', grafico: 'Español' }],
  ['es-US', { capturas: 'Español EE. UU.', grafico: 'Español' }],
]);
