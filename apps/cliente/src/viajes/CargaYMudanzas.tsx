/**
 * C-CARGA-SE-VE (7 dic 2026, orden de Richard) — todos los países. Fila «Carga y mudanzas» debajo del
 * tipo de viaje: pick-up, van y camiones a la vista. Mirar la fila no escribe nada.
 * C-CARGA (8 dic 2026): si Carga está abierta en la ciudad, tocar un vehículo abre el pedido real con
 * ese vehículo elegido; si no, la hoja «Muy pronto en tu zona» con «Avísame cuando llegue».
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
import motocarga from '../../assets/inicio-nuevo/carga-motocarga.png';
import refrigerado from '../../assets/inicio-nuevo/carga-refrigerado.png';
import { SERVICIO_MOTOCARGA, muestraMotocarga, serviciosAbiertos } from '@tumbite/compartido';
import { HojaAunNoHay } from '../inicio/PiezasInicio';
import { useServicios } from '../inicio/useServicios';
import {
  FILA_CARGA,
  VEHICULO_DEL_SERVIDOR,
  type TarjetaFilaCarga,
  textosCarga,
} from './cargaVehiculos';

const DIBUJOS = new Map<TarjetaFilaCarga, number>([
  ['carga_pickup', pickup],
  ['carga_van', van],
  ['carga_350', c350],
  ['carga_cava', cava],
  ['carga_refrigerado', refrigerado],
  ['carga_mudanza', mudanza],
  ['carga_motocarga', motocarga],
]);

export function CargaYMudanzas({ punto }: { punto: { lat: number; lng: number } | null }) {
  const { api, idioma, usuario } = useSesion();
  const t = textosCarga(idioma);
  const textos = new Map(Object.entries(t.vehiculos));
  const [elegido, setElegido] = useState<string | null>(null);
  // C-CARGA: ¿Carga está abierta donde está la persona? (el catálogo de la ciudad, solo lectura).
  const catalogo = useServicios(api, punto);
  const abiertos = serviciosAbiertos(catalogo?.servicios ?? null);
  // C-MOTOCARGA: la tarjeta solo existe en los países que ofrecen Motocarga (el código de la ciudad
  // empieza por el país, «VE-…»); fuera de ellos la fila sigue como siempre.
  const conMotocarga = muestraMotocarga(catalogo?.zona?.id.slice(0, 2));
  const fila = FILA_CARGA.filter((id) => id !== 'carga_motocarga' || conMotocarga);
  const tocar = (id: TarjetaFilaCarga) => {
    // C-MOTOCARGA (13 dic 2026): la motocarga es su propio servicio, con su propio precio.
    if (id === 'carga_motocarga') {
      if (!abiertos.has(SERVICIO_MOTOCARGA)) return setElegido(SERVICIO_MOTOCARGA);
      return router.push({ pathname: '/ride', params: { servicio: SERVICIO_MOTOCARGA } });
    }
    if (!abiertos.has('carga')) return setElegido(id);
    router.push({
      pathname: '/ride',
      params: { servicio: 'carga', vehiculo: VEHICULO_DEL_SERVIDOR.get(id) ?? 'pickup' },
    });
  };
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
        {fila.map((id) => {
          const [nombre, detalle] = textos.get(id) ?? [id, ''];
          return (
            <Pressable
              key={id}
              onPress={() => tocar(id)}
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
