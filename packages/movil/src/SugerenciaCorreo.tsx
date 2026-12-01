import { Pressable } from 'react-native';
import {
  correoConErrata,
  sugerirCorreo,
  textoSugerenciaCorreo,
  type Idioma,
  MARCA,
} from '@tumbite/compartido';
import { Text } from './diseno';

/**
 * C-CORREO-SUGERENCIA: «¿Quisiste decir …@gmail.com?» debajo de la casilla del correo. Se toca y
 * se corrige; si no, no pasa nada (solo sugiere). C-CORREO-ERRATA: va DENTRO de toda casilla común
 * de correo (`Campo`), así ninguna pantalla se queda sin él; la errata segura además frena el envío.
 */
export function SugerenciaCorreo({
  correo,
  idioma,
  aceptar,
}: {
  correo: string;
  idioma: Idioma;
  aceptar: (correo: string) => void;
}) {
  const sugerido = correoConErrata(correo) ?? sugerirCorreo(correo);
  if (!sugerido) return null;
  return (
    <Pressable
      accessibilityRole="button"
      testID="sugerencia-correo"
      hitSlop={8}
      onPress={() => aceptar(sugerido)}
      style={{ marginTop: -4, marginBottom: 8 }}
    >
      <Text style={{ color: MARCA.colores.primario, fontWeight: '700' }}>
        {textoSugerenciaCorreo(idioma === 'en' ? 'en' : 'es', sugerido)}
      </Text>
    </Pressable>
  );
}
