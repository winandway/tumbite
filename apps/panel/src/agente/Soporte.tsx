import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Image, Send, Sparkles } from 'lucide-react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { pedir, verFotoAgente } from './zonaPanel';

/**
 * C-SOPORTE-GERENTE (13 dic 2026, Richard por Gerencia: «que cada gerente de zona tenga esa bandeja
 * de entrada con los mensajes para responder… Camila seguirá respondiendo… un anuncio que diga que esa
 * parte se responde de forma automática») — todos los países.
 *
 * La pestaña «Soporte» del gerente. Solo existe con el permiso `soporte.ver` encendido por el
 * superadministrador (el servidor rechaza las rutas sin él). Las ciudades las decide el servidor.
 * Arriba, siempre, la franja que dice que Camila contesta sola y que aquí queda lo que necesita a una
 * persona. Responder sale por la misma vía por la que escribió la persona.
 */
export type ConversacionSoporte = {
  id: string;
  nombre: string;
  canal: string;
  ciudad: string;
  actualizado: string;
  resumen: string | null;
  ultimo: string;
  ultimoAutor: 'persona' | 'camila' | 'equipo' | null;
  esperando: boolean;
  esperaDesde: string | null;
  casoAbierto: boolean;
  subioADivoox: boolean;
  tomada: boolean;
};
export type BandejaSoporte = {
  zonas: { id: string; nombre: string }[];
  horasSube: number;
  esperando: number;
  conversaciones: ConversacionSoporte[];
};
type Hilo = {
  persona: { id: string; nombre: string; canal: string; idioma: string; tomada: boolean };
  mensajes: {
    id: string;
    canal: string;
    autor: string;
    texto: string;
    fecha: string;
    adjunto: boolean;
    medio?: 'image' | 'audio' | 'video' | 'document';
  }[];
  casos: { id: string; resumen: string; motivo: string; fecha: string }[];
};

const T = {
  es: {
    pestana: 'Soporte',
    titulo: 'Soporte de tu ciudad',
    franja:
      'Camila, del equipo de soporte, responde lo que puede resolver. Aquí te quedan solo los casos que necesitan a alguien de tu ciudad.',
    sube: (h: number) =>
      `Si una persona lleva más de ${h} horas esperando tu respuesta, el caso pasa también al equipo de Divoox.`,
    cargando: 'Cargando las conversaciones…',
    vacio: 'No hay nadie esperando respuesta. Camila está atendiendo todo.',
    esperan: (n: number) =>
      n === 1 ? 'Una persona espera tu respuesta.' : `${n} personas esperan tu respuesta.`,
    nadieEspera: 'Nadie espera tu respuesta ahora.',
    esperando: 'Espera respuesta',
    subio: 'Pasó también a Divoox',
    tomada: 'Atendida por una persona',
    abierto: 'Caso abierto',
    desde: (t: string) => `Esperando desde ${t}`,
    canal: {
      web: 'Web',
      app: 'App',
      correo: 'Correo',
      sms: 'SMS',
      whatsapp: 'WhatsApp',
    } as Record<string, string>,
    por: (c: string) => `Escribió por ${c}`,
    volver: 'Volver a la bandeja',
    casos: 'Lo que pidió',
    autor: { persona: 'Persona', camila: 'Camila', equipo: 'Soporte' } as Record<string, string>,
    imagen: 'Envió una imagen.',
    respuesta: 'Tu respuesta',
    ayudaRespuesta: (c: string) =>
      `Le llega por ${c}, firmada como Soporte Divoox. Mientras atiendes, Camila no contesta en esta conversación.`,
    enviar: 'Enviar respuesta',
    enviando: 'Enviando…',
    escribe: 'Escribe la respuesta.',
    enviado: 'Respuesta enviada.',
    noSalio:
      'Tu respuesta quedó en la conversación, pero no le llegó por su canal. El equipo de Divoox la revisa.',
    resolver: 'Marcar resuelto',
    resuelto: 'Caso resuelto. Si vuelve a escribir, Camila le contesta.',
    error: 'No se pudo completar. Intenta otra vez.',
  },
  en: {
    pestana: 'Support',
    titulo: 'Support in your city',
    franja:
      'Camila, from the Support Team, answers whatever she can solve. Here you only get the cases that need someone from your city.',
    sube: (h: number) =>
      `If someone waits more than ${h} hours for your reply, the case also goes to the Divoox team.`,
    cargando: 'Loading conversations…',
    vacio: 'Nobody is waiting for a reply. Camila is handling everything.',
    esperan: (n: number) =>
      n === 1 ? 'One person is waiting for your reply.' : `${n} people are waiting for your reply.`,
    nadieEspera: 'Nobody is waiting for your reply right now.',
    esperando: 'Waiting for a reply',
    subio: 'Also sent to Divoox',
    tomada: 'Handled by a person',
    abierto: 'Open case',
    desde: (t: string) => `Waiting since ${t}`,
    canal: {
      web: 'Web',
      app: 'App',
      correo: 'Email',
      sms: 'SMS',
      whatsapp: 'WhatsApp',
    } as Record<string, string>,
    por: (c: string) => `Wrote through ${c}`,
    volver: 'Back to the inbox',
    casos: 'What they asked for',
    autor: { persona: 'Person', camila: 'Camila', equipo: 'Support' } as Record<string, string>,
    imagen: 'Sent an image.',
    respuesta: 'Your reply',
    ayudaRespuesta: (c: string) =>
      `It reaches them through ${c}, signed as Divoox Support. While you handle it, Camila does not answer in this conversation.`,
    enviar: 'Send reply',
    enviando: 'Sending…',
    escribe: 'Write the reply.',
    enviado: 'Reply sent.',
    noSalio:
      'Your reply was saved in the conversation, but it did not reach them through their channel. The Divoox team will check it.',
    resolver: 'Mark as solved',
    resuelto: 'Case solved. If they write again, Camila answers.',
    error: 'Could not complete it. Please try again.',
  },
};
export const TEXTOS_SOPORTE = T;
type Textos = (typeof T)['es'];

const local = (idioma: Idioma) => (idioma === 'en' ? 'en-US' : 'es-US');
/** La fecha del servidor (UTC) en la hora de quien mira. */
function cuando(fecha: string, idioma: Idioma) {
  const f = new Date(`${fecha.replace(' ', 'T')}Z`);
  if (Number.isNaN(f.getTime())) return fecha;
  return new Intl.DateTimeFormat(local(idioma), {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(f);
}

const mensajeDe = (x: unknown, t: Textos) =>
  x instanceof ErrorApi && x.message ? x.message : t.error;

/** La bandeja del servidor, para la pestaña y su número. Se relee al volver de una conversación. */
export function useSoporte(activo: boolean) {
  const [bandeja, setBandeja] = useState<BandejaSoporte | null>(null);
  const [fallo, setFallo] = useState('');
  const releer = useCallback((): Promise<void> => {
    if (!activo) return Promise.resolve();
    return pedir<BandejaSoporte>('GET', '/datos/agent/support').then(
      (b) => {
        setBandeja(b);
        setFallo('');
      },
      (x: unknown) => setFallo(x instanceof ErrorApi && x.message ? x.message : 'error'),
    );
  }, [activo]);
  useEffect(() => {
    if (!activo) return;
    void releer();
    // El número de la pestaña se pone al día solo cada minuto (solo lee; con la pestaña oculta no pide).
    const reloj = setInterval(() => {
      if (document.visibilityState !== 'hidden') void releer();
    }, 60_000);
    return () => clearInterval(reloj);
  }, [releer, activo]);
  return { bandeja, fallo, releer, esperando: activo ? (bandeja?.esperando ?? 0) : 0 };
}

/** La franja fija de arriba: qué es automático y qué te queda a ti. */
export function FranjaAutomatica({ texto, extra }: { texto: string; extra?: string }) {
  return (
    <div className="franja-automatica" role="note" data-testid="franja-automatica">
      <Sparkles size={18} aria-hidden="true" />
      <div>
        <p>{texto}</p>
        {extra ? <p className="pista">{extra}</p> : null}
      </div>
    </div>
  );
}

export function SoporteGerente({
  idioma,
  bandeja,
  fallo,
  releer,
}: {
  idioma: Idioma;
  bandeja: BandejaSoporte | null;
  fallo: string;
  releer: () => Promise<void>;
}) {
  const t = enIdioma(T, idioma);
  const [abierta, setAbierta] = useState<string | null>(null);
  const cabeza = (
    <>
      <h2>{t.titulo}</h2>
      <FranjaAutomatica texto={t.franja} extra={t.sube(bandeja?.horasSube ?? 3)} />
    </>
  );
  if (abierta)
    return (
      <section className="agente-flujo soporte" data-testid="agente-soporte">
        {cabeza}
        <HiloSoporte
          t={t}
          idioma={idioma}
          persona={abierta}
          alVolver={() => {
            setAbierta(null);
            void releer();
          }}
        />
      </section>
    );
  return (
    <section className="agente-flujo soporte" data-testid="agente-soporte">
      {cabeza}
      {fallo && !bandeja ? (
        <p className="agente-aviso peligro" role="alert">
          {fallo === 'error' ? t.error : fallo}
        </p>
      ) : !bandeja ? (
        <p className="pista" role="status">
          {t.cargando}
        </p>
      ) : bandeja.conversaciones.length === 0 ? (
        <p className="agente-aviso exito" role="status" data-testid="soporte-vacio">
          <CheckCircle2 size={18} aria-hidden="true" /> {t.vacio}
        </p>
      ) : (
        <>
          <p className="soporte-resumen" role="status" data-testid="soporte-esperan">
            {bandeja.esperando ? t.esperan(bandeja.esperando) : t.nadieEspera}
          </p>
          <ul className="soporte-lista">
            {bandeja.conversaciones.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className={c.esperando ? 'soporte-fila espera' : 'soporte-fila'}
                  data-testid="soporte-conversacion"
                  onClick={() => setAbierta(c.id)}
                >
                  <span className="soporte-fila-cabeza">
                    <strong>{c.nombre || '—'}</strong>
                    {c.subioADivoox ? (
                      <span className="soporte-marca problema" data-testid="soporte-subio">
                        {t.subio}
                      </span>
                    ) : c.esperando ? (
                      <span className="soporte-marca pendiente">{t.esperando}</span>
                    ) : c.tomada ? (
                      <span className="soporte-marca">{t.tomada}</span>
                    ) : c.casoAbierto ? (
                      <span className="soporte-marca">{t.abierto}</span>
                    ) : null}
                  </span>
                  {c.resumen ? <span className="soporte-asunto">{c.resumen}</span> : null}
                  {c.ultimo ? <span className="soporte-ultimo">{c.ultimo}</span> : null}
                  <small className="pista">
                    {[
                      t.canal[c.canal] ?? c.canal,
                      bandeja.zonas.length > 1 ? c.ciudad : '',
                      c.esperando && c.esperaDesde
                        ? t.desde(cuando(c.esperaDesde, idioma))
                        : cuando(c.actualizado, idioma),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function HiloSoporte({
  t,
  idioma,
  persona,
  alVolver,
}: {
  t: Textos;
  idioma: Idioma;
  persona: string;
  alVolver: () => void;
}) {
  const [hilo, setHilo] = useState<Hilo | null>(null);
  // Reglas de formularios: la respuesta a medio escribir no se pierde si se cierra la pestaña.
  const b = useBorrador({
    formulario: `gerente-soporte-${persona}`,
    cuenta: 'gerente',
    inicial: { texto: '' },
    almacen: almacenNavegador,
  });
  const texto = b.valores.texto;
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [enviando, setEnviando] = useState(false);
  const leer = useCallback(
    () =>
      pedir<Hilo>('GET', `/datos/agent/support/${encodeURIComponent(persona)}`)
        .then(setHilo)
        .catch((x: unknown) => setError(mensajeDe(x, t))),
    [persona, t],
  );
  useEffect(() => {
    void leer();
  }, [leer]);
  const canal = hilo ? (t.canal[hilo.persona.canal] ?? hilo.persona.canal) : '';
  async function responder() {
    if (!texto.trim()) return setError(t.escribe);
    setEnviando(true);
    setError('');
    setOk('');
    try {
      const r = await pedir<{ enviado: boolean }>(
        'POST',
        `/datos/agent/support/${encodeURIComponent(persona)}/reply`,
        { texto: texto.trim() },
      );
      await b.limpiar();
      setOk(r.enviado ? t.enviado : t.noSalio);
      await leer();
    } catch (x) {
      setError(mensajeDe(x, t));
    } finally {
      setEnviando(false);
    }
  }
  async function resolver() {
    setEnviando(true);
    setError('');
    try {
      await pedir('POST', `/datos/agent/support/${encodeURIComponent(persona)}/solve`);
      setOk(t.resuelto);
      alVolver();
    } catch (x) {
      setError(mensajeDe(x, t));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <div className="soporte-hilo" data-testid="soporte-hilo">
      <button type="button" className="boton secundario" onClick={alVolver}>
        <ArrowLeft size={16} aria-hidden="true" />
        {t.volver}
      </button>
      {!hilo ? (
        error ? (
          <p className="agente-aviso peligro" role="alert">
            {error}
          </p>
        ) : (
          <p className="pista" role="status">
            {t.cargando}
          </p>
        )
      ) : (
        <>
          <h3>{hilo.persona.nombre || '—'}</h3>
          <p className="pista">{t.por(canal)}</p>
          {hilo.casos.length ? (
            <div className="soporte-casos">
              <strong>{t.casos}</strong>
              <ul>
                {hilo.casos.map((k) => (
                  <li key={k.id}>{k.resumen}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <ol className="soporte-mensajes" aria-label={t.titulo}>
            {hilo.mensajes.map((m) => (
              <li key={m.id} className={`soporte-mensaje ${m.autor}`}>
                <small>
                  {t.autor[m.autor] ?? m.autor} · {cuando(m.fecha, idioma)}
                </small>
                <p>{m.texto}</p>
                {m.canal === 'whatsapp' && m.autor === 'persona' && (
                  <ArchivoSoporte mensaje={m} persona={persona} en={idioma === 'en'} />
                )}
                {m.adjunto ? (
                  <p className="pista">
                    <Image size={14} aria-hidden="true" /> {t.imagen}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
          <label className="campo">
            <span>{t.respuesta}</span>
            <textarea
              value={texto}
              rows={4}
              maxLength={3000}
              data-testid="soporte-texto"
              onChange={(e) => b.cambiar('texto', e.target.value)}
            />
          </label>
          <p className="pista">{t.ayudaRespuesta(canal)}</p>
          {error ? (
            <p className="agente-aviso peligro" role="alert">
              {error}
            </p>
          ) : null}
          {ok ? (
            <p className="agente-aviso exito" role="status" data-testid="soporte-ok">
              {ok}
            </p>
          ) : null}
          <div className="soporte-acciones">
            <button
              type="button"
              className="boton"
              data-testid="soporte-enviar"
              disabled={enviando}
              onClick={() => void responder()}
            >
              <Send size={16} aria-hidden="true" />
              {enviando ? t.enviando : t.enviar}
            </button>
            <button
              type="button"
              className="boton secundario"
              data-testid="soporte-resolver"
              disabled={enviando}
              onClick={() => void resolver()}
            >
              <CheckCircle2 size={16} aria-hidden="true" />
              {t.resolver}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function ArchivoSoporte({
  mensaje: m,
  persona,
  en,
}: {
  mensaje: Hilo['mensajes'][number];
  persona: string;
  en: boolean;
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
      const archivo = await verFotoAgente(
        '/datos/agent/support/' +
          encodeURIComponent(persona) +
          '/media/' +
          encodeURIComponent(m.id),
      );
      setUrl(archivo);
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
