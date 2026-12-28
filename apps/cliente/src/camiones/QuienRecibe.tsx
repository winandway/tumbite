import { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { Idioma } from '@tumbite/compartido';
import { Campo, COLOR, Icono, LETRA, Text } from '@tumbite/movil';
import { type DatosQuienRecibe, tieneQuienRecibe } from './logica';
import { textosCamiones } from './textos';

/**
 * C-CAMIONES-ENCARGADO (Richard, 27 dic 2026) — Venezuela, visible desde cualquier país. Quién recibe al
 * camión en cada punta. Opcional y cerrado, para que no estorbe; el conductor lo ve solo al contratarlo.
 */
export function QuienRecibe({
  datos,
  cambiar,
  errores,
  pais,
  idioma,
}: {
  datos: DatosQuienRecibe;
  cambiar: (parte: Partial<DatosQuienRecibe>) => void;
  errores: Partial<Record<keyof DatosQuienRecibe, string>>;
  pais: string;
  idioma: Idioma;
}) {
  const t = textosCamiones(idioma);
  const [tocado, setTocado] = useState<boolean | null>(null);
  // Con algo escrito se ve sin tocar nada: volver a entrar no esconde lo que ya puso.
  const abierto = (tocado ?? tieneQuienRecibe(datos)) || tieneQuienRecibe(errores);
  const puntas = [
    ['recoger', t.recibeRecoger, 'recibeRecogerNombre', 'recibeRecogerTelefono'],
    ['entregar', t.recibeEntregar, 'recibeEntregarNombre', 'recibeEntregarTelefono'],
  ] as const;
  return (
    <View style={{ gap: 8 }}>
      <Pressable
        onPress={() => setTocado(!abierto)}
        accessibilityRole="button"
        accessibilityState={{ expanded: abierto }}
        testID="camiones-quien-recibe"
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 }}
      >
        <Icono nombre="person-outline" tamano={20} color={COLOR.texto} />
        <View style={{ flex: 1 }}>
          <Text style={LETRA.cuerpoFuerte}>{t.quienRecibe}</Text>
          <Text style={[LETRA.secundario, { fontSize: 13 }]}>{t.quienRecibeSub}</Text>
        </View>
        <Icono
          nombre={abierto ? 'chevron-up' : 'chevron-down'}
          tamano={18}
          color={COLOR.textoSuave}
        />
      </Pressable>
      {abierto
        ? puntas.map(([punta, titulo, nombre, tel]) => (
            <View key={punta}>
              <Campo
                etiqueta={titulo}
                tipo="nombre"
                // eslint-disable-next-line security/detect-object-injection -- `nombre` es uno de dos campos fijos
                value={datos[nombre]}
                onChangeText={(x) => cambiar({ [nombre]: x })}
                maxLength={60}
                // eslint-disable-next-line security/detect-object-injection -- `nombre` es uno de dos campos fijos
                error={errores[nombre]}
                testID={`camiones-recibe-${punta}-nombre`}
              />
              <Campo
                etiqueta={t.recibeTelefono}
                tipo="celular"
                pais={pais}
                // eslint-disable-next-line security/detect-object-injection -- `tel` es uno de dos campos fijos
                value={datos[tel]}
                onChangeText={(x) => cambiar({ [tel]: x })}
                // eslint-disable-next-line security/detect-object-injection -- `tel` es uno de dos campos fijos
                error={errores[tel]}
                testID={`camiones-recibe-${punta}-telefono`}
              />
            </View>
          ))
        : null}
    </View>
  );
}
