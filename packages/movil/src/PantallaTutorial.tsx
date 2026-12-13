import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { AccionTutorial, Idioma } from '@tumbite/compartido';
import { Text } from './diseno';
import { URL_SERVIDOR } from './servidor';
import { Boton } from './ui';

/**
 * C-TUTORIALES-VIDEO (13 dic 2026, Richard por Gerencia) — todos los países, cliente y Driver. El
 * video tutorial a pantalla completa, vertical: la carátula se ve primero (mientras el video carga),
 * una barra de avance arriba, la X para cerrar y, al terminar, el botón de la acción que enseña
 * («Pedir mi moto ahora»). Sin señal NUNCA queda en blanco: dice qué pasó y deja reintentar.
 * Cuenta una vez al abrir y una vez al terminar (nunca por segundo visto).
 */

type TutorialPublico = {
  id: string;
  titulo: string;
  boton: string;
  accion: AccionTutorial;
  video: { url: string; portada: string; segundos: number } | null;
};
type Api = { pedir: <T>(metodo: 'GET' | 'POST', ruta: string, cuerpo?: unknown) => Promise<T> };

const T = {
  es: {
    cerrar: 'Cerrar el video',
    sinSenal: 'No pudimos cargar el video',
    sinSenalTexto: 'Revisa tu conexión a internet y vuelve a intentarlo.',
    reintentar: 'Reintentar',
    sinVideo: 'Este video todavía no está disponible en tu idioma.',
    otraVez: 'Ver otra vez',
    pausa: 'Pausar o seguir',
  },
  en: {
    cerrar: 'Close the video',
    sinSenal: 'We couldn’t load the video',
    sinSenalTexto: 'Check your internet connection and try again.',
    reintentar: 'Try again',
    sinVideo: 'This video isn’t available in your language yet.',
    otraVez: 'Watch again',
    pausa: 'Pause or play',
  },
};

const absoluta = (u: string) => (u.startsWith('http') ? u : `${URL_SERVIDOR}${u}`);

export function PantallaTutorial({
  id,
  idioma,
  api,
  alCerrar,
  alAccion,
}: {
  id: string;
  idioma: Idioma;
  api: Api;
  alCerrar: () => void;
  /** Lo que hace el botón del final (abrir el servicio o la pantalla que el tutorial enseña). */
  alAccion: (accion: AccionTutorial) => void;
}) {
  const t = idioma === 'en' ? T.en : T.es;
  const [tutorial, setTutorial] = useState<TutorialPublico | null>(null);
  const [estado, setEstado] = useState<'cargando' | 'sin-senal' | 'listo'>('cargando');
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ tutorial: TutorialPublico }>('GET', `/datos/tutoriales/${id}?idioma=${idioma}`)
      .then((r) => {
        if (!vivo) return;
        setTutorial(r.tutorial);
        setEstado('listo');
      })
      .catch(() => vivo && setEstado('sin-senal'));
    return () => {
      vivo = false;
    };
  }, [api, id, idioma, intento]);

  return (
    <View style={{ flex: 1, backgroundColor: '#101010' }} testID="tutorial-pantalla">
      {estado === 'listo' && tutorial?.video ? (
        <Reproductor
          tutorial={tutorial}
          video={tutorial.video}
          idioma={idioma}
          api={api}
          alCerrar={alCerrar}
          alAccion={alAccion}
        />
      ) : (
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
          <BotonCerrar texto={t.cerrar} alTocar={alCerrar} />
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            {estado === 'cargando' ? (
              <ActivityIndicator color="#FFFFFF" size="large" />
            ) : estado === 'sin-senal' ? (
              <SinSenal
                t={t}
                alReintentar={() => {
                  setEstado('cargando');
                  setIntento((n) => n + 1);
                }}
              />
            ) : (
              <Text style={{ color: '#FFFFFF', fontSize: 17, textAlign: 'center' }}>
                {t.sinVideo}
              </Text>
            )}
          </View>
        </SafeAreaView>
      )}
    </View>
  );
}

function Reproductor({
  tutorial,
  video,
  idioma,
  api,
  alCerrar,
  alAccion,
}: {
  tutorial: TutorialPublico;
  video: NonNullable<TutorialPublico['video']>;
  idioma: Idioma;
  api: Api;
  alCerrar: () => void;
  alAccion: (accion: AccionTutorial) => void;
}) {
  const t = idioma === 'en' ? T.en : T.es;
  const url = absoluta(video.url);
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
    p.timeUpdateEventInterval = 0.25;
    p.play();
  });
  const [avance, setAvance] = useState(0);
  const [empezo, setEmpezo] = useState(false);
  const [fallo, setFallo] = useState(false);
  const [termino, setTermino] = useState(false);
  const contado = useRef({ abrio: false, termino: false });

  // Una escritura al abrir y una al terminar, como mucho. Si falla, no molesta a nadie.
  const contar = useCallback(
    (evento: 'abrio' | 'termino') => {
      if (contado.current[evento === 'abrio' ? 'abrio' : 'termino']) return;
      contado.current = { ...contado.current, [evento]: true };
      api
        .pedir('POST', `/datos/tutoriales/${tutorial.id}/evento`, { evento, idioma })
        .catch(() => undefined);
    },
    [api, idioma, tutorial.id],
  );
  useEffect(() => contar('abrio'), [contar]);

  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') setFallo(true);
    if (status === 'readyToPlay') setFallo(false);
  });
  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    if (isPlaying) setEmpezo(true);
  });
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    const total = player.duration || video.segundos;
    if (total > 0) setAvance(Math.min(1, currentTime / total));
  });
  useEventListener(player, 'playToEnd', () => {
    setAvance(1);
    setTermino(true);
    contar('termino');
  });

  const reintentar = () => {
    setFallo(false);
    player.replace(url);
    player.play();
  };
  const otraVez = () => {
    setTermino(false);
    setAvance(0);
    player.replay();
  };

  return (
    <View style={{ flex: 1 }}>
      <Pressable
        style={{ flex: 1 }}
        accessibilityRole="button"
        accessibilityLabel={t.pausa}
        onPress={() => (player.playing ? player.pause() : termino ? otraVez() : player.play())}
      >
        <VideoView
          player={player}
          style={{ flex: 1 }}
          contentFit="contain"
          nativeControls={false}
          fullscreenOptions={{ enable: false }}
          allowsPictureInPicture={false}
          testID="tutorial-video"
        />
        {/* La carátula tapa el video hasta que empieza: nunca un cuadro negro ni en blanco. */}
        {!empezo && video.portada ? (
          <Image
            source={{ uri: absoluta(video.portada) }}
            resizeMode="contain"
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
            accessibilityIgnoresInvertColors
          />
        ) : null}
        {!empezo && !fallo ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ActivityIndicator color="#FFFFFF" size="large" />
          </View>
        ) : null}
      </Pressable>

      <SafeAreaView
        edges={['top']}
        pointerEvents="box-none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0 }}
      >
        <View
          style={{
            height: 4,
            marginHorizontal: 16,
            marginTop: 8,
            borderRadius: 2,
            backgroundColor: 'rgba(255,255,255,0.3)',
          }}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(avance * 100) }}
        >
          <View
            testID="tutorial-avance"
            style={{
              height: 4,
              borderRadius: 2,
              backgroundColor: '#FFFFFF',
              width: `${Math.round(avance * 100)}%`,
            }}
          />
        </View>
        <BotonCerrar texto={t.cerrar} alTocar={alCerrar} />
      </SafeAreaView>

      {fallo ? (
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(16,16,16,0.92)',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
          }}
        >
          <SinSenal t={t} alReintentar={reintentar} />
        </View>
      ) : null}

      {termino && !fallo ? (
        <SafeAreaView
          edges={['bottom']}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            padding: 20,
            gap: 12,
            backgroundColor: 'rgba(16,16,16,0.85)',
          }}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700', textAlign: 'center' }}>
            {tutorial.titulo}
          </Text>
          <Boton
            texto={tutorial.boton}
            alTocar={() => alAccion(tutorial.accion)}
            testID="tutorial-accion"
          />
          <Pressable
            onPress={otraVez}
            accessibilityRole="button"
            style={{ alignItems: 'center', paddingVertical: 10 }}
            testID="tutorial-otra-vez"
          >
            <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '600' }}>{t.otraVez}</Text>
          </Pressable>
        </SafeAreaView>
      ) : null}
    </View>
  );
}

function BotonCerrar({ texto, alTocar }: { texto: string; alTocar: () => void }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'flex-end',
        paddingHorizontal: 12,
        paddingTop: 8,
      }}
    >
      <Pressable
        onPress={alTocar}
        accessibilityRole="button"
        accessibilityLabel={texto}
        hitSlop={12}
        testID="tutorial-cerrar"
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: 'rgba(16,16,16,0.55)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ color: '#FFFFFF', fontSize: 22, lineHeight: 24, fontWeight: '600' }}>×</Text>
      </Pressable>
    </View>
  );
}

function SinSenal({ t, alReintentar }: { t: (typeof T)['es']; alReintentar: () => void }) {
  return (
    <View style={{ alignItems: 'center', gap: 10, maxWidth: 320 }} testID="tutorial-sin-senal">
      <Text style={{ color: '#FFFFFF', fontSize: 19, fontWeight: '700', textAlign: 'center' }}>
        {t.sinSenal}
      </Text>
      <Text style={{ color: '#C9CCD1', fontSize: 15, textAlign: 'center' }}>{t.sinSenalTexto}</Text>
      <Boton texto={t.reintentar} alTocar={alReintentar} enFila testID="tutorial-reintentar" />
    </View>
  );
}
