import type { ComponentProps } from 'react';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useTemaMapaManejo } from '@tumbite/compartido/src/temaMapa';
import { ColoresViaje, PETROLEO } from './coloresViaje';
import type { Punto } from './navegacionLogica';

type Marco = ComponentProps<typeof SafeAreaView>;

// Mantener el mismo árbol al amanecer y al anochecer evita reiniciar la cámara.
export function MarcoViaje({
  punto,
  enMapa,
  children,
  style,
  ...props
}: Marco & { punto: Punto; enMapa: boolean }) {
  const tema = useTemaMapaManejo(punto);
  const colores = enMapa && tema === 'noche' && Platform.OS !== 'web' ? PETROLEO : null;
  return (
    <ColoresViaje.Provider value={colores}>
      <SafeAreaView {...props} style={[style, colores && { backgroundColor: colores.fondo }]}>
        {colores && <StatusBar style="light" />}
        {children}
      </SafeAreaView>
    </ColoresViaje.Provider>
  );
}
