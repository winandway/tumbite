import { useState, type ReactNode } from 'react';
import { Image, Pressable, View, type ImageSourcePropType } from 'react-native';
import Svg, { Circle, G, Path, Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import { Icono, Text } from '@tumbite/movil';

export const verde = '#087442',
  rojo = '#EB1700',
  tinta = '#191919';
export function CabeceraBilletera({
  en,
  oculto,
  alternar,
  ve,
  us,
  informe,
  volver,
}: {
  en: boolean;
  oculto: boolean;
  alternar: () => void;
  ve: boolean;
  us: boolean;
  informe: boolean;
  volver: () => void;
}) {
  const [ayuda, mostrar] = useState(false);
  const ojo = oculto
    ? en
      ? 'Show amounts'
      : 'Mostrar importes'
    : en
      ? 'Hide amounts'
      : 'Ocultar importes';
  const circulo = { backgroundColor: '#F5F5F5', borderRadius: 22, padding: 11 };
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Pressable
          testID="segmento-billetera"
          accessibilityRole="button"
          onPress={volver}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
        >
          {informe ? <Icono nombre="chevron-back" tamano={22} color={tinta} /> : null}
          <Text
            testID="cabecera-titulo"
            style={{ flexShrink: 1, fontSize: 25, fontWeight: '800', color: tinta }}
          >
            {en ? 'Wallet' : 'Billetera'}
          </Text>
        </Pressable>
        {!informe ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ojo}
            onPress={alternar}
            style={circulo}
          >
            <Icono nombre={oculto ? 'eye-off-outline' : 'eye-outline'} tamano={21} color={tinta} />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={en ? 'Help' : 'Ayuda'}
          accessibilityState={{ expanded: ayuda }}
          onPress={() => mostrar(!ayuda)}
          style={circulo}
        >
          <Icono nombre="help-circle-outline" tamano={21} color={tinta} />
        </Pressable>
      </View>
      {ayuda ? (
        <Text style={{ lineHeight: 21, color: tinta }}>
          {ve
            ? en
              ? 'Withdraw eligible earnings by mobile payment or move them to trip balance. To buy balance, select Trip balance, then Buy balance. Wait for your manager to verify your receipt.'
              : 'Retira tus ganancias por pago móvil o pásalas a tu saldo. Para recargar, entra en Saldo para viajes y toca Comprar saldo. Tu gerente debe verificar el comprobante antes de acreditar el pago.'
            : us
              ? en
                ? 'Link your U.S. bank account with Stripe Connect. After verification, you can withdraw available earnings to your bank.'
                : 'Conecta tu cuenta bancaria de Estados Unidos con Stripe Connect. Una vez verificada, podrás retirar tus ganancias disponibles a tu banco.'
              : en
                ? 'Payment methods depend on your work area.'
                : 'Los métodos de pago dependen de tu zona de trabajo.'}
        </Text>
      ) : null}
    </View>
  );
}
export function TarjetaFondos({
  titulo,
  importe,
  moneda,
  pie,
  carro,
  oscura = false,
  oculto,
  id,
}: {
  titulo: string;
  importe: string;
  moneda: string;
  pie: string;
  carro?: ImageSourcePropType;
  oscura?: boolean;
  oculto: boolean;
  id?: string;
}) {
  const tono = carro ? '#FF3008' : 'white';
  return (
    <View
      accessibilityRole="summary"
      style={{
        borderRadius: 22,
        backgroundColor: oscura ? tinta : verde,
        overflow: 'hidden',
        padding: 19,
        minHeight: 172,
        justifyContent: 'space-between',
        gap: 28,
      }}
    >
      <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="fondo" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0" stopColor={oscura ? '#191919' : '#055832'} />
              <Stop offset="1" stopColor={oscura ? '#303030' : '#08834A'} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#fondo)" />
        </Svg>
      </View>
      <View
        pointerEvents="none"
        style={{ position: 'absolute', right: 0, top: 0, width: '52%', height: '100%' }}
      >
        <Svg width="100%" height="100%" viewBox="0 0 190 190" preserveAspectRatio="xMaxYMid slice">
          <G fill="none" stroke="white" opacity={0.09} transform="rotate(-26 100 100)">
            <Path
              strokeWidth={4}
              d="M-20 15H220M-10 80H225M10 140H225M62 -30V224M122 -30V224M185 -30V224"
            />
            <Path
              strokeWidth={2}
              d="M32 -30V80M92 15V140M152 -30V80M153 140V220M0 48H122M122 55H240M30 112H240M30 168H216"
            />
            <Path strokeWidth={8} d="M-10 200Q40 130 115 120T230 20" />
          </G>
          <Path
            d="M64 112Q76 110 88 117T134 100Q145 83 118 78T135 47"
            fill="none"
            stroke={tono}
            strokeWidth={2.5}
            strokeDasharray="5 6"
            strokeLinecap="round"
          />
          <Circle
            cx={64}
            cy={112}
            r={6}
            stroke="white"
            strokeWidth={3}
            fill={carro ? tono : verde}
          />
          <G transform="translate(135 44)">
            <Path fill={tono} d="M0 4C-42-34 42-34 0 4" />
            <Circle cy={-13} r={6} fill={carro ? 'white' : verde} />
          </G>
        </Svg>
      </View>
      {carro ? (
        <Image
          source={carro}
          resizeMode="contain"
          style={{ position: 'absolute', right: 10, bottom: 40, width: '40%', height: 46 }}
        />
      ) : null}
      <View>
        <Text style={{ color: 'white', fontWeight: '600', fontSize: 13 }}>{titulo}</Text>
        <Text
          testID={id}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{
            color: 'white',
            fontSize: importe.length > 9 ? 28 : 38,
            fontWeight: '800',
            maxWidth: carro ? '72%' : '95%',
          }}
        >
          {oculto ? '••••' : importe}{' '}
          <Text style={{ fontSize: 12, fontWeight: '700', color: 'white' }}>{moneda}</Text>
        </Text>
      </View>
      <Text
        testID={carro ? 'carreras-estimadas' : undefined}
        style={{ fontWeight: '600', fontSize: 12, color: 'white' }}
      >
        {pie}
      </Text>
    </View>
  );
}
export function Accion({
  id,
  texto,
  accion,
  tono,
  icono,
}: {
  id: string;
  texto: string;
  accion: () => void;
  tono: 'verde' | 'gris' | 'rojo';
  icono: 'add' | 'close' | 'push-outline' | 'swap-horizontal-outline' | 'business-outline';
}) {
  const color = tono === 'gris' ? tinta : 'white';
  return (
    <Pressable
      accessibilityRole="button"
      testID={id}
      onPress={accion}
      style={({ pressed }) => ({
        opacity: pressed ? 0.7 : 1,
        backgroundColor: tono === 'gris' ? '#F2F2F2' : tono === 'verde' ? verde : '#FF3008',
        borderRadius: 16,
        minHeight: 52,
        padding: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
      })}
    >
      <Icono nombre={icono} color={color} tamano={20} />
      <Text style={{ color, fontSize: 13, fontWeight: '700', flexShrink: 1, textAlign: 'center' }}>
        {texto}
      </Text>
    </Pressable>
  );
}
export function Nota({ viajes, children }: { viajes?: boolean; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginVertical: 6 }}>
      <Icono nombre={viajes ? 'lock-closed-outline' : 'gift-outline'} tamano={17} color="#555" />
      <Text style={{ color: '#555', fontSize: 13, lineHeight: 19, flex: 1 }}>{children}</Text>
    </View>
  );
}
