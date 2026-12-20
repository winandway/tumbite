import { Pressable } from 'react-native';
import { Text } from '@tumbite/movil';
import { textoHojaEspera } from './hojaEsperaLogica';

/**
 * C-DRIVER-MAPA-A-LA-VISTA: mientras espera ofertas, el renglón de arriba de la hoja la abre entera
 * («Ver todo») o la deja corta para ver el mapa («Ver el mapa»).
 */
export function BotonHojaEspera({
  idioma,
  abierta,
  alTocar,
}: {
  idioma: 'es' | 'en';
  abierta: boolean;
  alTocar: () => void;
}) {
  const texto = textoHojaEspera(idioma, abierta);
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      accessibilityLabel={texto}
      accessibilityState={{ expanded: abierta }}
      testID="hoja-espera-alternar"
      hitSlop={8}
      style={({ pressed }) => ({
        alignSelf: 'center',
        minHeight: 44,
        paddingHorizontal: 18,
        borderRadius: 22,
        borderWidth: 1,
        borderColor: '#E6E7EA',
        backgroundColor: pressed ? '#F4F5F7' : '#fff',
        alignItems: 'center',
        justifyContent: 'center',
      })}
    >
      <Text style={{ fontWeight: '700', fontSize: 14, lineHeight: 20, color: '#101010' }}>
        {texto}
      </Text>
    </Pressable>
  );
}
