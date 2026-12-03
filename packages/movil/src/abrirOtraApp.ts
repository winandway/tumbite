import { Linking } from 'react-native';

/**
 * C-CUENTA-OTRA-APP: el botón «Abrir Divoox Driver» (o la que toque) lleva a esa app en la tienda.
 * Es una salida a propósito, como la de las redes sociales: por eso vive en una sola pieza.
 */
export function abrirOtraApp(enlace: string) {
  void Linking.openURL(enlace);
}
