import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { type Idioma, rutaDocsSegura, rutaGuiaDocs } from '@tumbite/compartido';
import { Text } from './diseno';
import { URL_SERVIDOR } from './servidor';
import { C } from './ui';

/**
 * C-TUTORIALES-VIDEO (13 dic 2026) — todos los países, cliente y Driver. Un banner que lleva a una
 * guía de Docs la abre DENTRO de la app, en el idioma de la persona, con «Listo» para volver. Solo
 * abre páginas de Docs de nuestro sitio: cualquier otra dirección no se carga.
 */
export function PantallaGuia({
  guia,
  idioma,
  alCerrar,
}: {
  /** «seccion/guia», como la guarda el banner. */
  guia: string | undefined;
  idioma: Idioma;
  alCerrar: () => void;
}) {
  const [cargando, setCargando] = useState(true);
  const [fallo, setFallo] = useState(false);
  const [intento, setIntento] = useState(0);
  const ruta = rutaDocsSegura(guia ? (rutaGuiaDocs(guia, idioma) ?? undefined) : undefined);
  const en = idioma === 'en';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} edges={['top', 'bottom']}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderBottomWidth: 1,
          borderBottomColor: '#E5E7EB',
        }}
      >
        <Text style={{ fontSize: 17, fontWeight: '700', flexShrink: 1 }}>Divoox Docs</Text>
        <Pressable onPress={alCerrar} accessibilityRole="button" hitSlop={8} testID="guia-listo">
          <Text style={{ color: C.primario, fontWeight: '700', fontSize: 16 }}>
            {en ? 'Done' : 'Listo'}
          </Text>
        </Pressable>
      </View>
      {ruta && !fallo ? (
        <WebView
          key={intento}
          testID="guia-pagina"
          source={{ uri: `${URL_SERVIDOR}${ruta}` }}
          // C-CAMILA-IA-SIN-PREGUNTAR: la web y el servidor saben que esta página está dentro de la app.
          applicationNameForUserAgent="DivooxApp"
          style={{ flex: 1 }}
          onLoadEnd={() => setCargando(false)}
          onError={() => setFallo(true)}
          onShouldStartLoadWithRequest={(r) =>
            r.url.startsWith(`${URL_SERVIDOR}/`) || r.url.startsWith('about:')
          }
        />
      ) : (
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }}
        >
          <Text style={{ fontSize: 17, fontWeight: '700', textAlign: 'center' }}>
            {ruta
              ? en
                ? 'We couldn’t open the guide'
                : 'No pudimos abrir la guía'
              : en
                ? 'This guide isn’t available'
                : 'Esta guía no está disponible'}
          </Text>
          {ruta ? (
            <Pressable
              onPress={() => {
                setFallo(false);
                setCargando(true);
                setIntento((n) => n + 1);
              }}
              accessibilityRole="button"
              testID="guia-reintentar"
            >
              <Text style={{ color: C.primario, fontWeight: '700', fontSize: 16 }}>
                {en ? 'Try again' : 'Reintentar'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      )}
      {ruta && !fallo && cargando ? (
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
