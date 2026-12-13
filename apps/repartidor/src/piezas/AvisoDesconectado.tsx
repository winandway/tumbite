import { useEffect } from 'react';
import { Platform, Pressable, View } from 'react-native';
import type { Idioma } from '@tumbite/compartido';
import { Boton, C, FUENTE, Text } from '@tumbite/movil';
import {
  TEXTOS_DESCONEXION,
  TEXTOS_WEB_SEGUNDO_PLANO,
  type DesconexionAjena,
} from './desconexionLogica';

/**
 * C-SENAL-NO-DESCONECTA (12 dic 2026): el sistema desconectó al conductor. Grande, con el motivo
 * real y el botón para volver. Nunca una desconexión silenciosa.
 */
export function AvisoDesconectado({
  desconexion,
  idioma,
  cargando,
  alVolver,
  alCerrar,
}: {
  desconexion: DesconexionAjena;
  idioma: Idioma;
  cargando: boolean;
  alVolver: () => void;
  alCerrar: () => void;
}) {
  const t = idioma === 'en' ? TEXTOS_DESCONEXION.en : TEXTOS_DESCONEXION.es;
  return (
    <View
      testID="aviso-desconectado"
      accessibilityRole="alert"
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#2a2a2a',
        padding: 16,
        gap: 12,
      }}
    >
      <Text style={{ fontFamily: FUENTE.titulo, fontSize: 24, color: C.secundario }}>
        {t.titulo}
      </Text>
      <Text style={{ fontSize: 16, lineHeight: 22, color: C.secundario }}>
        {t.motivo[desconexion.motivo]}
      </Text>
      <Boton texto={t.volver} alTocar={alVolver} cargando={cargando} />
      <Pressable
        onPress={alCerrar}
        accessibilityRole="button"
        hitSlop={8}
        style={{ alignSelf: 'center', paddingVertical: 6 }}
      >
        <Text style={{ fontSize: 14, color: '#666B73' }}>{t.cerrar}</Text>
      </Pressable>
    </View>
  );
}

/** En la web, conectado: se dice claro hasta dónde llega el navegador. */
export function AvisoWebSegundoPlano({ idioma }: { idioma: Idioma }) {
  return (
    <View
      testID="aviso-web-segundo-plano"
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#2a2a2a',
        padding: 12,
      }}
    >
      <Text style={{ fontSize: 14, lineHeight: 20, color: C.secundario }}>
        {idioma === 'en' ? TEXTOS_WEB_SEGUNDO_PLANO.en : TEXTOS_WEB_SEGUNDO_PLANO.es}
      </Text>
    </View>
  );
}

type Candado = { release: () => Promise<void> };

/**
 * En la web, mientras está conectado, se le pide al navegador que no apague la pantalla (Wake Lock):
 * es lo único que el navegador permite para que la página siga viva. Se vuelve a pedir al regresar a
 * la pestaña. En la app de Android no hace nada (ahí trabaja el servicio en primer plano).
 */
export function usePantallaEncendidaWeb(conectado: boolean) {
  useEffect(() => {
    if (Platform.OS !== 'web' || !conectado) return;
    const nav = globalThis.navigator as
      { wakeLock?: { request: (tipo: 'screen') => Promise<Candado> } } | undefined;
    if (!nav?.wakeLock) return;
    let candado: Candado | null = null;
    let vivo = true;
    const pedir = () => {
      if (globalThis.document?.visibilityState !== 'visible') return;
      void nav
        .wakeLock!.request('screen')
        .then((c) => {
          if (vivo) candado = c;
          else void c.release().catch(() => undefined);
        })
        .catch((e: unknown) => console.warn('pantalla encendida: el navegador no lo permitió', e));
    };
    pedir();
    globalThis.document?.addEventListener('visibilitychange', pedir);
    return () => {
      vivo = false;
      globalThis.document?.removeEventListener('visibilitychange', pedir);
      void candado?.release().catch(() => undefined);
    };
  }, [conectado]);
}
