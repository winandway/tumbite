import { Pressable, View } from 'react-native';
import { Text } from './diseno';
import { COLOR } from './tokens';

/**
 * C-CAMIONES-MUDANZA: una pregunta opcional de un toque. Tocar otra vez la elegida la quita. Botones
 * redondeados de la demostración: el elegido va en negro.
 */
export function Opciones({
  pregunta,
  etiqueta,
  opciones,
  valor,
  cambiar,
  testID,
}: {
  /** La pregunta escrita encima. Sin ella, la `etiqueta` es solo para el lector de pantalla. */
  pregunta?: string;
  etiqueta?: string;
  opciones: readonly { valor: string; texto: string }[];
  valor: string;
  cambiar: (valor: string) => void;
  testID: string;
}) {
  return (
    <View testID={testID} accessibilityRole="radiogroup" accessibilityLabel={pregunta ?? etiqueta}>
      {pregunta ? (
        <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '700', marginBottom: 6 }}>
          {pregunta}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {opciones.map((o) => {
          const elegida = o.valor === valor;
          return (
            <Pressable
              key={o.valor}
              onPress={() => cambiar(elegida ? '' : o.valor)}
              accessibilityRole="radio"
              // El navegador no lee `accessibilityState`: así lo anuncian la web y los teléfonos.
              aria-checked={elegida}
              hitSlop={4}
              testID={`${testID}-${o.valor}`}
              style={{
                minHeight: 40,
                justifyContent: 'center',
                borderWidth: 1,
                borderColor: elegida ? COLOR.texto : COLOR.borde,
                backgroundColor: elegida ? COLOR.texto : COLOR.blanco,
                borderRadius: 20,
                paddingHorizontal: 14,
              }}
            >
              <Text
                style={{
                  fontSize: 14,
                  lineHeight: 20,
                  fontWeight: '600',
                  color: elegida ? COLOR.blanco : COLOR.texto,
                }}
              >
                {o.texto}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
