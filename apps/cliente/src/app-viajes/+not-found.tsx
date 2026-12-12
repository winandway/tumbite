import { Redirect } from 'expo-router';

/**
 * C-IPHONE-SOLO-VIAJES: una dirección que esta variante no tiene (un enlace viejo a comida, tiendas o
 * paquetes) lleva al inicio; nunca a una pantalla vacía.
 */
export default function NoExiste() {
  return <Redirect href="/" />;
}
