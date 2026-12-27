import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './diseno';
import {
  type EstadoToque,
  type ToqueLlamada,
  mirarLlamada,
  textosLlamadaTocada,
} from './llamadaTocada';
import { useSesion } from './sesion';
import { Boton, C } from './ui';

type Props = {
  toque: ToqueLlamada | null;
  idioma: string;
  /** El viaje de esa llamada sigue activo y se puede llamar (con lo último que se leyó de él). */
  puedeLlamar: boolean;
  /** Vuelve a leer el viaje: si la llamada sigue sonando, así llega a la pantalla. `false` si falló. */
  refrescar: () => Promise<unknown>;
  /** Hace lo del botón «Llamar» del viaje. */
  alLlamar: () => void;
  alCerrar: () => void;
};

/**
 * C-LLAMADA-WEB: lo que se ve al tocar el aviso de una llamada, en Divoox y en Driver. NO es una ventana
 * (Modal): la llamada que suena sí lo es, y en el iPhone una ventana que se abre mientras otra se cierra
 * puede quedar en blanco (C-NUNCA-EN-BLANCO). Va al final de la pantalla, encima de todo.
 */
export function AvisoDeLlamada({ toque, ...p }: Props) {
  return toque ? <Aviso key={toque.vez} toque={toque} {...p} /> : null;
}

function Aviso({
  toque,
  idioma,
  puedeLlamar,
  refrescar,
  alLlamar,
  alCerrar,
}: Props & { toque: ToqueLlamada }) {
  const { api } = useSesion();
  const { bottom } = useSafeAreaInsets();
  const t = textosLlamadaTocada(idioma);
  const [paso, setPaso] = useState<Exclude<EstadoToque, 'sigue'> | 'mirando'>('mirando');
  const [sinViaje, setSinViaje] = useState(false);
  const [intento, setIntento] = useState(0);
  // Lo último que dio la pantalla de afuera, sin volver a preguntar cuando se vuelve a dibujar.
  const alDia = useRef({ refrescar, alCerrar });
  useEffect(() => {
    alDia.current = { refrescar, alCerrar };
  });
  const { viajeId, llamadaId } = toque;
  useEffect(() => {
    let vivo = true;
    void (async () => {
      const [r, leido] = await Promise.all([
        mirarLlamada((ruta) => api.pedir<{ estado: string }>('GET', ruta), { viajeId, llamadaId }),
        alDia.current.refrescar().then(
          (x) => x !== false,
          () => false,
        ),
      ]);
      if (!vivo) return;
      if (r === 'sigue') return alDia.current.alCerrar();
      setSinViaje(!leido);
      setPaso(r);
    })();
    return () => {
      vivo = false;
    };
  }, [api, viajeId, llamadaId, intento]);

  const conBotones = paso !== 'mirando';
  useEffect(() => {
    if (!conBotones || Platform.OS !== 'android') return undefined;
    const s = BackHandler.addEventListener('hardwareBackPress', () => {
      alDia.current.alCerrar();
      return true;
    });
    return () => s.remove();
  }, [conBotones]);

  const reintentar = useCallback(() => {
    setPaso('mirando');
    setIntento((n) => n + 1);
  }, []);

  if (paso === 'mirando')
    // Mientras mira no tapa nada: el mapa y los botones del viaje se siguen tocando.
    return (
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: 16, right: 16, top: 72, alignItems: 'center' }}
      >
        <View
          testID="llamada-tocada-mirando"
          accessibilityLiveRegion="polite"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            backgroundColor: C.secundario,
            borderRadius: 24,
            paddingHorizontal: 18,
            paddingVertical: 12,
            elevation: 24,
          }}
        >
          <ActivityIndicator color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '600', flexShrink: 1 }}>
            {t.abriendo}
          </Text>
        </View>
      </View>
    );

  // La llamada terminó pero el viaje no se pudo leer: no se dice «Entendido» como si ya no hubiera viaje.
  const ver = paso === 'terminada' && !puedeLlamar && sinViaje ? 'fallo' : paso;
  const [titulo, detalle] =
    ver === 'terminada'
      ? [t.terminada, null]
      : ver === 'sin_senal'
        ? [t.sinSenal, t.sinSenalDetalle]
        : [t.fallo, t.falloDetalle];
  return (
    <View
      testID="llamada-tocada"
      accessibilityViewIsModal
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        zIndex: 50,
        elevation: 30,
        backgroundColor: 'rgba(0,0,0,0.45)',
        justifyContent: 'flex-end',
      }}
    >
      <View
        testID="llamada-tocada-panel"
        style={{
          backgroundColor: '#FFFFFF',
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
          paddingHorizontal: 20,
          paddingTop: 24,
          // La barra de tres botones de Android no tapa «Entendido».
          paddingBottom: 32 + bottom,
          gap: 12,
          width: '100%',
          maxWidth: 560,
          alignSelf: 'center',
        }}
      >
        <Text
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          testID="llamada-tocada-titulo"
          style={{ fontSize: 20, fontWeight: '700', color: C.secundario }}
        >
          {titulo}
        </Text>
        {detalle ? <Text style={{ fontSize: 15, color: C.gris }}>{detalle}</Text> : null}
        {ver !== 'terminada' ? (
          <Boton texto={t.reintentar} testID="llamada-tocada-reintentar" alTocar={reintentar} />
        ) : puedeLlamar ? (
          <Boton
            texto={t.volverALlamar}
            icono="call-outline"
            testID="llamada-tocada-volver"
            alTocar={() => {
              alCerrar();
              alLlamar();
            }}
          />
        ) : null}
        <Boton
          texto={ver === 'terminada' && !puedeLlamar ? t.entendido : t.cerrar}
          secundario={ver !== 'terminada' || puedeLlamar}
          testID="llamada-tocada-cerrar"
          alTocar={alCerrar}
        />
      </View>
    </View>
  );
}
