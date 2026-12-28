import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Idioma } from '@tumbite/compartido';
import { C, Text } from '@tumbite/movil';
import { textoAvisoAceptar, type AvisoAceptar as Aviso } from './aceptarOferta';

/**
 * C-ACEPTAR-NO-SE-PEGA: qué pasó con la oferta que aceptó, arriba y en cualquier pantalla, sin taparle los
 * botones ni frenarle la siguiente oferta (que sale por encima).
 */
export function AvisoAceptar({
  aviso,
  idioma,
  alCerrar,
}: {
  aviso: Aviso;
  idioma: Idioma;
  alCerrar: () => void;
}) {
  const { top } = useSafeAreaInsets();
  const { texto, boton } = textoAvisoAceptar(aviso, idioma);
  if (aviso.leido) return null;
  return (
    <View
      testID="aviso-aceptar"
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={{
        position: 'absolute',
        top: top + 8,
        left: 12,
        right: 12,
        zIndex: 50,
        elevation: 8,
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#2A2A2A',
        paddingHorizontal: 14,
        paddingTop: 12,
        gap: 2,
      }}
    >
      <Text style={{ fontSize: 16, lineHeight: 22, fontWeight: '700', color: C.secundario }}>
        {texto}
      </Text>
      <Pressable
        onPress={alCerrar}
        accessibilityRole="button"
        testID="aviso-aceptar-cerrar"
        style={{ minHeight: 48, justifyContent: 'center', alignSelf: 'flex-end' }}
      >
        <Text style={{ fontSize: 16, fontWeight: '800', color: C.secundario }}>{boton}</Text>
      </Pressable>
    </View>
  );
}
