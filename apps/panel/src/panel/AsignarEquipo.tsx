import { useEffect, useMemo, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { Dialogo } from './SuperRezagados';
import './rezagados.css';

/**
 * C-ASIGNAR-EQUIPO (30 nov 2026, orden de Richard: conductores que se registraron antes de que existiera
 * la cuenta de su Gerente quedaron sueltos) — todos los países. La ventana «Asignar a un equipo»: busca
 * entre los equipos de Gerente de Zona de la ciudad del conductor (por el nombre del Gerente o del
 * equipo) y asigna a uno o a varios conductores marcados. Con uno solo que ya tiene equipo, también lo
 * cambia o lo saca. El servidor decide: solo equipos de Gerente de SU ciudad, auditoría de quién lo hizo
 * y el aviso al Gerente.
 */
const T = {
  es: {
    titulo: (n: number) =>
      n === 1 ? 'Asignar a un equipo' : `Asignar ${n} conductores a un equipo`,
    abrir: 'Asignar a un equipo',
    buscar: 'Buscar por Gerente de Zona o equipo',
    gerente: (n: string) => `Gerente de Zona: ${n}`,
    actual: (e: string) => `Ahora está en: ${e}`,
    sinOpciones: (c: string | null) =>
      c
        ? `Todavía no hay un equipo de Gerente de Zona en ${c}.`
        : 'Este conductor todavía no tiene ciudad. Elige su ciudad antes de asignarle un equipo.',
    sinCoincidencias: 'Ningún equipo coincide con esa búsqueda.',
    asignar: 'Asignar',
    sacar: 'Sacar del equipo',
    confirmarSacar: (e: string) => `¿Sacar a este conductor de «${e}»? Queda sin equipo.`,
    cerrar: 'Cerrar',
    listo: (e: string) => `Listo: ya es parte de «${e}».`,
    sacado: 'Listo: quedó sin equipo.',
    lote: (a: number, ya: number, otra: number) =>
      [
        `${a} ${a === 1 ? 'asignado' : 'asignados'}`,
        ya ? `${ya} ya ${ya === 1 ? 'estaba' : 'estaban'}` : '',
        otra ? `${otra} de otra ciudad, sin cambio` : '',
      ]
        .filter(Boolean)
        .join(' · ') + '.',
    sinConexion: 'Sin conexión. Revisa tu internet e intenta de nuevo.',
  },
  en: {
    titulo: (n: number) => (n === 1 ? 'Assign to a team' : `Assign ${n} drivers to a team`),
    abrir: 'Assign to a team',
    buscar: 'Search by Zone Manager or team',
    gerente: (n: string) => `Zone Manager: ${n}`,
    actual: (e: string) => `Now on: ${e}`,
    sinOpciones: (c: string | null) =>
      c
        ? `There is no Zone Manager team in ${c} yet.`
        : 'This driver has no city yet. Choose their city before assigning a team.',
    sinCoincidencias: 'No team matches that search.',
    asignar: 'Assign',
    sacar: 'Remove from team',
    confirmarSacar: (e: string) => `Remove this driver from “${e}”? They will have no team.`,
    cerrar: 'Close',
    listo: (e: string) => `Done: they are now on “${e}.”`,
    sacado: 'Done: they have no team now.',
    lote: (a: number, ya: number, otra: number) =>
      [
        `${a} assigned`,
        ya ? `${ya} already there` : '',
        otra ? `${otra} from another city, unchanged` : '',
      ]
        .filter(Boolean)
        .join(' · ') + '.',
    sinConexion: 'No connection. Check your internet and try again.',
  },
};

type Equipo = { id: string; nombre: string; lider: string };
type Vista = { ciudad: string | null; actual: Equipo | null; opciones: Equipo[] };

const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function textoAsignarEquipo(idioma: Idioma) {
  return enIdioma(T, idioma).abrir;
}

export function AsignarEquipo({
  ids,
  idioma,
  alCerrar,
  alCambiar,
}: {
  /** Uno (desde su ficha o su tarjeta) o varios conductores marcados de la MISMA ciudad. */
  ids: string[];
  idioma: Idioma;
  alCerrar: () => void;
  /** Después de asignar o sacar (para volver a leer la lista o la ficha). */
  alCambiar?: (texto: string) => void;
}) {
  const t = enIdioma(T, idioma);
  const [v, setV] = useState<Vista | null>(null);
  const [q, setQ] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const primero = ids[0] ?? '';
  const uno = ids.length === 1;

  useEffect(() => {
    if (!primero) return;
    pedir<Vista>('GET', `/datos/admin/repartidores/${encodeURIComponent(primero)}/equipo`)
      .then(setV)
      .catch((e: unknown) =>
        setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.sinConexion }),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primero]);

  const actual = uno ? (v?.actual ?? null) : null;
  const opciones = useMemo(() => {
    const lista = (Array.isArray(v?.opciones) ? v.opciones : []).filter((o) => o.id !== actual?.id);
    const b = normal(q.trim());
    return b
      ? lista.filter((o) => normal(o.nombre).includes(b) || normal(o.lider).includes(b))
      : lista;
  }, [v, q, actual]);

  async function asignar(e: Equipo) {
    setEnviando(true);
    setAviso(null);
    try {
      let texto: string;
      if (uno) {
        await pedir('POST', `/datos/admin/repartidores/${encodeURIComponent(primero)}/equipo`, {
          equipoId: e.id,
        });
        texto = t.listo(e.nombre);
      } else {
        const r = await pedir<{ resultados: { resultado: string }[] }>(
          'POST',
          '/datos/admin/repartidores/equipo/lote',
          { ids, equipoId: e.id },
        );
        const cuenta = (x: string) => r.resultados.filter((y) => y.resultado === x).length;
        texto = t.lote(
          cuenta('asignado'),
          cuenta('ya_estaba'),
          cuenta('otra_ciudad') + cuenta('no_es_conductor'),
        );
      }
      alCambiar?.(texto);
      alCerrar();
    } catch (x) {
      setAviso({ ok: false, texto: x instanceof ErrorApi ? x.message : t.sinConexion });
    } finally {
      setEnviando(false);
    }
  }

  async function sacar() {
    if (!actual || !window.confirm(t.confirmarSacar(actual.nombre))) return;
    setEnviando(true);
    setAviso(null);
    try {
      await pedir('DELETE', `/datos/admin/repartidores/${encodeURIComponent(primero)}/equipo`);
      alCambiar?.(t.sacado);
      alCerrar();
    } catch (x) {
      setAviso({ ok: false, texto: x instanceof ErrorApi ? x.message : t.sinConexion });
    } finally {
      setEnviando(false);
    }
  }

  const hayEquipos = (v?.opciones ?? []).some((o) => o.id !== actual?.id);
  return (
    <Dialogo titulo={t.titulo(ids.length)} alCerrar={alCerrar} testId="asignar-equipo">
      {actual ? (
        <p className="pista" data-testid="asignar-equipo-actual">
          {t.actual(`${actual.nombre} · ${t.gerente(actual.lider)}`)}
        </p>
      ) : null}
      {v && hayEquipos ? (
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t.buscar}
          aria-label={t.buscar}
          data-testid="asignar-equipo-buscar"
          autoFocus
        />
      ) : null}
      {v && !hayEquipos ? <p className="pista">{t.sinOpciones(v.ciudad)}</p> : null}
      {v && hayEquipos && opciones.length === 0 ? (
        <p className="pista">{t.sinCoincidencias}</p>
      ) : null}
      <ul className="asignar-equipo-lista">
        {opciones.map((o) => (
          <li key={o.id}>
            <div>
              <strong>{o.nombre}</strong>
              <br />
              <span className="pista">{t.gerente(o.lider)}</span>
            </div>
            <button
              type="button"
              className="boton chico"
              disabled={enviando}
              onClick={() => void asignar(o)}
              data-testid={`asignar-equipo-${o.id}`}
            >
              {t.asignar}
            </button>
          </li>
        ))}
      </ul>
      {aviso ? (
        <p role={aviso.ok ? 'status' : 'alert'} className={aviso.ok ? 'exito' : 'error'}>
          {aviso.texto}
        </p>
      ) : null}
      <div className="fila-acciones">
        {actual ? (
          <button
            type="button"
            className="boton secundario peligro"
            disabled={enviando}
            onClick={() => void sacar()}
            data-testid="asignar-equipo-sacar"
          >
            {t.sacar}
          </button>
        ) : null}
        <button type="button" className="boton secundario" onClick={alCerrar}>
          {t.cerrar}
        </button>
      </div>
    </Dialogo>
  );
}

const TL = {
  es: {
    filtro: 'Equipo',
    todos: 'Todos',
    sinEquipo: 'Sin equipo',
    columna: 'Equipo',
    elegir: (n: string) => `Marcar a ${n}`,
    elegirTodos: 'Marcar a todos los de esta página',
    lote: (n: number) => `Asignar ${n} a un equipo`,
    opciones: (n: string) => `Opciones de ${n}`,
  },
  en: {
    filtro: 'Team',
    todos: 'All',
    sinEquipo: 'No team',
    columna: 'Team',
    elegir: (n: string) => `Select ${n}`,
    elegirTodos: 'Select everyone on this page',
    lote: (n: number) => `Assign ${n} to a team`,
    opciones: (n: string) => `Options for ${n}`,
  },
};

/** Los textos de la lista (filtro, columna, casillas y lote) de C-ASIGNAR-EQUIPO. */
export function textosListaEquipo(idioma: Idioma) {
  return enIdioma(TL, idioma);
}

/** C-ASIGNAR-EQUIPO: el filtro «Equipo: Todos / Sin equipo» de la lista de conductores. */
export function FiltroEquipo({
  valor,
  cambiar,
  idioma,
}: {
  valor: string;
  cambiar: (v: string) => void;
  idioma: Idioma;
}) {
  const t = enIdioma(TL, idioma);
  return (
    <select
      value={valor}
      onChange={(e) => cambiar(e.target.value)}
      aria-label={t.filtro}
      data-testid="filtro-equipo"
    >
      <option value="">
        {t.filtro}: {t.todos}
      </option>
      <option value="sin_equipo">{t.sinEquipo}</option>
    </select>
  );
}
