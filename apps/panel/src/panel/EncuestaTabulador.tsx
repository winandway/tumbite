import { useCallback, useEffect, useState } from 'react';
import { type Idioma, enIdioma, montoATexto } from '@tumbite/compartido';
import { api } from './api';

/**
 * C-TABULADOR-ENCUESTA (5 dic 2026, Richard: «el Gerente pone los precios, su equipo vota y él aprueba;
 * cuando él aprueba, sale en los precios nuestros»). Dentro de la cuenta del Gerente: arma la lista con
 * sus precios, crea el enlace de la encuesta para su equipo, ve cuántos votaron a favor y en contra de
 * cada recorrido y aprueba. Lo aprobado se cobra en la app al momento.
 */
type FilaBorrador = {
  lugar: string;
  grupo: string | null;
  moto: number | null;
  carro: number | null;
  lat: number | null;
  lng: number | null;
};
type FilaEncuesta = {
  id: string;
  lugar: string;
  grupo: string | null;
  moto: number | null;
  carro: number | null;
  punto: { lat: number; lng: number } | null;
  aplicada: boolean;
  aFavor: number;
  enContra: number;
  votos: number;
  sugierenMoto: number | null;
  sugierenCarro: number | null;
  votantes: {
    nombre: string;
    telefono: string;
    deAcuerdo: boolean;
    sugeridoMoto: number | null;
    sugeridoCarro: number | null;
  }[];
};
type Encuesta = {
  encuesta: { id: string; token: string; titulo: string | null; estado: string; enlace: string };
  filas: FilaEncuesta[];
};

const T = {
  es: {
    titulo: 'Encuesta a mi equipo',
    detalle:
      'Crea la encuesta con tus precios. Tu equipo entra con el enlace y solo vota: nadie puede cambiar un precio. Cuando tú apruebas, el precio rige en la app.',
    crear: 'Crear la encuesta con estos precios',
    creando: 'Creando…',
    volver: 'Volver a crear otra encuesta',
    enlaceEquipo: 'Enlace para tu equipo (encuesta)',
    copiar: 'Copiar',
    copiado: 'Copiado',
    enlacePanel: 'Tú ves los votos y apruebas aquí, en esta misma pantalla.',
    votos: 'Votos',
    aFavor: 'a favor',
    enContra: 'en contra',
    sugieren: 'Sugieren',
    aprobar: 'Aprobar',
    aprobarTodo: 'Aprobar todos los precios',
    aprobando: 'Aprobando…',
    aprobado: 'Aprobado',
    aprobadas: 'Quedaron {n} recorridos aprobados y cobrándose en la app.',
    sinPunto: '{n} no tienen punto en el mapa: diles al equipo que los ubique.',
    verVotantes: 'Ver quiénes votaron',
    nadie: 'Todavía nadie ha votado.',
    pendiente: 'Esperando los votos de tu equipo.',
    error: 'No se pudo cargar. Revisa tu conexión e inténtalo otra vez.',
    faltaPlata: 'El precio tiene que ser mayor que cero.',
    sinFilas: 'Tu ciudad no tiene recorridos todavía. Agrégalos en el buscador de arriba.',
    cerrada: 'Cerrada',
    abierta: 'Abierta',
    estructura: 'Sector',
  },
  en: {
    titulo: 'Survey to my team',
    detalle:
      'Create the survey with your prices. Your team opens the link and only votes: nobody can change a price. When you approve, the price applies in the app.',
    crear: 'Create the survey with these prices',
    creando: 'Creating…',
    volver: 'Create another survey',
    enlaceEquipo: 'Link for your team (survey)',
    copiar: 'Copy',
    copiado: 'Copied',
    enlacePanel: 'You see the votes and approve right here, on this screen.',
    votos: 'Votes',
    aFavor: 'for',
    enContra: 'against',
    sugieren: 'They suggest',
    aprobar: 'Approve',
    aprobarTodo: 'Approve all prices',
    aprobando: 'Approving…',
    aprobado: 'Approved',
    aprobadas: '{n} routes were approved and are being charged in the app.',
    sinPunto: '{n} have no map point: ask your team to place them.',
    verVotantes: 'See who voted',
    nadie: 'Nobody has voted yet.',
    pendiente: 'Waiting for your team votes.',
    error: 'Could not load. Check your connection and try again.',
    faltaPlata: 'The price must be greater than zero.',
    sinFilas: 'Your city has no routes yet. Add them with the search above.',
    cerrada: 'Closed',
    abierta: 'Open',
    estructura: 'Area',
  },
};

const aTexto = (n: number | null) => (n == null ? '' : (n / 100).toFixed(2));
const aCentavos = (x: string) => {
  const n = Number(String(x).replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
};

export function EncuestaTabulador({
  zonaId,
  moneda,
  idioma,
  alAprobar,
}: {
  zonaId: string;
  moneda: string;
  idioma: Idioma;
  alAprobar: () => void;
}) {
  const t = enIdioma(T, idioma);
  const [borrador, setBorrador] = useState<FilaBorrador[] | null>(null);
  const [precios, setPrecios] = useState<Record<string, { moto: string; carro: string }>>({});
  const [encuesta, setEncuesta] = useState<Encuesta | null>(null);
  const [cargando, setCargando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [creando, setCreando] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const lista = await api.pedir<{ encuestas: { id: string }[] }>(
        'GET',
        '/datos/gerente-zona/tabulador/encuestas',
      );
      const ultima = lista.encuestas[0];
      if (ultima) {
        const d = await api.pedir<Encuesta>(
          'GET',
          `/datos/gerente-zona/tabulador/encuestas/${ultima.id}`,
        );
        setEncuesta(d);
        setBorrador(null);
      } else {
        setEncuesta(null);
        const b = await api.pedir<{ filas: FilaBorrador[] }>(
          'GET',
          `/datos/gerente-zona/tabulador/borrador?zona=${encodeURIComponent(zonaId)}`,
        );
        setBorrador(b.filas);
        const p: Record<string, { moto: string; carro: string }> = {};
        for (const f of b.filas) p[f.lugar] = { moto: aTexto(f.moto), carro: aTexto(f.carro) };
        setPrecios(p);
      }
    } catch (x) {
      setError(x instanceof Error ? x.message : t.error);
    } finally {
      setCargando(false);
    }
  }, [zonaId, t.error]);

  useEffect(() => {
    // Fuera del cuerpo del efecto: la carga es asíncrona y no encadena renders (regla de React).
    const id = setTimeout(() => void cargar(), 0);
    return () => clearTimeout(id);
  }, [cargar]);

  /** Abre otra vez la lista para armar una encuesta nueva (por ejemplo, con precios cambiados). */
  async function nueva() {
    setEncuesta(null);
    setAviso('');
    setError('');
    setCargando(true);
    try {
      const b = await api.pedir<{ filas: FilaBorrador[] }>(
        'GET',
        `/datos/gerente-zona/tabulador/borrador?zona=${encodeURIComponent(zonaId)}`,
      );
      setBorrador(b.filas);
      const p: Record<string, { moto: string; carro: string }> = {};
      for (const f of b.filas) p[f.lugar] = { moto: aTexto(f.moto), carro: aTexto(f.carro) };
      setPrecios(p);
    } catch (x) {
      setError(x instanceof Error ? x.message : t.error);
    } finally {
      setCargando(false);
    }
  }

  async function crear() {
    if (!borrador) return;
    // La lista que ve el Gerente es la que va a la encuesta: sus precios, tal como los deja aquí.
    const filas = borrador
      .map((f) => ({
        ...f,
        moto: aCentavos(precios[f.lugar]?.moto ?? ''),
        carro: aCentavos(precios[f.lugar]?.carro ?? ''),
      }))
      .filter((f) => f.moto || f.carro);
    if (!filas.length) {
      setAviso(t.faltaPlata);
      return;
    }
    setCreando(true);
    setError('');
    try {
      await api.pedir('POST', '/datos/gerente-zona/tabulador/encuestas', { zona: zonaId, filas });
      await cargar();
    } catch (x) {
      setError(x instanceof Error ? x.message : t.error);
    } finally {
      setCreando(false);
    }
  }

  async function aprobar(ids?: string[]) {
    if (!encuesta) return;
    setCargando(true);
    setError('');
    try {
      const r = await api.pedir<{ aplicadas: number; sinPunto: number }>(
        'POST',
        `/datos/gerente-zona/tabulador/encuestas/${encuesta.encuesta.id}/aprobar`,
        ids ? { filas: ids } : {},
      );
      setAviso(t.aprobadas.replace('{n}', String(r.aplicadas)));
      if (r.sinPunto) setError(t.sinPunto.replace('{n}', String(r.sinPunto)));
      await cargar();
      alAprobar();
    } catch (x) {
      setError(x instanceof Error ? x.message : t.error);
    } finally {
      setCargando(false);
    }
  }

  const enlace = (() => {
    if (!encuesta || typeof window === 'undefined') return '';
    const origen =
      window.location.origin + (window.location.pathname.startsWith('/es') ? '/es' : '');
    return origen + '/precios/encuesta/' + encuesta.encuesta.token;
  })();

  const precio = (n: number | null) => (n == null ? '—' : montoATexto(n, moneda));

  if (cargando && !encuesta && !borrador) return <p>{t.titulo}…</p>;

  return (
    <section data-testid="encuesta-tabulador" style={{ marginTop: 28 }}>
      <h2>{t.titulo}</h2>
      <p className="pd-detalle">{t.detalle}</p>
      {error ? <p role="alert">{error}</p> : null}
      {aviso ? (
        <p role="status" className="exito">
          {aviso}
        </p>
      ) : null}

      {encuesta ? (
        <>
          <div className="tarjeta-form">
            <p style={{ margin: 0 }}>{t.enlaceEquipo}</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              <input readOnly value={enlace} style={{ flex: '1 1 260px' }} />
              <button
                type="button"
                className="boton secundario"
                onClick={() => {
                  void navigator.clipboard?.writeText(enlace);
                  setCopiado(true);
                }}
              >
                {copiado ? t.copiado : t.copiar}
              </button>
            </div>
            <p style={{ margin: '8px 0 0', color: '#555', fontSize: 14 }}>{t.enlacePanel}</p>
          </div>

          <p style={{ marginTop: 14 }}>
            <b>{encuesta.filas.reduce((n, f) => n + f.votos, 0)}</b> {t.votos} ·{' '}
            {encuesta.encuesta.estado === 'abierta' ? t.abierta : t.cerrada}
          </p>

          {encuesta.filas.length && encuesta.filas.every((f) => f.aplicada) ? (
            <p className="exito">{t.aprobado}</p>
          ) : (
            <button
              type="button"
              className="boton"
              disabled={cargando}
              onClick={() => void aprobar()}
              style={{ marginTop: 4 }}
            >
              {cargando ? t.aprobando : t.aprobarTodo}
            </button>
          )}

          <ul className="tabulador-lista" style={{ marginTop: 14 }}>
            {encuesta.filas.map((f) => (
              <li key={f.id} style={{ display: 'block', paddingTop: 10, paddingBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span>
                    <b>{f.lugar}</b>
                    <small>
                      {' '}
                      · Moto {precio(f.moto)} · Carro {precio(f.carro)}
                    </small>
                  </span>
                  <span
                    className={`insignia ${f.aplicada ? 'insignia-aprobado' : 'insignia-pendiente'}`}
                  >
                    {f.aplicada ? t.aprobado : t.pendiente}
                  </span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    marginTop: 6,
                    flexWrap: 'wrap',
                    fontSize: 14,
                    color: '#444',
                  }}
                >
                  <span>
                    {f.votos ? (
                      <>
                        {f.aFavor} {t.aFavor} · {f.enContra} {t.enContra}
                        {f.enContra && (f.sugierenMoto || f.sugierenCarro) ? (
                          <>
                            {' '}
                            · {t.sugieren} Moto {precio(f.sugierenMoto)} · Carro{' '}
                            {precio(f.sugierenCarro)}
                          </>
                        ) : null}
                      </>
                    ) : (
                      t.nadie
                    )}
                  </span>
                  {!f.aplicada ? (
                    <button
                      type="button"
                      className="boton secundario"
                      disabled={cargando}
                      onClick={() => void aprobar([f.id])}
                    >
                      {t.aprobar}
                    </button>
                  ) : null}
                </div>
                {f.votos ? (
                  <details style={{ marginTop: 6, fontSize: 13, color: '#555' }}>
                    <summary>{t.verVotantes}</summary>
                    <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                      {f.votantes.map((v) => (
                        <li key={`${v.telefono}-${v.nombre}`}>
                          {v.nombre} · {v.telefono} ·{' '}
                          {v.deAcuerdo
                            ? t.aFavor
                            : `${t.enContra} (Moto ${precio(v.sugeridoMoto)}, Carro ${precio(v.sugeridoCarro)})`}
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
          <button type="button" className="boton secundario" onClick={() => void nueva()}>
            {t.volver}
          </button>
        </>
      ) : borrador ? (
        <>
          {!borrador.length ? <p>{t.sinFilas}</p> : null}
          {borrador.length ? (
            <>
              <div className="tarjeta-form" style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'left', padding: '6px 4px' }}>{t.estructura}</th>
                      <th style={{ padding: '6px 4px' }}>Moto</th>
                      <th style={{ padding: '6px 4px' }}>Carro</th>
                    </tr>
                  </thead>
                  <tbody>
                    {borrador.map((f) => (
                      <tr key={f.lugar}>
                        <td style={{ padding: '4px' }}>{f.lugar}</td>
                        <td style={{ padding: '4px' }}>
                          <input
                            inputMode="decimal"
                            aria-label={`Moto ${f.lugar}`}
                            value={precios[f.lugar]?.moto ?? ''}
                            onChange={(e) =>
                              setPrecios((o) => ({
                                ...o,
                                [f.lugar]: {
                                  ...(o[f.lugar] ?? { moto: '', carro: '' }),
                                  moto: e.target.value,
                                },
                              }))
                            }
                            style={{ width: 80 }}
                          />
                        </td>
                        <td style={{ padding: '4px' }}>
                          <input
                            inputMode="decimal"
                            aria-label={`Carro ${f.lugar}`}
                            value={precios[f.lugar]?.carro ?? ''}
                            onChange={(e) =>
                              setPrecios((o) => ({
                                ...o,
                                [f.lugar]: {
                                  ...(o[f.lugar] ?? { moto: '', carro: '' }),
                                  carro: e.target.value,
                                },
                              }))
                            }
                            style={{ width: 80 }}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                type="button"
                className="boton"
                disabled={creando}
                onClick={() => void crear()}
                style={{ marginTop: 12 }}
              >
                {creando ? t.creando : t.crear}
              </button>
            </>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
