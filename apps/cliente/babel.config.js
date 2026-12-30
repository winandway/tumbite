// C-PAQUETE-SIN-PIEZAS-AJENAS: cada importación de los índices compartidos va al archivo que la define.
const { complementos } = require('../../plugins/metro-divoox.cjs');

module.exports = (api) => {
  // La variante se elige al compilar: con otra, otra configuración.
  api.cache.using(() => process.env.EXPO_PUBLIC_DIVOOX_VARIANTE ?? '');
  return { presets: ['babel-preset-expo'], plugins: complementos() };
};
