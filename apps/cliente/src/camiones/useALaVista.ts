import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';

/** ¿Es la pantalla que se está viendo? Con ella un sondeo descansa detrás de otra y lee al volver. */
export function useALaVista(): boolean {
  const [aLaVista, setALaVista] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setALaVista(true);
      return () => setALaVista(false);
    }, []),
  );
  return aLaVista;
}
