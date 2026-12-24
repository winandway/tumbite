import { useEffect, useRef, useState } from 'react';
import type { Idioma } from '@tumbite/compartido';
import './capturaRecarga.css';

export function CapturaRecarga({
  ruta,
  cargar,
  idioma,
  texto,
  miniatura = false,
}: {
  ruta: string;
  cargar: (ruta: string) => Promise<string>;
  idioma: Idioma;
  texto: string;
  miniatura?: boolean;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState(false);
  const [intento, setIntento] = useState(0);
  const [abierta, setAbierta] = useState(false);
  const activa = miniatura || abierta;
  const ingles = idioma === 'en';
  useEffect(() => {
    if (!activa) return;
    let vigente = true;

    void cargar(ruta)
      .then((u) => {
        if (vigente) setUrl(u);
      })
      .catch(() => {
        if (vigente) setError(true);
      });
    return () => {
      vigente = false;
    };
  }, [ruta, cargar, intento, activa]);
  function abrir() {
    const d = dialogo.current;
    if (!d) return;
    if (!miniatura) {
      setError(false);
      setUrl('');
    }
    setAbierta(true);
    if (d.showModal) d.showModal();
    else d.open = true;
  }
  function cerrar() {
    const d = dialogo.current;
    if (!d) return;
    if (d.close) d.close();
    else {
      d.open = false;
      setAbierta(false);
    }
  }
  const aviso = error ? (
    <div role="alert">
      {ingles ? 'Could not display the screenshot.' : 'No se pudo mostrar la captura.'}{' '}
      <button
        type="button"
        className="boton"
        onClick={() => {
          setError(false);
          setUrl('');
          setIntento((i) => i + 1);
        }}
      >
        {ingles ? 'Retry' : 'Reintentar'}
      </button>
    </div>
  ) : (
    <span role="status">{ingles ? 'Loading…' : 'Cargando…'}</span>
  );
  return (
    <>
      {miniatura && (error || !url) ? (
        !abierta && aviso
      ) : (
        <button
          type="button"
          className={miniatura ? 'agente-recarga-captura' : 'enlace'}
          onClick={abrir}
        >
          {miniatura && <img src={url} alt="" onError={() => setError(true)} />}
          <span>{texto}</span>
        </button>
      )}
      <dialog
        ref={dialogo}
        aria-label={texto}
        className="visor-recarga"
        onClose={() => setAbierta(false)}
      >
        <button type="button" className="boton secundario" onClick={cerrar}>
          {ingles ? 'Close' : 'Cerrar'}
        </button>
        {abierta &&
          (error || !url ? (
            aviso
          ) : (
            <div className="visor-recarga-foto">
              <img src={url} alt={texto} onError={() => setError(true)} />
            </div>
          ))}
      </dialog>
    </>
  );
}
