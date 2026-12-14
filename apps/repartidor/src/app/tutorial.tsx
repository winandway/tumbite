import { router, useLocalSearchParams } from 'expo-router';
import { PantallaTutorial, useSesion } from '@tumbite/movil';

/**
 * C-TUTORIALES-VIDEO: el video tutorial que abre un banner de Driver, a pantalla completa. El botón
 * del final («Conectarme ahora») vuelve al inicio, donde está el botón para conectarse.
 */
export default function Tutorial() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { api, idioma } = useSesion();
  const inicio = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <PantallaTutorial id={id ?? ''} idioma={idioma} api={api} alCerrar={inicio} alAccion={inicio} />
  );
}
