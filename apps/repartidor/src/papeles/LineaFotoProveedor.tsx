import { useSyncExternalStore } from 'react';
import { Platform, View } from 'react-native';
import { type VehiculoDeFoto, enlacePrivacidad } from '@tumbite/compartido';
import { COLOR, Text, abrirPagina, useSesion } from '@tumbite/movil';
import { loSabido, oirLoSabido, saleLineaFoto, textosLineaFoto } from './avisoFotoProveedor';

/** ¿Va la línea en esta foto? (para la pantalla que tiene que hacerle lugar). */
export function useLineaFoto(foto: string, vehiculo?: VehiculoDeFoto): boolean {
  const sabido = useSyncExternalStore(oirLoSabido, loSabido, loSabido);
  return saleLineaFoto(Platform.OS, foto, vehiculo, sabido);
}

/**
 * C-LINEA-FOTO-PROVEEDOR: la ÚNICA pieza de la línea. Va debajo del botón que envía la foto, siempre entera (sin
 * recortar ni «Leer más»), también con la letra grande del teléfono: empuja lo de abajo, nunca tapa el botón.
 */
export function LineaFotoProveedor({
  foto,
  vehiculo,
}: {
  /** La foto que envía ese botón, con el nombre con que sube. */
  foto: string;
  vehiculo?: VehiculoDeFoto;
}) {
  const { idioma } = useSesion();
  if (!useLineaFoto(foto, vehiculo)) return null;
  const t = textosLineaFoto(idioma);
  const letra = { fontSize: 12, lineHeight: 17, color: COLOR.textoSuave } as const;
  return (
    <View testID={`linea-foto-${foto}`}>
      <Text style={letra}>
        {t.linea}{' '}
        <Text
          accessibilityRole="link"
          onPress={() => abrirPagina(enlacePrivacidad(idioma))}
          testID={`linea-foto-${foto}-privacidad`}
          style={[letra, { fontWeight: '700', textDecorationLine: 'underline' }]}
        >
          {t.privacidad}
        </Text>
      </Text>
    </View>
  );
}
