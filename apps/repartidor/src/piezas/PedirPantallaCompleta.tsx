import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Idioma } from '@tumbite/compartido';
import { C, FUENTE, Modal, Text, margenAbajoEnHoja } from '@tumbite/movil';
import {
  abrirAjustePantallaCompleta,
  hayModuloOfertaBloqueo,
  puedeOfertaSobreBloqueo,
} from '../ofertaBloqueo';
import {
  LLAVE_PEDIDO_PANTALLA,
  TEXTOS_PANTALLA_COMPLETA,
  debePedirPantallaCompleta,
} from '../ofertaBloqueoLogica';

/**
 * C-OFERTA-SOBRE-BLOQUEO: en Android 14 o más, abrir la oferta encima del bloqueo lo activa el
 * conductor en los ajustes. Al conectarse, si falta, sale esta hoja una vez (con «Ahora no», vuelve
 * a los siete días). Sin el permiso la oferta igual llega como aviso: nunca se pierde.
 */
export function usePedirPantallaCompleta(conectado: boolean) {
  const [ver, setVer] = useState(false);
  const fue = useRef(false);
  useEffect(() => {
    if (!conectado || !hayModuloOfertaBloqueo) return;
    let vivo = true;
    void AsyncStorage.getItem(LLAVE_PEDIDO_PANTALLA)
      .catch(() => null)
      .then((ahoraNoEn) => {
        if (
          vivo &&
          debePedirPantallaCompleta({
            plataforma: Platform.OS,
            conModulo: hayModuloOfertaBloqueo,
            puede: puedeOfertaSobreBloqueo(),
            conectado,
            ahoraNoEn,
            ahora: Date.now(),
          })
        )
          setVer(true);
      });
    return () => {
      vivo = false;
    };
  }, [conectado]);
  // Al volver de los ajustes: si ya lo activó, la hoja no vuelve.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => {
      if (e !== 'active' || !fue.current) return;
      fue.current = false;
      if (puedeOfertaSobreBloqueo()) setVer(false);
    });
    return () => sub.remove();
  }, []);
  const activar = useCallback(() => {
    fue.current = true;
    setVer(false);
    abrirAjustePantallaCompleta();
  }, []);
  const ahoraNo = useCallback(() => {
    setVer(false);
    void AsyncStorage.setItem(LLAVE_PEDIDO_PANTALLA, String(Date.now())).catch(() => undefined);
  }, []);
  return { ver, activar, ahoraNo };
}

export function PedirPantallaCompleta({
  visible,
  idioma,
  alActivar,
  alAhoraNo,
}: {
  visible: boolean;
  idioma: Idioma;
  alActivar: () => void;
  alAhoraNo: () => void;
}) {
  const t = TEXTOS_PANTALLA_COMPLETA[idioma === 'en' ? 'en' : 'es'];
  // C-BOTONES-SOBRE-LA-BARRA: los botones quedan por encima de la barra del sistema.
  const abajo = margenAbajoEnHoja(useSafeAreaInsets().bottom);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={alAhoraNo}
      testID="hoja-pantalla-completa"
    >
      <View style={{ flex: 1, backgroundColor: 'rgba(16,16,16,0.5)', justifyContent: 'flex-end' }}>
        <View
          style={{
            backgroundColor: '#FFFFFF',
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            paddingHorizontal: 20,
            paddingTop: 20,
            paddingBottom: 16 + abajo,
            gap: 12,
          }}
        >
          <Text
            accessibilityRole="header"
            style={{ fontFamily: FUENTE.titulo, fontSize: 20, color: C.secundario }}
          >
            {t.titulo}
          </Text>
          <Text style={{ fontSize: 15, color: '#666B73' }}>{t.cuerpo}</Text>
          <Pressable
            testID="pantalla-completa-activar"
            accessibilityRole="button"
            onPress={alActivar}
            style={{
              backgroundColor: C.primario,
              borderRadius: 999,
              minHeight: 48,
              justifyContent: 'center',
              alignItems: 'center',
              marginTop: 4,
            }}
          >
            <Text style={{ fontFamily: FUENTE.titulo, color: '#FFFFFF', fontSize: 16 }}>
              {t.activar}
            </Text>
          </Pressable>
          <Pressable
            testID="pantalla-completa-ahora-no"
            accessibilityRole="button"
            onPress={alAhoraNo}
            style={{
              borderWidth: 1,
              borderColor: C.secundario,
              borderRadius: 999,
              minHeight: 48,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Text style={{ fontFamily: FUENTE.titulo, color: C.secundario, fontSize: 16 }}>
              {t.ahoraNo}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
