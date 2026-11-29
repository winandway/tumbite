import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { PantallaEnlace, rutaSegura, useSesion } from '@tumbite/movil';

/**
 * C-ENLACES-ABREN-APP: el seguimiento compartido que llegó por un enlace (divoox.com/ride/…,
 * /order-status/…, /driver-trip/…, /track/…, /deliver/…) se ve aquí, dentro de la app.
 */
export default function Pagina() {
  const { ruta } = useLocalSearchParams<{ ruta?: string }>();
  const { idioma } = useSesion();
  if (!rutaSegura('cliente', ruta)) return <Redirect href="/" />;
  return (
    <PantallaEnlace
      app="cliente"
      ruta={ruta}
      idioma={idioma}
      alCerrar={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
