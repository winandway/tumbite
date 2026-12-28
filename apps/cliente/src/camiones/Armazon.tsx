import type { ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import type { Idioma } from '@tumbite/compartido';
import {
  Boton,
  BotonSobreTeclado,
  COLOR,
  ESPACIO,
  LETRA,
  MARGEN,
  RADIO,
  Text,
} from '@tumbite/movil';
import { ANCHO_MAX, Encabezado } from '../comida/piezas';
import { textosCamiones } from './textos';

/** Volver a donde estaba; si entró por un enlace o un aviso, a la portada de Camiones. */
export const volverDeCamiones = (a: '/' | '/trucks' = '/trucks') =>
  router.canGoBack() ? router.back() : router.replace(a);

/**
 * C-CAMIONES-CLASIFICADOS: el armazón de las pantallas de Camiones del cliente (encabezado, cuerpo que
 * se desplaza y, si lo lleva, un pie fijo con el botón principal).
 */
export function PantallaDeCamiones({
  titulo,
  idioma,
  alVolver,
  testID,
  pie,
  ayuda,
  children,
}: {
  titulo: string;
  idioma: Idioma;
  alVolver?: () => void;
  testID: string;
  pie?: ReactNode;
  /** «Ayuda» a la derecha del título: la ayuda de «Mi cuenta», con sus casos y el chat de Soporte. */
  ayuda?: boolean;
  children: ReactNode;
}) {
  const t = textosCamiones(idioma);
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: COLOR.fondo }}
      edges={['top', 'left', 'right']}
    >
      <Encabezado
        titulo={titulo}
        alVolver={alVolver ?? (() => volverDeCamiones())}
        etiquetaVolver={t.volver}
        derecha={
          ayuda ? (
            <Pressable
              onPress={() => router.push('/account')}
              accessibilityRole="button"
              hitSlop={8}
              testID="camiones-ayuda"
              style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 6 }}
            >
              <Text style={[LETRA.secundario, { fontWeight: '600', color: COLOR.texto }]}>
                {t.ayuda}
              </Text>
            </Pressable>
          ) : undefined
        }
      />
      <BotonSobreTeclado>
        <ScrollView
          keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: MARGEN.pantalla,
            paddingTop: ESPACIO.l,
            paddingBottom: ESPACIO.xxxl,
            width: '100%',
            maxWidth: ANCHO_MAX,
            alignSelf: 'center',
            gap: 14,
          }}
          testID={testID}
        >
          {children}
        </ScrollView>
        {pie ? (
          <SafeAreaView
            edges={['bottom']}
            style={{ borderTopWidth: 1, borderTopColor: COLOR.borde, backgroundColor: COLOR.fondo }}
          >
            <View
              style={{
                paddingHorizontal: MARGEN.pantalla,
                paddingVertical: 12,
                width: '100%',
                maxWidth: ANCHO_MAX,
                alignSelf: 'center',
                gap: 8,
              }}
            >
              {pie}
            </View>
          </SafeAreaView>
        ) : null}
      </BotonSobreTeclado>
    </SafeAreaView>
  );
}

/** Una tarjeta con borde fino (sin franjas de color ni sombras pesadas). */
export function Caja({
  children,
  testID,
  suave,
  verde,
}: {
  children: ReactNode;
  testID?: string;
  suave?: boolean;
  /** Lo que ya quedó acordado: fondo verde suave con su borde. */
  verde?: boolean;
}) {
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: verde ? COLOR.exitoSuave : suave ? COLOR.superficie : COLOR.blanco,
        borderWidth: 1,
        borderColor: verde ? COLOR.exitoBorde : COLOR.borde,
        borderRadius: RADIO.l,
        padding: 14,
        gap: 10,
      }}
    >
      {children}
    </View>
  );
}

/** Mientras carga, o si la red falló: nunca una pantalla en blanco. */
export function EstadoDeCarga({
  idioma,
  fallo,
  reintentar,
}: {
  idioma: Idioma;
  fallo: boolean;
  reintentar: () => void;
}) {
  const t = textosCamiones(idioma);
  if (!fallo) return <Text style={LETRA.secundario}>{t.cargando}</Text>;
  return (
    <View style={{ gap: 10 }} testID="camiones-sin-red">
      <Text style={LETRA.cuerpo}>{t.sinRed}</Text>
      <Boton secundario texto={t.reintentar} alTocar={reintentar} testID="camiones-reintentar" />
    </View>
  );
}
