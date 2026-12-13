import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { ONE_NOTA_MAX_S } from '@tumbite/compartido';

/**
 * C-DIVOOX-ONE-VOZ (13 dic 2026) — todos los países. La nota de voz de Divoox One se vuelve texto EN
 * EL CELULAR (el reconocimiento del propio sistema): el audio nunca sale hacia Divoox ni se guarda, y
 * no cuesta nada. Dura como mucho 15 segundos; la persona ve el texto y lo puede corregir antes de
 * enviarlo. Sin voz disponible (o sin permiso), siempre queda escribir.
 */
export type EstadoVoz = 'libre' | 'escuchando' | 'sin_voz' | 'sin_permiso';
export type FalloVoz = 'sin_voz' | 'sin_permiso' | 'no_te_escuche' | null;

export function useNotaDeVoz(idioma: string, alTerminar: (texto: string) => void) {
  const [estado, setEstado] = useState<EstadoVoz>('libre');
  const [parcial, setParcial] = useState('');
  const [segundos, setSegundos] = useState(0);
  const [fallo, setFallo] = useState<FalloVoz>(null);
  const textoRef = useRef('');
  const reloj = useRef<ReturnType<typeof setInterval> | null>(null);
  const alTerminarRef = useRef(alTerminar);
  useEffect(() => {
    alTerminarRef.current = alTerminar;
  }, [alTerminar]);

  const pararReloj = () => {
    if (reloj.current) clearInterval(reloj.current);
    reloj.current = null;
  };
  useEffect(() => pararReloj, []);

  useSpeechRecognitionEvent('result', (e) => {
    const t = e.results[0]?.transcript ?? '';
    textoRef.current = t;
    setParcial(t);
  });
  useSpeechRecognitionEvent('end', () => {
    pararReloj();
    setEstado((x) => (x === 'escuchando' ? 'libre' : x));
    const t = textoRef.current.trim();
    textoRef.current = '';
    setParcial('');
    setSegundos(0);
    if (t) alTerminarRef.current(t);
  });
  useSpeechRecognitionEvent('error', (e) => {
    pararReloj();
    // «no-speech» y «aborted» no son fallos del celular: no oyó nada, o la persona la cortó.
    if (e.error === 'not-allowed') {
      setEstado('sin_permiso');
      setFallo('sin_permiso');
    } else if (e.error === 'service-not-allowed' || e.error === 'language-not-supported') {
      setEstado('sin_voz');
      setFallo('sin_voz');
    } else {
      setEstado('libre');
      if (e.error !== 'aborted') setFallo('no_te_escuche');
    }
  });

  const empezar = useCallback(async () => {
    setFallo(null);
    if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
      setEstado('sin_voz');
      setFallo('sin_voz');
      return;
    }
    const p = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!p.granted) {
      setEstado('sin_permiso');
      setFallo('sin_permiso');
      return;
    }
    textoRef.current = '';
    setParcial('');
    setSegundos(0);
    setEstado('escuchando');
    ExpoSpeechRecognitionModule.start({
      lang: idioma === 'en' ? 'en-US' : 'es-419',
      interimResults: true,
      continuous: true,
      maxAlternatives: 1,
      // El audio no se guarda en ningún lado.
      recordingOptions: { persist: false },
      ...(Platform.OS === 'ios' ? { iosTaskHint: 'search' as const } : {}),
    });
    pararReloj();
    const inicio = Date.now();
    reloj.current = setInterval(() => {
      const s = Math.min(ONE_NOTA_MAX_S, Math.floor((Date.now() - inicio) / 1000));
      setSegundos(s);
      // Tope de la nota: a los 15 segundos se envía lo dicho.
      if (s >= ONE_NOTA_MAX_S) {
        pararReloj();
        ExpoSpeechRecognitionModule.stop();
      }
    }, 250);
  }, [idioma]);

  const parar = useCallback(() => {
    pararReloj();
    ExpoSpeechRecognitionModule.stop();
  }, []);

  const cancelar = useCallback(() => {
    pararReloj();
    textoRef.current = '';
    ExpoSpeechRecognitionModule.abort();
  }, []);

  return { estado, parcial, segundos, fallo, empezar, parar, cancelar };
}
