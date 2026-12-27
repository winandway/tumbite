import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { CALIDAD_FOTO_DOCUMENTO, ErrorApi, enIdioma } from '@tumbite/compartido';
import { Boton, C, useSesion, Text } from '@tumbite/movil';
import { AsiTeVeranTusPasajeros } from './papeles/AsiTeVeranTusPasajeros';
import { LineaFotoProveedor } from './papeles/LineaFotoProveedor';

const T = {
  es: {
    tomar: 'Tomar una foto nueva',
    ayuda: 'De frente, con buena luz, con camisa, sin gorra ni lentes oscuros.',
    pendiente:
      'Tu foto nueva está en revisión. Mientras tanto se ve la de siempre y sigues trabajando igual.',
    rechazada: 'Tu foto nueva no se aceptó:',
    enviada: 'Foto enviada.',
    permiso: 'Necesitamos permiso para usar la cámara.',
  },
  en: {
    tomar: 'Take a new photo',
    ayuda: 'Face forward, good light, wearing a shirt, no cap or sunglasses.',
    pendiente:
      'Your new photo is under review. Meanwhile your current one is shown and you keep working as usual.',
    rechazada: 'Your new photo was not accepted:',
    enviada: 'Photo sent.',
    permiso: 'We need permission to use the camera.',
  },
};

type Cambio = { estado: 'pendiente' | 'aprobada' | 'rechazada'; motivo: string };

/**
 * C-CAMBIAR-FOTO-PERFIL (10 dic 2026, Richard) — todos los países. El conductor aprobado toma una
 * foto nueva SOLO con la cámara; el equipo la compara con la actual y la acepta o no. Mientras tanto
 * no cambia nada: sigue la vieja y sigue trabajando.
 */
export function CambiarFotoPerfil() {
  const { api, idioma } = useSesion();
  const t = enIdioma(T, idioma);
  const [cambio, setCambio] = useState<Cambio | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');
  // C-FOTO-CON-CAMISA: antes de la cámara, «Así te verán tus pasajeros».
  const [ejemplo, setEjemplo] = useState(false);

  const cargar = useCallback(() => {
    api
      .pedir<{ cambio: Cambio | null }>('GET', '/datos/kyc/foto-perfil/cambio')
      .then((r) => setCambio(r.cambio))
      // Sin señal: queda el botón; si falla al enviar, ahí se dice.
      .catch(() => undefined);
  }, [api]);
  useEffect(cargar, [cargar]);

  async function tomar() {
    setError('');
    const permiso = await ImagePicker.requestCameraPermissionsAsync();
    if (!permiso.granted) return setError(t.permiso);
    const r = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: CALIDAD_FOTO_DOCUMENTO,
      cameraType: ImagePicker.CameraType.front,
    });
    const foto = r.canceled ? null : r.assets[0];
    if (!foto) return;
    setSubiendo(true);
    try {
      const blob = await (await fetch(foto.uri)).blob();
      await api.subirFoto(blob, '/datos/kyc/foto-perfil/cambio');
      setCambio({ estado: 'pendiente', motivo: '' });
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
      cargar();
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <View style={{ marginBottom: 12 }}>
      {cambio?.estado === 'pendiente' ? (
        <Text style={{ color: C.secundario, fontWeight: '700' }} accessibilityRole="alert">
          {t.pendiente}
        </Text>
      ) : (
        <>
          {cambio?.estado === 'rechazada' ? (
            <Text style={{ color: '#B42200', fontWeight: '700', marginBottom: 6 }}>
              {t.rechazada} {cambio.motivo}
            </Text>
          ) : null}
          <Text style={{ color: '#666B73', marginBottom: 6 }}>{t.ayuda}</Text>
          <Boton texto={t.tomar} alTocar={() => setEjemplo(true)} cargando={subiendo} secundario />
          <LineaFotoProveedor foto="foto_perfil" />
        </>
      )}
      {error ? (
        <Text style={{ color: '#B42200', marginTop: 6 }} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <AsiTeVeranTusPasajeros
        envia
        visible={ejemplo}
        alCerrar={() => setEjemplo(false)}
        alEntender={() => {
          setEjemplo(false);
          void tomar();
        }}
      />
    </View>
  );
}
