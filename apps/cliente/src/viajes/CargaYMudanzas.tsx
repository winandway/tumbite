/**
 * C-CARGA-SE-VE (7 dic 2026, orden de Richard) — todos los países. Fila «Carga y mudanzas» debajo del
 * tipo de viaje: pick-up, van y camiones a la vista. Tocar uno abre la hoja «Muy pronto en tu zona»
 * con «Avísame cuando llegue»; mirar la fila no escribe nada.
 */
import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { C, COLOR, Text, useSesion } from '@tumbite/movil';
import pickup from '../../assets/inicio-nuevo/carga-pickup.png';
import van from '../../assets/inicio-nuevo/carga-van.png';
import c350 from '../../assets/inicio-nuevo/carga-350.png';
import cava from '../../assets/inicio-nuevo/carga-cava.png';
import mudanza from '../../assets/inicio-nuevo/carga-mudanza.png';
import { HojaAunNoHay } from '../inicio/PiezasInicio';
import { VEHICULOS_CARGA, type VehiculoCarga, textosCarga } from './cargaVehiculos';

const DIBUJOS = new Map<VehiculoCarga, number>([
  ['carga_pickup', pickup],
  ['carga_van', van],
  ['carga_350', c350],
  ['carga_cava', cava],
  ['carga_mudanza', mudanza],
]);

export function CargaYMudanzas({ punto }: { punto: { lat: number; lng: number } | null }) {
  const { api, idioma, usuario } = useSesion();
  const t = textosCarga(idioma);
  const textos = new Map(Object.entries(t.vehiculos));
  const [elegido, setElegido] = useState<VehiculoCarga | null>(null);
  return (
    <View style={{ gap: 8, marginTop: 4 }} testID="carga-y-mudanzas">
      <Text
        style={{ fontSize: 18, fontWeight: '700', color: C.secundario }}
        accessibilityRole="header"
      >
        {t.titulo}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
      >
        {VEHICULOS_CARGA.map((id) => {
          const [nombre, detalle] = textos.get(id) ?? [id, ''];
          return (
            <Pressable
              key={id}
              onPress={() => setElegido(id)}
              accessibilityRole="button"
              accessibilityLabel={`${nombre}. ${detalle}`}
              testID={id.replace('_', '-')}
              style={({ pressed }) => ({
                width: 132,
                padding: 10,
                gap: 4,
                alignItems: 'center',
                borderRadius: 16,
                borderWidth: 1,
                borderColor: COLOR.borde,
                backgroundColor: '#FFFFFF',
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Image
                source={DIBUJOS.get(id) ?? 0}
                style={{ width: 64, height: 38 }}
                resizeMode="contain"
                accessibilityIgnoresInvertColors
              />
              <Text
                style={{ fontWeight: '700', fontSize: 14, color: C.secundario }}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {nombre}
              </Text>
              <Text
                style={{ color: '#666B73', fontSize: 12, textAlign: 'center' }}
                numberOfLines={2}
              >
                {detalle}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <HojaAunNoHay
        key={elegido ?? 'ninguno'}
        idioma={idioma}
        servicio={elegido}
        cerrar={() => setElegido(null)}
        avisar={(servicio) =>
          api.pedir('POST', '/datos/servicios/avisame', {
            servicio,
            ...(punto ? { lat: punto.lat, lng: punto.lng } : {}),
          })
        }
        conCuenta={Boolean(usuario)}
        crearCuenta={() => {
          setElegido(null);
          router.push('/account');
        }}
      />
    </View>
  );
}
