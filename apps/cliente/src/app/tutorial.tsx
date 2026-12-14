import { router, useLocalSearchParams } from 'expo-router';
import { PantallaTutorial, useSesion } from '@tumbite/movil';
import { destinoDeBanner } from '@tumbite/compartido';

/**
 * C-TUTORIALES-VIDEO: el video tutorial que abre un banner, a pantalla completa. El botón del final
 * lleva a lo que enseña (pedir la moto, ir a comprar) en lugar del video.
 */
export default function Tutorial() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { api, idioma } = useSesion();
  const cerrar = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <PantallaTutorial
      id={id ?? ''}
      idioma={idioma}
      api={api}
      alCerrar={cerrar}
      alAccion={(accion) => {
        const ruta = destinoDeBanner({
          id: '',
          titulo: '',
          texto: '',
          imagen: '',
          codigo: null,
          destino: accion,
        });
        if (ruta) router.replace(ruta);
        else cerrar();
      }}
    />
  );
}
