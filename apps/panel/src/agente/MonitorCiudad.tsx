import { useState, useEffect } from 'react';
import type { Idioma } from '@tumbite/compartido';
import { pedir } from '../panel/api';
import { MapaFicha } from '../panel/FichaPiezas';

type Datos = {
  zona: string;
  curso: number;
  total: number;
  puntos: { lat: number; lng: number }[];
  limitado: boolean;
};
function Herramienta({ mapa, idioma }: { mapa: boolean; idioma: Idioma }) {
  const es = idioma === 'es';
  const [abierto, abrir] = useState(false);
  const [datos, poner] = useState<Datos | null>(null);
  const [fallo, error] = useState(false);
  useEffect(() => {
    if (!abierto) return;
    let turno = 0;
    let timer: number | undefined;
    async function leer() {
      const id = ++turno;
      window.clearTimeout(timer);
      if (document.hidden) {
        poner(null);
        return;
      }
      try {
        const d = await pedir<Datos>(
          'GET',
          '/datos/agent/city-monitor?vista=' + (mapa ? 'mapa' : 'viajes'),
        );
        if (id === turno) {
          poner(d);
          error(false);
        }
      } catch {
        if (id === turno) {
          poner(null);
          error(true);
        }
      }
      if (id === turno) timer = window.setTimeout(() => void leer(), 30000);
    }
    const actualizar = () => void leer();
    actualizar();
    document.addEventListener('visibilitychange', actualizar);
    return () => {
      turno++;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', actualizar);
    };
  }, [abierto, mapa]);
  const titulo = mapa
    ? es
      ? 'Mapa de conductores'
      : 'Driver map'
    : es
      ? 'Carreras activas'
      : 'Active rides';
  return (
    <details
      className="agente-op-seccion"
      onToggle={(e) => {
        abrir(e.currentTarget.open);
        poner(null);
        error(false);
      }}
    >
      <summary>{titulo}</summary>
      {abierto &&
        (!datos ? (
          <p>
            {fallo
              ? es
                ? 'Sin datos. Reintentando…'
                : 'Unavailable. Retrying…'
              : es
                ? 'Actualizando…'
                : 'Updating…'}
          </p>
        ) : (
          <>
            <p>
              {datos.zona} · {es ? 'Actualización cada 30 s' : 'Updates every 30 s'}
            </p>
            {mapa ? (
              <>
                <p>
                  {datos.puntos.length}
                  {datos.limitado ? '+' : ''} ·{' '}
                  {es
                    ? 'GPS de hasta 60 s · posiciones aproximadas'
                    : 'GPS up to 60 s old · approximate locations'}
                </p>
                {datos.puntos.length > 0 &&
                  (import.meta.env.VITE_GOOGLE_MAPS_WEB_KEY ? (
                    <MapaFicha
                      idioma={idioma}
                      etiqueta={titulo}
                      enVivo
                      zoom={12}
                      puntos={datos.puntos.map((p, i) => ({
                        ...p,
                        id: String(i),
                        color: '#F20D20',
                        isotipo: true,
                        etiqueta: es ? 'Conductor' : 'Driver',
                      }))}
                    />
                  ) : (
                    <p>{es ? 'Mapa no disponible' : 'Map unavailable'}</p>
                  ))}
              </>
            ) : (
              <p>
                <strong>{datos.curso}</strong> {es ? 'en curso' : 'in progress'} ·{' '}
                {datos.total - datos.curso} {es ? 'asignadas' : 'assigned'}
              </p>
            )}
          </>
        ))}
    </details>
  );
}
export function MonitorCiudad({
  idioma,
  viajes,
  mapa,
}: {
  idioma: Idioma;
  viajes: boolean;
  mapa: boolean;
}) {
  return (
    <>
      {viajes && <Herramienta key="viajes" idioma={idioma} mapa={false} />}
      {mapa && <Herramienta key="mapa" idioma={idioma} mapa />}
    </>
  );
}
