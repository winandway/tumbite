import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { appDeRuta, type AppEnlace } from '@tumbite/compartido';
import { Text } from './diseno';
import { URL_SERVIDOR } from './servidor';
import { C } from './ui';

/**
 * C-ENLACES-ABREN-APP (29 nov 2026): el seguimiento compartido (pedido, viaje, viaje del conductor,
 * paquete o entrega de Flex) que llegó por WhatsApp, correo o SMS se abre DENTRO de la app, en esa
 * misma página y en vivo, con «Listo» para volver al inicio. Solo abre rutas de esta app en nuestro
 * propio sitio: cualquier otra dirección se queda en el inicio.
 */
export function rutaSegura(app: AppEnlace, ruta: string | undefined): string | null {
  if (!ruta || !ruta.startsWith('/') || ruta.startsWith('//')) return null;
  return appDeRuta(ruta) === app ? ruta : null;
}

export function PantallaEnlace({
  app,
  ruta,
  idioma,
  alCerrar,
}: {
  app: AppEnlace;
  ruta: string | undefined;
  idioma: 'es' | 'en';
  alCerrar: () => void;
}) {
  const [cargando, setCargando] = useState(true);
  const segura = rutaSegura(app, ruta);
  const listo = idioma === 'en' ? 'Done' : 'Listo';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} edges={['top', 'bottom']}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 16,
          paddingVertical: 10,
          borderBottomWidth: 1,
          borderBottomColor: '#E5E7EB',
          gap: 8,
        }}
      >
        <Text style={{ fontSize: 17, fontWeight: '700', color: '#101010', flexShrink: 1 }}>
          Divoox
        </Text>
        <Pressable onPress={alCerrar} accessibilityRole="button" hitSlop={8} testID="enlace-listo">
          <Text style={{ color: C.primario, fontWeight: '700', fontSize: 16 }}>{listo}</Text>
        </Pressable>
      </View>
      {segura ? (
        <WebView
          testID="enlace-pagina"
          source={{ uri: `${URL_SERVIDOR}${segura}` }}
          // C-CAMILA-IA-SIN-PREGUNTAR: la web y el servidor saben que esta página está dentro de la app.
          applicationNameForUserAgent="DivooxApp"
          style={{ flex: 1 }}
          onLoadEnd={() => setCargando(false)}
        />
      ) : null}
      {segura && cargando ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 120, left: 0, right: 0, alignItems: 'center' }}
        >
          <ActivityIndicator color={C.primario} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}
