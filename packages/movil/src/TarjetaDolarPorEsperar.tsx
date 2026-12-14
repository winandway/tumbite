import { Image, Platform, View, type ViewStyle } from 'react-native';
import { Modal } from './Hoja';
import { type Idioma, textosDolarPorEsperar } from '@tumbite/compartido';
import { Icono, Text } from './diseno';
import { Boton } from './ui';
import logoOscuro from '../assets/marca/logo-oscuro.png';

/**
 * C-COBRA-DOLAR (14 dic 2026): la tarjeta «¡Ganaste 1 dólar por esperar!», del mismo estilo de la
 * tarjeta regalo (C-TARJETA-VIRTUAL): proporción de tarjeta de crédito, degradado de la marca, el
 * logo, «Cobra por esperar» y el valor grande; debajo, el saldo y para qué sirve. Se cierra con
 * «Listo». Quién la muestra y cuándo lo decide la app (una vez por cada dólar entero ganado).
 */
const DEGRADADO = 'linear-gradient(135deg, #101010 0%, #3A0A0E 38%, #C20A1A 78%, #F20D20 100%)';
const fondo: ViewStyle = (
  Platform.OS === 'web'
    ? { backgroundImage: DEGRADADO }
    : { experimental_backgroundImage: DEGRADADO }
) as ViewStyle;

export function TarjetaDolarPorEsperar({
  dolares,
  saldo,
  saldoCentavos,
  idioma,
  alCerrar,
}: {
  dolares: number;
  saldo: number;
  saldoCentavos: number;
  idioma: Idioma;
  alCerrar: () => void;
}) {
  const t = textosDolarPorEsperar(dolares, saldo, saldoCentavos, idioma === 'en' ? 'en' : 'es');
  return (
    <Modal visible transparent animationType="fade" onRequestClose={alCerrar}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(16,16,16,0.6)',
          justifyContent: 'center',
          padding: 20,
        }}
      >
        <View
          testID="cobra-dolar"
          accessibilityViewIsModal
          accessibilityLabel={`${t.titulo} ${t.saldo} ${t.uso}`}
          style={{
            backgroundColor: '#fff',
            borderRadius: 24,
            padding: 20,
            gap: 14,
            width: '100%',
            maxWidth: 420,
            alignSelf: 'center',
          }}
        >
          <View
            style={[
              {
                width: '100%',
                aspectRatio: 1.586,
                borderRadius: 20,
                overflow: 'hidden',
                backgroundColor: '#3A0A0E',
                padding: 20,
                justifyContent: 'space-between',
              },
              fondo,
            ]}
          >
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                width: 220,
                height: 220,
                borderRadius: 110,
                right: -70,
                top: -90,
                backgroundColor: 'rgba(255,255,255,0.10)',
              }}
            />
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Image
                source={logoOscuro}
                accessibilityIgnoresInvertColors
                style={{ width: 98, height: 24 }}
                resizeMode="contain"
              />
            </View>
            <Text
              testID="cobra-dolar-valor"
              style={{ color: '#fff', fontSize: 46, fontWeight: '700', lineHeight: 52 }}
            >
              {t.valor}
            </Text>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <View
                style={{
                  borderWidth: 1,
                  borderColor: 'rgba(255,255,255,0.55)',
                  borderRadius: 999,
                  paddingHorizontal: 10,
                  paddingVertical: 3,
                  flexShrink: 1,
                }}
              >
                <Text
                  numberOfLines={1}
                  style={{ color: '#fff', fontSize: 11, fontWeight: '700', letterSpacing: 1 }}
                >
                  {t.etiqueta.toUpperCase()}
                </Text>
              </View>
              <Icono nombre="hourglass-outline" tamano={30} color="#fff" />
            </View>
          </View>
          <Text
            accessibilityRole="header"
            testID="cobra-dolar-titulo"
            style={{ color: '#101010', fontSize: 22, fontWeight: '700', lineHeight: 28 }}
          >
            {t.titulo}
          </Text>
          <Text testID="cobra-dolar-saldo" style={{ color: '#101010', fontSize: 16 }}>
            {t.saldo}
          </Text>
          <Text style={{ color: '#666B73', fontSize: 15, lineHeight: 21 }}>{t.uso}</Text>
          <Boton testID="cobra-dolar-cerrar" texto={t.cerrar} alTocar={alCerrar} />
        </View>
      </View>
    </Modal>
  );
}
