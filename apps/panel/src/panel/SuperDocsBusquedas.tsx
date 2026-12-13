import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';

/**
 * C-BUSCADOR-SIN-RESULTADO (12 dic 2026, orden de Richard) — todos los países. La pestaña «Búsquedas
 * en Docs» del buzón de Camila: lo que la gente escribió en el buscador de Docs y no encontró, lo más
 * buscado primero. Sirve para sumar la palabra al diccionario del buscador o escribir la guía que
 * falta. No trae datos de nadie: solo la palabra, el idioma y cuántas veces.
 * Lo que escribió la persona es DATO: se muestra como texto, nunca como HTML.
 */
const T = {
  es: {
    ayuda:
      'Lo que la gente escribió en el buscador de Docs y no encontró. Sirve para saber qué palabra o qué guía falta. Cuando la agregues, toca «Ya la atendí»: si la vuelven a buscar sin éxito, vuelve a salir aquí.',
    cargando: 'Cargando…',
    vacio: 'Nada pendiente: todo lo que se buscó en Docs encontró respuesta.',
    termino: 'Lo que buscaron',
    idioma: 'Idioma',
    veces: 'Veces',
    ultima: 'Última vez',
    atender: 'Ya la atendí',
    atendida: 'Listo, quedó marcada como atendida.',
    idiomas: { es: 'Español', en: 'Inglés' },
    lista: 'Búsquedas de Docs sin resultado',
    error: 'No pudimos cargar la lista. Vuelve a intentarlo.',
  },
  en: {
    ayuda:
      'What people typed in Docs search and didn’t find. It shows which word or guide is missing. Once you add it, tap “Handled”: if people search it again without luck, it comes back here.',
    cargando: 'Loading…',
    vacio: 'Nothing pending: every Docs search found an answer.',
    termino: 'What they searched',
    idioma: 'Language',
    veces: 'Times',
    ultima: 'Last time',
    atender: 'Handled',
    atendida: 'Done, marked as handled.',
    idiomas: { es: 'Spanish', en: 'English' },
    lista: 'Docs searches with no results',
    error: 'We couldn’t load the list. Please try again.',
  },
};

type Busqueda = { termino: string; idioma: 'es' | 'en'; veces: number; ultimaEn: string };

const RUTA = '/datos/admin/camila/docs-busquedas';

export function BusquedasDocs({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [lista, setLista] = useState<Busqueda[] | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [vuelta, setVuelta] = useState(0);
  const [enviando, setEnviando] = useState('');
  const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : t.error);
  useEffect(() => {
    let vivo = true;
    pedir<{ busquedas: Busqueda[] }>('GET', RUTA)
      .then((d) => vivo && setLista(d.busquedas))
      .catch((x: unknown) => vivo && setError(mensaje(x)));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vuelta]);
  async function atender(b: Busqueda) {
    setError('');
    setOk('');
    setEnviando(`${b.idioma}:${b.termino}`);
    try {
      await pedir('POST', `${RUTA}/atendida`, { termino: b.termino, idioma: b.idioma });
      setOk(t.atendida);
      setVuelta((n) => n + 1);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setEnviando('');
    }
  }
  // Las fechas de la base van en UTC sin zona («2026-12-12 14:05:00»).
  const fecha = (iso: string) => {
    const d = new Date(`${iso.replace(' ', 'T')}Z`);
    return Number.isNaN(d.getTime())
      ? iso
      : d.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', { day: 'numeric', month: 'short' });
  };
  return (
    <div data-testid="docs-busquedas">
      <p className="pista">{t.ayuda}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="exito" role="status">
          {ok}
        </p>
      ) : null}
      {!lista ? (
        error ? null : (
          <p className="pista">{t.cargando}</p>
        )
      ) : lista.length === 0 ? (
        <p className="pista" data-testid="docs-busquedas-vacio">
          {t.vacio}
        </p>
      ) : (
        <div className="tabla-ancha">
          <table className="tabla" aria-label={t.lista}>
            <thead>
              <tr>
                <th>{t.termino}</th>
                <th>{t.idioma}</th>
                <th>{t.veces}</th>
                <th>{t.ultima}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {lista.map((b) => (
                <tr key={`${b.idioma}:${b.termino}`}>
                  <td>
                    <strong>{b.termino}</strong>
                  </td>
                  <td>{t.idiomas[b.idioma]}</td>
                  <td>{b.veces}</td>
                  <td>{fecha(b.ultimaEn)}</td>
                  <td>
                    <button
                      type="button"
                      className="boton secundario"
                      disabled={enviando === `${b.idioma}:${b.termino}`}
                      onClick={() => void atender(b)}
                    >
                      {t.atender}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
