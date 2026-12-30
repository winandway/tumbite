import { useEffect, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { COLOR, Text } from '@tumbite/movil';
import { BotonAjustes } from './BotonAjustes';
import { type Punto, miUbicacion, permisoUbicacion } from './ubicacion';

/**
 * C-UBICACION-RESPONDE (30 dic 2026, encontrado al ensayar el video para Apple) — todos los países,
 * app Divoox (iPhone y Android). Con el permiso de ubicación negado, tocar «Usar mi ubicación actual»
 * no hacía ni decía nada. Ahora el toque siempre contesta: buscando, sin permiso (con «Abrir ajustes»
 * cuando el teléfono ya no deja preguntar) o sin señal, y dice que la dirección se puede escribir.
 */
type Estado = '' | 'buscando' | 'sinPermiso' | 'bloqueado' | 'sinSenal';

type Textos = { buscando: string; sinPermiso: string; sinSenal: string };

export const TEXTOS_UBICACION_A_MANO: Record<Idioma, Textos> = {
  es: {
    buscando: 'Buscándote…',
    sinPermiso:
      'No tenemos permiso para saber dónde estás. Escribe la dirección, o activa la ubicación en los ajustes del teléfono.',
    sinSenal: 'No pudimos saber dónde estás. Escribe la dirección o inténtalo otra vez.',
  },
  en: {
    buscando: 'Finding you…',
    sinPermiso:
      'We don’t have permission to know where you are. Type the address, or turn on location in your phone’s settings.',
    sinSenal: 'We couldn’t tell where you are. Type the address or try again.',
  },
};

export function useUbicacionAMano(idioma: Idioma) {
  const [estado, setEstado] = useState<Estado>('');
  const t = enIdioma(TEXTOS_UBICACION_A_MANO, idioma);

  /** El punto de la persona, o null: en ese caso el aviso ya dice por qué. */
  async function pedir(): Promise<Punto | null> {
    setEstado('buscando');
    const p = await miUbicacion({ aMano: true });
    if (p) {
      setEstado('');
      return p;
    }
    const permiso = await permisoUbicacion();
    setEstado(
      permiso === 'concedido' ? 'sinSenal' : permiso === 'bloqueado' ? 'bloqueado' : 'sinPermiso',
    );
    return null;
  }

  // Al volver de los ajustes con el permiso ya dado, el aviso viejo se quita solo.
  const esperaPermiso = estado === 'bloqueado' || estado === 'sinPermiso';
  useEffect(() => {
    if (!esperaPermiso) return;
    const s = AppState.addEventListener('change', (a) => {
      if (a !== 'active') return;
      void permisoUbicacion().then((x) => {
        if (x === 'concedido') setEstado('');
      });
    });
    return () => s.remove();
  }, [esperaPermiso]);

  const fallo = estado !== '' && estado !== 'buscando';
  const aviso = estado ? (
    <View style={{ gap: 8 }} testID="ubicacion-aviso">
      <Text
        accessibilityRole={fallo ? 'alert' : undefined}
        accessibilityLiveRegion="polite"
        style={{ color: fallo ? COLOR.error : COLOR.textoSuave }}
      >
        {estado === 'buscando' ? t.buscando : estado === 'sinSenal' ? t.sinSenal : t.sinPermiso}
      </Text>
      {estado === 'bloqueado' && Platform.OS !== 'web' ? <BotonAjustes idioma={idioma} /> : null}
    </View>
  ) : null;

  return { pedir, aviso, limpiar: () => setEstado('') };
}
