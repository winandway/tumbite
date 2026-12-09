import type { CSSProperties } from 'react';
import { Enlace } from '../Enlace';
import {
  REDES_SOCIALES,
  TEXTOS_REDES,
  enIdioma,
  textoPieza,
  videosEnSuIdioma,
  type Idioma,
} from '@tumbite/compartido';

/**
 * C-REDES-SOCIALES (29 nov 2026, orden de Richard): los cuatro íconos oficiales de las redes de
 * Divoox, de la lista única REDES_SOCIALES. En un solo color que combina con la marca y, al pasar el
 * ratón o el dedo, el color de cada red. Abren en una pestaña nueva (noopener) y cada uno se lee en
 * voz alta en el idioma de la página. Cada botón mide 44 × 44 como mínimo.
 */
export function IconosRedes({ idioma, claro = false }: { idioma: Idioma; claro?: boolean }) {
  const t = enIdioma(TEXTOS_REDES, idioma);
  const redes = REDES_SOCIALES.filter((r) => r.url);
  return (
    <ul className={claro ? 'redes redes-claro' : 'redes'}>
      {redes.map((red) => (
        <li key={red.id}>
          <a
            className={`red red-${red.id}`}
            href={red.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t.abrir(red.nombre)}
            title={red.nombre}
            style={{ '--red-color': red.color } as CSSProperties}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
              <path fill="currentColor" d={red.trazo} />
            </svg>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Bloque «Síguenos» del pie de todas las páginas. */
export function SiguenosPie({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(TEXTOS_REDES, idioma);
  return (
    <nav className="pie-redes" aria-label={t.siguenos}>
      <h3>{t.siguenos}</h3>
      <IconosRedes idioma={idioma} />
    </nav>
  );
}

/**
 * Franja discreta de la portada, arriba del pie: «Mira nuestros videos». C-CATALOGO-VIDEOS: debajo,
 * los tres videos más nuevos en el idioma de la página (del catálogo único).
 */
export function FranjaVideos({ idioma, ahora }: { idioma: Idioma; ahora?: Date }) {
  const t = enIdioma(TEXTOS_REDES, idioma);
  // C-FIN-BONO-12DIC: sin las piezas que prometen el regalo terminado.
  const ultimos = videosEnSuIdioma(idioma, ahora).slice(0, 3);
  return (
    <section className="franja-videos" aria-labelledby="franja-videos-titulo">
      <div>
        <h2 id="franja-videos-titulo">{t.videos}</h2>
        <p>{t.videosTexto}</p>
        {ultimos.length > 0 && (
          <ul className="franja-videos-lista">
            {ultimos.map((v) => (
              <li key={v.id}>
                <Enlace a={`/docs/marketing/${v.id}`}>{textoPieza(v, idioma).titulo}</Enlace>
              </li>
            ))}
            <li>
              <Enlace a="/docs/marketing">
                {idioma === 'en' ? 'All videos and tutorials →' : 'Todos los videos y tutoriales →'}
              </Enlace>
            </li>
          </ul>
        )}
      </div>
      <IconosRedes idioma={idioma} claro />
    </section>
  );
}
