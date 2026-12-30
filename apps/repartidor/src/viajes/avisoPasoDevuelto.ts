import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import {
  type MontoEnMano,
  type PasoDevuelto,
  formatearMonto,
  textoLocal,
  textosSinSenal,
} from '@tumbite/compartido';

/** Si otro aviso del sistema lo tapó, vuelve a salir pasado este tiempo (o al volver a la app). */
export const REPETIR_AVISO_MS = 60_000;

/** C-RECHAZO-CIERRE: además del motivo, cuánto sí se cobra en mano (dólares y, si hay, bolívares). */
function mensajeDelAviso(d: PasoDevuelto & { enMano?: MontoEnMano }, idioma: string) {
  if (!d.enMano) return d.mensaje;
  const en = idioma === 'en';
  const { monto, moneda, local } = d.enMano;
  if (monto === 0)
    return `${d.mensaje}\n\n${en ? 'There is nothing left to collect in person.' : 'No queda nada por cobrar en mano.'}`;
  const cuanto = `${formatearMonto(monto, moneda, en ? 'en' : 'es')}${
    local ? ` (${textoLocal(local, en ? 'en' : 'es')})` : ''
  }`;
  return `${d.mensaje}\n\n${en ? 'Do collect in person' : 'Sí cobra en mano'}: ${cuanto}.`;
}

/**
 * C-RECHAZO-NO-SE-PIERDE: dice el paso que el servidor no aceptó hasta que el conductor toca
 * «Entendido». En Android abrir un aviso cierra el que estaba puesto, y con la app detrás puede no
 * llegar a verse: ninguna de las dos cosas cuenta como leído.
 */
export function useAvisoPasoDevuelto(
  devuelto: (PasoDevuelto & { cobroTerminal?: boolean; enMano?: MontoEnMano }) | null,
  alLeer: () => void,
  idioma: string,
) {
  const [vez, setVez] = useState(0);
  const dicho = useRef<{ devuelto: PasoDevuelto; vez: number } | null>(null);
  const reloj = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (!devuelto) dicho.current = null;
    if (!devuelto || (dicho.current?.devuelto === devuelto && dicho.current.vez === vez)) return;
    const este = { devuelto, vez };
    dicho.current = este;
    clearTimeout(reloj.current);
    const ts = textosSinSenal(idioma);
    const titulo = devuelto.cobroTerminal
      ? idioma === 'en'
        ? 'Trip payment'
        : 'Pago del viaje'
      : ts.devuelto;
    Alert.alert(
      titulo,
      mensajeDelAviso(devuelto, idioma),
      [{ text: ts.entendido, onPress: alLeer }],
      {
        cancelable: false,
        // Lo cerró otro aviso. Si lo cerró su propia repetición, ya no es el puesto y no cuenta.
        onDismiss: () => {
          if (dicho.current !== este) return;
          clearTimeout(reloj.current);
          reloj.current = setTimeout(() => setVez((n) => n + 1), REPETIR_AVISO_MS);
        },
      },
    );
  }, [devuelto, vez, alLeer, idioma]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => {
      // Solo Android cierra o se come un aviso; en iPhone repetirlo apilaría copias.
      if (Platform.OS === 'android' && e === 'active' && dicho.current) setVez((n) => n + 1);
    });
    return () => {
      sub.remove();
      clearTimeout(reloj.current);
    };
  }, []);
}
