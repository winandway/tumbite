import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TEXTOS_DIVULGACION_FONDO } from '@tumbite/compartido';
import { C, FUENTE, Icono, Modal, Text, margenAbajoEnHoja, useSesion } from '@tumbite/movil';
import { montarDivulgacion, type ModoDivulgacion } from '../divulgacionFondo';

/**
 * C-RASTREO-NO-SE-APAGA (15 dic 2026): la divulgación destacada que exige Google Play antes de pedir
 * «Permitir todo el tiempo». Pantalla completa propia, en el idioma de la app, ANTES del cuadro del
 * sistema: qué se recoge, para qué y cuándo, con la frase de la política («incluso cuando la app está
 * cerrada o no se está usando»). El permiso solo se pide si el conductor toca «Continuar».
 */
export function DivulgacionFondo() {
  const { idioma } = useSesion();
  // C-BOTONES-SOBRE-LA-BARRA: en Android la Hoja ya termina encima de la barra del sistema.
  const abajo = margenAbajoEnHoja(useSafeAreaInsets().bottom);
  const [pedido, setPedido] = useState<{
    modo: ModoDivulgacion;
    responder: (acepto: boolean) => void;
  } | null>(null);
  useEffect(() => montarDivulgacion(setPedido), []);
  const t = idioma === 'en' ? TEXTOS_DIVULGACION_FONDO.en : TEXTOS_DIVULGACION_FONDO.es;
  const responder = (acepto: boolean) => {
    pedido?.responder(acepto);
    setPedido(null);
  };
  return (
    <Modal
      visible={pedido !== null}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => responder(false)}
      testID="divulgacion-fondo"
    >
      <View style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 48, gap: 16 }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 32,
              backgroundColor: '#E8EEF2',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icono nombre="location-outline" tamano={32} color="#1F4D69" />
          </View>
          <Text
            testID="divulgacion-fondo-titulo"
            style={{ fontFamily: FUENTE.titulo, fontSize: 24, color: C.secundario }}
          >
            {t.titulo}
          </Text>
          <Text
            testID="divulgacion-fondo-frase"
            style={{ fontSize: 16, lineHeight: 23, color: C.secundario }}
          >
            {t.frase}
          </Text>
          {t.puntos.map((p) => (
            <View
              key={p.titulo}
              style={{
                borderWidth: 1,
                borderColor: '#2a2a2a1f',
                borderRadius: 14,
                padding: 14,
                gap: 4,
              }}
            >
              <Text style={{ fontFamily: FUENTE.titulo, fontSize: 15, color: C.secundario }}>
                {p.titulo}
              </Text>
              <Text style={{ fontSize: 15, lineHeight: 21, color: '#666B73' }}>{p.texto}</Text>
            </View>
          ))}
          <Text style={{ fontSize: 15, lineHeight: 21, color: C.secundario }}>
            {pedido?.modo === 'ajustes' ? t.instruccionAjustes : t.instruccion}
          </Text>
        </ScrollView>
        <View style={{ padding: 20, paddingBottom: 20 + abajo, gap: 8 }}>
          <Pressable
            testID="divulgacion-fondo-seguir"
            accessibilityRole="button"
            onPress={() => responder(true)}
            style={{
              backgroundColor: C.primario,
              borderRadius: 999,
              paddingVertical: 15,
              alignItems: 'center',
            }}
          >
            <Text style={{ fontFamily: FUENTE.titulo, color: '#FFFFFF', fontSize: 16 }}>
              {t.seguir}
            </Text>
          </Pressable>
          <Pressable
            testID="divulgacion-fondo-ahora-no"
            accessibilityRole="button"
            onPress={() => responder(false)}
            style={{ alignItems: 'center', paddingVertical: 10 }}
          >
            <Text style={{ color: '#666B73', fontSize: 15 }}>{t.ahoraNo}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
