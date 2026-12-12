import { useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  type Idioma,
  type OpcionLugar,
  type ZonaLugar,
  enIdioma,
  estadoDeCiudad,
  nombrePais,
  opcionesLugar,
  sumarReciente,
  textoBuscable,
} from '@tumbite/compartido';
import { SesionArmazon } from './armazon/Armazon';

/**
 * C-SELECTOR-CIUDAD-PANEL (30 nov 2026, orden de Richard por Gerencia, roadmap 0.47) — todos los
 * países. La pieza ÚNICA del panel para elegir una ciudad: País → Estado → Ciudad, cada uno un
 * desplegable con buscador, todo en una línea (en el celular baja de renglón). Con el atajo «Mis
 * ciudades» (las últimas que eligió esta persona en cualquier pantalla). En las pantallas que trabajan
 * sobre UNA ciudad recuerda la última elegida; en las listas con «Todas las ciudades» no la recuerda
 * (`recordar={false}`, C-FILTROS-AL-ENTRAR: quien entra a una lista ve a todos). Reemplaza las filas
 * de botones de ciudades: con muchas ciudades no cabían y escondían la que se buscaba.
 */
const T = {
  es: {
    pais: 'País',
    estado: 'Estado',
    ciudad: 'Ciudad',
    todos: 'Todos',
    todas: 'Todas',
    todasCiudades: 'Todas las ciudades',
    buscar: 'Buscar…',
    nada: 'No hay coincidencias.',
    mis: 'Mis ciudades',
    misVacio: 'Aquí aparecen las ciudades que elijas.',
    lugar: 'Elegir ciudad',
  },
  en: {
    pais: 'Country',
    estado: 'State',
    ciudad: 'City',
    todos: 'All',
    todas: 'All',
    todasCiudades: 'All cities',
    buscar: 'Search…',
    nada: 'No matches.',
    mis: 'My cities',
    misVacio: 'The cities you choose show up here.',
    lugar: 'Choose a city',
  },
};

const llaveUltima = (usuario: string, pantalla: string) => `divoox.ciudad.${usuario}.${pantalla}`;
const llaveMias = (usuario: string) => `divoox.misCiudades.${usuario}`;
function leer(llave: string): string | null {
  try {
    return window.localStorage.getItem(llave);
  } catch {
    return null; // navegador privado o almacenamiento bloqueado: se elige a mano
  }
}
function escribir(llave: string, valor: string) {
  try {
    window.localStorage.setItem(llave, valor);
  } catch {
    // Sin almacenamiento solo se pierde el recuerdo; la elección vale igual.
  }
}
function leerMias(usuario: string): string[] {
  try {
    const v: unknown = JSON.parse(leer(llaveMias(usuario)) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Un desplegable con buscador (combobox): se abre, se escribe y se elige con el mouse o el teclado. */
function Desplegable({
  etiqueta,
  opciones,
  valor,
  vacio,
  alElegir,
  t,
  testid,
}: {
  etiqueta: string;
  opciones: OpcionLugar[];
  valor: string | null;
  /** Texto de la opción «todos» (si la hay) */
  vacio: string | null;
  alElegir: (clave: string | null) => void;
  t: (typeof T)['es'];
  testid: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [activo, setActivo] = useState(0);
  const caja = useRef<HTMLDivElement>(null);
  const id = useId();
  const lista = useMemo(() => {
    const q = textoBuscable(texto);
    const todas: { clave: string | null; nombre: string }[] = [
      ...(vacio ? [{ clave: null, nombre: vacio }] : []),
      ...opciones,
    ];
    return q ? todas.filter((o) => textoBuscable(o.nombre).includes(q)) : todas;
  }, [opciones, texto, vacio]);
  const actual = opciones.find((o) => o.clave === valor)?.nombre ?? vacio ?? '—';

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, [abierto]);

  const elegir = (clave: string | null) => {
    alElegir(clave);
    setAbierto(false);
    setTexto('');
  };
  const teclas = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') setAbierto(false);
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActivo((a) => Math.min(a + 1, lista.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActivo((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const o = lista.at(activo);
      if (o) elegir(o.clave);
    }
  };

  return (
    <div className="selector-ciudad-campo" ref={caja}>
      <span className="selector-ciudad-etiqueta" id={`${id}-e`}>
        {etiqueta}
      </span>
      <button
        type="button"
        className="selector-ciudad-boton"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-labelledby={`${id}-e ${id}-v`}
        data-testid={testid}
        onClick={() => {
          setAbierto((a) => !a);
          setActivo(0);
        }}
      >
        <span id={`${id}-v`}>{actual}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {abierto ? (
        <div className="selector-ciudad-pop">
          <input
            type="search"
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-l`}
            aria-activedescendant={lista.length ? `${id}-o${activo}` : undefined}
            aria-label={`${etiqueta}: ${t.buscar}`}
            placeholder={t.buscar}
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setActivo(0);
            }}
            onKeyDown={teclas}
          />
          <ul role="listbox" id={`${id}-l`} aria-label={etiqueta}>
            {lista.length ? (
              lista.map((o, i) => (
                <li
                  key={o.clave ?? '·'}
                  id={`${id}-o${i}`}
                  role="option"
                  aria-selected={o.clave === valor}
                  className={i === activo ? 'activa' : undefined}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => elegir(o.clave)}
                >
                  {o.nombre}
                </li>
              ))
            ) : (
              <li className="selector-ciudad-nada">{t.nada}</li>
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export function SelectorCiudad({
  zonas,
  valor,
  alCambiar,
  idioma,
  pantalla,
  todas = false,
  recordar = !todas,
  alFiltrar,
}: {
  zonas: readonly ZonaLugar[];
  /** La ciudad elegida (su id), o null para «todas». */
  valor: string | null;
  alCambiar: (zonaId: string | null) => void;
  idioma: Idioma;
  /** Nombre de la pantalla: para recordar su última ciudad. */
  pantalla: string;
  /** Si se puede elegir «Todas las ciudades». */
  todas?: boolean;
  /** Recordar la última ciudad de esta pantalla (por defecto, solo donde no hay «todas»). */
  recordar?: boolean;
  /**
   * C-VERIFICACIONES-FLOTA: el país y el estado que se ven elegidos cuando NO hay ciudad («Venezuela ·
   * Bolívar · Todas las ciudades»), para que la pantalla filtre también por ellos. Con ciudad, nulos.
   */
  alFiltrar?: (f: { pais: string | null; estado: string | null }) => void;
}) {
  const t = enIdioma(T, idioma);
  const usuario = useContext(SesionArmazon).usuario?.id ?? 'sin-sesion';
  const elegida = zonas.find((z) => z.id === valor) ?? null;
  // País y estado: los de la ciudad elegida, salvo que la persona los cambie a mano (vale mientras
  // la ciudad sea la misma; al elegir otra ciudad, vuelven a ser los de esa ciudad).
  const [filtro, setFiltro] = useState<{
    pais: string | null;
    estado: string | null;
    para: string | null | undefined;
  }>({ pais: null, estado: null, para: undefined });
  const manual = filtro.para === valor;
  const pais = manual ? filtro.pais : (elegida?.pais ?? null);
  const estado = manual ? filtro.estado : elegida ? estadoDeCiudad(elegida, idioma).clave : null;
  const setPais = (p: string | null) => setFiltro({ pais: p, estado: null, para: valor });
  const setEstado = (e: string | null) => setFiltro({ pais, estado: e, para: valor });
  const [mias, setMias] = useState<string[]>(() => leerMias(usuario));
  const [misAbierto, setMisAbierto] = useState(false);

  // Al entrar, la última ciudad de esta pantalla (si sigue existiendo).
  const recordada = useRef(false);
  useEffect(() => {
    if (!recordar || recordada.current || !zonas.length) return;
    recordada.current = true;
    const ultima = leer(llaveUltima(usuario, pantalla));
    if (ultima && ultima !== valor && zonas.some((z) => z.id === ultima)) alCambiar(ultima);
  }, [recordar, zonas, usuario, pantalla, valor, alCambiar]);

  const op = opcionesLugar(zonas, { pais, estado }, idioma, (iso) => nombrePais(iso, idioma));

  const elegirCiudad = (id: string | null) => {
    if (id) {
      const nuevas = sumarReciente(mias, id);
      setMias(nuevas);
      escribir(llaveMias(usuario), JSON.stringify(nuevas));
      if (recordar) escribir(llaveUltima(usuario, pantalla), id);
    }
    alCambiar(id);
  };
  // Con un solo país o un solo estado, se elige solo.
  const unPais = op.paises.length === 1 ? (op.paises[0]?.clave ?? null) : null;
  const unEstado = op.estados.length === 1 ? (op.estados[0]?.clave ?? null) : null;
  // Lo que la persona eligió a mano sin ciudad. Con ciudad, la ciudad manda. El país o el estado que
  // se muestra solo porque es el único NO filtra: dejaría fuera a quien todavía no tiene ciudad.
  const paisVisto = valor ? null : pais;
  const estadoVisto = valor ? null : estado;
  useEffect(() => {
    alFiltrar?.({ pais: paisVisto, estado: estadoVisto });
  }, [alFiltrar, paisVisto, estadoVisto]);
  const misZonas = mias
    .map((id) => zonas.find((z) => z.id === id))
    .filter((z): z is ZonaLugar => Boolean(z));

  return (
    <div
      className="selector-ciudad"
      role="group"
      aria-label={t.lugar}
      data-testid="selector-ciudad"
    >
      <Desplegable
        etiqueta={t.pais}
        opciones={op.paises}
        valor={pais ?? unPais}
        vacio={unPais ? null : t.todos}
        alElegir={(p) => {
          setPais(p);
          // En una lista, cambiar de país suelta la ciudad; en una pantalla de una ciudad, la deja
          // hasta que se elija otra (nunca queda sin ciudad).
          if (todas && elegida && elegida.pais !== p) alCambiar(null);
        }}
        t={t}
        testid="selector-ciudad-pais"
      />
      <Desplegable
        etiqueta={t.estado}
        opciones={op.estados}
        valor={estado ?? unEstado}
        vacio={unEstado ? null : t.todos}
        alElegir={(e) => {
          setEstado(e);
          if (todas && elegida && estadoDeCiudad(elegida, idioma).clave !== e) alCambiar(null);
        }}
        t={t}
        testid="selector-ciudad-estado"
      />
      <Desplegable
        etiqueta={t.ciudad}
        opciones={op.ciudades}
        valor={valor}
        vacio={todas ? t.todasCiudades : null}
        alElegir={elegirCiudad}
        t={t}
        testid="selector-ciudad-ciudad"
      />
      <div className="selector-ciudad-campo">
        <span className="selector-ciudad-etiqueta" aria-hidden="true">
          &nbsp;
        </span>
        <button
          type="button"
          className="selector-ciudad-mis"
          aria-haspopup="menu"
          aria-expanded={misAbierto}
          data-testid="selector-ciudad-mis"
          onClick={() => setMisAbierto((a) => !a)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setMisAbierto(false);
          }}
        >
          ★ {t.mis}
        </button>
        {misAbierto ? (
          <div className="selector-ciudad-pop" role="menu" aria-label={t.mis}>
            {misZonas.length ? (
              misZonas.map((z) => (
                <button
                  key={z.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMisAbierto(false);
                    elegirCiudad(z.id);
                  }}
                >
                  {z.nombre} <small>· {estadoDeCiudad(z, idioma).nombre}</small>
                </button>
              ))
            ) : (
              <p className="selector-ciudad-nada">{t.misVacio}</p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Zonas que no traen `pais`: se saca de la primera parte de su id («VE-MER-ELVIGIA» → «VE»). */
export function zonasConPais<T extends { id: string; nombre: string; pais?: string }>(
  zonas: readonly T[],
): ZonaLugar[] {
  return zonas.map((z) => ({
    id: z.id,
    nombre: z.nombre,
    pais: z.pais ?? z.id.split('-')[0] ?? '',
  }));
}
