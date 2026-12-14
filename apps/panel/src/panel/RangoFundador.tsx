import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  TEXTOS_PANEL_RANGO_FUNDADOR,
  TOPE_FUNDADOR_MAXIMO,
  almacenNavegador,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { pedir } from './api';
import './rangoFundador.css';

/**
 * C-RANGO-FUNDADOR (14 dic 2026, Richard por Gerencia) — todos los países. «Conductores fundadores» en
 * el superadmin: por ciudad, el tope, cuántos fundadores hay y cuántos cupos quedan, con el campo para
 * editar el tope (solo el dueño; el servidor lo decide) y el registro de quién lo cambió. Bajar el tope
 * por debajo de los que ya lo tienen no le quita el rango a nadie: la fila lo explica.
 */
export type CiudadFundador = {
  zonaId: string;
  ciudad: string;
  pais: string | null;
  tope: number;
  fundadores: number;
  quedan: number;
  porEncima: number;
  porDefecto: boolean;
};
export type CambioTope = {
  id: string;
  zonaId: string;
  ciudad: string;
  antes: number;
  despues: number;
  porNombre: string;
  otorgados: number;
  en: string;
};
type Datos = { ciudades: CiudadFundador[]; cambios: CambioTope[]; dueno: boolean };

const numero = (n: number, idioma: Idioma) => n.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE');

export function RangoFundador({ idioma }: { idioma: Idioma }) {
  const t = idioma === 'en' ? TEXTOS_PANEL_RANGO_FUNDADOR.en : TEXTOS_PANEL_RANGO_FUNDADOR.es;
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  useEffect(() => {
    let vivo = true;
    pedir<Datos>('GET', '/datos/admin/rango-fundador')
      .then((d) => {
        if (vivo) setDatos(d);
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : t.error);
      });
    return () => {
      vivo = false;
    };
  }, [t.error]);

  async function guardar(c: CiudadFundador, tope: number) {
    setError('');
    setOk('');
    try {
      const d = await pedir<Datos & { cambio: { otorgados: number } }>(
        'PUT',
        `/datos/admin/rango-fundador/zonas/${encodeURIComponent(c.zonaId)}`,
        { tope },
      );
      setDatos(d);
      setOk(t.guardado(c.ciudad, d.cambio.otorgados));
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  return (
    <section className="super rango-fundador" data-testid="rango-fundador">
      <div className="avc-cabecera">
        <h1>{t.titulo}</h1>
        <AyudaAqui guia="founding-drivers" idioma={idioma} />
      </div>
      <p className="pista">{t.intro}</p>
      {datos && !datos.dueno ? <p className="pista">{t.soloDueno}</p> : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
      {datos && !datos.ciudades.length ? <p className="pista">{t.vacio}</p> : null}
      {datos?.ciudades.length ? (
        <div className="tabla-ancha">
          <table className="tabla" aria-label={t.titulo} data-testid="rango-fundador-tabla">
            <thead>
              <tr>
                <th scope="col">{t.ciudad}</th>
                <th scope="col">{t.fundadores}</th>
                <th scope="col">{t.quedan}</th>
                <th scope="col">{t.tope}</th>
              </tr>
            </thead>
            <tbody>
              {datos.ciudades.map((c) => (
                <FilaCiudad
                  key={`${c.zonaId}-${c.tope}`}
                  c={c}
                  idioma={idioma}
                  dueno={datos.dueno}
                  alGuardar={(tope) => guardar(c, tope)}
                  setError={setError}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {datos ? (
        <>
          <h2>{t.registro}</h2>
          {datos.cambios.length ? (
            <div className="tabla-ancha">
              <table
                className="tabla"
                aria-label={t.registro}
                data-testid="rango-fundador-registro"
              >
                <thead>
                  <tr>
                    <th scope="col">{t.fecha}</th>
                    <th scope="col">{t.ciudad}</th>
                    <th scope="col">{t.quien}</th>
                    <th scope="col">{t.tope}</th>
                    <th scope="col">{t.otorgados}</th>
                  </tr>
                </thead>
                <tbody>
                  {datos.cambios.map((x) => (
                    <tr key={x.id}>
                      <td>{x.en.slice(0, 16)}</td>
                      <td>{x.ciudad}</td>
                      <td>{x.porNombre || '—'}</td>
                      <td>{t.cambio(x.antes, x.despues)}</td>
                      <td>{numero(x.otorgados, idioma)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="pista">{t.sinCambios}</p>
          )}
        </>
      ) : null}
    </section>
  );
}

function FilaCiudad({
  c,
  idioma,
  dueno,
  alGuardar,
  setError,
}: {
  c: CiudadFundador;
  idioma: Idioma;
  dueno: boolean;
  alGuardar: (tope: number) => Promise<void>;
  setError: (s: string) => void;
}) {
  const t = idioma === 'en' ? TEXTOS_PANEL_RANGO_FUNDADOR.en : TEXTOS_PANEL_RANGO_FUNDADOR.es;
  // Lo escrito en el campo se guarda como borrador (formulariosConBorrador): si la página se cierra
  // antes de guardar, el tope que se estaba escribiendo vuelve.
  const b = useBorrador({
    formulario: `rango-fundador-${c.zonaId}`,
    cuenta: 'superadmin',
    inicial: { tope: String(c.tope) },
    almacen: almacenNavegador,
  });
  const valor = b.valores.tope;
  const [guardando, setGuardando] = useState(false);
  const cambiado = valor.trim() !== String(c.tope);
  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(valor.trim());
    if (!/^\d+$/.test(valor.trim()) || n > TOPE_FUNDADOR_MAXIMO) return setError(t.topeInvalido);
    if (!cambiado) return;
    setGuardando(true);
    await alGuardar(n);
    await b.limpiar();
    setGuardando(false);
  }
  return (
    <>
      <tr data-testid={`rango-fundador-${c.zonaId}`}>
        <th scope="row">
          {c.ciudad}
          {c.pais ? <span className="suave"> · {c.pais}</span> : null}
          {c.porDefecto ? <span className="rango-fundador-defecto">{t.porDefecto}</span> : null}
        </th>
        <td data-testid="rango-fundador-fundadores">{numero(c.fundadores, idioma)}</td>
        <td data-testid="rango-fundador-quedan">{numero(c.quedan, idioma)}</td>
        <td>
          <AvisoBorrador
            visible={dueno && b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          <form
            className="rango-fundador-tope pd-en-linea"
            noValidate
            onSubmit={(e) => void enviar(e)}
            aria-label={`${t.tope} · ${c.ciudad}`}
          >
            <input
              type="number"
              inputMode="numeric"
              min="0"
              max={TOPE_FUNDADOR_MAXIMO}
              step="1"
              value={valor}
              disabled={!dueno || guardando}
              aria-label={`${t.tope} · ${c.ciudad}`}
              data-testid="rango-fundador-campo"
              onChange={(e) => b.cambiar('tope', e.target.value)}
            />
            {dueno ? (
              <button type="submit" className="boton" disabled={guardando}>
                {guardando ? t.guardando : t.guardar}
              </button>
            ) : null}
          </form>
        </td>
      </tr>
      {c.porEncima > 0 ? (
        <tr className="rango-fundador-aviso">
          <td colSpan={4}>
            <p className="pista" data-testid="rango-fundador-por-encima">
              {t.porEncima(c.porEncima)}
            </p>
          </td>
        </tr>
      ) : null}
    </>
  );
}
