import { Pressable, View } from 'react-native';
import {
  type Cerca,
  type ServicioCerca,
  cercaDe,
  otroServicioCerca,
  textosCerca,
} from '@tumbite/compartido';
import { C, COLOR, Text, useSesion } from '@tumbite/movil';
import type { Punto } from '../ubicacion';
import { MapaCerca } from './MapaCerca';

const SERVICIOS = ['moto', 'carro'] as const;

/** La píldora negra del mapa: «La más cercana llega en unos 2 min». */
function Pastilla({ antes, negrita }: { antes: string; negrita?: string }) {
  return (
    <View
      style={{
        backgroundColor: C.secundario,
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: 8,
        maxWidth: '100%',
      }}
      testID="cerca-pastilla"
    >
      <Text style={{ color: '#FFFFFF', fontSize: 13, textAlign: 'center' }}>
        {antes}
        {negrita ? <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{negrita}</Text> : null}
      </Text>
    </View>
  );
}

/**
 * C-CERCA-ANTES-DE-PEDIR, pantallas 2 a 4: arriba de «Pedir viaje», el mapa con los libres cerca de la
 * recogida. Sin destino lleva la píldora con lo que tarda el más cercano y el selector Moto | Carro;
 * con destino, el recorrido y los dos servicios (para elegir cómo ir debajo). `datos` en null = la
 * primera respuesta viene en camino: el sitio ya está guardado y nada salta.
 */
export function CabeceraCerca({
  servicio,
  datos,
  recogida,
  destino,
  alElegir,
}: {
  servicio: ServicioCerca;
  datos: Cerca | null;
  recogida: Punto;
  destino: Punto | null;
  alElegir: (s: ServicioCerca) => void;
}) {
  const { idioma } = useSesion();
  const t = textosCerca(idioma);
  const mio = datos ? cercaDe(datos, servicio) : null;
  const con = (s: ServicioCerca) =>
    datos && (s === servicio || destino) ? cercaDe(datos, s).puntos : [];
  const otroAbierto = datos ? cercaDe(datos, otroServicioCerca(servicio)).abierto : true;
  const [antes, negrita] =
    mio?.minutos != null ? t.masCercana(mio.minutos, servicio) : [t.ninguna(servicio), undefined];
  return (
    <View style={{ gap: 12 }} testID="cerca-cabecera">
      <View style={{ marginHorizontal: -16, marginTop: -16 }}>
        <MapaCerca
          yo={recogida}
          destino={destino}
          motos={con('moto')}
          carros={con('carro')}
          alto={destino ? 200 : 210}
          etiqueta={t.mapa}
          aSangre
          pastilla={mio && !destino ? <Pastilla antes={antes} negrita={negrita} /> : null}
        />
      </View>
      {!destino && otroAbierto ? (
        <View
          accessibilityRole="radiogroup"
          testID="cerca-selector"
          style={{ flexDirection: 'row', backgroundColor: '#F1F2F4', borderRadius: 14, padding: 4 }}
        >
          {SERVICIOS.map((s) => {
            const elegido = s === servicio;
            return (
              <Pressable
                key={s}
                accessibilityRole="radio"
                accessibilityState={{ checked: elegido }}
                aria-checked={elegido}
                testID={`cerca-selector-${s}`}
                onPress={() => {
                  if (!elegido && datos) alElegir(s);
                }}
                style={{
                  flex: 1,
                  minHeight: 44,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 11,
                  backgroundColor: elegido ? '#FFFFFF' : 'transparent',
                  ...(elegido
                    ? {
                        shadowColor: '#101010',
                        shadowOpacity: 0.12,
                        shadowRadius: 4,
                        shadowOffset: { width: 0, height: 1 },
                        elevation: 2,
                      }
                    : {}),
                }}
              >
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  style={{ fontWeight: '700', color: C.secundario }}
                >
                  {t.segmento(s, datos ? cercaDe(datos, s).minutos : null)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** «4 motos libres cerca de tu recogida» (la cuenta, en verde). */
export function LibresCerca({ servicio, datos }: { servicio: ServicioCerca; datos: Cerca }) {
  const { idioma } = useSesion();
  const t = textosCerca(idioma);
  const n = cercaDe(datos, servicio).cuantos;
  const [verde, resto] = t.libresRecogida(n, servicio);
  return (
    <Text testID="cerca-libres-recogida" style={{ color: COLOR.textoSuave, fontSize: 14 }}>
      {n > 0 ? (
        <>
          <Text style={{ color: C.exito, fontWeight: '700' }}>{verde}</Text> {resto}
        </>
      ) : (
        t.ninguna(servicio)
      )}
    </Text>
  );
}
