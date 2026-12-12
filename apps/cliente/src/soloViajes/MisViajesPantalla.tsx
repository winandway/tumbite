import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { enIdioma } from '@tumbite/compartido';
import { ESPACIO, LETRA, MARGEN, Text, useColores, useSesion } from '@tumbite/movil';
import { ANCHO_MAX } from '../comida/piezas';
import { conCuenta } from '../ConCuenta';
import { MisViajes } from '../viajes/MisViajes';
import { TEXTOS_MIS_VIAJES } from '../viajes/textos';
import { BarraViajes } from './BarraViajes';

/**
 * C-IPHONE-SOLO-VIAJES: «Mis viajes» de la variante «viajes» (C-MISMA-RUTA): los viajes agrupados por
 * mes y «Pedir la misma ruta». Sin las pestañas de Comida y Tiendas, que esta compilación no lleva.
 */
function MisViajesPantalla() {
  const { idioma } = useSesion();
  const t = enIdioma(TEXTOS_MIS_VIAJES, idioma);
  const col = useColores();
  const aViaje = (servicio: string) => router.push({ pathname: '/ride', params: { servicio } });
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: col.fondo }} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: MARGEN.pantalla,
          paddingTop: ESPACIO.xxl,
          paddingBottom: ESPACIO.xxxl,
          gap: ESPACIO.l,
          width: '100%',
          maxWidth: ANCHO_MAX,
          alignSelf: 'center',
        }}
      >
        <Text style={[LETRA.titular, { color: col.texto }]} accessibilityRole="header">
          {t.titulo}
        </Text>
        <MisViajes
          conTitulo={false}
          alPedir={(_id, servicio) => aViaje(servicio)}
          alCambiar={aViaje}
        />
      </ScrollView>
      <BarraViajes idioma={idioma} activa="viajes" />
    </SafeAreaView>
  );
}

export default conCuenta(MisViajesPantalla);
