import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { type Api, ErrorApi, type Idioma } from '@tumbite/compartido';
import { achicarFotoEvidencia, fotoConOrigen, selectorDeCapturas } from '@tumbite/movil';
import { CAMARA, deArchivos } from '../viajes/AltaPasajeros';

/**
 * C-CAMIONES-GALERIA — Venezuela. Las fotos que faltan por subir. Cada una lleva su marca desde que se
 * elige: si la señal se cae a mitad, se reintenta con la misma y el servidor no la repite.
 */
export type FotoPorSubir = { uri: string; subida: string };

const marca = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10).padEnd(8, '0')}`;

const galeria = selectorDeCapturas(
  ImagePicker.launchImageLibraryAsync,
  ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
);

/** Toma una con la cámara o elige varias (nunca más de las que caben). Vacío = la persona cerró. */
export async function escogerFotos(
  idioma: Idioma,
  origen: 'camara' | 'archivos',
  caben: number,
): Promise<FotoPorSubir[]> {
  if (origen === 'archivos')
    return (await galeria(caben)).map((f) => ({ uri: f.uri, subida: marca() }));
  const foto = await fotoConOrigen(idioma, CAMARA, deArchivos, 'camara');
  return foto ? [{ uri: foto.uri, subida: marca() }] : [];
}

/**
 * Las sube una por una y dice cuáles quedaron. Una foto que el servidor no acepta se salta; si se cae la
 * señal, se para ahí y las demás quedan para reintentar.
 */
export async function subirFotos(
  fotos: readonly FotoPorSubir[],
  subir: (f: FotoPorSubir) => Promise<unknown>,
  alSubir: (n: number) => void = () => undefined,
): Promise<{ faltan: FotoPorSubir[]; error: unknown }> {
  let error: unknown = null;
  for (const [i, f] of fotos.entries()) {
    alSubir(i + 1);
    try {
      await subir(f);
    } catch (x) {
      error = x;
      const rechazada = x instanceof ErrorApi && x.estado >= 400 && x.estado < 500;
      if (!rechazada || x.estado === 401) return { faltan: fotos.slice(i), error };
      // Ya no cabe otra: las que siguen tampoco entran.
      if (x.estado === 409) return { faltan: [], error };
    }
  }
  return { faltan: [], error };
}

/** Achica la foto en el teléfono y la manda. */
export const subirFotoDelAviso =
  (api: Api, vehiculoId: string) =>
  async (f: FotoPorSubir): Promise<void> => {
    const { width, height } = await manipulateAsync(f.uri, []);
    const uri = await achicarFotoEvidencia(
      { uri: f.uri, width, height },
      manipulateAsync,
      SaveFormat.JPEG,
    );
    await api.subirFoto(
      await (await fetch(uri)).blob(),
      `/datos/conductor/camiones/ficha/fotos?vehiculo=${encodeURIComponent(vehiculoId)}&subida=${f.subida}`,
    );
  };

/** La lista con una foto movida un lugar (o llevada al principio, de portada). */
export function moverFoto(ids: readonly string[], id: string, a: 'portada' | -1 | 1): string[] {
  const desde = ids.indexOf(id);
  const hasta = a === 'portada' ? 0 : desde + a;
  if (desde < 0 || hasta < 0 || hasta >= ids.length) return [...ids];
  const otras = ids.filter((x) => x !== id);
  return [...otras.slice(0, hasta), id, ...otras.slice(hasta)];
}
