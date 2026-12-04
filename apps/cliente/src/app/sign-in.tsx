import { useEffect } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Acceso, PuertaTelefono, useSesion } from '@tumbite/movil';

/**
 * C-MIRAR-SIN-CUENTA: «Entrar» y «¿Eres nuevo? Crea tu cuenta» de la portada. Al entrar (o crear la
 * cuenta) vuelve a la portada (router.replace solo si no hay a dónde volver); si ya había sesión, ni
 * se muestra.
 *
 * C-TELEFONO-AL-REGISTRARSE (4 dic 2026, Richard): al terminar el registro, esta pantalla muestra la
 * puerta del celular antes de volver a la portada. La cuenta nueva no cae en la portada sin ver el
 * código; la cuenta vieja con celular sin confirmar sigue con la franja (no se le tapa la portada).
 */
function DespuesDeEntrar() {
  useEffect(() => {
    // Vuelve a la portada que ya estaba abierta (sin apilar otra encima).
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);
  return null;
}

export default function Entrar() {
  const { usuario } = useSesion();
  const { crear } = useLocalSearchParams<{ crear?: string }>();
  if (usuario)
    return (
      <PuertaTelefono>
        <DespuesDeEntrar />
      </PuertaTelefono>
    );
  return (
    <Acceso
      rolRegistro="cliente"
      pideCumple
      modoInicial={crear === '1' ? 'registro' : 'entrar'}
      seguirMirando={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
