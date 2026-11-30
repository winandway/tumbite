import { useEffect, useId, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { ChuloGerente } from './ChuloGerente';
import { useZonas } from './equipo/Piezas';
import type { Zona } from './equipo/textos';
import { usePermisos } from './permisosPanel';
import { pedir } from './api';

/**
 * C-GERENTE-ZONA (30 nov 2026) — todos los países. Piezas que comparten la sección «Gerentes de Zona»
 * y las fichas de Verificaciones y de Repartidores:
 * - `SelectorZona`: las zonas con buscador; la que ya tiene Gerente se ve pero no se puede elegir
 *   («Esta zona ya tiene Gerente»), porque en cada zona manda UNO solo.
 * - `HacerGerente`: el botón de la ficha que nombra a la persona (`POST /admin/gerentes-zona`).
 * - `errorGerente`: los 409 del servidor (`zona_ocupada`, `ya_es_gerente`, `falta_acuerdo`) en
 *   palabras claras, nunca el código pelado.
 */
const T = {
  es: {
    buscar: 'Buscar zona',
    buscarPista: 'Escribe el nombre de la zona',
    ocupada: (n: string) => `Esta zona ya tiene Gerente: ${n}`,
    sinZonas: 'Ninguna zona con ese nombre.',
    hacer: 'Hacer Gerente de Zona',
    cargo: 'Gerente de Zona',
    nombrar: 'Nombrar Gerente de Zona',
    cancelar: 'Cancelar',
    elige: 'Elige la zona que va a dirigir. En cada zona manda un solo Gerente de Zona.',
    listo: (n: string, z: string) =>
      `Listo: ${n} ya es Gerente de Zona de ${z}. Le llegó el aviso con su código y su enlace.`,
    ver: 'Ver en Gerentes de Zona',
    errores: {
      zona_ocupada:
        'Esa zona ya tiene Gerente de Zona. Quítale primero el cargo en «Gerentes de Zona» o elige otra zona.',
      ya_es_gerente:
        'Esta persona ya tiene un cargo de Gerente de Zona. Búscala en «Gerentes de Zona».',
      falta_acuerdo:
        'Todavía no aceptó su acuerdo de Gerente de Zona en Divoox Driver. Sin el acuerdo no se le puede pagar.',
      sin_cuenta: 'Esa cuenta no existe.',
    } as Record<string, string>,
  },
  en: {
    buscar: 'Search zone',
    buscarPista: 'Type the zone’s name',
    ocupada: (n: string) => `This zone already has a Manager: ${n}`,
    sinZonas: 'No zone with that name.',
    hacer: 'Make Zone Manager',
    cargo: 'Zone Manager',
    nombrar: 'Appoint Zone Manager',
    cancelar: 'Cancel',
    elige: 'Choose the zone they will lead. Each zone has a single Zone Manager.',
    listo: (n: string, z: string) =>
      `Done: ${n} is now the Zone Manager of ${z}. They got the notice with their code and link.`,
    ver: 'View in Zone Managers',
    errores: {
      zona_ocupada:
        'That zone already has a Zone Manager. First remove their role in “Zone Managers” or choose another zone.',
      ya_es_gerente: 'This person already holds a Zone Manager role. Find them in “Zone Managers.”',
      falta_acuerdo:
        'They haven’t accepted their Zone Manager agreement in Divoox Driver yet. Without it they can’t be paid.',
      sin_cuenta: 'That account doesn’t exist.',
    } as Record<string, string>,
  },
};

/** Un error del servidor en palabras: los códigos conocidos con su explicación, lo demás tal cual. */
export function errorGerente(e: unknown, idioma: Idioma): string {
  const t = enIdioma(T, idioma);
  const errores = new Map(Object.entries(t.errores));
  if (e instanceof ErrorApi) {
    const codigo = typeof e.datos?.codigo === 'string' ? e.datos.codigo : e.message;
    const claro = errores.get(codigo);
    if (claro) return claro;
    if (e.estado === 404) return errores.get('sin_cuenta') ?? e.message;
    return e.message;
  }
  return e instanceof Error ? e.message : String(e);
}

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Las zonas con buscador. `ocupadas`: zona → nombre de su Gerente (no se puede elegir). */
export function SelectorZona({
  zonas,
  ocupadas,
  valor,
  cambiar,
  idioma,
}: {
  zonas: Zona[];
  ocupadas: Map<string, string>;
  valor: string;
  cambiar: (zonaId: string) => void;
  idioma: Idioma;
}) {
  const t = enIdioma(T, idioma);
  const [q, setQ] = useState('');
  const nombre = useId();
  const buscado = sinAcentos(q.trim());
  const visibles = zonas
    .filter((z) => !buscado || sinAcentos(`${z.nombre} ${z.id}`).includes(buscado))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
  return (
    <div className="gz-selector">
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label={t.buscar}
        placeholder={t.buscarPista}
      />
      {visibles.length === 0 ? (
        <p className="pista">{t.sinZonas}</p>
      ) : (
        <ul className="gz-zonas" role="radiogroup" aria-label={t.buscar}>
          {visibles.map((z) => {
            const de = ocupadas.get(z.id);
            return (
              <li key={z.id}>
                <label className={de ? 'gz-zona gz-zona-ocupada' : 'gz-zona'}>
                  <input
                    type="radio"
                    name={nombre}
                    value={z.id}
                    checked={valor === z.id}
                    disabled={Boolean(de)}
                    onChange={() => cambiar(z.id)}
                  />
                  <span>
                    <strong>{z.nombre}</strong>
                    {de ? <small>{t.ocupada(de)}</small> : null}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

type GerenteCorto = { id: string; nombre: string; zona: { id: string; nombre: string } };

/** Zona → nombre de su Gerente activo (de la misma lista que la sección). */
export function useOcupadas(activo: boolean): Map<string, string> {
  const [mapa, setMapa] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    pedir<{ gerentes: GerenteCorto[] }>('GET', '/datos/admin/gerentes-zona')
      .then((r) => {
        if (vivo) setMapa(new Map((r.gerentes ?? []).map((g) => [g.zona.id, g.nombre])));
      })
      .catch((e: unknown) => console.warn('gerentes: no se pudo leer quién dirige cada zona', e));
    return () => {
      vivo = false;
    };
  }, [activo]);
  return mapa;
}

/**
 * El botón de la ficha. Si ya es Gerente, la insignia y «Ver en Gerentes de Zona»; si no, «Hacer
 * Gerente de Zona» abre el selector de zona y nombra. Sin el permiso de editar conductores no se ve.
 */
export function HacerGerente({
  usuarioId,
  esGerente,
  base,
  idioma,
  alCambiar,
}: {
  usuarioId: string;
  esGerente?: boolean | null;
  base: string;
  idioma: Idioma;
  alCambiar?: () => void;
}) {
  const t = enIdioma(T, idioma);
  const puede = usePermisos().puedeVer('repartidores.editar');
  const [abierto, setAbierto] = useState(false);
  const [zona, setZona] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [listo, setListo] = useState('');
  const zonas = useZonas();
  const ocupadas = useOcupadas(abierto);
  if (esGerente || listo)
    return (
      <div className="gz-ficha" data-testid="ficha-gerente">
        {listo ? (
          <p className="texto-exito" role="status">
            {listo}
          </p>
        ) : null}
        <p className="gz-ficha-fila">
          <ChuloGerente si idioma={idioma} /> <strong>{t.cargo}</strong>
          <Enlace a={`${base}/zone-managers`} className="boton secundario chico">
            {t.ver}
          </Enlace>
        </p>
      </div>
    );
  if (!puede) return null;
  async function nombrar() {
    if (!zona) return;
    setEnviando(true);
    setError('');
    try {
      const r = await pedir<{ gerente: { nombre: string; zona: { nombre: string } } }>(
        'POST',
        '/datos/admin/gerentes-zona',
        { usuarioId, zonaId: zona },
      );
      setListo(t.listo(r.gerente.nombre, r.gerente.zona.nombre));
      alCambiar?.();
    } catch (e) {
      setError(errorGerente(e, idioma));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <div className="gz-ficha" data-testid="ficha-hacer-gerente">
      {abierto ? (
        <div className="tarjeta-form">
          <h2>{t.hacer}</h2>
          <p className="pista">{t.elige}</p>
          <SelectorZona
            zonas={zonas}
            ocupadas={ocupadas}
            valor={zona}
            cambiar={setZona}
            idioma={idioma}
          />
          {error ? (
            <p className="error-general" role="alert">
              {error}
            </p>
          ) : null}
          <div className="gz-acciones">
            <button
              type="button"
              className="boton"
              disabled={!zona || enviando}
              onClick={() => void nombrar()}
            >
              {t.nombrar}
            </button>
            <button type="button" className="boton secundario" onClick={() => setAbierto(false)}>
              {t.cancelar}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="boton secundario chico" onClick={() => setAbierto(true)}>
          {t.hacer}
        </button>
      )}
    </div>
  );
}
