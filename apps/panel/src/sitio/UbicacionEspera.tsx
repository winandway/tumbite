import { useMemo, useState } from 'react';
import {
  type Idioma,
  type LugarCuenta,
  crearCatalogoLugares,
  enIdioma,
  estadoDelPais,
  lugarDeCoordenadas,
  soloLugar,
} from '@tumbite/compartido';
import { MapaGoogleBajoDemanda, elegirMapaWeb } from '@tumbite/compartido/src/mapaWebGoogle';
import { Icono } from './Icono';

/**
 * C-ESPERA-LUGAR-REAL (2 dic 2026, Richard por Gerencia: «la ciudad sale de su ubicación, con un
 * mapa») — Venezuela y Estados Unidos. «Usar mi ubicación» en la lista de espera: con el punto del
 * navegador se muestra la ciudad, el municipio y el estado reales del catálogo, con el punto en el
 * mapa. El servidor la vuelve a calcular con el mismo punto (no confía en lo que mande la página).
 * Sin permiso o fuera de los países con catálogo, la persona escribe su ciudad a mano.
 */
export type UbicacionElegida = { lat: number; lng: number; lugar: LugarCuenta | null };

const T = {
  es: {
    usar: 'Usar mi ubicación',
    buscando: 'Buscando tu ciudad…',
    tuCiudad: 'Tu ciudad',
    municipio: (m: string) => `Municipio ${m}`,
    sinPermiso:
      'No pudimos leer tu ubicación. Escribe tu ciudad o pueblo abajo (no solo el estado).',
    sinCiudad:
      'Leímos tu ubicación, pero no encontramos tu ciudad. Escribe tu ciudad o pueblo abajo.',
    cambiar: 'No es mi ciudad',
    mapa: 'Tu ubicación en el mapa',
  },
  en: {
    usar: 'Use my location',
    buscando: 'Finding your city…',
    tuCiudad: 'Your city',
    municipio: (m: string) => `${m}`,
    sinPermiso:
      'We couldn’t read your location. Type your city or town below (not just the state).',
    sinCiudad: 'We read your location but couldn’t find your city. Type your city or town below.',
    cambiar: 'That’s not my city',
    mapa: 'Your location on the map',
  },
};

export function UbicacionEspera({
  idioma,
  valor,
  cambiar,
}: {
  idioma: Idioma;
  valor: UbicacionElegida | null;
  cambiar: (u: UbicacionElegida | null) => void;
}) {
  const t = enIdioma(T, idioma);
  const [estado, setEstado] = useState<'libre' | 'buscando' | 'sin_permiso' | 'sin_ciudad'>(
    'libre',
  );
  const catalogo = useMemo(() => crearCatalogoLugares({ base: '' }), []);
  const llave = (import.meta.env.VITE_GOOGLE_MAPS_WEB_KEY as string | undefined) ?? '';
  const mapId = (import.meta.env.VITE_GOOGLE_MAPS_WEB_MAP_ID as string | undefined) ?? '';

  function usar() {
    if (!('geolocation' in navigator)) {
      setEstado('sin_permiso');
      return;
    }
    setEstado('buscando');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const { latitude: lat, longitude: lng } = p.coords;
        void lugarDeCoordenadas(catalogo, lat, lng)
          .catch(() => null)
          .then((l) => {
            const lugar = l ? soloLugar(l) : null;
            cambiar({ lat, lng, lugar });
            setEstado(lugar ? 'libre' : 'sin_ciudad');
          });
      },
      () => setEstado('sin_permiso'),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000 },
    );
  }

  if (valor?.lugar) {
    const e = estadoDelPais(valor.lugar.pais, valor.lugar.estado);
    return (
      <div className="ld-espera-ubicacion" data-testid="espera-ubicacion">
        <p className="ld-espera-ubicacion-ciudad">
          <Icono nombre="pin" tamano={18} />
          <span>
            <small>{t.tuCiudad}</small>
            <strong>
              {valor.lugar.ciudad}
              {e ? `, ${e.nombre}` : ''}
            </strong>
            {valor.lugar.municipio ? <small>{t.municipio(valor.lugar.municipio)}</small> : null}
          </span>
        </p>
        {elegirMapaWeb({ llave }) === 'google' ? (
          <MapaGoogleBajoDemanda
            llave={llave}
            mapId={mapId}
            idioma={idioma === 'en' ? 'en' : 'es'}
            centro={{ lat: valor.lat, lng: valor.lng }}
            zoom={12}
            alto={170}
            etiqueta={t.mapa}
            puntos={[{ id: 'yo', lat: valor.lat, lng: valor.lng, color: '#F20D20', radio: 8 }]}
            abierto
          />
        ) : null}
        <button type="button" className="enlace" onClick={() => cambiar(null)}>
          {t.cambiar}
        </button>
      </div>
    );
  }

  return (
    <div className="ld-espera-ubicacion">
      <button
        type="button"
        className="boton secundario ancho"
        onClick={usar}
        disabled={estado === 'buscando'}
        data-testid="espera-usar-ubicacion"
      >
        <Icono nombre="pin" tamano={18} /> {estado === 'buscando' ? t.buscando : t.usar}
      </button>
      {estado === 'sin_permiso' ? <p className="pista">{t.sinPermiso}</p> : null}
      {estado === 'sin_ciudad' ? <p className="pista">{t.sinCiudad}</p> : null}
    </div>
  );
}
