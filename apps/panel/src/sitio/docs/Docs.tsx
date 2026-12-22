import { createElement, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  type Idioma,
  type IdiomaFlex,
  almacenNavegador,
  enIdioma,
  idiomaBase,
  useBorrador,
  textoPieza,
  videoDeGuia,
} from '@tumbite/compartido';
import { Enlace } from '../../Enlace';
import { ir } from '../../ruta';
import { enlaceDesde } from '../../docsEnChino';
import { Icono } from '../Icono';
import { DOCS, type Guia, type SeccionDocs, TEXTOS_DOCS } from './guias';
import { BUSQUEDAS_SUGERIDAS_ZH, DOCS_ZH, TEXTOS_BUSCADOR_ZH, TEXTOS_DOCS_ZH } from './guiasFlexZh';
import { ICONOS_GUIA, nombreIconoGuia } from './iconosGuia';
import { type Hallazgo, buscarEnDocs, buscarGuias, resaltar } from './buscar';
import { type PaginaParaBuscar, cargarPaginas } from './indicePaginas';
import { ESPERA_MS, registrarSinResultado } from './sinResultado';
import { CapturasConLupa } from './Lupa';
import { PaginaVideos, VideoDeDocs } from './VideoDocs';
import { VideoTutorial } from './VideoTutorial';
import { PaginaMarketing } from './Marketing';
import { TEXTOS_VIDEO, VIDEOS, type VideoDocs, videosDeGuia, videosEnIdioma } from './videos';
import { CIUDADES } from '../cobertura';
import { CIUDADES_CON_TARIFAS } from '../tarifasCiudades';

/**
 * C-TARIFAS-PUBLICAS (25 nov 2026): Docs enlaza las páginas de precios de las ciudades que las
 * tienen (salen de los datos que cobra el sistema), en la portada y en la guía del precio de la zona.
 */
type GuiaEn = { seccion: SeccionDocs; guia: Guia };

/**
 * C-DOCS-VOLVER-AL-MANUAL: la portada cuyo `indice` incluye esta guía («seccion/guia») y sus vecinas
 * en el orden del manual (la primera parte tiene de anterior a la portada). null si no es de ningún manual.
 */
export function manualDe(
  secciones: readonly SeccionDocs[],
  ref: string,
): { portada: GuiaEn; anterior?: GuiaEn; siguiente?: GuiaEn } | null {
  const buscar = (r: string): GuiaEn | undefined => {
    const [sid, gid] = r.split('/');
    const s = secciones.find((x) => x.id === sid);
    const g = s?.guias.find((x) => x.id === gid);
    return s && g ? { seccion: s, guia: g } : undefined;
  };
  for (const s of secciones)
    for (const g of s.guias) {
      const i = g.indice?.indexOf(ref) ?? -1;
      if (!g.indice || i < 0 || `${s.id}/${g.id}` === ref) continue;
      const portada = { seccion: s, guia: g };
      return {
        portada,
        anterior: i === 0 ? portada : buscar(g.indice[i - 1] as string),
        siguiente: i + 1 < g.indice.length ? buscar(g.indice[i + 1] as string) : undefined,
      };
    }
  return null;
}

function EnlacesTarifas({ idioma }: { idioma: Idioma }) {
  const ciudades = CIUDADES.filter((c) => c.clave && CIUDADES_CON_TARIFAS.includes(c.clave));
  if (!ciudades.length) return null;
  return (
    <>
      {ciudades.map((c) => (
        <p key={c.slug}>
          <Enlace a={`/city/${c.slug}/prices`} className="docs-comohago">
            {idioma === 'en'
              ? `Moto taxi fares in ${c.nombre.en}`
              : `Tarifas de mototaxi en ${c.nombre.es}`}{' '}
            →
          </Enlace>
        </p>
      ))}
    </>
  );
}

/** Los textos de Docs de cualquier idioma (español, inglés o el chino de Flex). */
type TextosDocs = (typeof TEXTOS_DOCS)['es'];

/** Cuántas sugerencias muestra la lista que se abre mientras se escribe. */
const SUGERENCIAS = 12;

/** Antes de bajar el índice de páginas (o si no se pudo), el buscador trabaja con las guías. */
const SIN_PAGINAS: readonly PaginaParaBuscar[] = [];

/**
 * C-BUSCADOR-TODO-EL-SITIO: lo que se ofrece cuando una búsqueda no encuentra nada. Una prueba
 * comprueba que cada una SÍ encuentra (nunca se manda a la persona a otro callejón).
 */
export const BUSQUEDAS_SUGERIDAS: Record<Idioma, readonly string[]> = {
  es: ['recargar saldo', 'registrarme como conductor', 'pago móvil', 'logo', 'calculadora'],
  en: ['top up balance', 'sign up as a driver', 'tip', 'logo', 'calculator'],
};

/** Los textos del buscador nuevo (resultados, sin resultados y página que no existe). */
const TB = {
  es: {
    aproximado: 'No hay nada exacto con esa palabra. Esto es lo más parecido:',
    nada: (q: string) => `No encontramos nada para «${q}»`,
    nadaAyuda: 'Prueba con otra palabra o con menos palabras. Mucha gente busca esto:',
    nadaComoHago: 'Mira las preguntas más comunes',
    nadaSoporte: 'Escríbele a soporte y te respondemos',
    noExisteTitulo: 'No encontramos esa página',
    quizas: 'Quizás buscabas',
    irADocs: 'Ir al inicio de Docs',
    resultados: (n: number) => (n === 1 ? '1 resultado' : `${n} resultados`),
  },
  en: {
    aproximado: 'Nothing matches that word exactly. These are the closest:',
    nada: (q: string) => `We couldn’t find anything for “${q}”`,
    nadaAyuda: 'Try another word or fewer words. People often search for:',
    nadaComoHago: 'See the most common questions',
    nadaSoporte: 'Write to support and we’ll get back to you',
    noExisteTitulo: 'We couldn’t find that page',
    quizas: 'Maybe you were looking for',
    irADocs: 'Go to the Docs home',
    resultados: (n: number) => (n === 1 ? '1 result' : `${n} results`),
  },
};

/** Navegar a una guía quedándose en el idioma de la página (como Enlace). */
function irA(a: string) {
  const destino = enlaceDesde(window.location.pathname, a);
  // Un trozo de otra página (/#restaurants): se carga la página para que baje hasta ese punto.
  if (destino.includes('#')) window.location.assign(destino);
  else ir(destino);
}

/** El ícono de un resultado: el de su guía, o uno de página o de sección. */
function IconoHallazgo({ h, tamano }: { h: Hallazgo; tamano: number }) {
  if (h.tipo === 'guia') return <IconoGuia id={h.icono} tamano={tamano} />;
  return (
    <span className="icono-guia">
      <Icono
        nombre={h.tipo === 'seccion' && h.seccion ? h.seccion.icono : 'libro'}
        tamano={tamano}
      />
    </span>
  );
}

const Marcado = ({ trozos }: { trozos: { texto: string; marca: boolean }[] }) => (
  <>
    {trozos.map((x, j) =>
      x.marca ? <mark key={j}>{x.texto}</mark> : <span key={j}>{x.texto}</span>,
    )}
  </>
);

/** Dónde está el resultado: su sección y, si se sabe, el encabezado donde apareció la palabra. */
const lugarDe = (h: Hallazgo) =>
  h.fragmento?.encabezado ? `${h.etiqueta} › ${h.fragmento.encabezado}` : h.etiqueta;

/** Un resultado del buscador: título, el fragmento donde aparece la palabra y su sección. */
function TarjetaHallazgo({ h }: { h: Hallazgo }) {
  const dentro = (
    <>
      <IconoHallazgo h={h} tamano={22} />
      <strong>
        <Marcado trozos={resaltar(h.titulo, h.terminos)} />
      </strong>
      <span className="docs-resultado-fragmento">
        {h.fragmento ? <Marcado trozos={h.fragmento.trozos} /> : h.resumen}
      </span>
      <small className="docs-resultado-seccion">{lugarDe(h)}</small>
    </>
  );
  // Un trozo de otra página (/#restaurants) se abre cargando la página, para que baje hasta ahí.
  return h.enlace.includes('#') ? (
    <a
      href={
        typeof window !== 'undefined' ? enlaceDesde(window.location.pathname, h.enlace) : h.enlace
      }
      className="docs-tarjeta docs-resultado"
    >
      {dentro}
    </a>
  ) : (
    <Enlace a={h.enlace} className="docs-tarjeta docs-resultado">
      {dentro}
    </Enlace>
  );
}

/**
 * El ícono propio de cada guía (Docs más amigable, 29 oct 2026). C-DOCS-PAGINA-LIVIANA: referencia
 * el símbolo dibujado una sola vez en la página (SimbolosIconosGuia), en vez de repetir el dibujo.
 */
/**
 * C-DOCS-BARRA-SIN-MEDIDAS: sin `tamano` (la barra lateral, que se repite en cada página prearmada)
 * el tamaño lo pone el estilo una sola vez, no cada ícono en su etiqueta.
 */
function IconoGuia({ id, tamano }: { id: string; tamano?: number }) {
  return (
    <svg width={tamano} height={tamano} aria-hidden="true" className="icono icono-guia">
      <use href={`#ig-${nombreIconoGuia(id)}`} />
    </svg>
  );
}

/** Los dibujos de los íconos de las guías, una sola vez por página, ocultos. */
function SimbolosIconosGuia() {
  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}
    >
      <defs>
        {ICONOS_GUIA.map(([nombre, Dibujo]) => (
          <symbol key={nombre} id={`ig-${nombre}`} viewBox="0 0 24 24">
            {createElement(Dibujo, { size: 24, strokeWidth: 2 })}
          </symbol>
        ))}
      </defs>
    </svg>
  );
}

/**
 * Docs estilo Wikipedia: barra lateral con secciones e íconos que NUNCA se pierde, buscador
 * (⌘K) que filtra mientras se escribe, y cada guía en su propia dirección /docs/<seccion>/<guia>.
 * En celular el contenido va primero (C-DOCS-AL-GRANO) y arriba va «← Docs».
 *
 * El menú va DESPUÉS del contenido en la página y, por debajo de 900 de ancho, PLEGADO en el botón
 * «Menú de Docs» (arriba, una sola línea): solo se despliega al tocarlo. En escritorio la barra
 * lateral queda a la vista con el ítem activo resaltado (lo decide la hoja de estilos).
 */
export function Docs({
  ruta,
  idioma,
  videos: todosLosVideos = VIDEOS,
}: {
  ruta: string;
  /** C-FLEX-DOCS-CHINO: 'zh' es Docs en chino (/zh/docs), que tiene solo la sección de Flex. */
  idioma: IdiomaFlex;
  /** C-DOCS-VIDEO: los videos de Docs (por defecto, los publicados). */
  videos?: readonly VideoDocs[];
}) {
  // C-FLEX-DOCS-CHINO: en chino, los textos propios y solo la sección de Flex; lo que no existe en
  // chino (videos, marketing, «¿Cómo hago…?», el índice de las páginas del sitio) no se ofrece.
  const chino = idioma === 'zh';
  const base: Idioma = idiomaBase(idioma);
  const t = chino ? TEXTOS_DOCS_ZH : enIdioma(TEXTOS_DOCS, base);
  const tb = chino ? TEXTOS_BUSCADOR_ZH : enIdioma(TB, base);
  const tv = enIdioma(TEXTOS_VIDEO, base);
  // C-DOCS-VIDEO: en cada idioma, solo los videos que existen en ese idioma.
  const videos = chino ? [] : videosEnIdioma(todosLosVideos, base);
  const secciones = chino ? DOCS_ZH : enIdioma(DOCS, base);
  const [seccionId, guiaId] = ruta.replace(/^\/docs\/?/, '').split('/');
  // «¿Cómo hago…?»: todas las preguntas de la gente, cada una con el enlace a su guía.
  const comoHago = !chino && seccionId === 'how-to';
  // C-DOCS-VIDEO: la página «Videos» existe solo cuando hay al menos un video publicado.
  const paginaVideos = seccionId === 'videos' && !guiaId && videos.length > 0;
  // C-MARKETING-TUTORIALES: «Marketing y tutoriales» y la página de cada pieza publicada.
  const paginaMarketing = !chino && seccionId === 'marketing';
  // La guía se encuentra aunque la dirección traiga otra sección o ninguna (/docs/<guia>, o una
  // guía que cambió de sección): antes caía en el inicio de Docs sin decir nada.
  const directa = secciones.find((s) => s.id === seccionId) ?? null;
  const buscada = guiaId ?? (directa ? undefined : seccionId);
  const enDirecta = directa?.guias.find((g) => g.id === buscada) ?? null;
  const otra =
    buscada && !enDirecta
      ? (secciones.find((s) => s.guias.some((g) => g.id === buscada)) ?? null)
      : null;
  const seccion = otra ?? directa;
  const guia = enDirecta ?? otra?.guias.find((g) => g.id === buscada) ?? null;
  // Una dirección que no existe lo dice, en vez de mostrar el inicio como si nada.
  const noExiste = Boolean(buscada) && !guia && !comoHago && !paginaVideos && !paginaMarketing;
  // Lo escrito en el buscador se guarda, como en todo formulario de la casa.
  const b = useBorrador({
    formulario: 'docs-buscador',
    inicial: { q: '' },
    almacen: almacenNavegador,
  });
  const busqueda = b.valores.q;
  const setBusqueda = (x: string) => b.cambiar('q', x);
  // Al abrir una guía (desde un resultado o el menú) la búsqueda se limpia: antes el texto quedaba
  // guardado y la pantalla seguía mostrando los resultados, como si el clic no abriera nada.
  const rutaVista = useRef(ruta);
  const { cambiar, recuperado, empezarDeNuevo } = b;
  useEffect(() => {
    if (rutaVista.current === ruta) return;
    rutaVista.current = ruta;
    cambiar('q', '');
  }, [ruta, cambiar]);
  // Al llegar por el enlace de una guía, una búsqueda vieja guardada no la tapa (15 nov 2026: se
  // abría /docs/ordering/ride-moto y se veían los resultados de «tracking»). El borrador llega un
  // instante después de dibujar, por eso se mira cuando llega.
  // C-DOCS-404: tampoco tapa el aviso de una dirección que no existe.
  const llegoAUnaGuia = useRef(Boolean(guia) || comoHago || paginaVideos || noExiste);
  useEffect(() => {
    if (!recuperado || !llegoAUnaGuia.current) return;
    llegoAUnaGuia.current = false;
    void empezarDeNuevo();
  }, [recuperado, empezarDeNuevo]);
  const campo = useRef<HTMLInputElement>(null);
  // El menú plegado del celular: se guarda EN QUÉ página se abrió, así al elegir una guía (cambia
  // la dirección) vuelve a quedar plegado solo y la guía nueva abre en su título.
  const [menuEn, setMenuEn] = useState<string | null>(null);
  const menuAbierto = menuEn === ruta;
  const idMenu = useId();

  // ⌘K o Ctrl+K enfoca el buscador desde cualquier página de Docs.
  useEffect(() => {
    const atajo = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        campo.current?.focus();
      }
    };
    window.addEventListener('keydown', atajo);
    return () => window.removeEventListener('keydown', atajo);
  }, []);

  // C-DOCS-BUSCADOR-MOTOR (15 nov 2026): buscar en cada tecla tarda unas milésimas (el índice se
  // arma una vez). Sin acentos, con errores de escritura, por el comienzo de la palabra y en los
  // dos idiomas («wallet» encuentra la billetera), ordenado por relevancia.
  // C-BUSCADOR-TODO-EL-SITIO: el índice de las páginas públicas (marca, calculadora…) se baja la
  // primera vez que alguien busca (o cae en una dirección que no existe); mientras, van las guías.
  const [paginas, setPaginas] = useState<{
    idioma: Idioma;
    lista: readonly PaginaParaBuscar[];
  } | null>(null);
  // En chino no hay índice de páginas del sitio: el buscador trabaja solo con las guías de Flex.
  const paginasListas = chino || paginas?.idioma === base;
  const hacenFalta = Boolean(busqueda.trim()) || noExiste;
  useEffect(() => {
    if (!hacenFalta || paginasListas) return;
    let vivo = true;
    void cargarPaginas(base).then((lista) => {
      if (vivo) setPaginas({ idioma: base, lista });
    });
    return () => {
      vivo = false;
    };
  }, [hacenFalta, paginasListas, base]);
  const lista = !chino && paginasListas && paginas ? paginas.lista : SIN_PAGINAS;
  const resultados = busqueda.trim() ? buscarEnDocs(secciones, lista, busqueda) : null;
  const sugerencias = resultados?.slice(0, SUGERENCIAS) ?? [];
  const sinNada = Boolean(resultados) && resultados?.length === 0 && paginasListas;
  // C-BUSCADOR-SIN-RESULTADO: se anota solo cuando la persona dejó de escribir (no en cada tecla).
  useEffect(() => {
    if (!sinNada) return;
    const espera = window.setTimeout(() => registrarSinResultado(busqueda, base), ESPERA_MS);
    return () => window.clearTimeout(espera);
  }, [sinNada, busqueda, base]);
  // Una dirección que no existe: se sugiere lo que más se parece a lo que traía la dirección.
  const parecidas = noExiste
    ? buscarEnDocs(
        secciones,
        lista,
        // Solo las palabras con peso: «no», «de» o «mi» traían guías sin relación.
        [seccionId, guiaId]
          .filter(Boolean)
          .join(' ')
          .split(/[-\s]+/)
          .filter((p) => p.length >= 4)
          .join(' '),
      ).slice(0, 4)
    : [];
  // La lista de sugerencias (combobox, como el buscador de la documentación de los grandes).
  const [abierta, setAbierta] = useState(false);
  const [activa, setActiva] = useState(-1);
  const idLista = useId();
  const mostrarLista = abierta && sugerencias.length > 0;
  const abrirResultado = (r: Hallazgo) => {
    setAbierta(false);
    setBusqueda('');
    irA(r.enlace);
  };

  const buscador = (
    <form
      className="docs-buscador"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        // Enter abre la sugerencia marcada con las flechas, o la primera.
        const elegido = (activa >= 0 ? sugerencias.at(activa) : undefined) ?? resultados?.at(0);
        if (elegido) abrirResultado(elegido);
      }}
    >
      <Icono nombre="buscar" tamano={18} />
      <input
        ref={campo}
        type="search"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={mostrarLista}
        aria-controls={idLista}
        aria-activedescendant={mostrarLista && activa >= 0 ? `${idLista}-${activa}` : undefined}
        autoComplete="off"
        value={busqueda}
        onChange={(e) => {
          setBusqueda(e.target.value);
          setAbierta(true);
          setActiva(-1);
        }}
        onFocus={() => setAbierta(true)}
        onBlur={() => setAbierta(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            if (!sugerencias.length) return;
            e.preventDefault();
            setAbierta(true);
            const paso = e.key === 'ArrowDown' ? 1 : -1;
            // De -1 (en el campo) a la última y vuelta a empezar.
            setActiva((a) => {
              const n = a + paso;
              return n >= sugerencias.length ? -1 : n < -1 ? sugerencias.length - 1 : n;
            });
          } else if (e.key === 'Escape' && mostrarLista) {
            e.preventDefault();
            setAbierta(false);
            setActiva(-1);
          }
        }}
        placeholder={t.buscar}
        aria-label={t.buscar}
      />
      <kbd>{t.atajo}</kbd>
      <ul
        id={idLista}
        role="listbox"
        aria-label={t.sugerencias}
        className="docs-sugerencias"
        hidden={!mostrarLista}
      >
        {sugerencias.map((r, i) => (
          <li
            key={r.enlace}
            id={`${idLista}-${i}`}
            role="option"
            aria-selected={i === activa}
            className={i === activa ? 'activa' : undefined}
            // mousedown: elegir antes de que el campo pierda el foco y cierre la lista.
            onMouseDown={(e) => {
              e.preventDefault();
              abrirResultado(r);
            }}
            onMouseEnter={() => setActiva(i)}
          >
            <IconoHallazgo h={r} tamano={18} />
            <span className="docs-sugerencia-texto">
              <span className="docs-sugerencia-titulo">
                <Marcado trozos={resaltar(r.titulo, r.terminos)} />
              </span>
              {r.fragmento ? (
                <span className="docs-sugerencia-fragmento">
                  <Marcado trozos={r.fragmento.trozos} />
                </span>
              ) : null}
              <span className="docs-sugerencia-seccion">{lugarDe(r)}</span>
            </span>
          </li>
        ))}
      </ul>
    </form>
  );

  return (
    <div className="docs">
      <SimbolosIconosGuia />
      <main className="docs-contenido">
        {/* El buscador vive siempre en el mismo sitio: si se moviera, perdería el foco al escribir. */}
        <div
          className={!seccion && !resultados && !paginaVideos ? 'docs-buscador-grande' : undefined}
        >
          {buscador}
        </div>
        {resultados ? (
          <>
            {resultados.length === 0 ? (
              // Mientras baja el índice de páginas no se dice «no hay nada»: todavía puede haber.
              paginasListas ? (
                <section className="docs-sin-resultados" role="status" data-testid="sin-resultados">
                  <h2>{tb.nada(busqueda.trim())}</h2>
                  <p>{tb.nadaAyuda}</p>
                  <ul className="docs-sugeridas">
                    {(chino ? BUSQUEDAS_SUGERIDAS_ZH : enIdioma(BUSQUEDAS_SUGERIDAS, base)).map(
                      (q) => (
                        <li key={q}>
                          <button type="button" onClick={() => setBusqueda(q)}>
                            {q}
                          </button>
                        </li>
                      ),
                    )}
                  </ul>
                  {chino ? null : (
                    <p>
                      <Enlace a="/docs/how-to" className="docs-comohago">
                        {tb.nadaComoHago} →
                      </Enlace>
                    </p>
                  )}
                  <p>
                    <Enlace a="/support" className="docs-comohago">
                      {tb.nadaSoporte} →
                    </Enlace>
                  </p>
                </section>
              ) : (
                <p className="docs-vacio" role="status" aria-busy="true" />
              )
            ) : (
              <>
                <p className="docs-vacio docs-cuenta" role="status">
                  {resultados[0]?.aproximado ? tb.aproximado : tb.resultados(resultados.length)}
                </p>
                <div className="docs-tarjetas">
                  {resultados.map((h) => (
                    <TarjetaHallazgo key={h.enlace} h={h} />
                  ))}
                </div>
              </>
            )}
          </>
        ) : noExiste ? (
          // C-DOCS-404 (12 dic 2026): una dirección de Docs que no existe lo dice claro, con el
          // buscador arriba y lo más parecido; antes mostraba la portada entera como si nada.
          <section className="docs-no-existe" data-testid="docs-no-existe">
            <h1>{tb.noExisteTitulo}</h1>
            <p className="docs-sub" role="alert">
              {t.noExiste}
            </p>
            {parecidas.length > 0 ? (
              <>
                <h2>{tb.quizas}</h2>
                <div className="docs-tarjetas">
                  {parecidas.map((h) => (
                    <TarjetaHallazgo key={h.enlace} h={h} />
                  ))}
                </div>
              </>
            ) : null}
            <p>
              <Enlace a="/docs" className="docs-comohago">
                {tb.irADocs} →
              </Enlace>
            </p>
            {chino ? null : (
              <p>
                <Enlace a="/docs/how-to" className="docs-comohago">
                  {tb.nadaComoHago} →
                </Enlace>
              </p>
            )}
            <p>
              <Enlace a="/support" className="docs-comohago">
                {tb.nadaSoporte} →
              </Enlace>
            </p>
          </section>
        ) : comoHago ? (
          <ComoHago secciones={secciones} t={t} />
        ) : paginaMarketing ? (
          <PaginaMarketing idioma={base} piezaId={guiaId} />
        ) : paginaVideos ? (
          <PaginaVideos
            videos={videos}
            secciones={secciones}
            idioma={base}
            volver={t.volver}
            migas={t.migas}
          />
        ) : guia && seccion ? (
          <PaginaGuia
            secciones={secciones}
            seccion={seccion}
            guia={guia}
            t={t}
            idioma={idioma}
            videos={videosDeGuia(videos, `${seccion.id}/${guia.id}`)}
          />
        ) : seccion ? (
          <>
            <nav className="docs-migas" aria-label={t.migas}>
              <Enlace a="/docs" className="docs-volver">
                {t.volver}
              </Enlace>
            </nav>
            <h1>
              <Icono nombre={seccion.icono} tamano={28} /> {seccion.titulo}
            </h1>
            <div className="docs-tarjetas">
              {seccion.guias.map((g) => (
                <TarjetaGuia key={g.id} seccion={seccion} guia={g} />
              ))}
            </div>
          </>
        ) : (
          <>
            <h1>{t.titulo}</h1>
            <p className="docs-sub">{t.subtitulo}</p>
            {chino ? null : (
              <>
                <p>
                  <Enlace a="/docs/how-to" className="docs-comohago">
                    {t.comoHagoInvita} →
                  </Enlace>
                </p>
                <EnlacesTarifas idioma={base} />
                <p>
                  <Enlace a="/docs/marketing" className="docs-comohago">
                    {base === 'en'
                      ? 'Marketing and tutorials: our videos, with who they are for and where to watch them →'
                      : 'Marketing y tutoriales: nuestros videos, para quién son y dónde verlos →'}
                  </Enlace>
                </p>
              </>
            )}
            {videos.length > 0 ? (
              <p>
                <Enlace a="/docs/videos" className="docs-comohago">
                  {tv.titulo}: {tv.resumen} →
                </Enlace>
              </p>
            ) : null}
            {/* Cursos y presentaciones, a la vista apenas se entra (antes nadie los encontraba). */}
            {secciones
              .filter((s) => s.id === 'courses')
              .map((s) => (
                <section key={s.id} className="docs-cursos" aria-labelledby="docs-cursos-titulo">
                  <h2 id="docs-cursos-titulo">
                    <Icono nombre={s.icono} tamano={24} /> {s.titulo}
                  </h2>
                  <div className="docs-cursos-tarjetas">
                    {s.guias
                      .filter((g) => g.descargas?.length === 1)
                      .map((g) => (
                        <Enlace key={g.id} a={`/docs/${s.id}/${g.id}`} className="docs-curso">
                          <IconoGuia id={g.id} tamano={28} />
                          <strong>{g.titulo}</strong>
                          <span>{g.resumen}</span>
                        </Enlace>
                      ))}
                  </div>
                </section>
              ))}
            {secciones
              .filter((s) => s.id !== 'courses')
              .map((s) => (
                <section key={s.id} className="docs-seccion">
                  <h2>
                    <Enlace a={`/docs/${s.id}`}>
                      <Icono nombre={s.icono} tamano={22} /> {s.titulo}
                    </Enlace>
                  </h2>
                  <div className="docs-tarjetas">
                    {s.guias.map((g) => (
                      <TarjetaGuia key={g.id} seccion={s} guia={g} />
                    ))}
                  </div>
                </section>
              ))}
          </>
        )}
      </main>
      {/* C-DOCS-AL-GRANO: el menú va DESPUÉS del contenido en la página (el celular y Google llegan
          directo a la guía); en pantallas anchas se ve a la izquierda, como siempre. */}
      <aside className={`docs-barra${menuAbierto ? ' abierta' : ''}`}>
        <button
          type="button"
          className="docs-menu-boton"
          aria-expanded={menuAbierto}
          aria-controls={idMenu}
          onClick={() => setMenuEn(menuAbierto ? null : ruta)}
        >
          <Icono nombre="menu" tamano={18} /> {t.menuBoton}
        </button>
        <div id={idMenu} className="docs-barra-cuerpo">
          <Enlace
            a="/docs"
            className={`docs-inicio${!seccion && !comoHago && !paginaVideos && !paginaMarketing ? ' activo' : ''}`}
          >
            <Icono nombre="libro" tamano={18} /> {t.titulo}
          </Enlace>
          {chino ? null : (
            <>
              <Enlace a="/docs/how-to" className={`docs-inicio${comoHago ? ' activo' : ''}`}>
                <Icono nombre="soporte" tamano={18} /> {t.comoHago}
              </Enlace>
              <Enlace
                a="/docs/marketing"
                className={`docs-inicio${paginaMarketing ? ' activo' : ''}`}
              >
                <Icono nombre="presentacion" tamano={18} />{' '}
                {base === 'en' ? 'Marketing and tutorials' : 'Marketing y tutoriales'}
              </Enlace>
            </>
          )}
          {videos.length > 0 ? (
            <Enlace a="/docs/videos" className={`docs-inicio${paginaVideos ? ' activo' : ''}`}>
              <Icono nombre="presentacion" tamano={18} /> {tv.titulo}
            </Enlace>
          ) : null}
          <nav aria-label={t.menu}>
            {secciones.map((s) => (
              <details
                key={s.id}
                open={(!seccion && !comoHago && !paginaVideos) || s.id === seccion?.id}
              >
                <summary className={s.id === seccion?.id ? 'activo' : undefined}>
                  <Icono nombre={s.icono} tamano={18} /> {s.titulo}
                </summary>
                <ul>
                  {s.guias.map((g) => (
                    <li key={g.id}>
                      <Enlace
                        a={`/docs/${s.id}/${g.id}`}
                        className={g.id === guia?.id && s.id === seccion?.id ? 'activo' : undefined}
                      >
                        <IconoGuia id={g.id} />
                        <span>{g.titulo}</span>
                      </Enlace>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </nav>
        </div>
      </aside>
    </div>
  );
}

/** Cada pregunta de la gente, agrupada por sección, con el enlace directo a la guía que la responde. */
function ComoHago({ secciones, t }: { secciones: SeccionDocs[]; t: TextosDocs }) {
  return (
    <article className="docs-guia">
      <nav className="docs-migas" aria-label={t.migas}>
        <Enlace a="/docs" className="docs-volver">
          {t.volver}
        </Enlace>
      </nav>
      <h1>{t.comoHago}</h1>
      <p className="docs-resumen">{t.comoHagoResumen}</p>
      {secciones.map((s) => (
        <section key={s.id} className="docs-preguntas">
          <h2>
            <Icono nombre={s.icono} tamano={22} /> {s.titulo}
          </h2>
          <ul>
            {s.guias.flatMap((g) =>
              (g.preguntas ?? []).map((x) => (
                <li key={`${g.id}-${x}`}>
                  <Enlace a={`/docs/${s.id}/${g.id}`}>{x}</Enlace>
                </li>
              )),
            )}
          </ul>
        </section>
      ))}
    </article>
  );
}

function TarjetaGuia({ seccion, guia }: { seccion: SeccionDocs; guia: Guia }) {
  return (
    <Enlace a={`/docs/${seccion.id}/${guia.id}`} className="docs-tarjeta">
      <IconoGuia id={guia.id} tamano={22} />
      <strong>{guia.titulo}</strong>
      <span>{guia.resumen}</span>
    </Enlace>
  );
}

/** Cuántas guías relacionadas se enlazan al pie de cada guía. */
const RELACIONADAS = 4;

/**
 * Las guías que más se parecen a esta (por título y resumen, con el mismo motor del buscador),
 * de cualquier sección. Como los «Véase también» de Wikipedia: enlazan las guías entre sí.
 */
export function guiasRelacionadas(secciones: readonly SeccionDocs[], guia: Guia) {
  return buscarGuias(secciones, guia.titulo)
    .filter((r) => r.guia.id !== guia.id)
    .slice(0, RELACIONADAS);
}

function PaginaGuia({
  secciones,
  seccion,
  guia,
  t,
  idioma,
  videos,
}: {
  secciones: readonly SeccionDocs[];
  seccion: SeccionDocs;
  guia: Guia;
  t: TextosDocs;
  idioma: IdiomaFlex;
  videos: readonly VideoDocs[];
}) {
  const base: Idioma = idiomaBase(idioma);
  const i = seccion.guias.indexOf(guia);
  // C-DOCS-VIDEO: el primer video de la guía lleva el ancla #video (es la que comparte Camila).
  const video = (v: VideoDocs) => (
    <VideoDeDocs
      key={v.id}
      video={v}
      idioma={base}
      ancla={v === videos[0] ? 'video' : `video-${v.id}`}
    />
  );
  // C-DOCS-VOLVER-AL-MANUAL (8 dic 2026, orden de Richard): si la guía es parte de un manual (sale en
  // el `indice` de una portada), vuelve a ESA portada y sus pies siguen el orden del índice.
  const manual = useMemo(
    () => manualDe(secciones, `${seccion.id}/${guia.id}`),
    [secciones, seccion, guia],
  );
  const enSeccion = (g?: Guia) => (g ? { seccion, guia: g } : undefined);
  const anterior = manual
    ? manual.anterior
    : enSeccion(seccion.guias.at(i - 1 < 0 ? seccion.guias.length : i - 1));
  const siguiente = manual
    ? manual.siguiente
    : enSeccion(seccion.guias.at(i + 1 >= seccion.guias.length ? -seccion.guias.length : i + 1));
  const relacionadas = useMemo(() => guiasRelacionadas(secciones, guia), [secciones, guia]);
  // C-DOCS-AL-GRANO: título, resumen y los pasos numerados primero; después las capturas, y recién
  // al final la explicación larga («Cómo funciona»), que antes enterraba los pasos.
  return (
    <article className="docs-guia">
      <nav className="docs-migas" aria-label={t.migas}>
        {manual ? (
          <Enlace
            a={`/docs/${manual.portada.seccion.id}/${manual.portada.guia.id}`}
            className="docs-volver"
          >
            ← {manual.portada.guia.titulo}
          </Enlace>
        ) : (
          <Enlace a="/docs" className="docs-volver">
            {t.volver}
          </Enlace>
        )}
        <span aria-hidden="true">›</span>
        <Enlace a={`/docs/${seccion.id}`}>{seccion.titulo}</Enlace>
      </nav>
      <h1>
        <IconoGuia id={guia.id} tamano={30} /> {guia.titulo}
      </h1>
      <p className="docs-resumen">{guia.resumen}</p>
      {/* C-GUIA-GERENTE: la portada de un manual, con sus partes en orden y el menú siempre a la vista. */}
      {guia.indice?.length ? (
        <ol className="docs-indice" data-testid="docs-indice">
          {guia.indice.map((ref) => {
            const [sid, gid] = ref.split('/');
            const s = secciones.find((x) => x.id === sid);
            const g = s?.guias.find((x) => x.id === gid);
            return s && g ? (
              <li key={ref}>
                <TarjetaGuia seccion={s} guia={g} />
              </li>
            ) : null;
          })}
        </ol>
      ) : null}
      {guia.descargas && guia.descargas.length > 0 && (
        <ul className="docs-descargas">
          {guia.descargas.map((d) => (
            <li key={d.href}>
              <a className="boton" href={d.href} target="_blank" rel="noopener noreferrer">
                {d.texto}
              </a>
            </li>
          ))}
        </ul>
      )}
      {videos.filter((v) => v.lugar === 'arriba').map(video)}
      {/* C-TUTORIALES-VIDEO: el video del «Manual de arranque» (el mismo del banner de la app). */}
      {guia.tutorial && idioma !== 'zh' ? <VideoTutorial id={guia.tutorial} idioma={base} /> : null}
      {/* C-CATALOGO-VIDEOS: el video publicado en las redes que explica esta guía (catálogo único). */}
      {(() => {
        // Solo si la guía no tiene su propio video de Docs (no se cargan dos ni nada de YouTube de más).
        const publicado =
          videos.length || idioma === 'zh' ? null : videoDeGuia(`${seccion.id}/${guia.id}`);
        return publicado ? (
          <p className="docs-redes-video" data-testid="video-publicado">
            <strong>Video:</strong> {textoPieza(publicado, base).titulo}{' '}
            <Enlace a={`/docs/marketing/${publicado.id}`}>
              {base === 'en' ? 'Watch it' : 'Míralo'}
            </Enlace>
          </p>
        ) : null;
      })()}
      {guia.pasos.length > 0 && (
        <>
          <h2>{t.pasos}</h2>
          <ol>
            {guia.pasos.map((p, n) => (
              <li key={p} id={`paso-${n + 1}`}>
                {p}
              </li>
            ))}
          </ol>
        </>
      )}
      {videos.filter((v) => v.lugar === 'pasos').map(video)}
      {guia.capturas && guia.capturas.length > 0 && (
        <CapturasConLupa capturas={guia.capturas} idioma={idioma} />
      )}
      {guia.explicacion && (
        <>
          <h2 className="docs-explicacion">{t.comoFunciona}</h2>
          {guia.explicacion.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </>
      )}
      {guia.nota && <p className="docs-nota">{guia.nota}</p>}
      {guia.id === 'local-fixed-price' ? <EnlacesTarifas idioma={base} /> : null}
      {guia.preguntas && guia.preguntas.length > 0 && (
        <section className="docs-preguntas">
          <h2>{t.responde}</h2>
          <ul>
            {guia.preguntas.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </section>
      )}
      {relacionadas.length > 0 && (
        <section className="docs-relacionadas" aria-labelledby="docs-relacionadas-titulo">
          <h2 id="docs-relacionadas-titulo">{t.relacionadas}</h2>
          <ul>
            {relacionadas.map((r) => (
              <li key={`${r.seccion.id}/${r.guia.id}`}>
                <Enlace a={`/docs/${r.seccion.id}/${r.guia.id}`}>
                  <IconoGuia id={r.guia.id} tamano={18} />
                  <span>
                    <strong>{r.guia.titulo}</strong>
                    <small>{r.seccion.titulo}</small>
                  </span>
                </Enlace>
              </li>
            ))}
          </ul>
        </section>
      )}
      <nav className="docs-pies" aria-label={t.enEstaSeccion}>
        {anterior && anterior.guia !== guia && (
          <Enlace a={`/docs/${anterior.seccion.id}/${anterior.guia.id}`}>
            ← {t.anterior}: {anterior.guia.titulo}
          </Enlace>
        )}
        {siguiente && siguiente.guia !== guia && (
          <Enlace a={`/docs/${siguiente.seccion.id}/${siguiente.guia.id}`}>
            {t.siguiente}: {siguiente.guia.titulo} →
          </Enlace>
        )}
      </nav>
    </article>
  );
}
