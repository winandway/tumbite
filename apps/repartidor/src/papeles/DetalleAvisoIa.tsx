import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Idioma } from '@tumbite/compartido';
import { Boton, COLOR, FUENTE, Text, abrirPagina } from '@tumbite/movil';
import { politicaDePrivacidad, textosAvisoIa } from './textosAvisoIa';

/**
 * C-AVISO-IA-AMIGABLE (12 dic 2026, orden de Richard por Gerencia). El texto COMPLETO del aviso de IA
 * (el del dictamen, sin cambiar una palabra), a un toque desde «Leer más»: dentro de la app, sin salir
 * del paso. Lo usan la pantalla del aviso y el ajuste del perfil.
 */
export function DetalleAvisoIa({
  idioma,
  visible,
  alCerrar,
  alAceptar,
  alPersona,
}: {
  idioma: Idioma;
  visible: boolean;
  /** Cerrar (deslizar, atrás o «Entendido») nunca marca nada. */
  alCerrar: () => void;
  /**
   * Condición del dictamen del 12 dic 2026: cuando la hoja se abre desde la casilla del paso, al pie
   * van fijos «Acepto» (marca la casilla y cierra) y «Prefiero que lo revise una persona».
   */
  alAceptar?: () => void;
  alPersona?: () => void;
}) {
  const t = textosAvisoIa(idioma);
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={alCerrar}
      transparent={false}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} testID="aviso-ia-detalle">
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 24, gap: 16 }}>
          <Text
            accessibilityRole="header"
            style={{ fontFamily: FUENTE.titulo, fontSize: 22, lineHeight: 28, marginTop: 8 }}
          >
            {t.tituloDetalle}
          </Text>
          {/* Primero, la frase completa de la casilla (la que se ve cortada en el paso). */}
          <Text
            style={{ fontSize: 16, lineHeight: 24, fontWeight: '700', color: COLOR.texto }}
            testID="aviso-ia-casilla-completa"
          >
            {t.casillaCorta}
          </Text>
          <Text
            style={{ fontSize: 16, lineHeight: 24, color: COLOR.texto }}
            testID="aviso-ia-texto"
          >
            {t.texto}
          </Text>
          <Pressable
            accessibilityRole="link"
            // C-PAGINA-EN-APP: la política se abre dentro de la app, no en el navegador.
            onPress={() => abrirPagina(politicaDePrivacidad(idioma))}
            testID="aviso-ia-politica"
          >
            <Text style={{ fontSize: 15, fontWeight: '700', textDecorationLine: 'underline' }}>
              {t.politica}
            </Text>
          </Pressable>
        </ScrollView>
        {/* Al pie, fijo y siempre a la vista. */}
        <View style={{ paddingHorizontal: 24, paddingTop: 10, paddingBottom: 12, gap: 4 }}>
          {alAceptar ? (
            <Boton texto={t.acepto} alTocar={alAceptar} testID="aviso-ia-detalle-acepto" />
          ) : (
            <Boton texto={t.entendido} alTocar={alCerrar} testID="aviso-ia-detalle-cerrar" />
          )}
          {alPersona ? (
            <Pressable
              accessibilityRole="button"
              onPress={alPersona}
              testID="aviso-ia-detalle-persona"
              style={{ paddingVertical: 12, alignItems: 'center' }}
            >
              <Text style={{ fontSize: 15, fontWeight: '600', color: COLOR.textoSuave }}>
                {t.personaCorta}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </SafeAreaView>
    </Modal>
  );
}
