import * as DocumentPicker from 'expo-document-picker';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import {
  type Api,
  type Idioma,
  type PorSubir,
  type TipoPermisoCamion,
  marcaDeSubida,
} from '@tumbite/compartido';
import { achicarFotoEvidencia } from '@tumbite/movil';
import { escogerFotos } from './fotosDelCamion';

/** C-CAMIONES-ROTC — Venezuela. El PDF o la foto de un permiso del camión, con su marca desde que se elige. */
export type PermisoPorSubir = PorSubir & { pdf: boolean };
export type OrigenPermiso = 'pdf' | 'archivos' | 'camara';

/** `null` = la persona cerró el selector. */
export async function elegirPermiso(
  idioma: Idioma,
  origen: OrigenPermiso,
): Promise<PermisoPorSubir | null> {
  if (origen !== 'pdf') {
    const [foto] = await escogerFotos(idioma, origen, 1);
    return foto ? { ...foto, pdf: false } : null;
  }
  const r = await DocumentPicker.getDocumentAsync({
    type: 'application/pdf',
    copyToCacheDirectory: true,
  });
  const uri = r.canceled ? null : r.assets[0]?.uri;
  return uri ? { uri, subida: marcaDeSubida(), pdf: true } : null;
}

export async function subirPermiso(
  api: Api,
  p: PermisoPorSubir,
  a: { vehiculoId: string; tipo: TipoPermisoCamion; vence: string },
): Promise<void> {
  let uri = p.uri;
  if (!p.pdf) {
    const { width, height } = await manipulateAsync(uri, []);
    uri = await achicarFotoEvidencia({ uri, width, height }, manipulateAsync, SaveFormat.JPEG);
  }
  const q = new URLSearchParams({
    vehiculo: a.vehiculoId,
    tipo: a.tipo,
    subida: p.subida,
    ...(a.tipo === 'rotc' && a.vence ? { vence: a.vence } : {}),
  });
  await api.subirFotoCon(
    await (await fetch(uri)).blob(),
    `/datos/conductor/camiones/permisos?${q.toString()}`,
  );
}
