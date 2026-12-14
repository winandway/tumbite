import { router, useLocalSearchParams } from 'expo-router';
import { PantallaGuia, useSesion } from '@tumbite/movil';

/** C-TUTORIALES-VIDEO: la guía de Docs que abre un banner, dentro de la app. */
export default function Guia() {
  const { guia } = useLocalSearchParams<{ guia?: string }>();
  const { idioma } = useSesion();
  return (
    <PantallaGuia
      guia={guia}
      idioma={idioma}
      alCerrar={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
