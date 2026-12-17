import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { LADO_MARCA_AGUA, OPACIDAD_MARCA_AGUA, posicionesMarcaAgua } from '@tumbite/compartido';
import isotipo from '../assets/marca/isotipo-marca-agua.png';

/**
 * C-MARCA-DE-AGUA (17 dic 2026, Richard): el isotipo de Divoox, tenue y repetido, encima de las
 * pantallas que más se capturan y se pasan (viaje en curso, recibo, oferta del conductor). Toda
 * captura lo lleva, también un recorte. Cómo va (tamaño, rejilla, opacidad) lo decide
 * `marcaDeAgua.ts` del paquete compartido.
 *
 * - Va ENCIMA del contenido (al final del contenedor), para que ninguna tarjeta la tape, pero no
 *   recibe toques (pointerEvents none) y los lectores de pantalla no la leen.
 * - NUNCA bloquea la captura: nada de FLAG_SECURE ni nada parecido (candado C-MARCA-DE-AGUA).
 * - El contenedor que la lleva tiene que ser el de la pantalla o la hoja (position relative, que en
 *   React Native es lo normal).
 */
export function MarcaDeAgua({ testID = 'marca-de-agua' }: { testID?: string }) {
  const [tam, setTam] = useState({ ancho: 0, alto: 0 });
  const puntos = posicionesMarcaAgua(tam.ancho, tam.alto);
  return (
    <View
      testID={testID}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (Math.round(width) !== tam.ancho || Math.round(height) !== tam.alto)
          setTam({ ancho: Math.round(width), alto: Math.round(height) });
      }}
      style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
    >
      {puntos.map((p) => (
        <Image
          key={`${p.x}-${p.y}`}
          source={isotipo}
          resizeMode="contain"
          fadeDuration={0}
          style={{
            position: 'absolute',
            left: p.x,
            top: p.y,
            width: LADO_MARCA_AGUA,
            height: LADO_MARCA_AGUA,
            opacity: OPACIDAD_MARCA_AGUA,
          }}
        />
      ))}
    </View>
  );
}
