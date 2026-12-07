import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import {
  type Idioma,
  type VideoPublicado,
  VIDEOS_PUBLICADOS,
  videosVigentes,
  enIdioma,
  idYoutube,
  miniaturaDe,
  paginaDePieza,
  redesDePieza,
  textoPieza,
} from '@tumbite/compartido';

/**
 * C-PORTADA-SHORTS (30 nov 2026, orden de Richard por Gerencia): la franja de shorts publicitarios de
 * la portada. Su fuente es la MISMA lista de videos publicados que usan Camila y Docs
 * (VIDEOS_PUBLICADOS, C-CATALOGO-VIDEOS): cada video nuevo aparece aquí solo.
 *
 * - Se desplaza sola de derecha a izquierda, despacio; se detiene al pasar el ratón o el dedo, al
 *   tener el foco del teclado y con el botón de pausa. Con «reducir movimiento» no se mueve sola.
 * - Se puede deslizar a mano (es una fila con desplazamiento normal) y tiene flechas.
 * - Liviana: solo carga la miniatura (perezosa) y el video de YouTube (sin cookies) al tocarlo.
 * - Todos los videos del catálogo, con su título en el idioma de la página; el que habla otro idioma
 *   lleva su marca («In Spanish»). Debajo, «Ver todos» lleva a Docs → Marketing y tutoriales.
 */
const T = {
  es: {
    etiqueta: 'Videos',
    titulo: 'Mira Divoox en acción',
    texto: 'Nuestros videos cortos: cómo pedir, cómo viajar seguro y cómo unirte al equipo.',
    ver: (titulo: string) => `Ver el video: ${titulo}`,
    cerrar: 'Cerrar el video',
    pausar: 'Pausar el desplazamiento',
    seguir: 'Reanudar el desplazamiento',
    anterior: 'Videos anteriores',
    siguiente: 'Más videos',
    enEspanol: '',
    tambien: 'Míralo también en',
    todos: 'Ver todos los videos',
    ficha: 'Ver la ficha del video',
  },
  en: {
    etiqueta: 'Videos',
    titulo: 'See Divoox in action',
    texto: 'Our short videos: how to order, how to ride safely and how to join the team.',
    ver: (titulo: string) => `Watch the video: ${titulo}`,
    cerrar: 'Close the video',
    pausar: 'Pause scrolling',
    seguir: 'Resume scrolling',
    anterior: 'Previous videos',
    siguiente: 'More videos',
    enEspanol: 'In Spanish',
    tambien: 'Also on',
    todos: 'See all videos',
    ficha: 'See the video page',
  },
};

/** Los videos de la portada: los del catálogo que tienen short en YouTube, del más nuevo al más viejo. */
export const videosPortada = (lista: readonly VideoPublicado[] = VIDEOS_PUBLICADOS) =>
  lista.filter((v) => v.tipo === 'video' && idYoutube(v));

const VELOCIDAD = 0.35; // píxeles por cuadro (~20 px por segundo): se lee sin marear.

export function CarruselShorts({
  idioma,
  // C-FIN-BONO-12DIC: sin las piezas que prometen el regalo terminado.
  lista = videosVigentes(),
}: {
  idioma: Idioma;
  lista?: readonly VideoPublicado[];
}) {
  const t = enIdioma(T, idioma);
  const videos = videosPortada(lista);
  const fila = useRef<HTMLDivElement>(null);
  const [pausado, setPausado] = useState(false);
  const [encima, setEncima] = useState(false);
  const [abierto, setAbierto] = useState<VideoPublicado | null>(null);
  const tocadoHasta = useRef(0);
  const cerrar = useRef<HTMLButtonElement>(null);
  // Se repite la lista para que la vuelta sea continua (la copia no se lee en voz alta).
  const repetir = videos.length >= 3;

  useEffect(() => {
    const el = fila.current;
    if (!el || !repetir) return;
    const quieto =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (quieto || pausado || encima || abierto) return;
    let cuadro = 0;
    let resto = 0;
    const paso = () => {
      if (Date.now() > tocadoHasta.current) {
        resto += VELOCIDAD;
        const entero = Math.floor(resto);
        resto -= entero;
        if (entero) el.scrollLeft += entero;
        const mitad = el.scrollWidth / 2;
        if (el.scrollLeft >= mitad) el.scrollLeft -= mitad;
      }
      cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [pausado, encima, abierto, repetir]);

  // Al cerrar el video con Escape.
  useEffect(() => {
    if (!abierto) return;
    cerrar.current?.focus();
    const alTeclado = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAbierto(null);
    };
    window.addEventListener('keydown', alTeclado);
    return () => window.removeEventListener('keydown', alTeclado);
  }, [abierto]);

  if (videos.length === 0) return null;

  const mover = (sentido: 1 | -1) => {
    const el = fila.current;
    if (!el) return;
    tocadoHasta.current = Date.now() + 4000;
    el.scrollBy({ left: sentido * Math.max(200, el.clientWidth * 0.8), behavior: 'smooth' });
  };

  const tarjetas = repetir ? [...videos, ...videos] : videos;
  const id = abierto ? idYoutube(abierto) : null;

  return (
    <section className="ld-seccion ld-shorts" aria-labelledby="shorts-titulo" data-testid="shorts">
      <span className="ld-etiqueta">{t.etiqueta}</span>
      <h2 id="shorts-titulo">{t.titulo}</h2>
      <p className="ld-entrada">{t.texto}</p>
      <div className="sh-controles">
        <button
          type="button"
          className="sh-boton"
          onClick={() => mover(-1)}
          aria-label={t.anterior}
        >
          <ChevronLeft size={22} aria-hidden="true" focusable="false" />
        </button>
        {repetir && (
          <button
            type="button"
            className="sh-boton"
            onClick={() => setPausado((p) => !p)}
            aria-label={pausado ? t.seguir : t.pausar}
            aria-pressed={pausado}
          >
            {pausado ? (
              <Play size={18} aria-hidden="true" focusable="false" />
            ) : (
              <Pause size={18} aria-hidden="true" focusable="false" />
            )}
          </button>
        )}
        <button
          type="button"
          className="sh-boton"
          onClick={() => mover(1)}
          aria-label={t.siguiente}
        >
          <ChevronRight size={22} aria-hidden="true" focusable="false" />
        </button>
      </div>
      <div
        ref={fila}
        className="sh-fila"
        onPointerEnter={() => setEncima(true)}
        onPointerLeave={() => setEncima(false)}
        onTouchStart={() => (tocadoHasta.current = Date.now() + 4000)}
        onWheel={() => (tocadoHasta.current = Date.now() + 4000)}
        onFocus={() => setEncima(true)}
        onBlur={() => setEncima(false)}
      >
        <ul className="sh-lista">
          {tarjetas.map((v, i) => {
            const titulo = textoPieza(v, idioma).titulo;
            const copia = i >= videos.length;
            return (
              <li key={`${v.id}-${i}`} aria-hidden={copia || undefined}>
                <button
                  type="button"
                  className="sh-tarjeta"
                  onClick={() => setAbierto(v)}
                  tabIndex={copia ? -1 : undefined}
                >
                  <img
                    src={miniaturaDe(v) ?? ''}
                    alt=""
                    width={202}
                    height={360}
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="sh-play" aria-hidden="true" />
                  {idioma !== v.idioma && t.enEspanol && v.idioma === 'es' && (
                    <span className="sh-idioma">{t.enEspanol}</span>
                  )}
                  <span className="sh-titulo">
                    <span className="solo-lector">{t.ver('').trim()}</span> {titulo}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="sh-todos">
        <a href={`${idioma === 'es' ? '/es' : ''}/docs/marketing`}>
          {t.todos} <span aria-hidden="true">→</span>
        </a>
      </p>
      {abierto && id && (
        <div
          className="sh-fondo"
          role="dialog"
          aria-modal="true"
          aria-label={textoPieza(abierto, idioma).titulo}
          onClick={(e) => {
            if (e.target === e.currentTarget) setAbierto(null);
          }}
        >
          <div className="sh-ventana">
            <button
              type="button"
              className="sh-cerrar"
              onClick={() => setAbierto(null)}
              aria-label={t.cerrar}
              ref={cerrar}
            >
              <X size={24} aria-hidden="true" focusable="false" />
            </button>
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0&modestbranding=1`}
              title={textoPieza(abierto, idioma).titulo}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
            <p className="sh-tambien">
              {t.tambien}{' '}
              {redesDePieza(abierto).map((red, i, todas) => (
                <span key={red.id}>
                  <a href={red.url} target="_blank" rel="noopener noreferrer">
                    {red.nombre}
                  </a>
                  {i < todas.length - 1 ? ' · ' : ''}
                </span>
              ))}
              <br />
              <a href={paginaDePieza(abierto, idioma)}>{t.ficha}</a>
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
