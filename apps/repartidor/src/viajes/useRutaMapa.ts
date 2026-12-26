import { useEffect, useRef, useState } from 'react';
import { esMapaDeGoogle } from '@tumbite/movil';
import type { Api } from '@tumbite/compartido';
import {
  type EstadoRuta,
  type Punto,
  RUTA_VACIA,
  claveDeEtapa,
  debePedirRuta,
  decodificarPolilinea,
} from './rutaMapaLogica';

const SIN_RUTA: RutaDelMapa = { linea: null, segundosPorMetro: null };

/**
 * C-RUTA-AL-PASAJERO: la línea por las calles hasta donde va el conductor (la recogida, la parada que
 * toca o el destino), lista apenas acepta. Mientras llega (o si no llega: sin señal, iPhone con el mapa de Apple, sin
 * tope), devuelve null y el mapa dibuja la línea recta de siempre. Nunca lanza.
 */
/** La línea por las calles y su ritmo (segundos por metro, según el tiempo que estimó el servidor). */
export type RutaDelMapa = { linea: readonly Punto[] | null; segundosPorMetro: number | null };

export function useRutaMapa(o: {
  api: Pick<Api, 'pedir'>;
  viajeId: string;
  estado: string;
  indiceParada: number;
  hayParadas: boolean;
  yo: Punto | null;
}): RutaDelMapa {
  const { api, viajeId, estado, indiceParada, hayParadas, yo } = o;
  const clave = claveDeEtapa(viajeId, estado, indiceParada, hayParadas);
  const [vista, setVista] = useState<{ clave: string } & RutaDelMapa>({
    clave: '',
    linea: null,
    segundosPorMetro: null,
  });
  // C-VIAJE-MAPA-COMPLETO: el ritmo de la última respuesta con línea (para decir los minutos que faltan).
  const ritmo = useRef<number | null>(null);
  const guardado = useRef<EstadoRuta>(RUTA_VACIA);
  const enCurso = useRef(false);
  const lat = yo?.lat;
  const lng = yo?.lng;

  useEffect(() => {
    if (lat == null || lng == null || enCurso.current) return;
    const ahora = Date.now();
    if (
      !debePedirRuta({
        mapaDeGoogle: esMapaDeGoogle(),
        yo: { lat, lng },
        clave,
        estado: guardado.current,
        ahora,
      })
    )
      return;
    enCurso.current = true;
    const cambioEtapa = guardado.current.clave !== clave;
    void api
      .pedir<{ puntos: string | null; distanciaM?: number | null; duracionS?: number | null }>(
        'GET',
        `/datos/conductor/operaciones/${encodeURIComponent(viajeId)}/ruta-mapa?lat=${lat}&lng=${lng}`,
      )
      .then((r) => {
        const puntos = r.puntos ? decodificarPolilinea(r.puntos) : [];
        const nueva = puntos.length >= 2 ? puntos : null;
        const anterior = guardado.current;
        if (cambioEtapa) ritmo.current = null;
        if (nueva && r.distanciaM && r.duracionS && r.distanciaM > 0)
          ritmo.current = r.duracionS / r.distanciaM;
        guardado.current = {
          clave,
          // Sin línea nueva en la misma etapa: se queda la que ya había.
          linea: nueva ?? (cambioEtapa ? null : anterior.linea),
          pedidaEn: Date.now(),
          fallos: nueva ? 0 : anterior.clave === clave ? anterior.fallos + 1 : 1,
        };
        setVista({ clave, linea: guardado.current.linea, segundosPorMetro: ritmo.current });
      })
      .catch(() => {
        const anterior = guardado.current;
        if (cambioEtapa) ritmo.current = null;
        guardado.current = {
          clave,
          linea: cambioEtapa ? null : anterior.linea,
          pedidaEn: Date.now(),
          fallos: anterior.clave === clave ? anterior.fallos + 1 : 1,
        };
        setVista({ clave, linea: guardado.current.linea, segundosPorMetro: ritmo.current });
      })
      .finally(() => {
        enCurso.current = false;
      });
  }, [api, viajeId, clave, lat, lng]);

  // La línea de otra etapa (o de otro viaje) nunca se dibuja: se muestra solo si es de esta.
  return vista.clave === clave
    ? { linea: vista.linea, segundosPorMetro: vista.segundosPorMetro }
    : SIN_RUTA;
}
