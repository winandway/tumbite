import { useState } from 'react';
import * as Location from 'expo-location';
import {
  type Idioma,
  TEXTOS_PREGUNTA_PANICO,
  enIdioma,
  numeroEmergencia,
} from '@tumbite/compartido';
import { Boton, PreguntaPanico, Text } from '@tumbite/movil';
import {
  type ExtraToque,
  abrirMarcador,
  useAvisoEmergencia,
  useLugarEmergencia,
} from '@tumbite/movil/src/emergencia';

/**
 * C-EMERGENCIA-LLAMA-PRIMERO (27 dic 2026) — todos los países. «Emergencia» en el viaje del pasajero: el
 * marcador se abre en el mismo toque, con el número del país del viaje. El aviso al equipo sale a la vez
 * con la ubicación que el teléfono ya tenía; ninguno espera al otro.
 */
export function EmergenciaViaje({
  api,
  idioma,
  viajeId,
  pais,
  textos,
}: {
  api: {
    pedir<T>(metodo: 'POST', ruta: string, cuerpo?: unknown, extra?: ExtraToque): Promise<T>;
  };
  idioma: Idioma;
  viajeId: string;
  pais: string | null | undefined;
  textos: { emergencia: string; emergenciaAyuda: string };
}) {
  // C-PANICO-PREGUNTA: el caso abierto por el botón, para preguntarle «¿Estás bien?».
  const [panico, setPanico] = useState<{ id: string; numero: string } | null>(null);
  const lugar = useLugarEmergencia(() => Location.getLastKnownPositionAsync());
  const { sinAviso, avisar } = useAvisoEmergencia();
  const numero = numeroEmergencia(pais);
  function emergencia() {
    abrirMarcador(numero);
    void avisar(
      (extra) =>
        api.pedir<{ numero: string; panicoId?: string }>(
          'POST',
          `/datos/viajes/${viajeId}/emergencia`,
          lugar(),
          extra,
        ),
      // La pregunta queda puesta aunque la persona esté en la llamada: al volver, ahí está.
      (r) => {
        if (r.panicoId) setPanico({ id: r.panicoId, numero: r.numero });
      },
    ).then(() => abrirMarcador(numeroEmergencia(pais)));
  }
  return (
    <>
      {/* El número escrito: si el marcador no se abre, la persona igual lo ve. */}
      <Boton
        testID="viaje-emergencia"
        texto={`${textos.emergencia} · ${numero}`}
        alTocar={emergencia}
      />
      <Text style={{ color: '#666B73', fontSize: 12, textAlign: 'center' }}>
        {textos.emergenciaAyuda}
      </Text>
      {sinAviso ? (
        <Text
          accessibilityRole="alert"
          testID="emergencia-sin-aviso"
          style={{ color: '#C20A1A', fontSize: 15 }}
        >
          {enIdioma(TEXTOS_PREGUNTA_PANICO, idioma).sinAviso}
        </Text>
      ) : null}
      {panico ? (
        <PreguntaPanico
          idioma={idioma}
          numero={panico.numero}
          responder={(respuesta) =>
            api.pedir('POST', `/datos/viajes/${viajeId}/emergencia/${panico.id}/respuesta`, {
              respuesta,
            })
          }
          alCerrar={() => setPanico(null)}
        />
      ) : null}
    </>
  );
}
