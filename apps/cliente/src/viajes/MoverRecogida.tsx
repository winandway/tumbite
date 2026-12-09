import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { ErrorApi, enIdioma } from '@tumbite/compartido';
import { C, useSesion, Text } from '@tumbite/movil';
import { PuntoExacto } from '../PuntoExacto';
import { TEXTOS_MOTO } from './textos';

/**
 * C-MOVER-RECOGIDA (9 dic 2026, todos los países): el pasajero mueve el punto de recogida después de
 * pedir, como «Edit pickup» de Uber: UNA vez, con el pin fijo de C-PUNTO-EXACTO dentro de un círculo
 * alrededor del punto con que pidió, y solo antes de que el conductor toque «Llegué». El precio no
 * cambia. El servidor decide (círculo, una vez, estado) y la app solo muestra lo que él permite.
 */
export function MoverRecogida({
  viajeId,
  recogida,
  permitido,
  alMover,
}: {
  viajeId: string;
  recogida: { direccion: string; lat: number; lng: number };
  /** Lo que manda el servidor: si se puede mover y el círculo (centro y radio). */
  permitido: { movible: boolean; centro: { lat: number; lng: number }; radioM: number } | null;
  alMover: () => void;
}) {
  const { api, idioma } = useSesion();
  const t = enIdioma(TEXTOS_MOTO, idioma);
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState('');
  const [listo, setListo] = useState(false);

  if (!permitido || (!permitido.movible && !listo)) return null;
  return (
    <View testID="viaje-recogida" style={{ gap: 6, marginTop: 6 }}>
      {listo ? (
        <Text testID="viaje-recogida-lista" style={{ color: C.exito, fontWeight: '700' }}>
          {t.recogidaMovida}
        </Text>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
          {error}
        </Text>
      ) : null}
      {permitido.movible ? (
        <Pressable
          onPress={() => {
            setError('');
            setAbierto(true);
          }}
          accessibilityRole="button"
          testID="viaje-recogida-mover"
          style={{ paddingVertical: 8, minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={{ color: C.secundario, fontWeight: '700', fontSize: 16 }}>
            {t.moverRecogida}
          </Text>
          <Text style={{ color: '#666B73', fontSize: 13 }}>{t.moverRecogidaAyuda}</Text>
        </Pressable>
      ) : null}
      <Modal
        visible={abierto}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setAbierto(false)}
        testID="viaje-recogida-mapa"
      >
        {abierto ? (
          <PuntoExacto
            tipo="encuentro"
            conApto={false}
            conDetalles={false}
            inicial={{
              punto: { lat: recogida.lat, lng: recogida.lng },
              direccion: recogida.direccion,
            }}
            limite={{ centro: permitido.centro, radioM: permitido.radioM, fuera: t.recogidaFuera }}
            volver={() => setAbierto(false)}
            confirmar={(p) => {
              setAbierto(false);
              void api
                .pedir<{ movida: boolean }>('POST', `/datos/viajes/${viajeId}/recogida`, {
                  recogida: {
                    lat: p.punto.lat,
                    lng: p.punto.lng,
                    direccion: (p.direccion || recogida.direccion).trim(),
                  },
                })
                .then((r) => {
                  if (r.movida) {
                    setListo(true);
                    alMover();
                  }
                })
                .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)));
            }}
          />
        ) : null}
      </Modal>
    </View>
  );
}
