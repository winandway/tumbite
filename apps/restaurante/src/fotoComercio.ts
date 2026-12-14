import * as ImagePicker from 'expo-image-picker';
import type { Idioma } from '@tumbite/compartido';
import { fotoConCamara, fotoConOrigen } from '@tumbite/movil';

/** La cámara y la galería de Merchant, para las fotos de productos, botellones y portada. */
export const CAMARA = {
  pedirPermiso: () => ImagePicker.requestCameraPermissionsAsync(),
  tomar: () => ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 }),
};
export const deGaleria = async () => {
  const r = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    // NXT-4z: en el iPhone, la versión «compatible» (JPEG): el servidor no guarda HEIC.
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    quality: 0.7,
  });
  return r.canceled ? null : (r.assets[0] ?? null);
};

/** Con el origen ya elegido por un botón («Tomar foto» o «Elegir de la galería»). */
export const fotoDeOrigen = (idioma: Idioma, origen: 'camara' | 'archivos') =>
  fotoConOrigen(idioma, CAMARA, deGaleria, origen);

/** Un solo botón: pregunta si tomar la foto o elegirla de la galería (C-CAMARA-EN-TODAS). */
export const fotoPreguntando = (idioma: Idioma) => fotoConCamara(idioma, CAMARA, deGaleria);
