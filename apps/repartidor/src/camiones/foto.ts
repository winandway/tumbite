import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import type { Api, Idioma } from '@tumbite/compartido';
import { achicarFotoEvidencia, fotoConOrigen } from '@tumbite/movil';
import { CAMARA, deArchivos } from '../viajes/AltaPasajeros';

/** Toma o elige una foto, la achica y la sube. `false` si la persona cerró la cámara sin foto. */
export async function subirFotoDeCamion(
  api: Api,
  idioma: Idioma,
  origen: 'camara' | 'archivos',
  ruta: string,
  alEmpezar?: () => void,
): Promise<boolean> {
  const foto = await fotoConOrigen(idioma, CAMARA, deArchivos, origen);
  if (!foto) return false;
  alEmpezar?.();
  const uri = await achicarFotoEvidencia(foto, manipulateAsync, SaveFormat.JPEG);
  await api.subirFoto(await (await fetch(uri)).blob(), ruta);
  return true;
}
