import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { marcarCampanaVista } from '@tumbite/compartido';
import { C, Text, useSesion } from '@tumbite/movil';
import { ANCHO_MAX, Encabezado, Tarjeta } from '../comida/piezas';
import { conCuenta } from '../ConCuenta';
import { type AvisoGuardado, esAvisoGuardado, horaAviso, useAvisos } from '../inicio/useAvisos';
import { rutaDelViaje } from '../viajes/rutaDelViaje';
import { textosViajes } from './textos';

/**
 * C-IPHONE-SOLO-VIAJES: la campana de la variante «viajes». Solo lo que le llegó al teléfono sobre
 * sus viajes (su conductor llegó, un mensaje, viaje cancelado…); tocar uno abre ESE viaje. El
 * servidor ya responde sin pedidos de comida, regalos de restaurantes ni «próximas aperturas» a quien
 * declara que solo pinta viajes (C-APP-DECLARA-LO-QUE-PINTA); aquí además no se pinta nada de eso.
 * C-CAMPANA-SE-VACIA: abrir esta lista deja la campana en cero.
 */
function AvisosViajes() {
  const { api, idioma, usuario } = useSesion();
  const t = textosViajes(idioma);
  const { datos } = useAvisos(api, null, Boolean(usuario));
  const lista: AvisoGuardado[] = [];
  for (const a of datos?.avisos ?? []) if (esAvisoGuardado(a)) lista.push(a);
  const marcada = useRef(false);
  useEffect(() => {
    if (!datos || marcada.current) return;
    marcada.current = true;
    void marcarCampanaVista(api, 'cliente', datos.avisos);
  }, [api, datos]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#F6F6F6' }} edges={['top', 'left', 'right']}>
      <Encabezado
        titulo={t.avisosTitulo}
        alVolver={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        etiquetaVolver={t.volver}
      />
      <ScrollView
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 32,
          width: '100%',
          maxWidth: ANCHO_MAX,
          alignSelf: 'center',
        }}
      >
        {datos && !lista.length ? (
          <Text style={{ color: '#666B73', fontSize: 15 }} testID="avisos-vacio">
            {t.sinAvisos}
          </Text>
        ) : null}
        {lista.map((a, i) => {
          const tarjeta = (
            <Tarjeta>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {a.leido === false ? (
                  <View
                    style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.primario }}
                  />
                ) : null}
                <Text style={{ fontWeight: '700', fontSize: 16, color: C.secundario, flex: 1 }}>
                  {a.titulo}
                </Text>
              </View>
              <Text style={{ color: '#3A3A3A', fontSize: 14, marginTop: 6 }}>{a.cuerpo}</Text>
              <Text style={{ color: '#6B7078', fontSize: 12, marginTop: 6 }}>
                {horaAviso(a.en, idioma)}
              </Text>
            </Tarjeta>
          );
          const viaje = rutaDelViaje(a.datos);
          return viaje ? (
            <Pressable
              key={`g-${a.en}-${i}`}
              testID="aviso-guardado"
              onPress={() => router.push(viaje)}
              accessibilityRole="button"
              accessibilityLabel={a.titulo}
            >
              {tarjeta}
            </Pressable>
          ) : (
            <View key={`g-${a.en}-${i}`} testID="aviso-guardado">
              {tarjeta}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

export default conCuenta(AvisosViajes);
