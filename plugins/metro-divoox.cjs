/**
 * La configuración del empaquetador y de Babel de la app de clientes (C-PAQUETE-SIN-PIEZAS-AJENAS y
 * C-IPHONE-SOLO-VIAJES). Sin la variante «viajes» es la de Expo, sin un solo cambio: Android y la web
 * se arman igual que siempre. Con la variante entran los dos complementos y la memoria del
 * empaquetador se separa: una compilación nunca reutiliza código armado para la otra.
 */
const { mapaDeIndices } = require('./importes-directos.cjs');

const esViajes = () => process.env.EXPO_PUBLIC_DIVOOX_VARIANTE === 'viajes';

function metroDivoox(carpeta) {
  const { getDefaultConfig } = require('expo/metro-config');
  const config = getDefaultConfig(carpeta);
  if (!esViajes()) return config;
  const { huella } = require('./poda-variante.cjs').analizar();
  config.cacheVersion = `${config.cacheVersion ?? ''}:viajes:${huella}:${mapaDeIndices().huella}`;
  return config;
}

/** Los complementos de Babel: la poda y las importaciones directas, solo en la variante «viajes». */
const complementos = () =>
  esViajes()
    ? [require.resolve('./poda-variante.cjs'), require.resolve('./importes-directos.cjs')]
    : [];

module.exports = { metroDivoox, complementos };
