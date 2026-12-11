import { useState } from 'react';
import { View } from 'react-native';
import { type Idioma, type RecogidaCambiada, enIdioma } from '@tumbite/compartido';
import { Boton, COLOR, C, Text } from '@tumbite/movil';
import { TEXTOS_VIAJE } from './textos';

/** Los cambios que el conductor ya marcó «Entendido» (sobreviven a que la pantalla se vuelva a montar). */
const vistos = new Set<string>();

/**
 * C-MOVER-RECOGIDA (9 dic 2026, todos los países): cuando el pasajero mueve el punto de recogida, el
 * conductor recibe el aviso al celular y, en la pantalla del viaje, esta franja con el punto nuevo y
 * el de antes, hasta que toca «Entendido». El mapa, «Navegar» y «Llegué» ya usan el punto nuevo
 * (salen de `origen_lat`/`origen_lng`, que el servidor cambió). Como «Edit pickup» de Uber.
 */
export function AvisoRecogidaCambiada({
  cambio,
  idioma,
}: {
  cambio: RecogidaCambiada | null | undefined;
  idioma: Idioma;
}) {
  const t = enIdioma(TEXTOS_VIAJE, idioma).activo;
  const [, refrescar] = useState(0);
  if (!cambio || vistos.has(cambio.id)) return null;
  return (
    <View
      testID="viaje-recogida-cambiada"
      accessibilityRole="alert"
      style={{ backgroundColor: COLOR.avisoSuave, borderRadius: 12, padding: 12, gap: 4 }}
    >
      <Text style={{ color: COLOR.aviso, fontWeight: '800', fontSize: 17 }}>
        {t.recogidaCambiadaTitulo}
      </Text>
      <Text style={{ color: '#666B73', fontSize: 12 }}>{t.recogidaCambiadaNueva}</Text>
      <Text style={{ color: C.secundario, fontWeight: '700' }}>{cambio.despues}</Text>
      {cambio.antes ? (
        <Text style={{ color: '#666B73', fontSize: 13 }}>
          {t.recogidaCambiadaAntes}: {cambio.antes}
        </Text>
      ) : null}
      <Text style={{ color: C.secundario, marginTop: 4 }}>{t.recogidaCambiadaMapa}</Text>
      <View style={{ marginTop: 6 }}>
        <Boton
          texto={t.recogidaCambiadaEntendido}
          alTocar={() => {
            vistos.add(cambio.id);
            refrescar((n) => n + 1);
          }}
          secundario
          testID="viaje-recogida-cambiada-entendido"
        />
      </View>
    </View>
  );
}
