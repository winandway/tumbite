import { useState } from 'react';
import { ErrorApi } from '@tumbite/compartido';

export type MedioSoporte = 'image' | 'audio' | 'video' | 'document';

/** Lo que una persona mandó por WhatsApp a soporte: se baja solo cuando alguien del equipo toca «Abrir». */
export function ArchivoSoporte({
  mensaje: m,
  en,
  ver,
}: {
  mensaje: { texto: string; medio?: MedioSoporte | null };
  en: boolean;
  /** Baja el archivo por la ruta de quien mira (el Gerente o el superadmin). */
  ver: () => Promise<string>;
}) {
  const [url, setUrl] = useState('');
  const [cargando, setCargando] = useState(false);
  const [fallo, setFallo] = useState<'temporal' | 'archivo' | null>(null);
  const tipo = m.medio;
  const ayuda = en
    ? 'Ask the sender to resend it or describe it in writing.'
    : 'Pide que lo reenvíen o que lo describan por escrito.';
  if (!tipo) {
    if (/^\((mandó |sent )/.test(m.texto))
      return (
        <small>
          {en ? 'Content unavailable.' : 'Contenido no disponible.'} {ayuda}
        </small>
      );
    return null;
  }
  const nombre = tipo === 'image' ? (en ? 'photo' : 'foto') : tipo === 'document' ? 'PDF' : tipo;
  async function abrir() {
    setCargando(true);
    setFallo(null);
    try {
      setUrl(await ver());
    } catch (e) {
      setFallo(
        e instanceof ErrorApi && e.estado < 500 && e.estado !== 429 ? 'archivo' : 'temporal',
      );
    } finally {
      setCargando(false);
    }
  }
  const error = () => {
    setFallo('archivo');
    setUrl('');
  };
  return (
    <div>
      {url ? (
        <>
          {tipo === 'image' ? (
            <img
              loading="lazy"
              decoding="async"
              alt={nombre}
              src={url}
              style={{ maxWidth: '100%' }}
              onError={error}
            />
          ) : tipo === 'audio' ? (
            <audio controls src={url} style={{ maxWidth: '100%' }} onError={error} />
          ) : tipo === 'video' ? (
            <video controls playsInline src={url} style={{ maxWidth: '100%' }} onError={error} />
          ) : (
            <a href={url} download="Divoox.pdf">
              {en ? 'Download PDF' : 'Descargar PDF'}
            </a>
          )}
          <button type="button" className="boton secundario" onClick={() => setUrl('')}>
            {en ? 'Close' : 'Cerrar'}
          </button>
        </>
      ) : (
        <button
          type="button"
          className="boton secundario"
          disabled={cargando}
          onClick={() => void abrir()}
        >
          {cargando ? '…' : (en ? 'Open ' : 'Abrir ') + nombre}
        </button>
      )}
      {fallo === 'temporal' && (
        <p role="alert">
          {en ? 'Try again in a few minutes.' : 'Intenta de nuevo en unos minutos.'}
        </p>
      )}
      {fallo === 'archivo' && (
        <p role="alert">
          {en
            ? 'Unable to open. Check the format and 5 MB limit.'
            : 'No se pudo abrir. Revisa el formato y el límite de 5 MB.'}{' '}
          {ayuda}
        </p>
      )}
    </div>
  );
}
