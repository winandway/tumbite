import { useState } from 'react';
import { View } from 'react-native';
import { type DestinoCambiado, type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { Boton, COLOR, C, Text } from '@tumbite/movil';
import { TEXTOS_VIAJE } from './textos';

/** Los cambios que el conductor ya marcó «Entendido» (sobreviven a que la pantalla se vuelva a montar). */
const vistos = new Set<string>();

/**
 * C-CAMBIAR-DESTINO (2 dic 2026, todos los países): cuando el pasajero cambia el destino, el conductor
 * recibe el aviso al celular y, en la pantalla del viaje, esta franja con el destino nuevo, el de
 * antes y el precio nuevo, hasta que toca «Entendido». El mapa y «Navegar» ya apuntan al destino
 * nuevo (salen de `destino_lat`/`destino_lng`, que el servidor cambió).
 */
export function AvisoDestinoCambiado({
  cambio,
  moneda,
  idioma,
}: {
  cambio: DestinoCambiado | null | undefined;
  moneda: string;
  idioma: Idioma;
}) {
  const t = enIdioma(TEXTOS_VIAJE, idioma).activo;
  const [, refrescar] = useState(0);
  if (!cambio || vistos.has(cambio.id)) return null;
  return (
    <View
      testID="viaje-destino-cambiado"
      accessibilityRole="alert"
      style={{ backgroundColor: COLOR.avisoSuave, borderRadius: 12, padding: 12, gap: 4 }}
    >
      <Text style={{ color: COLOR.aviso, fontWeight: '800', fontSize: 17 }}>
        {t.destinoCambiadoTitulo}
      </Text>
      <Text style={{ color: '#666B73', fontSize: 12 }}>{t.destinoCambiadoNuevo}</Text>
      <Text style={{ color: C.secundario, fontWeight: '700' }}>{cambio.despues}</Text>
      {cambio.antes ? (
        <Text style={{ color: '#666B73', fontSize: 13 }}>
          {t.destinoCambiadoAntes}: {cambio.antes}
        </Text>
      ) : null}
      <Text style={{ color: C.secundario, marginTop: 4 }}>
        {t.destinoCambiadoPrecio}:{' '}
        <Text style={{ fontWeight: '800' }}>
          {formatearMonto(cambio.totalDespues, moneda, idioma)}
        </Text>
      </Text>
      <View style={{ marginTop: 6 }}>
        <Boton
          texto={t.destinoCambiadoEntendido}
          alTocar={() => {
            vistos.add(cambio.id);
            refrescar((n) => n + 1);
          }}
          secundario
          testID="viaje-destino-cambiado-entendido"
        />
      </View>
    </View>
  );
}
