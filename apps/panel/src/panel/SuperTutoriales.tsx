import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorApi, type Idioma, VIDEO_TUTORIAL, enIdioma } from '@tumbite/compartido';
import { Icono } from '../sitio/Icono';
import { MenuTresPuntos } from './MenuTresPuntos';
import { reducirFoto } from './SubirFoto';
import { BotonCamara } from './camara';
import { api, pedir } from './api';

/**
 * C-TUTORIALES-VIDEO (13 dic 2026, Richard por Gerencia) — todos los países. Los videos del «Manual
 * de arranque», dentro del administrador de banners: por tutorial y por idioma se sube el video
 * (MP4 vertical y liviano) y su carátula, y se ven cuántas veces se abrió y se terminó en los últimos
 * 30 días. El servidor revisa el video de verdad (H.264, arranque rápido, peso y duración); aquí se
 * avisa antes de subir si pasa de la meta o del tope.
 */
type VideoPanel = {
  url: string;
  portada: string;
  bytes: number;
  segundos: number;
  ancho: number;
  alto: number;
  subidoEn: string;
};
type PorIdioma = { video: VideoPanel | null; abiertos: number; terminados: number };
export type TutorialPanel = {
  id: string;
  app: 'cliente' | 'conductor';
  titulo: Record<Idioma, string>;
  idiomas: Record<Idioma, PorIdioma>;
};
type Respuesta = { tutoriales: TutorialPanel[]; almacen: boolean };

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

const T = {
  es: {
    titulo: 'Videos tutoriales',
    ayuda:
      'Los videos del «Manual de arranque». Un banner puede llevar a uno de ellos, y la guía de Docs muestra el mismo video. Súbelo en MP4 vertical: meta de menos de 5 MB, 480 de ancho y de 30 a 45 segundos, con los subtítulos pegados y exportado con «optimizar para web».',
    cliente: 'Divoox',
    conductor: 'Divoox Driver',
    idioma: { es: 'Español', en: 'Inglés' } as Record<Idioma, string>,
    sinVideo:
      'Sin video todavía. Los banners no llevan a este tutorial en este idioma hasta subirlo.',
    subir: 'Subir video',
    cambiar: 'Cambiar video',
    subiendo: 'Subiendo…',
    portada: 'Subir carátula',
    cambiarPortada: 'Cambiar carátula',
    sinPortada: 'Sin carátula: mientras carga se ve un fondo oscuro.',
    quitar: 'Quitar el video',
    confirmarQuitar:
      '¿Quitar este video? Los banners que llevan a él dejan de salir en este idioma hasta que subas otro.',
    siQuitar: 'Sí, quitar',
    cancelar: 'Cancelar',
    opciones: 'Más opciones del video',
    abiertos: (n: number) => `${n} ${n === 1 ? 'vez abierto' : 'veces abierto'}`,
    terminados: (n: number, p: number) => `${n} lo terminaron (${p} %)`,
    ultimos30: 'últimos 30 días',
    datos: (v: VideoPanel) => `${mb(v.bytes)} · ${v.segundos} s · ${v.ancho}×${v.alto}`,
    listo: 'Video subido. Ya se puede usar en un banner.',
    listoConAvisos: 'Video subido, con avisos:',
    portadaLista: 'Carátula guardada.',
    quitado: 'Video quitado.',
    muyPesado: (n: number) =>
      `El video pesa ${mb(n)}. El máximo es ${mb(VIDEO_TUTORIAL.maxBytes)}: vuelve a exportarlo más liviano (480 de ancho).`,
    noEsVideo: 'Ese archivo no es un video MP4.',
    noEsFoto: 'La carátula tiene que ser una foto (JPG, PNG o WebP).',
    sinAlmacen: 'El almacén de videos no está disponible en este sitio en este momento.',
  },
  en: {
    titulo: 'Video tutorials',
    ayuda:
      'The videos of the “Starter guide.” A banner can open one of them, and its Docs guide shows the same video. Upload it as a vertical MP4: aim for under 5 MB, 480 wide and 30 to 45 seconds, with burned-in subtitles and exported with “optimize for web.”',
    cliente: 'Divoox',
    conductor: 'Divoox Driver',
    idioma: { es: 'Spanish', en: 'English' } as Record<Idioma, string>,
    sinVideo:
      'No video yet. Banners don’t open this tutorial in this language until it’s uploaded.',
    subir: 'Upload video',
    cambiar: 'Replace video',
    subiendo: 'Uploading…',
    portada: 'Upload cover',
    cambiarPortada: 'Replace cover',
    sinPortada: 'No cover: a dark background shows while it loads.',
    quitar: 'Remove video',
    confirmarQuitar:
      'Remove this video? Banners that open it stop showing in this language until you upload another.',
    siQuitar: 'Yes, remove',
    cancelar: 'Cancel',
    opciones: 'More video options',
    abiertos: (n: number) => `Opened ${n} ${n === 1 ? 'time' : 'times'}`,
    terminados: (n: number, p: number) => `${n} finished it (${p}%)`,
    ultimos30: 'last 30 days',
    datos: (v: VideoPanel) => `${mb(v.bytes)} · ${v.segundos} s · ${v.ancho}×${v.alto}`,
    listo: 'Video uploaded. It can now be used in a banner.',
    listoConAvisos: 'Video uploaded, with warnings:',
    portadaLista: 'Cover saved.',
    quitado: 'Video removed.',
    muyPesado: (n: number) =>
      `The video is ${mb(n)}. The maximum is ${mb(VIDEO_TUTORIAL.maxBytes)}: export it lighter (480 wide).`,
    noEsVideo: 'That file isn’t an MP4 video.',
    noEsFoto: 'The cover has to be a photo (JPG, PNG, or WebP).',
    sinAlmacen: 'The video storage isn’t available on this site right now.',
  },
};

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));

export function SuperTutoriales({
  idioma,
  alCambiar,
}: {
  idioma: Idioma;
  /** Avisa al administrador de banners que la lista de videos cambió (para sus destinos). */
  alCambiar?: () => void;
}) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [avisos, setAvisos] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState('');
  const [quitando, setQuitando] = useState('');
  const entradaVideo = useRef<HTMLInputElement>(null);
  const entradaPortada = useRef<HTMLInputElement>(null);
  const destino = useRef<{ id: string; idioma: Idioma } | null>(null);

  const cargar = useCallback(() => {
    pedir<Respuesta>('GET', '/datos/admin/tutoriales')
      .then(setDatos)
      .catch((x: unknown) => setError(mensaje(x)));
  }, []);
  useEffect(cargar, [cargar]);

  const limpiar = () => {
    setError('');
    setOk('');
    setAvisos([]);
  };

  async function subirVideo(archivo: File) {
    const d = destino.current;
    if (!d) return;
    limpiar();
    if (archivo.type && archivo.type !== 'video/mp4') return setError(t.noEsVideo);
    // El tope se revisa antes de mandar nada (con mala señal, subir 50 MB para nada cuesta).
    if (archivo.size > VIDEO_TUTORIAL.maxBytes) return setError(t.muyPesado(archivo.size));
    setOcupado(`${d.id}:${d.idioma}`);
    try {
      const r = await api.subirArchivo<{ avisos: string[] }>(
        archivo,
        `/datos/admin/tutoriales/${d.id}/video?idioma=${d.idioma}`,
        { 'content-type': 'video/mp4' },
      );
      if (r.avisos.length) {
        setOk(t.listoConAvisos);
        setAvisos(r.avisos);
      } else setOk(t.listo);
      cargar();
      alCambiar?.();
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado('');
    }
  }

  async function subirPortada(archivo: File) {
    const d = destino.current;
    if (!d) return;
    limpiar();
    if (!archivo.type.startsWith('image/')) return setError(t.noEsFoto);
    setOcupado(`${d.id}:${d.idioma}`);
    try {
      const reducida = await reducirFoto(archivo);
      await api.subirFoto(reducida, `/datos/admin/tutoriales/${d.id}/portada?idioma=${d.idioma}`);
      setOk(t.portadaLista);
      cargar();
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado('');
    }
  }

  async function quitar(id: string, i: Idioma) {
    limpiar();
    try {
      await pedir('DELETE', `/datos/admin/tutoriales/${id}/video?idioma=${i}`);
      setQuitando('');
      setOk(t.quitado);
      cargar();
      alCambiar?.();
    } catch (x) {
      setError(mensaje(x));
    }
  }

  const elegir = (id: string, i: Idioma, cual: 'video' | 'portada') => {
    destino.current = { id, idioma: i };
    (cual === 'video' ? entradaVideo : entradaPortada).current?.click();
  };

  return (
    <section
      className="banners-lugar tutoriales-panel"
      aria-label={t.titulo}
      data-testid="super-tutoriales"
    >
      <h3>{t.titulo}</h3>
      <p className="pista">{t.ayuda}</p>
      {datos && !datos.almacen ? <p className="error-general">{t.sinAlmacen}</p> : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <div className="texto-exito" role="status">
          {ok}
          {avisos.length ? (
            <ul className="tutoriales-avisos">
              {avisos.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <input
        ref={entradaVideo}
        type="file"
        accept="video/mp4"
        className="oculto"
        aria-label={t.subir}
        onChange={(e) => {
          const a = e.target.files?.[0];
          e.target.value = '';
          if (a) void subirVideo(a);
        }}
      />
      <input
        ref={entradaPortada}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="oculto"
        aria-label={t.portada}
        onChange={(e) => {
          const a = e.target.files?.[0];
          e.target.value = '';
          if (a) void subirPortada(a);
        }}
      />
      <ul className="tutoriales-lista">
        {(datos?.tutoriales ?? []).map((tu) => (
          <li key={tu.id} className="tutoriales-tarjeta" data-testid={`tutorial-${tu.id}`}>
            <div className="tutoriales-cabeza">
              <strong>{idioma === 'en' ? tu.titulo.en : tu.titulo.es}</strong>
              <span className="insignia">{tu.app === 'conductor' ? t.conductor : t.cliente}</span>
            </div>
            <div className="tutoriales-idiomas">
              {(['es', 'en'] as const).map((i) => {
                const p = i === 'en' ? tu.idiomas.en : tu.idiomas.es;
                const v = p.video;
                const clave = `${tu.id}:${i}`;
                const pct = p.abiertos ? Math.round((p.terminados / p.abiertos) * 100) : 0;
                return (
                  <div key={i} className="tutoriales-idioma">
                    <div className="tutoriales-idioma-cabeza">
                      <span>{i === 'en' ? t.idioma.en : t.idioma.es}</span>
                      {v ? (
                        <MenuTresPuntos
                          etiqueta={t.opciones}
                          opciones={[
                            { texto: t.quitar, peligro: true, alTocar: () => setQuitando(clave) },
                          ]}
                        />
                      ) : null}
                    </div>
                    {v ? (
                      <>
                        {/* La vista previa con su carátula, como la ve el teléfono. */}
                        <video
                          className="tutoriales-video"
                          src={v.url}
                          poster={v.portada || undefined}
                          controls
                          preload="none"
                          playsInline
                        />
                        <small>{t.datos(v)}</small>
                        {!v.portada ? <small>{t.sinPortada}</small> : null}
                        <small>
                          {t.abiertos(p.abiertos)} · {t.terminados(p.terminados, pct)} ·{' '}
                          {t.ultimos30}
                        </small>
                      </>
                    ) : (
                      <div className="tutoriales-vacio">
                        <Icono nombre="foto" tamano={22} />
                        <small>{t.sinVideo}</small>
                      </div>
                    )}
                    {quitando === clave ? (
                      <div className="banners-confirmar" role="alertdialog" aria-label={t.quitar}>
                        <span>{t.confirmarQuitar}</span>
                        <button
                          type="button"
                          className="boton peligro"
                          onClick={() => void quitar(tu.id, i)}
                        >
                          {t.siQuitar}
                        </button>
                        <button
                          type="button"
                          className="boton secundario"
                          onClick={() => setQuitando('')}
                        >
                          {t.cancelar}
                        </button>
                      </div>
                    ) : null}
                    <div className="fila-botones">
                      <button
                        type="button"
                        className="boton secundario"
                        disabled={Boolean(ocupado) || datos?.almacen === false}
                        onClick={() => elegir(tu.id, i, 'video')}
                      >
                        <Icono nombre="subir" tamano={18} />
                        {ocupado === clave ? t.subiendo : v ? t.cambiar : t.subir}
                      </button>
                      {v ? (
                        <button
                          type="button"
                          className="boton secundario"
                          disabled={Boolean(ocupado)}
                          onClick={() => elegir(tu.id, i, 'portada')}
                        >
                          {v.portada ? t.cambiarPortada : t.portada}
                        </button>
                      ) : null}
                      {/* C-CAMARA-EN-TODA-SUBIDA: la carátula también se puede tomar con la cámara. */}
                      {v ? (
                        <BotonCamara
                          idioma={idioma}
                          alTomar={(archivo) => {
                            destino.current = { id: tu.id, idioma: i };
                            void subirPortada(archivo);
                          }}
                          alFallar={setError}
                          deshabilitado={Boolean(ocupado)}
                        />
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
