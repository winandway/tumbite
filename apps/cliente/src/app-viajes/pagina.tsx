import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { PantallaEnlace, rutaSegura, useSesion } from '@tumbite/movil';
import { paginaDeViaje } from '../soloViajes/rutas';

/**
 * C-ENLACES-ABREN-APP en la variante «viajes» (C-IPHONE-SOLO-VIAJES): dentro de la app solo se ve el
 * seguimiento compartido de un viaje. Cualquier otra página lleva al inicio.
 */
export default function Pagina() {
  const { ruta } = useLocalSearchParams<{ ruta?: string }>();
  const { idioma } = useSesion();
  if (!paginaDeViaje(ruta) || !rutaSegura('cliente', ruta)) return <Redirect href="/" />;
  return (
    <PantallaEnlace
      app="cliente"
      ruta={ruta}
      idioma={idioma}
      alCerrar={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
