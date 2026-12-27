import * as DocumentPicker from 'expo-document-picker';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { type Api, type Idioma, type PorSubir, marcaDeSubida } from '@tumbite/compartido';
import { achicarFotoEvidencia, fotoConOrigen, selectorDeCapturas } from '@tumbite/movil';

/**
 * C-CAMIONES-DOCUMENTOS — Venezuela. De dónde salen los papeles del flete: un PDF de los archivos del
 * teléfono, una foto de la galería o una tomada ahora. Vacío = la persona cerró el selector.
 */
export type DocumentoPorSubir = PorSubir & { nombre: string; foto: boolean };
export type OrigenDocumento = 'pdf' | 'fotos' | 'camara';

const galeria = selectorDeCapturas(
  ImagePicker.launchImageLibraryAsync,
  ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
);
const camara = {
  pedirPermiso: () => ImagePicker.requestCameraPermissionsAsync(),
  tomar: () => ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 }),
};

export async function elegirDocumentos(
  idioma: Idioma,
  origen: OrigenDocumento,
  caben: number,
  /** Cuántos lleva ya: las fotos se llaman «Foto 3». */
  hay: number,
): Promise<DocumentoPorSubir[]> {
  if (origen === 'pdf') {
    const r = await DocumentPicker.getDocumentAsync({
      type: 'application/pdf',
      multiple: true,
      copyToCacheDirectory: true,
    });
    return (r.canceled ? [] : r.assets)
      .slice(0, caben)
      .map((a) => ({ uri: a.uri, nombre: a.name, foto: false, subida: marcaDeSubida() }));
  }
  const fotos =
    origen === 'fotos'
      ? await galeria(caben)
      : [await fotoConOrigen(idioma, camara, async () => null, 'camara')];
  return fotos.flatMap((f, i) =>
    f
      ? {
          uri: f.uri,
          nombre: `${idioma === 'en' ? 'Photo' : 'Foto'} ${hay + i + 1}`,
          foto: true,
          subida: marcaDeSubida(),
        }
      : [],
  );
}

/** Achica las fotos en el teléfono; el PDF sube tal cual. */
export const subirDocumento =
  (api: Api, acuerdoId: string) =>
  async (d: DocumentoPorSubir): Promise<void> => {
    let uri = d.uri;
    if (d.foto) {
      const { width, height } = await manipulateAsync(uri, []);
      uri = await achicarFotoEvidencia({ uri, width, height }, manipulateAsync, SaveFormat.JPEG);
    }
    await api.subirFotoCon(
      await (await fetch(uri)).blob(),
      `/datos/camiones/acuerdos/${encodeURIComponent(acuerdoId)}/documentos?nombre=${encodeURIComponent(d.nombre)}&subida=${d.subida}`,
    );
  };
