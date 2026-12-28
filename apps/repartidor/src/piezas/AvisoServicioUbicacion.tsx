import { useState } from 'react';
import { AppState, Linking, View } from 'react-native';
import type { Idioma } from '@tumbite/compartido';
import { Boton, C, Text } from '@tumbite/movil';
import { asegurarUbicacionFondo } from '../permisosDeTrabajo';
import { useAvisoServicio } from '../servicioUbicacion';
import { reintentarServicioYa } from '../ubicacionFondo';

export const TEXTOS_SERVICIO = {
  es: {
    permiso:
      'Con la pantalla apagada tu ubicación no se está enviando. Pon la ubicación en «Permitir todo el tiempo» para que te sigan llegando viajes.',
    darPermiso: 'Dar el permiso',
    ajustes:
      'Tu teléfono no deja que Driver envíe tu ubicación con la pantalla apagada. Mientras tanto, déjalo abierto. En los ajustes de Driver, pon la ubicación en «Permitir todo el tiempo» y la batería en «Sin restricciones».',
    abrir: 'Abrir los ajustes',
    gps: 'La ubicación de tu teléfono está apagada. Enciéndela para que te sigan llegando viajes.',
    encender: 'Encender la ubicación',
    precisa:
      'Driver solo recibe tu zona aproximada. En los ajustes de Driver, entra a la ubicación y activa «Usar ubicación precisa».',
    bateria:
      'Quita la restricción de batería de Driver: con ella, tu teléfono deja de enviar tu ubicación con la pantalla apagada. En los ajustes de Driver, toca «Batería» y elige «Sin restricciones».',
  },
  en: {
    permiso:
      'Your location isn’t being sent while the screen is off. Set location to “Allow all the time” so you keep getting trips.',
    darPermiso: 'Allow location',
    ajustes:
      'Your phone isn’t letting Driver send your location while the screen is off. For now, keep Driver open. In Driver’s settings, set location to “Allow all the time” and battery to “Unrestricted.”',
    abrir: 'Open settings',
    gps: 'Your phone’s location is off. Turn it on so you keep getting trips.',
    encender: 'Turn on location',
    precisa:
      'Driver only gets your approximate area. In Driver’s settings, open location and turn on “Use precise location.”',
    bateria:
      'Remove Driver’s battery restriction: with it on, your phone stops sending your location while the screen is off. In Driver’s settings, tap “Battery” and choose “Unrestricted.”',
  },
};

/**
 * C-SERVICIO-NO-TUMBA (28 dic 2026): Android negó el servicio de ubicación. Driver sigue trabajando con la
 * app abierta; aquí se dice por qué y con qué toque se arregla. Desaparece sola cuando el servicio vive.
 */
export function AvisoServicioUbicacion({ idioma }: { idioma: Idioma }) {
  const aviso = useAvisoServicio();
  const [ocupado, setOcupado] = useState(false);
  if (!aviso) return null;
  const t = idioma === 'en' ? TEXTOS_SERVICIO.en : TEXTOS_SERVICIO.es;
  const [texto, boton] =
    aviso === 'permiso'
      ? [t.permiso, t.darPermiso]
      : aviso === 'gps'
        ? [t.gps, t.encender]
        : [aviso === 'bateria' ? t.bateria : aviso === 'precisa' ? t.precisa : t.ajustes, t.abrir];
  const resolver = async () => {
    setOcupado(true);
    try {
      if (aviso === 'permiso' && (await asegurarUbicacionFondo()))
        return await reintentarServicioYa();
      if (aviso !== 'permiso') {
        // Al volver de los ajustes se intenta en seguida, sin esperar la pausa.
        const sub = AppState.addEventListener('change', (e) => {
          if (e !== 'active') return;
          sub.remove();
          void reintentarServicioYa();
        });
        if (aviso === 'gps') await Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS');
        else await Linking.openSettings();
      }
    } catch (e) {
      console.warn('servicio de ubicación: no se pudo abrir el arreglo', e);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <View
      testID="aviso-servicio-ubicacion"
      accessibilityRole="alert"
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E3E6EB',
        padding: 12,
        gap: 10,
      }}
    >
      <Text style={{ fontSize: 15, lineHeight: 21, color: C.secundario }}>{texto}</Text>
      <Boton
        texto={boton}
        alTocar={() => void resolver()}
        cargando={ocupado}
        testID="aviso-servicio-boton"
      />
    </View>
  );
}
