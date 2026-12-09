import { useEffect, useState } from 'react';
import { type FilaPenetracion, type Idioma, ESTADOS_VE, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';

/**
 * C-CIUDADES-MUNICIPIOS (8 dic 2026, orden de Richard) — Venezuela. El filtro «Dónde vive» de
 * Verificaciones: Estado y, si ese estado tiene ciudades en el catálogo, «Ciudad · municipio». El
 * servidor cuenta a cada persona en la misma ciudad que la tabla de penetración (por su municipio).
 * Arranca con lo que trae la dirección (`?ciudad=` o `?lugarEstado=`): así «Ciudades y municipios»
 * abre Verificaciones ya filtrado por la ciudad que se tocó.
 */
export type LugarFiltro = { estado: string; ciudad: string };

export function lugarDeLaDireccion(busqueda: string = window.location.search): LugarFiltro {
  const p = new URLSearchParams(busqueda);
  const ciudad = (p.get('ciudad') ?? '').slice(0, 120);
  // VE-D-girardot-maracay → estado D.
  const deCiudad = /^VE-([A-Z]{1,3})-/.exec(ciudad)?.[1] ?? '';
  const estado = (p.get('lugarEstado') ?? deCiudad).toUpperCase().slice(0, 3);
  return { estado, ciudad };
}

/** Lo que va en la consulta de la bandeja. */
export function parametrosLugar(l: LugarFiltro, p: URLSearchParams) {
  if (l.ciudad) p.set('ciudad', l.ciudad);
  else if (l.estado) {
    p.set('lugarPais', 'VE');
    p.set('lugarEstado', l.estado);
  }
}

const T = {
  es: {
    estado: 'Dónde vive',
    todos: 'Todos los estados',
    ciudad: 'Ciudad',
    todas: 'Todas las ciudades',
  },
  en: { estado: 'Where they live', todos: 'All states', ciudad: 'City', todas: 'All cities' },
};

export function FiltroLugarVerificaciones({
  valor,
  alCambiar,
  idioma,
}: {
  valor: LugarFiltro;
  alCambiar: (l: LugarFiltro) => void;
  idioma: Idioma;
}) {
  const t = enIdioma(T, idioma);
  // Las ciudades se guardan con el estado al que pertenecen: si cambia el estado, se ven vacías
  // hasta que llegan las suyas (sin borrar el estado dentro del efecto).
  const [cargadas, setCargadas] = useState<{ estado: string; ciudades: FilaPenetracion[] }>({
    estado: '',
    ciudades: [],
  });
  const ciudades = valor.estado && cargadas.estado === valor.estado ? cargadas.ciudades : [];
  useEffect(() => {
    let vivo = true;
    if (!valor.estado) return;
    const de = valor.estado;
    pedir<{ ciudades: FilaPenetracion[] }>(
      'GET',
      `/datos/admin/ciudades-catalogo?solo=lista&estado=${encodeURIComponent(de)}`,
    )
      .then(
        (r) =>
          vivo &&
          setCargadas({ estado: de, ciudades: Array.isArray(r.ciudades) ? r.ciudades : [] }),
      )
      // Sin catálogo (o sin permiso), el filtro sigue por estado: nunca rompe la bandeja.
      .catch(() => vivo && setCargadas({ estado: de, ciudades: [] }));
    return () => {
      vivo = false;
    };
  }, [valor.estado]);
  return (
    <>
      <label className="filtro-lugar">
        <span className="solo-lector">{t.estado}</span>
        <select
          value={valor.estado}
          onChange={(e) => alCambiar({ estado: e.target.value, ciudad: '' })}
          aria-label={t.estado}
          data-testid="kyc-lugar-estado"
        >
          <option value="">{`${t.estado}: ${t.todos}`}</option>
          {ESTADOS_VE.map((e) => (
            <option key={e.codigo} value={e.codigo}>
              {e.nombre}
            </option>
          ))}
        </select>
      </label>
      {ciudades.length ? (
        <label className="filtro-lugar">
          <span className="solo-lector">{t.ciudad}</span>
          <select
            value={valor.ciudad}
            onChange={(e) => alCambiar({ estado: valor.estado, ciudad: e.target.value })}
            aria-label={t.ciudad}
            data-testid="kyc-lugar-ciudad"
          >
            <option value="">{t.todas}</option>
            {ciudades.map((c) => (
              <option key={c.id} value={c.id}>
                {`${c.ciudad} · ${c.municipio}`}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </>
  );
}
