/**
 * C-MOTOCARRO (13 dic 2026, orden de Richard por Gerencia) — Venezuela (los países cuyo perfil lo
 * ofrece). Al pedir Moto o Carro, el Motocarro (la moto de tres ruedas cerrada, con techo) es una
 * opción propia del viaje, debajo de la tarjeta del viaje: su dibujo, su nombre y «Viaja bajo techo,
 * caben varios». Si está abierto en la ciudad, tocarla abre el pedido de Motocarro con la misma ruta;
 * si no (todavía ningún conductor con motocarro aprobado, C-SERVICIO-SIN-OFERTA), la hoja «Aún no
 * hay» con «Avísame cuando llegue». Mirar la tarjeta no escribe nada.
 */
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import {
  SERVICIO_MOTOCARRO,
  muestraMotocarro,
  nombreMotocarro,
  paraQueMotocarro,
  serviciosAbiertos,
} from '@tumbite/compartido';
import { C, COLOR, Text, useSesion } from '@tumbite/movil';
import dibujoMotocarro from '../../assets/inicio-nuevo/flota-motocarro.webp';
import { HojaAunNoHay } from '../inicio/PiezasInicio';
import { useServicios } from '../inicio/useServicios';

export { dibujoMotocarro };

export function OpcionMotocarro({
  punto,
  alAbrir,
}: {
  punto: { lat: number; lng: number } | null;
  /** Abre el pedido de Motocarro con lo ya escrito (la ruta). */
  alAbrir: () => void;
}) {
  const { api, idioma, usuario } = useSesion();
  const [hoja, setHoja] = useState(false);
  const catalogo = useServicios(api, punto);
  // Solo en los países que ofrecen Motocarro (el código de la ciudad empieza por el país, «VE-…»).
  if (!catalogo?.zona || !muestraMotocarro(catalogo.zona.id.slice(0, 2))) return null;
  const abierto = serviciosAbiertos(catalogo.servicios).has(SERVICIO_MOTOCARRO);
  const nombre = nombreMotocarro(idioma === 'en' ? 'en' : 'es');
  const detalle = paraQueMotocarro(idioma === 'en' ? 'en' : 'es');
  return (
    <View testID="opcion-motocarro">
      <Pressable
        onPress={() => (abierto ? alAbrir() : setHoja(true))}
        accessibilityRole="button"
        accessibilityLabel={`${nombre}. ${detalle}`}
        testID="tipo-motocarro"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          padding: 12,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: COLOR.borde,
          backgroundColor: '#FFFFFF',
          minHeight: 72,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <Image
          source={dibujoMotocarro}
          style={{ width: 64, height: 48 }}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '700', fontSize: 16, color: C.secundario }}>{nombre}</Text>
          <Text style={{ color: '#666B73', fontSize: 13 }}>{detalle}</Text>
        </View>
      </Pressable>
      <HojaAunNoHay
        key={hoja ? 'motocarro' : 'ninguno'}
        idioma={idioma}
        servicio={hoja ? SERVICIO_MOTOCARRO : null}
        cerrar={() => setHoja(false)}
        avisar={(servicio) =>
          api.pedir('POST', '/datos/servicios/avisame', {
            servicio,
            ...(punto ? { lat: punto.lat, lng: punto.lng } : {}),
          })
        }
        conCuenta={Boolean(usuario)}
        crearCuenta={() => {
          setHoja(false);
          router.push('/account');
        }}
      />
    </View>
  );
}
