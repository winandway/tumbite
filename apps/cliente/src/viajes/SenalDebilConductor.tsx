import { useState } from 'react';
import { View } from 'react-native';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { Boton, Text } from '@tumbite/movil';

/**
 * C-UN-VIAJE-UN-CONDUCTOR (6 dic 2026, orden de Richard) — todos los países. Si el conductor pierde la
 * señal, SIGUE siendo el conductor: nada se lo quita por silencio. Después de 2 minutos sin ubicación
 * el pasajero ve «Tu conductor tiene señal débil. Sigue en camino · última ubicación hace X min» (el
 * mapa deja al conductor en su último punto) y, si prefiere no esperar, «Buscar otro conductor»
 * (gratis; el viaje vuelve a buscar y ese conductor recibe al instante «Esta carrera ya no es tuya»).
 */
export const TEXTOS_SENAL_DEBIL = {
  es: {
    titulo: 'Tu conductor tiene señal débil',
    sigue: (min: number): string =>
      `Sigue en camino · última ubicación hace ${min} ${min === 1 ? 'minuto' : 'minutos'}.`,
    buscarOtro: 'Buscar otro conductor',
    seguro: 'Te buscamos otro conductor sin costo y este deja de venir. ¿Seguro?',
    si: 'Sí, buscar otro',
    esperar: 'Esperar a mi conductor',
  },
  en: {
    titulo: 'Your driver has a weak signal',
    sigue: (min: number): string =>
      `Still on the way · last location ${min} ${min === 1 ? 'minute' : 'minutes'} ago.`,
    buscarOtro: 'Find another driver',
    seguro: 'We’ll find you another driver at no cost and this one stops coming. Are you sure?',
    si: 'Yes, find another',
    esperar: 'Wait for my driver',
  },
};

export function SenalDebilConductor({
  senal,
  piloto,
  puedePedirOtro,
  idioma,
  pedirOtro,
}: {
  piloto?: boolean;
  senal: { debil: boolean; minutos: number | null } | null | undefined;
  puedePedirOtro: boolean;
  idioma: Idioma;
  /** Llama a `POST /datos/viajes/:id/otro-conductor`. */
  pedirOtro: () => Promise<void>;
}) {
  const t = enIdioma(TEXTOS_SENAL_DEBIL, idioma);
  const [preguntar, setPreguntar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  if (!senal?.debil) return null;
  return (
    <View
      testID="viaje-senal-debil"
      accessibilityRole="alert"
      style={{
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E3E4E6',
        backgroundColor: '#FFFFFF',
        padding: 14,
        gap: 6,
      }}
    >
      <Text style={{ fontWeight: '700', fontSize: 16 }}>{t.titulo}</Text>
      <Text style={{ color: '#666B73' }}>
        {piloto
          ? idioma === 'en'
            ? `Last location ${senal.minutos ?? 2} min ago. Current location unknown.`
            : `Última ubicación hace ${senal.minutos ?? 2} min. Se desconoce la posición actual.`
          : t.sigue(senal.minutos ?? 2)}
      </Text>
      {puedePedirOtro ? (
        preguntar ? (
          <View style={{ gap: 8, marginTop: 4 }} testID="viaje-confirmar-otro-conductor">
            <Text>{t.seguro}</Text>
            <Boton
              texto={t.si}
              cargando={enviando}
              alTocar={async () => {
                setEnviando(true);
                setError('');
                try {
                  await pedirOtro();
                  setPreguntar(false);
                } catch (x) {
                  setError(x instanceof ErrorApi ? x.message : String(x));
                } finally {
                  setEnviando(false);
                }
              }}
              testID="viaje-si-otro-conductor"
            />
            <Boton texto={t.esperar} alTocar={() => setPreguntar(false)} secundario />
          </View>
        ) : (
          <Boton
            texto={t.buscarOtro}
            alTocar={() => setPreguntar(true)}
            secundario
            testID="viaje-buscar-otro-conductor"
          />
        )
      ) : null}
      {error ? <Text style={{ color: '#C20A1A' }}>{error}</Text> : null}
    </View>
  );
}
