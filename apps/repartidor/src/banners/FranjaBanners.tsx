import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import {
  type BannerInicio,
  type Idioma,
  destinoDeBanner,
  leerBanner,
  rutaBanners,
} from '@tumbite/compartido';
import { Text } from '@tumbite/movil';

type Api = { pedir: <T>(metodo: 'GET', ruta: string) => Promise<T> };

/**
 * C-TUTORIALES-VIDEO (13 dic 2026, Richard por Gerencia) — todos los países. La franja de banners del
 * inicio de Divoox Driver: lleva a un video tutorial («Cómo recibir tu primer viaje»), a una pantalla
 * (Ganancias, Billetera) o a una guía de Docs. Sin banners publicados para el conductor no dibuja nada.
 * Mirar no escribe: una lectura al abrir el inicio (el servidor la guarda un minuto).
 */
export function FranjaBanners({
  api,
  idioma,
  ciudad,
  alPantalla,
}: {
  api: Api;
  idioma: Idioma;
  ciudad: string | null;
  /** Abre una pantalla de Driver (ganancias o billetera) sin salir del inicio. */
  alPantalla: (pantalla: string) => void;
}) {
  const [banners, setBanners] = useState<BannerInicio[]>([]);
  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ banners: unknown[] }>(
        'GET',
        rutaBanners('promociones', { ciudad, idioma, app: 'conductor' }),
      )
      .then((r) => {
        if (vivo)
          setBanners((r.banners ?? []).map(leerBanner).filter((b): b is BannerInicio => !!b));
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api, ciudad, idioma]);

  if (!banners.length) return null;
  const tocar = (b: BannerInicio) => {
    if (b.destino?.tipo === 'pantalla') return alPantalla(b.destino.valor);
    const ruta = destinoDeBanner(b);
    if (ruta) router.push(ruta as never);
  };
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 10, paddingVertical: 2 }}
      testID="franja-banners-driver"
    >
      {banners.map((b) => (
        <Pressable
          key={b.id}
          onPress={() => tocar(b)}
          accessibilityRole="button"
          accessibilityLabel={b.titulo}
          testID={`banner-driver-${b.id}`}
          style={{
            width: 260,
            minHeight: 96,
            borderRadius: 14,
            backgroundColor: '#101010',
            flexDirection: 'row',
            overflow: 'hidden',
          }}
        >
          <View style={{ flex: 1, padding: 12, gap: 4, justifyContent: 'center' }}>
            <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700', flexShrink: 1 }}>
              {b.titulo}
            </Text>
            {b.texto ? (
              <Text style={{ color: '#C9CCD1', fontSize: 13, flexShrink: 1 }}>{b.texto}</Text>
            ) : null}
          </View>
          {b.imagen ? (
            <Image source={{ uri: b.imagen }} style={{ width: 96 }} resizeMode="cover" />
          ) : null}
        </Pressable>
      ))}
    </ScrollView>
  );
}
