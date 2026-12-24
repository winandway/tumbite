import { useColoresViaje } from './coloresViaje';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@tumbite/movil';

// El desplazamiento se suma al zoom automático, incluso en un giro. Cada toque renueva el plazo.
export function useZoomViaje() {
  const [manual, cambiar] = useState<{ ajuste: number } | null>(null);
  useEffect(() => {
    if (!manual) return;
    const reloj = setTimeout(() => cambiar(null), 10000);
    return () => clearTimeout(reloj);
  }, [manual]);
  return {
    ajusteZoom: manual?.ajuste ?? 0,
    ajustar: (paso: number) =>
      cambiar((anterior) => ({
        ajuste: Math.max(-3, Math.min(1.5, (anterior?.ajuste ?? 0) + paso)),
      })),
  };
}

export function ZoomViaje({
  arriba,
  acercar,
  alejar,
  ajustar,
  marca = 'viaje',
}: {
  arriba: number;
  acercar: string;
  alejar: string;
  ajustar: (paso: number) => void;
  /** Dónde va: en el viaje o en el inicio, esperando carreras. */
  marca?: 'viaje' | 'inicio';
}) {
  const colores = useColoresViaje();
  const fondo = colores?.boton ?? '#FFFFFF';
  const tinta = colores ? '#FFFFFF' : '#191919';
  return (
    <View
      style={{
        position: 'absolute',
        top: arriba + 6,
        left: 12,
        width: 100,
        maxWidth: '100%',
        flexDirection: 'row',
        backgroundColor: fondo,
        borderRadius: 24,
        elevation: 5,
        shadowColor: tinta,
        shadowOpacity: 0.25,
        shadowOffset: { width: 0, height: 2 },
        shadowRadius: 4,
      }}
    >
      {[-0.75, 0.75].map((paso) => (
        <Pressable
          key={paso}
          accessibilityRole="button"
          accessibilityLabel={paso > 0 ? acercar : alejar}
          testID={paso > 0 ? `${marca}-acercar` : `${marca}-alejar`}
          onPress={() => ajustar(paso)}
          style={({ pressed }) => ({
            width: 50,
            minWidth: 48,
            flexShrink: 1,
            height: 48,
            borderRadius: 24,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? (colores?.puntero ?? '#E3E6EA') : fondo,
          })}
        >
          <Text
            allowFontScaling={false}
            style={{ fontSize: 30, lineHeight: 36, fontWeight: '600', color: tinta }}
          >
            {paso > 0 ? '+' : '−'}
          </Text>
        </Pressable>
      ))}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: '50%',
          marginLeft: -1,
          top: 12,
          width: 1,
          height: 24,
          backgroundColor: colores?.puntero ?? '#D6D8DC',
        }}
      />
    </View>
  );
}
