import { useEffect, useRef, useState } from 'react';
import type { Idioma } from '@tumbite/compartido';

/**
 * C-TUTORIALES-VIDEO (13 dic 2026) — todos los países. El video del tutorial arriba de su guía del
 * «Manual de arranque»: el mismo que abre el banner de la app. Vertical, con su carátula y sin
 * bajarlo entero hasta que se toca (preload «none»). Si todavía no hay video en este idioma, o no
 * hay señal, no se dibuja nada: la guía sigue completa con sus pasos y sus capturas.
 * Cuenta una vez al empezar y una vez al terminar.
 */
type Video = { url: string; portada: string; segundos: number };

export function VideoTutorial({ id, idioma }: { id: string; idioma: Idioma }) {
  const [video, setVideo] = useState<Video | null>(null);
  const contado = useRef({ abrio: false, termino: false });

  useEffect(() => {
    let vivo = true;
    fetch(`/datos/tutoriales/${encodeURIComponent(id)}?idioma=${idioma}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { tutorial?: { video?: Video | null } } | null) => {
        if (vivo) setVideo(d?.tutorial?.video ?? null);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [id, idioma]);

  const contar = (evento: 'abrio' | 'termino') => {
    if (evento === 'abrio' ? contado.current.abrio : contado.current.termino) return;
    contado.current = { ...contado.current, [evento]: true };
    void fetch(`/datos/tutoriales/${encodeURIComponent(id)}/evento`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ evento, idioma }),
    }).catch(() => undefined);
  };

  if (!video) return null;
  return (
    <figure className="docs-tutorial-video" id="video" data-testid="video-tutorial">
      <video
        src={video.url}
        poster={video.portada || undefined}
        controls
        playsInline
        preload="none"
        onPlay={() => contar('abrio')}
        onEnded={() => contar('termino')}
        aria-label={idioma === 'en' ? 'Tutorial video' : 'Video del tutorial'}
      />
      <figcaption>
        {idioma === 'en'
          ? `Watch it in ${video.segundos} seconds, then follow the steps below.`
          : `Míralo en ${video.segundos} segundos y después sigue los pasos de abajo.`}
      </figcaption>
    </figure>
  );
}
