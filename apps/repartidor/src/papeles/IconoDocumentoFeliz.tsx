import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { COLOR } from '@tumbite/movil';

/**
 * C-AVISO-IA-AMIGABLE (12 dic 2026, pedido de Richard: «la cabecita que aparece dentro de ese
 * documento esté como sonriendo… algo bonito, como un isologotipo»). La tarjeta de documento con una
 * carita que sonríe y el visto verde. En vector, con los colores de la marca; no es un emoji.
 */
export function IconoDocumentoFeliz({ lado = 112 }: { lado?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="aviso-ia-icono"
      style={{ alignSelf: 'center', width: lado, height: lado }}
    >
      <Svg width={lado} height={lado} viewBox="0 0 112 112">
        <Circle cx={56} cy={56} r={56} fill={COLOR.logisticaSuave} />
        {/* La tarjeta del documento */}
        <Rect
          x={31}
          y={24}
          width={50}
          height={64}
          rx={9}
          fill="#FFFFFF"
          stroke={COLOR.logistica}
          strokeWidth={4}
        />
        {/* La carita: cabeza, ojos y sonrisa */}
        <Circle
          cx={56}
          cy={48}
          r={14}
          fill={COLOR.logisticaSuave}
          stroke={COLOR.logistica}
          strokeWidth={3.5}
        />
        <Circle cx={51} cy={45.5} r={2.1} fill={COLOR.logistica} />
        <Circle cx={61} cy={45.5} r={2.1} fill={COLOR.logistica} />
        <Path
          d="M49.5 51.5 Q56 58.5 62.5 51.5"
          stroke={COLOR.logistica}
          strokeWidth={3}
          strokeLinecap="round"
          fill="none"
        />
        {/* Los renglones del documento */}
        <Path d="M42 71 H70" stroke={COLOR.logistica} strokeWidth={3.5} strokeLinecap="round" />
        <Path
          d="M46 79 H66"
          stroke={COLOR.logistica}
          strokeWidth={3.5}
          strokeLinecap="round"
          opacity={0.45}
        />
        {/* El visto verde */}
        <Circle cx={84} cy={84} r={15} fill={COLOR.exito} stroke="#FFFFFF" strokeWidth={4} />
        <Path
          d="M77.5 84.5 L82.3 89 L90.5 79.8"
          stroke="#FFFFFF"
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}
