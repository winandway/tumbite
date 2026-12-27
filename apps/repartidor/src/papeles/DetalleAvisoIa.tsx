import { Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Idioma } from '@tumbite/compartido';
import { Boton, COLOR, FUENTE, Icono, Modal, Text, abrirPagina } from '@tumbite/movil';
import {
  type PlataformaAviso,
  plataformaAviso,
  politicaDePrivacidad,
  textosAvisoIa,
} from './textosAvisoIa';

/**
 * C-AVISO-IA-AMIGABLE (12 dic 2026, orden de Richard por Gerencia). El texto COMPLETO del aviso de IA
 * (el del dictamen, sin cambiar una palabra), a un toque desde «Leer más»: dentro de la app, sin salir
 * del paso. Lo usan la pantalla del aviso y el ajuste del perfil.
 */
type Contenido = {
  idioma: Idioma;
  /** Solo para las pruebas: la plataforma real sale de `Platform.OS`. */
  plataforma?: PlataformaAviso;
  /** Cerrar (deslizar, atrás o «Entendido») nunca marca nada. */
  alCerrar: () => void;
  /**
   * Condición del dictamen del 12 dic 2026: cuando la hoja se abre desde la casilla del paso, al pie
   * van fijos «Acepto» (marca la casilla y cierra) y «Prefiero que lo revise una persona».
   */
  alAceptar?: () => void;
  alPersona?: () => void;
};

/**
 * El contenido, sin ventana propia. La pantalla del aviso lo dibuja EN SU LUGAR (regla de la casa,
 * C-NUNCA-EN-BLANCO: una ventana no se abre encima de otra; los pasos van dentro de la misma).
 */
export function ContenidoDetalleAvisoIa({
  idioma,
  plataforma = plataformaAviso(Platform.OS),
  alCerrar,
  alAceptar,
  alPersona,
}: Contenido) {
  const t = textosAvisoIa(idioma, plataforma);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} testID="aviso-ia-detalle">
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 24, gap: 16 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.volver}
          onPress={alCerrar}
          hitSlop={10}
          testID="aviso-ia-detalle-volver"
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: COLOR.superficie,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icono nombre="arrow-back" tamano={20} color={COLOR.texto} />
        </Pressable>
        <Text
          accessibilityRole="header"
          style={{ fontFamily: FUENTE.titulo, fontSize: 22, lineHeight: 28, marginTop: 0 }}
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
        <Text style={{ fontSize: 16, lineHeight: 24, color: COLOR.texto }} testID="aviso-ia-texto">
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
  );
}

/** La misma información en su propia hoja: para «Leer más» del ajuste del perfil. */
export function DetalleAvisoIa({ visible, ...resto }: Contenido & { visible: boolean }) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={resto.alCerrar}
    >
      <ContenidoDetalleAvisoIa {...resto} />
    </Modal>
  );
}
