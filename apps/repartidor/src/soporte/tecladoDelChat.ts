import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { OfertaBloqueo } from '@tumbite/oferta-bloqueo';
import { loQueTapaElTeclado } from './lugarDelChat';

/** Pide a Android que el teclado no suba la ventana; false si esta compilación no sabe hacerlo. */
function ventanaQuieta(quieta: boolean): boolean {
  try {
    return OfertaBloqueo?.ventanaQuietaConTeclado?.(quieta) === true;
  } catch {
    // Compilación vieja o pantalla cerrándose: el teclado sigue como siempre.
    return false;
  }
}

/**
 * C-CAMILA-ANDROID-SIN-PERMISO (27 dic 2026) — todos los países, solo Android. Con el teclado abierto Android subía
 * la ventana entera (`softwareKeyboardLayoutMode: "pan"`) y el chat quedaba encima de la barra de estado. Mientras
 * el chat está abierto la ventana se queda quieta y el chat se achica lo que tapa el teclado. Al salir vuelve
 * el modo de siempre. Devuelve lo que hay que dejar libre abajo.
 */
export function useTecladoDelChat(debajo: number): number {
  const [alto, setAlto] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android' || !ventanaQuieta(true)) return;
    const abre = Keyboard.addListener('keyboardDidShow', (ev) => setAlto(ev.endCoordinates.height));
    const cierra = Keyboard.addListener('keyboardDidHide', () => setAlto(0));
    return () => {
      abre.remove();
      cierra.remove();
      ventanaQuieta(false);
    };
  }, []);
  return loQueTapaElTeclado(alto, debajo);
}
