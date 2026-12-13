import { Image, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { C, Text } from '@tumbite/movil';
import moto from '../../assets/inicio-nuevo/moto.webp';
import carro from '../../assets/inicio-nuevo/carro.webp';

/**
 * C-DIVOOX-ONE-CAMILA: las «postales» que Camila manda en la conversación antes de la tarjeta de
 * «Confirmar viaje» (idea 3 aprobada por Richard el 13 dic 2026): el recorrido dibujado (no es un mapa:
 * no gasta la llave de Google) y el vehículo con el precio del servidor en un sello rojo. Son adorno: el
 * precio que vale es el de la tarjeta, que es el mismo.
 */
function Postal({ children, giro, pie }: { children: React.ReactNode; giro: number; pie: string }) {
  return (
    <View
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E6E7EA',
        padding: 8,
        paddingBottom: 10,
        gap: 8,
        transform: [{ rotate: `${giro}deg` }],
        shadowColor: '#000000',
        shadowOpacity: 0.08,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 3 },
        elevation: 2,
      }}
    >
      <View style={{ height: 96, borderRadius: 6, overflow: 'hidden', backgroundColor: '#F3F4F6' }}>
        {children}
      </View>
      <Text style={{ fontWeight: '700', fontSize: 13, color: C.secundario }} numberOfLines={1}>
        {pie}
      </Text>
    </View>
  );
}

export function PostalesViaje({
  servicio,
  precio,
  textoRuta,
  textoVehiculo,
}: {
  servicio: 'moto' | 'carro';
  precio: string;
  textoRuta: string;
  textoVehiculo: string;
}) {
  return (
    <View
      style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 4, paddingTop: 14 }}
      testID="one-postales"
    >
      <View style={{ flex: 1 }}>
        <Postal giro={-3} pie={textoRuta}>
          <Svg width="100%" height="100%" viewBox="0 0 140 96" preserveAspectRatio="xMidYMid slice">
            {[
              [6, 8, 34, 22],
              [46, 8, 40, 22],
              [98, 8, 36, 22],
              [6, 38, 34, 22],
              [98, 38, 36, 22],
              [6, 68, 54, 22],
              [72, 68, 62, 22],
            ].map(([x, y, w, h]) => (
              <Rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx={3} fill="#E3E5E8" />
            ))}
            <Path
              d="M20 34 H66 V64 H116 V34"
              stroke="#101010"
              strokeWidth={4}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Circle cx={20} cy={34} r={5} fill="#101010" />
            <Circle cx={116} cy={34} r={7} fill="#FFFFFF" stroke="#F20D20" strokeWidth={4} />
          </Svg>
        </Postal>
      </View>
      <View style={{ flex: 1 }}>
        <Postal giro={3} pie={textoVehiculo}>
          <Image
            source={servicio === 'carro' ? carro : moto}
            resizeMode="contain"
            style={{ width: '100%', height: '100%' }}
            accessibilityIgnoresInvertColors
          />
        </Postal>
      </View>
      <View
        style={{
          position: 'absolute',
          right: -4,
          top: 0,
          minWidth: 64,
          height: 64,
          paddingHorizontal: 8,
          borderRadius: 32,
          backgroundColor: C.primario,
          borderWidth: 3,
          borderColor: '#FFFFFF',
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ rotate: '8deg' }],
        }}
        testID="one-sello"
      >
        <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }} numberOfLines={1}>
          {precio}
        </Text>
      </View>
    </View>
  );
}
