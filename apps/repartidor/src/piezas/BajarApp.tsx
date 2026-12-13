import { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GOOGLE_PLAY, type Idioma } from '@tumbite/compartido';
import { C, FUENTE, Text, abrirOtraApp } from '@tumbite/movil';
import { LLAVE_BAJAR_APP, TEXTOS_BAJAR_APP, mostrarBajarApp } from './bajarAppLogica';

/** C-INSTALADOR-VIEJO: en Driver web de Android, el aviso para bajar la app de Google Play. */
export function BajarApp({ idioma }: { idioma: Idioma }) {
  const [ver, setVer] = useState(false);
  useEffect(() => {
    let vivo = true;
    void AsyncStorage.getItem(LLAVE_BAJAR_APP)
      .catch(() => null)
      .then((cerradoEn) => {
        if (!vivo) return;
        setVer(
          mostrarBajarApp({
            plataforma: Platform.OS,
            agente: typeof navigator === 'undefined' ? '' : navigator.userAgent,
            cerradoEn,
            ahora: Date.now(),
          }),
        );
      });
    return () => {
      vivo = false;
    };
  }, []);
  if (!ver) return null;
  const t = idioma === 'en' ? TEXTOS_BAJAR_APP.en : TEXTOS_BAJAR_APP.es;
  const cerrar = () => {
    setVer(false);
    void AsyncStorage.setItem(LLAVE_BAJAR_APP, String(Date.now())).catch(() => undefined);
  };
  return (
    <View
      testID="bajar-app"
      style={{
        marginHorizontal: 16,
        marginTop: 12,
        padding: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#D9DBDF',
        backgroundColor: '#FFFFFF',
        gap: 8,
      }}
    >
      <Text style={{ fontFamily: FUENTE.titulo, fontSize: 16, color: C.secundario }}>
        {t.titulo}
      </Text>
      <Text style={{ fontSize: 14, color: '#666B73' }}>{t.cuerpo}</Text>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', marginTop: 4 }}>
        <Pressable
          testID="bajar-app-play"
          accessibilityRole="link"
          onPress={() => abrirOtraApp(GOOGLE_PLAY.driver)}
          style={{
            backgroundColor: C.primario,
            borderRadius: 999,
            paddingVertical: 10,
            paddingHorizontal: 16,
            flexShrink: 1,
          }}
        >
          <Text style={{ fontFamily: FUENTE.titulo, color: '#FFFFFF', fontSize: 14 }}>
            {t.boton}
          </Text>
        </Pressable>
        <Pressable
          style={{ flexShrink: 1 }}
          testID="bajar-app-cerrar"
          accessibilityRole="button"
          onPress={cerrar}
        >
          <Text style={{ color: '#666B73', fontSize: 14 }}>{t.cerrar}</Text>
        </Pressable>
      </View>
    </View>
  );
}
