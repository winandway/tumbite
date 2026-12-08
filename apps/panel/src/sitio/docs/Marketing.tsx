import {
  type Idioma,
  type ParaQuien,
  type TipoPieza,
  videosVigentes,
  type VideoPublicado,
  enIdioma,
  redesDePieza,
  textoPieza,
} from '@tumbite/compartido';
import { Enlace } from '../../Enlace';
import { duracionCorta } from './videos';
import { useFinBono } from '../finBonoWeb';

/**
 * C-MARKETING-TUTORIALES (30 nov 2026, orden de Richard por Gerencia): la sección pública de Docs
 * «Marketing y tutoriales». Una página por pieza publicada (video, tutorial, pódcast o reunión) con su
 * título, para quién es, de qué trata, la fecha, dónde se publicó (con el enlace de cada red) y lo
 * que dice. Sale SOLO del archivo de datos `videosPublicados.ts` (la misma lista que lee Camila);
 * sus datos estructurados (VideoObject, HowTo, PodcastEpisode o Event) los pone el prerender.
 */
const T = {
  es: {
    titulo: 'Marketing y tutoriales',
    resumen:
      'Los videos, tutoriales y piezas que publica Divoox en sus redes, cada uno con su resumen, para quién es y dónde verlo.',
    volver: '← Docs',
    volverSeccion: '← Marketing y tutoriales',
    migas: 'Dónde estás',
    para: 'Para',
    paraQuien: {
      cliente: 'Clientes',
      conductor: 'Conductores',
      negocio: 'Negocios',
      gerente: 'Gerentes de Zona',
    } as Record<ParaQuien, string>,
    tipos: {
      video: 'Video',
      tutorial: 'Tutorial',
      podcast: 'Pódcast',
      reunion: 'Reunión',
    } as Record<TipoPieza, string>,
    publicado: 'Publicado el',
    duracion: 'Duración',
    habla: 'Idioma',
    idiomas: { es: 'Español', en: 'Inglés' },
    donde: 'Dónde verlo',
    dice: 'Lo que dice',
    guia: 'La guía paso a paso',
    noExiste: 'Esa pieza no existe o ya no está publicada.',
    otroIdioma: 'Esta pieza está en inglés.',
  },
  en: {
    titulo: 'Marketing and tutorials',
    resumen:
      'The videos, tutorials and pieces Divoox publishes on its social media, each with its summary, who it is for and where to watch it.',
    volver: '← Docs',
    volverSeccion: '← Marketing and tutorials',
    migas: 'You are here',
    para: 'For',
    paraQuien: {
      cliente: 'Customers',
      conductor: 'Drivers',
      negocio: 'Businesses',
      gerente: 'Zone Managers',
    } as Record<ParaQuien, string>,
    tipos: {
      video: 'Video',
      tutorial: 'Tutorial',
      podcast: 'Podcast',
      reunion: 'Meeting',
    } as Record<TipoPieza, string>,
    publicado: 'Published on',
    duracion: 'Length',
    habla: 'Language',
    idiomas: { es: 'Spanish', en: 'English' },
    donde: 'Where to watch',
    dice: 'What it says',
    guia: 'The step-by-step guide',
    noExiste: 'That piece doesn’t exist or is no longer published.',
    otroIdioma: 'This piece is in Spanish.',
  },
};

const nombre = (tabla: Record<string, string>, clave: string) =>
  new Map(Object.entries(tabla)).get(clave) ?? clave;

const fecha = (f: string, idioma: Idioma) =>
  new Date(`${f}T12:00:00Z`).toLocaleDateString(idioma === 'en' ? 'en-US' : 'es-VE', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

export function PaginaMarketing({
  idioma,
  piezaId,
  // C-FIN-BONO-12DIC: sin las piezas que prometen el regalo terminado (con la fecha del panel).
  piezas: piezasDadas,
}: {
  idioma: Idioma;
  piezaId?: string;
  piezas?: readonly VideoPublicado[];
}) {
  const t = enIdioma(T, idioma);
  const finBono = useFinBono();
  const piezas = piezasDadas ?? videosVigentes(new Date(), finBono);
  if (piezaId) {
    const v = piezas.find((p) => p.id === piezaId);
    return v ? (
      <Pieza v={v} idioma={idioma} />
    ) : (
      <article className="docs-guia">
        <Enlace a="/docs/marketing" className="docs-volver">
          {t.volverSeccion}
        </Enlace>
        <p role="alert">{t.noExiste}</p>
      </article>
    );
  }
  return (
    <article className="docs-guia docs-marketing" data-testid="docs-marketing">
      <nav className="docs-migas" aria-label={t.migas}>
        <Enlace a="/docs" className="docs-volver">
          {t.volver}
        </Enlace>
      </nav>
      <h1>{t.titulo}</h1>
      <p className="docs-resumen">{t.resumen}</p>
      <ul className="docs-marketing-lista">
        {piezas.map((v) => {
          const x = textoPieza(v, idioma);
          return (
            <li key={v.id}>
              <Enlace a={`/docs/marketing/${v.id}`}>
                <strong>{x.titulo}</strong>
              </Enlace>
              <small>
                {nombre(t.tipos, v.tipo)} · {v.para.map((p) => nombre(t.paraQuien, p)).join(', ')} ·{' '}
                {fecha(v.fecha, idioma)}
              </small>
              <p>{x.resumen}</p>
            </li>
          );
        })}
      </ul>
    </article>
  );
}

function Pieza({ v, idioma }: { v: VideoPublicado; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const x = textoPieza(v, idioma);
  const redes = redesDePieza(v);
  return (
    <article className="docs-guia docs-pieza" data-testid="docs-pieza">
      <nav className="docs-migas" aria-label={t.migas}>
        <Enlace a="/docs" className="docs-volver">
          {t.volver}
        </Enlace>
        <span aria-hidden="true">›</span>
        <Enlace a="/docs/marketing">{t.titulo}</Enlace>
      </nav>
      <h1>{x.titulo}</h1>
      <p className="docs-resumen">{x.resumen}</p>
      <dl className="docs-pieza-datos">
        <div>
          <dt>{t.para}</dt>
          <dd>{v.para.map((p) => nombre(t.paraQuien, p)).join(', ')}</dd>
        </div>
        <div>
          <dt>{t.publicado}</dt>
          <dd>
            <time dateTime={v.fecha}>{fecha(v.fecha, idioma)}</time>
          </dd>
        </div>
        <div>
          <dt>{t.duracion}</dt>
          <dd>{duracionCorta(v.segundos)}</dd>
        </div>
        <div>
          <dt>{t.habla}</dt>
          <dd>{t.idiomas[v.idioma]}</dd>
        </div>
      </dl>
      <h2>{t.donde}</h2>
      <ul className="docs-pieza-redes">
        {redes.map((r) => (
          <li key={r.id}>
            <a href={r.url} target="_blank" rel="noopener noreferrer">
              {r.nombre}
            </a>
          </li>
        ))}
      </ul>
      {/* Lo que dice va en su idioma; en la página de otro idioma, solo el resumen (C-INGLES-PRINCIPAL). */}
      {v.idioma === idioma ? (
        <>
          <h2>{t.dice}</h2>
          {v.dice.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </>
      ) : (
        <p className="docs-nota">{t.otroIdioma}</p>
      )}
      {v.guia && (
        <p>
          <Enlace a={`/docs/${v.guia}`} className="docs-comohago">
            {t.guia} →
          </Enlace>
        </p>
      )}
    </article>
  );
}
