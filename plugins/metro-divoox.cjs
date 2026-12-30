/* global module, require, process */
/**
 * La configuración del empaquetador y de Babel de las tres apps (C-PAQUETE-SIN-PIEZAS-AJENAS y
 * C-IPHONE-SOLO-VIAJES). Es la de Expo; solo cambia la memoria del empaquetador, que se separa por
 * variante y por lo que hacen los dos complementos: una compilación nunca reutiliza código armado para
 * otra variante.
 */
const { mapaDeIndices } = require('./importes-directos.cjs');

const esViajes = () => process.env.EXPO_PUBLIC_DIVOOX_VARIANTE === 'viajes';

function metroDivoox(carpeta) {
  const { getDefaultConfig } = require('expo/metro-config');
  const config = getDefaultConfig(carpeta);
  const variante = esViajes()
    ? `viajes:${require('./poda-variante.cjs').analizar().huella}`
    : 'completa';
  config.cacheVersion = `${config.cacheVersion ?? ''}:${variante}:${mapaDeIndices().huella}`;
  return config;
}

/** Los complementos de Babel de una app: la poda, solo en la variante «viajes». */
const complementos = () => [
  ...(esViajes() ? [require.resolve('./poda-variante.cjs')] : []),
  require.resolve('./importes-directos.cjs'),
];

module.exports = { metroDivoox, complementos };
