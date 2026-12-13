import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, COLOR, Icono, type NombreIcono, Text } from '@tumbite/movil';
import { ANCHO_MAX } from '../comida/piezas';
import { CamilaCara } from './CamilaCara';
import type { EstadoCamila } from './camila';

/**
 * C-DIVOOX-ONE-CAMILA (13 dic 2026, idea 3 aprobada por Richard): el inicio de Divoox One a pantalla
 * completa. Bloque rojo arriba con el saludo de Camila, su cara grande y viva, y sugerencias en filas
 * grandes con ícono. Al tocar una sugerencia (o hablar, o escribir) pasa a la conversación; la tarjeta
 * de «Confirmar viaje» es la misma de siempre.
 */
export type Sugerencia = { id: string; icono: NombreIcono; titulo: string; detalle: string };

export function InicioCamila({
  hola,
  presentacion,
  dimeADonde,
  titulo,
  volver,
  pedirAMano,
  estado,
  sugerencias,
  alVolver,
  alPedirAMano,
  alElegir,
  derecha,
}: {
  hola: string;
  presentacion: string;
  dimeADonde: string;
  titulo: string;
  volver: string;
  pedirAMano: string;
  estado: EstadoCamila;
  sugerencias: Sugerencia[];
  alVolver: () => void;
  alPedirAMano: () => void;
  alElegir: (s: Sugerencia) => void;
  derecha?: React.ReactNode;
}) {
  const arriba = useSafeAreaInsets().top;
  return (
    <View style={{ flex: 1 }} testID="one-inicio">
      <View
        style={{
          backgroundColor: C.primario,
          paddingTop: arriba + 6,
          paddingBottom: 84,
          borderBottomLeftRadius: 28,
          borderBottomRightRadius: 28,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 8,
            minHeight: 48,
            width: '100%',
            maxWidth: ANCHO_MAX,
            alignSelf: 'center',
          }}
        >
          <Pressable
            onPress={alVolver}
            accessibilityRole="button"
            accessibilityLabel={volver}
            hitSlop={8}
            style={{ padding: 8 }}
            testID="one-inicio-volver"
          >
            <Icono nombre="chevron-back" tamano={24} color="#FFFFFF" />
          </Pressable>
          <Text
            style={{
              flex: 1,
              textAlign: 'center',
              color: '#FFFFFF',
              fontWeight: '800',
              fontSize: 18,
            }}
            accessibilityRole="header"
          >
            {titulo}
          </Text>
          {derecha}
          <Pressable
            onPress={alPedirAMano}
            accessibilityRole="button"
            testID="one-inicio-a-mano"
            style={{
              borderWidth: 1.5,
              borderColor: '#FFFFFF',
              borderRadius: 999,
              paddingHorizontal: 10,
              paddingVertical: 4,
              marginRight: 4,
            }}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>{pedirAMano}</Text>
          </Pressable>
        </View>
        <View style={{ alignItems: 'center', paddingHorizontal: 24, paddingTop: 18, gap: 6 }}>
          <Text
            style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 30, textAlign: 'center' }}
            testID="one-hola"
          >
            {hola}
          </Text>
          <Text style={{ color: '#FFFFFF', fontSize: 17, textAlign: 'center', fontWeight: '700' }}>
            {presentacion}
          </Text>
          <Text style={{ color: '#FFFFFF', fontSize: 15, textAlign: 'center', opacity: 0.9 }}>
            {dimeADonde}
          </Text>
        </View>
      </View>
      <View style={{ alignItems: 'center', marginTop: -78 }}>
        <CamilaCara estado={estado} tamano={150} testID="one-camila" />
      </View>
      <View
        style={{
          paddingHorizontal: 16,
          paddingTop: 8,
          gap: 10,
          width: '100%',
          maxWidth: ANCHO_MAX,
          alignSelf: 'center',
        }}
      >
        {sugerencias.map((s) => (
          <Pressable
            key={s.id}
            onPress={() => alElegir(s)}
            accessibilityRole="button"
            testID={`one-sugerencia-${s.id}`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              borderWidth: 1,
              borderColor: '#E1E3E6',
              borderRadius: 16,
              paddingVertical: 12,
              paddingHorizontal: 12,
              backgroundColor: pressed ? '#F6F6F6' : '#FFFFFF',
            })}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                backgroundColor: '#FDECEE',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icono nombre={s.icono} tamano={20} color={C.primario} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800', fontSize: 16, color: C.secundario }}>
                {s.titulo}
              </Text>
              <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>{s.detalle}</Text>
            </View>
            <Icono nombre="chevron-forward" tamano={18} color={COLOR.textoSuave} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}
