import { useState } from 'react';
import { View } from 'react-native';
import { Mapa } from './Mapa';
import type { PropsMapaViaje } from './MapaViaje';

/**
 * C-VIAJE-MAPA-COMPLETO: la versión web del mapa del viaje a pantalla completa. Usa el mapa web de
 * siempre (Google con llave; si no, OpenStreetMap), al alto de toda la pantalla y solo con el punto de
 * esta etapa. La línea por las calles y el seguimiento con giro son de las apps (Android y iPhone).
 */
export function MapaViaje({ yo, punto, tipo, etiquetas }: PropsMapaViaje) {
  const [alto, setAlto] = useState(0);
  return (
    <View
      style={{ flex: 1 }}
      testID="viaje-mapa"
      onLayout={(ev) => setAlto(Math.round(ev.nativeEvent.layout.height))}
    >
      {alto > 0 ? (
        <Mapa
          yo={yo}
          restaurante={tipo === 'recogida' ? punto : null}
          casa={tipo === 'recogida' ? null : punto}
          alto={alto}
          etiquetas={{ yo: etiquetas.yo, restaurante: etiquetas.punto, casa: etiquetas.punto }}
        />
      ) : null}
    </View>
  );
}
