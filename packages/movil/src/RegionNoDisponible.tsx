import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  textosRegionNoDisponible,
  escucharRegionNoDisponible,
  regionNoDisponible,
} from '@tumbite/compartido';
import { Icono, Text } from './diseno';
import { Modal } from './Hoja';
import { useSesion } from './sesion';
import { COLOR } from './tokens';
import { C } from './ui';

/**
 * C-GEOBLOQUEO-SANCIONES (16 dic 2026, Stripe) — todos los países. Si el servidor responde que Divoox no
 * está disponible en la región de la conexión (451: Cuba, Irán, Corea del Norte, Siria, Crimea, Donetsk
 * o Luhansk), la app entera queda tapada con esta pantalla, que no se cierra. Va en las tres apps (y en
 * su versión web). El bloqueo de verdad lo hace el servidor; esto solo lo explica.
 */
export function RegionNoDisponible() {
  const { idioma } = useSesion();
  const [bloqueada, setBloqueada] = useState(regionNoDisponible());
  useEffect(() => escucharRegionNoDisponible(() => setBloqueada(regionNoDisponible())), []);
  if (!bloqueada) return null;
  const t = textosRegionNoDisponible(idioma);
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={() => undefined}
      testID="region-no-disponible"
    >
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: '#FFFFFF',
          justifyContent: 'center',
          padding: 24,
          gap: 16,
        }}
      >
        <View
          style={{
            alignSelf: 'center',
            width: 72,
            height: 72,
            borderRadius: 36,
            backgroundColor: COLOR.superficie,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icono nombre="globe-outline" tamano={34} color={C.secundario} />
        </View>
        <Text
          accessibilityRole="header"
          style={{ fontSize: 24, fontWeight: '700', textAlign: 'center' }}
        >
          {t.titulo}
        </Text>
        <Text style={{ fontSize: 16, color: COLOR.textoSuave, textAlign: 'center' }}>
          {t.cuerpo}
        </Text>
        <Text style={{ fontSize: 14, color: COLOR.textoSuave, textAlign: 'center' }}>
          {t.ayuda}
        </Text>
      </SafeAreaView>
    </Modal>
  );
}
