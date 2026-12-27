import * as Location from 'expo-location';
import {
  type Idioma,
  TEXTOS_PREGUNTA_PANICO,
  enIdioma,
  numeroEmergencia,
} from '@tumbite/compartido';
import { Boton, Text } from '@tumbite/movil';
import {
  type ExtraToque,
  abrirMarcador,
  useAvisoEmergencia,
  useLugarEmergencia,
} from '@tumbite/movil/src/emergencia';

/**
 * C-EMERGENCIA-LLAMA-PRIMERO (27 dic 2026) — todos los países. «Emergencia» en el viaje del conductor: el
 * marcador se abre en el mismo toque, con el número del país. El aviso al equipo sale a la vez con la
 * ubicación que ya se tenía; ninguno espera al otro. La pregunta «¿Estás bien?» y el aviso de que falló
 * viven en la pantalla del viaje, para que sigan ahí si la persona cierra esta hoja.
 */
export function EmergenciaViaje({
  api,
  idioma,
  viajeId,
  pais,
  yo,
  texto,
  alCaso,
  alFallar,
}: {
  api: {
    pedir<T>(metodo: 'POST', ruta: string, cuerpo?: unknown, extra?: ExtraToque): Promise<T>;
  };
  idioma: Idioma;
  viajeId: string;
  /** El país de su zona, o el último guardado en el teléfono (sin señal). */
  pais: string | null;
  /** Donde lo dibuja el mapa: se usa si el teléfono no dio una lectura con su hora. */
  yo?: { lat: number; lng: number } | null;
  texto: string;
  alCaso: (caso: { id: string; numero: string }) => void;
  alFallar: (aviso: string) => void;
}) {
  const leerLugar = useLugarEmergencia(() => Location.getLastKnownPositionAsync());
  const { sinAviso, avisar } = useAvisoEmergencia();
  const textoSinAviso = enIdioma(TEXTOS_PREGUNTA_PANICO, idioma).sinAviso;
  const numero = numeroEmergencia(pais);
  function emergencia() {
    abrirMarcador(numero);
    void avisar(
      (extra) => {
        const lugar = leerLugar();
        return api.pedir<{ numero: string; panicoId?: string }>(
          'POST',
          `/datos/conductor/operaciones/${viajeId}/emergencia`,
          lugar.lat == null && yo ? { lat: yo.lat, lng: yo.lng } : lugar,
          extra,
        );
      },
      (r) => {
        if (r.panicoId) alCaso({ id: r.panicoId, numero: r.numero });
      },
    ).then((llego) => {
      if (!llego) alFallar(textoSinAviso);
      abrirMarcador(numeroEmergencia(pais));
    });
  }
  return (
    <>
      {/* El número escrito: si el marcador no se abre, la persona igual lo ve. */}
      <Boton testID="viaje-emergencia" texto={`${texto} · ${numero}`} alTocar={emergencia} />
      {sinAviso ? (
        <Text
          accessibilityRole="alert"
          testID="emergencia-sin-aviso"
          style={{ color: '#C20A1A', fontSize: 15 }}
        >
          {textoSinAviso}
        </Text>
      ) : null}
    </>
  );
}
